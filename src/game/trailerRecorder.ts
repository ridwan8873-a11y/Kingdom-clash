import {
  TRAILER_DURATION_SEC,
  TRAILER_ENDCARD_START_SEC,
  TRAILER_FORMATION_SEQUENCE,
  getTrailerChapterAtTime,
  getTrailerTransitionState,
} from './trailer';

export const TRAILER_DOWNLOAD_FILENAME = 'kingdom-clash-trailer.webm';

export interface CoverRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

export function computeCoverRect(srcW: number, srcH: number, dstW: number, dstH: number): CoverRect {
  const safeSrcW = Math.max(1, srcW);
  const safeSrcH = Math.max(1, srcH);
  const safeDstW = Math.max(1, dstW);
  const safeDstH = Math.max(1, dstH);

  const srcAspect = safeSrcW / safeSrcH;
  const dstAspect = safeDstW / safeDstH;

  if (Math.abs(srcAspect - dstAspect) < 0.001) {
    return { sx: 0, sy: 0, sw: safeSrcW, sh: safeSrcH };
  }

  if (srcAspect > dstAspect) {
    const sw = safeSrcH * dstAspect;
    return { sx: (safeSrcW - sw) / 2, sy: 0, sw, sh: safeSrcH };
  }

  const sh = safeSrcW / dstAspect;
  return { sx: 0, sy: (safeSrcH - sh) / 2, sw: safeSrcW, sh };
}

export function pickSupportedVideoMimeType(
  isTypeSupported?: (mime: string) => boolean
): string | null {
  const checker =
    isTypeSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (m: string) => MediaRecorder.isTypeSupported(m)
      : null);

  const candidates = [
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp9',
  ];

  if (!checker) return 'video/webm';
  for (const mime of candidates) {
    if (checker(mime)) return mime;
  }
  return null;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function drawTrailerCompositeFrame(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  elapsedSec: number
): void {
  ctx.clearRect(0, 0, width, height);

  const crop = computeCoverRect(sourceCanvas.width || width, sourceCanvas.height || height, width, height);
  ctx.drawImage(sourceCanvas, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);

  const vw = 1280;
  const vh = 720;
  ctx.save();
  ctx.scale(width / vw, height / vh);

  const barH = Math.round(vh * 0.088);
  const showEndCard = elapsedSec >= TRAILER_ENDCARD_START_SEC;
  const chapter = getTrailerChapterAtTime(elapsedSec);
  const fx = getTrailerTransitionState(elapsedSec);

  const vig = ctx.createRadialGradient(vw / 2, vh / 2, vh * 0.25, vw / 2, vh / 2, vw * 0.62);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(0,0,0,${fx.vignette.toFixed(3)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, barH, vw, vh - barH * 2);

  if (chapter.id === 'teaser' && fx.teaserCardOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = fx.teaserCardOpacity;
    const glow = ctx.createRadialGradient(vw / 2, vh / 2, 40, vw / 2, vh / 2, 420);
    glow.addColorStop(0, 'rgba(12,8,4,0.68)');
    glow.addColorStop(0.58, 'rgba(12,8,4,0.32)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, barH, vw, vh - barH * 2);

    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 3;

    ctx.font = '800 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('SEBUAH KERAJAAN BARU BANGKIT', vw / 2, vh / 2 - 58);

    ctx.font = '800 76px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('KINGDOM CLASH', vw / 2, vh / 2 + 12);

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(vw / 2 - 170, vh / 2 + 34);
    ctx.lineTo(vw / 2 + 170, vh / 2 + 34);
    ctx.stroke();

    ctx.font = '800 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText('STRATEGI 3D · MAP 44×44 · COMING SOON', vw / 2, vh / 2 + 66);
    ctx.restore();
  } else if (!showEndCard) {
    const scrim = ctx.createLinearGradient(0, vh - 290, 0, vh - barH);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(0.5, 'rgba(0,0,0,0.58)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.92)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, vh - 290, vw, 290 - barH);

    let formationLabel = TRAILER_FORMATION_SEQUENCE[0].label;
    for (let i = TRAILER_FORMATION_SEQUENCE.length - 1; i >= 0; i--) {
      if (elapsedSec >= TRAILER_FORMATION_SEQUENCE[i].atSec) {
        formationLabel = TRAILER_FORMATION_SEQUENCE[i].label;
        break;
      }
    }

    const left = 54;
    const baseBottom = vh - barH - 26;

    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.92)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;

    ctx.font = '800 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fcd34d';
    const eyebrow =
      chapter.id === 'formation'
        ? `${chapter.eyebrow} · FORMASI ${formationLabel.toUpperCase()}`
        : chapter.eyebrow;
    ctx.fillText(eyebrow, left, baseBottom - 98);

    ctx.font = '800 44px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(chapter.headline, left, baseBottom - 48);

    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#f5f5f4';
    ctx.fillText(chapter.subcopy, left, baseBottom - 16);

    ctx.font = '700 15px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fde68a';
    ctx.fillText(chapter.highlights.join('   ·   '), left, baseBottom + 10);
    ctx.restore();
  } else {
    const cardW = 600;
    const cardH = 342;
    const cardX = (vw - cardW) / 2;
    const cardY = (vh - cardH) / 2;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 14, 10, 0.94)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 3;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText('SEGERA HADIR  ·  OFFICIAL 60s TEASER', vw / 2, cardY + 42);

    ctx.font = '800 54px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillStyle = '#fef3c7';
    ctx.fillText('KINGDOM CLASH', vw / 2, cardY + 98);

    const badgeW = 330;
    const badgeH = 54;
    const badgeX = (vw - badgeW) / 2;
    const badgeY = cardY + 118;
    const badgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
    badgeGrad.addColorStop(0, '#fde68a');
    badgeGrad.addColorStop(0.5, '#f59e0b');
    badgeGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = badgeGrad;
    drawRoundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 14);
    ctx.fill();

    ctx.font = '800 28px "Bricolage Grotesque", system-ui, sans-serif';
    ctx.fillStyle = '#261202';
    ctx.fillText('COMING SOON', vw / 2, badgeY + 37);

    ctx.strokeStyle = 'rgba(253, 230, 138, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 40, cardY + 194);
    ctx.lineTo(cardX + cardW - 40, cardY + 194);
    ctx.moveTo(cardX + 40, cardY + 260);
    ctx.lineTo(cardX + cardW - 40, cardY + 260);
    ctx.stroke();

    const cols = [
      { top: '44 × 44', sub: 'Peta Luas', color: '#fcd34d', x: vw / 2 - 170 },
      { top: '14 Formasi', sub: '250 Pagar', color: '#6ee7b7', x: vw / 2 },
      { top: '8 Pasukan', sub: '+ Raja Hero', color: '#fda4af', x: vw / 2 + 170 },
    ];
    for (const col of cols) {
      ctx.font = '800 22px "Bricolage Grotesque", system-ui, sans-serif';
      ctx.fillStyle = col.color;
      ctx.fillText(col.top, col.x, cardY + 225);
      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = '#a8a29e';
      ctx.fillText(col.sub, col.x, cardY + 246);
    }

    ctx.font = '600 16px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#e7e5e4';
    ctx.fillText('Siapkan taktikmu · Bangun benteng · Taklukkan 22 desa musuh!', vw / 2, cardY + 296);

    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.fillText('KINGDOM CLASH  ·  COMING SOON', vw / 2, cardY + 322);
    ctx.restore();
  }

  if (fx.fadeBlack > 0.01) {
    ctx.fillStyle = `rgba(0,0,0,${fx.fadeBlack.toFixed(3)})`;
    ctx.fillRect(0, 0, vw, vh);
  }
  if (fx.goldFlash > 0.01) {
    ctx.fillStyle = `rgba(253,224,71,${(fx.goldFlash * 0.55).toFixed(3)})`;
    ctx.fillRect(0, 0, vw, vh);
  }

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, vw, barH);
  ctx.fillRect(0, vh - barH, vw, barH);

  ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, barH);
  ctx.lineTo(vw, barH);
  ctx.moveTo(0, vh - barH);
  ctx.lineTo(vw, vh - barH);
  ctx.stroke();

  ctx.save();
  ctx.font = '800 16px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('KINGDOM CLASH', 28, Math.round(barH * 0.62));
  ctx.font = '600 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#a8a29e';
  ctx.fillText('· Official 60s Cinematic Trailer · Coming Soon', 178, Math.round(barH * 0.62));

  const pct = Math.max(0, Math.min(1, elapsedSec / TRAILER_DURATION_SEC));
  ctx.fillStyle = '#292524';
  ctx.fillRect(28, vh - barH + 16, vw - 56, 5);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(28, vh - barH + 16, (vw - 56) * pct, 5);

  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillStyle = '#a8a29e';
  ctx.fillText('Strategi 3D · Map 44×44 · 14 Formasi · Coming Soon', 28, vh - 14);
  ctx.restore();

  ctx.restore();
}

export function triggerVideoDownload(blob: Blob, filename = TRAILER_DOWNLOAD_FILENAME): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  window.setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

export class TrailerVideoRecorder {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private recorder: MediaRecorder | null = null;
  private chunks: BlobPart[] = [];
  private stream: MediaStream | null = null;
  private mimeType = 'video/webm';
  private active = false;

  constructor(width = 1280, height = 720) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = width;
    this.canvas.height = height;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable for trailer recording');
    }
    this.ctx = ctx;
  }

  static isSupported(): boolean {
    if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') return false;
    const testCanvas = document.createElement('canvas');
    return typeof testCanvas.captureStream === 'function' && pickSupportedVideoMimeType() !== null;
  }

  start(audioStream: MediaStream | null): void {
    const mime = pickSupportedVideoMimeType();
    if (!mime) {
      throw new Error('Browser tidak mendukung perekaman video WebM');
    }
    this.mimeType = mime;
    this.chunks = [];

    const videoStream = this.canvas.captureStream(24);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
    if (audioStream) {
      for (const t of audioStream.getAudioTracks()) {
        tracks.push(t);
      }
    }
    this.stream = new MediaStream(tracks);
    this.recorder = new MediaRecorder(this.stream, {
      mimeType: mime,
      videoBitsPerSecond: 2_800_000,
    });
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        this.chunks.push(e.data);
      }
    };
    this.recorder.start(250);
    this.active = true;
  }

  renderFrame(sourceCanvas: HTMLCanvasElement, elapsedSec: number): void {
    if (!this.active) return;
    drawTrailerCompositeFrame(this.ctx, sourceCanvas, this.canvas.width, this.canvas.height, elapsedSec);
  }

  stop(): Promise<Blob> {
    if (!this.recorder || !this.active) {
      return Promise.resolve(new Blob(this.chunks, { type: this.mimeType }));
    }
    this.active = false;
    const rec = this.recorder;
    return new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.mimeType });
        this.cleanupTracks();
        resolve(blob);
      };
      try {
        if (rec.state !== 'inactive') {
          rec.stop();
        } else {
          this.cleanupTracks();
          resolve(new Blob(this.chunks, { type: this.mimeType }));
        }
      } catch {
        this.cleanupTracks();
        resolve(new Blob(this.chunks, { type: this.mimeType }));
      }
    });
  }

  cancel(): void {
    this.active = false;
    try {
      if (this.recorder && this.recorder.state !== 'inactive') {
        this.recorder.stop();
      }
    } catch {
      // ignore
    }
    this.cleanupTracks();
    this.chunks = [];
  }

  private cleanupTracks(): void {
    if (this.stream) {
      for (const track of this.stream.getVideoTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    this.recorder = null;
  }
}
