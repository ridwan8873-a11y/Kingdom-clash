import React from 'react';
import { Cloud, Film, Play } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
  onWatchTrailer: () => void;
  onOpenBackup: () => void;
  cloudConnected?: boolean;
  isAndroidNative?: boolean;
}

export function TitleScreen({ onStart, onWatchTrailer, onOpenBackup, cloudConnected, isAndroidNative }: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col items-center justify-between py-10 px-4">
      {/* Upper calm negative-space bespoke SVG royal crest title lockup */}
      <div className="flex flex-col items-center mt-2">
        <svg viewBox="0 0 420 120" className="w-[min(420px,88vw)] h-auto drop-shadow-[0_6px_14px_rgba(0,0,0,0.55)]" role="img" aria-label="KINGDOM CLASH">
          <defs>
            <linearGradient id="kcGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fff3b0" />
              <stop offset="50%" stopColor="#f5b82e" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="kcBanner" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
          </defs>
          {/* Crown emblem */}
          <path d="M180 28 L188 8 L210 22 L232 8 L240 28 Z" fill="url(#kcGold)" stroke="#451a03" strokeWidth="3" strokeLinejoin="round" />
          <circle cx="210" cy="14" r="3" fill="#fef08a" />
          {/* Ribbon banner */}
          <path d="M36 42 L384 42 L370 72 L384 100 L36 100 L50 72 Z" fill="url(#kcBanner)" stroke="#451a03" strokeWidth="4" strokeLinejoin="round" />
          <path d="M46 49 L374 49 L364 72 L374 93 L46 93 L56 72 Z" fill="none" stroke="#f5c451" strokeWidth="2" />
          <text
            x="210"
            y="81"
            textAnchor="middle"
            fill="url(#kcGold)"
            stroke="#2c1202"
            strokeWidth="6"
            paintOrder="stroke fill"
            style={{ fontFamily: "'Bricolage Grotesque', system-ui, sans-serif", fontWeight: 800, fontSize: 38, letterSpacing: 2 }}
          >
            KINGDOM CLASH
          </text>
        </svg>
      </div>

      {/* Lower-center Primary Play, Trailer & Cloud/Backup CTAs */}
      <div className="flex flex-col items-center gap-3 pointer-events-auto mb-2">
        <div className="flex flex-col sm:flex-row items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="game-btn-gold font-display font-extrabold text-xl px-10 py-4 rounded-2xl flex items-center gap-3 cursor-pointer transition-transform hover:scale-105"
          >
            <Play className="w-6 h-6 fill-current" />
            MAIN SEKARANG
          </button>
          <button
            type="button"
            data-trailer-open="true"
            onClick={onWatchTrailer}
            className="game-btn-stone font-display font-extrabold text-base px-6 py-4 rounded-2xl flex items-center gap-2 text-amber-200 cursor-pointer transition-transform hover:scale-105"
          >
            <Film className="w-5 h-5 text-amber-300" />
            Tonton Trailer
          </button>
        </div>
        <button
          type="button"
          data-restore-open="true"
          onClick={onOpenBackup}
          className="game-btn-stone px-4 py-2 rounded-xl text-xs font-bold text-emerald-200 flex items-center gap-2 cursor-pointer transition-transform hover:scale-105"
        >
          <Cloud className="w-4 h-4 text-emerald-300" />
          {isAndroidNative
            ? 'Pulihkan Data / Cadangan APK'
            : cloudConnected
            ? 'Cloud Save Aktif · Kelola Cadangan'
            : 'Pulihkan Data / Cloud Save APK'}
        </button>
        <p className="text-xs font-semibold text-white/95 text-stroke-sm">
          Seret untuk geser kamera · Scroll untuk zoom · Ketuk bangunan
        </p>
      </div>
    </div>
  );
}
