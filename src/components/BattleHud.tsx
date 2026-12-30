import React from 'react';
import { ArrowRight, Crown, Flag, Home, Swords, Zap } from 'lucide-react';
import { TROOP_DEFS, TROOP_TYPES } from '../game/catalog';
import { BattleHudSnapshot } from '../game/scene/VillageEngine';
import { formatDuration } from '../game/rules';
import { EnemyVillageTemplate, TroopType } from '../game/types';
import { CastleIcon, ElixirIcon, GoldIcon, StarIcon, TrophyIcon, TroopAvatar } from './Icons';

interface ScoutOverlayProps {
  enemy: EnemyVillageTemplate;
  armyCount: number;
  onNext: () => void;
  onAttack: () => void;
  onHome: () => void;
}

export function ScoutOverlay({ enemy, armyCount, onNext, onAttack, onHome }: ScoutOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-4">
      {/* Top Enemy Info Banner */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto game-panel-warm rounded-2xl px-4 py-2.5 max-w-sm">
          <div className="flex items-center gap-2">
            <CastleIcon className="w-5 h-5 shrink-0" />
            <h2 className="font-display font-extrabold text-base sm:text-lg text-amber-100 leading-tight">
              {enemy.name}
            </h2>
            <span className="font-num text-xs font-bold text-amber-400">TH {enemy.thLevel}</span>
          </div>
          <div className="text-xs text-stone-300 mt-0.5">
            Kesulitan: <strong className="text-amber-200">{enemy.difficulty}</strong> · {enemy.description}
          </div>
          <div className="flex items-center gap-3 mt-1.5 text-xs font-num font-bold">
            <span className="flex items-center gap-1 text-amber-200">
              <GoldIcon className="w-4 h-4" />
              {enemy.rewardGold.toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-fuchsia-200">
              <ElixirIcon className="w-4 h-4" />
              {enemy.rewardElixir.toLocaleString()}
            </span>
            <span className="flex items-center gap-1 text-sky-200">
              <TrophyIcon className="w-4 h-4" />
              +{enemy.trophyReward}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onHome}
          className="pointer-events-auto game-btn-stone px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Home className="w-4 h-4" />
          Home
        </button>
      </div>

      {/* Bottom Scout Controls */}
      <div className="flex items-center justify-center gap-3 sm:gap-4 mb-1">
        <button
          type="button"
          onClick={onNext}
          className="pointer-events-auto game-btn-gold font-display font-extrabold text-sm sm:text-base px-6 py-3 rounded-2xl flex items-center gap-2 cursor-pointer"
        >
          NEXT
          <ArrowRight className="w-5 h-5" />
        </button>

        <button
          type="button"
          disabled={armyCount <= 0}
          onClick={onAttack}
          className={`pointer-events-auto font-display font-extrabold text-sm sm:text-base px-7 py-3 rounded-2xl flex items-center gap-2 ${
            armyCount > 0 ? 'game-btn-crimson cursor-pointer' : 'game-btn-stone opacity-55 cursor-not-allowed'
          }`}
        >
          <Swords className="w-5 h-5" />
          ATTACK ({armyCount})
        </button>
      </div>
    </div>
  );
}

interface ActiveBattleHudProps {
  enemy: EnemyVillageTemplate;
  snap: BattleHudSnapshot;
  selectedTroop: TroopType;
  deployingHero: boolean;
  onSelectTroop: (t: TroopType) => void;
  onToggleDeployHero: () => void;
  onActivateHeroSkill: () => void;
  onEndBattle: () => void;
}

export function ActiveBattleHud({
  enemy,
  snap,
  selectedTroop,
  deployingHero,
  onSelectTroop,
  onToggleDeployHero,
  onActivateHeroSkill,
  onEndBattle,
}: ActiveBattleHudProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3">
      {/* Top Battle Scoreboard */}
      <div className="flex items-start justify-between gap-2">
        <div className="game-panel rounded-2xl px-3 py-2">
          <div className="text-[11px] font-bold text-amber-200">{enemy.name}</div>
          <div className="flex items-center gap-2 mt-0.5">
            <span className="flex items-center gap-1 font-num text-xs font-bold text-amber-200">
              <GoldIcon className="w-3.5 h-3.5" />
              {snap.goldLooted}
            </span>
            <span className="flex items-center gap-1 font-num text-xs font-bold text-fuchsia-200">
              <ElixirIcon className="w-3.5 h-3.5" />
              {snap.elixirLooted}
            </span>
          </div>
        </div>

        {/* Center Destruction & Stars */}
        <div className="game-panel-warm rounded-2xl px-4 py-1.5 flex flex-col items-center">
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((idx) => (
              <StarIcon key={idx} filled={snap.stars >= idx} className="w-6 h-6" />
            ))}
          </div>
          <div className="font-num text-sm font-extrabold text-white mt-0.5">
            {snap.destructionPercent}% · {formatDuration(snap.timeRemainingSec)}
          </div>
        </div>

        <button
          type="button"
          onClick={onEndBattle}
          className="pointer-events-auto game-btn-crimson px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <Flag className="w-4 h-4" />
          Akhiri
        </button>
      </div>

      {/* Bottom Troop & Hero Deployment Tray */}
      <div className="flex flex-col items-center gap-1.5">
        <span className="text-[11px] font-bold text-white text-stroke-sm">
          {deployingHero && !snap.heroDeployed
            ? 'Ketuk area rumput di luar bangunan untuk menurunkan Barbarian King'
            : snap.heroSkillReady
            ? 'Tekan tombol IRON FIST pada kartu King untuk jurus mengamuk!'
            : `Ketuk area rumput di luar bangunan untuk menurunkan ${TROOP_DEFS[selectedTroop].name}`}
        </span>
        <div className="pointer-events-auto game-panel rounded-2xl p-2 flex items-center gap-1.5 overflow-x-auto max-w-[96vw] game-scroll">
          {/* Barbarian King Hero Card */}
          {snap.heroAvailable && (
            <button
              type="button"
              disabled={snap.heroDeployed && !snap.heroSkillReady}
              onClick={() => {
                if (!snap.heroDeployed) onToggleDeployHero();
                else if (snap.heroSkillReady) onActivateHeroSkill();
              }}
              aria-label={
                !snap.heroDeployed
                  ? 'Turunkan Barbarian King'
                  : snap.heroSkillReady
                  ? 'Aktifkan Jurus Iron Fist'
                  : 'Status Barbarian King'
              }
              className={`relative rounded-xl px-2.5 py-1.5 flex flex-col items-center min-w-[76px] border transition-transform shrink-0 ${
                !snap.heroDeployed
                  ? deployingHero
                    ? 'game-btn-gold border-amber-200 scale-105 cursor-pointer'
                    : 'bg-amber-950/90 border-amber-400/70 text-amber-100 hover:bg-amber-900 cursor-pointer'
                  : snap.heroSkillReady
                  ? 'game-btn-crimson border-amber-300 scale-105 cursor-pointer animate-pulse'
                  : snap.heroSkillActive
                  ? 'bg-orange-700 border-amber-300 text-amber-100 cursor-default'
                  : 'bg-[#1c1713] border-white/15 text-stone-400 opacity-75 cursor-not-allowed'
              }`}
            >
              {snap.heroSkillReady ? (
                <Zap className="w-7 h-7 text-amber-300 my-0.5" />
              ) : (
                <Crown className={`w-7 h-7 my-0.5 ${snap.heroHpRatio <= 0 ? 'text-stone-500' : 'text-amber-400'}`} />
              )}
              <span className="text-[10px] font-black leading-tight whitespace-nowrap">
                {!snap.heroDeployed
                  ? 'B. King'
                  : snap.heroSkillReady
                  ? 'IRON FIST'
                  : snap.heroSkillActive
                  ? `FIST ${snap.heroSkillDurationLeft}d`
                  : snap.heroHpRatio <= 0
                  ? 'GUGUR'
                  : 'King'}
              </span>
              {snap.heroDeployed ? (
                <div className="w-full h-1.5 bg-black/50 rounded-full overflow-hidden mt-1">
                  <div
                    className={`h-full transition-all ${snap.heroSkillActive ? 'bg-amber-300' : 'bg-emerald-400'}`}
                    style={{ width: `${Math.round(snap.heroHpRatio * 100)}%` }}
                  />
                </div>
              ) : (
                <span className="font-num text-[10px] font-extrabold text-amber-300 leading-none mt-0.5">
                  HERO
                </span>
              )}
            </button>
          )}

          {TROOP_TYPES.map((t) => {
            const count = snap.availableTroops[t] || 0;
            const active = !deployingHero && selectedTroop === t;
            return (
              <button
                key={t}
                type="button"
                disabled={count <= 0}
                onClick={() => onSelectTroop(t)}
                className={`relative rounded-xl px-2.5 py-1.5 flex flex-col items-center min-w-[62px] transition-transform ${
                  active && count > 0
                    ? 'game-btn-gold scale-105 cursor-pointer'
                    : count > 0
                    ? 'game-btn-stone cursor-pointer'
                    : 'bg-[#1c1713] border border-white/15 text-stone-300/75 opacity-75 cursor-not-allowed'
                }`}
              >
                <TroopAvatar type={t} className="w-8 h-8" />
                <span className="text-[10px] font-bold truncate max-w-[54px]">{TROOP_DEFS[t].name}</span>
                <span className="font-num text-xs font-extrabold leading-none mt-0.5">×{count}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface DefenseHudProps {
  attackerName: string;
  snap: BattleHudSnapshot;
  onEndRaid: () => void;
}

export function DefenseHud({ attackerName, snap, onEndRaid }: DefenseHudProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-3">
      {/* Top Defense Alert Bar */}
      <div className="flex items-start justify-between gap-2">
        <div className="game-panel rounded-2xl px-3 py-2 border border-rose-400/40">
          <div className="text-[11px] font-extrabold text-rose-300">DESA DISERANG!</div>
          <div className="text-xs font-bold text-amber-100 leading-tight">{attackerName}</div>
          <div className="flex items-center gap-2 mt-0.5 text-[11px] font-num font-bold">
            <span className="flex items-center gap-1 text-amber-200">
              <GoldIcon className="w-3.5 h-3.5" />-{snap.goldLooted}
            </span>
            <span className="flex items-center gap-1 text-fuchsia-200">
              <ElixirIcon className="w-3.5 h-3.5" />-{snap.elixirLooted}
            </span>
          </div>
        </div>

        {/* Center Stars & Timer */}
        <div className="game-panel-warm rounded-2xl px-4 py-1.5 flex flex-col items-center">
          <div className="flex items-center gap-1">
            {[1, 2, 3].map((idx) => (
              <StarIcon key={idx} filled={snap.stars >= idx} className="w-6 h-6" />
            ))}
          </div>
          <div className="font-num text-sm font-extrabold text-white mt-0.5">
            {snap.destructionPercent}% · {formatDuration(snap.timeRemainingSec)}
          </div>
        </div>

        <button
          type="button"
          onClick={onEndRaid}
          className="pointer-events-auto game-btn-crimson px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
        >
          <Flag className="w-4 h-4" />
          Akhiri
        </button>
      </div>

      {/* Bottom Live Status */}
      <div className="flex justify-center">
        <div className="game-panel rounded-2xl px-4 py-2 text-xs font-bold text-stone-200 flex items-center gap-3 flex-wrap justify-center">
          <span>
            Musuh tersisa: <strong className="font-num text-rose-300">{snap.troopsRemaining}</strong>
          </span>
          <span className="text-white/25">|</span>
          <span>
            Bangunan utuh:{' '}
            <strong className="font-num text-emerald-300">
              {Math.max(0, snap.totalBuildings - snap.buildingsDestroyed)}/{snap.totalBuildings}
            </strong>
          </span>
          <span className="text-white/25">|</span>
          <span className="flex items-center gap-1.5">
            <Crown className={`w-3.5 h-3.5 ${snap.heroHpRatio > 0 ? 'text-amber-400' : 'text-stone-500'}`} />
            <span className={snap.heroHpRatio > 0 ? 'text-amber-200' : 'text-stone-400'}>
              King {snap.heroHpRatio > 0 ? `${Math.round(snap.heroHpRatio * 100)}%` : 'Gugur'}
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

