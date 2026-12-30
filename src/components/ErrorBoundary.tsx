import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan tidak terduga',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1b3a4b] p-4 text-white">
          <div className="game-panel-warm rounded-2xl max-w-sm w-full p-5 text-center space-y-3">
            <h1 className="font-display text-lg font-extrabold text-amber-200">KINGDOM CLASH</h1>
            <p className="text-xs text-stone-200 leading-relaxed">
              Aplikasi mengalami kendala memuat data. Progres lokal Anda tetap aman di penyimpanan perangkat.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="game-btn-gold w-full py-2.5 rounded-xl text-sm font-extrabold cursor-pointer"
            >
              Muat Ulang Game
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
