import type { ZodType } from 'zod';

export interface ApiClientOptions {
  baseURL: string;
  headers?: Record<string, string>;
  retry?: RetryOptions;
}

export interface GetRequestOptions<TQuery> {
  responseSchema: ZodType;
  querySchema?: ZodType<TQuery>;
  query?: TQuery;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  retry?: RetryOptions;
  cacheTtlMs?: number;
}

export interface RetryOptions {
  maxAttempts?: number;
  baseDelay?: number;
}
