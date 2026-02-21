import { useState, useEffect, useCallback } from 'react';

/**
 * Like useState but persists the value to localStorage so that
 * a page reload retains progress (QTI editor state, builder state, etc.).
 *
 * Falls back to `initialValue` if nothing is stored or parsing fails.
 */
export function usePersistedState<T>(
    key: string,
    initialValue: T
): [T, React.Dispatch<React.SetStateAction<T>>, () => void] {
    const [value, setValue] = useState<T>(() => {
        try {
            const stored = localStorage.getItem(key);
            if (stored !== null) {
                return JSON.parse(stored) as T;
            }
        } catch {
            // Corrupt or non-JSON value — silently fall back
        }
        return initialValue;
    });

    // Persist on every change (debounced to avoid thrashing)
    useEffect(() => {
        const timer = setTimeout(() => {
            try {
                localStorage.setItem(key, JSON.stringify(value));
            } catch {
                // localStorage full or unavailable — ignore
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [key, value]);

    /** Manually clear the persisted value and reset to initial. */
    const clear = useCallback(() => {
        localStorage.removeItem(key);
        setValue(initialValue);
    }, [key, initialValue]);

    return [value, setValue, clear];
}
