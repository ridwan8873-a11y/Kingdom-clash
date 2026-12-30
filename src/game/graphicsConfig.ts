import { GameMode, GraphicsQuality } from './types';

export interface ColorGradingPreset {
  exposure: number;
  contrast: number;
  saturation: number;
  /** Warm tint added to bright highlights [r, g, b] */
  highlightTint: [number, number, number];
  /** Cool tint added to darker shadows [r, g, b] */
  shadowTint: [number, number, number];
  vignetteStrength: number;
  bloomStrength: number;
  bloomThreshold: number;
  bloomRadius: number;
  /** Crisp 5-tap clarity/sharpen strength (0 = off) */
  sharpen: number;
  shaftOpacity: number;
}

export const COLOR_GRADING_PRESETS: Record<'home' | 'battle' | 'trailer', ColorGradingPreset> = {
  home: {
    exposure: 0.88,
    contrast: 1.07,
    saturation: 1.13,
    highlightTint: [1.02, 1.01, 0.98],
    shadowTint: [0.95, 0.98, 1.04],
    vignetteStrength: 0.12,
    bloomStrength: 0.1,
    bloomThreshold: 1.14,
    bloomRadius: 0.22,
    sharpen: 0.34,
    shaftOpacity: 0.0,
  },
  battle: {
    exposure: 0.88,
    contrast: 1.08,
    saturation: 1.15,
    highlightTint: [1.03, 1.0, 0.97],
    shadowTint: [0.94, 0.97, 1.04],
    vignetteStrength: 0.15,
    bloomStrength: 0.14,
    bloomThreshold: 1.08,
    bloomRadius: 0.25,
    sharpen: 0.36,
    shaftOpacity: 0.0,
  },
  trailer: {
    exposure: 0.9,
    contrast: 1.1,
    saturation: 1.17,
    highlightTint: [1.04, 1.01, 0.96],
    shadowTint: [0.94, 0.97, 1.05],
    vignetteStrength: 0.19,
    bloomStrength: 0.16,
    bloomThreshold: 1.05,
    bloomRadius: 0.28,
    sharpen: 0.38,
    shaftOpacity: 0.025,
  },
};

export function getColorGradingPresetForMode(mode: GameMode): ColorGradingPreset {
  if (mode === 'trailer') return COLOR_GRADING_PRESETS.trailer;
  if (mode === 'battle' || mode === 'defense' || mode === 'scouting') {
    return COLOR_GRADING_PRESETS.battle;
  }
  return COLOR_GRADING_PRESETS.home;
}

/** Detects mobile / touch-constrained devices safely (works in Node tests too) */
export function detectMobileDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const narrowViewport = Math.min(window.innerWidth || 1024, window.innerHeight || 768) < 768;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return mobileUa || (narrowViewport && coarsePointer);
}

/** Auto-picks lightweight defaults on phones so gameplay stays smooth and cool */
export function getDefaultGraphicsQuality(): GraphicsQuality {
  return detectMobileDevice() ? 'low' : 'medium';
}

/** Computes crisp render DPR scaled cleanly by device & quality tier */
export function getTargetPixelRatio(
  quality: GraphicsQuality,
  isMobile: boolean,
  deviceDpr: number,
  isSoftwareGl: boolean
): number {
  const safeDpr = Math.max(1, deviceDpr || 1);
  if (isSoftwareGl || quality === 'low') return 1;
  if (quality === 'medium') {
    return isMobile ? Math.min(safeDpr, 1.45) : Math.min(safeDpr, 1.75);
  }
  return isMobile ? Math.min(safeDpr, 1.65) : Math.min(safeDpr, 2);
}

/** Computes crisp orthographic shadow-map resolution per tier */
export function getShadowMapResolution(quality: GraphicsQuality, isMobile: boolean): number {
  if (quality === 'low') return 512;
  if (quality === 'medium') return isMobile ? 1024 : 2048;
  return isMobile ? 1536 : 2048;
}

/** Enable lightweight post-processing only on High quality real desktop GPUs */
export function shouldEnablePostProcessing(quality: GraphicsQuality, isSoftwareGl: boolean): boolean {
  return !isSoftwareGl && quality === 'high';
}

/** Disabled by default to prevent doubling scene render passes and causing lag */
export function shouldEnablePlanarReflection(_quality: GraphicsQuality, _isSoftwareGl: boolean): boolean {
  return false;
}

/** Deterministic Mulberry32 PRNG for reproducible procedural instancing & textures */
export function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface InstancedTreePlacement {
  x: number;
  z: number;
  scale: number;
  rotY: number;
  heightRatio: number;
  tintIndex: number;
}

export function generateIslandForestLayout(halfIsland: number, seed = 4242): InstancedTreePlacement[] {
  const rng = createSeededRng(seed);
  const trees: InstancedTreePlacement[] = [];

  const pushTree = (x: number, z: number) => {
    trees.push({
      x,
      z,
      scale: 0.8 + rng() * 0.48,
      rotY: rng() * Math.PI * 2,
      heightRatio: 0.88 + rng() * 0.28,
      tintIndex: Math.floor(rng() * 5),
    });
  };

  // Double-row organic perimeter forest wrapping all 4 edges of the village plateau
  const span = halfIsland + 4;
  const step = halfIsland > 30 ? 4.4 : 3.6;
  for (let i = -span; i <= span; i += step) {
    const jitterX = (rng() - 0.5) * 1.1;
    const jitterZ = (rng() - 0.5) * 0.9;
    pushTree(i + jitterX, -(halfIsland + 3.4 + rng() * 2.5));
    pushTree(i - jitterX, halfIsland + 3.4 + rng() * 2.5);
    if (Math.abs(i) <= halfIsland + 2.2) {
      pushTree(-(halfIsland + 3.4 + rng() * 2.5), i + jitterZ);
      pushTree(halfIsland + 3.4 + rng() * 2.5, i - jitterZ);
    }
  }

  // Soft corner clusters for rounded natural silhouette
  const corners: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ];
  for (const [sx, sz] of corners) {
    for (let k = 0; k < 5; k++) {
      pushTree(
        sx * (halfIsland + 2.8 + rng() * 3.2),
        sz * (halfIsland + 2.8 + rng() * 3.2)
      );
    }
  }

  return trees;
}
