import React from 'react';
import { Home } from 'lucide-react';
import { BattleResult } from '../game/types';
import { ElixirIcon, GoldIcon, StarIcon, TrophyIcon } from './Icons';

interface BattleResultModalProps {
  result: BattleResult;
  onReturnHome: () => void;
}

export function BattleResultModal({ result, onReturnHome }: BattleResultModalProps) {
  const victory = result.stars > 0;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="game-panel-warm rounded-3xl w-full max-w-md p-6 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          {[1, 2, 3].map((i) => (
            <StarIcon key={i} filled={result.stars >= i} className="w-12 h-12" />
          ))}
        </div>
        <h2 className={`font-display text-3xl font-extrabold ${victory ? 'text-amber-300' : 'text-rose-300'}`}>
          {victory ? 'MENANG!' : 'KALAH'}
        </h2>
        <p className="text-xs text-stone-300 mt-1">
          {result.enemyName} (TH {result.enemyTH}) · Kehancuran <strong className="font-num text-white">{result.destructionPercent}%</strong>
        </p>

        <div className="grid grid-cols-3 gap-2.5 mt-5">
          <div className="rounded-xl bg-[#221a14] border border-amber-500/25 p-3 flex flex-col items-center">
            <GoldIcon className="w-6 h-6 mb-1" />
            <div className="font-num text-sm font-extrabold text-amber-200">+{result.goldLooted}</div>
            <div className="text-[10px] text-stone-400">Gold</div>
          </div>
          <div className="rounded-xl bg-[#221a14] border border-fuchsia-500/25 p-3 flex flex-col items-center">
            <ElixirIcon className="w-6 h-6 mb-1" />
            <div className="font-num text-sm font-extrabold text-fuchsia-200">+{result.elixirLooted}</div>
            <div className="text-[10px] text-stone-400">Elixir</div>
          </div>
          <div className="rounded-xl bg-[#221a14] border border-sky-500/25 p-3 flex flex-col items-center">
            <TrophyIcon className="w-6 h-6 mb-1" />
            <div className={`font-num text-sm font-extrabold ${result.trophyDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {result.trophyDelta >= 0 ? `+${result.trophyDelta}` : result.trophyDelta}
            </div>
            <div className="text-[10px] text-stone-400">Trophy</div>
          </div>
        </div>

        <div className="flex items-center justify-around mt-4 text-xs text-stone-300 border-t border-white/10 pt-3">
          <span>
            Bangunan hancur: <strong className="font-num text-white">{result.buildingsDestroyed}/{result.totalBuildings}</strong>
          </span>
          <span>
            Pasukan tersisa: <strong className="font-num text-white">{result.troopsRemaining}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={onReturnHome}
          className="game-btn-gold font-display font-extrabold text-base w-full py-3.5 rounded-2xl mt-5 flex items-center justify-center gap-2 cursor-pointer"
        >
          <Home className="w-5 h-5" />
          Return Home
        </button>
      </div>
    </div>
  );
}
