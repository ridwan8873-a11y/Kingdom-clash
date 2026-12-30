import { BUILDING_DEFS, MAX_TH_LEVEL, getBuildingStatAtLevel } from './catalog';
import {
  canUpgradeBuilding,
  getBuilderStatus,
  getMaxAllowedLevel,
  getTownHallLevel,
  getWallUpgradeSummary,
} from './rules';
import { BuildingCategory, BuildingType, VillageState } from './types';

export interface UpgradePendingItem {
  id: string;
  type: BuildingType;
  name: string;
  category: BuildingCategory;
  level: number;
  nextLevel: number;
  maxLevelForTH: number;
  cost: number;
  costType: 'gold' | 'elixir';
  timeSec: number;
  canAfford: boolean;
  canStart: boolean;
  reason?: string;
  isTownHall: boolean;
}

export interface UpgradeActiveItem {
  id: string;
  type: BuildingType;
  name: string;
  level: number;
  targetLevel: number;
  upgradeEndTime: number;
}

export interface UpgradeMaxedItem {
  id: string;
  type: BuildingType;
  name: string;
  category: BuildingCategory;
  level: number;
  maxLevelForTH: number;
  isTownHall: boolean;
}

export interface WallGroupUpgradeSummary {
  totalWalls: number;
  pendingCount: number;
  maxedCount: number;
  lowestLevel: number;
  maxWallLevel: number;
  nextUnitCost: number;
  canAffordOne: boolean;
}

export interface VillageUpgradeOverview {
  thLevel: number;
  builders: { total: number; busy: number; available: number };
  upgrading: UpgradeActiveItem[];
  pending: UpgradePendingItem[];
  maxed: UpgradeMaxedItem[];
  walls: WallGroupUpgradeSummary;
  /** Number of pending non-wall buildings + 1 if any wall still needs upgrading */
  pendingBadgeCount: number;
  /** Number of pending buildings that can be afforded right now (+1 if at least one wall is affordable) */
  affordableCount: number;
  /** TH-scoped completion stats (excludes Town Hall itself so 100% is reachable before upgrading TH) */
  totalForTH: number;
  maxedForTH: number;
  completionPercent: number;
  allNonTHMaxed: boolean;
}

export function getVillageUpgradeOverview(state: VillageState): VillageUpgradeOverview {
  const thLevel = getTownHallLevel(state);
  const builders = getBuilderStatus(state);
  const wallSummary = getWallUpgradeSummary(state);

  const upgrading: UpgradeActiveItem[] = [];
  const pending: UpgradePendingItem[] = [];
  const maxed: UpgradeMaxedItem[] = [];

  let totalForTH = 0;
  let maxedForTH = 0;

  for (const b of state.buildings) {
    const def = BUILDING_DEFS[b.type];
    if (def.isDecoration || def.isWall) continue;

    const isTownHall = b.type === 'town_hall';
    const maxLevelForTH = isTownHall ? MAX_TH_LEVEL : getMaxAllowedLevel(b.type, thLevel);

    if (!isTownHall) {
      totalForTH += 1;
    }

    if (b.upgradeEndTime !== null) {
      upgrading.push({
        id: b.id,
        type: b.type,
        name: def.name,
        level: b.level,
        targetLevel: b.upgradeTargetLevel ?? b.level + 1,
        upgradeEndTime: b.upgradeEndTime,
      });
      continue;
    }

    if (b.level < maxLevelForTH) {
      const check = canUpgradeBuilding(state, b.id);
      const stat = getBuildingStatAtLevel(b.type, b.level);
      const costType = isTownHall ? 'gold' : def.buildCostType;
      const balance = costType === 'gold' ? state.gold : state.elixir;
      const canAfford = balance >= stat.upgradeCost;

      pending.push({
        id: b.id,
        type: b.type,
        name: def.name,
        category: def.category,
        level: b.level,
        nextLevel: b.level + 1,
        maxLevelForTH,
        cost: stat.upgradeCost,
        costType,
        timeSec: stat.upgradeTimeSec,
        canAfford,
        canStart: check.ok,
        reason: check.ok ? undefined : check.reason,
        isTownHall,
      });
    } else {
      if (!isTownHall) {
        maxedForTH += 1;
      }
      maxed.push({
        id: b.id,
        type: b.type,
        name: def.name,
        category: def.category,
        level: b.level,
        maxLevelForTH,
        isTownHall,
      });
    }
  }

  const walls: WallGroupUpgradeSummary = {
    totalWalls: wallSummary.totalWalls,
    pendingCount: wallSummary.upgradableCount,
    maxedCount: Math.max(0, wallSummary.totalWalls - wallSummary.upgradableCount),
    lowestLevel: wallSummary.minLevel,
    maxWallLevel: wallSummary.maxWallLevel,
    nextUnitCost: wallSummary.nextUnitCost,
    canAffordOne: wallSummary.canAffordOne,
  };

  if (walls.totalWalls > 0) {
    totalForTH += 1;
    if (walls.pendingCount === 0) {
      maxedForTH += 1;
    }
  }

  upgrading.sort((a, b) => a.upgradeEndTime - b.upgradeEndTime);

  // Ready/affordable first, then Town Hall milestone, then lower cost, then name
  pending.sort((a, b) => {
    if (a.canAfford !== b.canAfford) return a.canAfford ? -1 : 1;
    if (a.isTownHall !== b.isTownHall) return a.isTownHall ? -1 : 1;
    if (a.cost !== b.cost) return a.cost - b.cost;
    return a.name.localeCompare(b.name);
  });

  maxed.sort((a, b) => a.name.localeCompare(b.name) || a.level - b.level);

  const wallPendingUnit = walls.pendingCount > 0 ? 1 : 0;
  const wallAffordableUnit = walls.canAffordOne ? 1 : 0;
  const pendingBadgeCount = pending.length + wallPendingUnit;
  const affordableCount = pending.filter((item) => item.canAfford).length + wallAffordableUnit;
  const completionPercent = totalForTH > 0 ? Math.round((maxedForTH / totalForTH) * 100) : 100;
  const allNonTHMaxed =
    totalForTH > 0 && maxedForTH === totalForTH && upgrading.length === 0 && walls.pendingCount === 0;

  return {
    thLevel,
    builders,
    upgrading,
    pending,
    maxed,
    walls,
    pendingBadgeCount,
    affordableCount,
    totalForTH,
    maxedForTH,
    completionPercent,
    allNonTHMaxed,
  };
}
