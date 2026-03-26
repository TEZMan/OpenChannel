import type { AppSyncResolverEvent } from 'aws-lambda';
import { AppSyncError, asAppSyncError } from './errors.js';

type ResolverFn = (event: AppSyncResolverEvent<any>) => Promise<any>;

export function withErrorHandling(fn: ResolverFn): ResolverFn {
  return async (event) => {
    try {
      return await fn(event);
    } catch (error) {
      if (error instanceof AppSyncError) {
        const e = new Error(error.message) as Error & { extensions?: unknown };
        e.extensions = { code: error.code, details: error.details };
        throw e;
      }
      asAppSyncError(error);
    }
  };
}
