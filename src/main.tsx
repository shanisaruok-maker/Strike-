import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  hasError: boolean;
}

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('Unhandled app error:', error.message);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh w-full flex flex-col items-center justify-center bg-[#070B14] text-slate-100 p-6 text-center">
          <h1 className="font-display font-bold text-3xl uppercase tracking-wider text-amber-300">
            TYPE STRIKE
          </h1>
          <p className="mt-2 text-sm text-slate-300 max-w-sm">
            Something went wrong while rendering the game. Reload to recover.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-5 h-10 px-6 rounded-lg bg-amber-500 hover:bg-amber-400 text-[#070B14] font-semibold text-sm"
          >
            Reload Game
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

if (typeof window !== 'undefined' && import.meta.env.PROD) {
  registerSW({ immediate: true });
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
