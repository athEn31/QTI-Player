/**
 * Centralized fetch utility with timeout, retry, exponential backoff + jitter.
 * Maps HTTP status codes to typed error classes.
 */
import { TransientError, SystemError, SecurityError, UserError } from './errors';

/** Wrap a promise with a timeout — rejects with TransientError on expiry. */
function timeoutPromise<T>(promise: Promise<T>, ms: number): Promise<T> {
    const timer = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new TransientError('Request timed out', { timeoutMs: ms })), ms)
    );
    return Promise.race([promise, timer]);
}

/** Calculate backoff delay: 200ms × 2^attempt + random jitter (0-100ms). */
function backoff(attempt: number): number {
    return 200 * Math.pow(2, attempt) + Math.random() * 100;
}

export interface ApiFetchOptions extends RequestInit {
    /** Maximum number of retry attempts (default 3). */
    retries?: number;
    /** Timeout per request in ms (default 8000). */
    timeoutMs?: number;
}

/**
 * Fetches a URL with automatic retries for transient errors, timeout,
 * exponential backoff, and typed error mapping.
 *
 * - 5xx → SystemError (no retry)
 * - 429  → TransientError (retry with backoff)
 * - 401/403 → SecurityError
 * - Other 4xx → UserError
 * - Network failure / timeout → TransientError (retry)
 */
export async function apiFetch<T = unknown>(
    url: string,
    opts: ApiFetchOptions = {}
): Promise<T> {
    const { retries = 3, timeoutMs = 8000, ...fetchInit } = opts;
    let attempt = 0;

    while (true) {
        try {
            const res = await timeoutPromise(fetch(url, fetchInit), timeoutMs);

            if (!res.ok) {
                const body = await res.text().catch(() => '');

                if (res.status === 429) {
                    throw new TransientError('Rate limited', { status: 429, body });
                }
                if (res.status === 401 || res.status === 403) {
                    throw new SecurityError(`Auth failed (${res.status})`, { status: res.status, body });
                }
                if (res.status >= 500) {
                    throw new SystemError(`Server error ${res.status}`, { status: res.status, body });
                }
                // Other 4xx → user/client error (not retried)
                throw new UserError(`HTTP ${res.status}: ${body}`, { status: res.status });
            }

            // Try parsing JSON, fall back to text
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                return (await res.json()) as T;
            }
            return (await res.text()) as unknown as T;
        } catch (err) {
            attempt++;

            // Only retry transient errors
            if (err instanceof TransientError && attempt <= retries) {
                await new Promise((r) => setTimeout(r, backoff(attempt)));
                continue;
            }

            // Bubble all other errors
            throw err;
        }
    }
}
