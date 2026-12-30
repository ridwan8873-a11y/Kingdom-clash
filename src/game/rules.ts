import {
  BUILDING_DEFS,
  GRID_SIZE,
  MAX_TH_LEVEL,
  TILE_SIZE,
  TROOP_DEFS,
  TROOP_TYPES,
  getBuildingStatAtLevel,
  getTroopStatsAtLevel,
} from './catalog';
import { ENEMY_VILLAGES } from './enemyVillages';
import { getDefaultGraphicsQuality } from './graphicsConfig';
import {
  BattleBuildingState,
  BattleResult,
  BuildingType,
  DefenseLogEntry,
  EnemyVillageTemplate,
  PlacedBuilding,
  TroopType,
  VillageState,
} from './types';

export const SAVE_STORAGE_KEY = 'kingdom_clash_save_v1';

let idCounter = 1;
export function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export function gridToWorld(gridX: number, gridZ: number, size: number): { x: number; z: number } {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  return {
    x: (gridX + size / 2) * TILE_SIZE - half,
    z: (gridZ + size / 2) * TILE_SIZE - half,
  };
}

export function worldToGrid(worldX: number, worldZ: number, size: number): { gridX: number; gridZ: number } {
  const half = (GRID_SIZE * TILE_SIZE) / 2;
  const gx = Math.round((worldX + half) / TILE_SIZE - size / 2);
  const gz = Math.round((worldZ + half) / TILE_SIZE - size / 2);
  return {
    gridX: Math.max(0, Math.min(GRID_SIZE - size, gx)),
    gridZ: Math.max(0, Math.min(GRID_SIZE - size, gz)),
  };
}

export function createInitialVillage(now = Date.now()): VillageState {
  const mk = (type: BuildingType, gridX: number, gridZ: number, level = 1): PlacedBuilding => ({
    id: nextId(type),
    type,
    level,
    gridX,
    gridZ,
    upgradeEndTime: null,
    upgradeTargetLevel: null,
    storedResource: type === 'gold_mine' || type === 'elixir_collector' ? 120 : 0,
    lastCollectTime: now,
  });

  // Offset from original 24x24 starter coordinates so village sits dead-center on the 44x44 island
  const o = Math.floor((GRID_SIZE - 24) / 2);

  // Starter village containing all 12 core requested buildings neatly laid out
  const buildings: PlacedBuilding[] = [
    mk('town_hall', 10 + o, 10 + o, 1),
    mk('gold_mine', 5 + o, 10 + o, 1),
    mk('gold_storage', 6 + o, 6 + o, 1),
    mk('elixir_collector', 16 + o, 10 + o, 1),
    mk('elixir_storage', 15 + o, 6 + o, 1),
    mk('barracks', 6 + o, 14 + o, 1),
    mk('army_camp', 14 + o, 14 + o, 1),
    mk('cannon', 10 + o, 14 + o, 1),
    mk('archer_tower', 11 + o, 6 + o, 1),
    mk('laboratory', 15 + o, 18 + o, 1),
    mk('builder_hut', 5 + o, 18 + o, 1),
    mk('builder_hut', 8 + o, 18 + o, 1),
    // Starter walls shielding the Town Hall front
    mk('wall', 9 + o, 13 + o, 1),
    mk('wall', 10 + o, 13 + o, 1),
    mk('wall', 11 + o, 13 + o, 1),
    mk('wall', 12 + o, 13 + o, 1),
    mk('wall', 13 + o, 13 + o, 1),
    mk('wall', 9 + o, 9 + o, 1),
    mk('wall', 10 + o, 9 + o, 1),
    mk('wall', 11 + o, 9 + o, 1),
    mk('wall', 12 + o, 9 + o, 1),
    mk('wall', 13 + o, 9 + o, 1),
    // Small royal banner & garden pine
    mk('flag', 9 + o, 16 + o, 1),
    mk('flag', 13 + o, 16 + o, 1),
    mk('pine_tree', 3 + o, 4 + o, 1),
    mk('pine_tree', 20 + o, 4 + o, 1),
    mk('pine_tree', 3 + o, 20 + o, 1),
    mk('pine_tree', 20 + o, 20 + o, 1),
    // Lively outer 44x44 neighborhood so the island feels rich & inhabited immediately
    mk('fountain', 10 + o, 3 + o, 1),
    mk('cottage', 3 + o, 8 + o, 1),
    mk('cottage', 20 + o, 8 + o, 1),
    mk('cottage', 3 + o, 15 + o, 1),
    mk('windmill', 20 + o, 15 + o, 1),
    mk('market_stall', 7 + o, 2 + o, 1),
    mk('market_stall', 15 + o, 2 + o, 1),
    mk('torch_pillar', 9 + o, 8 + o, 1),
    mk('torch_pillar', 13 + o, 8 + o, 1),
    mk('torch_pillar', 9 + o, 14 + o, 1),
    mk('torch_pillar', 13 + o, 14 + o, 1),
    mk('cottage', -3 + o, 10 + o, 1),
    mk('cottage', 25 + o, 10 + o, 1),
    mk('pine_tree', -4 + o, 6 + o, 1),
    mk('pine_tree', 26 + o, 6 + o, 1),
    mk('pine_tree', -4 + o, 15 + o, 1),
    mk('pine_tree', 26 + o, 15 + o, 1),
    mk('flag', -1 + o, 10 + o, 1),
    mk('flag', 24 + o, 10 + o, 1),
  ];

  const troops = TROOP_TYPES.reduce((acc, t) => {
    acc[t] = 0;
    return acc;
  }, {} as Record<TroopType, number>);
  // Give a fun starter army so players can immediately test Battle if they want!
  troops.barbarian = 8;
  troops.archer = 6;
  troops.giant = 1;

  const troopLevels = TROOP_TYPES.reduce((acc, t) => {
    acc[t] = 1;
    return acc;
  }, {} as Record<TroopType, number>);

  return {
    version: 1,
    gridSize: GRID_SIZE,
    gold: 1200,
    elixir: 1200,
    trophies: 100,
    buildings,
    troops,
    troopLevels,
    trainingQueue: [],
    labUpgrade: null,
    lastSavedAt: now,
    totalWins: 0,
    totalStars: 0,
    defenseLog: [],
    autoRaidEnabled: true,
    nextRaidAt: now + 90_000,
    settings: {
      quality: getDefaultGraphicsQuality(),
      musicEnabled: true,
      sfxEnabled: true,
      autoUpgradeWalls: false,
    },
  };
}

export function getTownHallLevel(state: VillageState): number {
  const th = state.buildings.find((b) => b.type === 'town_hall');
  return th ? th.level : 1;
}

export function getStorageCapacity(state: VillageState): { gold: number; elixir: number } {
  let gold = 0;
  let elixir = 0;
  for (const b of state.buildings) {
    const stat = getBuildingStatAtLevel(b.type, b.level);
    if (b.type === 'town_hall') {
      gold += stat.storageBonus;
      elixir += stat.storageBonus;
    } else if (b.type === 'gold_storage') {
      gold += stat.storageBonus;
    } else if (b.type === 'elixir_storage') {
      elixir += stat.storageBonus;
    }
  }
  return { gold: Math.max(1500, gold), elixir: Math.max(1500, elixir) };
}

export function getArmyCapacity(state: VillageState): number {
  let cap = 0;
  for (const b of state.buildings) {
    if (b.type === 'army_camp') {
      cap += getBuildingStatAtLevel(b.type, b.level).armyCapBonus;
    }
  }
  return cap;
}

export function getArmyUsed(state: VillageState): number {
  let used = 0;
  for (const t of TROOP_TYPES) {
    used += (state.troops[t] || 0) * TROOP_DEFS[t].housingSpace;
  }
  for (const q of state.trainingQueue) {
    used += TROOP_DEFS[q.troopType].housingSpace;
  }
  return used;
}

export function getMaxBarracksLevel(state: VillageState): number {
  let max = 0;
  for (const b of state.buildings) {
    if (b.type === 'barracks') max = Math.max(max, b.level);
  }
  return max;
}

export function getBuilderStatus(state: VillageState): { total: number; busy: number; available: number } {
  const total = Math.max(1, state.buildings.filter((b) => b.type === 'builder_hut').length);
  const busy = state.buildings.filter((b) => b.upgradeEndTime !== null).length;
  return { total, busy, available: Math.max(0, total - busy) };
}

export function getBuildingCount(state: VillageState, type: BuildingType): number {
  return state.buildings.filter((b) => b.type === type).length;
}

export function getMaxAllowedCount(type: BuildingType, thLevel: number): number {
  const idx = Math.max(0, Math.min(MAX_TH_LEVEL - 1, thLevel - 1));
  return BUILDING_DEFS[type].maxCountByTH[idx] ?? 0;
}

export function getMaxAllowedLevel(type: BuildingType, thLevel: number): number {
  const idx = Math.max(0, Math.min(MAX_TH_LEVEL - 1, thLevel - 1));
  return BUILDING_DEFS[type].maxLevelByTH[idx] ?? 0;
}

export function canPlaceAt(
  buildings: PlacedBuilding[],
  gridX: number,
  gridZ: number,
  size: number,
  ignoreBuildingId?: string
): boolean {
  if (gridX < 1 || gridZ < 1 || gridX + size > GRID_SIZE - 1 || gridZ + size > GRID_SIZE - 1) {
    return false;
  }
  for (const b of buildings) {
    if (b.id === ignoreBuildingId) continue;
    const bSize = BUILDING_DEFS[b.type].size;
    const overlapX = gridX < b.gridX + bSize && gridX + size > b.gridX;
    const overlapZ = gridZ < b.gridZ + bSize && gridZ + size > b.gridZ;
    if (overlapX && overlapZ) return false;
  }
  return true;
}

export function findOpenSpot(buildings: PlacedBuilding[], size: number): { gridX: number; gridZ: number } | null {
  const center = Math.floor((GRID_SIZE - size) / 2);
  let best: { gridX: number; gridZ: number; dist: number } | null = null;
  for (let z = 1; z <= GRID_SIZE - 1 - size; z++) {
    for (let x = 1; x <= GRID_SIZE - 1 - size; x++) {
      if (canPlaceAt(buildings, x, z, size)) {
        const dist = Math.hypot(x - center, z - center);
        if (!best || dist < best.dist) {
          best = { gridX: x, gridZ: z, dist };
        }
      }
    }
  }
  return best ? { gridX: best.gridX, gridZ: best.gridZ } : null;
}

export function canUpgradeBuilding(
  state: VillageState,
  buildingId: string
): { ok: boolean; reason?: string; cost: number; costType: 'gold' | 'elixir'; timeSec: number } {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b) return { ok: false, reason: 'Bangunan tidak ditemukan', cost: 0, costType: 'gold', timeSec: 0 };

  const def = BUILDING_DEFS[b.type];
  const stat = getBuildingStatAtLevel(b.type, b.level);
  const costType = def.type === 'town_hall' ? 'gold' : def.buildCostType;

  if (b.upgradeEndTime !== null) {
    return { ok: false, reason: 'Sedang di-upgrade', cost: stat.upgradeCost, costType, timeSec: stat.upgradeTimeSec };
  }
  const thLevel = getTownHallLevel(state);
  const maxLvl = getMaxAllowedLevel(b.type, thLevel);
  if (b.type === 'town_hall' && b.level >= MAX_TH_LEVEL) {
    return { ok: false, reason: 'Level maksimal tercapai', cost: 0, costType, timeSec: 0 };
  }
  if (b.type !== 'town_hall' && b.level >= maxLvl) {
    return {
      ok: false,
      reason: `Tingkatkan Town Hall ke Lv.${Math.min(MAX_TH_LEVEL, thLevel + 1)}`,
      cost: stat.upgradeCost,
      costType,
      timeSec: stat.upgradeTimeSec,
    };
  }
  const builders = getBuilderStatus(state);
  if (!def.isWall && builders.available <= 0) {
    return { ok: false, reason: 'Semua Builder sedang bekerja', cost: stat.upgradeCost, costType, timeSec: stat.upgradeTimeSec };
  }
  const balance = costType === 'gold' ? state.gold : state.elixir;
  if (balance < stat.upgradeCost) {
    return {
      ok: false,
      reason: `${costType === 'gold' ? 'Gold' : 'Elixir'} tidak cukup`,
      cost: stat.upgradeCost,
      costType,
      timeSec: stat.upgradeTimeSec,
    };
  }
  return { ok: true, cost: stat.upgradeCost, costType, timeSec: stat.upgradeTimeSec };
}

export function startBuildingUpgrade(state: VillageState, buildingId: string, now = Date.now()): VillageState {
  const check = canUpgradeBuilding(state, buildingId);
  if (!check.ok) return state;

  const buildings = state.buildings.map((b) => {
    if (b.id !== buildingId) return b;
    const def = BUILDING_DEFS[b.type];
    if (def.isWall) {
      return { ...b, level: b.level + 1, upgradeEndTime: null, upgradeTargetLevel: null };
    }
    return {
      ...b,
      upgradeTargetLevel: b.level + 1,
      upgradeEndTime: now + check.timeSec * 1000,
    };
  });

  return {
    ...state,
    gold: check.costType === 'gold' ? state.gold - check.cost : state.gold,
    elixir: check.costType === 'elixir' ? state.elixir - check.cost : state.elixir,
    buildings,
  };
}

export function finishBuildingUpgradeNow(state: VillageState, buildingId: string): VillageState {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b || b.upgradeEndTime === null || b.upgradeTargetLevel === null) return state;
  return {
    ...state,
    buildings: state.buildings.map((x) =>
      x.id === buildingId
        ? { ...x, level: x.upgradeTargetLevel!, upgradeEndTime: null, upgradeTargetLevel: null }
        : x
    ),
  };
}

export function buyBuilding(
  state: VillageState,
  type: BuildingType,
  gridX?: number,
  gridZ?: number,
  now = Date.now()
): { ok: boolean; reason?: string; state: VillageState; createdId?: string } {
  const def = BUILDING_DEFS[type];
  const thLevel = getTownHallLevel(state);
  if (thLevel < def.unlockTH) {
    return { ok: false, reason: `Butuh Town Hall Lv.${def.unlockTH}`, state };
  }
  const owned = getBuildingCount(state, type);
  const maxAllowed = getMaxAllowedCount(type, thLevel);
  if (owned >= maxAllowed) {
    return { ok: false, reason: `Batas maksimal (${maxAllowed}) tercapai`, state };
  }
  const builders = getBuilderStatus(state);
  if (!def.isWall && !def.isDecoration && type !== 'builder_hut' && builders.available <= 0) {
    return { ok: false, reason: 'Semua Builder sedang bekerja', state };
  }
  const balance = def.buildCostType === 'gold' ? state.gold : state.elixir;
  if (balance < def.baseCost) {
    return {
      ok: false,
      reason: `${def.buildCostType === 'gold' ? 'Gold' : 'Elixir'} tidak cukup`,
      state,
    };
  }
  const spot =
    gridX !== undefined && gridZ !== undefined && canPlaceAt(state.buildings, gridX, gridZ, def.size)
      ? { gridX, gridZ }
      : findOpenSpot(state.buildings, def.size);
  if (!spot) {
    return { ok: false, reason: 'Tidak ada ruang kosong di grid desa', state };
  }
  const id = nextId(type);
  const instant = def.isWall || def.isDecoration || type === 'builder_hut' || def.baseBuildTimeSec <= 2;
  const newBuilding: PlacedBuilding = {
    id,
    type,
    level: 1,
    gridX: spot.gridX,
    gridZ: spot.gridZ,
    upgradeEndTime: instant ? null : now + def.baseBuildTimeSec * 1000,
    upgradeTargetLevel: instant ? null : 1,
    storedResource: 0,
    lastCollectTime: now,
  };
  return {
    ok: true,
    createdId: id,
    state: {
      ...state,
      gold: def.buildCostType === 'gold' ? state.gold - def.baseCost : state.gold,
      elixir: def.buildCostType === 'elixir' ? state.elixir - def.baseCost : state.elixir,
      buildings: [...state.buildings, newBuilding],
    },
  };
}

export function collectResource(
  state: VillageState,
  buildingId: string
): { state: VillageState; amount: number; resourceType: 'gold' | 'elixir' | null } {
  const b = state.buildings.find((x) => x.id === buildingId);
  if (!b || (b.type !== 'gold_mine' && b.type !== 'elixir_collector')) {
    return { state, amount: 0, resourceType: null };
  }
  const amount = Math.floor(b.storedResource);
  if (amount <= 0) return { state, amount: 0, resourceType: null };

  const cap = getStorageCapacity(state);
  const isGold = b.type === 'gold_mine';
  const current = isGold ? state.gold : state.elixir;
  const maxCap = isGold ? cap.gold : cap.elixir;
  const space = Math.max(0, maxCap - current);
  const taken = Math.min(amount, space);
  if (taken <= 0) {
    return { state, amount: 0, resourceType: isGold ? 'gold' : 'elixir' };
  }

  return {
    amount: taken,
    resourceType: isGold ? 'gold' : 'elixir',
    state: {
      ...state,
      gold: isGold ? state.gold + taken : state.gold,
      elixir: isGold ? state.elixir : state.elixir + taken,
      buildings: state.buildings.map((x) =>
        x.id === buildingId ? { ...x, storedResource: x.storedResource - taken } : x
      ),
    },
  };
}

export function collectAllResources(state: VillageState): { state: VillageState; gold: number; elixir: number } {
  let next = state;
  let gold = 0;
  let elixir = 0;
  for (const b of state.buildings) {
    if (b.type === 'gold_mine' || b.type === 'elixir_collector') {
      const res = collectResource(next, b.id);
      next = res.state;
      if (res.resourceType === 'gold') gold += res.amount;
      if (res.resourceType === 'elixir') elixir += res.amount;
    }
  }
  return { state: next, gold, elixir };
}

export function tickVillage(
  state: VillageState,
  now = Date.now()
): {
  state: VillageState;
  completedUpgrades: string[];
  trainedTroops: TroopType[];
  labFinished: TroopType | null;
  wallsAutoUpgraded: number;
} {
  const completedUpgrades: string[] = [];
  let changed = false;

  const buildings = state.buildings.map((b) => {
    let nextB = b;
    // Complete upgrade
    if (b.upgradeEndTime !== null && now >= b.upgradeEndTime) {
      changed = true;
      completedUpgrades.push(b.id);
      nextB = {
        ...nextB,
        level: b.upgradeTargetLevel ?? b.level,
        upgradeEndTime: null,
        upgradeTargetLevel: null,
      };
    }
    // Produce resources
    if (nextB.type === 'gold_mine' || nextB.type === 'elixir_collector') {
      const elapsedSec = Math.max(0, (now - nextB.lastCollectTime) / 1000);
      if (elapsedSec >= 1) {
        const stat = getBuildingStatAtLevel(nextB.type, nextB.level);
        const produced = (stat.productionRatePerMin / 60) * elapsedSec;
        const nextStored = Math.min(stat.localStorageCap, nextB.storedResource + produced);
        if (nextStored !== nextB.storedResource || elapsedSec >= 1) {
          changed = true;
          nextB = {
            ...nextB,
            storedResource: nextStored,
            lastCollectTime: now,
          };
        }
      }
    }
    return nextB;
  });

  // Process training queue
  const trainedTroops: TroopType[] = [];
  const nextTroops = { ...state.troops };
  const nextQueue = [];
  for (const item of state.trainingQueue) {
    if (now >= item.finishTime) {
      changed = true;
      nextTroops[item.troopType] = (nextTroops[item.troopType] || 0) + 1;
      trainedTroops.push(item.troopType);
    } else {
      nextQueue.push(item);
    }
  }

  // Process lab upgrade
  let nextLab = state.labUpgrade;
  let nextTroopLevels = state.troopLevels;
  let labFinished: TroopType | null = null;
  if (state.labUpgrade && now >= state.labUpgrade.endTime) {
    changed = true;
    labFinished = state.labUpgrade.troopType;
    nextTroopLevels = {
      ...state.troopLevels,
      [state.labUpgrade.troopType]: state.labUpgrade.targetLevel,
    };
    nextLab = null;
  }

  let nextState: VillageState = changed
    ? {
        ...state,
        buildings,
        troops: nextTroops,
        troopLevels: nextTroopLevels,
        trainingQueue: nextQueue,
        labUpgrade: nextLab,
        lastSavedAt: now,
      }
    : state;

  let wallsAutoUpgraded = 0;
  if (nextState.settings.autoUpgradeWalls) {
    const autoWall = upgradeAllWallsToMax(nextState);
    if (autoWall.upgraded > 0) {
      nextState = autoWall.state;
      wallsAutoUpgraded = autoWall.upgraded;
      changed = true;
    }
  }

  if (!changed) return { state, completedUpgrades, trainedTroops, labFinished, wallsAutoUpgraded };

  return {
    state: nextState,
    completedUpgrades,
    trainedTroops,
    labFinished,
    wallsAutoUpgraded,
  };
}

export function queueTroopTraining(
  state: VillageState,
  troopType: TroopType,
  now = Date.now()
): { ok: boolean; reason?: string; state: VillageState } {
  const def = TROOP_DEFS[troopType];
  const thLevel = getTownHallLevel(state);
  const barracksLevel = getMaxBarracksLevel(state);
  if (thLevel < def.unlockTH || barracksLevel < def.unlockBarracksLevel) {
    return {
      ok: false,
      reason: `Butuh TH Lv.${def.unlockTH} & Barracks Lv.${def.unlockBarracksLevel}`,
      state,
    };
  }
  const used = getArmyUsed(state);
  const cap = getArmyCapacity(state);
  if (used + def.housingSpace > cap) {
    return { ok: false, reason: 'Kapasitas Army Camp penuh', state };
  }
  // Modern Clash of Clans standard: troop training is 100% FREE (0 Elixir)
  const lastEnd = state.trainingQueue.length > 0
    ? Math.max(now, state.trainingQueue[state.trainingQueue.length - 1].finishTime)
    : now;
  const finishTime = lastEnd + def.trainTimeSec * 1000;

  return {
    ok: true,
    state: {
      ...state,
      trainingQueue: [
        ...state.trainingQueue,
        { id: nextId('trn'), troopType, finishTime, durationSec: def.trainTimeSec },
      ],
    },
  };
}

export function quickFillArmyCamp(
  state: VillageState,
  instantReady = true,
  now = Date.now()
): { ok: boolean; reason?: string; added: number; state: VillageState } {
  const cap = getArmyCapacity(state);
  const used = getArmyUsed(state);
  let spaceLeft = cap - used;

  if (spaceLeft <= 0) {
    return { ok: false, reason: 'Kapasitas Army Camp sudah penuh', added: 0, state };
  }

  const thLevel = getTownHallLevel(state);
  const barracksLevel = getMaxBarracksLevel(state);

  const isUnlocked = (t: TroopType) => {
    const d = TROOP_DEFS[t];
    return thLevel >= d.unlockTH && barracksLevel >= d.unlockBarracksLevel;
  };

  const toAdd: Record<TroopType, number> = {
    barbarian: 0,
    archer: 0,
    giant: 0,
    goblin: 0,
    wizard: 0,
    healer: 0,
    balloon: 0,
    dragon: 0,
  };

  let addedTotal = 0;

  // 1. Air spearhead: Dragons (12 space each) if unlocked and sufficient space
  if (isUnlocked('dragon') && spaceLeft >= 24) {
    const numDragons = Math.min(2, Math.floor(spaceLeft / 24));
    toAdd.dragon += numDragons;
    spaceLeft -= numDragons * 12;
    addedTotal += numDragons;
  }

  // 2. High damage air: Balloons (5 space each) if unlocked
  if (isUnlocked('balloon') && spaceLeft >= 15) {
    const numBalloons = Math.min(2, Math.floor(spaceLeft / 15));
    toAdd.balloon += numBalloons;
    spaceLeft -= numBalloons * 5;
    addedTotal += numBalloons;
  }

  // 3. Tank frontliner: Giants (5 space each)
  if (isUnlocked('giant') && spaceLeft >= 10) {
    const numGiants = Math.min(4, Math.floor(spaceLeft / 8));
    toAdd.giant += numGiants;
    spaceLeft -= numGiants * 5;
    addedTotal += numGiants;
  }

  // 4. Area splash: Wizards (4 space each)
  if (isUnlocked('wizard') && spaceLeft >= 8) {
    const numWizards = Math.min(6, Math.floor(spaceLeft / 6));
    toAdd.wizard += numWizards;
    spaceLeft -= numWizards * 4;
    addedTotal += numWizards;
  }

  // 5. Fill remaining space evenly between Archers & Barbarians (1 space each)
  while (spaceLeft > 0) {
    if (isUnlocked('archer') && (spaceLeft % 2 === 1 || !isUnlocked('barbarian'))) {
      toAdd.archer += 1;
      spaceLeft -= 1;
      addedTotal += 1;
    } else if (isUnlocked('barbarian')) {
      toAdd.barbarian += 1;
      spaceLeft -= 1;
      addedTotal += 1;
    } else {
      break;
    }
  }

  if (addedTotal === 0) {
    return { ok: false, reason: 'Tidak ada pasukan yang cocok untuk sisa ruang', added: 0, state };
  }

  if (instantReady) {
    const nextTroops = { ...state.troops };
    for (const [t, count] of Object.entries(toAdd) as Array<[TroopType, number]>) {
      nextTroops[t] = (nextTroops[t] || 0) + count;
    }
    return {
      ok: true,
      added: addedTotal,
      state: {
        ...state,
        troops: nextTroops,
      },
    };
  }

  // Otherwise queue them up
  let nextQueue = [...state.trainingQueue];
  let lastEnd = nextQueue.length > 0 ? Math.max(now, nextQueue[nextQueue.length - 1].finishTime) : now;
  for (const [t, count] of Object.entries(toAdd) as Array<[TroopType, number]>) {
    const dur = TROOP_DEFS[t].trainTimeSec;
    for (let i = 0; i < count; i++) {
      lastEnd += dur * 1000;
      nextQueue.push({ id: nextId('trn'), troopType: t, finishTime: lastEnd, durationSec: dur });
    }
  }

  return {
    ok: true,
    added: addedTotal,
    state: {
      ...state,
      trainingQueue: nextQueue,
    },
  };
}

export function clearArmyCamp(state: VillageState): { state: VillageState; cleared: number } {
  let cleared = 0;
  const nextTroops = { ...state.troops };
  for (const t of Object.keys(nextTroops) as TroopType[]) {
    cleared += nextTroops[t] || 0;
    nextTroops[t] = 0;
  }
  return {
    cleared,
    state: {
      ...state,
      troops: nextTroops,
      trainingQueue: [],
    },
  };
}

export function startTroopUpgrade(
  state: VillageState,
  troopType: TroopType,
  now = Date.now()
): { ok: boolean; reason?: string; state: VillageState } {
  if (state.labUpgrade) {
    return { ok: false, reason: 'Laboratory sedang meneliti pasukan lain', state };
  }
  const def = TROOP_DEFS[troopType];
  const currentLvl = state.troopLevels[troopType] || 1;
  const lab = state.buildings.find((b) => b.type === 'laboratory');
  if (!lab) return { ok: false, reason: 'Bangun Laboratory dulu', state };
  if (currentLvl >= def.maxLevel) return { ok: false, reason: 'Level maksimal', state };
  const maxByLab = Math.min(def.maxLevel, lab.level + 1);
  if (currentLvl >= maxByLab) {
    return { ok: false, reason: `Upgrade Laboratory ke Lv.${lab.level + 1}`, state };
  }
  const stats = getTroopStatsAtLevel(troopType, currentLvl);
  if (state.elixir < stats.labUpgradeCost) {
    return { ok: false, reason: 'Elixir tidak cukup', state };
  }
  return {
    ok: true,
    state: {
      ...state,
      elixir: state.elixir - stats.labUpgradeCost,
      labUpgrade: {
        troopType,
        targetLevel: currentLvl + 1,
        endTime: now + stats.labUpgradeTimeSec * 1000,
      },
    },
  };
}

export function getMatchmakingCandidates(thLevel: number): EnemyVillageTemplate[] {
  const minTH = Math.max(1, thLevel - 1);
  const maxTH = Math.min(MAX_TH_LEVEL, thLevel + 1);
  const matched = ENEMY_VILLAGES.filter((v) => v.thLevel >= minTH && v.thLevel <= maxTH);
  return matched.length >= 3 ? matched : ENEMY_VILLAGES;
}

export function pickNextOpponent(
  thLevel: number,
  currentEnemyId?: string | null,
  randomFn: () => number = Math.random
): EnemyVillageTemplate {
  const pool = getMatchmakingCandidates(thLevel);
  const filtered = pool.length > 1 ? pool.filter((v) => v.id !== currentEnemyId) : pool;
  const idx = Math.floor(randomFn() * filtered.length);
  return filtered[Math.max(0, Math.min(filtered.length - 1, idx))];
}

export function buildBattleBuildings(enemy: EnemyVillageTemplate): BattleBuildingState[] {
  const nonDecor = enemy.buildings.filter((b) => {
    const def = BUILDING_DEFS[b.type];
    return !def.isWall && !def.isTrap && !def.isDecoration;
  });
  const totalLootCount = Math.max(1, nonDecor.length);

  return enemy.buildings.map((spec, idx) => {
    const def = BUILDING_DEFS[spec.type];
    const stat = getBuildingStatAtLevel(spec.type, spec.level);
    const pos = gridToWorld(spec.gridX, spec.gridZ, def.size);
    const isResource = spec.type === 'gold_mine' || spec.type === 'gold_storage' || spec.type === 'town_hall';
    const isElixir = spec.type === 'elixir_collector' || spec.type === 'elixir_storage' || spec.type === 'town_hall';

    const lootGold = def.isWall || def.isTrap || def.isDecoration
      ? 0
      : Math.round(enemy.rewardGold * (isResource ? 1.6 / totalLootCount : 0.45 / totalLootCount));
    const lootElixir = def.isWall || def.isTrap || def.isDecoration
      ? 0
      : Math.round(enemy.rewardElixir * (isElixir ? 1.6 / totalLootCount : 0.45 / totalLootCount));

    return {
      id: `eb_${idx}_${spec.type}`,
      type: spec.type,
      level: spec.level,
      gridX: spec.gridX,
      gridZ: spec.gridZ,
      size: def.size,
      worldX: pos.x,
      worldZ: pos.z,
      hp: stat.hp,
      maxHp: stat.hp,
      destroyed: false,
      isWall: Boolean(def.isWall),
      isTrap: Boolean(def.isTrap),
      isDecoration: Boolean(def.isDecoration),
      countsForDestruction: !def.isWall && !def.isTrap && !def.isDecoration,
      lootGold,
      lootElixir,
      lootedGold: 0,
      lootedElixir: 0,
      fireCooldown: 0.4 + (idx % 5) * 0.12,
      damage: stat.damage,
      range: (def.range || 0) * TILE_SIZE,
      fireRate: def.fireRate || 1,
      splashRadius: (def.splashRadius || 0) * TILE_SIZE,
      canAir: Boolean(def.canAir),
      canGround: Boolean(def.canGround),
      aimAngle: 0,
      recoil: 0,
      hitFlash: 0,
      trapTriggered: false,
    };
  });
}

export function calculateStars(destructionPercent: number, townHallDestroyed: boolean): number {
  if (destructionPercent >= 100) return 3;
  let stars = 0;
  if (townHallDestroyed) stars += 1;
  if (destructionPercent >= 50) stars += 1;
  return stars;
}

export function computeBattleResult(
  enemy: EnemyVillageTemplate,
  buildings: BattleBuildingState[],
  troopsRemaining: number,
  troopsDeployed: number,
  durationSec: number
): BattleResult {
  const countable = buildings.filter((b) => b.countsForDestruction);
  const destroyed = countable.filter((b) => b.destroyed);
  const totalBuildings = Math.max(1, countable.length);
  const destructionPercent = Math.min(100, Math.round((destroyed.length / totalBuildings) * 100));
  const th = buildings.find((b) => b.type === 'town_hall');
  const townHallDestroyed = Boolean(th && th.destroyed);
  const stars = calculateStars(destructionPercent, townHallDestroyed);

  const ratio = destroyed.length / totalBuildings;
  const goldLooted = stars === 3 ? enemy.rewardGold : Math.min(enemy.rewardGold, Math.round(enemy.rewardGold * Math.max(ratio, townHallDestroyed ? 0.35 : ratio)));
  const elixirLooted = stars === 3 ? enemy.rewardElixir : Math.min(enemy.rewardElixir, Math.round(enemy.rewardElixir * Math.max(ratio, townHallDestroyed ? 0.35 : ratio)));

  const trophyDelta = stars > 0 ? Math.round((enemy.trophyReward * stars) / 3) : -Math.max(4, Math.round(enemy.trophyReward * 0.25));

  return {
    enemyId: enemy.id,
    enemyName: enemy.name,
    enemyTH: enemy.thLevel,
    stars,
    destructionPercent,
    townHallDestroyed,
    goldLooted,
    elixirLooted,
    trophyDelta,
    buildingsDestroyed: destroyed.length,
    totalBuildings: countable.length,
    troopsRemaining,
    troopsDeployed,
    durationSec: Math.round(durationSec),
  };
}

export function applyBattleResult(state: VillageState, result: BattleResult): VillageState {
  const cap = getStorageCapacity(state);
  return {
    ...state,
    gold: Math.min(cap.gold, state.gold + result.goldLooted),
    elixir: Math.min(cap.elixir, state.elixir + result.elixirLooted),
    trophies: Math.max(0, state.trophies + result.trophyDelta),
    totalWins: state.totalWins + (result.stars > 0 ? 1 : 0),
    totalStars: state.totalStars + result.stars,
  };
}

export function saveVillageToStorage(state: VillageState): void {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify({ ...state, lastSavedAt: Date.now() }));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function migrateVillageGrid(state: VillageState): VillageState {
  const savedSize = typeof state.gridSize === 'number' && state.gridSize > 0 ? state.gridSize : 24;
  if (savedSize >= GRID_SIZE) {
    return state.gridSize === GRID_SIZE ? state : { ...state, gridSize: GRID_SIZE };
  }
  const offset = Math.floor((GRID_SIZE - savedSize) / 2);
  const migratedBuildings = state.buildings.map((b) => {
    const size = BUILDING_DEFS[b.type]?.size ?? 1;
    const gx = Math.max(1, Math.min(GRID_SIZE - 1 - size, b.gridX + offset));
    const gz = Math.max(1, Math.min(GRID_SIZE - 1 - size, b.gridZ + offset));
    return { ...b, gridX: gx, gridZ: gz };
  });
  return {
    ...state,
    gridSize: GRID_SIZE,
    buildings: migratedBuildings,
  };
}

export function loadVillageFromStorage(): VillageState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<VillageState>;
    if (!parsed || !Array.isArray(parsed.buildings) || parsed.buildings.length === 0) return null;
    const fallback = createInitialVillage();
    const merged: VillageState = {
      ...fallback,
      ...parsed,
      gridSize: typeof parsed.gridSize === 'number' ? parsed.gridSize : 24,
      defenseLog: Array.isArray(parsed.defenseLog) ? parsed.defenseLog : [],
      autoRaidEnabled: typeof parsed.autoRaidEnabled === 'boolean' ? parsed.autoRaidEnabled : true,
      nextRaidAt: typeof parsed.nextRaidAt === 'number' ? parsed.nextRaidAt : Date.now() + 90_000,
      troops: { ...fallback.troops, ...(parsed.troops || {}) },
      troopLevels: { ...fallback.troopLevels, ...(parsed.troopLevels || {}) },
      settings: { ...fallback.settings, ...(parsed.settings || {}) },
    };
    return migrateVillageGrid(merged);
  } catch {
    return null;
  }
}

export function buildWallsAroundTownHall(
  state: VillageState,
  now = Date.now()
): { state: VillageState; placed: number; reason?: string } {
  const th = state.buildings.find((b) => b.type === 'town_hall');
  if (!th) return { state, placed: 0, reason: 'Town Hall tidak ditemukan' };
  const thLevel = th.level;
  const maxAllowed = getMaxAllowedCount('wall', thLevel);
  const wallCost = BUILDING_DEFS.wall.baseCost;

  let next = state;
  let placed = 0;

  // Build ring at distance 1 around TH footprint (3x3 -> ring covers x1..x2, z1..z2)
  const x1 = th.gridX - 1;
  const z1 = th.gridZ - 1;
  const x2 = th.gridX + 3;
  const z2 = th.gridZ + 3;

  const ringCells: Array<{ gx: number; gz: number }> = [];
  for (let x = x1; x <= x2; x++) {
    ringCells.push({ gx: x, gz: z1 });
    ringCells.push({ gx: x, gz: z2 });
  }
  for (let z = z1 + 1; z < z2; z++) {
    ringCells.push({ gx: x1, gz: z });
    ringCells.push({ gx: x2, gz: z });
  }

  for (const cell of ringCells) {
    if (getBuildingCount(next, 'wall') >= maxAllowed) break;
    if (next.gold < wallCost) break;
    if (!canPlaceAt(next.buildings, cell.gx, cell.gz, 1)) continue;
    const res = buyBuilding(next, 'wall', cell.gx, cell.gz, now);
    if (res.ok) {
      next = res.state;
      placed += 1;
    }
  }

  if (placed === 0) {
    if (getBuildingCount(state, 'wall') >= maxAllowed) {
      return { state, placed: 0, reason: `Batas maksimal pagar (${maxAllowed}) tercapai` };
    }
    if (state.gold < wallCost) {
      return { state, placed: 0, reason: 'Gold tidak cukup untuk membangun pagar' };
    }
    return { state, placed: 0, reason: 'Area di sekitar Town Hall sudah penuh pagar/bangunan' };
  }
  return { state: next, placed };
}

export function upgradeAllWallsAtLevel(
  state: VillageState,
  fromLevel: number
): { state: VillageState; upgraded: number; spentGold: number; reason?: string } {
  const thLevel = getTownHallLevel(state);
  const maxLvl = getMaxAllowedLevel('wall', thLevel);
  if (fromLevel >= maxLvl) {
    return { state, upgraded: 0, spentGold: 0, reason: `Tingkatkan Town Hall untuk upgrade pagar melewati Lv.${maxLvl}` };
  }
  const unitCost = getBuildingStatAtLevel('wall', fromLevel).upgradeCost;
  let gold = state.gold;
  let upgraded = 0;
  const buildings = state.buildings.map((b) => {
    if (b.type === 'wall' && b.level === fromLevel && gold >= unitCost) {
      gold -= unitCost;
      upgraded += 1;
      return { ...b, level: fromLevel + 1 };
    }
    return b;
  });
  if (upgraded === 0) {
    return { state, upgraded: 0, spentGold: 0, reason: `Gold tidak cukup (butuh ${unitCost}/pagar)` };
  }
  return {
    state: { ...state, gold, buildings },
    upgraded,
    spentGold: state.gold - gold,
  };
}

export function getWallUpgradeSummary(state: VillageState): {
  totalWalls: number;
  upgradableCount: number;
  maxWallLevel: number;
  minLevel: number;
  nextUnitCost: number;
  canAffordOne: boolean;
} {
  const thLevel = getTownHallLevel(state);
  const maxWallLevel = getMaxAllowedLevel('wall', thLevel);
  const walls = state.buildings.filter((b) => b.type === 'wall');
  const upgradable = walls.filter((b) => b.level < maxWallLevel);
  const minLevel = upgradable.length > 0 ? Math.min(...upgradable.map((w) => w.level)) : maxWallLevel;
  const nextUnitCost = upgradable.length > 0 ? getBuildingStatAtLevel('wall', minLevel).upgradeCost : 0;
  return {
    totalWalls: walls.length,
    upgradableCount: upgradable.length,
    maxWallLevel,
    minLevel,
    nextUnitCost,
    canAffordOne: upgradable.length > 0 && state.gold >= nextUnitCost,
  };
}

export function upgradeAllWallsToMax(
  state: VillageState
): { state: VillageState; upgraded: number; spentGold: number; maxReachedLevel: number; reason?: string } {
  const thLevel = getTownHallLevel(state);
  const maxWallLevel = getMaxAllowedLevel('wall', thLevel);
  const buildings = state.buildings.map((b) => ({ ...b }));
  const wallIndices = buildings
    .map((b, idx) => (b.type === 'wall' ? idx : -1))
    .filter((idx) => idx >= 0);

  if (wallIndices.length === 0) {
    return { state, upgraded: 0, spentGold: 0, maxReachedLevel: 0, reason: 'Belum ada pagar di desa' };
  }

  let gold = state.gold;
  let upgraded = 0;
  let highestLevel = 0;

  while (true) {
    // Pick lowest-level upgradable wall first so all walls progress evenly
    let lowestIdx = -1;
    let lowestLvl = maxWallLevel;
    for (const idx of wallIndices) {
      const w = buildings[idx];
      if (w.level < lowestLvl) {
        lowestLvl = w.level;
        lowestIdx = idx;
      }
    }
    if (lowestIdx < 0) break;
    const cost = getBuildingStatAtLevel('wall', lowestLvl).upgradeCost;
    if (gold < cost) break;
    gold -= cost;
    buildings[lowestIdx].level += 1;
    highestLevel = Math.max(highestLevel, buildings[lowestIdx].level);
    upgraded += 1;
  }

  if (upgraded === 0) {
    const anyUpgradable = wallIndices.some((idx) => buildings[idx].level < maxWallLevel);
    if (!anyUpgradable) {
      return {
        state,
        upgraded: 0,
        spentGold: 0,
        maxReachedLevel: maxWallLevel,
        reason: `Semua pagar sudah Lv.${maxWallLevel} (batas TH ${thLevel})`,
      };
    }
    const minLvl = Math.min(...wallIndices.map((idx) => buildings[idx].level));
    const need = getBuildingStatAtLevel('wall', minLvl).upgradeCost;
    return {
      state,
      upgraded: 0,
      spentGold: 0,
      maxReachedLevel: minLvl,
      reason: `Gold tidak cukup (butuh ${need}/pagar)`,
    };
  }

  return {
    state: { ...state, gold, buildings },
    upgraded,
    spentGold: state.gold - gold,
    maxReachedLevel: highestLevel,
  };
}

export function buildPlayerDefenseBuildings(state: VillageState): BattleBuildingState[] {
  return state.buildings.map((spec, idx) => {
    const def = BUILDING_DEFS[spec.type];
    const stat = getBuildingStatAtLevel(spec.type, spec.level);
    const pos = gridToWorld(spec.gridX, spec.gridZ, def.size);
    return {
      id: spec.id,
      type: spec.type,
      level: spec.level,
      gridX: spec.gridX,
      gridZ: spec.gridZ,
      size: def.size,
      worldX: pos.x,
      worldZ: pos.z,
      hp: stat.hp,
      maxHp: stat.hp,
      destroyed: false,
      isWall: Boolean(def.isWall),
      isTrap: Boolean(def.isTrap),
      isDecoration: Boolean(def.isDecoration),
      countsForDestruction: !def.isWall && !def.isTrap && !def.isDecoration,
      lootGold: 0,
      lootElixir: 0,
      lootedGold: 0,
      lootedElixir: 0,
      fireCooldown: 0.35 + (idx % 5) * 0.1,
      damage: stat.damage,
      range: (def.range || 0) * TILE_SIZE,
      fireRate: def.fireRate || 1,
      splashRadius: (def.splashRadius || 0) * TILE_SIZE,
      canAir: Boolean(def.canAir),
      canGround: Boolean(def.canGround),
      aimAngle: 0,
      recoil: 0,
      hitFlash: 0,
      trapTriggered: false,
    };
  });
}

const RAIDER_NAMES = [
  'Goblin Raider',
  'Shadow Clan',
  'Iron Wolves',
  'Red Banner',
  'Stone Vanguard',
  'Storm Knights',
  'Crimson Horde',
  'Desert Bandits',
];

export function generateEnemyRaidWave(
  thLevel: number,
  randomFn: () => number = Math.random
): { attackerName: string; troops: Array<{ type: TroopType; level: number }> } {
  const th = Math.max(1, Math.min(MAX_TH_LEVEL, thLevel));
  const attackerName = RAIDER_NAMES[Math.floor(randomFn() * RAIDER_NAMES.length)];
  const list: Array<{ type: TroopType; level: number }> = [];
  const push = (type: TroopType, count: number) => {
    const lvl = Math.max(1, Math.min(TROOP_DEFS[type].maxLevel, Math.ceil(th * 0.65)));
    for (let i = 0; i < count; i++) list.push({ type, level: lvl });
  };

  push('barbarian', 4 + th);
  push('archer', 3 + th);
  if (th >= 1) push('giant', Math.min(4, 1 + Math.floor(th / 2)));
  if (th >= 2) push('goblin', 2 + Math.floor(th / 2));
  if (th >= 3) push('wizard', Math.min(4, Math.floor(th / 2)));
  if (th >= 5) push('balloon', Math.min(3, Math.floor((th - 2) / 2)));
  if (th >= 7) push('dragon', Math.min(2, Math.floor((th - 4) / 2)));

  return { attackerName, troops: list };
}

export const AUTO_RAID_COOLDOWN_MS = 120_000;

export function applyDefenseResult(state: VillageState, entry: DefenseLogEntry): VillageState {
  return {
    ...state,
    gold: Math.max(0, state.gold - entry.goldLost),
    elixir: Math.max(0, state.elixir - entry.elixirLost),
    trophies: Math.max(0, state.trophies + entry.trophyDelta),
    nextRaidAt: Date.now() + AUTO_RAID_COOLDOWN_MS,
    defenseLog: [entry, ...(state.defenseLog || [])].slice(0, 12),
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s < 60) return `${s}d`;
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m < 60) return rem > 0 ? `${m}m ${rem}d` : `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}j ${m % 60}m`;
}
