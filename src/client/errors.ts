import type { ZodError } from 'zod';

export class ApiHttpError extends Error {
  readonly status: number;
  readonly url: string;
  readonly details?: unknown;

  constructor(status: number, url: string, details?: unknown) {
    super(`HTTP ${status} on ${url}`);
    this.name = 'ApiHttpError';
    this.status = status;
    this.url = url;
    this.details = details;
  }
}

export class ApiNetworkError extends Error {
  readonly url: string;

  constructor(url: string, cause?: unknown) {
    super(`Network error on ${url}`, { cause });
    this.name = 'ApiNetworkError';
    this.url = url;
  }
}

export class ApiValidationError extends Error {
  readonly url: string;
  readonly zodError: ZodError;

  constructor(url: string, zodError: ZodError) {
    super(`Validation failed for ${url}`);
    this.name = 'ApiValidationError';
    this.url = url;
    this.zodError = zodError;
  }
}
