import { randomUUID } from 'node:crypto';
import type { AppSyncIdentityCognito } from 'aws-lambda';
import { env } from './dynamo.js';
import { badRequest, forbidden } from './errors.js';
import { extractSourceIp, hashIp, requestFingerprint } from './ip.js';
import type { ActorContext, ResolverEvent } from './types.js';

export function getActor(event: ResolverEvent): ActorContext {
  const identity = event.identity as AppSyncIdentityCognito | undefined;
  const claims = identity?.claims as Record<string, string | undefined> | undefined;
  if (!identity || !claims) forbidden('Missing identity');

  const orgId = claims['custom:org_id'] ?? claims.org_id;
  const userId = claims.sub;
  if (!orgId || !userId) badRequest('Token is missing org/user claims');

  const roleClaim = claims['custom:roles'] ?? claims.roles ?? 'MEMBER';
  const roles = roleClaim.split(',').map((r) => r.trim()).filter(Boolean) as ActorContext['roles'];

  const ip = extractSourceIp(event as unknown as { request?: { headers?: Record<string, string> } });
  const ipHash = hashIp(ip, env.ipSalt);
  const ua = event.request?.headers?.['user-agent'] ?? event.request?.headers?.['User-Agent'];

  return {
    orgId,
    userId,
    roles,
    requestId: event.request?.headers?.['x-amzn-trace-id'] ?? randomUUID(),
    ip,
    ipHash,
    requestFingerprint: requestFingerprint(ipHash, ua, event.request?.headers?.['x-amzn-requestid'] ?? randomUUID()),
  };
}

export function requireRole(actor: ActorContext, allowed: ActorContext['roles']) {
  if (!actor.roles.some((r) => allowed.includes(r))) forbidden('Insufficient role');
}
