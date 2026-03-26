import type { AppSyncResolverEvent } from 'aws-lambda';
import { badRequest } from '../shared/errors.js';
import { withErrorHandling } from '../shared/resolver.js';
import { handlers } from './handlers.js';

const handlerImpl = async (event: AppSyncResolverEvent<any>) => {
  const field = event.info.fieldName;
  const fn = handlers[field];
  if (!fn) badRequest(`Unsupported resolver field: ${field}`);
  return fn(event);
};

export const handler = withErrorHandling(handlerImpl);
