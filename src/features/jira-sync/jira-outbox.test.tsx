import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ApiError } from '../../api/client';
import type { Board, OutboxEntry } from '../../api/schema';
import { renderWithProviders } from '../../test-utils';
import { JiraOutboxPanel } from './JiraOutboxPanel';

const api = vi.hoisted(() => ({
  jira: { outbox: vi.fn(), requeueOutbox: vi.fn(), requeueDeadOutbox: vi.fn() },
}));
vi.mock('../../api/endpoints', () => ({ jiraApi: api.jira }));

const board: Board = { id: 'b1', title: 'Board', myRole: 'ADMIN', createdAt: '', updatedAt: '' };

const row = (overrides: Partial<OutboxEntry> & Pick<OutboxEntry, 'id'>): OutboxEntry => ({
  sequence: '1',
  operation: 'TRANSITION_ISSUE',
  cardId: 'k1',
  jiraIssueKey: 'KAN-5',
  targetColumnId: 'c2',
  status: 'DEAD',
  attempts: 9,
  errorCode: 'attempts_exhausted',
  lastError: 'Jira answered 503',
  availableAt: '2026-11-29T10:00:00.000Z',
  createdAt: '2026-11-28T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
  deadAt: '2026-11-29T10:00:00.000Z',
  ...overrides,
});

const DEAD_MOVE = row({ id: 'o1' });
const DEAD_COMMENT = row({
  id: 'o2',
  operation: 'ADD_COMMENT',
  jiraIssueKey: 'KAN-6',
  errorCode: 'issue_not_found',
  lastError: null,
});
const PENDING = row({ id: 'o3', status: 'PENDING', attempts: 2, errorCode: null, deadAt: null });

const renderPanel = () => renderWithProviders(<JiraOutboxPanel board={board} />);

beforeEach(() => {
  api.jira.outbox.mockReset().mockImplementation((_boardId: string, params: { status: string }) =>
    Promise.resolve({
      items: params.status === 'DEAD' ? [DEAD_MOVE, DEAD_COMMENT] : [PENDING],
      nextCursor: null,
    })
  );
  api.jira.requeueOutbox.mockReset();
  api.jira.requeueDeadOutbox.mockReset();
});

describe('JiraOutboxPanel (FE-8)', () => {
  it('lists the dead rows of the board with what failed and why', async () => {
    renderPanel();
    const list = await screen.findByRole('list', { name: 'Outbox rows' });
    const items = within(list).getAllByRole('listitem');

    expect(api.jira.outbox).toHaveBeenCalledWith('b1', { status: 'DEAD', cursor: undefined });
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('KAN-5');
    expect(items[0]).toHaveTextContent('Status move');
    expect(items[0]).toHaveTextContent('attempts_exhausted');
    expect(items[0]).toHaveTextContent('Jira answered 503');
    expect(items[0]).toHaveTextContent('9 attempts');
    expect(items[1]).toHaveTextContent('Comment');
    expect(items[1]).toHaveTextContent('issue_not_found');
  });

  it('switches to the pending rows, which cannot be requeued', async () => {
    renderPanel();
    await screen.findByText('KAN-5');
    await userEvent.click(screen.getByRole('button', { name: 'PENDING' }));

    await waitFor(() =>
      expect(api.jira.outbox).toHaveBeenLastCalledWith('b1', {
        status: 'PENDING',
        cursor: undefined,
      })
    );
    const list = await screen.findByRole('list', { name: 'Outbox rows' });
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(1));
    expect(screen.queryByRole('button', { name: /^Requeue/ })).not.toBeInTheDocument();
  });

  it('requeues one dead row and reloads the list', async () => {
    api.jira.requeueOutbox.mockResolvedValue({ ...DEAD_MOVE, status: 'PENDING' });
    renderPanel();
    await screen.findByText('KAN-5');
    api.jira.outbox.mockClear();

    await userEvent.click(screen.getByRole('button', { name: 'Requeue KAN-5' }));

    expect(api.jira.requeueOutbox).toHaveBeenCalledWith('o1');
    await waitFor(() => expect(api.jira.outbox).toHaveBeenCalled());
  });

  it('shows why a requeue was refused (an earlier row of the card blocks it)', async () => {
    api.jira.requeueOutbox.mockRejectedValue(
      new ApiError(409, ['An earlier outbox row of this card is still dead'])
    );
    renderPanel();
    await screen.findByText('KAN-6');

    await userEvent.click(screen.getByRole('button', { name: 'Requeue KAN-6' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An earlier outbox row of this card is still dead'
    );
  });

  it('requeues every dead row and reports how many were skipped', async () => {
    api.jira.requeueDeadOutbox.mockResolvedValue({ requeued: 1, skipped: 1 });
    renderPanel();
    await screen.findByText('KAN-5');

    await userEvent.click(screen.getByRole('button', { name: 'Requeue all dead' }));

    expect(api.jira.requeueDeadOutbox).toHaveBeenCalledWith('b1');
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Requeued 1, skipped 1 (blocked by an earlier row of the same card).'
    );
  });

  it('says so when nothing is dead, and offers no bulk requeue', async () => {
    api.jira.outbox.mockResolvedValue({ items: [], nextCursor: null });
    renderPanel();
    expect(await screen.findByText('No DEAD rows.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Requeue all dead' })).not.toBeInTheDocument();
  });

  it('loads the next page with the cursor', async () => {
    api.jira.outbox
      .mockResolvedValueOnce({ items: [DEAD_MOVE], nextCursor: 'c2' })
      .mockResolvedValueOnce({ items: [DEAD_COMMENT], nextCursor: null });
    renderPanel();
    await screen.findByText('KAN-5');

    await userEvent.click(screen.getByRole('button', { name: 'Load more' }));

    expect(await screen.findByText('KAN-6')).toBeInTheDocument();
    expect(api.jira.outbox).toHaveBeenLastCalledWith('b1', { status: 'DEAD', cursor: 'c2' });
  });

  it('refetches when the Admin comes back to the page (a row may have died meanwhile)', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * 60 * 1000 } } });
    const view = render(
      <QueryClientProvider client={client}>
        <JiraOutboxPanel board={board} />
      </QueryClientProvider>
    );
    await screen.findByText('KAN-5');
    view.unmount();
    api.jira.outbox.mockClear();

    render(
      <QueryClientProvider client={client}>
        <JiraOutboxPanel board={board} />
      </QueryClientProvider>
    );

    await waitFor(() => expect(api.jira.outbox).toHaveBeenCalledTimes(1));
  });

  it('shows a load error', async () => {
    api.jira.outbox.mockRejectedValue(new ApiError(403, ['Forbidden']));
    renderPanel();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the outbox: Forbidden'
    );
  });
});
