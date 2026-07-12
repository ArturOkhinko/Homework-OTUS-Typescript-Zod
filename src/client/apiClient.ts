import { z } from 'zod';
import type { ApiClientOptions, GetRequestOptions, RetryOptions } from './types.js';
import { ApiHttpError, ApiNetworkError, ApiValidationError } from './errors.js';
import { URLSearchParams } from 'node:url';

export class ApiClient {
  private readonly baseURL: string;
  private readonly headers: Record<string, string>;
  private readonly defaultRetry?: RetryOptions;
  private readonly cache = new Map<string, { data: unknown; expiresAt: number }>()

  constructor(options: ApiClientOptions) {
    this.baseURL = options.baseURL.replace(/\/$/, '');
    this.headers = options.headers ?? {};
    this.defaultRetry = options.retry;
  }

  async get<
    TResponse extends z.ZodType,
    TQuery = unknown,
  >(
    path: string,
    options: GetRequestOptions<TQuery> & { responseSchema: TResponse },
  ): Promise<z.infer<TResponse>> {
    const baseUrl = this.buildUrl(path)
    const query = this.validateQuery(baseUrl, options)
    const url = baseUrl + this.buildQueryString(query)
    const headers = this.mergeHeaders(options.headers)

    const cacheKey = this.buildCacheKey(url, headers)
    const cached = this.getFromCache<z.infer<TResponse>>(cacheKey, options.cacheTtlMs)
    if (cached !== undefined) {
      return cached
    }

    const data = await this.withRetry(
      () => this.executeRequest(url, headers, options.responseSchema, options.signal),
      this.mergeRetry(options.retry),
      options.signal,
    )
    this.saveToCache(cacheKey, data, options.cacheTtlMs)
    return data
  }

  private buildCacheKey(url: string, headers: Record<string, string>): string {
    const normalizedHeaders = Object.keys(headers)
      .sort()
      .map((name) => `${name.toLowerCase()}:${headers[name]}`)
      .join("|")
    return `${url}\n${normalizedHeaders}`
  }

  private getFromCache<T>(key: string, ttlMs?: number): T | undefined {
    if (!ttlMs) return undefined

    const entry = this.cache.get(key)
    if (!entry) return undefined

    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key)
      return undefined
    }
    return entry.data as T
  }

  private saveToCache(key: string, data: unknown, ttlMs?: number): void {
    if (!ttlMs) return
    this.cache.set(key, { data, expiresAt: Date.now() + ttlMs })
  }
  
  private buildQueryString(_query: unknown): string {
    if (!_query || typeof _query !== 'object') {
      return ""
    }

    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(_query)) {
      if (value !== undefined && value !== null) {
        params.append(key, String(value))
      }
    }

    const queryString = params.toString()
    return queryString ? "?" + queryString : ""
  }

  private mergeHeaders(_local?: Record<string, string>): Record<string, string> {
    return { ...this.headers, ..._local };
  }

  private buildUrl(path: string): string {
    const normalizedPath = path.startsWith("/") ? path : "/" + path
    return this.baseURL + normalizedPath
  }

  private async readBody(response: Response): Promise<unknown> {
    try {
      return await response.json()
    }
    catch(e) {
      return undefined
    }
  }

  private validateQuery<TQuery>(
    url: string,
    options: GetRequestOptions<TQuery>,
  ): TQuery | undefined {
    if (!options.querySchema) return options.query;
  
    const result = options.querySchema.safeParse(options.query);
    if (!result.success) {
      throw new ApiValidationError(url, result.error);
    }
    return result.data;
  }

  private async executeRequest<TResponse extends z.ZodType>(
    url: string,
    headers: Record<string, string>,
    responseSchema: TResponse,
    signal?: AbortSignal,
  ): Promise<z.infer<TResponse>> {
    const response = await this.fetchOrThrow(url, headers, signal)

    if (response.status >= 400) {
      const details = await this.readBody(response)
      throw new ApiHttpError(response.status, url, details)
    }
  
    const data = await response.json()
    const result = responseSchema.safeParse(data)
    if (!result.success) {
      throw new ApiValidationError(url, result.error)
    }
  
    return result.data
  }

  private async fetchOrThrow(
    url: string,
    headers: Record<string, string>,
    signal?: AbortSignal,
  ): Promise<Response> {
    try {
      return await fetch(url, { method: "GET", headers, signal })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new ApiNetworkError(url, error)
    }
  }

  private mergeRetry(local?: RetryOptions): RetryOptions {
    return { ...this.defaultRetry, ...local }
  }

  private async withRetry<T>(
    fn: () => Promise<T>,
    retry?: RetryOptions,
    signal?: AbortSignal,
  ): Promise<T> {
    const maxAttempts = retry?.maxAttempts ?? 3
    const baseDelay = retry?.baseDelay ?? 0

    let lastError: unknown
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await fn()
      } catch (error) {
        lastError = error
        const isLastAttempt = attempt === maxAttempts - 1
        if (!this.isRetryable(error) || isLastAttempt) {
          throw error
        }
        await this.delay(baseDelay * 2 ** attempt, signal)
      }
    }
    throw lastError
  }
  
  private isRetryable(error: unknown): boolean {
    if (error instanceof ApiNetworkError) return true
    return error instanceof ApiHttpError && error.status >= 500
  }
  
  private delay(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) {
        reject(signal.reason)
        return
      }

      const onAbort = () => {
        clearTimeout(timer)
        reject(signal?.reason)
      }

      const timer = setTimeout(() => {
        signal?.removeEventListener("abort", onAbort)
        resolve()
      }, ms)

      signal?.addEventListener("abort", onAbort, { once: true })
    })
  }
}
