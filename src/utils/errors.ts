/**
 * Typed error classes for the QTI application.
 * Categorized by recoverability and source.
 */

export class AppError extends Error {
    readonly code: string;
    readonly meta?: Record<string, unknown>;
    readonly timestamp: number;

    constructor(code: string, message: string, meta?: Record<string, unknown>) {
        super(message);
        this.code = code;
        this.meta = meta;
        this.timestamp = Date.now();
        Object.setPrototypeOf(this, new.target.prototype);
    }
}

/** Invalid QTI manifest, missing resource, bad user input. UX: show location + "fix content". */
export class UserError extends AppError {
    constructor(message: string, meta?: Record<string, unknown>) {
        super('USER_ERROR', message, meta);
    }
}

/** Network timeouts, rate limits. UX: automatic retry with backoff + spinner. */
export class TransientError extends AppError {
    constructor(message: string, meta?: Record<string, unknown>) {
        super('TRANSIENT', message, meta);
    }
}

/** Service down, DB corruption. UX: friendly "try again later". */
export class SystemError extends AppError {
    constructor(message: string, meta?: Record<string, unknown>) {
        super('SYSTEM', message, meta);
    }
}

/** CORS, auth failure. UX: explicit re-auth or blocked. */
export class SecurityError extends AppError {
    constructor(message: string, meta?: Record<string, unknown>) {
        super('SECURITY', message, meta);
    }
}

/** Bug/crash. UX: "Something went wrong" + feedback button. */
export class UnexpectedError extends AppError {
    constructor(message: string, meta?: Record<string, unknown>) {
        super('UNEXPECTED', message, meta);
    }
}
