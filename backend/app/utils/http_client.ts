/**
 * Shared outbound HTTP helpers for real drivers (Kavenegar, Zarinpal).
 * Timeout + single retry on transient network failures — never retries
 * application-level 4xx responses.
 */

export class HttpTimeoutError extends Error {
  constructor(message = 'HTTP request timed out') {
    super(message)
    this.name = 'HttpTimeoutError'
  }
}

export class HttpNetworkError extends Error {
  constructor(message = 'HTTP network error') {
    super(message)
    this.name = 'HttpNetworkError'
  }
}

export type JsonFetchOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  headers?: Record<string, string>
  body?: unknown
  /** Abort after this many ms (default 10_000). */
  timeoutMs?: number
  /** Extra attempts after the first failure (default 1 → 2 total tries). */
  retries?: number
}

/**
 * JSON fetch with AbortSignal timeout and one retry on timeout/network errors.
 */
export async function fetchJson(
  url: string,
  options: JsonFetchOptions = {}
): Promise<{ status: number; body: unknown }> {
  const timeoutMs = options.timeoutMs ?? 10_000
  const retries = options.retries ?? 1
  let lastError: unknown

  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const response = await fetch(url, {
        method: options.method ?? 'GET',
        headers: {
          Accept: 'application/json',
          ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...options.headers,
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      })
      let body: unknown = null
      const text = await response.text()
      if (text) {
        try {
          body = JSON.parse(text)
        } catch {
          body = text
        }
      }
      return { status: response.status, body }
    } catch (error) {
      lastError = error
      const isAbort =
        error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
      const isNetwork =
        error instanceof TypeError ||
        (error instanceof Error && /fetch|network|ECONN|ENOTFOUND/i.test(error.message))
      if ((!isAbort && !isNetwork) || attempt === retries) {
        if (isAbort) throw new HttpTimeoutError()
        if (isNetwork)
          throw new HttpNetworkError(error instanceof Error ? error.message : undefined)
        throw error
      }
    } finally {
      clearTimeout(timer)
    }
  }

  throw lastError instanceof Error ? lastError : new HttpNetworkError()
}
