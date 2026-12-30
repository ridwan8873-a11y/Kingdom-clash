import React from 'react';
import { Clock, Home, Shield, ShieldAlert, Swords, X } from 'lucide-react';
import { formatDuration } from '../game/rules';
import { DefenseLogEntry } from '../game/types';
import { ElixirIcon, GoldIcon, StarIcon, TrophyIcon } from './Icons';

interface DefenseResultModalProps {
  entry: DefenseLogEntry;
  onReturnHome: () => void;
}

export function DefenseResultModal({ entry, onReturnHome }: DefenseResultModalProps) {
  const held = entry.stars === 0;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="game-panel-warm rounded-3xl w-full max-w-md p-6 text-center">
        <div className="flex items-center justify-center mb-2">
          {held ? (
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center">
              <Shield className="w-9 h-9 text-emerald-300" />
            </div>
          ) : (
            <div className="w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center">
              <ShieldAlert className="w-9 h-9 text-rose-300" />
            </div>
          )}
        </div>

        <h2 className={`font-display text-2xl sm:text-3xl font-extrabold ${held ? 'text-emerald-300' : 'text-rose-300'}`}>
          {held ? 'BERTAHAN SUKSES!' : 'DESA DISERANG'}
        </h2>
        <p className="text-xs text-stone-300 mt-1">
          Penyerang: <strong className="text-amber-200">{entry.attackerName}</strong> · Kehancuran{' '}
          <strong className="font-num text-white">{entry.destructionPercent}%</strong>
        </p>

        <div className="flex items-center justify-center gap-1.5 mt-3">
          {[1, 2, 3].map((i) => (
            <StarIcon key={i} filled={entry.stars >= i} className="w-8 h-8" />
          ))}
        </div>
        <p className="text-[11px] text-stone-400 mt-0.5">Bintang diraih penyerang</p>

        <div className="grid grid-cols-3 gap-2.5 mt-4">
          <div className="rounded-xl bg-[#221a14] border border-amber-500/25 p-3 flex flex-col items-center">
            <GoldIcon className="w-6 h-6 mb-1" />
            <div className="font-num text-sm font-extrabold text-amber-200">
              {entry.goldLost > 0 ? `-${entry.goldLost}` : '0'}
            </div>
            <div className="text-[10px] text-stone-400">Gold hilang</div>
          </div>
          <div className="rounded-xl bg-[#221a14] border border-fuchsia-500/25 p-3 flex flex-col items-center">
            <ElixirIcon className="w-6 h-6 mb-1" />
            <div className="font-num text-sm font-extrabold text-fuchsia-200">
              {entry.elixirLost > 0 ? `-${entry.elixirLost}` : '0'}
            </div>
            <div className="text-[10px] text-stone-400">Elixir hilang</div>
          </div>
          <div className="rounded-xl bg-[#221a14] border border-sky-500/25 p-3 flex flex-col items-center">
            <TrophyIcon className="w-6 h-6 mb-1" />
            <div className={`font-num text-sm font-extrabold ${entry.trophyDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
              {entry.trophyDelta >= 0 ? `+${entry.trophyDelta}` : entry.trophyDelta}
            </div>
            <div className="text-[10px] text-stone-400">Trophy</div>
          </div>
        </div>

        <div className="flex items-center justify-around mt-4 text-xs text-stone-300 border-t border-white/10 pt-3">
          <span>
            Musuh kalah:{' '}
            <strong className="font-num text-white">
              {entry.attackersDefeated}/{entry.totalAttackers}
            </strong>
          </span>
          <span className="text-emerald-300 font-semibold">Bangunan otomatis pulih</span>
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

interface DefenseLogModalProps {
  log: DefenseLogEntry[];
  autoRaidEnabled: boolean;
  raidRemainingSec: number;
  onToggleAutoRaid: () => void;
  onStartRaid: () => void;
  onClose: () => void;
}

export function DefenseLogModal({
  log,
  autoRaidEnabled,
  raidRemainingSec,
  onToggleAutoRaid,
  onStartRaid,
  onClose,
}: DefenseLogModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-3">
      <div className="game-panel-warm rounded-2xl w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-amber-500/25">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-extrabold text-amber-100 leading-tight">
                Pertahanan Desa
              </h2>
              <p className="text-[11px] text-stone-300">Serangan bot otomatis &amp; riwayat pertahanan</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-300 hover:text-white p-1 cursor-pointer"
            aria-label="Tutup pertahanan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-amber-500/15 space-y-2.5">
          <div className="rounded-xl bg-[#241c16] border border-amber-500/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-amber-100">Serangan Bot Lain</h3>
              <p className="text-xs text-stone-300 mt-0.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                {autoRaidEnabled ? (
                  <span>
                    Bot musuh menyerang dalam{' '}
                    <strong className="font-num text-amber-200">{formatDuration(raidRemainingSec)}</strong>
                  </span>
                ) : (
                  <span>Serangan otomatis dijeda (perisai aktif)</span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleAutoRaid}
                className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer border whitespace-nowrap ${
                  autoRaidEnabled
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-[#1b140f] border-white/15 text-stone-300'
                }`}
              >
                Bot Raid: {autoRaidEnabled ? 'AKTIF' : 'JEDA'}
              </button>
              <button
                type="button"
                onClick={onStartRaid}
                className="game-btn-crimson px-3.5 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                Serang Sekarang!
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-2.5 game-scroll">
          <div className="text-xs font-bold text-stone-400">Riwayat Serangan ({log.length})</div>
          {log.length === 0 ? (
            <div className="rounded-xl bg-[#1d1612] border border-white/10 p-5 text-center text-xs text-stone-400">
              Belum ada serangan masuk. Tekan tombol di atas untuk menguji kekuatan pagar dan meriam desamu!
            </div>
          ) : (
            log.map((item) => {
              const held = item.stars === 0;
              return (
                <div
                  key={item.id}
                  className="rounded-xl bg-[#241c16] border border-amber-500/20 px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-extrabold px-1.5 py-0.5 rounded-md ${
                          held ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {held ? 'BERTAHAN' : 'BOBOL'}
                      </span>
                      <span className="font-display text-sm font-bold text-amber-100 truncate">
                        {item.attackerName}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 mt-1 text-[11px] font-num text-stone-300">
                      <span>{item.destructionPercent}% hancur</span>
                      <span className="text-amber-300">-{item.goldLost}G</span>
                      <span className="text-fuchsia-300">-{item.elixirLost}E</span>
                      <span className={item.trophyDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
                        {item.trophyDelta >= 0 ? `+${item.trophyDelta}` : item.trophyDelta}T
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    {[1, 2, 3].map((i) => (
                      <StarIcon key={i} filled={item.stars >= i} className="w-4 h-4" />
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
