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
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('EverydayOS render recovery:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#070908] text-[#F6F3EC] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-[#121614]/90 p-7 text-center space-y-4">
            <p className="font-mono text-xs uppercase tracking-widest text-[#E4B464]">EverydayOS Recovery</p>
            <h1 className="font-display text-2xl font-bold text-[#F6F3EC]">Workspace paused safely</h1>
            <p className="text-sm text-[#9AA5A0]">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="eos-btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold"
            >
              Reload EverydayOS
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
