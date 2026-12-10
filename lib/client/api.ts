import { BASE_PATH } from '@/lib/constants';
import type { ApiErrorBody } from '@/lib/types';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function apiRequest<T>(route: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${BASE_PATH}/api${route}`, options);
  const contentType = response.headers.get('content-type') || '';
  const body: unknown = response.status === 204
    ? null
    : contentType.includes('application/json')
      ? await response.json().catch(() => null)
      : await response.text().catch(() => '');

  if (!response.ok) {
    const errorBody = body && typeof body === 'object' ? body as Partial<ApiErrorBody> : null;
    throw new ApiError(errorBody?.erro || `A requisição falhou (${response.status}).`, response.status);
  }

  return body as T;
}
