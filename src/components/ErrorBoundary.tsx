import React from 'react';
import './ErrorBoundary.css';

interface ErrorBoundaryProps {
    children: React.ReactNode;
    /** Optional name for the boundary (shown in error UI for context). */
    name?: string;
    /** Custom fallback component. If omitted, the default error card is shown. */
    fallback?: React.ReactNode;
}

interface ErrorBoundaryState {
    hasError: boolean;
    error?: Error;
}

/**
 * React Error Boundary — isolates crashes in a UI subtree.
 * Displays a friendly error card with a reload button and
 * optionally logs telemetry (extend componentDidCatch).
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
    constructor(props: ErrorBoundaryProps) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError(error: Error): ErrorBoundaryState {
        return { hasError: true, error };
    }

    componentDidCatch(error: Error, info: React.ErrorInfo): void {
        // Structured telemetry — extend with Sentry / Datadog as needed
        console.error('[ErrorBoundary]', {
            boundary: this.props.name ?? 'unknown',
            error: error.message,
            stack: error.stack,
            componentStack: info.componentStack,
            timestamp: new Date().toISOString(),
        });
    }

    private handleReload = (): void => {
        window.location.reload();
    };

    private handleRetry = (): void => {
        this.setState({ hasError: false, error: undefined });
    };

    render(): React.ReactNode {
        if (this.state.hasError) {
            if (this.props.fallback) {
                return this.props.fallback;
            }

            return (
                <div className="error-boundary" role="alert">
                    <div className="error-boundary-card">
                        <div className="error-boundary-icon">⚠</div>
                        <h2 className="error-boundary-title">Something went wrong</h2>
                        <p className="error-boundary-message">
                            {this.state.error?.message || 'An unexpected error occurred.'}
                        </p>
                        {this.props.name && (
                            <p className="error-boundary-context">
                                Component: <code>{this.props.name}</code>
                            </p>
                        )}
                        <div className="error-boundary-actions">
                            <button className="btn-primary" onClick={this.handleRetry}>
                                Try Again
                            </button>
                            <button className="btn-secondary" onClick={this.handleReload}>
                                Reload Page
                            </button>
                        </div>
                    </div>
                </div>
            );
        }

        return this.props.children;
    }
}

export default ErrorBoundary;
