import { BUILDING_DEFS, GRID_SIZE } from './catalog';
import { canPlaceAt, getMaxAllowedCount, getTownHallLevel, nextId } from './rules';
import { BuildingType, PlacedBuilding, VillageState } from './types';

export type WallFormationCategory = 'defense' | 'unique';

export type WallFormationId =
  | 'benteng_th'
  | 'lapis_ganda'
  | 'kompartemen'
  | 'zigzag'
  | 'ring_tiga'
  | 'salib_agung'
  | 'kastil_kembar'
  | 'berlian'
  | 'bintang'
  | 'hati'
  | 'mahkota'
  | 'spiral'
  | 'bunga_lotus'
  | 'perisai_raja';

export interface WallFormationDef {
  id: WallFormationId;
  name: string;
  category: WallFormationCategory;
  shortDesc: string;
  minTH: number;
}

export const WALL_FORMATIONS: WallFormationDef[] = [
  {
    id: 'benteng_th',
    name: 'Benteng TH',
    category: 'defense',
    shortDesc: 'Cincin rapat mengelilingi Town Hall dengan baterai pertahanan di 4 sisi.',
    minTH: 1,
  },
  {
    id: 'lapis_ganda',
    name: 'Lapis Ganda',
    category: 'defense',
    shortDesc: 'Dua lapis benteng dengan dua ring pertahanan & gudang di tiap koridor.',
    minTH: 1,
  },
  {
    id: 'kompartemen',
    name: 'Kompartemen',
    category: 'defense',
    shortDesc: 'Sekat kamar silang dengan pertahanan & gudang masuk ke tiap kompartemen.',
    minTH: 1,
  },
  {
    id: 'zigzag',
    name: 'Bastion Zig-Zag',
    category: 'defense',
    shortDesc: 'Tembok bergerigi dengan jebakan & menara mengisi kantong bastion.',
    minTH: 1,
  },
  {
    id: 'ring_tiga',
    name: 'Ring Tiga Lapis',
    category: 'defense',
    shortDesc: 'Benteng 3 cincin konsentris luas untuk map 44×44 dengan lapisan meriam penuh.',
    minTH: 3,
  },
  {
    id: 'salib_agung',
    name: 'Salib Agung',
    category: 'defense',
    shortDesc: 'Benteng salib 4 sayap lebar melindungi gudang & pertahanan di tiap arah mata angin.',
    minTH: 2,
  },
  {
    id: 'kastil_kembar',
    name: 'Kastil Kembar',
    category: 'defense',
    shortDesc: 'Dua menara benteng kembar mengapit ruang Town Hall di tengah pulau.',
    minTH: 4,
  },
  {
    id: 'berlian',
    name: 'Berlian',
    category: 'unique',
    shortDesc: 'Formasi wajik simetris dengan seluruh bangunan mengikuti sisi wajik.',
    minTH: 1,
  },
  {
    id: 'bintang',
    name: 'Bintang',
    category: 'unique',
    shortDesc: 'Empat ujung bintang tajam dengan bangunan mengisi teluk & lengan bintang.',
    minTH: 1,
  },
  {
    id: 'hati',
    name: 'Hati',
    category: 'unique',
    shortDesc: 'Susunan pagar berbentuk hati dengan bangunan tertata mengikuti lengkungnya.',
    minTH: 1,
  },
  {
    id: 'mahkota',
    name: 'Mahkota Raja',
    category: 'unique',
    shortDesc: 'Siluet mahkota kerajaan dengan pertahanan di puncak & barisan bangunan di dasar.',
    minTH: 1,
  },
  {
    id: 'spiral',
    name: 'Spiral Labirin',
    category: 'unique',
    shortDesc: 'Lorong spiral lebar dengan pertahanan & jebakan berbaris di dalam jalur.',
    minTH: 1,
  },
  {
    id: 'bunga_lotus',
    name: 'Bunga Teratai',
    category: 'unique',
    shortDesc: 'Siluet 8 kelopak teratai mekar simetris memanfaatkan luas map 44×44.',
    minTH: 3,
  },
  {
    id: 'perisai_raja',
    name: 'Perisai Kerajaan',
    category: 'unique',
    shortDesc: 'Lambang perisai ksatria agung melindungi inti desa dan baterai depan.',
    minTH: 2,
  },
];

export interface GridCell {
  gx: number;
  gz: number;
}

export interface WallFormationPreview {
  formation: WallFormationDef;
  thLevel: number;
  maxAllowed: number;
  targetCells: GridCell[];
  previewBuildings: PlacedBuilding[];
  existingWalls: number;
  reusedWalls: number;
  newWallsToBuy: number;
  costGold: number;
  missingSlots: number;
  canAffordAll: boolean;
}

function key(gx: number, gz: number): string {
  return `${gx},${gz}`;
}

export function getNonWallOccupiedKeys(buildings: PlacedBuilding[]): Set<string> {
  const occupied = new Set<string>();
  for (const b of buildings) {
    if (b.type === 'wall') continue;
    const size = BUILDING_DEFS[b.type].size;
    for (let dx = 0; dx < size; dx++) {
      for (let dz = 0; dz < size; dz++) {
        occupied.add(key(b.gridX + dx, b.gridZ + dz));
      }
    }
  }
  return occupied;
}

function pushRectRing(out: GridCell[], x1: number, z1: number, x2: number, z2: number): void {
  for (let x = x1; x <= x2; x++) {
    out.push({ gx: x, gz: z1 });
    out.push({ gx: x, gz: z2 });
  }
  for (let z = z1 + 1; z < z2; z++) {
    out.push({ gx: x1, gz: z });
    out.push({ gx: x2, gz: z });
  }
}

function pushLine(out: GridCell[], x1: number, z1: number, x2: number, z2: number): void {
  let x = x1;
  let z = z1;
  const dx = Math.abs(x2 - x1);
  const dz = Math.abs(z2 - z1);
  const sx = x1 < x2 ? 1 : -1;
  const sz = z1 < z2 ? 1 : -1;
  let err = dx - dz;
  while (true) {
    out.push({ gx: x, gz: z });
    if (x === x2 && z === z2) break;
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      z += sz;
    }
  }
}

function pushClosedPolygon(out: GridCell[], pts: GridCell[]): void {
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    pushLine(out, a.gx, a.gz, b.gx, b.gz);
  }
}

function buildCandidates(
  formationId: WallFormationId,
  cx: number,
  cz: number,
  thLevel: number,
  maxWalls: number
): GridCell[] {
  const raw: GridCell[] = [];
  // Inner TH occupies [cx-1 .. cx+1] x [cz-1 .. cz+1]

  if (formationId === 'benteng_th') {
    pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    if (maxWalls >= 20 && thLevel === 1) {
      raw.push(
        { gx: cx - 3, gz: cz - 3 },
        { gx: cx + 3, gz: cz - 3 },
        { gx: cx - 3, gz: cz + 3 },
        { gx: cx + 3, gz: cz + 3 }
      );
    }
    if (thLevel >= 2) {
      const r = thLevel >= 7 ? 6 : 5;
      pushRectRing(raw, cx - r, cz - r, cx + r, cz + r);
    }
    if (thLevel >= 6) {
      pushRectRing(raw, cx - 9, cz - 9, cx + 9, cz + 9);
    }
    if (thLevel >= 9) {
      pushRectRing(raw, cx - 12, cz - 12, cx + 12, cz + 12);
    }
  } else if (formationId === 'lapis_ganda') {
    if (thLevel === 1) {
      // Wide inner ring around TH + 4 double-front shields
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
      raw.push(
        { gx: cx, gz: cz - 3 },
        { gx: cx, gz: cz + 3 },
        { gx: cx - 3, gz: cz },
        { gx: cx + 3, gz: cz }
      );
    } else if (thLevel <= 3) {
      // r=4 gives a 2-tile wide inner ward around TH (32 walls <= 50/75)
      pushRectRing(raw, cx - 4, cz - 4, cx + 4, cz + 4);
    } else if (thLevel <= 5) {
      // r=3 + r=6 = 72 walls (100% closed double ring within TH4-5 wall cap!)
      pushRectRing(raw, cx - 3, cz - 3, cx + 3, cz + 3);
      pushRectRing(raw, cx - 6, cz - 6, cx + 6, cz + 6);
    } else {
      // TH6+ (150-250 walls on 44x44): expansive concentric fortress rings
      pushRectRing(raw, cx - 4, cz - 4, cx + 4, cz + 4);
      pushRectRing(raw, cx - 8, cz - 8, cx + 8, cz + 8);
      if (thLevel >= 9) {
        pushRectRing(raw, cx - 12, cz - 12, cx + 12, cz + 12);
      }
    }
  } else if (formationId === 'kompartemen') {
    if (thLevel === 1) {
      // Cross dividers splitting the 4 quadrants around TH even at 25 walls
      for (let d = 2; d <= 5; d++) {
        raw.push({ gx: cx, gz: cz - d });
        raw.push({ gx: cx, gz: cz + d });
        raw.push({ gx: cx - d, gz: cz });
        raw.push({ gx: cx + d, gz: cz });
      }
      raw.push(
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 4, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 4 },
        { gx: cx + 4, gz: cz + 4 }
      );
    } else {
      const arm = thLevel >= 8 ? 10 : thLevel >= 5 ? 7 : 5;
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
      for (let d = 3; d <= arm; d++) {
        raw.push({ gx: cx, gz: cz - d });
        raw.push({ gx: cx, gz: cz + d });
        raw.push({ gx: cx - d, gz: cz });
        raw.push({ gx: cx + d, gz: cz });
      }
      pushRectRing(raw, cx - arm, cz - arm, cx + arm, cz + arm);
      if (thLevel >= 7) {
        pushRectRing(raw, cx - 12, cz - 12, cx + 12, cz + 12);
      }
    }
  } else if (formationId === 'zigzag') {
    if (thLevel === 1) {
      // Serrated N/S/W/E shields around TH
      for (let i = -3; i <= 3; i++) {
        const bump = Math.abs(i) % 2 === 0 ? 0 : 1;
        raw.push({ gx: cx + i, gz: cz - 2 - bump });
        raw.push({ gx: cx + i, gz: cz + 2 + bump });
      }
      raw.push(
        { gx: cx - 3, gz: cz - 1 },
        { gx: cx - 4, gz: cz },
        { gx: cx - 3, gz: cz + 1 },
        { gx: cx + 3, gz: cz - 1 },
        { gx: cx + 4, gz: cz },
        { gx: cx + 3, gz: cz + 1 }
      );
    } else {
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
      const layers = thLevel >= 7 ? [5, 8] : [5];
      for (const r of layers) {
        for (let i = -r; i <= r; i++) {
          const bump = Math.abs(i) % 2 === 0 ? 0 : 1;
          raw.push({ gx: cx + i, gz: cz - r - bump });
          raw.push({ gx: cx + i, gz: cz + r + bump });
          raw.push({ gx: cx - r - bump, gz: cz + i });
          raw.push({ gx: cx + r + bump, gz: cz + i });
        }
      }
    }
  } else if (formationId === 'berlian') {
    const radii =
      thLevel >= 7 ? [3, 8, 10] : thLevel >= 3 ? [3, 8] : thLevel >= 2 ? [4, 7] : [4];
    for (const r of radii) {
      pushClosedPolygon(raw, [
        { gx: cx, gz: cz - r },
        { gx: cx + r, gz: cz },
        { gx: cx, gz: cz + r },
        { gx: cx - r, gz: cz },
      ]);
    }
    if (thLevel === 1) {
      raw.push(
        { gx: cx, gz: cz - 5 },
        { gx: cx + 5, gz: cz },
        { gx: cx, gz: cz + 5 },
        { gx: cx - 5, gz: cz }
      );
    }
  } else if (formationId === 'bintang') {
    const tip = thLevel >= 7 ? 9 : thLevel >= 4 ? 8 : thLevel >= 2 ? 6 : 5;
    const inner = thLevel >= 4 ? 3 : 2;
    const pts: GridCell[] = [
      { gx: cx, gz: cz - tip },
      { gx: cx + inner, gz: cz - inner },
      { gx: cx + tip, gz: cz },
      { gx: cx + inner, gz: cz + inner },
      { gx: cx, gz: cz + tip },
      { gx: cx - inner, gz: cz + inner },
      { gx: cx - tip, gz: cz },
      { gx: cx - inner, gz: cz - inner },
    ];
    pushClosedPolygon(raw, pts);
    if (thLevel >= 5) {
      // Inner diamond around TH leaving wide bays in all 4 star rays
      pushClosedPolygon(raw, [
        { gx: cx, gz: cz - 3 },
        { gx: cx + 3, gz: cz },
        { gx: cx, gz: cz + 3 },
        { gx: cx - 3, gz: cz },
      ]);
    }
    if (thLevel >= 8) {
      // Secondary corner chevrons framing the 4 star bays
      const b = tip - 1;
      pushLine(raw, cx - b, cz - b + 2, cx - b, cz - b);
      pushLine(raw, cx - b, cz - b, cx - b + 2, cz - b);
      pushLine(raw, cx + b, cz - b + 2, cx + b, cz - b);
      pushLine(raw, cx + b, cz - b, cx + b - 2, cz - b);
      pushLine(raw, cx - b, cz + b - 2, cx - b, cz + b);
      pushLine(raw, cx - b, cz + b, cx - b + 2, cz + b);
      pushLine(raw, cx + b, cz + b - 2, cx + b, cz + b);
      pushLine(raw, cx + b, cz + b, cx + b - 2, cz + b);
    }
  } else if (formationId === 'hati') {
    const scale = thLevel >= 7 ? 8.4 : thLevel >= 4 ? 7.2 : thLevel >= 2 ? 5.6 : 4.2;
    const steps = thLevel >= 4 ? 48 : 28;
    const pts: GridCell[] = [];
    for (let i = 0; i < steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hz = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
      pts.push({
        gx: Math.round(cx + (hx / 16) * scale),
        gz: Math.round(cz + (hz / 15) * scale),
      });
    }
    pushClosedPolygon(raw, pts);
    if (thLevel >= 6) {
      const innerScale = scale - 2.9;
      const innerPts: GridCell[] = [];
      for (let i = 0; i < 36; i++) {
        const t = (i / 36) * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hz = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        innerPts.push({
          gx: Math.round(cx + (hx / 16) * innerScale),
          gz: Math.round(cz + (hz / 15) * innerScale),
        });
      }
      pushClosedPolygon(raw, innerPts);
    }
  } else if (formationId === 'mahkota') {
    const halfW = thLevel >= 7 ? 8 : thLevel >= 4 ? 6 : thLevel >= 2 ? 5 : 3;
    const bot = cz + (thLevel >= 4 ? 5 : thLevel >= 2 ? 4 : 2);
    const valley = cz - 2;
    const spire = cz - (thLevel >= 7 ? 8 : thLevel >= 4 ? 6 : thLevel >= 2 ? 5 : 4);
    const pts: GridCell[] = [
      { gx: cx - halfW, gz: bot },
      { gx: cx + halfW, gz: bot },
      { gx: cx + halfW, gz: spire },
      { gx: cx + Math.round(halfW / 2), gz: valley },
      { gx: cx, gz: spire - 1 },
      { gx: cx - Math.round(halfW / 2), gz: valley },
      { gx: cx - halfW, gz: spire },
    ];
    pushClosedPolygon(raw, pts);
    if (thLevel >= 4) {
      // Royal lower band separating vault from lower bastion
      pushLine(raw, cx - halfW + 1, bot - 3, cx + halfW - 1, bot - 3);
    }
    if (thLevel >= 8) {
      // Crown jewels / inner throne shield
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    }
  } else if (formationId === 'spiral') {
    // 2-tile-wide corridors at r = 2, 5, 8 so 2x2 defenses and storages sit INSIDE the spiral!
    const maxR = thLevel >= 6 ? 8 : thLevel >= 2 ? 5 : 3;
    if (thLevel === 1) {
      pushLine(raw, cx - 2, cz - 2, cx + 2, cz - 2);
      pushLine(raw, cx + 2, cz - 2, cx + 2, cz + 2);
      pushLine(raw, cx + 2, cz + 2, cx - 3, cz + 2);
      pushLine(raw, cx - 3, cz + 2, cx - 3, cz - 4);
      pushLine(raw, cx - 3, cz - 4, cx + 3, cz - 4);
    } else {
      let r = 2;
      while (r <= maxR && raw.length < maxWalls + 24) {
        pushLine(raw, cx - r, cz - r, cx + r, cz - r);
        pushLine(raw, cx + r, cz - r, cx + r, cz + r);
        pushLine(raw, cx + r, cz + r, cx - r - 2, cz + r);
        if (r + 3 <= maxR) {
          pushLine(raw, cx - r - 2, cz + r, cx - r - 2, cz - r - 3);
          pushLine(raw, cx - r - 2, cz - r - 3, cx - r + 1, cz - r - 3);
        } else {
          pushLine(raw, cx - r - 2, cz + r, cx - r - 2, cz - r);
        }
        r += 3;
      }
    }
  } else if (formationId === 'ring_tiga') {
    const r1 = 3;
    const r2 = thLevel >= 5 ? 7 : 6;
    const r3 = thLevel >= 8 ? 11 : thLevel >= 5 ? 10 : 8;
    pushRectRing(raw, cx - r1, cz - r1, cx + r1, cz + r1);
    if (thLevel >= 2) pushRectRing(raw, cx - r2, cz - r2, cx + r2, cz + r2);
    if (thLevel >= 4) pushRectRing(raw, cx - r3, cz - r3, cx + r3, cz + r3);
    if (thLevel >= 7) {
      // Cardinal bastion gates connecting ring 2 to ring 3
      for (let d = r2 + 1; d < r3; d++) {
        raw.push({ gx: cx, gz: cz - d }, { gx: cx, gz: cz + d }, { gx: cx - d, gz: cz }, { gx: cx + d, gz: cz });
      }
    }
  } else if (formationId === 'salib_agung') {
    const armLen = thLevel >= 8 ? 11 : thLevel >= 5 ? 9 : thLevel >= 2 ? 7 : 5;
    const armHalf = thLevel >= 6 ? 4 : 3;
    const pts: GridCell[] = [
      { gx: cx - armHalf, gz: cz - armLen },
      { gx: cx + armHalf, gz: cz - armLen },
      { gx: cx + armHalf, gz: cz - armHalf },
      { gx: cx + armLen, gz: cz - armHalf },
      { gx: cx + armLen, gz: cz + armHalf },
      { gx: cx + armHalf, gz: cz + armHalf },
      { gx: cx + armHalf, gz: cz + armLen },
      { gx: cx - armHalf, gz: cz + armLen },
      { gx: cx - armHalf, gz: cz + armHalf },
      { gx: cx - armLen, gz: cz + armHalf },
      { gx: cx - armLen, gz: cz - armHalf },
      { gx: cx - armHalf, gz: cz - armHalf },
    ];
    pushClosedPolygon(raw, pts);
    if (thLevel >= 3) {
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    }
    if (thLevel >= 7) {
      // Inner dividers isolating each wing
      pushLine(raw, cx - armHalf + 1, cz - armHalf - 3, cx + armHalf - 1, cz - armHalf - 3);
      pushLine(raw, cx - armHalf + 1, cz + armHalf + 3, cx + armHalf - 1, cz + armHalf + 3);
    }
  } else if (formationId === 'kastil_kembar') {
    // Central TH vault flanked by Twin Keeps (West & East citadels)
    const spanX = thLevel >= 7 ? 11 : thLevel >= 4 ? 9 : 7;
    const h = thLevel >= 7 ? 7 : thLevel >= 4 ? 5 : 4;
    pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    if (thLevel >= 2) {
      pushRectRing(raw, cx - spanX, cz - h, cx - 3, cz + h);
      pushRectRing(raw, cx + 3, cz - h, cx + spanX, cz + h);
    }
    if (thLevel >= 6) {
      // Upper and lower curtain walls linking the twin keeps
      pushLine(raw, cx - spanX, cz - h - 3, cx + spanX, cz - h - 3);
      pushLine(raw, cx - spanX, cz + h + 3, cx + spanX, cz + h + 3);
    }
  } else if (formationId === 'bunga_lotus') {
    // 8-petal blooming lotus silhouette scaled cleanly to TH & 44x44 map
    const baseR = thLevel >= 8 ? 8.8 : thLevel >= 5 ? 7.2 : thLevel >= 3 ? 5.8 : 4.4;
    const amp = thLevel >= 6 ? 2.8 : 1.9;
    const steps = thLevel >= 5 ? 56 : 36;
    const pts: GridCell[] = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = baseR + Math.cos(a * 8) * amp;
      pts.push({
        gx: Math.round(cx + Math.cos(a) * r),
        gz: Math.round(cz + Math.sin(a) * r),
      });
    }
    pushClosedPolygon(raw, pts);
    if (thLevel >= 5) {
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    }
  } else if (formationId === 'perisai_raja') {
    // Heraldic royal kite shield enclosing TH + upper battlements + pointed southern prow
    const halfW = thLevel >= 8 ? 9 : thLevel >= 5 ? 7 : thLevel >= 2 ? 5 : 4;
    const topZ = cz - (thLevel >= 7 ? 8 : thLevel >= 4 ? 6 : 4);
    const midZ = cz + 2;
    const tipZ = cz + (thLevel >= 8 ? 11 : thLevel >= 5 ? 9 : thLevel >= 2 ? 7 : 5);
    const pts: GridCell[] = [
      { gx: cx - halfW, gz: topZ },
      { gx: cx, gz: topZ - 1 },
      { gx: cx + halfW, gz: topZ },
      { gx: cx + halfW, gz: midZ },
      { gx: cx + Math.round(halfW * 0.55), gz: Math.round((midZ + tipZ) / 2) },
      { gx: cx, gz: tipZ },
      { gx: cx - Math.round(halfW * 0.55), gz: Math.round((midZ + tipZ) / 2) },
      { gx: cx - halfW, gz: midZ },
    ];
    pushClosedPolygon(raw, pts);
    if (thLevel >= 4) {
      pushRectRing(raw, cx - 2, cz - 2, cx + 2, cz + 2);
    }
    if (thLevel >= 7) {
      // Inner chevron divider across shield mid-band
      pushLine(raw, cx - halfW + 1, midZ, cx + halfW - 1, midZ);
    }
  }

  return raw;
}

export function generateWallFormationCells(
  formationId: WallFormationId,
  thCenterX: number,
  thCenterZ: number,
  thLevel: number,
  maxWalls: number,
  occupiedKeys: Set<string>
): GridCell[] {
  const candidates = buildCandidates(formationId, thCenterX, thCenterZ, thLevel, maxWalls);
  const seen = new Set<string>();
  const valid: GridCell[] = [];

  for (const c of candidates) {
    if (valid.length >= maxWalls) break;
    if (c.gx < 1 || c.gz < 1 || c.gx >= GRID_SIZE - 1 || c.gz >= GRID_SIZE - 1) continue;
    const k = key(c.gx, c.gz);
    if (seen.has(k) || occupiedKeys.has(k)) continue;
    seen.add(k);
    valid.push(c);
  }
  return valid;
}

type PlacementRole = 'defense' | 'storage' | 'resource' | 'army' | 'trap' | 'decor';

function getBuildingRole(type: BuildingType): PlacementRole {
  if (type === 'cannon' || type === 'archer_tower' || type === 'mortar' || type === 'wizard_tower') {
    return 'defense';
  }
  if (type === 'gold_storage' || type === 'elixir_storage') return 'storage';
  if (type === 'gold_mine' || type === 'elixir_collector') return 'resource';
  if (type === 'barracks' || type === 'army_camp' || type === 'laboratory' || type === 'builder_hut') {
    return 'army';
  }
  if (type === 'bomb' || type === 'spring_trap') return 'trap';
  return 'decor';
}

interface WallTopology {
  outside: boolean[][];
  wallDist: number[][];
  wallSet: Set<string>;
}

function computeWallTopology(walls: GridCell[]): WallTopology {
  const wallSet = new Set<string>();
  const outside: boolean[][] = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(false));
  const wallDist: number[][] = Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(99));

  for (const w of walls) {
    wallSet.add(key(w.gx, w.gz));
  }

  // BFS from map border to identify every cell reachable from outside without crossing a wall
  const queue: GridCell[] = [];
  for (let i = 0; i < GRID_SIZE; i++) {
    const edges = [
      { gx: i, gz: 0 },
      { gx: i, gz: GRID_SIZE - 1 },
      { gx: 0, gz: i },
      { gx: GRID_SIZE - 1, gz: i },
    ];
    for (const e of edges) {
      if (!outside[e.gx][e.gz] && !wallSet.has(key(e.gx, e.gz))) {
        outside[e.gx][e.gz] = true;
        queue.push(e);
      }
    }
  }

  let head = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  while (head < queue.length) {
    const cur = queue[head++];
    for (const [dx, dz] of dirs) {
      const nx = cur.gx + dx;
      const nz = cur.gz + dz;
      if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
      if (outside[nx][nz] || wallSet.has(key(nx, nz))) continue;
      outside[nx][nz] = true;
      queue.push({ gx: nx, gz: nz });
    }
  }

  // Fast O(GRID_SIZE^2) multi-source BFS distance from nearest wall tile (50-100x faster on 44x44!)
  if (walls.length === 0) {
    const center = Math.floor((GRID_SIZE - 3) / 2) + 1;
    for (let x = 0; x < GRID_SIZE; x++) {
      for (let z = 0; z < GRID_SIZE; z++) {
        wallDist[x][z] = Math.hypot(x - center, z - center);
      }
    }
  } else {
    const distQueue: GridCell[] = [];
    for (const w of walls) {
      if (w.gx >= 0 && w.gx < GRID_SIZE && w.gz >= 0 && w.gz < GRID_SIZE) {
        if (wallDist[w.gx][w.gz] !== 0) {
          wallDist[w.gx][w.gz] = 0;
          distQueue.push({ gx: w.gx, gz: w.gz });
        }
      }
    }
    let dHead = 0;
    while (dHead < distQueue.length) {
      const cur = distQueue[dHead++];
      const nextD = wallDist[cur.gx][cur.gz] + 1;
      for (const [dx, dz] of dirs) {
        const nx = cur.gx + dx;
        const nz = cur.gz + dz;
        if (nx < 0 || nz < 0 || nx >= GRID_SIZE || nz >= GRID_SIZE) continue;
        if (nextD < wallDist[nx][nz]) {
          wallDist[nx][nz] = nextD;
          distQueue.push({ gx: nx, gz: nz });
        }
      }
    }
  }

  return { outside, wallDist, wallSet };
}

function getPreferredAnchors(
  formationId: WallFormationId,
  cx: number,
  cz: number,
  thLevel: number
): Record<PlacementRole, GridCell[]> {
  if (formationId === 'kompartemen') {
    const arm = thLevel >= 8 ? 8 : thLevel >= 4 ? 6 : 5;
    const inner = arm >= 6 ? 5 : 4;
    return {
      // One defense + one storage/defense tucked cleanly inside each of the 4 compartments!
      defense: [
        { gx: cx - inner, gz: cz - inner },
        { gx: cx + inner - 1, gz: cz - inner },
        { gx: cx - inner, gz: cz + inner - 1 },
        { gx: cx + inner - 1, gz: cz + inner - 1 },
        { gx: cx - 3, gz: cz - inner },
        { gx: cx + 2, gz: cz - inner },
        { gx: cx - 3, gz: cz + inner - 1 },
        { gx: cx + 2, gz: cz + inner - 1 },
      ],
      storage: [
        { gx: cx - inner, gz: cz - 3 },
        { gx: cx + inner - 1, gz: cz - 3 },
        { gx: cx - inner, gz: cz + 2 },
        { gx: cx + inner - 1, gz: cz + 2 },
      ],
      resource: [
        { gx: cx - arm - 3, gz: cz - 3 },
        { gx: cx + arm + 1, gz: cz - 3 },
        { gx: cx - arm - 3, gz: cz + 1 },
        { gx: cx + arm + 1, gz: cz + 1 },
        { gx: cx - 3, gz: cz - arm - 3 },
        { gx: cx + 1, gz: cz - arm - 3 },
      ],
      army: [
        { gx: cx - 4, gz: cz + arm + 1 },
        { gx: cx + 2, gz: cz + arm + 1 },
        { gx: cx - 4, gz: cz - arm - 3 },
        { gx: cx + 2, gz: cz - arm - 3 },
      ],
      trap: [
        { gx: cx - arm - 1, gz: cz - 1 },
        { gx: cx + arm + 1, gz: cz + 1 },
        { gx: cx - 1, gz: cz - arm - 1 },
        { gx: cx + 1, gz: cz + arm + 1 },
      ],
      decor: [
        { gx: cx - arm - 2, gz: cz - arm - 2 },
        { gx: cx + arm + 2, gz: cz - arm - 2 },
        { gx: cx - arm - 2, gz: cz + arm + 2 },
        { gx: cx + arm + 2, gz: cz + arm + 2 },
      ],
    };
  }

  if (formationId === 'lapis_ganda') {
    if (thLevel >= 4 && thLevel <= 5) {
      // Ward between r=3 and r=6 spans [cx-5..cx-4] and [cx+4..cx+5]
      return {
        defense: [
          { gx: cx - 5, gz: cz - 1 },
          { gx: cx + 4, gz: cz - 1 },
          { gx: cx - 1, gz: cz - 5 },
          { gx: cx - 1, gz: cz + 4 },
          { gx: cx - 5, gz: cz - 5 },
          { gx: cx + 4, gz: cz - 5 },
          { gx: cx - 5, gz: cz + 4 },
          { gx: cx + 4, gz: cz + 4 },
        ],
        storage: [
          { gx: cx - 5, gz: cz - 3 },
          { gx: cx + 4, gz: cz - 3 },
          { gx: cx - 5, gz: cz + 2 },
          { gx: cx + 4, gz: cz + 2 },
        ],
        resource: [
          { gx: cx - 8, gz: cz - 3 },
          { gx: cx + 7, gz: cz - 3 },
          { gx: cx - 8, gz: cz + 1 },
          { gx: cx + 7, gz: cz + 1 },
        ],
        army: [
          { gx: cx - 4, gz: cz + 7 },
          { gx: cx + 2, gz: cz + 7 },
          { gx: cx - 4, gz: cz - 9 },
          { gx: cx + 2, gz: cz - 9 },
        ],
        trap: [
          { gx: cx, gz: cz - 7 },
          { gx: cx, gz: cz + 7 },
          { gx: cx - 7, gz: cz },
          { gx: cx + 7, gz: cz },
        ],
        decor: [],
      };
    }
    // TH6+ Inner courtyard: [cx-3..cx+3] around TH, Outer courtyard: [cx-6..cx+6]
    return {
      defense: [
        { gx: cx - 3, gz: cz - 3 },
        { gx: cx + 2, gz: cz - 3 },
        { gx: cx - 3, gz: cz + 2 },
        { gx: cx + 2, gz: cz + 2 },
        { gx: cx - 6, gz: cz - 1 },
        { gx: cx + 5, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 6 },
        { gx: cx - 1, gz: cz + 5 },
      ],
      storage: [
        { gx: cx - 6, gz: cz - 4 },
        { gx: cx + 5, gz: cz - 4 },
        { gx: cx - 6, gz: cz + 3 },
        { gx: cx + 5, gz: cz + 3 },
      ],
      resource: [
        { gx: cx - 9, gz: cz - 3 },
        { gx: cx + 8, gz: cz - 3 },
        { gx: cx - 9, gz: cz + 1 },
        { gx: cx + 8, gz: cz + 1 },
      ],
      army: [
        { gx: cx - 4, gz: cz + 8 },
        { gx: cx + 2, gz: cz + 8 },
        { gx: cx - 4, gz: cz - 10 },
        { gx: cx + 2, gz: cz - 10 },
      ],
      trap: [
        { gx: cx, gz: cz - 5 },
        { gx: cx, gz: cz + 5 },
        { gx: cx - 5, gz: cz },
        { gx: cx + 5, gz: cz },
      ],
      decor: [],
    };
  }

  if (formationId === 'benteng_th') {
    // Single dense inner fortress ring [cx-4..cx+4] around TH
    return {
      defense: [
        { gx: cx - 4, gz: cz - 1 },
        { gx: cx + 3, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 4 },
        { gx: cx - 1, gz: cz + 3 },
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 3, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 3 },
        { gx: cx + 3, gz: cz + 3 },
      ],
      storage: [
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 3, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 3 },
        { gx: cx + 3, gz: cz + 3 },
      ],
      resource: [
        { gx: cx - 7, gz: cz - 3 },
        { gx: cx + 6, gz: cz - 3 },
        { gx: cx - 7, gz: cz + 1 },
        { gx: cx + 6, gz: cz + 1 },
      ],
      army: [
        { gx: cx - 4, gz: cz + 6 },
        { gx: cx + 2, gz: cz + 6 },
        { gx: cx - 4, gz: cz - 8 },
        { gx: cx + 2, gz: cz - 8 },
      ],
      trap: [
        { gx: cx, gz: cz - 6 },
        { gx: cx, gz: cz + 6 },
        { gx: cx - 6, gz: cz },
        { gx: cx + 6, gz: cz },
      ],
      decor: [],
    };
  }

  if (formationId === 'zigzag') {
    return {
      defense: [
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 3, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 3 },
        { gx: cx + 3, gz: cz + 3 },
        { gx: cx - 4, gz: cz - 1 },
        { gx: cx + 3, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 4 },
        { gx: cx - 1, gz: cz + 3 },
      ],
      storage: [
        { gx: cx - 7, gz: cz - 1 },
        { gx: cx + 6, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 7 },
        { gx: cx - 1, gz: cz + 6 },
      ],
      resource: [],
      army: [],
      trap: [
        { gx: cx - 2, gz: cz - 6 },
        { gx: cx + 2, gz: cz - 6 },
        { gx: cx - 2, gz: cz + 6 },
        { gx: cx + 2, gz: cz + 6 },
      ],
      decor: [],
    };
  }

  if (formationId === 'berlian') {
    // 4 diagonal diamond faces + 4 diamond tips inside r=8
    return {
      defense: [
        { gx: cx - 4, gz: cz - 3 },
        { gx: cx + 2, gz: cz - 3 },
        { gx: cx - 4, gz: cz + 1 },
        { gx: cx + 2, gz: cz + 1 },
        { gx: cx - 1, gz: cz - 6 },
        { gx: cx - 1, gz: cz + 4 },
        { gx: cx - 6, gz: cz - 1 },
        { gx: cx + 4, gz: cz - 1 },
      ],
      storage: [
        { gx: cx - 3, gz: cz - 4 },
        { gx: cx + 1, gz: cz - 4 },
        { gx: cx - 3, gz: cz + 2 },
        { gx: cx + 1, gz: cz + 2 },
      ],
      resource: [
        { gx: cx - 6, gz: cz - 6 },
        { gx: cx + 5, gz: cz - 6 },
        { gx: cx - 6, gz: cz + 5 },
        { gx: cx + 5, gz: cz + 5 },
      ],
      army: [
        { gx: cx - 7, gz: cz - 5 },
        { gx: cx + 5, gz: cz - 5 },
        { gx: cx - 7, gz: cz + 3 },
        { gx: cx + 5, gz: cz + 3 },
      ],
      trap: [
        { gx: cx - 5, gz: cz - 5 },
        { gx: cx + 5, gz: cz - 5 },
        { gx: cx - 5, gz: cz + 5 },
        { gx: cx + 5, gz: cz + 5 },
      ],
      decor: [],
    };
  }

  if (formationId === 'bintang') {
    // Defenses inside the 4 cardinal star arms, storages/economy nestled in the 4 diagonal star bays!
    return {
      defense: [
        { gx: cx - 1, gz: cz - 5 },
        { gx: cx - 1, gz: cz + 4 },
        { gx: cx - 5, gz: cz - 1 },
        { gx: cx + 4, gz: cz - 1 },
        { gx: cx - 5, gz: cz - 5 },
        { gx: cx + 4, gz: cz - 5 },
        { gx: cx - 5, gz: cz + 4 },
        { gx: cx + 4, gz: cz + 4 },
      ],
      storage: [
        { gx: cx - 5, gz: cz - 4 },
        { gx: cx + 4, gz: cz - 4 },
        { gx: cx - 5, gz: cz + 3 },
        { gx: cx + 4, gz: cz + 3 },
      ],
      resource: [
        { gx: cx - 7, gz: cz - 5 },
        { gx: cx + 6, gz: cz - 5 },
        { gx: cx - 7, gz: cz + 4 },
        { gx: cx + 6, gz: cz + 4 },
      ],
      army: [
        { gx: cx - 7, gz: cz - 7 },
        { gx: cx + 5, gz: cz - 7 },
        { gx: cx - 7, gz: cz + 5 },
        { gx: cx + 5, gz: cz + 5 },
      ],
      trap: [
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 4, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 4 },
        { gx: cx + 4, gz: cz + 4 },
      ],
      decor: [],
    };
  }

  if (formationId === 'hati') {
    // Defenses & storages inside the left lobe, right lobe, and tapered lower heart tip!
    return {
      defense: [
        { gx: cx - 4, gz: cz - 3 },
        { gx: cx + 2, gz: cz - 3 },
        { gx: cx - 1, gz: cz + 3 },
        { gx: cx - 5, gz: cz - 1 },
        { gx: cx + 3, gz: cz - 1 },
        { gx: cx - 3, gz: cz + 2 },
        { gx: cx + 1, gz: cz + 2 },
      ],
      storage: [
        { gx: cx - 4, gz: cz + 1 },
        { gx: cx + 2, gz: cz + 1 },
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 2, gz: cz - 4 },
      ],
      resource: [],
      army: [],
      trap: [
        { gx: cx, gz: cz + 6 },
        { gx: cx, gz: cz - 3 },
        { gx: cx - 5, gz: cz - 5 },
        { gx: cx + 5, gz: cz - 5 },
      ],
      decor: [],
    };
  }

  if (formationId === 'mahkota') {
    // Defenses in the 3 crown spire bays + lower royal vault; army camps form a royal front plaza
    return {
      defense: [
        { gx: cx - 5, gz: cz - 3 },
        { gx: cx + 3, gz: cz - 3 },
        { gx: cx - 1, gz: cz - 5 },
        { gx: cx - 4, gz: cz + 2 },
        { gx: cx + 2, gz: cz + 2 },
        { gx: cx - 5, gz: cz },
        { gx: cx + 3, gz: cz },
      ],
      storage: [
        { gx: cx - 3, gz: cz - 1 },
        { gx: cx + 2, gz: cz - 1 },
        { gx: cx - 2, gz: cz + 2 },
        { gx: cx + 1, gz: cz + 2 },
      ],
      resource: [
        { gx: cx - 9, gz: cz - 1 },
        { gx: cx + 7, gz: cz - 1 },
        { gx: cx - 9, gz: cz + 2 },
        { gx: cx + 7, gz: cz + 2 },
      ],
      army: [
        { gx: cx - 5, gz: cz + 6 },
        { gx: cx + 2, gz: cz + 6 },
        { gx: cx - 1, gz: cz + 6 },
        { gx: cx - 8, gz: cz + 5 },
      ],
      trap: [
        { gx: cx - 1, gz: cz + 5 },
        { gx: cx + 1, gz: cz + 5 },
        { gx: cx - 3, gz: cz - 5 },
        { gx: cx + 3, gz: cz - 5 },
      ],
      decor: [],
    };
  }

  if (formationId === 'ring_tiga') {
    return {
      defense: [
        { gx: cx - 5, gz: cz - 5 },
        { gx: cx + 4, gz: cz - 5 },
        { gx: cx - 5, gz: cz + 4 },
        { gx: cx + 4, gz: cz + 4 },
        { gx: cx - 9, gz: cz - 1 },
        { gx: cx + 8, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 9 },
        { gx: cx - 1, gz: cz + 8 },
      ],
      storage: [
        { gx: cx - 5, gz: cz - 1 },
        { gx: cx + 4, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 5 },
        { gx: cx - 1, gz: cz + 4 },
      ],
      resource: [
        { gx: cx - 13, gz: cz - 4 },
        { gx: cx + 12, gz: cz - 4 },
        { gx: cx - 13, gz: cz + 2 },
        { gx: cx + 12, gz: cz + 2 },
      ],
      army: [
        { gx: cx - 4, gz: cz + 12 },
        { gx: cx + 2, gz: cz + 12 },
        { gx: cx - 4, gz: cz - 14 },
      ],
      trap: [],
      decor: [],
    };
  }

  if (formationId === 'salib_agung') {
    const off = thLevel >= 8 ? 7 : 5;
    return {
      defense: [
        { gx: cx - 1, gz: cz - off },
        { gx: cx - 1, gz: cz + off - 1 },
        { gx: cx - off, gz: cz - 1 },
        { gx: cx + off - 1, gz: cz - 1 },
        { gx: cx - 2, gz: cz - off - 2 },
        { gx: cx + 1, gz: cz + off + 1 },
      ],
      storage: [
        { gx: cx - 2, gz: cz - 5 },
        { gx: cx + 1, gz: cz - 5 },
        { gx: cx - 2, gz: cz + 4 },
        { gx: cx + 1, gz: cz + 4 },
      ],
      resource: [
        { gx: cx - 7, gz: cz - 7 },
        { gx: cx + 6, gz: cz - 7 },
        { gx: cx - 7, gz: cz + 6 },
        { gx: cx + 6, gz: cz + 6 },
      ],
      army: [
        { gx: cx - 1, gz: cz + off + 4 },
        { gx: cx - 1, gz: cz - off - 6 },
      ],
      trap: [],
      decor: [],
    };
  }

  if (formationId === 'kastil_kembar') {
    const wing = thLevel >= 7 ? 7 : 5;
    return {
      defense: [
        { gx: cx - wing, gz: cz - 3 },
        { gx: cx - wing, gz: cz + 2 },
        { gx: cx + wing - 1, gz: cz - 3 },
        { gx: cx + wing - 1, gz: cz + 2 },
        { gx: cx - wing + 2, gz: cz - 1 },
        { gx: cx + wing - 3, gz: cz - 1 },
      ],
      storage: [
        { gx: cx - wing, gz: cz - 1 },
        { gx: cx + wing - 1, gz: cz - 1 },
        { gx: cx - 1, gz: cz - 5 },
        { gx: cx - 1, gz: cz + 4 },
      ],
      resource: [
        { gx: cx - 1, gz: cz - 8 },
        { gx: cx - 1, gz: cz + 7 },
        { gx: cx - wing - 4, gz: cz - 2 },
        { gx: cx + wing + 3, gz: cz - 2 },
      ],
      army: [
        { gx: cx - 5, gz: cz + 8 },
        { gx: cx + 3, gz: cz + 8 },
      ],
      trap: [],
      decor: [],
    };
  }

  if (formationId === 'bunga_lotus' || formationId === 'perisai_raja') {
    return {
      defense: [
        { gx: cx - 4, gz: cz - 4 },
        { gx: cx + 3, gz: cz - 4 },
        { gx: cx - 4, gz: cz + 3 },
        { gx: cx + 3, gz: cz + 3 },
        { gx: cx - 1, gz: cz - 5 },
        { gx: cx - 1, gz: cz + 5 },
      ],
      storage: [
        { gx: cx - 5, gz: cz - 1 },
        { gx: cx + 4, gz: cz - 1 },
        { gx: cx - 1, gz: cz + 3 },
      ],
      resource: [
        { gx: cx - 9, gz: cz - 4 },
        { gx: cx + 8, gz: cz - 4 },
        { gx: cx - 9, gz: cz + 3 },
        { gx: cx + 8, gz: cz + 3 },
      ],
      army: [
        { gx: cx - 4, gz: cz + 9 },
        { gx: cx + 2, gz: cz + 9 },
      ],
      trap: [],
      decor: [],
    };
  }

  // spiral: line the 2-tile wide spiral corridors!
  return {
    defense: [
      { gx: cx - 4, gz: cz - 4 },
      { gx: cx + 3, gz: cz - 4 },
      { gx: cx + 3, gz: cz + 3 },
      { gx: cx - 4, gz: cz + 3 },
      { gx: cx - 7, gz: cz - 4 },
      { gx: cx + 6, gz: cz - 4 },
      { gx: cx + 6, gz: cz + 3 },
      { gx: cx - 7, gz: cz + 3 },
    ],
    storage: [
      { gx: cx - 4, gz: cz - 1 },
      { gx: cx + 3, gz: cz - 1 },
      { gx: cx - 1, gz: cz + 3 },
      { gx: cx - 1, gz: cz - 4 },
    ],
    resource: [
      { gx: cx - 7, gz: cz - 7 },
      { gx: cx + 6, gz: cz - 7 },
      { gx: cx - 7, gz: cz + 6 },
      { gx: cx + 6, gz: cz + 6 },
    ],
    army: [
      { gx: cx - 10, gz: cz - 2 },
      { gx: cx + 9, gz: cz - 2 },
      { gx: cx - 2, gz: cz + 9 },
      { gx: cx - 2, gz: cz - 10 },
    ],
    trap: [
      { gx: cx - 4, gz: cz - 3 },
      { gx: cx - 4, gz: cz + 1 },
      { gx: cx + 4, gz: cz + 1 },
      { gx: cx + 1, gz: cz + 4 },
    ],
    decor: [],
  };
}

function footprintInsideStatus(
  gx: number,
  gz: number,
  size: number,
  topology: WallTopology
): { allInside: boolean; anyInside: boolean; avgWallDist: number } {
  let insideCount = 0;
  let distSum = 0;
  const total = size * size;
  for (let dx = 0; dx < size; dx++) {
    for (let dz = 0; dz < size; dz++) {
      const x = gx + dx;
      const z = gz + dz;
      if (!topology.outside[x][z] && !topology.wallSet.has(key(x, z))) {
        insideCount += 1;
      }
      distSum += topology.wallDist[x][z];
    }
  }
  return {
    allInside: insideCount === total,
    anyInside: insideCount > 0,
    avgWallDist: distSum / total,
  };
}

function findHarmonizedSpot(
  placed: PlacedBuilding[],
  size: number,
  preferred: GridCell[],
  cx: number,
  cz: number,
  role: PlacementRole,
  topology: WallTopology
): GridCell {
  const isProtectedRole = role === 'defense' || role === 'storage';

  // For protected buildings, check if any valid enclosed spot exists on the board;
  // only accept a preferred anchor immediately if it respects enclosure when interior space exists!
  let interiorAvailable = false;
  if (isProtectedRole) {
    outerLoop: for (let z = 1; z <= GRID_SIZE - 1 - size; z++) {
      for (let x = 1; x <= GRID_SIZE - 1 - size; x++) {
        if (!canPlaceAt(placed, x, z, size)) continue;
        if (footprintInsideStatus(x, z, size, topology).allInside) {
          interiorAvailable = true;
          break outerLoop;
        }
      }
    }
  }

  for (const p of preferred) {
    if (!canPlaceAt(placed, p.gx, p.gz, size)) continue;
    const status = footprintInsideStatus(p.gx, p.gz, size, topology);
    if (isProtectedRole && interiorAvailable && !status.allInside) continue;
    if (!isProtectedRole && role !== 'trap' && status.anyInside) continue;
    return p;
  }

  let best: { gx: number; gz: number; score: number } | null = null;
  for (let z = 1; z <= GRID_SIZE - 1 - size; z++) {
    for (let x = 1; x <= GRID_SIZE - 1 - size; x++) {
      if (!canPlaceAt(placed, x, z, size)) continue;
      const status = footprintInsideStatus(x, z, size, topology);
      const bx = x + size / 2;
      const bz = z + size / 2;
      const distCenter = Math.hypot(bx - (cx + 0.5), bz - (cz + 0.5));

      let score = 0;
      if (isProtectedRole) {
        // Strongly prioritize enclosed interior spots; otherwise high wall proximity
        score += status.allInside ? 0 : status.anyInside ? 80 : 200;
        score += distCenter * 1.1 + status.avgWallDist * 0.4;
      } else if (role === 'trap') {
        // Traps hug wall perimeter & entrances
        score += status.allInside ? 15 : 0;
        score += Math.abs(status.avgWallDist - 1.2) * 8 + distCenter * 0.35;
      } else if (role === 'decor') {
        // Decor frames the outer silhouette cleanly
        score += status.anyInside ? 300 : 0;
        score += Math.abs(status.avgWallDist - 3.0) * 4 + distCenter * 0.25;
      } else {
        // Resource & Army buildings hug the EXACT exterior contour of the wall formation!
        score += status.anyInside ? 300 : 0;
        score += Math.abs(status.avgWallDist - 2.0) * 5 + distCenter * 0.55;
      }

      if (!best || score < best.score) {
        best = { gx: x, gz: z, score };
      }
    }
  }
  return best ? { gx: best.gx, gz: best.gz } : { gx: 1, gz: 1 };
}

function buildHarmonizedLayout(
  state: VillageState,
  formationId: WallFormationId,
  buyMissing: boolean
): {
  thGridX: number;
  thGridZ: number;
  targetWalls: GridCell[];
  rearrangedNonWalls: PlacedBuilding[];
} {
  const th = state.buildings.find((b) => b.type === 'town_hall');
  const thLevel = th ? th.level : getTownHallLevel(state);
  const maxAllowed = getMaxAllowedCount('wall', thLevel);

  // Center Town Hall cleanly on the grid (44x44 -> grid 20,20, center 21,21)
  const thGridX = Math.floor((GRID_SIZE - 3) / 2);
  const thGridZ = Math.floor((GRID_SIZE - 3) / 2);
  const cx = thGridX + 1;
  const cz = thGridZ + 1;

  // Reserve ONLY Town Hall footprint first so the wall formation silhouette stays clean and unbroken
  const thPlaced: PlacedBuilding[] = th ? [{ ...th, gridX: thGridX, gridZ: thGridZ }] : [];
  const thOccupied = getNonWallOccupiedKeys(thPlaced);
  const targetWalls = generateWallFormationCells(formationId, cx, cz, thLevel, maxAllowed, thOccupied);

  // Create virtual wall blockers for target cells (existing + new if buyMissing)
  const existingWallCount = state.buildings.filter((b) => b.type === 'wall').length;
  const wallCost = BUILDING_DEFS.wall.baseCost;
  const buyBudget = buyMissing ? Math.min(Math.max(0, maxAllowed - existingWallCount), Math.floor(state.gold / wallCost)) : 0;
  const activeWallCount = Math.min(targetWalls.length, existingWallCount + buyBudget);
  const activeWalls = targetWalls.slice(0, activeWallCount);

  const topology = computeWallTopology(activeWalls);

  const placedWithWalls: PlacedBuilding[] = [...thPlaced];
  for (let i = 0; i < activeWalls.length; i++) {
    placedWithWalls.push({
      id: `vw_${i}`,
      type: 'wall',
      level: 1,
      gridX: activeWalls[i].gx,
      gridZ: activeWalls[i].gz,
      upgradeEndTime: null,
      upgradeTargetLevel: null,
      storedResource: 0,
      lastCollectTime: 0,
    });
  }

  const anchors = getPreferredAnchors(formationId, cx, cz, thLevel);
  const nonWallsOther = state.buildings.filter((b) => b.type !== 'wall' && b.type !== 'town_hall');

  const roleOrder: Record<PlacementRole, number> = {
    defense: 0,
    storage: 1,
    resource: 2,
    army: 3,
    trap: 4,
    decor: 5,
  };
  const sorted = [...nonWallsOther].sort((a, b) => {
    const rDiff = roleOrder[getBuildingRole(a.type)] - roleOrder[getBuildingRole(b.type)];
    if (rDiff !== 0) return rDiff;
    return BUILDING_DEFS[b.type].size - BUILDING_DEFS[a.type].size;
  });

  const rearrangedNonWalls: PlacedBuilding[] = [...thPlaced];
  for (const b of sorted) {
    const size = BUILDING_DEFS[b.type].size;
    const role = getBuildingRole(b.type);
    const spot = findHarmonizedSpot(placedWithWalls, size, anchors[role], cx, cz, role, topology);
    const updated: PlacedBuilding = { ...b, gridX: spot.gx, gridZ: spot.gz };
    placedWithWalls.push(updated);
    rearrangedNonWalls.push(updated);
  }

  return {
    thGridX,
    thGridZ,
    targetWalls,
    rearrangedNonWalls,
  };
}

export function previewWallFormation(
  state: VillageState,
  formationId: WallFormationId,
  buyMissing = true,
  rearrangeBuildings = true
): WallFormationPreview {
  const formation = WALL_FORMATIONS.find((f) => f.id === formationId) || WALL_FORMATIONS[0];
  const th = state.buildings.find((b) => b.type === 'town_hall');
  const thLevel = th ? th.level : getTownHallLevel(state);
  const maxAllowed = getMaxAllowedCount('wall', thLevel);

  let targetCells: GridCell[];
  let previewBuildings: PlacedBuilding[];

  if (rearrangeBuildings) {
    const layout = buildHarmonizedLayout(state, formation.id, buyMissing);
    targetCells = layout.targetWalls;
    previewBuildings = layout.rearrangedNonWalls;
  } else {
    const cx = th ? th.gridX + 1 : Math.floor(GRID_SIZE / 2);
    const cz = th ? th.gridZ + 1 : Math.floor(GRID_SIZE / 2);
    const occupied = getNonWallOccupiedKeys(state.buildings);
    targetCells = generateWallFormationCells(formation.id, cx, cz, thLevel, maxAllowed, occupied);
    previewBuildings = state.buildings.filter((b) => b.type !== 'wall');
  }

  const existingWalls = state.buildings.filter((b) => b.type === 'wall').length;
  const reusedWalls = Math.min(existingWalls, targetCells.length);
  const missingSlots = Math.max(0, targetCells.length - existingWalls);
  const wallCost = BUILDING_DEFS.wall.baseCost;
  const maxBuyableByCap = Math.max(0, maxAllowed - existingWalls);
  const maxBuyableByGold = Math.floor(state.gold / wallCost);
  const newWallsToBuy = buyMissing ? Math.min(missingSlots, maxBuyableByCap, maxBuyableByGold) : 0;

  return {
    formation,
    thLevel,
    maxAllowed,
    targetCells,
    previewBuildings,
    existingWalls,
    reusedWalls,
    newWallsToBuy,
    costGold: newWallsToBuy * wallCost,
    missingSlots,
    canAffordAll: missingSlots <= Math.min(maxBuyableByCap, maxBuyableByGold),
  };
}

function findNearestFreeCell(cx: number, cz: number, blocked: Set<string>): GridCell | null {
  for (let r = 2; r < GRID_SIZE; r++) {
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const gx = cx + dx;
        const gz = cz + dz;
        if (gx < 1 || gz < 1 || gx >= GRID_SIZE - 1 || gz >= GRID_SIZE - 1) continue;
        const k = key(gx, gz);
        if (!blocked.has(k)) return { gx, gz };
      }
    }
  }
  return null;
}

export function applyWallFormation(
  state: VillageState,
  formationId: WallFormationId,
  buyMissing: boolean,
  now = Date.now(),
  rearrangeBuildings = true
): {
  state: VillageState;
  rearranged: number;
  buildingsMoved: number;
  bought: number;
  spentGold: number;
  formationName: string;
} {
  const preview = previewWallFormation(state, formationId, buyMissing, rearrangeBuildings);
  const nonWalls = preview.previewBuildings;
  const th = nonWalls.find((b) => b.type === 'town_hall');
  const cx = th ? th.gridX + 1 : Math.floor(GRID_SIZE / 2);
  const cz = th ? th.gridZ + 1 : Math.floor(GRID_SIZE / 2);

  let buildingsMoved = 0;
  for (const nb of nonWalls) {
    const old = state.buildings.find((b) => b.id === nb.id);
    if (old && (old.gridX !== nb.gridX || old.gridZ !== nb.gridZ)) {
      buildingsMoved += 1;
    }
  }

  // Sort highest-level walls first so strongest walls occupy priority formation cells
  const walls = [...state.buildings.filter((b) => b.type === 'wall')].sort((a, b) => b.level - a.level);

  const usedKeys = getNonWallOccupiedKeys(nonWalls);
  const nextWalls: PlacedBuilding[] = [];
  let rearranged = 0;
  let cellIdx = 0;

  for (const w of walls) {
    let placed = false;
    while (cellIdx < preview.targetCells.length) {
      const target = preview.targetCells[cellIdx++];
      const k = key(target.gx, target.gz);
      if (usedKeys.has(k)) continue;
      usedKeys.add(k);
      nextWalls.push({ ...w, gridX: target.gx, gridZ: target.gz });
      rearranged += 1;
      placed = true;
      break;
    }
    if (!placed) {
      const k = key(w.gridX, w.gridZ);
      if (!usedKeys.has(k)) {
        usedKeys.add(k);
        nextWalls.push(w);
      } else {
        const free = findNearestFreeCell(cx, cz, usedKeys);
        if (free) {
          usedKeys.add(key(free.gx, free.gz));
          nextWalls.push({ ...w, gridX: free.gx, gridZ: free.gz });
        } else {
          nextWalls.push(w);
        }
      }
    }
  }

  let gold = state.gold;
  let bought = 0;
  const wallCost = BUILDING_DEFS.wall.baseCost;
  if (buyMissing) {
    while (
      cellIdx < preview.targetCells.length &&
      nextWalls.length < preview.maxAllowed &&
      gold >= wallCost
    ) {
      const target = preview.targetCells[cellIdx++];
      const k = key(target.gx, target.gz);
      if (usedKeys.has(k)) continue;
      usedKeys.add(k);
      gold -= wallCost;
      bought += 1;
      nextWalls.push({
        id: nextId('wall'),
        type: 'wall',
        level: 1,
        gridX: target.gx,
        gridZ: target.gz,
        upgradeEndTime: null,
        upgradeTargetLevel: null,
        storedResource: 0,
        lastCollectTime: now,
      });
    }
  }

  return {
    state: {
      ...state,
      gold,
      buildings: [...nonWalls, ...nextWalls],
      lastSavedAt: now,
    },
    rearranged,
    buildingsMoved,
    bought,
    spentGold: state.gold - gold,
    formationName: preview.formation.name,
  };
}
