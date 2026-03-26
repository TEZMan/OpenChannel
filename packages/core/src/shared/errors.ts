export class AppSyncError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export function forbidden(message = 'Forbidden'): never {
  throw new AppSyncError(message, 'FORBIDDEN');
}

export function badRequest(message: string, details?: unknown): never {
  throw new AppSyncError(message, 'BAD_REQUEST', details);
}

export function notFound(message = 'Not found'): never {
  throw new AppSyncError(message, 'NOT_FOUND');
}

export const asAppSyncError = (error: unknown): never => {
  if (error instanceof AppSyncError) {
    throw error;
  }
  const message = error instanceof Error ? error.message : 'Internal error';
  throw new AppSyncError(message, 'INTERNAL_SERVER_ERROR');
};
