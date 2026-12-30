import React from 'react';
import { ArrowUpCircle, CheckCircle2, Move, Paintbrush, Shield, Sparkles, X, Zap } from 'lucide-react';
import { BUILDING_DEFS, MAX_TH_LEVEL, getBuildingStatAtLevel } from '../game/catalog';
import { canUpgradeBuilding, formatDuration, getMaxAllowedLevel, getTownHallLevel, getWallUpgradeSummary } from '../game/rules';
import { PlacedBuilding, VillageState } from '../game/types';
import { ElixirIcon, GoldIcon } from './Icons';

interface BuildingPanelProps {
  building: PlacedBuilding;
  village: VillageState;
  nowMs: number;
  onUpgrade: (id: string) => void;
  onFinishNow: (id: string) => void;
  onMove: (id: string) => void;
  onCollect: (id: string) => void;
  onOpenArmy: () => void;
  onUpgradeAllWalls: () => void;
  onToggleAutoUpgradeWalls: () => void;
  onStartWallPaint: () => void;
  onOpenWallConfig: () => void;
  onClose: () => void;
}

export function BuildingPanel({
  building,
  village,
  nowMs,
  onUpgrade,
  onFinishNow,
  onMove,
  onCollect,
  onOpenArmy,
  onUpgradeAllWalls,
  onToggleAutoUpgradeWalls,
  onStartWallPaint,
  onOpenWallConfig,
  onClose,
}: BuildingPanelProps) {
  const def = BUILDING_DEFS[building.type];
  const stat = getBuildingStatAtLevel(building.type, building.level);
  const thLevel = getTownHallLevel(village);
  const maxLvl = building.type === 'town_hall' ? MAX_TH_LEVEL : getMaxAllowedLevel(building.type, thLevel);
  const upg = canUpgradeBuilding(village, building.id);
  const isUpgrading = building.upgradeEndTime !== null;
  const remSec = isUpgrading ? Math.max(0, (building.upgradeEndTime! - nowMs) / 1000) : 0;
  const isCollector = building.type === 'gold_mine' || building.type === 'elixir_collector';
  const canOpenArmy = building.type === 'barracks' || building.type === 'army_camp' || building.type === 'laboratory';

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[min(94vw,520px)]">
      <div className="game-panel-warm rounded-2xl p-3 sm:p-4">
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div>
            <div className="flex items-baseline gap-2">
              <h3 className="font-display text-base sm:text-lg font-extrabold text-amber-100 leading-tight">
                {def.name}
              </h3>
              <span className="font-num text-xs font-bold text-amber-400">
                Lv.{building.level} / {maxLvl}
              </span>
            </div>
            <p className="text-xs text-stone-300 mt-0.5">{def.shortDesc}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-white p-1 cursor-pointer"
            aria-label="Tutup panel bangunan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stat line */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-200 mb-3 pb-2 border-b border-amber-500/20">
          <span>
            HP <strong className="font-num text-white">{stat.hp}</strong>
          </span>
          {stat.productionRatePerMin > 0 && (
            <span>
              · Produksi <strong className="font-num text-amber-300">{stat.productionRatePerMin}/m</strong>
            </span>
          )}
          {stat.storageBonus > 0 && (
            <span>
              · Kapasitas <strong className="font-num text-amber-300">+{stat.storageBonus}</strong>
            </span>
          )}
          {stat.armyCapBonus > 0 && (
            <span>
              · Slot <strong className="font-num text-sky-300">+{stat.armyCapBonus}</strong>
            </span>
          )}
          {stat.damage > 0 && (
            <span>
              · Damage <strong className="font-num text-rose-300">{stat.damage}</strong>
            </span>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onMove(building.id)}
            className="game-btn-stone px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Move className="w-3.5 h-3.5" />
            Pindah
          </button>

          {isCollector && building.storedResource >= 10 && (
            <button
              type="button"
              onClick={() => onCollect(building.id)}
              className="game-btn-emerald px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Ambil {Math.floor(building.storedResource)}
            </button>
          )}

          {canOpenArmy && (
            <button
              type="button"
              onClick={onOpenArmy}
              className="game-btn-stone px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer text-sky-200"
            >
              <Shield className="w-3.5 h-3.5" />
              {building.type === 'laboratory' ? 'Riset' : 'Latih'}
            </button>
          )}

          {building.type === 'wall' && (() => {
            const ws = getWallUpgradeSummary(village);
            return (
              <>
                <button
                  type="button"
                  onClick={onOpenWallConfig}
                  className="game-btn-gold px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  Formasi
                </button>
                <button
                  type="button"
                  onClick={onStartWallPaint}
                  className="game-btn-emerald px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                >
                  <Paintbrush className="w-3.5 h-3.5" />
                  Tambah
                </button>
                <button
                  type="button"
                  disabled={!ws.canAffordOne}
                  onClick={onUpgradeAllWalls}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 ${
                    ws.canAffordOne
                      ? 'game-btn-stone cursor-pointer text-amber-200'
                      : 'game-btn-stone opacity-50 cursor-not-allowed text-stone-400'
                  }`}
                >
                  <ArrowUpCircle className="w-3.5 h-3.5" />
                  Upgrade Semua ({ws.upgradableCount})
                </button>
                <button
                  type="button"
                  onClick={onToggleAutoUpgradeWalls}
                  className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer border ${
                    village.settings.autoUpgradeWalls
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#1d1612] border-white/15 text-stone-300'
                  }`}
                >
                  <Zap className="w-3.5 h-3.5" />
                  Auto: {village.settings.autoUpgradeWalls ? 'ON' : 'OFF'}
                </button>
              </>
            );
          })()}

          {isUpgrading ? (
            <div className="ml-auto flex items-center gap-2">
              <span className="font-num text-xs font-bold text-amber-300">
                Upgrade: {formatDuration(remSec)}
              </span>
              <button
                type="button"
                onClick={() => onFinishNow(building.id)}
                className="game-btn-emerald px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Selesai
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={!upg.ok}
              onClick={() => onUpgrade(building.id)}
              className={`ml-auto px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition-opacity ${
                upg.ok ? 'game-btn-gold cursor-pointer' : 'game-btn-stone opacity-60 cursor-not-allowed'
              }`}
              title={upg.reason}
            >
              <ArrowUpCircle className="w-4 h-4" />
              <span>Upgrade</span>
              {upg.cost > 0 && (
                <>
                  {upg.costType === 'gold' ? <GoldIcon className="w-3.5 h-3.5" /> : <ElixirIcon className="w-3.5 h-3.5" />}
                  <span className="font-num">{upg.cost}</span>
                  <span className="opacity-80">· {formatDuration(upg.timeSec)}</span>
                </>
              )}
            </button>
          )}
        </div>
        {!isUpgrading && !upg.ok && upg.reason && (
          <p className="text-[11px] font-semibold text-amber-300/90 mt-1.5 text-right">{upg.reason}</p>
        )}
      </div>
    </div>
  );
}
