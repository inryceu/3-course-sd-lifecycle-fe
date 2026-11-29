import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ApiError } from '../../api/client';
import { boardsApi, cardsApi, columnsApi } from '../../api/endpoints';
import type { BoardDetail } from '../../api/schema';
import { useWebSocket } from '../../hooks/useWebSocket';
import { useAuth } from '../auth';
import { CardDialog } from '../cards';
import { BoardHeader } from './BoardHeader';
import { ColumnView } from './ColumnView';
import { MembersPanel } from './MembersPanel';
import { membersKey, useMembers } from './use-members';
import { dropPosition, moveCardInBoard } from './move-card';

interface MoveInput {
  cardId: string;
  columnId: string;
  position: number;
}

export function BoardPage() {
  const { boardId = '' } = useParams<{ boardId: string }>();
  const queryKey = ['board', boardId];
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { joinBoard, leaveBoard, on, onConnect, status } = useWebSocket();
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const [openCardId, setOpenCardId] = useState<string | null>(null);
  const [newColumn, setNewColumn] = useState('');
  const [showMembers, setShowMembers] = useState(false);
  const { data: members = [] } = useMembers(boardId);

  const {
    data: board,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey,
    queryFn: () => boardsApi.get(boardId),
    enabled: !!boardId,
  });

  const refresh = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: ['board', boardId] }),
    [queryClient, boardId]
  );

  useEffect(() => {
    if (!boardId) return;
    // Refetch only after the server has put the socket in the room, so no change is missed in between.
    const join = () =>
      joinBoard(boardId, (ack) => {
        if (ack?.ok) refresh();
      });
    join();
    const offConnect = onConnect(join);

    // A move in flight already patches the cache and refetches on settle; a refetch now could
    // overwrite the optimistic position with the pre-move state.
    const onChange = () => {
      if (queryClient.isMutating({ mutationKey: ['move'] }) === 0) refresh();
    };
    const offs = (['card.created', 'card.updated', 'card.moved', 'board.updated'] as const).map(
      (type) => on(type, onChange)
    );
    // Comment and label deletions arrive as board.updated (ws-events.md).
    const refreshComments = () => void queryClient.invalidateQueries({ queryKey: ['comments'] });
    offs.push(
      on(
        'board.updated',
        () => void queryClient.invalidateQueries({ queryKey: ['labels', boardId] })
      ),
      on('board.updated', refreshComments),
      on('card.commented', refreshComments)
    );

    offs.push(
      on('member.removed', (event) => {
        if ((event.payload as { userId?: string }).userId === user?.id) {
          toast.error('You were removed from this board');
          navigate('/boards');
          // Never render the removed board from the cache again; the list must drop it too.
          queryClient.removeQueries({ queryKey: ['board', boardId] });
          void queryClient.invalidateQueries({ queryKey: ['boards'] });
        } else {
          void queryClient.invalidateQueries({ queryKey: membersKey(boardId) });
        }
      })
    );

    return () => {
      leaveBoard(boardId);
      offConnect();
      offs.forEach((off) => off());
    };
  }, [boardId, joinBoard, leaveBoard, on, onConnect, refresh, queryClient, user?.id, navigate]);

  const move = useMutation({
    mutationKey: ['move'],
    mutationFn: ({ cardId, columnId, position }: MoveInput) =>
      cardsApi.move(cardId, { columnId, position }),
    onMutate: async ({ cardId, columnId, position }) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData<BoardDetail>(queryKey);
      if (previous) {
        queryClient.setQueryData(queryKey, moveCardInBoard(previous, cardId, columnId, position));
      }
      return { previous };
    },
    onError: (_error, _input, context) => {
      if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
    },
    onSettled: refresh,
  });

  const addColumn = useMutation({
    mutationFn: (title: string) => columnsApi.create(boardId, { title }),
    onSuccess: () => {
      setNewColumn('');
      refresh();
    },
  });

  if (isLoading) return <p>Loading board...</p>;
  // The API answers 403 and 404 alike for boards the user may not see.
  const notFound = error instanceof ApiError && (error.status === 404 || error.status === 403);
  // A failed background refetch (expired session, network) keeps the loaded board on screen:
  // replacing it would unmount the open card dialog and drop what the user typed.
  if (isError && !board && !notFound) {
    return (
      <div role="alert">
        <p>Could not load the board.</p>
        <button type="button" className="btn-secondary text-sm mt-2" onClick={() => void refetch()}>
          Retry
        </button>
      </div>
    );
  }
  if (!board) return <p role="alert">Board not found.</p>;

  const canEditStructure = board.myRole === 'ADMIN';
  const canEditCards = board.myRole !== 'VIEWER';
  const openCard = board.columns.flatMap((c) => c.cards).find((c) => c.id === openCardId);

  const onDrop = (columnId: string, beforeCardId: string | null) => {
    const cardId = draggingCardId;
    setDraggingCardId(null);
    if (!cardId || !canEditCards) return;
    const position = dropPosition(board, cardId, columnId, beforeCardId);
    const card = board.columns.flatMap((c) => c.cards).find((c) => c.id === cardId);
    if (card && card.columnId === columnId && card.position === position) return;
    move.mutate({ cardId, columnId, position });
  };

  const onAddColumn = (event: FormEvent) => {
    event.preventDefault();
    if (newColumn.trim()) addColumn.mutate(newColumn.trim());
  };

  return (
    <div>
      <BoardHeader key={board.updatedAt} board={board} status={status} />
      <button
        type="button"
        className="btn-secondary text-sm mb-3"
        aria-expanded={showMembers}
        onClick={() => setShowMembers((v) => !v)}
      >
        Members ({members.length})
      </button>
      {showMembers && <MembersPanel boardId={board.id} isAdmin={canEditStructure} />}
      <div className="flex gap-4 overflow-x-auto pb-4 items-start scrollbar-thin">
        {board.columns.map((column, index) => (
          <ColumnView
            key={column.id}
            column={column}
            index={index}
            columnCount={board.columns.length}
            canEditStructure={canEditStructure}
            canEditCards={canEditCards}
            draggingCardId={draggingCardId}
            onDragStart={setDraggingCardId}
            onDrop={onDrop}
            members={members}
            onOpenCard={(card) => setOpenCardId(card.id)}
            onChanged={refresh}
          />
        ))}
        {canEditStructure && (
          <form onSubmit={onAddColumn} className="card p-3 w-64 shrink-0 space-y-2">
            <input
              aria-label="New column title"
              className="input text-sm"
              placeholder="New column"
              maxLength={255}
              value={newColumn}
              onChange={(e) => setNewColumn(e.target.value)}
            />
            <button
              type="submit"
              className="btn-primary text-sm w-full"
              disabled={!newColumn.trim() || addColumn.isPending}
            >
              Add column
            </button>
          </form>
        )}
      </div>

      {openCard && (
        <CardDialog
          key={openCard.id}
          card={openCard}
          columns={board.columns}
          members={members}
          canEdit={canEditCards}
          isAdmin={canEditStructure}
          onMove={(cardId, columnId) =>
            move.mutate({ cardId, columnId, position: dropPosition(board, cardId, columnId, null) })
          }
          onClose={() => setOpenCardId(null)}
          onChanged={refresh}
        />
      )}
    </div>
  );
}
