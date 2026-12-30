import { BuildingType } from './types';

export const BARBARIAN_KING_CONFIG = {
  name: 'Barbarian King',
  attackHp: 1850,
  attackDamage: 110,
  defenseHp: 2200,
  defenseDamage: 130,
  attackSpeed: 1.05,
  moveSpeedTiles: 2.2,
  rangeTiles: 1.6,
  splashRadiusTiles: 1.2,
  ironFistDurationSec: 8.0,
  ironFistHeal: 650,
  ironFistDamageMultiplier: 2.0,
  ironFistSpeedMultiplier: 1.4,
  ironFistSummonCount: 4,
} as const;

export interface HeroStats {
  hp: number;
  maxHp: number;
  damage: number;
  moveSpeed: number;
}

export function applyIronFistBuff(
  current: HeroStats,
  baseDamage: number,
  baseSpeed: number
): HeroStats {
  return {
    hp: Math.min(current.maxHp, current.hp + BARBARIAN_KING_CONFIG.ironFistHeal),
    maxHp: current.maxHp,
    damage: Math.round(baseDamage * BARBARIAN_KING_CONFIG.ironFistDamageMultiplier),
    moveSpeed: baseSpeed * BARBARIAN_KING_CONFIG.ironFistSpeedMultiplier,
  };
}

export function revertIronFistBuff(
  current: HeroStats,
  baseDamage: number,
  baseSpeed: number
): HeroStats {
  return {
    hp: current.hp,
    maxHp: current.maxHp,
    damage: baseDamage,
    moveSpeed: baseSpeed,
  };
}

export interface DestructionJuiceProfile {
  primaryColor: number;
  secondaryColor: number;
  particleCount: number;
  trauma: number;
  hitstopSec: number;
  callout?: string;
}

export function getBuildingDestructionJuice(type: BuildingType): DestructionJuiceProfile {
  if (type === 'town_hall') {
    return {
      primaryColor: 0xfacc15,
      secondaryColor: 0xf97316,
      particleCount: 34,
      trauma: 0.65,
      hitstopSec: 0.065,
      callout: 'HANCUR!',
    };
  }
  if (type === 'wall') {
    return {
      primaryColor: 0xa8a29e,
      secondaryColor: 0x78716c,
      particleCount: 10,
      trauma: 0.12,
      hitstopSec: 0,
    };
  }
  if (
    type === 'cannon' ||
    type === 'mortar' ||
    type === 'archer_tower' ||
    type === 'wizard_tower'
  ) {
    return {
      primaryColor: 0xf97316,
      secondaryColor: 0x57534e,
      particleCount: 20,
      trauma: 0.3,
      hitstopSec: 0.03,
    };
  }
  if (type === 'gold_mine' || type === 'gold_storage') {
    return {
      primaryColor: 0xfbbf24,
      secondaryColor: 0x92400e,
      particleCount: 18,
      trauma: 0.22,
      hitstopSec: 0.02,
    };
  }
  if (type === 'elixir_collector' || type === 'elixir_storage' || type === 'laboratory') {
    return {
      primaryColor: 0xd946ef,
      secondaryColor: 0xa8a29e,
      particleCount: 18,
      trauma: 0.22,
      hitstopSec: 0.02,
    };
  }
  return {
    primaryColor: 0xb45309,
    secondaryColor: 0xa8a29e,
    particleCount: 16,
    trauma: 0.2,
    hitstopSec: 0,
  };
}

export function getDamageTextStyle(
  damage: number,
  options?: { isHero?: boolean; isMortar?: boolean; isHeal?: boolean }
): { color: string; fontSize: number; isCrit: boolean } {
  if (options?.isHeal) {
    return { color: '#4ade80', fontSize: 13, isCrit: false };
  }
  if (options?.isHero) {
    return { color: '#facc15', fontSize: 18, isCrit: true };
  }
  if (options?.isMortar || damage >= 60) {
    return { color: '#fb923c', fontSize: 17, isCrit: true };
  }
  return { color: '#fef08a', fontSize: 12, isCrit: false };
}
