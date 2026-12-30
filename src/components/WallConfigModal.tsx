import React, { useMemo, useState } from 'react';
import { ArrowUpCircle, BrickWall, Check, Shield, Sparkles, X, Zap } from 'lucide-react';
import { BUILDING_DEFS, GRID_SIZE } from '../game/catalog';
import { getTownHallLevel, getWallUpgradeSummary } from '../game/rules';
import { VillageState } from '../game/types';
import {
  WALL_FORMATIONS,
  WallFormationCategory,
  WallFormationId,
  previewWallFormation,
} from '../game/wallLayouts';
import { GoldIcon } from './Icons';

interface WallConfigModalProps {
  village: VillageState;
  onApply: (formationId: WallFormationId, buyMissing: boolean, rearrangeBuildings: boolean) => void;
  onUpgradeAllWalls: () => void;
  onToggleAutoUpgradeWalls: () => void;
  onClose: () => void;
}

const TABS: Array<{ id: 'all' | WallFormationCategory; label: string }> = [
  { id: 'all', label: 'Semua' },
  { id: 'defense', label: 'Bertahan' },
  { id: 'unique', label: 'Bentuk Unik' },
];

export function WallConfigModal({
  village,
  onApply,
  onUpgradeAllWalls,
  onToggleAutoUpgradeWalls,
  onClose,
}: WallConfigModalProps) {
  const [filter, setFilter] = useState<'all' | WallFormationCategory>('all');
  const [buyMissing, setBuyMissing] = useState<boolean>(true);
  const [rearrangeBuildings, setRearrangeBuildings] = useState<boolean>(true);
  const [selectedId, setSelectedId] = useState<WallFormationId>('benteng_th');

  const thLevel = getTownHallLevel(village);
  const wallSummary = useMemo(() => getWallUpgradeSummary(village), [village]);

  const visibleFormations = useMemo(
    () => (filter === 'all' ? WALL_FORMATIONS : WALL_FORMATIONS.filter((f) => f.category === filter)),
    [filter]
  );

  const previews = useMemo(() => {
    const map = new Map<WallFormationId, ReturnType<typeof previewWallFormation>>();
    for (const def of WALL_FORMATIONS) {
      map.set(def.id, previewWallFormation(village, def.id, buyMissing, rearrangeBuildings));
    }
    return map;
  }, [village, buyMissing, rearrangeBuildings]);

  const activePreview = previews.get(selectedId) || previews.get(WALL_FORMATIONS[0].id)!;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-2.5 sm:p-4">
      <div className="game-panel-warm rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrickWall className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-amber-100 leading-tight truncate">
                Config Formasi Pagar
              </h2>
              <p className="text-[11px] text-stone-300">
                <strong className="text-amber-300">TH Lv.{thLevel}</strong> · Map {GRID_SIZE}×{GRID_SIZE} ·{' '}
                <strong className="font-num text-white">{WALL_FORMATIONS.length}</strong> formasi · Maks{' '}
                <strong className="font-num text-white">{activePreview.maxAllowed}</strong> pagar
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="flex items-center gap-1 text-xs font-num font-bold text-amber-200">
              <GoldIcon className="w-4 h-4" />
              {Math.round(village.gold).toLocaleString()}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="text-stone-300 hover:text-white p-1 cursor-pointer"
              aria-label="Tutup config pagar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Category Filter & Auto-Buy Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-amber-500/15">
          <div className="flex items-center gap-1.5">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setFilter(t.id);
                  const list = t.id === 'all' ? WALL_FORMATIONS : WALL_FORMATIONS.filter((f) => f.category === t.id);
                  if (list.length > 0 && !list.some((f) => f.id === selectedId)) {
                    setSelectedId(list[0].id);
                  }
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
                  filter === t.id ? 'game-btn-gold' : 'game-btn-stone'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleAutoUpgradeWalls}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                village.settings.autoUpgradeWalls
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#241c16] border-white/15 text-stone-300'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Auto-Upgrade: {village.settings.autoUpgradeWalls ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              disabled={!wallSummary.canAffordOne}
              onClick={onUpgradeAllWalls}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 ${
                wallSummary.canAffordOne ? 'game-btn-gold cursor-pointer' : 'game-btn-stone opacity-50 cursor-not-allowed'
              }`}
            >
              <ArrowUpCircle className="w-3.5 h-3.5" />
              Upgrade Semua ({wallSummary.upgradableCount})
            </button>
            <button
              type="button"
              onClick={() => setRearrangeBuildings((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                rearrangeBuildings
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'bg-[#241c16] border-white/15 text-stone-300'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                  rearrangeBuildings ? 'bg-sky-400 border-sky-300 text-stone-900' : 'border-stone-500'
                }`}
              >
                {rearrangeBuildings && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              Tata bangunan serasi
            </button>
            <button
              type="button"
              onClick={() => setBuyMissing((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                buyMissing
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-[#241c16] border-white/15 text-stone-300'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 rounded flex items-center justify-center border ${
                  buyMissing ? 'bg-emerald-400 border-emerald-300 text-stone-900' : 'border-stone-500'
                }`}
              >
                {buyMissing && <Check className="w-2.5 h-2.5 stroke-[3]" />}
              </span>
              Beli pagar
            </button>
          </div>
        </div>

        {/* Preset Cards Grid */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3 game-scroll">
          {visibleFormations.map((def) => {
            const prev = previews.get(def.id)!;
            const selected = selectedId === def.id;
            return (
              <button
                key={def.id}
                type="button"
                onClick={() => setSelectedId(def.id)}
                className={`text-left rounded-xl p-2.5 sm:p-3 border transition-all cursor-pointer flex flex-col gap-2 ${
                  selected
                    ? 'bg-[#31251a] border-amber-400 shadow-[0_0_0_2px_rgba(251,191,36,0.35)]'
                    : 'bg-[#221a14] border-amber-500/20 hover:border-amber-400/50'
                }`}
              >
                {/* Live GRID_SIZE mini grid preview */}
                <div className="w-full aspect-square rounded-lg bg-[#2e4a2a] border border-black/35 overflow-hidden relative">
                  <svg viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`} className="w-full h-full block">
                    <rect x="0" y="0" width={GRID_SIZE} height={GRID_SIZE} fill="#3f6e37" />
                    {/* Rearranged non-wall buildings */}
                    {prev.previewBuildings.map((b) => {
                      const size = BUILDING_DEFS[b.type].size;
                      const isTH = b.type === 'town_hall';
                      const isDef =
                        b.type === 'cannon' ||
                        b.type === 'archer_tower' ||
                        b.type === 'mortar' ||
                        b.type === 'wizard_tower';
                      const isStorage = b.type === 'gold_storage' || b.type === 'elixir_storage';
                      return (
                        <rect
                          key={b.id}
                          x={b.gridX + 0.08}
                          y={b.gridZ + 0.08}
                          width={size - 0.16}
                          height={size - 0.16}
                          rx={0.2}
                          fill={isTH ? '#fb923c' : isDef ? '#38bdf8' : isStorage ? '#c084fc' : '#e2e8f0'}
                          opacity={isTH ? 0.98 : isDef ? 0.9 : isStorage ? 0.85 : 0.7}
                        />
                      );
                    })}
                    {/* Wall formation cells */}
                    {prev.targetCells.map((c, idx) => (
                      <rect
                        key={idx}
                        x={c.gx + 0.08}
                        y={c.gz + 0.08}
                        width={0.84}
                        height={0.84}
                        rx={0.14}
                        fill={def.category === 'defense' ? '#fbbf24' : '#fde68a'}
                        stroke="#78350f"
                        strokeWidth={0.08}
                      />
                    ))}
                  </svg>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display font-extrabold text-xs sm:text-sm text-amber-100 truncate">
                      {def.name}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 shrink-0 ${
                        def.category === 'defense'
                          ? 'bg-sky-500/20 text-sky-200'
                          : 'bg-fuchsia-500/20 text-fuchsia-200'
                      }`}
                    >
                      {def.category === 'defense' ? (
                        <>
                          <Shield className="w-2.5 h-2.5" />
                          Bertahan
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-2.5 h-2.5" />
                          Unik
                        </>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    {def.minTH > 1 && (
                      <span
                        className={`text-[9px] font-extrabold px-1 py-px rounded shrink-0 ${
                          thLevel >= def.minTH
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        TH{def.minTH}+
                      </span>
                    )}
                    <p className="text-[11px] text-stone-300 line-clamp-2 leading-snug">{def.shortDesc}</p>
                  </div>
                </div>

                <div className="mt-auto pt-1.5 border-t border-white/10 flex items-center justify-between text-[10px] sm:text-[11px] font-num">
                  <span className="text-stone-300">
                    Susun <strong className="text-white">{prev.reusedWalls + prev.newWallsToBuy}</strong> pagar
                  </span>
                  <span className={prev.costGold > 0 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                    {prev.costGold > 0 ? `${prev.costGold} G` : 'Gratis'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Footer Apply Bar */}
        <div className="px-3 sm:px-4 py-3 border-t border-amber-500/25 bg-[#1b140f] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs text-stone-200 leading-snug">
            <div className="font-display font-extrabold text-amber-100">{activePreview.formation.name}</div>
            <div className="text-[11px] text-stone-300 mt-0.5">
              Pindah <strong className="font-num text-white">{activePreview.reusedWalls}</strong> pagar lama (gratis)
              {activePreview.newWallsToBuy > 0 && (
                <>
                  {' '}· Beli <strong className="font-num text-amber-300">{activePreview.newWallsToBuy}</strong> baru (
                  <strong className="font-num text-amber-200">{activePreview.costGold} Gold</strong>)
                </>
              )}
              {buyMissing && !activePreview.canAffordAll && (
                <span className="text-amber-300/90"> · Gold terbatas, sebagian dipasang</span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onApply(activePreview.formation.id, buyMissing, rearrangeBuildings)}
            className="game-btn-gold font-display font-extrabold text-sm px-5 py-2.5 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <BrickWall className="w-4 h-4" />
            Terapkan Formasi
          </button>
        </div>
      </div>
    </div>
  );
}
