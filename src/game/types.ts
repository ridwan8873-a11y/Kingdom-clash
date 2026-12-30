export type ResourceType = 'gold' | 'elixir';

export type BuildingCategory =
  | 'townhall'
  | 'resources'
  | 'army'
  | 'defenses'
  | 'traps'
  | 'decorations'
  | 'walls';

export type BuildingType =
  | 'town_hall'
  | 'gold_mine'
  | 'gold_storage'
  | 'elixir_collector'
  | 'elixir_storage'
  | 'barracks'
  | 'army_camp'
  | 'cannon'
  | 'archer_tower'
  | 'mortar'
  | 'wizard_tower'
  | 'wall'
  | 'laboratory'
  | 'builder_hut'
  | 'bomb'
  | 'spring_trap'
  | 'flag'
  | 'pine_tree'
  | 'fountain'
  | 'cottage'
  | 'windmill'
  | 'market_stall'
  | 'torch_pillar';

export type TroopType =
  | 'barbarian'
  | 'archer'
  | 'giant'
  | 'goblin'
  | 'wizard'
  | 'healer'
  | 'balloon'
  | 'dragon';

export type GameMode = 'title' | 'home' | 'scouting' | 'battle' | 'defense' | 'result' | 'defense_result' | 'trailer';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export interface DefenseLogEntry {
  id: string;
  attackerName: string;
  timestamp: number;
  stars: number; // stars attacker got (0 = full defense win!)
  destructionPercent: number;
  goldLost: number;
  elixirLost: number;
  trophyDelta: number;
  attackersDefeated: number;
  totalAttackers: number;
}

export interface BuildingDefinition {
  type: BuildingType;
  name: string;
  shortDesc: string;
  category: BuildingCategory;
  size: number; // footprint in grid tiles (size x size)
  buildCostType: ResourceType;
  baseCost: number;
  costMultiplier: number;
  baseHp: number;
  hpMultiplier: number;
  baseBuildTimeSec: number;
  timeMultiplier: number;
  maxLevelByTH: number[]; // index 0 = TH1 ... index 9 = TH10
  maxCountByTH: number[]; // index 0 = TH1 ... index 9 = TH10
  unlockTH: number;
  // Optional functional stats
  productionRatePerMin?: number; // base rate per min at level 1
  localStorageCap?: number; // collector buffer
  storageBonus?: number; // gold/elixir storage capacity at level 1
  armyCapBonus?: number; // army camp housing space at level 1
  damage?: number; // defense base dps
  range?: number; // tiles
  fireRate?: number; // seconds per shot
  splashRadius?: number; // tiles (mortar/wizard tower)
  isTrap?: boolean;
  isDecoration?: boolean;
  isWall?: boolean;
  canAir?: boolean;
  canGround?: boolean;
}

export interface TroopDefinition {
  type: TroopType;
  name: string;
  role: string;
  housingSpace: number;
  unlockBarracksLevel: number;
  unlockTH: number;
  baseCost: number; // elixir
  trainTimeSec: number;
  baseHp: number;
  baseDamage: number;
  attackSpeed: number; // seconds per attack
  moveSpeed: number; // tiles per second
  range: number; // tiles
  targetPreference: 'any' | 'defense' | 'resource' | 'ally';
  isFlying: boolean;
  isRanged: boolean;
  isHealer?: boolean;
  splashRadius?: number;
  color: string;
  accentColor: string;
  maxLevel: number;
  labUpgradeCost: number;
  labUpgradeTimeSec: number;
}

export interface PlacedBuilding {
  id: string;
  type: BuildingType;
  level: number;
  gridX: number; // top-left corner X in 0..GRID_SIZE-1
  gridZ: number; // top-left corner Z in 0..GRID_SIZE-1
  upgradeEndTime: number | null; // epoch ms when upgrade/build finishes
  upgradeTargetLevel: number | null;
  storedResource: number; // uncollected gold/elixir for mines/collectors
  lastCollectTime: number; // epoch ms
}

export interface TrainingItem {
  id: string;
  troopType: TroopType;
  finishTime: number; // epoch ms
  durationSec: number;
}

export interface LabUpgradeState {
  troopType: TroopType;
  targetLevel: number;
  endTime: number; // epoch ms
}

export interface GameSettings {
  quality: GraphicsQuality;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  autoUpgradeWalls: boolean;
}

export interface VillageState {
  version: number;
  gridSize?: number;
  gold: number;
  elixir: number;
  trophies: number;
  buildings: PlacedBuilding[];
  troops: Record<TroopType, number>;
  troopLevels: Record<TroopType, number>;
  trainingQueue: TrainingItem[];
  labUpgrade: LabUpgradeState | null;
  lastSavedAt: number;
  totalWins: number;
  totalStars: number;
  defenseLog: DefenseLogEntry[];
  autoRaidEnabled: boolean;
  nextRaidAt: number;
  settings: GameSettings;
}

export interface EnemyBuildingSpec {
  type: BuildingType;
  level: number;
  gridX: number;
  gridZ: number;
}

export interface EnemyVillageTemplate {
  id: string;
  name: string;
  theme: 'forest' | 'meadow' | 'stone' | 'royal' | 'volcanic' | 'desert';
  difficulty: 'Easy' | 'Medium' | 'Hard' | 'Expert' | 'Legend';
  thLevel: number;
  rewardGold: number;
  rewardElixir: number;
  trophyReward: number;
  description: string;
  buildings: EnemyBuildingSpec[];
}

export interface BattleBuildingState {
  id: string;
  type: BuildingType;
  level: number;
  gridX: number;
  gridZ: number;
  size: number;
  worldX: number;
  worldZ: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  isWall: boolean;
  isTrap: boolean;
  isDecoration: boolean;
  countsForDestruction: boolean;
  lootGold: number;
  lootElixir: number;
  lootedGold: number;
  lootedElixir: number;
  fireCooldown: number;
  damage: number;
  range: number;
  fireRate: number;
  splashRadius: number;
  canAir: boolean;
  canGround: boolean;
  aimAngle: number;
  recoil: number;
  hitFlash: number;
  trapTriggered?: boolean;
}

export interface BattleTroopState {
  id: string;
  type: TroopType;
  level: number;
  x: number;
  z: number;
  y: number;
  hp: number;
  maxHp: number;
  damage: number;
  attackSpeed: number;
  moveSpeed: number;
  range: number;
  targetPreference: 'any' | 'defense' | 'resource' | 'ally';
  isFlying: boolean;
  isRanged: boolean;
  isHealer: boolean;
  splashRadius: number;
  targetId: string | null;
  attackCooldown: number;
  attackAnim: number;
  facing: number;
  hitFlash: number;
  alive: boolean;
  deathTimer: number; // > 0 while playing KO animation
}

export interface BattleProjectileState {
  id: string;
  kind: 'cannonball' | 'arrow' | 'mortar' | 'fireball' | 'magic' | 'heal' | 'bomb_drop';
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  x: number;
  y: number;
  z: number;
  progress: number;
  speed: number;
  arcHeight: number;
  damage: number;
  splashRadius: number;
  isFriendly: boolean; // true = troop projectile, false = defense projectile
  targetId: string;
  color: string;
}

export interface BattleResult {
  enemyId: string;
  enemyName: string;
  enemyTH: number;
  stars: number;
  destructionPercent: number;
  townHallDestroyed: boolean;
  goldLooted: number;
  elixirLooted: number;
  trophyDelta: number;
  buildingsDestroyed: number;
  totalBuildings: number;
  troopsRemaining: number;
  troopsDeployed: number;
  durationSec: number;
}
