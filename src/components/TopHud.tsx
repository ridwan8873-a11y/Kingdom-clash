import React from 'react';
import { Settings, ShieldAlert, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { formatDuration } from '../game/rules';
import { BuilderIcon, CastleIcon, ElixirIcon, GoldIcon, TrophyIcon } from './Icons';

interface TopHudProps {
  gold: number;
  maxGold: number;
  elixir: number;
  maxElixir: number;
  trophies: number;
  thLevel: number;
  buildersAvailable: number;
  buildersTotal: number;
  pendingUpgradeCount: number;
  collectibleTotal: number;
  muted: boolean;
  autoRaidEnabled: boolean;
  raidRemainingSec: number;
  onCollectAll: () => void;
  onOpenUpgrades: () => void;
  onOpenDefense: () => void;
  onToggleMute: () => void;
  onOpenSettings: () => void;
}

export function TopHud({
  gold,
  maxGold,
  elixir,
  maxElixir,
  trophies,
  thLevel,
  buildersAvailable,
  buildersTotal,
  pendingUpgradeCount,
  collectibleTotal,
  muted,
  autoRaidEnabled,
  raidRemainingSec,
  onCollectAll,
  onOpenUpgrades,
  onOpenDefense,
  onToggleMute,
  onOpenSettings,
}: TopHudProps) {
  const goldPct = Math.min(100, Math.round((gold / Math.max(1, maxGold)) * 100));
  const elixirPct = Math.min(100, Math.round((elixir / Math.max(1, maxElixir)) * 100));

  return (
    <div className="fixed top-0 left-0 right-0 z-20 pointer-events-none flex items-start justify-between p-2.5 sm:p-3 gap-2">
      {/* Top-Left: Town Hall, Trophy, Builders */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-2">
        <div className="game-panel rounded-xl px-2.5 py-1.5 flex items-center gap-2">
          <CastleIcon className="w-5 h-5 shrink-0" />
          <div className="leading-tight">
            <div className="text-[10px] font-bold text-amber-300/90">TH</div>
            <div className="font-num text-sm font-bold text-white leading-none">{thLevel}</div>
          </div>
        </div>

        <div className="game-panel rounded-xl px-2.5 py-1.5 flex items-center gap-2">
          <TrophyIcon className="w-5 h-5 shrink-0" />
          <span className="font-num text-sm font-bold text-amber-200">{trophies}</span>
        </div>

        <button
          type="button"
          onClick={onOpenUpgrades}
          className="relative game-panel hover:border-amber-400/70 transition-colors rounded-xl px-2.5 py-1.5 flex items-center gap-2 cursor-pointer"
          aria-label="Daftar bangunan belum upgrade"
          title="Daftar bangunan belum upgrade"
        >
          <BuilderIcon className="w-5 h-5 shrink-0" />
          <span className="font-num text-sm font-bold text-white">
            {buildersAvailable}/{buildersTotal}
          </span>
          {pendingUpgradeCount > 0 && (
            <span
              className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-amber-400 text-stone-950 font-num text-[10px] font-extrabold flex items-center justify-center shadow-md border border-amber-900/40"
              aria-label={`${pendingUpgradeCount} belum maksimal`}
            >
              {pendingUpgradeCount}
            </span>
          )}
        </button>
      </div>

      {/* Top-Right: Gold, Elixir, Quick Collect, Audio & Settings */}
      <div className="pointer-events-auto flex flex-col sm:flex-row items-end sm:items-center gap-2">
        <div className="flex items-center gap-2">
          {/* Gold Meter */}
          <div className="game-panel rounded-xl px-2.5 py-1 min-w-[110px] sm:min-w-[136px]">
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <GoldIcon className="w-4 h-4 shrink-0" />
              <span className="font-num text-xs sm:text-sm font-bold text-amber-200">
                {Math.round(gold).toLocaleString()}
              </span>
            </div>
            <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden">
              <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${goldPct}%` }} />
            </div>
          </div>

          {/* Elixir Meter */}
          <div className="game-panel rounded-xl px-2.5 py-1 min-w-[110px] sm:min-w-[136px]">
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <ElixirIcon className="w-4 h-4 shrink-0" />
              <span className="font-num text-xs sm:text-sm font-bold text-fuchsia-200">
                {Math.round(elixir).toLocaleString()}
              </span>
            </div>
            <div className="h-1.5 w-full bg-black/50 rounded-full overflow-hidden">
              <div className="h-full bg-fuchsia-400 transition-all duration-300" style={{ width: `${elixirPct}%` }} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {collectibleTotal >= 20 && (
            <button
              type="button"
              onClick={onCollectAll}
              className="game-btn-emerald px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label="Kumpulkan semua sumber daya"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ambil
            </button>
          )}
          <button
            type="button"
            onClick={onOpenDefense}
            className="game-btn-stone px-2.5 py-2 rounded-xl cursor-pointer flex items-center gap-1.5 text-xs font-bold text-amber-200"
            aria-label="Pertahanan Desa"
            title="Pertahanan Desa"
          >
            <ShieldAlert className={`w-4 h-4 ${autoRaidEnabled && raidRemainingSec <= 15 ? 'text-rose-400 animate-pulse' : 'text-rose-300'}`} />
            <span className="hidden sm:inline">Bertahan</span>
            {autoRaidEnabled && (
              <span className="font-num text-[10px] text-rose-200/90">{formatDuration(raidRemainingSec)}</span>
            )}
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            className="game-btn-stone p-2 rounded-xl cursor-pointer"
            aria-label={muted ? 'Aktifkan suara' : 'Bisukan suara'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-amber-200" />}
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="game-btn-stone p-2 rounded-xl cursor-pointer"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4 text-amber-100" />
          </button>
        </div>
      </div>
    </div>
  );
}
