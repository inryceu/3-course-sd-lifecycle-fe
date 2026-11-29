import { api } from './client';
import type { RequestOptions } from './client';
import type { components } from './api.generated';
import type {
  AuthResponse,
  Board,
  BoardDetail,
  Card,
  Column,
  JiraConflict,
  JiraConflictPage,
  JiraConnectionStatus,
  JiraImportResult,
  JiraMapping,
  JiraProject,
  JiraStatusMapping,
  Member,
  Notification,
  NotificationPage,
  JiraOAuthCallbackResponse,
  JiraOAuthStartResponse,
  LoginRequest,
  RegisterRequest,
  ResolveJiraConflictRequest,
  User,
  Label,
  JiraSyncLogPage,
  JiraSyncStatus,
  OutboxEntry,
  OutboxPage,
  OutboxRequeueSummary,
} from './schema';

type Schemas = components['schemas'];

/** Routes and shapes follow docs/api/openapi.yaml (synced from the backend). */

export const authApi = {
  login: (data: LoginRequest) => api.post<AuthResponse>('/auth/login', data, { silent: true }),

  register: (data: RegisterRequest) =>
    api.post<AuthResponse>('/auth/register', data, { silent: true }),

  me: (options?: RequestOptions) => api.get<User>('/auth/me', options),
};

export const boardsApi = {
  list: () => api.get<Board[]>('/boards'),

  get: (boardId: string) => api.get<BoardDetail>(`/boards/${boardId}`),

  create: (data: Schemas['CreateBoardRequest']) => api.post<BoardDetail>('/boards', data),

  update: (boardId: string, data: Schemas['UpdateBoardRequest']) =>
    api.patch<Board>(`/boards/${boardId}`, data),

  delete: (boardId: string) => api.delete<void>(`/boards/${boardId}`),
};

export const columnsApi = {
  listByBoard: (boardId: string) => api.get<Column[]>(`/boards/${boardId}/columns`),

  create: (boardId: string, data: Schemas['CreateColumnRequest']) =>
    api.post<Column>(`/boards/${boardId}/columns`, data),

  update: (columnId: string, data: Schemas['UpdateColumnRequest']) =>
    api.patch<Column>(`/columns/${columnId}`, data),

  reorder: (columnId: string, position: number) =>
    api.patch<Column[]>(`/columns/${columnId}/reorder`, { position }),

  delete: (columnId: string) => api.delete<void>(`/columns/${columnId}`),
};

export const cardsApi = {
  listByColumn: (columnId: string) => api.get<Card[]>(`/columns/${columnId}/cards`),

  get: (cardId: string) => api.get<Card>(`/cards/${cardId}`),

  create: (columnId: string, data: Schemas['CreateCardRequest']) =>
    api.post<Card>(`/columns/${columnId}/cards`, data),

  update: (cardId: string, data: Schemas['UpdateCardRequest']) =>
    api.patch<Card>(`/cards/${cardId}`, data),

  move: (cardId: string, data: Schemas['MoveCardRequest']) =>
    api.patch<Card>(`/cards/${cardId}/move`, data),

  assign: (cardId: string, assigneeId: string | null) =>
    api.put<Card>(`/cards/${cardId}/assignee`, { assigneeId }),

  delete: (cardId: string) => api.delete<void>(`/cards/${cardId}`),
};

export const membersApi = {
  list: (boardId: string) => api.get<Member[]>(`/boards/${boardId}/members`),

  invite: (boardId: string, data: Schemas['InviteMemberRequest']) =>
    api.post<Member>(`/boards/${boardId}/members`, data),

  changeRole: (boardId: string, userId: string, role: Schemas['BoardRole']) =>
    api.patch<Member>(`/boards/${boardId}/members/${userId}`, { role }),

  remove: (boardId: string, userId: string) =>
    api.delete<void>(`/boards/${boardId}/members/${userId}`),
};

export const notificationsApi = {
  /** Newest first; the first page (default 50) is enough for the header bell. */
  list: () => api.get<NotificationPage>('/notifications'),

  markRead: (notificationId: string) =>
    api.post<Notification>(`/notifications/${notificationId}/read`),
};

export const jiraApi = {
  startOAuth: (boardId: string) =>
    api.get<JiraOAuthStartResponse>(`/jira/oauth/start?boardId=${encodeURIComponent(boardId)}`),

  completeOAuth: (params: { code?: string; state: string; error?: string }) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) query.set(key, value);
    });
    // The callback page renders the error itself.
    return api.get<JiraOAuthCallbackResponse>(`/jira/oauth/callback?${query.toString()}`, {
      silent: true,
    });
  },

  connection: (boardId: string) =>
    api.get<JiraConnectionStatus>(`/jira/connection?boardId=${encodeURIComponent(boardId)}`),

  disconnect: (boardId: string) =>
    api.delete<void>(`/jira/connection?boardId=${encodeURIComponent(boardId)}`),

  listMappings: (boardId: string) =>
    api.get<JiraMapping[]>(`/jira/mappings?boardId=${encodeURIComponent(boardId)}`),

  /** Silent: the import panel falls back to typing the key when the list is unavailable. */
  projects: (boardId: string) =>
    api.get<JiraProject[]>(`/jira/projects?boardId=${encodeURIComponent(boardId)}`, {
      silent: true,
    }),

  importIssues: (boardId: string, projectKey?: string) =>
    api.post<JiraImportResult>('/jira/import', { boardId, projectKey }),

  statusMappings: (boardId: string) =>
    api.get<JiraStatusMapping[]>(`/jira/status-mappings?boardId=${encodeURIComponent(boardId)}`, {
      silent: true,
    }),

  saveStatusMappings: (boardId: string, mappings: { jiraStatusId: string; columnId: string }[]) =>
    api.put<JiraStatusMapping[]>('/jira/status-mappings', { boardId, mappings }),

  conflicts: (boardId: string, cursor?: string) =>
    api.get<JiraConflictPage>(
      `/jira/conflicts?boardId=${encodeURIComponent(boardId)}` +
        (cursor ? `&cursor=${encodeURIComponent(cursor)}` : '')
    ),

  resolveConflict: (conflictId: string, resolution: ResolveJiraConflictRequest['resolution']) =>
    api.post<JiraConflict>(`/jira/conflicts/${conflictId}/resolve`, { resolution }),

  syncLogs: (
    boardId: string,
    params?: { status?: JiraSyncStatus; limit?: number; cursor?: string }
  ) => {
    const query = new URLSearchParams();
    query.set('boardId', boardId);
    if (params?.status) query.set('status', params.status);
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.cursor) query.set('cursor', params.cursor);
    return api.get<JiraSyncLogPage>(`/jira/sync-logs?${query.toString()}`);
  },

  outbox: (boardId: string, params: { status: OutboxEntry['status']; cursor?: string }) => {
    const query = new URLSearchParams({ boardId, status: params.status });
    if (params.cursor) query.set('cursor', params.cursor);
    return api.get<OutboxPage>(`/jira/sync/outbox?${query.toString()}`);
  },

  requeueOutbox: (outboxId: string) =>
    api.post<OutboxEntry>(`/jira/sync/outbox/${outboxId}/requeue`, undefined, { silent: true }),

  requeueDeadOutbox: (boardId: string) =>
    api.post<OutboxRequeueSummary>(
      `/jira/sync/outbox/requeue-dead?boardId=${encodeURIComponent(boardId)}`
    ),
};

export const labelsApi = {
  list: (boardId: string) => api.get<Label[]>(`/boards/${boardId}/labels`),

  create: (boardId: string, data: Schemas['CreateLabelRequest']) =>
    api.post<Label>(`/boards/${boardId}/labels`, data),

  update: (labelId: string, data: Schemas['UpdateLabelRequest']) =>
    api.patch<Label>(`/labels/${labelId}`, data),

  delete: (labelId: string) => api.delete<void>(`/labels/${labelId}`),

  attach: (cardId: string, labelId: string) =>
    api.put<Card>(`/cards/${cardId}/labels/${labelId}`, {}),

  detach: (cardId: string, labelId: string) =>
    api.delete<Card>(`/cards/${cardId}/labels/${labelId}`),
};

export const commentsApi = {
  list: (cardId: string, cursor?: string) =>
    api.get<Schemas['CommentPage']>(
      `/cards/${cardId}/comments?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    ),

  create: (cardId: string, text: string) =>
    api.post<Schemas['Comment']>(`/cards/${cardId}/comments`, { text }),

  delete: (cardId: string, commentId: string) =>
    api.delete<void>(`/cards/${cardId}/comments/${commentId}`),
};
