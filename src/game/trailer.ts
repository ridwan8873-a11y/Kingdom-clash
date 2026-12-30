import { BUILDING_DEFS, GRID_SIZE, TROOP_TYPES } from './catalog';
import { canPlaceAt, createInitialVillage, nextId } from './rules';
import { EnemyBuildingSpec, EnemyVillageTemplate, PlacedBuilding, TroopType, VillageState } from './types';
import { WallFormationId, applyWallFormation } from './wallLayouts';

export type TrailerChapterId = 'teaser' | 'build' | 'formation' | 'battle' | 'victory' | 'coming_soon';

export interface TrailerChapter {
  id: TrailerChapterId;
  index: number;
  startSec: number;
  endSec: number;
  shortLabel: string;
  eyebrow: string;
  headline: string;
  subcopy: string;
  highlights: [string, string, string];
}

export interface TrailerCameraPose {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}

export interface TrailerTransitionState {
  fadeBlack: number;
  goldFlash: number;
  teaserCardOpacity: number;
  vignette: number;
}

export interface TrailerWaveDrop {
  atSec: number;
  type: TroopType;
  level: number;
  x: number;
  z: number;
}

export const TRAILER_BATTLE_START_SEC = 30.0;
export const TRAILER_VICTORY_START_SEC = 44.0;
export const TRAILER_ENDCARD_START_SEC = 51.0;
export const TRAILER_DURATION_SEC = 60.0;

export const TRAILER_CHAPTERS: TrailerChapter[] = [
  {
    id: 'teaser',
    index: 0,
    startSec: 0,
    endSec: 7.0,
    shortLabel: 'Teaser',
    eyebrow: 'SEGERA HADIR · OFFICIAL TEASER',
    headline: 'KINGDOM CLASH',
    subcopy: 'Sebuah kerajaan baru bangkit di pulau raksasa 44×44. Siapkan taktikmu.',
    highlights: ['Strategi 3D Epik', 'Peta Luas 44×44', 'Coming Soon'],
  },
  {
    id: 'build',
    index: 1,
    startSec: 7.0,
    endSec: 17.0,
    shortLabel: 'Bangun',
    eyebrow: 'BAB 01 · BANGUN KERAJAAN',
    headline: 'BANGUN KERAJAAN MEGAH',
    subcopy: 'Tingkatkan Town Hall hingga Lv.10, kuasai ruang luas 44×44, dan latih pasukan 0 Elixir.',
    highlights: ['Town Hall Lv.1–10', 'Map Luas 44×44', 'Hemat & Ringan di HP'],
  },
  {
    id: 'formation',
    index: 2,
    startSec: 17.0,
    endSec: 30.0,
    shortLabel: 'Formasi',
    eyebrow: 'BAB 02 · FORMASI TAKTIS',
    headline: '14 FORMASI DALAM 1 KETUKAN',
    subcopy: 'Susun hingga 250 pagar — dari Ring Tiga, Bintang, Bunga Lotus, hingga Mahkota Raja otomatis.',
    highlights: ['14 Formasi Pagar', 'Maks 250 Pagar', 'Penataan Otomatis'],
  },
  {
    id: 'battle',
    index: 3,
    startSec: 30.0,
    endSec: 44.0,
    shortLabel: 'Perang',
    eyebrow: 'BAB 03 · SERANGAN EPIK',
    headline: 'KERAHKAN PASUKAN LEGENDA',
    subcopy: 'Pimpin 8 pasukan unik dan Raja Barbarian menembus 22 benteng musuh secara real-time.',
    highlights: ['8 Pasukan + Raja', '22 Benteng Musuh', 'Aksi Tempur Real-Time'],
  },
  {
    id: 'victory',
    index: 4,
    startSec: 44.0,
    endSec: 51.0,
    shortLabel: 'Menang',
    eyebrow: 'BAB 04 · TAKLUKKAN ARENA',
    headline: 'RAIH BINTANG & TAKLUKKAN',
    subcopy: 'Rebut jarahan berlimpah, pertahankan desamu dari serbuan musuh, dan jadilah penguasa.',
    highlights: ['Mode Bertahan Desa', 'Progres Tersimpan', 'Aksi Slow-Motion'],
  },
  {
    id: 'coming_soon',
    index: 5,
    startSec: 51.0,
    endSec: 60.0,
    shortLabel: 'Segera',
    eyebrow: 'SEGERA HADIR · COMING SOON',
    headline: 'COMING SOON',
    subcopy: 'Siapkan strategimu untuk peluncuran akbar KINGDOM CLASH.',
    highlights: ['Map 44×44', '14 Formasi', '8 Pasukan + Raja'],
  },
];

export const TRAILER_FORMATION_SEQUENCE: Array<{ atSec: number; formationId: WallFormationId; label: string }> = [
  { atSec: 0, formationId: 'kompartemen', label: 'Kompartemen' },
  { atSec: 17.2, formationId: 'ring_tiga', label: 'Ring Tiga' },
  { atSec: 20.4, formationId: 'bintang', label: 'Bintang' },
  { atSec: 23.6, formationId: 'bunga_lotus', label: 'Bunga Lotus' },
  { atSec: 26.8, formationId: 'mahkota', label: 'Mahkota Raja' },
];

export const TRAILER_BATTLE_WAVES: TrailerWaveDrop[] = [
  { atSec: 30.15, type: 'giant', level: 6, x: -16.0, z: 19.5 },
  { atSec: 30.3, type: 'giant', level: 6, x: -5.5, z: 21.0 },
  { atSec: 30.45, type: 'giant', level: 6, x: 5.5, z: 21.0 },
  { atSec: 30.6, type: 'giant', level: 6, x: 16.0, z: 19.5 },
  { atSec: 30.9, type: 'barbarian', level: 7, x: -12.0, z: 22.0 },
  { atSec: 31.05, type: 'barbarian', level: 7, x: -7.0, z: 23.0 },
  { atSec: 31.2, type: 'barbarian', level: 7, x: -2.0, z: 23.5 },
  { atSec: 31.35, type: 'barbarian', level: 7, x: 2.0, z: 23.5 },
  { atSec: 31.5, type: 'barbarian', level: 7, x: 7.0, z: 23.0 },
  { atSec: 31.65, type: 'barbarian', level: 7, x: 12.0, z: 22.0 },
  { atSec: 31.9, type: 'archer', level: 7, x: -14.0, z: 24.5 },
  { atSec: 32.05, type: 'archer', level: 7, x: -4.5, z: 25.5 },
  { atSec: 32.2, type: 'archer', level: 7, x: 4.5, z: 25.5 },
  { atSec: 32.35, type: 'archer', level: 7, x: 14.0, z: 24.5 },

  { atSec: 33.6, type: 'wizard', level: 6, x: -9.5, z: 24.0 },
  { atSec: 33.8, type: 'wizard', level: 6, x: 0.0, z: 25.0 },
  { atSec: 34.0, type: 'wizard', level: 6, x: 9.5, z: 24.0 },
  { atSec: 34.25, type: 'healer', level: 4, x: -5.0, z: 26.0 },
  { atSec: 34.4, type: 'healer', level: 4, x: 5.0, z: 26.0 },
  { atSec: 34.7, type: 'goblin', level: 6, x: -22.5, z: 6.0 },
  { atSec: 34.85, type: 'goblin', level: 6, x: -22.5, z: -2.0 },
  { atSec: 35.0, type: 'goblin', level: 6, x: 22.5, z: 6.0 },
  { atSec: 35.15, type: 'goblin', level: 6, x: 22.5, z: -2.0 },
  { atSec: 35.6, type: 'balloon', level: 6, x: -20.0, z: 14.0 },
  { atSec: 35.8, type: 'balloon', level: 6, x: 20.0, z: 14.0 },
  { atSec: 36.05, type: 'balloon', level: 6, x: 0.0, z: -23.0 },

  { atSec: 37.5, type: 'dragon', level: 5, x: -16.0, z: -20.0 },
  { atSec: 37.85, type: 'dragon', level: 5, x: 16.0, z: -20.0 },
  { atSec: 38.4, type: 'giant', level: 6, x: 0.0, z: -24.0 },
  { atSec: 38.75, type: 'wizard', level: 6, x: -23.0, z: 0.0 },
  { atSec: 39.0, type: 'wizard', level: 6, x: 23.0, z: 0.0 },
  { atSec: 39.6, type: 'dragon', level: 5, x: -11.0, z: 24.0 },
  { atSec: 40.0, type: 'dragon', level: 5, x: 11.0, z: 24.0 },
  { atSec: 40.8, type: 'dragon', level: 5, x: 0.0, z: 25.0 },
];

export function getTrailerChapterAtTime(elapsedSec: number): TrailerChapter {
  const t = Math.max(0, elapsedSec);
  for (let i = TRAILER_CHAPTERS.length - 1; i >= 0; i--) {
    if (t >= TRAILER_CHAPTERS[i].startSec) {
      return TRAILER_CHAPTERS[i];
    }
  }
  return TRAILER_CHAPTERS[0];
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerpVec3(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function pulse(t: number, center: number, halfWidth: number): number {
  const d = Math.abs(t - center);
  if (d >= halfWidth) return 0;
  const x = 1 - d / halfWidth;
  return x * x;
}

export function getTrailerTransitionState(elapsedSec: number): TrailerTransitionState {
  const t = Math.max(0, elapsedSec);

  const openFade = t < 1.35 ? 1 - smoothstep(0, 1.35, t) : 0;
  const teaserCut = pulse(t, 7.0, 0.55) * 0.78;
  const formCut = pulse(t, 17.0, 0.45) * 0.55;
  const victoryCut = pulse(t, 44.0, 0.5) * 0.5;
  const endFade = t >= TRAILER_DURATION_SEC - 0.65 && t <= TRAILER_DURATION_SEC
    ? 0
    : pulse(t, TRAILER_ENDCARD_START_SEC, 0.5) * 0.62;

  const fadeBlack = clamp01(Math.max(openFade, teaserCut, formCut, victoryCut, endFade));

  const battleFlash = pulse(t, TRAILER_BATTLE_START_SEC, 0.55) * 0.65;
  const comingSoonFlash = pulse(t, TRAILER_ENDCARD_START_SEC + 0.12, 0.55) * 0.48;
  const morphFlash =
    pulse(t, 20.4, 0.25) * 0.22 +
    pulse(t, 23.6, 0.25) * 0.22 +
    pulse(t, 26.8, 0.25) * 0.26;
  const goldFlash = clamp01(Math.max(battleFlash, comingSoonFlash, morphFlash));

  let teaserCardOpacity = 0;
  if (t >= 0.6 && t <= 6.8) {
    const fadeIn = smoothstep(0.6, 1.5, t);
    const fadeOut = 1 - smoothstep(5.6, 6.6, t);
    teaserCardOpacity = clamp01(fadeIn * fadeOut);
  }

  const vignette = t >= TRAILER_ENDCARD_START_SEC
    ? 0.62
    : t >= TRAILER_BATTLE_START_SEC
    ? 0.42
    : t < 7.0
    ? 0.48
    : 0.26;

  return { fadeBlack, goldFlash, teaserCardOpacity, vignette };
}

export function getTrailerCameraPose(elapsedSec: number): TrailerCameraPose {
  const t = Math.max(0, elapsedSec);

  if (t < 7.0) {
    const p = smoothstep(0, 7.0, t);
    const angle = -0.85 + p * 0.68;
    const radius = 64 - p * 18;
    const height = 28 - p * 7 + Math.sin(p * Math.PI) * 3;
    return {
      pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
      target: [0, 3.2 - p * 0.8, 0],
      fov: 38 - p * 4,
    };
  }

  if (t < 17.0) {
    if (t < 12.0) {
      const p = smoothstep(7.0, 12.0, t);
      const angle = 0.25 + p * 1.15;
      const radius = 42 - p * 8;
      const height = 22 + Math.sin(p * Math.PI) * 6;
      return {
        pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
        target: [0, 2.4, 0],
        fov: 34 - p * 2,
      };
    }
    const p = smoothstep(12.0, 17.0, t);
    const angle = 1.4 + p * 1.1;
    const radius = 34 + p * 14;
    const height = 23 + p * 12;
    return {
      pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
      target: [0, 1.8, 0],
      fov: 33 + p * 3,
    };
  }

  if (t < 30.0) {
    const p = smoothstep(17.0, 30.0, t);
    const angle = 2.1 + p * 2.4;
    const radius = 44 + Math.sin(p * Math.PI * 2) * 8;
    const height = 46 + Math.sin(p * Math.PI) * 14;
    return {
      pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
      target: [0, 0.8, 0],
      fov: 35,
    };
  }

  if (t < 44.0) {
    if (t < 35.0) {
      const p = smoothstep(30.0, 35.0, t);
      const pos = lerpVec3([-28, 22, 46], [2, 18, 36], p);
      const target = lerpVec3([0, 1.6, 8], [0, 2.0, 2], p);
      return { pos, target, fov: 37 - p * 2 };
    }
    if (t < 40.0) {
      const p = smoothstep(35.0, 40.0, t);
      const startPos: [number, number, number] = [2, 18, 36];
      const midPos: [number, number, number] = [34, 28, 22];
      const endPos: [number, number, number] = [26, 26, -32];
      const pos = p < 0.5 ? lerpVec3(startPos, midPos, p * 2) : lerpVec3(midPos, endPos, (p - 0.5) * 2);
      const target = lerpVec3([0, 2.0, 2], [0, 2.4, -2], p);
      return { pos, target, fov: 35 + Math.sin(p * Math.PI) * 2 };
    }
    const p = smoothstep(40.0, 44.0, t);
    const pos = lerpVec3([26, 26, -32], [-22, 23, 34], p);
    const target = lerpVec3([0, 2.4, -2], [0, 2.2, 0], p);
    return { pos, target, fov: 34 };
  }

  if (t < 51.0) {
    const p = smoothstep(44.0, 51.0, t);
    const angle = -0.7 + p * 1.15;
    const radius = 38 + Math.sin(p * Math.PI) * 5;
    const height = 25 + p * 7;
    return {
      pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
      target: [0, 2.2, 0],
      fov: 33,
    };
  }

  const over = t - 51.0;
  const angle = 0.45 + over * 0.16;
  const radius = Math.min(62, 43 + over * 1.4);
  const height = 32 + Math.sin(over * 0.35) * 3;
  return {
    pos: [Math.cos(angle) * radius, height, Math.sin(angle) * radius],
    target: [0, 2.0, 0],
    fov: 34,
  };
}

function tryPlaceSpec(
  list: PlacedBuilding[],
  type: PlacedBuilding['type'],
  level: number,
  prefX: number,
  prefZ: number
): void {
  const size = BUILDING_DEFS[type].size;
  for (let r = 0; r < 10; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const gx = prefX + dx;
        const gz = prefZ + dz;
        if (canPlaceAt(list, gx, gz, size)) {
          list.push({
            id: nextId('trl'),
            type,
            level,
            gridX: gx,
            gridZ: gz,
            upgradeEndTime: null,
            upgradeTargetLevel: null,
            storedResource: type === 'gold_mine' || type === 'elixir_collector' ? 120 : 0,
            lastCollectTime: 1000,
          });
          return;
        }
      }
    }
  }
}

export function createTrailerShowcaseVillage(
  formationId: WallFormationId = 'kompartemen',
  baseVillage?: VillageState
): VillageState {
  if (baseVillage) {
    return applyWallFormation(baseVillage, formationId, true, 1000, true).state;
  }
  const base = createInitialVillage(1000);
  const o = Math.floor((GRID_SIZE - 24) / 2);
  const buildings: PlacedBuilding[] = [
    {
      id: 'trl_th',
      type: 'town_hall',
      level: 10,
      gridX: 10 + o,
      gridZ: 10 + o,
      upgradeEndTime: null,
      upgradeTargetLevel: null,
      storedResource: 0,
      lastCollectTime: 1000,
    },
  ];

  const desired: Array<[PlacedBuilding['type'], number, number, number]> = [
    ['wizard_tower', 8, 8, 8],
    ['wizard_tower', 8, 13, 8],
    ['mortar', 8, 8, 13],
    ['mortar', 8, 13, 13],
    ['archer_tower', 10, 6, 10],
    ['archer_tower', 10, 15, 10],
    ['archer_tower', 10, 10, 6],
    ['cannon', 10, 10, 15],
    ['cannon', 10, 6, 14],
    ['cannon', 10, 15, 14],
    ['gold_storage', 10, 7, 6],
    ['gold_storage', 10, 14, 6],
    ['elixir_storage', 10, 7, 16],
    ['elixir_storage', 10, 14, 16],
    ['gold_mine', 10, 3, 9],
    ['gold_mine', 10, 18, 9],
    ['gold_mine', 10, 1, 12],
    ['gold_mine', 10, 20, 12],
    ['elixir_collector', 10, 3, 13],
    ['elixir_collector', 10, 18, 13],
    ['elixir_collector', 10, 1, 6],
    ['elixir_collector', 10, 20, 6],
    ['cannon', 10, 4, 11],
    ['cannon', 10, 17, 11],
    ['archer_tower', 10, 10, 2],
    ['archer_tower', 10, 10, 19],
    ['barracks', 10, 3, 5],
    ['army_camp', 10, 17, 5],
    ['laboratory', 9, 17, 17],
    ['builder_hut', 1, 3, 17],
    ['builder_hut', 1, 5, 18],
    ['fountain', 1, 10, 4],
    ['fountain', 1, 10, 21],
    ['cottage', 1, -2, 8],
    ['cottage', 1, -2, 14],
    ['cottage', 1, 23, 8],
    ['cottage', 1, 23, 14],
    ['cottage', 1, 6, -2],
    ['cottage', 1, 15, -2],
    ['cottage', 1, 6, 23],
    ['cottage', 1, 15, 23],
    ['windmill', 1, -5, 11],
    ['windmill', 1, 26, 11],
    ['market_stall', 1, 2, -1],
    ['market_stall', 1, 19, -1],
    ['market_stall', 1, 2, 22],
    ['market_stall', 1, 19, 22],
    ['torch_pillar', 1, 8, 4],
    ['torch_pillar', 1, 13, 4],
    ['torch_pillar', 1, 8, 20],
    ['torch_pillar', 1, 13, 20],
    ['flag', 1, 13, 5],
    ['flag', 1, 7, 5],
    ['pine_tree', 1, -6, 3],
    ['pine_tree', 1, 27, 3],
    ['pine_tree', 1, -6, 19],
    ['pine_tree', 1, 27, 19],
  ];

  for (const [type, level, px, pz] of desired) {
    tryPlaceSpec(buildings, type, level, px + o, pz + o);
  }

  const seeded: VillageState = {
    ...base,
    gold: 250000,
    elixir: 250000,
    trophies: 2450,
    buildings,
    troops: {
      barbarian: 6,
      archer: 5,
      giant: 2,
      goblin: 2,
      wizard: 2,
      healer: 1,
      balloon: 1,
      dragon: 2,
    },
    troopLevels: TROOP_TYPES.reduce((acc, t) => {
      acc[t] = 5;
      return acc;
    }, {} as Record<TroopType, number>),
  };

  return applyWallFormation(seeded, formationId, true, 1000, true).state;
}

export function createTrailerBattleTarget(): EnemyVillageTemplate {
  const showcase = createTrailerShowcaseVillage('kompartemen');
  const buildings: EnemyBuildingSpec[] = showcase.buildings
    .filter((b) => b.type !== 'builder_hut' && b.type !== 'flag' && b.type !== 'fountain')
    .map((b) => ({
      type: b.type,
      level: Math.max(1, Math.min(b.level, b.type === 'town_hall' ? 9 : 6)),
      gridX: b.gridX,
      gridZ: b.gridZ,
    }));

  return {
    id: 'trailer_citadel',
    name: 'Benteng Kaisar Crimson',
    theme: 'royal',
    difficulty: 'Legend',
    thLevel: 9,
    rewardGold: 12500,
    rewardElixir: 12500,
    trophyReward: 38,
    description: 'Benteng kerajaan megah dalam cuplikan aksi KINGDOM CLASH.',
    buildings,
  };
}
