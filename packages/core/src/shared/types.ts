import type { AppSyncResolverEvent } from 'aws-lambda';

export type ResolverEvent<TArgs = Record<string, unknown>> = AppSyncResolverEvent<TArgs>;

export type MemberRole = 'ORG_ADMIN' | 'SUB_ADMIN' | 'MODERATOR' | 'MEMBER';

export interface ActorContext {
  orgId: string;
  userId: string;
  roles: MemberRole[];
  requestId: string;
  ip?: string;
  ipHash?: string;
  requestFingerprint?: string;
}
