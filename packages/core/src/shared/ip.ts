import { createHash } from 'node:crypto';

export function extractSourceIp(event: { request?: { headers?: Record<string, string> } }): string | undefined {
  const headers = event.request?.headers ?? {};
  return headers['x-forwarded-for']?.split(',')[0]?.trim() ?? headers['X-Forwarded-For']?.split(',')[0]?.trim();
}

export function hashIp(ip: string | undefined, salt: string): string | undefined {
  if (!ip) return undefined;
  return `v1:${createHash('sha256').update(`${salt}:${ip}`).digest('hex')}`;
}

export function requestFingerprint(ipHash: string | undefined, userAgent: string | undefined, requestId: string): string {
  return createHash('sha256').update(`${ipHash ?? 'na'}:${userAgent ?? 'na'}:${requestId}`).digest('hex');
}
