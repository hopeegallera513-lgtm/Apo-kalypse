import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  errorMessage: string | null;
  recoveryAttempts: number;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { errorMessage: null, recoveryAttempts: 0 };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { errorMessage: error.message || 'An unexpected rendering error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[Engine/UI Boundary] Runtime fault isolated:', error, info);
  }

  private handleRecover = (): void => {
    this.setState((prev) => ({
      errorMessage: null,
      recoveryAttempts: prev.recoveryAttempts + 1,
    }));
  };

  public render(): ReactNode {
    if (this.state.errorMessage) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950 p-6 text-stone-100">
          <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-stone-900 p-6 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-red-400">3D Viewport Interrupted</h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-300">{this.state.errorMessage}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {this.state.recoveryAttempts < 3 && (
                <button
                  type="button"
                  onClick={this.handleRecover}
                  className="rounded-lg border border-stone-600 bg-stone-800 px-4 py-2.5 text-sm font-semibold text-stone-100 transition-transform hover:bg-stone-700 active:scale-95"
                >
                  Try Recovery
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-stone-950 transition-transform active:scale-95"
              >
                Reload Application
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
