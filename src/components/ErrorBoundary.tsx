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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#241d15]/75 p-6 text-[#3a3126] backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-[#bfa984]/85 bg-gradient-to-b from-[#ede4d2]/50 via-[#e9dfcc]/50 to-[#dfd3bc]/50 p-6 shadow-2xl backdrop-blur-md">
            <h2 className="font-display text-xl font-bold text-rose-700">3D Viewport Interrupted</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4a3e30]">{this.state.errorMessage}</p>
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {this.state.recoveryAttempts < 3 && (
                <button
                  type="button"
                  onClick={this.handleRecover}
                  className="rounded-lg border border-[#b49d76] bg-[#faf6ee] px-4 py-2.5 text-sm font-semibold text-[#3a3126] transition-transform hover:bg-white active:scale-95"
                >
                  Try Recovery
                </button>
              )}
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-[#0e7490] bg-[#0891b2] px-5 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#0e7490] active:scale-95"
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
