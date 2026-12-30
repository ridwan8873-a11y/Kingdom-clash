import { BUILDING_DEFS, GRID_SIZE, TILE_SIZE } from './catalog';
import { PlacedBuilding } from './types';

export type VillagerRole = 'villager' | 'farmer' | 'merchant' | 'guard';

export interface VillagerState {
  id: number;
  role: VillagerRole;
  tunicColor: number;
  hatColor: number;
  x: number;
  z: number;
  y: number;
  yaw: number;
  speed: number;
  targetX: number;
  targetZ: number;
  pauseTimer: number;
  jumpTimer: number;
  jumpDuration: number;
  jumpHeight: number;
  jumpCooldown: number;
  walkPhase: number;
  isJumping: boolean;
  isPaused: boolean;
}

export interface VillagerJumpEvent {
  type: 'takeoff' | 'land';
  x: number;
  z: number;
}

const ROLE_PALETTES: Array<{ role: VillagerRole; tunic: number; hat: number }> = [
  { role: 'villager', tunic: 0x0ea5e9, hat: 0xfef3c7 },
  { role: 'villager', tunic: 0xec4899, hat: 0xfde68a },
  { role: 'farmer', tunic: 0x22c55e, hat: 0xeab308 },
  { role: 'farmer', tunic: 0x84cc16, hat: 0xd97706 },
  { role: 'merchant', tunic: 0xf59e0b, hat: 0x991b1b },
  { role: 'merchant', tunic: 0x8b5cf6, hat: 0xfde68a },
  { role: 'guard', tunic: 0xef4444, hat: 0x94a3b8 },
  { role: 'villager', tunic: 0x14b8a6, hat: 0xfed7aa },
];

export function gridToCenterWorld(gridX: number, gridZ: number, size: number): { x: number; z: number } {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  return {
    x: (gridX + size / 2) * TILE_SIZE - half,
    z: (gridZ + size / 2) * TILE_SIZE - half,
  };
}

export function worldToWallGridKey(worldX: number, worldZ: number): string {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  const gx = Math.floor((worldX + half) / TILE_SIZE);
  const gz = Math.floor((worldZ + half) / TILE_SIZE);
  return `${gx},${gz}`;
}

export function buildWallTileSet(buildings: PlacedBuilding[]): Set<string> {
  const set = new Set<string>();
  for (const b of buildings) {
    if (b.type === 'wall') {
      set.add(`${b.gridX},${b.gridZ}`);
    }
  }
  return set;
}

export function getDesiredVillagerCount(buildings: PlacedBuilding[], isMobile = false): number {
  let cottages = 0;
  let markets = 0;
  let windmills = 0;
  for (const b of buildings) {
    if (b.type === 'cottage') cottages += 1;
    else if (b.type === 'market_stall') markets += 1;
    else if (b.type === 'windmill') windmills += 1;
  }
  const raw = 8 + cottages * 2 + markets + windmills;
  const maxCap = isMobile ? 12 : 24;
  return Math.max(6, Math.min(maxCap, raw));
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function extractVillagerWaypoints(buildings: PlacedBuilding[]): Array<{ x: number; z: number }> {
  const points: Array<{ x: number; z: number }> = [];
  const half = (GRID_SIZE * TILE_SIZE) / 2 - 4;

  for (const b of buildings) {
    if (b.type === 'wall' || b.type === 'bomb' || b.type === 'spring_trap' || b.type === 'pine_tree' || b.type === 'torch_pillar') {
      continue;
    }
    const size = BUILDING_DEFS[b.type].size;
    const center = gridToCenterWorld(b.gridX, b.gridZ, size);
    const offsetR = size * TILE_SIZE * 0.52 + 1.05;
    // Place waypoint on an open edge right beside the building
    const ang = ((b.gridX * 3 + b.gridZ * 7) % 8) * (Math.PI / 4);
    const wx = Math.max(-half, Math.min(half, center.x + Math.cos(ang) * offsetR));
    const wz = Math.max(-half, Math.min(half, center.z + Math.sin(ang) * offsetR));
    points.push({ x: wx, z: wz });
  }

  // Always include lively meadow plaza ring points so villagers roam far across the 44x44 map too
  const plazaRadii = [12, 22, 30];
  for (const r of plazaRadii) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + r * 0.1;
      points.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
      });
    }
  }
  return points;
}

export function createVillagersForVillage(buildings: PlacedBuilding[], isMobile = false): VillagerState[] {
  const count = getDesiredVillagerCount(buildings, isMobile);
  const waypoints = extractVillagerWaypoints(buildings);
  const list: VillagerState[] = [];

  for (let i = 0; i < count; i++) {
    const palette = ROLE_PALETTES[i % ROLE_PALETTES.length];
    const startWp = waypoints[(i * 3) % waypoints.length];
    const targetWp = waypoints[(i * 5 + 2) % waypoints.length];
    const r = hashSeed(i + 11);

    list.push({
      id: i,
      role: palette.role,
      tunicColor: palette.tunic,
      hatColor: palette.hat,
      x: startWp.x + (r - 0.5) * 1.4,
      z: startWp.z + (hashSeed(i + 29) - 0.5) * 1.4,
      y: 0,
      yaw: Math.atan2(targetWp.x - startWp.x, targetWp.z - startWp.z),
      speed: 2.3 + hashSeed(i + 47) * 1.25,
      targetX: targetWp.x,
      targetZ: targetWp.z,
      pauseTimer: hashSeed(i + 71) * 1.6,
      jumpTimer: 0,
      jumpDuration: 0.62,
      jumpHeight: 2.55,
      jumpCooldown: 0.4,
      walkPhase: hashSeed(i + 97) * Math.PI * 2,
      isJumping: false,
      isPaused: false,
    });
  }

  return list;
}

export function stepVillagers(
  villagers: VillagerState[],
  wallSet: Set<string>,
  waypoints: Array<{ x: number; z: number }>,
  dt: number,
  clockSec: number
): VillagerJumpEvent[] {
  const events: VillagerJumpEvent[] = [];
  if (waypoints.length === 0) return events;

  const half = (GRID_SIZE * TILE_SIZE) / 2 - 3.5;

  for (let i = 0; i < villagers.length; i++) {
    const v = villagers[i];
    if (v.jumpCooldown > 0) {
      v.jumpCooldown = Math.max(0, v.jumpCooldown - dt);
    }

    // Handle active parabolic wall vault jump
    if (v.isJumping) {
      v.jumpTimer += dt;
      const p = Math.min(1, v.jumpTimer / v.jumpDuration);
      v.y = 4 * v.jumpHeight * p * (1 - p);

      const dx = v.targetX - v.x;
      const dz = v.targetZ - v.z;
      const dist = Math.hypot(dx, dz) || 1;
      const stepSpeed = v.speed * 1.65;
      v.x = Math.max(-half, Math.min(half, v.x + (dx / dist) * stepSpeed * dt));
      v.z = Math.max(-half, Math.min(half, v.z + (dz / dist) * stepSpeed * dt));
      v.yaw = Math.atan2(dx, dz);

      if (v.jumpTimer >= v.jumpDuration) {
        v.isJumping = false;
        v.jumpTimer = 0;
        v.y = 0;
        v.jumpCooldown = 0.55;
        events.push({ type: 'land', x: v.x, z: v.z });
      }
      continue;
    }

    // Resting/chatting briefly at destination
    if (v.pauseTimer > 0) {
      v.pauseTimer -= dt;
      v.isPaused = true;
      v.walkPhase += dt * 5.0;
      v.y = Math.abs(Math.sin(v.walkPhase)) * 0.08;
      if (v.pauseTimer <= 0) {
        const pickIdx = Math.floor(hashSeed(i * 19.3 + clockSec * 1.7 + v.id) * waypoints.length) % waypoints.length;
        const next = waypoints[pickIdx];
        v.targetX = next.x;
        v.targetZ = next.z;
        v.isPaused = false;
      }
      continue;
    }

    v.isPaused = false;
    const dx = v.targetX - v.x;
    const dz = v.targetZ - v.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 1.1) {
      // Wait and wave/admire before strolling somewhere else
      v.pauseTimer = 1.0 + hashSeed(clockSec + i * 7.1) * 2.2;
      continue;
    }

    const nx = dx / dist;
    const nz = dz / dist;

    // Look slightly ahead for a wall tile so the villager launches into a crisp vault jump!
    const aheadX = v.x + nx * 1.35;
    const aheadZ = v.z + nz * 1.35;
    const onWallAhead = wallSet.has(worldToWallGridKey(aheadX, aheadZ));
    const onWallNow = wallSet.has(worldToWallGridKey(v.x, v.z));

    if ((onWallAhead || onWallNow) && v.jumpCooldown <= 0) {
      v.isJumping = true;
      v.jumpTimer = 0;
      v.jumpDuration = 0.58 + (hashSeed(i + clockSec) * 0.14);
      v.jumpHeight = 2.6;
      v.yaw = Math.atan2(nx, nz);
      events.push({ type: 'takeoff', x: v.x, z: v.z });
      continue;
    }

    // Playful occasional spontaneous hop even on open grass so the village feels joyful
    const hopRand = hashSeed(i * 31.7 + Math.floor(clockSec * 2));
    if (hopRand > 0.992 && v.jumpCooldown <= 0) {
      v.isJumping = true;
      v.jumpTimer = 0;
      v.jumpDuration = 0.42;
      v.jumpHeight = 1.35;
      events.push({ type: 'takeoff', x: v.x, z: v.z });
      continue;
    }

    v.x = Math.max(-half, Math.min(half, v.x + nx * v.speed * dt));
    v.z = Math.max(-half, Math.min(half, v.z + nz * v.speed * dt));
    v.yaw = Math.atan2(nx, nz);
    v.walkPhase += dt * (v.speed * 4.2);
    v.y = Math.abs(Math.sin(v.walkPhase)) * 0.16;
  }

  return events;
}
