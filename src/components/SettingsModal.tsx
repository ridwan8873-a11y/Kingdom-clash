import React, { useState } from 'react';
import { Cloud, Film, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { GameSettings, GraphicsQuality } from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  cloudConnected?: boolean;
  onChange: (next: GameSettings) => void;
  onOpenBackup: () => void;
  onOpenTrailer: () => void;
  onResetVillage: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  cloudConnected,
  onChange,
  onOpenBackup,
  onOpenTrailer,
  onResetVillage,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const qualities: GraphicsQuality[] = ['low', 'medium', 'high'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="game-panel-warm rounded-2xl w-full max-w-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display text-xl font-extrabold text-amber-100">Settings</h2>
          <button type="button" onClick={onClose} className="text-stone-300 hover:text-white cursor-pointer" aria-label="Tutup settings">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="mb-4">
          <div className="text-xs font-bold text-amber-200 mb-2">Kualitas Grafis (Optimasi HP / Android)</div>
          <div className="grid grid-cols-3 gap-2">
            {qualities.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onChange({ ...settings, quality: q })}
                className={`py-2 rounded-xl text-xs font-extrabold capitalize cursor-pointer ${
                  settings.quality === q ? 'game-btn-gold' : 'game-btn-stone'
                }`}
              >
                {q === 'low' ? 'Hemat HP' : q === 'medium' ? 'Sedang' : 'Tinggi'}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-stone-400 mt-1.5 leading-snug">
            Mode <strong className="text-amber-200">Hemat HP</strong> otomatis aktif di ponsel (tanpa bayangan berat &amp; efek awan agar ringan dan tidak panas).
          </p>
        </div>

        {/* Cloud Save, Audio Toggles & Trailer Mode */}
        <div className="space-y-2.5 mb-5">
          <button
            type="button"
            data-open-backup="true"
            onClick={onOpenBackup}
            className="w-full game-btn-stone px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold text-emerald-200 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Cloud className="w-4 h-4 text-emerald-300" />
              Cloud Save &amp; Backup APK
            </span>
            <span className={cloudConnected ? 'text-emerald-300 text-xs' : 'text-amber-300 text-xs'}>
              {cloudConnected ? 'Terhubung' : 'Kelola'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...settings, musicEnabled: !settings.musicEnabled })}
            className="w-full game-btn-stone px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {settings.musicEnabled ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
              Musik Desa
            </span>
            <span className={settings.musicEnabled ? 'text-emerald-300 text-xs' : 'text-stone-400 text-xs'}>
              {settings.musicEnabled ? 'Aktif' : 'Mati'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ ...settings, sfxEnabled: !settings.sfxEnabled })}
            className="w-full game-btn-stone px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {settings.sfxEnabled ? <Volume2 className="w-4 h-4 text-emerald-300" /> : <VolumeX className="w-4 h-4 text-rose-300" />}
              Efek Suara
            </span>
            <span className={settings.sfxEnabled ? 'text-emerald-300 text-xs' : 'text-stone-400 text-xs'}>
              {settings.sfxEnabled ? 'Aktif' : 'Mati'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenTrailer}
            className="w-full game-btn-stone px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-bold text-amber-200 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Film className="w-4 h-4 text-amber-300" />
              Putar Mode Trailer 3D
            </span>
            <span className="text-xs text-amber-300">Tonton</span>
          </button>
        </div>

        {/* Reset village */}
        <div className="border-t border-white/10 pt-3">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full game-btn-stone px-3.5 py-2.5 rounded-xl text-xs font-bold text-rose-300 flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset Desa Baru
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetVillage();
                  setConfirmReset(false);
                }}
                className="flex-1 game-btn-crimson py-2 rounded-xl text-xs font-extrabold cursor-pointer"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="flex-1 game-btn-stone py-2 rounded-xl text-xs font-bold cursor-pointer"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
