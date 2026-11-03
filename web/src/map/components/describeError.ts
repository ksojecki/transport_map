import type { TFunction } from 'i18next';
import { ApiError } from '../api';

export function describeError(error: unknown, t: TFunction): string {
  if (error instanceof ApiError) {
    if (error.serverMessage) {
      return error.serverMessage;
    }
    if (error.status === 429) {
      return t('results.rateLimited');
    }
    return error.status < 400
      ? t('results.invalidResponse')
      : t('results.serverError', { status: error.status });
  }
  return error instanceof Error ? error.message : String(error);
}
