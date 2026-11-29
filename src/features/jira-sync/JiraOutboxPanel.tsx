import { useState } from 'react';
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { jiraApi } from '../../api/endpoints';
import type { Board, OutboxEntry } from '../../api/schema';
import { errorMessage } from '../cards';

type Status = Extract<OutboxEntry['status'], 'DEAD' | 'PENDING'>;
const FILTERS: Status[] = ['DEAD', 'PENDING'];

/**
 * Outbound Jira changes of the board that are stuck (Admin). A `jira.sync.failed` notification
 * links here: a DEAD row blocks later rows of its card until it is requeued.
 */
export function JiraOutboxPanel({ board }: { board: Board }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('DEAD');
  const [summary, setSummary] = useState('');
  const queryKey = ['jira-outbox', board.id];

  const { data, isLoading, isError, error, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: [...queryKey, status],
      queryFn: ({ pageParam }) => jiraApi.outbox(board.id, { status, cursor: pageParam }),
      initialPageParam: undefined as string | undefined,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
      // A `jira.sync.failed` notification links here: a cached list of minutes ago must not hide the new row.
      staleTime: 0,
    });
  const rows = (data?.pages ?? []).flatMap((page) => page.items);
  const reload = () => void queryClient.invalidateQueries({ queryKey });

  const requeue = useMutation({
    mutationFn: (outboxId: string) => jiraApi.requeueOutbox(outboxId),
    onSuccess: reload,
  });
  const requeueAll = useMutation({
    mutationFn: () => jiraApi.requeueDeadOutbox(board.id),
    onSuccess: ({ requeued, skipped }) => {
      setSummary(
        `Requeued ${requeued}` +
          (skipped ? `, skipped ${skipped} (blocked by an earlier row of the same card).` : '.')
      );
      reload();
    },
  });

  return (
    <section className="mt-4 border-t pt-4" aria-label="Jira outbox">
      <h3 className="text-sm font-semibold mb-2">Outgoing Jira changes</h3>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex gap-2" role="group" aria-label="Filter outbox by status">
          {FILTERS.map((filter) => (
            <button
              key={filter}
              type="button"
              aria-pressed={status === filter}
              className={`btn-xs ${
                status === filter
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
              onClick={() => setStatus(filter)}
            >
              {filter}
            </button>
          ))}
        </div>
        {status === 'DEAD' && rows.length > 0 && (
          <button
            type="button"
            className="btn-secondary text-xs"
            disabled={requeueAll.isPending}
            onClick={() => requeueAll.mutate()}
          >
            Requeue all dead
          </button>
        )}
      </div>

      {summary && (
        <p role="status" className="text-sm text-gray-700 mb-2">
          {summary}
        </p>
      )}
      {(requeue.isError || requeueAll.isError) && (
        <p role="alert" className="text-sm text-red-600 mb-2">
          {errorMessage(requeue.error ?? requeueAll.error)}
        </p>
      )}

      {isLoading && <p className="text-sm text-gray-500">Loading the outbox...</p>}
      {isError && (
        <p role="alert" className="text-sm text-red-600">
          Could not load the outbox: {error.message}
        </p>
      )}
      {!isLoading && !isError && rows.length === 0 && (
        <p className="text-sm text-gray-500">No {status} rows.</p>
      )}

      {rows.length > 0 && (
        <ul className="space-y-2" aria-label="Outbox rows">
          {rows.map((row) => (
            <li key={row.id} className="p-3 rounded-lg border bg-gray-50 border-gray-200 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-mono text-gray-800">{row.jiraIssueKey ?? 'Unlinked'}</span>{' '}
                  {row.operation === 'ADD_COMMENT' ? 'Comment' : 'Status move'} · {row.attempts}{' '}
                  attempts
                  {row.errorCode && <span className="text-red-700"> · {row.errorCode}</span>}
                </span>
                {row.status === 'DEAD' && (
                  <button
                    type="button"
                    className="btn-primary text-xs"
                    aria-label={`Requeue ${row.jiraIssueKey ?? row.id}`}
                    disabled={requeue.isPending}
                    onClick={() => requeue.mutate(row.id)}
                  >
                    Requeue
                  </button>
                )}
              </div>
              {row.lastError && <p className="mt-1 font-mono text-red-700">{row.lastError}</p>}
              <p className="mt-1 text-gray-500">
                Queued {new Date(row.createdAt).toLocaleString()}
                {row.deadAt && `, failed ${new Date(row.deadAt).toLocaleString()}`}
              </p>
            </li>
          ))}
        </ul>
      )}

      {hasNextPage && (
        <button
          type="button"
          className="btn-secondary text-xs mt-3"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          Load more
        </button>
      )}
    </section>
  );
}
