import { useState, useCallback, useRef } from 'react';

export type RetryStatus = 'idle' | 'loading' | 'success' | 'error';

interface UseRetryResult<T> {
    data: T | null;
    status: RetryStatus;
    error: Error | null;
    attempt: number;
    /** Manually trigger a (re)fetch. Resets attempt counter by default. */
    execute: (resetAttempts?: boolean) => Promise<void>;
}

/**
 * Hook that wraps an async operation with automatic retry,
 * exponential backoff, and status tracking for building retry UI.
 *
 * @param fn       The async function to execute (e.g. fetch a resource)
 * @param maxRetries  Maximum number of retry attempts (default 3)
 */
export function useRetry<T>(
    fn: () => Promise<T>,
    maxRetries = 3
): UseRetryResult<T> {
    const [data, setData] = useState<T | null>(null);
    const [status, setStatus] = useState<RetryStatus>('idle');
    const [error, setError] = useState<Error | null>(null);
    const [attempt, setAttempt] = useState(0);
    const attemptRef = useRef(0);

    const execute = useCallback(
        async (resetAttempts = true) => {
            if (resetAttempts) {
                attemptRef.current = 0;
                setAttempt(0);
            }

            setStatus('loading');
            setError(null);

            while (attemptRef.current <= maxRetries) {
                try {
                    const result = await fn();
                    setData(result);
                    setStatus('success');
                    return;
                } catch (err) {
                    attemptRef.current += 1;
                    setAttempt(attemptRef.current);

                    if (attemptRef.current > maxRetries) {
                        setError(err instanceof Error ? err : new Error(String(err)));
                        setStatus('error');
                        return;
                    }

                    // Exponential backoff: 200ms × 2^attempt + jitter
                    const delay = 200 * Math.pow(2, attemptRef.current) + Math.random() * 100;
                    await new Promise((r) => setTimeout(r, delay));
                }
            }
        },
        [fn, maxRetries]
    );

    return { data, status, error, attempt, execute };
}
