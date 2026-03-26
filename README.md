# OpenChannel

> **Discord-like chat for AWS apps, without running chat servers.**

OpenChannel is an open-source, **serverless-native**, AWS-integrated chat engine you can bolt onto an existing app.

It provides real-time conversations (DMs, group channels, admin channels), moderation, bans, reports, and notification hooks using:

- **AWS AppSync** (GraphQL API + subscriptions)
- **AWS DynamoDB** (single-digit-ms persistence)
- **AWS Lambda** (authorization, moderation workflows, IP logging, notifications)
- **Amazon Cognito** (managed auth) or **BYO auth** via custom JWT/OIDC
- **SNS / SES / webhooks** (outbound notifications)

No containers. No always-on servers. No separate chat cluster to babysit.

---

## Why OpenChannel exists

Current chat options are either:

- **Self-hosted server stacks** (e.g., Matrix, Rocket.Chat) that require dedicated infrastructure and operational overhead, or
- **Proprietary SaaS APIs** (e.g., Stream, Sendbird) that are powerful but closed-source, externalized, and can create vendor lock-in.

**OpenChannel fills the gap:**

- AWS-native
- Open-source (MIT)
- Scales to zero
- Multi-tenant
- Designed as a **bolt-on subsystem** that does not require touching your host app’s existing data model

---

## Core principles

- **Bolt-on by design**: standalone GraphQL schema and DynamoDB tables
- **Serverless-first**: AppSync + Lambda + DynamoDB + Cognito
- **Multi-tenant isolation**: org-scoped data model and authorization
- **Moderation-first**: reports, user/IP bans, and message removal are first-class
- **Composable**: SDK + React components + CDK package in a monorepo

---

## Feature set (v1-v2 target)

- Real-time chat via GraphQL subscriptions
- Chat types:
  - **DM (1:1)**
  - **Request Group** (requester + all assigned helpers)
  - **Admin channel**
- Role system:
  - **org admin**
  - **sub-admin**
  - **moderator**
  - **member**
- Moderation:
  - user reports
  - admin queue
  - temporary/permanent user bans
  - temporary/permanent IP bans
  - message deletion/takedown
- Notification hooks:
  - SNS
  - SES (email)
  - custom webhook endpoints
  - per-user preference controls

---

## Monorepo layout

```text
openchannel/
├─ README.md
├─ package.json
├─ docs/
│  ├─ ARCHITECTURE.md
│  ├─ SCHEMA.graphql
│  ├─ DYNAMO-TABLES.md
│  └─ ROADMAP.md
└─ packages/
   ├─ core/      # CDK construct + infra definitions
   ├─ client/    # JS/TS SDK for web/mobile/server apps
   └─ react/     # React chat UI components
```

---

## Quick start (planned developer flow)

### 1) Clone and install

```bash
git clone https://github.com/your-org/openchannel.git
cd openchannel
npm install
```

### 2) Deploy core infrastructure (CDK)

```bash
cd packages/core
npm run cdk:bootstrap
npm run cdk:deploy
```

Expected output:

- AppSync GraphQL endpoint + API key/JWT config
- DynamoDB tables (tenant-isolated)
- Lambda resolvers and event handlers
- SNS topics + optional SES integration

### 3) Configure authentication

Choose one:

- **Cognito mode**: use User Pool + optional Identity Pool
- **BYO auth mode**: attach OIDC/JWT provider accepted by AppSync and map claims

### 4) Integrate client SDK

```ts
import { createOpenChannelClient } from '@openchannel/client';

const client = createOpenChannelClient({
  endpoint: process.env.OPENCHANNEL_GRAPHQL_ENDPOINT!,
  authToken: async () => getJwtFromYourAuthLayer(),
  orgId: 'org_123'
});

await client.sendMessage({
  conversationId: 'conv_abc',
  body: 'Hello from OpenChannel'
});
```

### 5) (Optional) Add React UI

```tsx
import { ChatWindow } from '@openchannel/react';

<ChatWindow conversationId="conv_abc" client={client} />
```

---

## Documentation

- [Architecture](./docs/ARCHITECTURE.md)
- [GraphQL Schema](./docs/SCHEMA.graphql)
- [DynamoDB Table Design](./docs/DYNAMO-TABLES.md)
- [Roadmap](./docs/ROADMAP.md)

---

## Status

OpenChannel is currently in specification + bootstrap phase. Contributions and architecture feedback are welcome.

---

## License

MIT
