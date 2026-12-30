import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  TRAILER_CHAPTERS,
  TRAILER_DURATION_SEC,
  TRAILER_ENDCARD_START_SEC,
  TRAILER_FORMATION_SEQUENCE,
  getTrailerChapterAtTime,
  getTrailerTransitionState,
} from '../game/trailer';

export type TrailerRecordingState = 'idle' | 'recording' | 'saving' | 'ready';

interface TrailerOverlayProps {
  elapsedSec: number;
  paused: boolean;
  muted: boolean;
  recordingState: TrailerRecordingState;
  canDownload: boolean;
  onTogglePause: () => void;
  onSeek: (sec: number) => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onDownloadVideo: () => void;
  onCancelDownload: () => void;
  onPlayNow: () => void;
  onClose: () => void;
}

function formatSec(sec: number): string {
  const clamped = Math.max(0, Math.round(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TrailerOverlay({
  elapsedSec,
  paused,
  muted,
  recordingState,
  canDownload,
  onTogglePause,
  onSeek,
  onRestart,
  onToggleMute,
  onDownloadVideo,
  onCancelDownload,
  onPlayNow,
  onClose,
}: TrailerOverlayProps) {
  const chapter = getTrailerChapterAtTime(elapsedSec);
  const fx = getTrailerTransitionState(elapsedSec);
  const showEndCard = elapsedSec >= TRAILER_ENDCARD_START_SEC;
  const isRecording = recordingState === 'recording';
  const recordPct = Math.min(100, Math.round((elapsedSec / TRAILER_DURATION_SEC) * 100));

  let activeFormationLabel = TRAILER_FORMATION_SEQUENCE[0].label;
  for (let i = TRAILER_FORMATION_SEQUENCE.length - 1; i >= 0; i--) {
    if (elapsedSec >= TRAILER_FORMATION_SEQUENCE[i].atSec) {
      activeFormationLabel = TRAILER_FORMATION_SEQUENCE[i].label;
      break;
    }
  }

  const goPrevChapter = () => {
    if (isRecording) return;
    const prevIdx = Math.max(0, chapter.index - 1);
    onSeek(TRAILER_CHAPTERS[prevIdx].startSec);
  };

  const goNextChapter = () => {
    if (isRecording) return;
    const nextIdx = Math.min(TRAILER_CHAPTERS.length - 1, chapter.index + 1);
    onSeek(TRAILER_CHAPTERS[nextIdx].startSec);
  };

  return (
    <div className="fixed inset-0 z-40 pointer-events-none flex flex-col justify-between overflow-hidden">
      {fx.fadeBlack > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none bg-black z-0"
          style={{ opacity: fx.fadeBlack }}
        />
      )}
      {fx.goldFlash > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none bg-amber-300 z-0"
          style={{ opacity: fx.goldFlash * 0.55 }}
        />
      )}
      <div
        className="absolute inset-0 pointer-events-none z-0"
        style={{
          background: `radial-gradient(ellipse at center, rgba(0,0,0,0) 42%, rgba(0,0,0,${fx.vignette.toFixed(3)}) 100%)`,
        }}
      />

      <header className="relative z-10 pointer-events-auto bg-black px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 border-b border-amber-400/25">
        <div className="flex items-center gap-2.5 min-w-0">
          <Film className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-display font-extrabold text-xs sm:text-sm tracking-wider text-amber-200 truncate">
            {isRecording ? `MEREKAM TRAILER (${recordPct}%)` : 'KINGDOM CLASH'}
          </span>
          <span className="hidden md:inline text-xs font-semibold text-stone-400 truncate">
            {isRecording
              ? `· Mohon tunggu hingga ${formatSec(TRAILER_DURATION_SEC)} untuk mengunduh video`
              : '· Official 60s Cinematic Trailer · Coming Soon'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {canDownload && (
            isRecording ? (
              <button
                type="button"
                data-trailer-cancel-record="true"
                onClick={onCancelDownload}
                className="game-btn-crimson px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Batal Rekam</span>
              </button>
            ) : (
              <button
                type="button"
                data-trailer-download="true"
                disabled={recordingState === 'saving'}
                onClick={onDownloadVideo}
                className="game-btn-emerald px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>
                  {recordingState === 'saving'
                    ? 'Menyimpan...'
                    : recordingState === 'ready'
                    ? 'Simpan (.webm)'
                    : 'Download Video'}
                </span>
              </button>
            )
          )}
          <button
            type="button"
            onClick={onToggleMute}
            className="game-btn-stone px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            aria-label={muted ? 'Aktifkan suara trailer' : 'Bisukan suara trailer'}
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-300" /> : <Volume2 className="w-3.5 h-3.5 text-amber-200" />}
            <span className="hidden sm:inline">{muted ? 'Bisu' : 'Suara'}</span>
          </button>
          <button
            type="button"
            data-trailer-exit="true"
            onClick={onClose}
            className="game-btn-stone px-3 py-1.5 rounded-lg text-xs font-extrabold text-stone-200 flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Tutup</span>
          </button>
        </div>
      </header>

      <div className="relative z-10 flex-1 flex items-center justify-center px-4">
        {chapter.id === 'teaser' && fx.teaserCardOpacity > 0.01 && (
          <div
            className="text-center pointer-events-none select-none max-w-2xl px-8 py-6 rounded-full"
            style={{
              opacity: fx.teaserCardOpacity,
              background: 'radial-gradient(ellipse at center, rgba(12,8,4,0.68) 0%, rgba(12,8,4,0.34) 55%, rgba(0,0,0,0) 80%)',
            }}
          >
            <div className="text-[11px] sm:text-sm font-extrabold tracking-[0.28em] text-amber-300 uppercase mb-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]">
              SEBUAH KERAJAAN BARU BANGKIT
            </div>
            <h1
              className="font-display text-4xl sm:text-7xl font-extrabold text-amber-50 tracking-tight leading-none drop-shadow-[0_6px_24px_rgba(0,0,0,0.95)]"
              style={{ textWrap: 'balance' }}
            >
              KINGDOM CLASH
            </h1>
            <div className="mx-auto my-3 h-0.5 w-44 sm:w-72 bg-gradient-to-r from-transparent via-amber-400 to-transparent" />
            <div className="text-xs sm:text-base font-extrabold tracking-[0.22em] text-amber-200 uppercase drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]">
              STRATEGI 3D · MAP 44×44 · COMING SOON
            </div>
          </div>
        )}

        {showEndCard && (
          <div
            data-trailer-coming-soon="true"
            className="pointer-events-auto w-full max-w-lg rounded-2xl bg-[#16100b]/95 border-2 border-amber-400/80 p-5 sm:p-6 text-center shadow-[0_22px_60px_rgba(0,0,0,0.85)]"
          >
            <div className="text-[10px] sm:text-[11px] font-extrabold tracking-[0.24em] text-amber-400 uppercase mb-1">
              SEGERA HADIR · OFFICIAL 60s TEASER
            </div>
            <h2
              className="font-display text-3xl sm:text-5xl font-extrabold text-amber-50 tracking-tight mb-3"
              style={{ textWrap: 'balance' }}
            >
              KINGDOM CLASH
            </h2>

            <div className="mx-auto max-w-xs rounded-xl bg-gradient-to-r from-amber-200 via-amber-400 to-amber-500 px-5 py-2 mb-4 shadow-[0_6px_20px_rgba(245,158,11,0.4)]">
              <div className="font-display text-xl sm:text-2xl font-extrabold tracking-[0.18em] text-amber-950">
                COMING SOON
              </div>
            </div>

            <p className="text-xs sm:text-sm text-stone-200 leading-relaxed mb-4">
              Siapkan taktikmu, susun benteng impian di peta 44×44, dan taklukkan 22 desa musuh.
            </p>

            <div className="grid grid-cols-3 divide-x divide-amber-200/20 border-y border-amber-200/20 py-2.5 mb-4">
              <div className="px-2">
                <div className="font-num text-sm sm:text-base font-extrabold text-amber-300">44×44</div>
                <div className="text-[10px] font-semibold text-stone-400">Peta Luas</div>
              </div>
              <div className="px-2">
                <div className="font-num text-sm sm:text-base font-extrabold text-emerald-300">14 Pola</div>
                <div className="text-[10px] font-semibold text-stone-400">250 Pagar</div>
              </div>
              <div className="px-2">
                <div className="font-num text-sm sm:text-base font-extrabold text-rose-300">8 Pasukan</div>
                <div className="text-[10px] font-semibold text-stone-400">+ Raja Hero</div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                data-trailer-play="true"
                onClick={onPlayNow}
                className="w-full game-btn-gold font-display font-extrabold text-base py-3 px-5 rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                MAIN SEKARANG
              </button>
              <div className="flex flex-col sm:flex-row items-center gap-2">
                {canDownload && (
                  <button
                    type="button"
                    data-trailer-end-download="true"
                    disabled={isRecording || recordingState === 'saving'}
                    onClick={onDownloadVideo}
                    className="w-full sm:flex-1 game-btn-emerald font-extrabold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Download className="w-4 h-4" />
                    {recordingState === 'ready'
                      ? 'Download Video (.webm)'
                      : recordingState === 'saving'
                      ? 'Menyimpan Video...'
                      : 'Rekam & Download (.webm)'}
                  </button>
                )}
                <button
                  type="button"
                  data-trailer-replay="true"
                  disabled={isRecording}
                  onClick={onRestart}
                  className="w-full sm:w-auto game-btn-stone font-bold text-xs py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tonton Ulang
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="relative z-10 w-full">
        {!showEndCard && chapter.id !== 'teaser' && (
          <div className="bg-gradient-to-t from-black/92 via-black/58 to-transparent px-4 sm:px-8 pt-12 pb-3.5">
            <div className="max-w-3xl">
              <div className="text-[11px] sm:text-xs font-extrabold tracking-[0.18em] text-amber-300 uppercase mb-1 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {chapter.eyebrow}
                {chapter.id === 'formation' ? ` · FORMASI ${activeFormationLabel.toUpperCase()}` : ''}
              </div>
              <h1
                className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow-[0_3px_10px_rgba(0,0,0,0.9)]"
                style={{ textWrap: 'balance' }}
              >
                {chapter.headline}
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-stone-100 max-w-xl leading-snug drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {chapter.subcopy}
              </p>
              <div className="mt-2 text-[11px] sm:text-xs font-bold text-amber-200 tracking-wide drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                {chapter.highlights.join('  ·  ')}
              </div>
            </div>
          </div>
        )}

        <footer className="pointer-events-auto bg-black px-3 sm:px-6 py-2.5 border-t border-amber-400/25">
          <div className="grid grid-cols-6 gap-1 sm:gap-1.5 mb-2">
            {TRAILER_CHAPTERS.map((ch) => {
              const span = Math.max(0.1, ch.endSec - ch.startSec);
              const fill = Math.max(0, Math.min(1, (elapsedSec - ch.startSec) / span)) * 100;
              const isCurrent = ch.id === chapter.id;
              return (
                <button
                  key={ch.id}
                  type="button"
                  data-trailer-chapter={ch.id}
                  onClick={() => onSeek(ch.startSec)}
                  className="text-left group cursor-pointer"
                  aria-label={`Lompat ke ${ch.headline}`}
                >
                  <div className="h-1.5 w-full bg-stone-800 rounded-sm overflow-hidden mb-1">
                    <div
                      className={`h-full ${
                        isCurrent ? 'bg-amber-400' : 'bg-amber-500/75 group-hover:bg-amber-400'
                      }`}
                      style={{ width: `${fill}%` }}
                    />
                  </div>
                  <div
                    className={`text-[9px] sm:text-[11px] font-bold truncate ${
                      isCurrent ? 'text-amber-300' : 'text-stone-400 group-hover:text-stone-200'
                    }`}
                  >
                    <span className="hidden sm:inline">{ch.index + 1}. </span>
                    {ch.shortLabel}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrevChapter}
                disabled={chapter.index === 0}
                className="game-btn-stone p-1.5 rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="Bab sebelumnya"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-trailer-pause="true"
                onClick={onTogglePause}
                className="game-btn-stone px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer"
                aria-label={paused ? 'Lanjutkan trailer' : 'Jeda trailer'}
              >
                {paused ? <Play className="w-3.5 h-3.5 fill-current" /> : <Pause className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{paused ? 'Putar' : 'Jeda'}</span>
              </button>
              <button
                type="button"
                onClick={goNextChapter}
                disabled={chapter.index === TRAILER_CHAPTERS.length - 1}
                className="game-btn-stone p-1.5 rounded-lg disabled:opacity-40 cursor-pointer"
                aria-label="Bab berikutnya"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="game-btn-stone p-1.5 rounded-lg cursor-pointer"
                aria-label="Putar ulang trailer"
                title="Putar ulang"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <span className="font-num text-[11px] font-bold text-stone-400 ml-1.5">
                {formatSec(elapsedSec)} / {formatSec(TRAILER_DURATION_SEC)}
              </span>
            </div>

            <button
              type="button"
              onClick={onPlayNow}
              className="game-btn-gold font-display font-extrabold text-xs sm:text-sm px-4 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Main Sekarang
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
