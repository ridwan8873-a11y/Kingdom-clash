import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  BrickWall,
  CheckCircle2,
  Clock,
  Crosshair,
  Hammer,
  Sparkles,
  X,
} from 'lucide-react';
import { formatDuration } from '../game/rules';
import { UpgradePendingItem, VillageUpgradeOverview } from '../game/upgradeTracker';
import { BuilderIcon, CastleIcon, ElixirIcon, GoldIcon } from './Icons';

interface UpgradeTrackerModalProps {
  overview: VillageUpgradeOverview;
  gold: number;
  elixir: number;
  nowMs: number;
  onUpgrade: (buildingId: string) => void;
  onFinishNow: (buildingId: string) => void;
  onUpgradeAllWalls: () => void;
  onFocusBuilding: (buildingId: string) => void;
  onClose: () => void;
}

type TrackerTab = 'pending' | 'ready' | 'maxed';

export function UpgradeTrackerModal({
  overview,
  gold,
  elixir,
  nowMs,
  onUpgrade,
  onFinishNow,
  onUpgradeAllWalls,
  onFocusBuilding,
  onClose,
}: UpgradeTrackerModalProps) {
  const [tab, setTab] = useState<TrackerTab>('pending');

  const readyItems = useMemo(
    () => overview.pending.filter((item) => item.canAfford),
    [overview.pending]
  );

  const visiblePending = tab === 'ready' ? readyItems : overview.pending;
  const showWallCard =
    overview.walls.totalWalls > 0 &&
    ((tab === 'pending' && overview.walls.pendingCount > 0) ||
      (tab === 'ready' && overview.walls.pendingCount > 0 && overview.walls.canAffordOne) ||
      (tab === 'maxed' && overview.walls.pendingCount === 0));

  const renderPendingRow = (item: UpgradePendingItem) => {
    const statusLabel = item.canStart
      ? 'Siap'
      : item.reason === 'Semua Builder sedang bekerja'
      ? 'Builder sibuk'
      : item.costType === 'gold'
      ? 'Kurang Gold'
      : 'Kurang Elixir';

    const statusClass = item.canStart
      ? 'text-emerald-300'
      : item.canAfford
      ? 'text-amber-300'
      : 'text-rose-300';

    return (
      <div
        key={item.id}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-black/30 border border-amber-500/20 px-3 py-2.5 hover:border-amber-400/45 transition-colors"
      >
        <button
          type="button"
          onClick={() => onFocusBuilding(item.id)}
          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
          title={`Fokus ke ${item.name}`}
        >
          <div className="w-9 h-9 rounded-xl bg-stone-800/90 border border-amber-500/25 flex items-center justify-center shrink-0">
            {item.isTownHall ? (
              <CastleIcon className="w-5 h-5" />
            ) : (
              <ArrowUpCircle className={`w-5 h-5 ${item.canStart ? 'text-emerald-400' : 'text-amber-300'}`} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-bold text-sm text-amber-100 truncate">{item.name}</span>
              <span className="font-num text-[11px] font-bold text-stone-300">
                Lv.{item.level} → {item.nextLevel}{' '}
                <span className="text-stone-400">(Maks {item.maxLevelForTH})</span>
              </span>
            </div>
            <div className="flex items-center gap-3 mt-0.5 text-[11px]">
              <span className="flex items-center gap-1 font-num font-bold text-amber-200">
                {item.costType === 'gold' ? (
                  <GoldIcon className="w-3.5 h-3.5" />
                ) : (
                  <ElixirIcon className="w-3.5 h-3.5" />
                )}
                {item.cost.toLocaleString()}
              </span>
              <span className="flex items-center gap-1 text-stone-300 font-num">
                <Clock className="w-3 h-3" />
                {formatDuration(item.timeSec)}
              </span>
              <span className={`font-bold ${statusClass}`}>{statusLabel}</span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
          <button
            type="button"
            onClick={() => onFocusBuilding(item.id)}
            className="game-btn-stone px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            aria-label={`Lihat ${item.name} di peta`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            Lihat
          </button>
          <button
            type="button"
            disabled={!item.canStart}
            onClick={() => onUpgrade(item.id)}
            className={`${
              item.canStart ? 'game-btn-emerald cursor-pointer' : 'game-btn-stone opacity-55 cursor-not-allowed'
            } px-3 py-1.5 rounded-lg text-[11px] font-extrabold flex items-center gap-1`}
            aria-label={`Upgrade ${item.name}`}
          >
            <Hammer className="w-3.5 h-3.5" />
            Upgrade
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-2.5 sm:p-4">
      <div className="game-panel-warm rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div className="flex items-center gap-2.5 min-w-0">
            <BuilderIcon className="w-6 h-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-amber-100 leading-tight truncate">
                Daftar Upgrade Desa
              </h2>
              <p className="text-[11px] text-stone-300">
                Builder{' '}
                <strong className="font-num text-white">
                  {overview.builders.available}/{overview.builders.total}
                </strong>{' '}
                · <strong className="text-amber-300">Town Hall Lv.{overview.thLevel}</strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2.5 text-xs font-num font-bold">
              <span className="flex items-center gap-1 text-amber-200">
                <GoldIcon className="w-4 h-4" />
                {Math.round(gold).toLocaleString()}
              </span>
              <span className="flex items-center gap-1 text-fuchsia-200">
                <ElixirIcon className="w-4 h-4" />
                {Math.round(elixir).toLocaleString()}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-stone-300 hover:text-white p-1 cursor-pointer"
              aria-label="Tutup daftar upgrade"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Town Hall Completion Progress */}
        <div className="px-4 py-2.5 border-b border-amber-500/15 bg-black/20">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-bold text-amber-200">
              Progres Maksimal TH {overview.thLevel}
            </span>
            <span className="font-num font-bold text-white">
              {overview.maxedForTH}/{overview.totalForTH} ({overview.completionPercent}%)
            </span>
          </div>
          <div className="h-2 w-full bg-black/50 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                overview.allNonTHMaxed ? 'bg-emerald-400' : 'bg-amber-400'
              }`}
              style={{ width: `${overview.completionPercent}%` }}
            />
          </div>
          {overview.allNonTHMaxed && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-bold text-emerald-300">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              Semua bangunan & pagar sudah maksimal untuk TH {overview.thLevel}! Saatnya naikkan Town Hall.
            </div>
          )}
        </div>

        {/* Active Upgrades */}
        {overview.upgrading.length > 0 && (
          <div className="px-4 py-2.5 border-b border-amber-500/15 bg-amber-950/25 space-y-1.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              Sedang Di-upgrade ({overview.upgrading.length})
            </div>
            {overview.upgrading.map((u) => {
              const remSec = Math.max(0, (u.upgradeEndTime - nowMs) / 1000);
              return (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-xl bg-black/30 border border-amber-400/30 px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-amber-100 truncate">
                      {u.name}{' '}
                      <span className="font-num text-amber-300">
                        Lv.{u.level} → {u.targetLevel}
                      </span>
                    </div>
                    <div className="text-[11px] font-num text-stone-300 flex items-center gap-1">
                      <Clock className="w-3 h-3 text-amber-300" />
                      {formatDuration(remSec)} tersisa
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onFocusBuilding(u.id)}
                      className="game-btn-stone px-2 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                    >
                      Lihat
                    </button>
                    <button
                      type="button"
                      onClick={() => onFinishNow(u.id)}
                      className="game-btn-gold px-2.5 py-1 rounded-lg text-[11px] font-extrabold cursor-pointer"
                    >
                      Selesai
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 px-4 pt-3 pb-2">
          <button
            type="button"
            onClick={() => setTab('pending')}
            className={`${
              tab === 'pending' ? 'game-btn-gold' : 'game-btn-stone'
            } px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer`}
          >
            Belum Max ({overview.pendingBadgeCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('ready')}
            className={`${
              tab === 'ready' ? 'game-btn-emerald' : 'game-btn-stone'
            } px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer`}
          >
            Siap Upgrade ({overview.affordableCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('maxed')}
            className={`${
              tab === 'maxed' ? 'game-btn-gold' : 'game-btn-stone'
            } px-3 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer`}
          >
            Sudah Max ({overview.maxed.length + (overview.walls.totalWalls > 0 && overview.walls.pendingCount === 0 ? 1 : 0)})
          </button>
        </div>

        {/* Scrollable List */}
        <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-2">
          {/* Grouped Walls Row */}
          {showWallCard && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl bg-amber-950/35 border border-amber-400/35 px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-stone-800/90 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <BrickWall className="w-5 h-5 text-amber-300" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-sm text-amber-100">
                      Wall ({overview.walls.totalWalls} Pagar)
                    </span>
                    {overview.walls.pendingCount > 0 ? (
                      <span className="font-num text-[11px] font-bold text-amber-300">
                        {overview.walls.pendingCount} belum max · Terendah Lv.{overview.walls.lowestLevel} / {overview.walls.maxWallLevel}
                      </span>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-300">
                        Semua Lv.{overview.walls.maxWallLevel} (Maks)
                      </span>
                    )}
                  </div>
                  {overview.walls.pendingCount > 0 && (
                    <div className="flex items-center gap-3 mt-0.5 text-[11px]">
                      <span className="flex items-center gap-1 font-num font-bold text-amber-200">
                        <GoldIcon className="w-3.5 h-3.5" />
                        {overview.walls.nextUnitCost.toLocaleString()}/pagar
                      </span>
                      <span
                        className={`font-bold ${
                          overview.walls.canAffordOne ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {overview.walls.canAffordOne ? 'Siap (Instan)' : 'Kurang Gold'}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {overview.walls.pendingCount > 0 && (
                <button
                  type="button"
                  disabled={!overview.walls.canAffordOne}
                  onClick={onUpgradeAllWalls}
                  className={`${
                    overview.walls.canAffordOne
                      ? 'game-btn-gold cursor-pointer'
                      : 'game-btn-stone opacity-55 cursor-not-allowed'
                  } px-3 py-1.5 rounded-lg text-[11px] font-extrabold shrink-0 self-end sm:self-center`}
                >
                  Upgrade Semua
                </button>
              )}
            </div>
          )}

          {tab !== 'maxed' && visiblePending.map(renderPendingRow)}

          {tab === 'maxed' &&
            overview.maxed.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onFocusBuilding(item.id)}
                className="w-full flex items-center justify-between gap-2 rounded-xl bg-black/25 border border-emerald-500/20 px-3 py-2 text-left hover:border-emerald-400/45 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-emerald-100 truncate">{item.name}</div>
                    <div className="text-[11px] font-num text-emerald-300/85">
                      Lv.{item.level} / {item.maxLevelForTH} · Maksimal
                    </div>
                  </div>
                </div>
                <span className="text-[11px] font-bold text-stone-300 shrink-0 flex items-center gap-1">
                  <Crosshair className="w-3.5 h-3.5" />
                  Lihat
                </span>
              </button>
            ))}

          {/* Empty States */}
          {tab === 'pending' && !showWallCard && visiblePending.length === 0 && (
            <div className="text-center py-8 text-stone-300 text-sm">
              <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto mb-2" />
              Semua bangunan & pagar sudah maksimal!
            </div>
          )}
          {tab === 'ready' && !showWallCard && visiblePending.length === 0 && (
            <div className="text-center py-8 text-stone-300 text-sm">
              Belum ada upgrade yang bisa dibayar sekarang. Kumpulkan Gold atau Elixir dulu.
            </div>
          )}
          {tab === 'maxed' && !showWallCard && overview.maxed.length === 0 && (
            <div className="text-center py-8 text-stone-300 text-sm">
              Belum ada bangunan yang mencapai level maksimal untuk TH {overview.thLevel}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
