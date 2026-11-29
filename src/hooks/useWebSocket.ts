import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { ReactNode } from 'react';
import { io } from 'socket.io-client';
import type { Socket } from 'socket.io-client';
import { useAuth } from '../features/auth';
import { api, ApiError } from '../api/client';
import { authApi } from '../api/endpoints';

/** Event names of docs/api/ws-events.md; the Socket.IO event name equals the envelope `type`. */
export const BOARD_EVENT_TYPES = [
  'card.created',
  'card.updated',
  'card.moved',
  'card.commented',
  'board.updated',
  'member.removed',
  'notification.created',
] as const;

export type BoardEventType = (typeof BOARD_EVENT_TYPES)[number];

export interface RealtimeEvent<T = unknown> {
  type: BoardEventType;
  boardId: string;
  actorId?: string;
  origin: 'user' | 'jira';
  occurredAt: string;
  payload: T;
}

export type ConnectionStatus = 'connecting' | 'connected' | 'offline';

/** Ack of `board:join`: `{ ok: false, error: 'forbidden' }` for a non-member. */
export type JoinAck = { ok: boolean; error?: string } | undefined;

/** Retry delay when socket.io-client has stopped reconnecting (rejected handshake, server-side close). */
const MANUAL_RETRY_MS = 5000;

type EventHandler = (event: RealtimeEvent) => void;

const WS_ORIGIN = (import.meta.env.VITE_WS_URL as string | undefined) || window.location.origin;

/** The gateway rejects a missing, expired or unknown-user token with this `connect_error` message. */
const AUTH_ERROR = 'unauthorized';

function useSocketConnection() {
  const socketRef = useRef<Socket | null>(null);
  const { isAuthenticated, accessToken, expireSession } = useAuth();
  const handlersRef = useRef<Map<BoardEventType, Set<EventHandler>>>(new Map());
  const connectHandlersRef = useRef<Set<() => void>>(new Set());
  const [status, setStatus] = useState<ConnectionStatus>('connecting');

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      return;
    }

    setStatus('connecting');
    const socket = io(`${WS_ORIGIN}/realtime`, {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    socketRef.current = socket;

    // Reconnection never gives up by itself; this covers the cases where socket.io-client stops
    // (handshake rejected by the server, server-initiated close).
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let authExpired = false;
    let closed = false;
    const retryLater = () => {
      if (authExpired || closed || socket.active || retryTimer) return;
      retryTimer = setTimeout(() => {
        retryTimer = undefined;
        socket.connect();
      }, MANUAL_RETRY_MS);
    };

    socket.on('connect', () => {
      setStatus('connected');
      // Events caused by our own REST calls are not echoed back to this socket.
      api.setSocketId(socket.id ?? null);
      connectHandlersRef.current.forEach((handler) => handler());
    });

    socket.on('disconnect', () => {
      setStatus('offline');
      api.setSocketId(null);
      retryLater();
    });

    // The gateway emits this when the token's `exp` passes, then closes the socket.
    socket.on('auth.expired', () => {
      authExpired = true;
      socket.disconnect();
      expireSession();
    });

    socket.on('connect_error', (error: Error) => {
      setStatus('offline');
      // The gateway also answers 'unauthorized' when verifying the token failed (database down), so
      // ask REST before ending the session: a 401 there expires it (API client handler), anything
      // else is a transient error and the socket retries.
      if (error?.message === AUTH_ERROR) {
        authApi.me({ silent: true }).then(retryLater, (err: unknown) => {
          if (!(err instanceof ApiError && err.status === 401)) retryLater();
        });
        return;
      }
      retryLater();
    });

    BOARD_EVENT_TYPES.forEach((type) => {
      socket.on(type, (event: RealtimeEvent) => {
        handlersRef.current.get(type)?.forEach((handler) => handler(event));
      });
    });

    return () => {
      closed = true;
      clearTimeout(retryTimer);
      api.setSocketId(null);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [isAuthenticated, accessToken, expireSession]);

  /** No-op while disconnected: the `connect` handler joins again, with the same board. */
  const joinBoard = useCallback((boardId: string, onAck?: (ack: JoinAck) => void) => {
    const socket = socketRef.current;
    if (!socket?.connected) return;
    socket.emit('board:join', { boardId }, (ack: JoinAck) => onAck?.(ack));
  }, []);

  const leaveBoard = useCallback((boardId: string) => {
    socketRef.current?.emit('board:leave', { boardId });
  }, []);

  const on = useCallback((type: BoardEventType, handler: EventHandler) => {
    const handlers = handlersRef.current.get(type) ?? new Set<EventHandler>();
    handlers.add(handler);
    handlersRef.current.set(type, handlers);

    return () => {
      handlersRef.current.get(type)?.delete(handler);
    };
  }, []);

  const onConnect = useCallback((handler: () => void) => {
    connectHandlersRef.current.add(handler);
    return () => {
      connectHandlersRef.current.delete(handler);
    };
  }, []);

  return useMemo(
    () => ({ joinBoard, leaveBoard, on, onConnect, status, isConnected: status === 'connected' }),
    [joinBoard, leaveBoard, on, onConnect, status]
  );
}

type Realtime = ReturnType<typeof useSocketConnection>;

const RealtimeContext = createContext<Realtime | null>(null);

/**
 * One Socket.IO connection per tab, shared by the header bell and the board page: a socket per
 * consumer doubled the connections and let the wrong socket's id end up in `X-Socket-Id`.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  return createElement(RealtimeContext.Provider, { value: useSocketConnection() }, children);
}

export function useWebSocket(): Realtime {
  const realtime = useContext(RealtimeContext);
  if (!realtime) throw new Error('useWebSocket must be used within a RealtimeProvider');
  return realtime;
}
