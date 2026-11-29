import { act, render, screen } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ColumnType } from '../../api/schema';
import { ColumnView } from './ColumnView';

vi.mock('../../api/endpoints', () => ({
  columnsApi: { update: vi.fn(), reorder: vi.fn(), delete: vi.fn() },
  cardsApi: { create: vi.fn() },
}));

function card(id: string, title: string, deadline?: string) {
  return {
    id,
    boardId: 'b1',
    columnId: 'col1',
    title,
    position: 0,
    labelIds: [],
    createdAt: '',
    updatedAt: '',
    deadline,
  };
}

function renderColumn(cards: ReturnType<typeof card>[], type: ColumnType = 'TODO') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ColumnView
        column={{ id: 'col1', boardId: 'b1', title: 'Column', type, position: 0, cards }}
        index={0}
        columnCount={1}
        canEditStructure={true}
        canEditCards={true}
        draggingCardId={null}
        onDragStart={vi.fn()}
        onDrop={vi.fn()}
        members={[]}
        onOpenCard={vi.fn()}
        onChanged={vi.fn()}
      />
    </QueryClientProvider>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

// Deadlines are calendar dates stored as UTC midnight; the process zone is Europe/Kyiv (UTC+2 in
// March), or America/New_York with VITEST_TZ (see vitest.config.ts). Assertions hold in both.
const DUE = '2027-03-15T00:00:00.000Z';
const setNow = (iso: string) => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.setSystemTime(new Date(iso));
};

describe('ColumnView - Deadline Badges', () => {
  it('shows the deadline date the dialog shows, in any time zone (FE-3)', () => {
    setNow('2027-03-10T12:00:00Z');
    renderColumn([card('c1', 'Dated', DUE)]);
    expect(screen.getByText(/^Due /)).toHaveTextContent(
      `Due ${new Date(Date.UTC(2027, 2, 15)).toLocaleDateString(undefined, { timeZone: 'UTC' })}`
    );
    expect(screen.getByText(/^Due /)).toHaveTextContent(/15/);
  });

  it('is not overdue during its own due day (FE-3)', () => {
    // Midday UTC of the due day: 08:00 in New York, 14:00 in Kyiv.
    setNow('2027-03-15T12:00:00Z');
    renderColumn([card('c1', 'Due today', DUE)]);
    expect(screen.getByText('Due soon')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
  });

  it('shows Due soon the day before and Overdue the day after', () => {
    setNow('2027-03-14T12:00:00Z');
    renderColumn([
      card('c1', 'Tomorrow', DUE),
      card('c2', 'Yesterday', '2027-03-13T00:00:00.000Z'),
    ]);
    expect(screen.getByText('Due soon')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('shows no badge without a deadline or when it is two or more days away', () => {
    setNow('2027-03-13T12:00:00Z');
    renderColumn([card('c1', 'No deadline'), card('c2', 'Far away', DUE)]);

    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    expect(screen.queryByText('Due soon')).not.toBeInTheDocument();
  });

  it('shows no deadline badge for cards in a DONE column', () => {
    setNow('2027-03-15T12:00:00Z');
    renderColumn(
      [card('c1', 'Finished late', '2027-03-01T00:00:00.000Z'), card('c2', 'Finished early', DUE)],
      'DONE'
    );

    expect(screen.getByText('Finished late')).toBeInTheDocument();
    expect(screen.queryByText('Overdue')).not.toBeInTheDocument();
    expect(screen.queryByText('Due soon')).not.toBeInTheDocument();
  });

  it('turns Due soon into Overdue at the local midnight without another render from outside', () => {
    vi.useFakeTimers();
    // One minute before the user's midnight after the due day, in the process zone.
    vi.setSystemTime(new Date(2027, 2, 15, 23, 59, 30));
    renderColumn([card('c1', 'Ticking', DUE)]);
    expect(screen.getByText('Due soon')).toBeInTheDocument();

    act(() => void vi.advanceTimersByTime(60_000));

    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.queryByText('Due soon')).not.toBeInTheDocument();
  });

  it('lets the deadline row wrap in a narrow column', () => {
    setNow('2027-03-15T12:00:00Z');
    renderColumn([card('c1', 'Soon', DUE)]);
    expect(screen.getByText('Due soon').parentElement).toHaveClass('flex-wrap');
  });
});
