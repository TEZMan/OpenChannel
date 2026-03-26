# OpenChannel Roadmap

This roadmap defines phased delivery from core open-source engine to hosted platform.

## Phase 1 — Core Messaging (MVP)

**Goal:** functional real-time chat with baseline moderation.

### Scope

- Multi-tenant org model
- Conversation types:
  - DM (1:1)
  - Request Group
  - Admin channel
- Real-time messaging with AppSync subscriptions
- Membership management
- Basic moderation:
  - report creation
  - moderation queue listing
  - message removal
  - temp/permanent user bans

### Deliverables

- AppSync schema + resolvers
- DynamoDB core + moderation tables
- Lambda resolver logic for authZ and moderation checks
- JS client SDK (`@openchannel/client`) basic API
- Example web app integration

### Exit criteria

- p95 message send-to-deliver under defined SLO
- moderation actions enforceable in real-time
- no cross-tenant access in security tests

---

## Phase 2 — Notifications, Preferences, Attachments

**Goal:** make chat operationally useful in production apps.

### Scope

- Notification event pipeline
- Per-user notification preferences
- SNS + SES + webhook integrations
- File attachment metadata + signed URL workflow (S3)
- Digest vs immediate notification policies

### Deliverables

- NotificationPreference schema + storage
- Notification Lambda + retry/DLQ behavior
- Attachment APIs and client helpers
- Admin docs for channel configuration

### Exit criteria

- reliable notification fanout with retries
- preference toggles respected at delivery-time
- attachment uploads and retrieval stable under load

---

## Phase 3 — Presence UX + Security Enhancements

**Goal:** advanced chat ergonomics and stronger privacy.

### Scope

- Typing indicators
- Read receipts / read cursors
- Presence status (online/away/offline)
- Optional E2E encryption framework (pluggable key management strategy)

### Deliverables

- Presence table + TTL strategy
- Subscription updates for typing/read events
- Cryptographic architecture doc + initial implementation hooks

### Exit criteria

- low-latency typing/read propagation
- optional encryption mode validated with interoperability tests

---

## Phase 4 — Developer Experience (UI + Infra Packaging)

**Goal:** make OpenChannel easy to adopt in new and existing apps.

### Scope

- `@openchannel/react` component library
- `@openchannel/core` CDK construct for one-command deployment
- Theming and host-app customization API
- Opinionated starter templates

### Deliverables

- ChatWindow, ConversationList, Composer, ModerationPanel components
- CDK construct with configurable auth mode (Cognito/BYO)
- End-to-end deployment guides and architecture recipes

### Exit criteria

- host app can go from zero to production pilot quickly
- infra and UI packages versioned and documented

---

## Phase 5 — Hosted SaaS Offering

**Goal:** optional managed version while preserving OSS core.

### Scope

- Hosted control plane for provisioning org instances
- Usage metering and billing hooks
- Managed moderation dashboard
- Enterprise features (SAML, audit exports, retention controls)

### Deliverables

- Multi-environment SaaS control API
- tenant onboarding automation
- pricing/plan architecture

### Exit criteria

- OSS and hosted product boundaries clearly documented
- migration path between self-hosted AWS and hosted SaaS

---

## Cross-phase quality tracks

These run continuously across all phases:

- Security hardening and threat modeling
- Load/perf testing (AppSync + DynamoDB + Lambda)
- Observability (structured logs, metrics, tracing)
- Backward-compatible schema evolution policy
- Contributor experience and governance for open-source growth
