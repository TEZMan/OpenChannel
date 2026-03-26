# DynamoDB Table Design

This document defines DynamoDB schemas for OpenChannel with practical access patterns and example items.

## Table strategy

OpenChannel uses three tables to balance clarity, isolation, and scalability:

1. `OpenChannel_Main`
2. `OpenChannel_Moderation`
3. `OpenChannel_Presence` (optional for Phase 3+)

All tables are **org-prefixed** for tenant isolation and use **on-demand** billing by default.

---

## 1) Table: OpenChannel_Main

Stores users, conversations, membership, messages, and notification preferences.

### Primary key

- `PK` (string)
- `SK` (string)

### GSIs

- `GSI1PK`, `GSI1SK` — user-centric lookups (my conversations)
- `GSI2PK`, `GSI2SK` — conversation message timeline
- `GSI3PK`, `GSI3SK` — external reference lookups (request groups, dm dedupe)

### Entity patterns

#### User profile

- `PK = ORG#{orgId}`
- `SK = USER#{userId}`
- `entityType = USER`

#### Conversation

- `PK = ORG#{orgId}`
- `SK = CONV#{conversationId}`
- `entityType = CONVERSATION`

#### Conversation member

- `PK = CONV#{conversationId}`
- `SK = MEMBER#{userId}`
- `entityType = CONVERSATION_MEMBER`
- `GSI1PK = ORG#{orgId}#USER#{userId}`
- `GSI1SK = CONV#{conversationId}`

#### Message

- `PK = CONV#{conversationId}`
- `SK = MSG#{isoTimestamp}#{messageId}`
- `entityType = MESSAGE`
- `GSI2PK = ORG#{orgId}#CONV#{conversationId}`
- `GSI2SK = MSG#{isoTimestamp}#{messageId}`

#### Notification preference

- `PK = ORG#{orgId}`
- `SK = NOTIF_PREF#{userId}`
- `entityType = NOTIFICATION_PREFERENCE`

#### DM uniqueness mapping

- `PK = ORG#{orgId}`
- `SK = DM_PAIR#{lowerUserId}#{higherUserId}`
- `entityType = DM_PAIR`
- value contains `conversationId`

#### Request group external mapping

- `PK = ORG#{orgId}`
- `SK = EXTREF#REQUEST#{externalRequestId}`
- `entityType = EXTERNAL_REF`
- `GSI3PK = ORG#{orgId}#EXTREF`
- `GSI3SK = REQUEST#{externalRequestId}`

### Access patterns covered

- `listMyConversations`: query `GSI1PK = ORG#{org}#USER#{me}`
- `listMessages`: query `PK = CONV#{conversationId}` with pagination
- `getConversation`: get `PK = ORG#{org}`, `SK = CONV#{id}`
- DM lookup before create: get by `DM_PAIR` key
- request-group lookup by external ref: get `EXTREF#REQUEST#{id}`

---

## 2) Table: OpenChannel_Moderation

Stores reports, bans, and moderation audit events.

### Primary key

- `PK` (string)
- `SK` (string)

### GSIs

- `GSI1PK`, `GSI1SK` — moderation queue by status
- `GSI2PK`, `GSI2SK` — bans by subject (user or IP)

### Entity patterns

#### Report

- `PK = ORG#{orgId}`
- `SK = REPORT#{createdAt}#{reportId}`
- `entityType = REPORT`
- `GSI1PK = ORG#{orgId}#REPORT_STATUS#{status}`
- `GSI1SK = REPORT#{createdAt}#{reportId}`

#### Ban

- `PK = ORG#{orgId}`
- `SK = BAN#{banId}`
- `entityType = BAN`
- `GSI2PK = ORG#{orgId}#BAN_SUBJECT#{subjectType}#{subjectId}`
- `GSI2SK = ACTIVE#{active}#EXPIRES#{expiresAtOrNever}`

#### Moderation audit event

- `PK = ORG#{orgId}`
- `SK = AUDIT#{createdAt}#{eventId}`
- `entityType = MOD_AUDIT`
- contains actor/action/target metadata

### Access patterns covered

- `listReports(status=OPEN)`: query `GSI1PK`
- `isUserBanned`: query `GSI2PK` with `subjectType=USER`
- `isIpBanned`: query `GSI2PK` with `subjectType=IP`
- audit timeline: query `PK=ORG#{orgId}`, `begins_with(SK, 'AUDIT#')`

---

## 3) Table: OpenChannel_Presence (optional)

Used in later phases for ephemeral state.

### Primary key

- `PK` (string)
- `SK` (string)

### Entity patterns

#### Typing indicator

- `PK = CONV#{conversationId}`
- `SK = TYPING#{userId}`
- includes `expiresAtEpoch` (TTL attribute)

#### Read cursor

- `PK = CONV#{conversationId}`
- `SK = READ#{userId}`
- includes `lastReadMessageId`, `lastReadAt`

#### Presence snapshot

- `PK = ORG#{orgId}`
- `SK = PRESENCE#{userId}`
- includes online/offline/away and `lastSeenAt`

---

## Example items

## OpenChannel_Main examples

### Conversation

```json
{
  "PK": "ORG#org_123",
  "SK": "CONV#conv_9f2",
  "entityType": "CONVERSATION",
  "orgId": "org_123",
  "conversationId": "conv_9f2",
  "type": "REQUEST_GROUP",
  "visibility": "PRIVATE",
  "title": "Case #A-447 Helpers",
  "externalRef": "REQUEST#A-447",
  "createdBy": "user_1",
  "lastMessageAt": "2026-03-26T16:21:00Z",
  "createdAt": "2026-03-26T16:00:00Z",
  "updatedAt": "2026-03-26T16:21:00Z"
}
```

### Conversation member

```json
{
  "PK": "CONV#conv_9f2",
  "SK": "MEMBER#user_2",
  "entityType": "CONVERSATION_MEMBER",
  "orgId": "org_123",
  "conversationId": "conv_9f2",
  "userId": "user_2",
  "role": "MEMBER",
  "status": "ACTIVE",
  "joinedAt": "2026-03-26T16:00:00Z",
  "muted": false,
  "GSI1PK": "ORG#org_123#USER#user_2",
  "GSI1SK": "CONV#conv_9f2"
}
```

### Message

```json
{
  "PK": "CONV#conv_9f2",
  "SK": "MSG#2026-03-26T16:21:00.123Z#msg_555",
  "entityType": "MESSAGE",
  "orgId": "org_123",
  "conversationId": "conv_9f2",
  "messageId": "msg_555",
  "senderUserId": "user_2",
  "kind": "TEXT",
  "body": "Can someone take this shift?",
  "isEdited": false,
  "isRemoved": false,
  "clientMessageId": "cli-88af",
  "ipHash": "v1:23f8a...",
  "requestFingerprint": "req-7ba42",
  "createdAt": "2026-03-26T16:21:00.123Z",
  "updatedAt": "2026-03-26T16:21:00.123Z",
  "GSI2PK": "ORG#org_123#CONV#conv_9f2",
  "GSI2SK": "MSG#2026-03-26T16:21:00.123Z#msg_555"
}
```

## OpenChannel_Moderation examples

### Report

```json
{
  "PK": "ORG#org_123",
  "SK": "REPORT#2026-03-26T17:03:00Z#rep_313",
  "entityType": "REPORT",
  "orgId": "org_123",
  "reportId": "rep_313",
  "targetType": "MESSAGE",
  "targetId": "msg_555",
  "conversationId": "conv_9f2",
  "reporterUserId": "user_9",
  "reasonCode": "ABUSE",
  "reasonText": "Harassment in thread",
  "status": "OPEN",
  "createdAt": "2026-03-26T17:03:00Z",
  "updatedAt": "2026-03-26T17:03:00Z",
  "GSI1PK": "ORG#org_123#REPORT_STATUS#OPEN",
  "GSI1SK": "REPORT#2026-03-26T17:03:00Z#rep_313"
}
```

### Ban (IP temp)

```json
{
  "PK": "ORG#org_123",
  "SK": "BAN#ban_44",
  "entityType": "BAN",
  "orgId": "org_123",
  "banId": "ban_44",
  "subjectType": "IP",
  "subjectId": "v1:23f8a...",
  "scopeType": "ORG",
  "reasonCode": "SPAM",
  "createdBy": "mod_1",
  "createdAt": "2026-03-26T17:10:00Z",
  "expiresAt": "2026-03-27T17:10:00Z",
  "active": true,
  "GSI2PK": "ORG#org_123#BAN_SUBJECT#IP#v1:23f8a...",
  "GSI2SK": "ACTIVE#true#EXPIRES#2026-03-27T17:10:00Z"
}
```

---

## Notes on scale and safety

- Enable PITR on all tables
- Use conditional writes for membership and DM uniqueness constraints
- TTL for ephemeral entities (typing/presence)
- Keep report and ban history immutable; revoke via state transitions
- Consider KMS encryption and strict IAM boundary per environment
