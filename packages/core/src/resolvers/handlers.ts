import { GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { randomUUID } from 'node:crypto';
import { checkActiveBan } from '../shared/ban.js';
import { getActor, requireRole } from '../shared/context.js';
import { ddb, env } from '../shared/dynamo.js';
import { badRequest, forbidden, notFound } from '../shared/errors.js';
import { keys } from '../shared/keys.js';
import type { ResolverEvent } from '../shared/types.js';

const now = () => new Date().toISOString();

async function ensureMembership(orgId: string, conversationId: string, userId: string) {
  const res = await ddb.send(new GetCommand({ TableName: env.mainTable, Key: { PK: keys.conv(conversationId), SK: keys.member(userId) } }));
  if (!res.Item || res.Item.orgId !== orgId || res.Item.status !== 'ACTIVE') forbidden('Not an active member');
  return res.Item;
}

async function getConversation(orgId: string, conversationId: string) {
  const res = await ddb.send(new GetCommand({ TableName: env.mainTable, Key: { PK: keys.org(orgId), SK: keys.conversation(conversationId) } }));
  if (!res.Item) notFound('Conversation not found');
  return res.Item;
}

export async function me(event: ResolverEvent) {
  const actor = getActor(event);
  const res = await ddb.send(new GetCommand({ TableName: env.mainTable, Key: { PK: keys.org(actor.orgId), SK: keys.user(actor.userId) } }));
  return res.Item ?? null;
}

export async function createConversation(event: ResolverEvent<{ input: { type: string; visibility?: string; title?: string; memberUserIds: string[]; externalRef?: string } }>) {
  const actor = getActor(event);
  const { type, visibility = 'PRIVATE', title, externalRef } = event.arguments.input;
  const memberUserIds = Array.from(new Set([actor.userId, ...event.arguments.input.memberUserIds]));
  if (!memberUserIds.length) badRequest('memberUserIds required');
  if (type === 'ADMIN_CHANNEL') requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const conversationId = randomUUID();
  const ts = now();
  await ddb.send(new PutCommand({ TableName: env.mainTable, Item: { PK: keys.org(actor.orgId), SK: keys.conversation(conversationId), entityType: 'CONVERSATION', orgId: actor.orgId, conversationId, type, visibility, title, externalRef, createdBy: actor.userId, createdAt: ts, updatedAt: ts } }));
  for (const uid of memberUserIds) {
    await ddb.send(new PutCommand({ TableName: env.mainTable, Item: { PK: keys.conv(conversationId), SK: keys.member(uid), entityType: 'CONVERSATION_MEMBER', orgId: actor.orgId, conversationId, userId: uid, role: uid === actor.userId ? actor.roles[0] : 'MEMBER', status: 'ACTIVE', joinedAt: ts, muted: false, GSI1PK: `ORG#${actor.orgId}#USER#${uid}`, GSI1SK: keys.conversation(conversationId) } }));
  }
  return getConversation(actor.orgId, conversationId);
}

export async function createDmConversation(event: ResolverEvent<{ input: { otherUserId: string } }>) {
  const actor = getActor(event);
  const other = event.arguments.input.otherUserId;
  if (!other || other === actor.userId) badRequest('Invalid otherUserId');
  const pairSk = keys.dmPair(actor.userId, other);
  const existing = await ddb.send(new GetCommand({ TableName: env.mainTable, Key: { PK: keys.org(actor.orgId), SK: pairSk } }));
  if (existing.Item?.conversationId) return getConversation(actor.orgId, existing.Item.conversationId);
  const conv = await createConversation({ ...event, arguments: { input: { type: 'DM', memberUserIds: [other], visibility: 'PRIVATE' } } } as any);
  await ddb.send(new PutCommand({ TableName: env.mainTable, Item: { PK: keys.org(actor.orgId), SK: pairSk, entityType: 'DM_PAIR', orgId: actor.orgId, conversationId: conv.conversationId, users: [actor.userId, other].sort() }, ConditionExpression: 'attribute_not_exists(PK)' }));
  return conv;
}

export async function createRequestGroupConversation(event: ResolverEvent<{ input: { requesterUserId: string; helperUserIds: string[]; externalRef: string; title?: string } }>) {
  const { requesterUserId, helperUserIds, externalRef, title } = event.arguments.input;
  if (!externalRef) badRequest('externalRef required');
  return createConversation({ ...event, arguments: { input: { type: 'REQUEST_GROUP', memberUserIds: [requesterUserId, ...helperUserIds], externalRef, title } } } as any);
}

export async function sendMessage(event: ResolverEvent<{ input: { conversationId: string; body?: string; kind?: string; attachments?: unknown[]; clientMessageId?: string } }>) {
  const actor = getActor(event);
  const { conversationId, body, kind = 'TEXT', attachments, clientMessageId } = event.arguments.input;
  if (!conversationId || (!body && !attachments?.length)) badRequest('conversationId and message content required');
  await ensureMembership(actor.orgId, conversationId, actor.userId);
  if (await checkActiveBan(actor.orgId, 'USER', actor.userId)) forbidden('User banned');
  if (await checkActiveBan(actor.orgId, 'IP', actor.ipHash)) forbidden('IP banned');
  const messageId = randomUUID();
  const ts = now();
  const item = { PK: keys.conv(conversationId), SK: keys.messageSk(ts, messageId), entityType: 'MESSAGE', orgId: actor.orgId, conversationId, messageId, senderUserId: actor.userId, kind, body, attachments, isEdited: false, isRemoved: false, clientMessageId, ipHash: actor.ipHash, requestFingerprint: actor.requestFingerprint, createdAt: ts, updatedAt: ts, GSI2PK: `ORG#${actor.orgId}#CONV#${conversationId}`, GSI2SK: keys.messageSk(ts, messageId) };
  await ddb.send(new PutCommand({ TableName: env.mainTable, Item: item }));
  await ddb.send(new UpdateCommand({ TableName: env.mainTable, Key: { PK: keys.org(actor.orgId), SK: keys.conversation(conversationId) }, UpdateExpression: 'SET lastMessageAt = :ts, updatedAt = :ts', ExpressionAttributeValues: { ':ts': ts } }));
  return item;
}

export async function editMessage(event: ResolverEvent<{ input: { conversationId: string; messageId: string; body: string } }>) {
  const actor = getActor(event);
  const { conversationId, messageId, body } = event.arguments.input;
  await ensureMembership(actor.orgId, conversationId, actor.userId);
  const q = await ddb.send(new QueryCommand({ TableName: env.mainTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)', ExpressionAttributeValues: { ':pk': keys.conv(conversationId), ':sk': `MSG#` } }));
  const msg = (q.Items ?? []).find((m) => m.messageId === messageId);
  if (!msg) notFound('Message not found');
  if (msg.senderUserId !== actor.userId) forbidden('Only sender can edit');
  const ts = now();
  await ddb.send(new UpdateCommand({ TableName: env.mainTable, Key: { PK: msg.PK, SK: msg.SK }, UpdateExpression: 'SET body = :b, isEdited = :t, editedAt = :ts, updatedAt = :ts', ExpressionAttributeValues: { ':b': body, ':t': true, ':ts': ts } }));
  return { ...msg, body, isEdited: true, editedAt: ts, updatedAt: ts };
}

export async function removeMessage(event: ResolverEvent<{ input: { conversationId: string; messageId: string; reason: string } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const { conversationId, messageId, reason } = event.arguments.input;
  const q = await ddb.send(new QueryCommand({ TableName: env.mainTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)', ExpressionAttributeValues: { ':pk': keys.conv(conversationId), ':sk': 'MSG#' } }));
  const msg = (q.Items ?? []).find((m) => m.messageId === messageId && m.orgId === actor.orgId);
  if (!msg) notFound('Message not found');
  const ts = now();
  await ddb.send(new UpdateCommand({ TableName: env.mainTable, Key: { PK: msg.PK, SK: msg.SK }, UpdateExpression: 'SET isRemoved = :t, removedAt = :ts, removedBy = :by, removeReason = :r, body = :b, updatedAt=:ts', ExpressionAttributeValues: { ':t': true, ':ts': ts, ':by': actor.userId, ':r': reason, ':b': '[removed by moderation]' } }));
  return { ...msg, isRemoved: true, removedAt: ts, removedBy: actor.userId, removeReason: reason, body: '[removed by moderation]', updatedAt: ts };
}

export async function addConversationMembers(event: ResolverEvent<{ input: { conversationId: string; memberUserIds: string[] } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const { conversationId, memberUserIds } = event.arguments.input;
  await getConversation(actor.orgId, conversationId);
  const ts = now();
  for (const uid of memberUserIds) {
    await ddb.send(new PutCommand({ TableName: env.mainTable, Item: { PK: keys.conv(conversationId), SK: keys.member(uid), entityType: 'CONVERSATION_MEMBER', orgId: actor.orgId, conversationId, userId: uid, role: 'MEMBER', status: 'ACTIVE', joinedAt: ts, muted: false, GSI1PK: `ORG#${actor.orgId}#USER#${uid}`, GSI1SK: keys.conversation(conversationId) } }));
  }
  return getConversation(actor.orgId, conversationId);
}

export async function removeConversationMember(event: ResolverEvent<{ input: { conversationId: string; userId: string } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const { conversationId, userId } = event.arguments.input;
  await ddb.send(new UpdateCommand({ TableName: env.mainTable, Key: { PK: keys.conv(conversationId), SK: keys.member(userId) }, UpdateExpression: 'SET #s = :left', ExpressionAttributeNames: { '#s': 'status' }, ExpressionAttributeValues: { ':left': 'REMOVED' } }));
  return getConversation(actor.orgId, conversationId);
}

export async function createReport(event: ResolverEvent<{ input: { targetType: string; targetId: string; conversationId?: string; reasonCode: string; reasonText?: string } }>) {
  const actor = getActor(event);
  const i = event.arguments.input;
  if (i.conversationId) await ensureMembership(actor.orgId, i.conversationId, actor.userId);
  const reportId = randomUUID();
  const ts = now();
  const item = { PK: keys.org(actor.orgId), SK: keys.reportSk(ts, reportId), entityType: 'REPORT', orgId: actor.orgId, reportId, targetType: i.targetType, targetId: i.targetId, conversationId: i.conversationId, messageId: i.targetType === 'MESSAGE' ? i.targetId : undefined, reportedUserId: i.targetType === 'USER' ? i.targetId : undefined, reporterUserId: actor.userId, reasonCode: i.reasonCode, reasonText: i.reasonText, status: 'OPEN', createdAt: ts, updatedAt: ts, GSI1PK: `ORG#${actor.orgId}#REPORT_STATUS#OPEN`, GSI1SK: keys.reportSk(ts, reportId) };
  await ddb.send(new PutCommand({ TableName: env.moderationTable, Item: item }));
  return item;
}

export async function resolveReport(event: ResolverEvent<{ input: { reportId: string; status: string; resolutionNote?: string } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const i = event.arguments.input;
  const q = await ddb.send(new QueryCommand({ TableName: env.moderationTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)', ExpressionAttributeValues: { ':pk': keys.org(actor.orgId), ':sk': 'REPORT#' } }));
  const report = (q.Items ?? []).find((r) => r.reportId === i.reportId);
  if (!report) notFound('Report not found');
  const ts = now();
  await ddb.send(new UpdateCommand({ TableName: env.moderationTable, Key: { PK: report.PK, SK: report.SK }, UpdateExpression: 'SET #status=:s, resolutionNote=:n, resolvedBy=:by, resolvedAt=:ts, updatedAt=:ts, GSI1PK=:gpk', ExpressionAttributeNames: { '#status': 'status' }, ExpressionAttributeValues: { ':s': i.status, ':n': i.resolutionNote, ':by': actor.userId, ':ts': ts, ':gpk': `ORG#${actor.orgId}#REPORT_STATUS#${i.status}` } }));
  return { ...report, status: i.status, resolutionNote: i.resolutionNote, resolvedBy: actor.userId, resolvedAt: ts, updatedAt: ts };
}

export async function createBan(event: ResolverEvent<{ input: { subjectType: 'USER' | 'IP'; subjectId: string; scopeType: string; conversationId?: string; reasonCode: string; reasonText?: string; expiresAt?: string } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const i = event.arguments.input;
  const banId = randomUUID();
  const ts = now();
  const item = { PK: keys.org(actor.orgId), SK: keys.banSk(banId), entityType: 'BAN', orgId: actor.orgId, banId, subjectType: i.subjectType, subjectId: i.subjectId, scopeType: i.scopeType ?? 'ORG', conversationId: i.conversationId, reasonCode: i.reasonCode, reasonText: i.reasonText, createdBy: actor.userId, createdAt: ts, expiresAt: i.expiresAt, active: true, GSI2PK: `ORG#${actor.orgId}#BAN_SUBJECT#${i.subjectType}#${i.subjectId}`, GSI2SK: `ACTIVE#true#EXPIRES#${i.expiresAt ?? 'NEVER'}` };
  await ddb.send(new PutCommand({ TableName: env.moderationTable, Item: item }));
  return item;
}

export async function revokeBan(event: ResolverEvent<{ input: { banId: string } }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const i = event.arguments.input;
  const key = { PK: keys.org(actor.orgId), SK: keys.banSk(i.banId) };
  const existing = await ddb.send(new GetCommand({ TableName: env.moderationTable, Key: key }));
  if (!existing.Item) notFound('Ban not found');
  const ts = now();
  await ddb.send(new UpdateCommand({ TableName: env.moderationTable, Key: key, UpdateExpression: 'SET active=:f, revokedAt=:ts, revokedBy=:u, GSI2SK=:g', ExpressionAttributeValues: { ':f': false, ':ts': ts, ':u': actor.userId, ':g': `ACTIVE#false#EXPIRES#${existing.Item.expiresAt ?? 'NEVER'}` } }));
  return { ...existing.Item, active: false, revokedAt: ts, revokedBy: actor.userId };
}

export async function updateNotificationPreference(event: ResolverEvent<{ input: Record<string, unknown> }>) {
  const actor = getActor(event);
  const ts = now();
  const item = { PK: keys.org(actor.orgId), SK: keys.notif(actor.userId), entityType: 'NOTIFICATION_PREFERENCE', orgId: actor.orgId, userId: actor.userId, ...event.arguments.input, updatedAt: ts };
  await ddb.send(new PutCommand({ TableName: env.mainTable, Item: item }));
  return item;
}

export async function getConversationQuery(event: ResolverEvent<{ conversationId: string }>) {
  const actor = getActor(event);
  await ensureMembership(actor.orgId, event.arguments.conversationId, actor.userId);
  return getConversation(actor.orgId, event.arguments.conversationId);
}

export async function listMyConversations(event: ResolverEvent<{ limit?: number; nextToken?: string }>) {
  const actor = getActor(event);
  const res = await ddb.send(new QueryCommand({ TableName: env.mainTable, IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :pk', ExpressionAttributeValues: { ':pk': `ORG#${actor.orgId}#USER#${actor.userId}` }, Limit: event.arguments.limit ?? 20, ExclusiveStartKey: event.arguments.nextToken ? JSON.parse(Buffer.from(event.arguments.nextToken, 'base64').toString('utf8')) : undefined }));
  const items = await Promise.all((res.Items ?? []).map((m) => getConversation(actor.orgId, m.conversationId)));
  return { items, nextToken: res.LastEvaluatedKey ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64') : null };
}

export async function listConversationMembers(event: ResolverEvent<{ conversationId: string }>) {
  const actor = getActor(event);
  await ensureMembership(actor.orgId, event.arguments.conversationId, actor.userId);
  const res = await ddb.send(new QueryCommand({ TableName: env.mainTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK, :sk)', ExpressionAttributeValues: { ':pk': keys.conv(event.arguments.conversationId), ':sk': 'MEMBER#' } }));
  return res.Items ?? [];
}

export async function listMessages(event: ResolverEvent<{ conversationId: string; limit?: number; nextToken?: string }>) {
  const actor = getActor(event);
  await ensureMembership(actor.orgId, event.arguments.conversationId, actor.userId);
  const res = await ddb.send(new QueryCommand({ TableName: env.mainTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK,:sk)', ExpressionAttributeValues: { ':pk': keys.conv(event.arguments.conversationId), ':sk': 'MSG#' }, ScanIndexForward: false, Limit: event.arguments.limit ?? 30, ExclusiveStartKey: event.arguments.nextToken ? JSON.parse(Buffer.from(event.arguments.nextToken, 'base64').toString('utf8')) : undefined }));
  return { items: res.Items ?? [], nextToken: res.LastEvaluatedKey ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64') : null };
}

export async function listReports(event: ResolverEvent<{ status?: string; limit?: number; nextToken?: string }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  const status = event.arguments.status ?? 'OPEN';
  const res = await ddb.send(new QueryCommand({ TableName: env.moderationTable, IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :pk', ExpressionAttributeValues: { ':pk': `ORG#${actor.orgId}#REPORT_STATUS#${status}` }, Limit: event.arguments.limit ?? 20, ExclusiveStartKey: event.arguments.nextToken ? JSON.parse(Buffer.from(event.arguments.nextToken, 'base64').toString('utf8')) : undefined }));
  return { items: res.Items ?? [], nextToken: res.LastEvaluatedKey ? Buffer.from(JSON.stringify(res.LastEvaluatedKey)).toString('base64') : null };
}

export async function listBans(event: ResolverEvent<{ subjectType?: 'USER' | 'IP'; subjectId?: string; activeOnly?: boolean; limit?: number; nextToken?: string }>) {
  const actor = getActor(event);
  requireRole(actor, ['ORG_ADMIN', 'SUB_ADMIN', 'MODERATOR']);
  if (event.arguments.subjectType && event.arguments.subjectId) {
    const res = await ddb.send(new QueryCommand({ TableName: env.moderationTable, IndexName: 'GSI2', KeyConditionExpression: 'GSI2PK=:pk', ExpressionAttributeValues: { ':pk': `ORG#${actor.orgId}#BAN_SUBJECT#${event.arguments.subjectType}#${event.arguments.subjectId}` }, Limit: event.arguments.limit ?? 20 }));
    const items = (res.Items ?? []).filter((b) => (event.arguments.activeOnly ?? true) ? b.active : true);
    return { items, nextToken: null };
  }
  const res = await ddb.send(new QueryCommand({ TableName: env.moderationTable, KeyConditionExpression: 'PK = :pk AND begins_with(SK,:sk)', ExpressionAttributeValues: { ':pk': keys.org(actor.orgId), ':sk': 'BAN#' }, Limit: event.arguments.limit ?? 20 }));
  const items = (res.Items ?? []).filter((b) => (event.arguments.activeOnly ?? true) ? b.active : true);
  return { items, nextToken: null };
}

export async function getNotificationPreference(event: ResolverEvent) {
  const actor = getActor(event);
  const res = await ddb.send(new GetCommand({ TableName: env.mainTable, Key: { PK: keys.org(actor.orgId), SK: keys.notif(actor.userId) } }));
  if (res.Item) return res.Item;
  return { orgId: actor.orgId, userId: actor.userId, channelsEnabled: ['IN_APP'], categoriesEnabled: ['DM', 'MENTION', 'REQUEST_GROUP'], digestMode: false, updatedAt: now() };
}

export const handlers: Record<string, (event: ResolverEvent<any>) => Promise<any>> = {
  me,
  getConversation: getConversationQuery,
  listMyConversations,
  listConversationMembers,
  listMessages,
  listReports,
  listBans,
  getNotificationPreference,
  createConversation,
  createDmConversation,
  createRequestGroupConversation,
  sendMessage,
  editMessage,
  removeMessage,
  addConversationMembers,
  removeConversationMember,
  createReport,
  resolveReport,
  createBan,
  revokeBan,
  updateNotificationPreference,
};
