import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected application error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-background text-ink flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg bg-surface border border-line p-6 flex flex-col gap-4">
            <h1 className="font-headline text-headline-md text-ink">Unable to load view</h1>
            <p className="font-body text-body-sm text-ink-2">
              Please reload the page or check your sign-in session and connection.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="self-start px-4 py-2 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90 transition-opacity"
            >
              Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
