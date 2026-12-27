import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'Unexpected rendering error' };
  }

  componentDidCatch(error: Error) {
    console.error('[ErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#080D18] p-6 text-[#F5F7FA]">
          <div className="w-full max-w-md rounded-3xl border border-dangerbuzz/40 bg-navy-900 p-7 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-10 w-10 text-dangerbuzz" />
            <h1 className="mt-4 font-display text-xl font-bold text-white">Something went wrong</h1>
            <p className="mt-2 text-xs text-slate-400">{this.state.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-limebuzz px-5 py-2.5 text-sm font-bold text-navy-950"
            >
              <RotateCcw className="h-4 w-4" /> Reload App
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
