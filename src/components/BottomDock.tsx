import React from 'react';
import { BrickWall, Check, Hammer, Shield, Swords } from 'lucide-react';

interface BottomDockProps {
  armyCount: number;
  armyCap: number;
  onOpenShop: () => void;
  onOpenArmy: () => void;
  onStartScout: () => void;
  movingBuilding: boolean;
  onCancelMove: () => void;
  wallPaintMode: boolean;
  wallsOwned: number;
  wallsMax: number;
  wallCost: number;
  onAutoWallRing: () => void;
  onOpenWallConfig: () => void;
  onExitWallPaint: () => void;
}

export function BottomDock({
  armyCount,
  armyCap,
  onOpenShop,
  onOpenArmy,
  onStartScout,
  movingBuilding,
  onCancelMove,
  wallPaintMode,
  wallsOwned,
  wallsMax,
  wallCost,
  onAutoWallRing,
  onOpenWallConfig,
  onExitWallPaint,
}: BottomDockProps) {
  if (movingBuilding) {
    return (
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[95vw]">
        <div className="game-panel-warm rounded-2xl px-4 py-2.5 flex items-center gap-3">
          <span className="text-xs sm:text-sm font-bold text-amber-200">
            Ketuk petak hijau di grid untuk memindahkan bangunan
          </span>
          <button
            type="button"
            onClick={onCancelMove}
            className="game-btn-crimson px-3.5 py-1.5 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
          >
            Batal
          </button>
        </div>
      </div>
    );
  }

  if (wallPaintMode) {
    return (
      <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 pointer-events-auto w-[min(96vw,540px)]">
        <div className="game-panel-warm rounded-2xl px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-100">
              <BrickWall className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Mode Pasang Pagar</span>
              <span className="font-num text-amber-300">
                {wallsOwned}/{wallsMax}
              </span>
            </div>
            <p className="text-[11px] text-stone-300 leading-tight">
              Ketuk atau seret di rumput ({wallCost} Gold/pagar)
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenWallConfig}
              className="game-btn-gold px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer whitespace-nowrap"
            >
              Formasi
            </button>
            <button
              type="button"
              onClick={onAutoWallRing}
              className="game-btn-stone px-2.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap text-amber-200"
            >
              Keliling TH
            </button>
            <button
              type="button"
              onClick={onExitWallPaint}
              className="game-btn-emerald px-3 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              Selesai
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed bottom-3 sm:bottom-4 left-0 right-0 z-20 pointer-events-none flex items-end justify-between px-2 sm:px-5 gap-1.5">
      {/* Left primary attack CTA */}
      <button
        type="button"
        onClick={onStartScout}
        className="pointer-events-auto game-btn-crimson font-display font-extrabold text-xs sm:text-base px-3 sm:px-7 py-2.5 sm:py-3 rounded-2xl flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-transform hover:scale-105 shrink-0"
      >
        <Swords className="w-4 h-4 sm:w-5 sm:h-5" />
        ATTACK
      </button>

      {/* Right Shop & Army buttons */}
      <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-3 shrink-0">
        <button
          type="button"
          onClick={onOpenArmy}
          className="game-btn-stone font-display font-bold text-xs sm:text-sm px-2.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl flex items-center gap-1 sm:gap-2 cursor-pointer transition-transform hover:scale-105"
        >
          <Shield className="w-4 h-4 sm:w-5 sm:h-5 text-sky-300 shrink-0" />
          <span>Army</span>
          <span className="font-num text-[11px] sm:text-xs text-sky-200">
            {armyCount}/{armyCap}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenShop}
          className="game-btn-gold font-display font-extrabold text-xs sm:text-base px-3 sm:px-6 py-2.5 sm:py-3 rounded-2xl flex items-center gap-1.5 sm:gap-2 cursor-pointer transition-transform hover:scale-105"
        >
          <Hammer className="w-4 h-4 sm:w-5 sm:h-5" />
          SHOP
        </button>
      </div>
    </div>
  );
}
