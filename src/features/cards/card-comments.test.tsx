import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { commentsApi } from '../../api/endpoints';
import { renderWithProviders } from '../../test-utils';
import { CardComments } from './CardComments';

vi.mock('../../api/endpoints', () => ({
  commentsApi: { list: vi.fn(), create: vi.fn(), delete: vi.fn() },
}));
vi.mock('../auth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));

const list = commentsApi.list as unknown as Mock;
const NOW = new Date('2026-11-26T12:00:00.000Z');

const comment = (syncedToJira: boolean, ageMs: number) => ({
  id: 'com1',
  cardId: 'c1',
  authorId: 'u1',
  text: 'Hello',
  syncedToJira,
  createdAt: new Date(NOW.getTime() - ageMs).toISOString(),
});

const renderComments = (jiraIssueKey: string | null = 'KAN-1') =>
  renderWithProviders(
    <CardComments cardId="c1" canEdit isAdmin={false} members={[]} jiraIssueKey={jiraIssueKey} />
  );

describe('CardComments Jira sync indicator', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(NOW);
    list.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows "Synced to Jira" for a mirrored comment', async () => {
    list.mockResolvedValue({ items: [comment(true, 60_000)] });
    renderComments();
    expect(await screen.findByText(/Synced to Jira/)).toBeInTheDocument();
  });

  it('shows "Jira sync pending" while the mirror is still within its budget', async () => {
    list.mockResolvedValue({ items: [comment(false, 1_000)] });
    renderComments();
    expect(await screen.findByText(/Jira sync pending/)).toBeInTheDocument();
    expect(screen.queryByText(/Queued for Jira, retrying/)).not.toBeInTheDocument();
  });

  it('shows "Queued for Jira, retrying" for an old comment that never synced', async () => {
    list.mockResolvedValue({ items: [comment(false, 60_000)] });
    renderComments();
    expect(await screen.findByText(/Queued for Jira, retrying/)).toBeInTheDocument();
    expect(screen.queryByText(/Jira sync pending/)).not.toBeInTheDocument();
  });

  it('turns pending into queued-for-retry after the grace and refetches once', async () => {
    list.mockResolvedValue({ items: [comment(false, 1_000)] });
    renderComments();
    expect(await screen.findByText(/Jira sync pending/)).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(1);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });

    expect(await screen.findByText(/Queued for Jira, retrying/)).toBeInTheDocument();
    expect(screen.queryByText(/Jira sync pending/)).not.toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(2);
  });

  it('shows nothing about Jira on a card that is not linked', async () => {
    list.mockResolvedValue({
      items: [comment(false, 60_000), { ...comment(true, 5_000), id: 'com2' }],
    });
    renderComments(null);
    await screen.findAllByText('Hello');
    expect(screen.queryByText(/Jira/)).not.toBeInTheDocument();
  });
});

describe('CardComments after a remote deletion (FE-2)', () => {
  const create = commentsApi.create as unknown as Mock;
  const mine = {
    id: 'com9',
    cardId: 'c1',
    authorId: 'u1',
    text: 'Written in this session',
    syncedToJira: false,
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    list.mockReset();
    create.mockReset();
  });

  it('drops a comment written in this session once a refetch no longer returns it', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    list.mockResolvedValue({ items: [] });
    create.mockResolvedValue(mine);
    render(
      <QueryClientProvider client={client}>
        <CardComments cardId="c1" canEdit isAdmin={false} members={[]} />
      </QueryClientProvider>
    );
    await screen.findByText('No comments yet.');

    await userEvent.type(screen.getByLabelText('New comment'), 'Written in this session');
    list.mockResolvedValue({ items: [mine] });
    await userEvent.click(screen.getByRole('button', { name: 'Add comment' }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Written in this session')).toBeInTheDocument();

    // An Admin deletes it elsewhere; BoardPage invalidates ['comments'] on board.updated.
    list.mockResolvedValue({ items: [] });
    await act(() => client.invalidateQueries({ queryKey: ['comments'] }));

    await waitFor(() =>
      expect(screen.queryByText('Written in this session')).not.toBeInTheDocument()
    );
  });

  it('keeps a comment of this session while older pages are still unloaded', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    list.mockResolvedValue({ items: [{ ...mine, id: 'old', text: 'Oldest' }], nextCursor: 'p2' });
    create.mockResolvedValue(mine);
    render(
      <QueryClientProvider client={client}>
        <CardComments cardId="c1" canEdit isAdmin={false} members={[]} />
      </QueryClientProvider>
    );
    await screen.findByText('Oldest');

    await userEvent.type(screen.getByLabelText('New comment'), 'Written in this session');
    await userEvent.click(screen.getByRole('button', { name: 'Add comment' }));
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    await act(() => client.invalidateQueries({ queryKey: ['comments'] }));

    expect(screen.getByText('Written in this session')).toBeInTheDocument();
  });
});
