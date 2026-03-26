import { createClient, type Client, type Sink } from 'graphql-ws';

export type Maybe<T> = T | null;
export type ISODateTime = string;

export type ConversationType = 'DM' | 'REQUEST_GROUP' | 'ADMIN_CHANNEL';
export type ConversationVisibility = 'PRIVATE' | 'ORG_INTERNAL';
export type MemberRole = 'ORG_ADMIN' | 'SUB_ADMIN' | 'MODERATOR' | 'MEMBER';
export type MembershipStatus = 'ACTIVE' | 'LEFT' | 'REMOVED';
export type MessageKind = 'TEXT' | 'SYSTEM' | 'FILE';
export type ReportTargetType = 'MESSAGE' | 'USER';
export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED_ACTIONED' | 'RESOLVED_DISMISSED';
export type BanSubjectType = 'USER' | 'IP';
export type BanScopeType = 'ORG' | 'CONVERSATION';
export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'WEBHOOK';
export type NotificationCategory = 'DM' | 'MENTION' | 'REQUEST_GROUP' | 'ADMIN_ALERT' | 'MODERATION';
export type PresenceState = 'ONLINE' | 'OFFLINE' | 'AWAY';

export interface User {
  orgId: string;
  userId: string;
  displayName: string;
  avatarUrl: Maybe<string>;
  role: MemberRole;
  status: Maybe<PresenceState>;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Conversation {
  orgId: string;
  conversationId: string;
  type: ConversationType;
  visibility: ConversationVisibility;
  title: Maybe<string>;
  createdBy: string;
  externalRef: Maybe<string>;
  lastMessageAt: Maybe<ISODateTime>;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface ConversationMember {
  orgId: string;
  conversationId: string;
  userId: string;
  role: MemberRole;
  status: MembershipStatus;
  joinedAt: ISODateTime;
  muted: boolean;
}

export interface Attachment {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  url: Maybe<string>;
}

export interface Message {
  orgId: string;
  conversationId: string;
  messageId: string;
  senderUserId: string;
  kind: MessageKind;
  body: Maybe<string>;
  attachments: Maybe<Attachment[]>;
  isEdited: boolean;
  editedAt: Maybe<ISODateTime>;
  isRemoved: boolean;
  removedAt: Maybe<ISODateTime>;
  removedBy: Maybe<string>;
  removeReason: Maybe<string>;
  clientMessageId: Maybe<string>;
  ipHash: Maybe<string>;
  requestFingerprint: Maybe<string>;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Report {
  orgId: string;
  reportId: string;
  targetType: ReportTargetType;
  targetId: string;
  conversationId: Maybe<string>;
  messageId: Maybe<string>;
  reportedUserId: Maybe<string>;
  reporterUserId: string;
  reasonCode: string;
  reasonText: Maybe<string>;
  status: ReportStatus;
  assignedTo: Maybe<string>;
  resolutionNote: Maybe<string>;
  resolvedBy: Maybe<string>;
  resolvedAt: Maybe<ISODateTime>;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface Ban {
  orgId: string;
  banId: string;
  subjectType: BanSubjectType;
  subjectId: string;
  scopeType: BanScopeType;
  conversationId: Maybe<string>;
  reasonCode: string;
  reasonText: Maybe<string>;
  createdBy: string;
  createdAt: ISODateTime;
  expiresAt: Maybe<ISODateTime>;
  revokedAt: Maybe<ISODateTime>;
  revokedBy: Maybe<string>;
  active: boolean;
}

export interface NotificationPreference {
  orgId: string;
  userId: string;
  channelsEnabled: NotificationChannel[];
  categoriesEnabled: NotificationCategory[];
  emailAddress: Maybe<string>;
  webhookUrl: Maybe<string>;
  quietHoursStart: Maybe<string>;
  quietHoursEnd: Maybe<string>;
  timezone: Maybe<string>;
  digestMode: boolean;
  updatedAt: ISODateTime;
}

export interface Connection<T> {
  items: T[];
  nextToken: Maybe<string>;
}

export interface CreateConversationInput {
  type: ConversationType;
  visibility?: ConversationVisibility;
  title?: string;
  memberUserIds: string[];
  externalRef?: string;
}

export interface CreateDmInput {
  otherUserId: string;
}

export interface CreateRequestGroupInput {
  requesterUserId: string;
  helperUserIds: string[];
  externalRef: string;
  title?: string;
}

export interface AttachmentInput {
  attachmentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
}

export interface SendMessageInput {
  conversationId: string;
  body?: string;
  kind?: MessageKind;
  attachments?: AttachmentInput[];
  clientMessageId?: string;
}

export interface EditMessageInput {
  conversationId: string;
  messageId: string;
  body: string;
}

export interface RemoveMessageInput {
  conversationId: string;
  messageId: string;
  reason: string;
}

export interface AddConversationMembersInput {
  conversationId: string;
  memberUserIds: string[];
}

export interface RemoveConversationMemberInput {
  conversationId: string;
  userId: string;
}

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  conversationId?: string;
  reasonCode: string;
  reasonText?: string;
}

export interface ResolveReportInput {
  reportId: string;
  status: ReportStatus;
  resolutionNote?: string;
}

export interface CreateBanInput {
  subjectType: BanSubjectType;
  subjectId: string;
  scopeType?: BanScopeType;
  conversationId?: string;
  reasonCode: string;
  reasonText?: string;
  expiresAt?: ISODateTime;
}

export interface RevokeBanInput {
  banId: string;
}

export interface UpdateNotificationPreferenceInput {
  channelsEnabled: NotificationChannel[];
  categoriesEnabled: NotificationCategory[];
  emailAddress?: string;
  webhookUrl?: string;
  quietHoursStart?: string;
  quietHoursEnd?: string;
  timezone?: string;
  digestMode: boolean;
}

export type TokenProvider = () => string | Promise<string>;

export interface OpenChannelClientConfig {
  httpUrl: string;
  wsUrl: string;
  tokenProvider: TokenProvider;
  fetchImpl?: typeof fetch;
}

interface GraphQLErrorPayload {
  message: string;
}

export class OpenChannelError extends Error {
  constructor(message: string, public readonly status?: number, public readonly errors?: GraphQLErrorPayload[]) {
    super(message);
    this.name = 'OpenChannelError';
  }
}

const FRAGMENTS = {
  user: 'orgId userId displayName avatarUrl role status createdAt updatedAt',
  conversation:
    'orgId conversationId type visibility title createdBy externalRef lastMessageAt createdAt updatedAt',
  conversationMember: 'orgId conversationId userId role status joinedAt muted',
  attachment: 'attachmentId fileName mimeType sizeBytes storageKey url',
  message:
    'orgId conversationId messageId senderUserId kind body attachments { attachmentId fileName mimeType sizeBytes storageKey url } isEdited editedAt isRemoved removedAt removedBy removeReason clientMessageId ipHash requestFingerprint createdAt updatedAt',
  report:
    'orgId reportId targetType targetId conversationId messageId reportedUserId reporterUserId reasonCode reasonText status assignedTo resolutionNote resolvedBy resolvedAt createdAt updatedAt',
  ban:
    'orgId banId subjectType subjectId scopeType conversationId reasonCode reasonText createdBy createdAt expiresAt revokedAt revokedBy active',
  notificationPreference:
    'orgId userId channelsEnabled categoriesEnabled emailAddress webhookUrl quietHoursStart quietHoursEnd timezone digestMode updatedAt'
} as const;

/** OpenChannel GraphQL SDK for browser/Node runtimes. */
export class OpenChannelClient {
  private wsClient?: Client;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly config: OpenChannelClientConfig) {
    if (!config.httpUrl || !config.wsUrl) {
      throw new OpenChannelError('OpenChannelClient requires both httpUrl and wsUrl');
    }
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  /** Close active websocket connection. Safe to call multiple times. */
  public disconnect(): void {
    this.wsClient?.dispose();
    this.wsClient = undefined;
  }

  /** Force a fresh websocket connection for future subscriptions. */
  public reconnect(): void {
    this.disconnect();
    this.ensureWsClient();
  }

  private ensureWsClient(): Client {
    if (!this.wsClient) {
      this.wsClient = createClient({
        url: this.config.wsUrl,
        lazy: true,
        retryAttempts: 5,
        shouldRetry: () => true,
        connectionParams: async () => ({ authorization: await this.config.tokenProvider() })
      });
    }
    return this.wsClient;
  }

  private async request<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    const token = await this.config.tokenProvider();
    const res = await this.fetchImpl(this.config.httpUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: token
      },
      body: JSON.stringify({ query, variables })
    });

    const payload = (await res.json()) as { data?: T; errors?: GraphQLErrorPayload[] };

    if (!res.ok) {
      throw new OpenChannelError(`OpenChannel request failed with ${res.status}`, res.status, payload.errors);
    }
    if (payload.errors?.length) {
      throw new OpenChannelError(payload.errors[0]?.message ?? 'Unknown GraphQL error', res.status, payload.errors);
    }
    if (!payload.data) {
      throw new OpenChannelError('OpenChannel response did not contain data', res.status);
    }

    return payload.data;
  }

  private subscribe<T>(query: string, variables: Record<string, unknown>, sink: Sink<T>): () => void {
    return this.ensureWsClient().subscribe({ query, variables }, sink as Sink<any>);
  }

  /** Returns the currently authenticated user profile. */
  public async me(): Promise<Maybe<User>> {
    const data = await this.request<{ me: Maybe<User> }>(`query Me { me { ${FRAGMENTS.user} } }`);
    return data.me;
  }

  /** Fetches a user by userId. */
  public async getUser(userId: string): Promise<Maybe<User>> {
    const data = await this.request<{ getUser: Maybe<User> }>(`query GetUser($userId: ID!) { getUser(userId: $userId) { ${FRAGMENTS.user} } }`, { userId });
    return data.getUser;
  }

  /** Fetches a single conversation by id. */
  public async getConversation(conversationId: string): Promise<Maybe<Conversation>> {
    const data = await this.request<{ getConversation: Maybe<Conversation> }>(
      `query GetConversation($conversationId: ID!) { getConversation(conversationId: $conversationId) { ${FRAGMENTS.conversation} } }`,
      { conversationId }
    );
    return data.getConversation;
  }

  /** Lists conversations for the current user. */
  public async listMyConversations(limit = 20, nextToken?: string): Promise<Connection<Conversation>> {
    const data = await this.request<{ listMyConversations: Connection<Conversation> }>(
      `query ListMyConversations($limit: Int, $nextToken: String) { listMyConversations(limit: $limit, nextToken: $nextToken) { items { ${FRAGMENTS.conversation} } nextToken } }`,
      { limit, nextToken }
    );
    return data.listMyConversations;
  }

  /** Lists members in a conversation. */
  public async listConversationMembers(conversationId: string): Promise<ConversationMember[]> {
    const data = await this.request<{ listConversationMembers: ConversationMember[] }>(
      `query ListConversationMembers($conversationId: ID!) { listConversationMembers(conversationId: $conversationId) { ${FRAGMENTS.conversationMember} } }`,
      { conversationId }
    );
    return data.listConversationMembers;
  }

  /** Lists messages in reverse-chronological order as provided by API. */
  public async listMessages(conversationId: string, limit = 30, nextToken?: string): Promise<Connection<Message>> {
    const data = await this.request<{ listMessages: Connection<Message> }>(
      `query ListMessages($conversationId: ID!, $limit: Int, $nextToken: String) { listMessages(conversationId: $conversationId, limit: $limit, nextToken: $nextToken) { items { ${FRAGMENTS.message} } nextToken } }`,
      { conversationId, limit, nextToken }
    );
    return data.listMessages;
  }

  /** Lists moderation reports (moderator roles only). */
  public async listReports(status?: ReportStatus, limit = 20, nextToken?: string): Promise<Connection<Report>> {
    const data = await this.request<{ listReports: Connection<Report> }>(
      `query ListReports($status: ReportStatus, $limit: Int, $nextToken: String) { listReports(status: $status, limit: $limit, nextToken: $nextToken) { items { ${FRAGMENTS.report} } nextToken } }`,
      { status, limit, nextToken }
    );
    return data.listReports;
  }

  /** Lists bans with optional filters (moderator roles only). */
  public async listBans(
    subjectType?: BanSubjectType,
    subjectId?: string,
    activeOnly = true,
    limit = 20,
    nextToken?: string
  ): Promise<Connection<Ban>> {
    const data = await this.request<{ listBans: Connection<Ban> }>(
      `query ListBans($subjectType: BanSubjectType, $subjectId: ID, $activeOnly: Boolean, $limit: Int, $nextToken: String) { listBans(subjectType: $subjectType, subjectId: $subjectId, activeOnly: $activeOnly, limit: $limit, nextToken: $nextToken) { items { ${FRAGMENTS.ban} } nextToken } }`,
      { subjectType, subjectId, activeOnly, limit, nextToken }
    );
    return data.listBans;
  }

  /** Gets notification preferences for the active user. */
  public async getNotificationPreference(): Promise<Maybe<NotificationPreference>> {
    const data = await this.request<{ getNotificationPreference: Maybe<NotificationPreference> }>(
      `query GetNotificationPreference { getNotificationPreference { ${FRAGMENTS.notificationPreference} } }`
    );
    return data.getNotificationPreference;
  }

  /** Creates a conversation. */
  public async createConversation(input: CreateConversationInput): Promise<Conversation> {
    const data = await this.request<{ createConversation: Conversation }>(
      `mutation CreateConversation($input: CreateConversationInput!) { createConversation(input: $input) { ${FRAGMENTS.conversation} } }`,
      { input }
    );
    return data.createConversation;
  }

  /** Creates or reuses a DM conversation with another user. */
  public async createDmConversation(input: CreateDmInput): Promise<Conversation> {
    const data = await this.request<{ createDmConversation: Conversation }>(
      `mutation CreateDmConversation($input: CreateDmInput!) { createDmConversation(input: $input) { ${FRAGMENTS.conversation} } }`,
      { input }
    );
    return data.createDmConversation;
  }

  /** Creates a request-group conversation around an external reference. */
  public async createRequestGroupConversation(input: CreateRequestGroupInput): Promise<Conversation> {
    const data = await this.request<{ createRequestGroupConversation: Conversation }>(
      `mutation CreateRequestGroupConversation($input: CreateRequestGroupInput!) { createRequestGroupConversation(input: $input) { ${FRAGMENTS.conversation} } }`,
      { input }
    );
    return data.createRequestGroupConversation;
  }

  /** Adds members to a conversation. */
  public async addConversationMembers(input: AddConversationMembersInput): Promise<Conversation> {
    const data = await this.request<{ addConversationMembers: Conversation }>(
      `mutation AddConversationMembers($input: AddConversationMembersInput!) { addConversationMembers(input: $input) { ${FRAGMENTS.conversation} } }`,
      { input }
    );
    return data.addConversationMembers;
  }

  /** Removes a member from a conversation. */
  public async removeConversationMember(input: RemoveConversationMemberInput): Promise<Conversation> {
    const data = await this.request<{ removeConversationMember: Conversation }>(
      `mutation RemoveConversationMember($input: RemoveConversationMemberInput!) { removeConversationMember(input: $input) { ${FRAGMENTS.conversation} } }`,
      { input }
    );
    return data.removeConversationMember;
  }

  /** Sends a message to a conversation. */
  public async sendMessage(input: SendMessageInput): Promise<Message> {
    const data = await this.request<{ sendMessage: Message }>(
      `mutation SendMessage($input: SendMessageInput!) { sendMessage(input: $input) { ${FRAGMENTS.message} } }`,
      { input }
    );
    return data.sendMessage;
  }

  /** Edits a previously sent message. */
  public async editMessage(input: EditMessageInput): Promise<Message> {
    const data = await this.request<{ editMessage: Message }>(
      `mutation EditMessage($input: EditMessageInput!) { editMessage(input: $input) { ${FRAGMENTS.message} } }`,
      { input }
    );
    return data.editMessage;
  }

  /** Removes (moderates) a message. */
  public async removeMessage(input: RemoveMessageInput): Promise<Message> {
    const data = await this.request<{ removeMessage: Message }>(
      `mutation RemoveMessage($input: RemoveMessageInput!) { removeMessage(input: $input) { ${FRAGMENTS.message} } }`,
      { input }
    );
    return data.removeMessage;
  }

  /** Creates a moderation report. */
  public async createReport(input: CreateReportInput): Promise<Report> {
    const data = await this.request<{ createReport: Report }>(
      `mutation CreateReport($input: CreateReportInput!) { createReport(input: $input) { ${FRAGMENTS.report} } }`,
      { input }
    );
    return data.createReport;
  }

  /** Resolves a moderation report. */
  public async resolveReport(input: ResolveReportInput): Promise<Report> {
    const data = await this.request<{ resolveReport: Report }>(
      `mutation ResolveReport($input: ResolveReportInput!) { resolveReport(input: $input) { ${FRAGMENTS.report} } }`,
      { input }
    );
    return data.resolveReport;
  }

  /** Creates a user/IP ban. */
  public async createBan(input: CreateBanInput): Promise<Ban> {
    const data = await this.request<{ createBan: Ban }>(
      `mutation CreateBan($input: CreateBanInput!) { createBan(input: $input) { ${FRAGMENTS.ban} } }`,
      { input }
    );
    return data.createBan;
  }

  /** Revokes a ban. */
  public async revokeBan(input: RevokeBanInput): Promise<Ban> {
    const data = await this.request<{ revokeBan: Ban }>(
      `mutation RevokeBan($input: RevokeBanInput!) { revokeBan(input: $input) { ${FRAGMENTS.ban} } }`,
      { input }
    );
    return data.revokeBan;
  }

  /** Updates notification preferences for active user. */
  public async updateNotificationPreference(input: UpdateNotificationPreferenceInput): Promise<NotificationPreference> {
    const data = await this.request<{ updateNotificationPreference: NotificationPreference }>(
      `mutation UpdateNotificationPreference($input: UpdateNotificationPreferenceInput!) { updateNotificationPreference(input: $input) { ${FRAGMENTS.notificationPreference} } }`,
      { input }
    );
    return data.updateNotificationPreference;
  }

  /** Subscribe to new messages in a conversation. Returns unsubscribe function. */
  public onMessageCreated(orgId: string, conversationId: string, sink: Sink<{ data?: { onMessageCreated: Maybe<Message> } }>): () => void {
    return this.subscribe(
      `subscription OnMessageCreated($orgId: ID!, $conversationId: ID!) { onMessageCreated(orgId: $orgId, conversationId: $conversationId) { ${FRAGMENTS.message} } }`,
      { orgId, conversationId },
      sink
    );
  }

  /** Subscribe to updated/removed messages in a conversation. */
  public onMessageUpdated(orgId: string, conversationId: string, sink: Sink<{ data?: { onMessageUpdated: Maybe<Message> } }>): () => void {
    return this.subscribe(
      `subscription OnMessageUpdated($orgId: ID!, $conversationId: ID!) { onMessageUpdated(orgId: $orgId, conversationId: $conversationId) { ${FRAGMENTS.message} } }`,
      { orgId, conversationId },
      sink
    );
  }

  /** Subscribe to conversation metadata updates. */
  public onConversationUpdated(orgId: string, conversationId: string, sink: Sink<{ data?: { onConversationUpdated: Maybe<Conversation> } }>): () => void {
    return this.subscribe(
      `subscription OnConversationUpdated($orgId: ID!, $conversationId: ID!) { onConversationUpdated(orgId: $orgId, conversationId: $conversationId) { ${FRAGMENTS.conversation} } }`,
      { orgId, conversationId },
      sink
    );
  }

  /** Subscribe to moderation events (report created/resolved). */
  public onModerationEvent(orgId: string, sink: Sink<{ data?: { onModerationEvent: Maybe<Report> } }>): () => void {
    return this.subscribe(
      `subscription OnModerationEvent($orgId: ID!) { onModerationEvent(orgId: $orgId) { ${FRAGMENTS.report} } }`,
      { orgId },
      sink
    );
  }

  /** Subscribe to ban events (create/revoke). */
  public onBanEvent(orgId: string, sink: Sink<{ data?: { onBanEvent: Maybe<Ban> } }>): () => void {
    return this.subscribe(
      `subscription OnBanEvent($orgId: ID!) { onBanEvent(orgId: $orgId) { ${FRAGMENTS.ban} } }`,
      { orgId },
      sink
    );
  }
}
