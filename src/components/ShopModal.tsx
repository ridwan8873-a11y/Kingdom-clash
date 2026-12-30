import React, { useState } from 'react';
import { ArrowUpCircle, BrickWall, Lock, Paintbrush, X, Zap } from 'lucide-react';
import { BUILDING_LIST } from '../game/catalog';
import { formatDuration, getBuildingCount, getMaxAllowedCount, getTownHallLevel, getWallUpgradeSummary } from '../game/rules';
import { BuildingCategory, BuildingType, VillageState } from '../game/types';
import { ElixirIcon, GoldIcon } from './Icons';

interface ShopModalProps {
  village: VillageState;
  onBuy: (type: BuildingType) => void;
  onStartWallPaint: () => void;
  onAutoWallRing: () => void;
  onOpenWallConfig: () => void;
  onUpgradeAllWalls: () => void;
  onToggleAutoUpgradeWalls: () => void;
  onClose: () => void;
}

const CATEGORIES: Array<{ id: BuildingCategory; label: string }> = [
  { id: 'resources', label: 'Resources' },
  { id: 'army', label: 'Army' },
  { id: 'defenses', label: 'Defenses' },
  { id: 'walls', label: 'Walls' },
  { id: 'traps', label: 'Traps' },
  { id: 'decorations', label: 'Decorations' },
];

export function ShopModal({
  village,
  onBuy,
  onStartWallPaint,
  onAutoWallRing,
  onOpenWallConfig,
  onUpgradeAllWalls,
  onToggleAutoUpgradeWalls,
  onClose,
}: ShopModalProps) {
  const [tab, setTab] = useState<BuildingCategory>('resources');
  const thLevel = getTownHallLevel(village);
  const items = BUILDING_LIST.filter((b) => b.category === tab);
  const wallSummary = getWallUpgradeSummary(village);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3">
      <div className="game-panel-warm rounded-2xl w-full max-w-2xl max-h-[84vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-100">Toko Bangunan</h2>
            <p className="text-xs text-stone-300">Town Hall Lv.{thLevel}</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1 text-xs font-num font-bold text-amber-200">
              <GoldIcon className="w-4 h-4" />
              {Math.round(village.gold).toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-xs font-num font-bold text-fuchsia-200">
              <ElixirIcon className="w-4 h-4" />
              {Math.round(village.elixir).toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-stone-300 hover:text-white p-1 cursor-pointer"
              aria-label="Tutup toko"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto px-3 py-2.5 border-b border-amber-500/15 game-scroll">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setTab(c.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                tab === c.id ? 'game-btn-gold' : 'game-btn-stone'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Easy Wall Builder Banner */}
        {tab === 'walls' && (
          <div className="mx-3 sm:mx-4 mt-3 rounded-xl bg-[#241c16] border border-amber-400/35 p-3 flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="font-display text-sm font-extrabold text-amber-100 flex items-center gap-1.5">
                  <BrickWall className="w-4 h-4 text-amber-300" />
                  Bangun &amp; Upgrade Pagar Otomatis
                </div>
                <p className="text-[11px] text-stone-300 mt-0.5">
                  Susun formasi otomatis atau naikkan semua pagar sekaligus tanpa klik satu-satu.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onOpenWallConfig}
                  className="game-btn-gold px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
                >
                  Formasi Pagar
                </button>
                <button
                  type="button"
                  onClick={onAutoWallRing}
                  className="game-btn-stone px-3 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap text-amber-200"
                >
                  Keliling TH
                </button>
                <button
                  type="button"
                  onClick={onStartWallPaint}
                  className="game-btn-emerald px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  Pasang (Seret)
                </button>
              </div>
            </div>

            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-stone-300">
                {wallSummary.upgradableCount > 0 ? (
                  <>
                    <strong className="font-num text-white">{wallSummary.upgradableCount}</strong> pagar bisa naik (maks
                    TH Lv.{wallSummary.maxWallLevel})
                  </>
                ) : (
                  <span className="text-emerald-300 font-semibold">
                    Semua pagar sudah maksimal (Lv.{wallSummary.maxWallLevel})
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={onToggleAutoUpgradeWalls}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                    village.settings.autoUpgradeWalls
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#1b140f] border-white/15 text-stone-300'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Auto-Upgrade: {village.settings.autoUpgradeWalls ? 'ON' : 'OFF'}
                </button>
                <button
                  type="button"
                  disabled={!wallSummary.canAffordOne}
                  onClick={onUpgradeAllWalls}
                  className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 ${
                    wallSummary.canAffordOne ? 'game-btn-gold cursor-pointer' : 'game-btn-stone opacity-50 cursor-not-allowed'
                  }`}
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  Upgrade Semua Pagar
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Items Grid */}
        <div className="p-3 sm:p-4 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 game-scroll">
          {items.map((def) => {
            const owned = getBuildingCount(village, def.type);
            const maxAllowed = getMaxAllowedCount(def.type, thLevel);
            const locked = thLevel < def.unlockTH;
            const maxed = !locked && owned >= maxAllowed;
            const balance = def.buildCostType === 'gold' ? village.gold : village.elixir;
            const canAfford = balance >= def.baseCost;
            const disabled = locked || maxed || !canAfford;

            return (
              <div
                key={def.type}
                className="rounded-xl bg-[#241c16] border border-amber-500/25 p-3 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-amber-100">{def.name}</h3>
                    <span className="font-num text-xs text-stone-400">
                      {owned}/{maxAllowed}
                    </span>
                  </div>
                  <p className="text-xs text-stone-300 mt-1">{def.shortDesc}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5">
                  <div className="text-xs text-stone-400">
                    {locked ? (
                      <span className="inline-flex items-center gap-1 text-rose-300 font-semibold">
                        <Lock className="w-3.5 h-3.5" />
                        Butuh TH {def.unlockTH}
                      </span>
                    ) : maxed ? (
                      <span className="text-amber-300/90 font-semibold">Batas TH penuh</span>
                    ) : (
                      <span>Waktu {formatDuration(def.baseBuildTimeSec)}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onBuy(def.type)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${
                      disabled ? 'game-btn-stone opacity-50 cursor-not-allowed' : 'game-btn-emerald cursor-pointer'
                    }`}
                  >
                    {def.buildCostType === 'gold' ? (
                      <GoldIcon className="w-3.5 h-3.5" />
                    ) : (
                      <ElixirIcon className="w-3.5 h-3.5" />
                    )}
                    <span className="font-num">{def.baseCost}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
