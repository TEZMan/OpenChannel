# OpenChannel Architecture

This document describes the production-oriented architecture for **OpenChannel**, a serverless, AWS-native chat engine that can be bolted onto existing AWS apps.

## 1) High-level system architecture

```text
┌──────────────────────────── Host App (Web / Mobile / Admin) ────────────────────────────┐
│                                                                                           │
│  React/Vue/Native UI  ─────>  @openchannel/client SDK  ─────>  AWS AppSync GraphQL API   │
│                                                                                           │
└───────────────────────────────────────────────────────────────────────────────────────────┘
                                             │
                                             │ JWT/OIDC auth context
                                             ▼
                         ┌───────────────────────────────────────────┐
                         │            AWS AppSync                    │
                         │  - Queries / Mutations                   │
                         │  - Real-time subscriptions               │
                         └───────────────────────────────────────────┘
                              │                    │
              direct resolvers│                    │Lambda resolvers
                              ▼                    ▼
                  ┌──────────────────┐    ┌─────────────────────────────┐
                  │ DynamoDB Tables  │    │ AWS Lambda (business logic) │
                  │ - Chat main      │    │ - AuthZ enforcement          │
                  │ - Moderation     │    │ - IP logging middleware      │
                  │ - Presence/state │    │ - Report workflow            │
                  └──────────────────┘    │ - Notifications fanout       │
                                           └───────────────┬─────────────┘
                                                           │
                                                           ▼
                          ┌─────────────────────────────────────────────────────┐
                          │ Notification targets                                │
                          │ - Amazon SNS topics                                │
                          │ - Amazon SES email                                  │
                          │ - Outbound webhooks (EventBridge/Lambda HTTP)      │
                          └─────────────────────────────────────────────────────┘

Auth options:
- Default: Cognito User Pool JWT
- BYO: external OIDC/JWT provider (Auth0, Okta, custom IdP)
```

---

## 2) GraphQL schema design (AppSync)

Primary domain entities:

- **User**: identity + role within org
- **Conversation**: container for messages (DM / request-group / admin)
- **ConversationMember**: role/permissions and membership state
- **Message**: immutable message records with moderation state flags
- **Report**: moderation reports against message/user
- **Ban**: user/IP bans with scope and expiry
- **NotificationPreference**: per-user delivery channel settings

### Required types and intent

- `Conversation`
  - conversation metadata: type, org scope, createdBy, timestamps
- `Message`
  - message body, sender, conversation, moderation status, optional attachments
- `User`
  - org-scoped profile + role assignment
- `Ban`
  - user ban and IP ban support (temporary/permanent)
- `Report`
  - queued moderation incidents with workflow state
- `NotificationPreference`
  - per-user controls for email/push/webhook categories

Authorization pattern:

- Tenant isolation by `orgId` claim enforced in resolver/Lambda
- Role checks for elevated operations (ban, takedown, report resolution)
- Conversation membership checks for read/write

---

## 3) DynamoDB design

OpenChannel uses a **multi-table pragmatic design** (recommended for clarity and predictable throughput), while still retaining single-table-like access efficiency through compound keys and GSIs.

### 3.1 Tables overview

1. `OpenChannel_Main`
   - Users, Conversations, Memberships, Messages, Preferences
2. `OpenChannel_Moderation`
   - Reports, Bans, Audit events
3. `OpenChannel_Presence` (optional in Phase 3)
   - Typing indicators, read cursors, ephemeral presence snapshots

All tables use on-demand capacity by default.

### 3.2 Key conventions

- Tenant prefix: `ORG#{orgId}`
- Conversation prefix: `CONV#{conversationId}`
- User prefix: `USER#{userId}`
- Message prefix: `MSG#{messageId}`

### 3.3 Primary access patterns

- List conversations for user in org
- Fetch conversation metadata by ID
- Paginate messages by conversation/time descending
- Load members for conversation
- Load moderation queue by org and status
- Resolve active bans for user/IP at send-time
- Load notification preferences by user

(Full detailed table and examples are in `DYNAMO-TABLES.md`.)

---

## 4) Real-time model with AppSync subscriptions

Subscriptions are scoped by org and conversation membership.

### Core subscriptions

- `onMessageCreated(orgId, conversationId)`
  - Delivered to members of the conversation
- `onMessageRemoved(orgId, conversationId)`
  - Delivered to members when a message is moderated/deleted
- `onConversationUpdated(orgId, conversationId)`
  - Membership/meta changes
- `onModerationEvent(orgId)`
  - Admin/mod-only stream for report queue updates

### Delivery and filtering strategy

1. Mutation executes (`sendMessage`, `removeMessage`, etc.)
2. Lambda resolver validates org, role, membership, ban status
3. Resolver writes item(s) to DynamoDB
4. AppSync triggers subscription event
5. Clients apply local optimistic reconciliation

Security rule: Never trust client-side subscription filters alone; enforce authorization in resolver execution path and return only allowed payloads.

---

## 5) Authentication and authorization

## 5.1 Cognito-native mode (default)

- AppSync authorization mode: Cognito User Pools
- JWT claims used:
  - `sub` (userId)
  - `custom:org_id` or mapped claim
  - optional `custom:roles`
- Resolver context maps claims to domain actor

## 5.2 BYO auth mode

- AppSync additional authorization mode: OpenID Connect
- Host app provides JWT from trusted issuer
- Claim mapping contract (required):
  - `sub` => user id
  - `org_id` => tenant/org id
  - `roles` => optional role array

## 5.3 Role model

- `ORG_ADMIN`
  - full org chat + moderation controls
- `SUB_ADMIN`
  - delegated admin controls; configurable scope
- `MODERATOR`
  - report triage, takedown, bans (policy configurable)
- `MEMBER`
  - standard messaging in authorized conversations

Authorization checks happen in Lambda resolvers for all state-changing operations.

---

## 6) Moderation-first architecture

Moderation is a first-class subsystem, not an add-on.

### 6.1 Report flow

1. Member reports a message/user (`createReport`)
2. Report item stored in `OpenChannel_Moderation`
3. `onModerationEvent` subscription pushes to moderator dashboard
4. Moderator reviews evidence and takes action:
   - dismiss report
   - remove message
   - ban user and/or IP
5. Action is audit-logged

### 6.2 Ban model

Supports both user and IP dimensions:

- User ban: `subjectType = USER`, `subjectId = userId`
- IP ban: `subjectType = IP`, `subjectId = ipHash/ipCanonical`

Ban duration:

- Temporary: `expiresAt` set
- Permanent: `expiresAt = null`

Scope options:

- org-wide (default)
- conversation-scoped (optional policy)

### 6.3 Message removal model

Soft-delete with moderation metadata:

- message body replaced with tombstone marker
- `isRemoved = true`
- `removedBy`, `removedAt`, `removeReason`

This preserves auditability while removing harmful content from normal clients.

---

## 7) Notification architecture

OpenChannel emits events for user-facing notifications and downstream integrations.

### 7.1 Event hooks

- `MESSAGE_CREATED`
- `MENTION_CREATED`
- `REPORT_CREATED`
- `REPORT_RESOLVED`
- `BAN_CREATED`

### 7.2 Delivery channels

- **SNS** for fanout and internal integrations
- **SES** for email notifications
- **Webhook** for host app integrations (Slack/Teams/custom systems)

### 7.3 Per-user notification preferences

`NotificationPreference` controls:

- enabled categories (mentions, DMs, moderation alerts)
- channel-level toggles (email, webhook, in-app)
- quiet hours (timezone-aware)
- digest vs immediate mode

Preference evaluation occurs in notification Lambda before fanout.

---

## 8) IP logging approach (resolver middleware)

IP logging is handled in Lambda resolver middleware for mutations that create user-generated content and moderation events.

### Flow

1. Resolver receives AppSync context
2. Middleware extracts request metadata:
   - source IP (from forwarded headers/context where available)
   - user agent
   - request id
3. IP is canonicalized and hashed (salted, KMS-managed secret)
4. Store fields on message/report event:
   - `ipHash`
   - `ipVersion` (v4/v6)
   - `requestFingerprint`
5. Raw IP retention optional and configurable (default off)

Principles:

- Privacy-aware by default (hash-first)
- Sufficient traceability for abuse handling
- Clear retention policy per org

---

## 9) Chat type implementations

## 9.1 DM (1:1)

- exactly two members
- created lazily on first message or explicitly via `createDmConversation`
- uniqueness constraint per member pair per org (enforced via lookup index)

## 9.2 Request Group

- one requester + all helper members tied to a host-app request/case id
- optional external reference: `externalRef = REQUEST#{id}`
- auto-managed membership when helpers are reassigned (integration hook)

## 9.3 Admin channel

- org-level channel restricted to admin/sub-admin/moderator roles
- used for internal operations, escalation, compliance

---

## 10) Multi-tenant isolation strategy

Isolation is enforced at three layers:

1. **Identity layer**: every token carries `orgId`
2. **Resolver layer**: write/read operations validate token org against item org
3. **Storage layer**: keys are org-prefixed and query patterns require org partitioning

No cross-org query path is exposed in schema.

---

## 11) Deployment model

Infrastructure is packaged in `packages/core` as a CDK construct:

- AppSync API + schema deployment
- DynamoDB tables and GSIs
- Lambda functions + IAM permissions
- Optional Cognito setup
- SNS topics / SES permissions / webhook event pipeline

Integrators can deploy:

- full stack (default)
- partial stack (BYO auth, custom notifications)

---

## 12) Operational guidance

- Use CloudWatch metrics and alarms for:
  - Lambda errors/throttles
  - AppSync resolver latency
  - DynamoDB throttles/hot partitions
- Use structured logs with correlation IDs
- Enable X-Ray tracing for Lambda/AppSync integration paths
- Run periodic moderation audit exports to S3 (optional)

---

## 13) Open-source positioning

OpenChannel is intentionally positioned as the first **open-source, serverless-native, AWS-integrated** bolt-on chat engine.

Unlike Matrix/Rocket.Chat-style deployments that require independent server stacks, or proprietary chat APIs that externalize core communication data, OpenChannel keeps chat as part of your AWS architecture while minimizing operational burden.
