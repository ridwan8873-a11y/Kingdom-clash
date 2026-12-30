import React, { useState } from 'react';
import { FlaskConical, Lock, Plus, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { TROOP_DEFS, TROOP_LIST, getTroopStatsAtLevel } from '../game/catalog';
import { formatDuration, getArmyCapacity, getArmyUsed, getMaxBarracksLevel, getTownHallLevel } from '../game/rules';
import { TroopType, VillageState } from '../game/types';
import { ElixirIcon, TroopAvatar } from './Icons';

interface ArmyModalProps {
  village: VillageState;
  nowMs: number;
  onTrain: (type: TroopType) => void;
  onFinishQueue: () => void;
  onUpgradeTroop: (type: TroopType) => void;
  onQuickFill?: () => void;
  onClearArmy?: () => void;
  onClose: () => void;
}

export function ArmyModal({
  village,
  nowMs,
  onTrain,
  onFinishQueue,
  onUpgradeTroop,
  onQuickFill,
  onClearArmy,
  onClose,
}: ArmyModalProps) {
  const [tab, setTab] = useState<'train' | 'camp' | 'lab'>('train');
  const thLevel = getTownHallLevel(village);
  const barracksLvl = getMaxBarracksLevel(village);
  const armyUsed = getArmyUsed(village);
  const armyCap = getArmyCapacity(village);
  const lab = village.buildings.find((b) => b.type === 'laboratory');

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3">
      <div className="game-panel-warm rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-xl font-extrabold text-amber-100">Army &amp; Barracks</h2>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/25 text-emerald-300 border border-emerald-400/40 text-[10px] font-black tracking-wide uppercase">
                CoC Modern: 0 Elixir (Gratis)
              </span>
            </div>
            <p className="text-xs text-stone-300">
              Kapasitas <span className="font-num text-sky-300 font-bold">{armyUsed}/{armyCap}</span> · Barracks Lv.{barracksLvl} · TH {thLevel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-300 hover:text-white p-1 cursor-pointer"
            aria-label="Tutup menu army"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-3 py-2.5 border-b border-amber-500/15 gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('train')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tab === 'train' ? 'game-btn-gold' : 'game-btn-stone'}`}
            >
              Latih Pasukan
            </button>
            <button
              type="button"
              onClick={() => setTab('camp')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${tab === 'camp' ? 'game-btn-gold' : 'game-btn-stone'}`}
            >
              Army Camp ({armyUsed}/{armyCap})
            </button>
            <button
              type="button"
              onClick={() => setTab('lab')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer flex items-center gap-1 ${tab === 'lab' ? 'game-btn-gold' : 'game-btn-stone'}`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Laboratory
            </button>
          </div>

          {onQuickFill && (
            <button
              type="button"
              onClick={onQuickFill}
              disabled={armyUsed >= armyCap}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm transition-all ${
                armyUsed >= armyCap
                  ? 'bg-stone-800 text-stone-500 border border-stone-700 cursor-not-allowed opacity-60'
                  : 'game-btn-emerald cursor-pointer'
              }`}
              title="Isi sisa kapasitas Army Camp otomatis dengan kombinasi pasukan terbaik secara gratis"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Latih Cepat (Isi Camp)
            </button>
          )}
        </div>

        {/* Training Queue Strip */}
        {village.trainingQueue.length > 0 && (
          <div className="px-4 py-2 bg-black/30 border-b border-amber-500/15 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto game-scroll">
              <span className="text-[11px] font-bold text-amber-300 shrink-0 mr-1">Antrean ({village.trainingQueue.length}):</span>
              {village.trainingQueue.slice(0, 8).map((q) => {
                const rem = Math.max(0, (q.finishTime - nowMs) / 1000);
                return (
                  <div key={q.id} className="flex items-center gap-1 bg-stone-800/80 px-1.5 py-0.5 rounded-lg shrink-0">
                    <TroopAvatar type={q.troopType} className="w-5 h-5" />
                    <span className="font-num text-[10px] text-amber-200">{formatDuration(rem)}</span>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={onFinishQueue}
              className="game-btn-emerald px-2.5 py-1 rounded-lg text-[11px] font-extrabold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Zap className="w-3 h-3" />
              Selesaikan
            </button>
          </div>
        )}

        <div className="p-3 sm:p-4 overflow-y-auto game-scroll flex-1">
          {tab === 'train' && (
            <div className="space-y-3">
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div className="text-xs text-emerald-200">
                  <span className="font-bold text-emerald-300">Format Modern CoC:</span> Semua pasukan dilatih <span className="font-black text-amber-300">100% GRATIS (0 Elixir)</span>!
                </div>
                {onQuickFill && armyUsed < armyCap && (
                  <button
                    type="button"
                    onClick={onQuickFill}
                    className="game-btn-emerald px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer shrink-0 flex items-center gap-1"
                  >
                    <Sparkles className="w-3 h-3" />
                    Isi Penuh ({armyCap - armyUsed} slot)
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TROOP_LIST.map((def) => {
                  const lvl = village.troopLevels[def.type] || 1;
                  const stats = getTroopStatsAtLevel(def.type, lvl);
                  const locked = thLevel < def.unlockTH || barracksLvl < def.unlockBarracksLevel;
                  const full = armyUsed + def.housingSpace > armyCap;
                  const disabled = locked || full;

                  return (
                    <div
                      key={def.type}
                      className="rounded-xl bg-[#241c16] border border-amber-500/25 p-3 flex items-center gap-3"
                    >
                      <TroopAvatar type={def.type} className="w-12 h-12 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <h3 className="font-display font-bold text-sm text-amber-100 truncate">
                            {def.name} <span className="font-num text-xs text-amber-400">Lv.{lvl}</span>
                          </h3>
                          <span className="font-num text-xs text-sky-300">×{village.troops[def.type] || 0}</span>
                        </div>
                        <p className="text-[11px] text-stone-300 truncate">{def.role}</p>
                        <div className="text-[10px] text-stone-400 mt-0.5 font-num">
                          HP {stats.hp} · DMG {stats.damage} · Slot {def.housingSpace} · {def.trainTimeSec}d
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          {locked ? (
                            <span className="text-[11px] text-rose-300 font-semibold flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              TH {def.unlockTH} / Brk {def.unlockBarracksLevel}
                            </span>
                          ) : (
                            <span className={`text-[11px] font-semibold ${full ? 'text-amber-300/80' : 'text-emerald-400'}`}>
                              {full ? 'Camp penuh' : 'Gratis 0 Elixir'}
                            </span>
                          )}
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => onTrain(def.type)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-black flex items-center gap-1 ${
                              disabled ? 'game-btn-stone opacity-50 cursor-not-allowed' : 'game-btn-emerald cursor-pointer'
                            }`}
                            aria-label={`Latih ${def.name}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>GRATIS</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'camp' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between bg-stone-900/60 border border-amber-500/20 rounded-xl px-3.5 py-2.5 flex-wrap gap-2">
                <div>
                  <div className="text-xs font-bold text-amber-200">
                    Status Pasukan Siap Tempur: <span className="font-num text-sky-300">{armyUsed}</span> / <span className="font-num text-stone-300">{armyCap}</span> Slot
                  </div>
                  <div className="text-[11px] text-stone-400">
                    Bebas latih dan atur komposisi pasukan tanpa biaya Elixir.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {onQuickFill && (
                    <button
                      type="button"
                      onClick={onQuickFill}
                      disabled={armyUsed >= armyCap}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 ${
                        armyUsed >= armyCap ? 'game-btn-stone opacity-50 cursor-not-allowed' : 'game-btn-emerald cursor-pointer'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Isi Penuh (Gratis)
                    </button>
                  )}
                  {onClearArmy && (
                    <button
                      type="button"
                      onClick={onClearArmy}
                      disabled={armyUsed === 0 && village.trainingQueue.length === 0}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 ${
                        armyUsed === 0 && village.trainingQueue.length === 0
                          ? 'game-btn-stone opacity-40 cursor-not-allowed'
                          : 'game-btn-rose cursor-pointer'
                      }`}
                      title="Kosongkan seluruh pasukan agar bisa melatih formasi baru"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Kosongkan
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {TROOP_LIST.map((def) => {
                  const count = village.troops[def.type] || 0;
                  const lvl = village.troopLevels[def.type] || 1;
                  return (
                    <div
                      key={def.type}
                      className={`rounded-xl border p-3 flex flex-col items-center text-center ${
                        count > 0 ? 'bg-[#2b221a] border-amber-400/50' : 'bg-[#1e1813] border-white/10 opacity-55'
                      }`}
                    >
                      <TroopAvatar type={def.type} className="w-12 h-12 mb-1" />
                      <div className="font-display font-bold text-xs text-amber-100">{def.name}</div>
                      <div className="font-num text-[11px] text-amber-400">Lv.{lvl}</div>
                      <div className="font-num text-lg font-extrabold text-white mt-0.5">{count}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === 'lab' && (
            <div className="space-y-2.5">
              {village.labUpgrade && (
                <div className="rounded-xl bg-sky-950/60 border border-sky-400/40 p-3 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <TroopAvatar type={village.labUpgrade.troopType} className="w-9 h-9" />
                    <div>
                      <div className="text-sm font-bold text-sky-100">
                        Meneliti {TROOP_DEFS[village.labUpgrade.troopType].name} ke Lv.{village.labUpgrade.targetLevel}
                      </div>
                      <div className="font-num text-xs text-sky-300">
                        Sisa waktu: {formatDuration((village.labUpgrade.endTime - nowMs) / 1000)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {TROOP_LIST.map((def) => {
                  const lvl = village.troopLevels[def.type] || 1;
                  const stats = getTroopStatsAtLevel(def.type, lvl);
                  const maxByLab = lab ? Math.min(def.maxLevel, lab.level + 1) : 1;
                  const locked = !lab || lvl >= maxByLab;
                  const busy = Boolean(village.labUpgrade);
                  const noElixir = village.elixir < stats.labUpgradeCost;
                  const disabled = locked || busy || noElixir || lvl >= def.maxLevel;
                  return (
                    <div
                      key={def.type}
                      className="rounded-xl bg-[#241c16] border border-amber-500/25 p-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <TroopAvatar type={def.type} className="w-10 h-10 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm text-amber-100 truncate">
                            {def.name} Lv.{lvl} → {lvl + 1}
                          </div>
                          <div className="text-[11px] text-stone-400">
                            {lvl >= def.maxLevel ? 'Level Maksimal' : locked ? `Upgrade Lab ke Lv.${(lab?.level ?? 0) + 1}` : formatDuration(stats.labUpgradeTimeSec)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onUpgradeTroop(def.type)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1 shrink-0 ${
                          disabled ? 'game-btn-stone opacity-50 cursor-not-allowed' : 'game-btn-gold cursor-pointer'
                        }`}
                      >
                        <ElixirIcon className="w-3.5 h-3.5" />
                        <span className="font-num">{stats.labUpgradeCost}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
