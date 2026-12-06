import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = { errorMessage: null };

  public static getDerivedStateFromError(error: Error): State {
    return { errorMessage: error.message || 'An unexpected rendering error occurred.' };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Game Runtime Error:', error, info);
  }

  public render(): ReactNode {
    if (this.state.errorMessage) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950 p-6 text-slate-100">
          <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-slate-900 p-6 shadow-2xl">
            <h2 className="font-display text-xl font-bold text-red-400">3D Viewport Unavailable</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{this.state.errorMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-transform active:scale-95"
            >
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
