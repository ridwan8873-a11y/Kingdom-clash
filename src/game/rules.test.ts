import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBattleResult,
  buildBattleBuildings,
  buyBuilding,
  calculateStars,
  canPlaceAt,
  canUpgradeBuilding,
  collectResource,
  computeBattleResult,
  createInitialVillage,
  getArmyCapacity,
  getArmyUsed,
  getBuilderStatus,
  getStorageCapacity,
  getTownHallLevel,
  pickNextOpponent,
  queueTroopTraining,
  startBuildingUpgrade,
  startTroopUpgrade,
  tickVillage,
} from './rules';
import { ENEMY_VILLAGES } from './enemyVillages';
import { BUILDING_DEFS } from './catalog';

test('initial village includes all 12 core buildings without overlapping footprints', () => {
  const v = createInitialVillage(1000);
  const types = new Set(v.buildings.map((b) => b.type));
  const required = [
    'town_hall',
    'gold_mine',
    'gold_storage',
    'elixir_collector',
    'elixir_storage',
    'barracks',
    'army_camp',
    'cannon',
    'archer_tower',
    'wall',
    'laboratory',
    'builder_hut',
  ];
  for (const req of required) {
    assert.ok(types.has(req as any), `missing starter building ${req}`);
  }
  for (const b of v.buildings) {
    const size = BUILDING_DEFS[b.type].size;
    assert.ok(canPlaceAt(v.buildings, b.gridX, b.gridZ, size, b.id), `building ${b.type} overlaps or out of bounds`);
  }
});

test('enemy villages contain >= 20 unique layouts spanning TH1-TH10', () => {
  assert.ok(ENEMY_VILLAGES.length >= 20, `expected >= 20 enemy villages, got ${ENEMY_VILLAGES.length}`);
  const ids = new Set(ENEMY_VILLAGES.map((e) => e.id));
  assert.equal(ids.size, ENEMY_VILLAGES.length, 'enemy village IDs must be unique');
  const ths = new Set(ENEMY_VILLAGES.map((e) => e.thLevel));
  for (let t = 1; t <= 10; t++) {
    assert.ok(ths.has(t), `missing enemy village for TH ${t}`);
  }
  const first = pickNextOpponent(1, null, () => 0);
  const second = pickNextOpponent(1, first.id, () => 0);
  assert.notEqual(first.id, second.id, 'pickNextOpponent must skip current opponent');
});

test('building upgrade respects TH caps, builders, and resources', () => {
  const now = 10000;
  let v = createInitialVillage(now);
  v.gold = 10000;
  v.elixir = 10000;

  const cannon = v.buildings.find((b) => b.type === 'cannon')!;
  const th = v.buildings.find((b) => b.type === 'town_hall')!;
  const check = canUpgradeBuilding(v, cannon.id);
  assert.equal(check.ok, true);

  v = startBuildingUpgrade(v, cannon.id, now);
  assert.equal(getBuilderStatus(v).busy, 1);
  assert.equal(getBuilderStatus(v).available, 1);

  // Start second upgrade using second builder
  v = startBuildingUpgrade(v, th.id, now);
  assert.equal(getBuilderStatus(v).busy, 2);
  assert.equal(getBuilderStatus(v).available, 0);

  // Third upgrade should fail because no builder is free
  const archerTower = v.buildings.find((b) => b.type === 'archer_tower')!;
  const blocked = canUpgradeBuilding(v, archerTower.id);
  assert.equal(blocked.ok, false);

  // Fast forward past upgrade completion
  const ticked = tickVillage(v, now + 60_000);
  assert.equal(getBuilderStatus(ticked.state).busy, 0);
  assert.equal(getTownHallLevel(ticked.state), 2);
  assert.equal(ticked.state.buildings.find((b) => b.id === cannon.id)!.level, 2);
});

test('shop prevents buying locked TH buildings and enforces counts', () => {
  const v = createInitialVillage(0);
  v.gold = 50000;
  v.elixir = 50000;
  const mortar = buyBuilding(v, 'mortar');
  assert.equal(mortar.ok, false, 'Mortar should be locked at TH1');
  const wall = buyBuilding(v, 'wall');
  assert.equal(wall.ok, true, 'Wall should be purchasable at TH1');
});

test('resource production and collection obey storage caps', () => {
  const now = 1000;
  let v = createInitialVillage(now);
  const mine = v.buildings.find((b) => b.type === 'gold_mine')!;
  const ticked = tickVillage(v, now + 120_000);
  const producedMine = ticked.state.buildings.find((b) => b.id === mine.id)!;
  assert.ok(producedMine.storedResource > mine.storedResource);

  const collected = collectResource(ticked.state, mine.id);
  assert.ok(collected.amount > 0);
  assert.ok(collected.state.gold <= getStorageCapacity(collected.state).gold);
});

test('army training queue respects camp capacity and completes troops', () => {
  const now = 5000;
  let v = createInitialVillage(now);
  assert.equal(getArmyCapacity(v), 20);
  assert.equal(getArmyUsed(v), 19); // 8 barbs + 6 archers + 1 giant (5)

  const queued = queueTroopTraining(v, 'barbarian', now);
  assert.equal(queued.ok, true);
  assert.equal(getArmyUsed(queued.state), 20);

  const overCap = queueTroopTraining(queued.state, 'barbarian', now);
  assert.equal(overCap.ok, false, 'should reject troop over army camp cap');

  const done = tickVillage(queued.state, now + 10_000);
  assert.equal(done.state.troops.barbarian, 9);
  assert.equal(done.state.trainingQueue.length, 0);
});

test('laboratory troop upgrade completes properly', () => {
  const now = 1000;
  let v = createInitialVillage(now);
  v.elixir = 5000;
  const started = startTroopUpgrade(v, 'barbarian', now);
  assert.equal(started.ok, true);
  const ticked = tickVillage(started.state, now + 30_000);
  assert.equal(ticked.state.troopLevels.barbarian, 2);
  assert.equal(ticked.state.labUpgrade, null);
});

test('battle stars, loot, and trophies calculate accurately', () => {
  assert.equal(calculateStars(20, false), 0);
  assert.equal(calculateStars(20, true), 1);
  assert.equal(calculateStars(55, false), 1);
  assert.equal(calculateStars(55, true), 2);
  assert.equal(calculateStars(100, true), 3);

  const enemy = ENEMY_VILLAGES[0];
  const buildings = buildBattleBuildings(enemy);
  buildings.forEach((b) => {
    if (b.countsForDestruction) b.destroyed = true;
  });
  const res = computeBattleResult(enemy, buildings, 5, 10, 42);
  assert.equal(res.stars, 3);
  assert.equal(res.destructionPercent, 100);
  assert.equal(res.goldLooted, enemy.rewardGold);

  const base = createInitialVillage(0);
  const updated = applyBattleResult(base, res);
  assert.ok(updated.trophies > base.trophies);
  assert.equal(updated.totalWins, 1);
});

test('auto-wall ring and bulk wall upgrade simplify wall building', async () => {
  const { buildWallsAroundTownHall, upgradeAllWallsAtLevel } = await import('./rules');
  let v = createInitialVillage(0);
  v.gold = 5000;
  const beforeWalls = v.buildings.filter((b) => b.type === 'wall').length;
  const built = buildWallsAroundTownHall(v, 0);
  assert.ok(built.placed > 0, 'should place walls around Town Hall');
  assert.equal(built.state.buildings.filter((b) => b.type === 'wall').length, beforeWalls + built.placed);

  const upg = upgradeAllWallsAtLevel(built.state, 1);
  assert.ok(upg.upgraded > 0, 'should bulk-upgrade level 1 walls');
  assert.equal(upg.state.buildings.filter((b) => b.type === 'wall' && b.level === 2).length, upg.upgraded);
});

test('enemy raid wave scales by Town Hall and applies defense result', async () => {
  const { generateEnemyRaidWave, applyDefenseResult } = await import('./rules');
  const w1 = generateEnemyRaidWave(1, () => 0.1);
  const w6 = generateEnemyRaidWave(6, () => 0.5);
  assert.ok(w1.troops.length >= 6);
  assert.ok(w6.troops.length > w1.troops.length, 'higher TH should face larger raid wave');

  const v = createInitialVillage(0);
  const afterDef = applyDefenseResult(v, {
    id: 'd1',
    attackerName: 'Goblin Raider',
    timestamp: 1000,
    stars: 0,
    destructionPercent: 20,
    goldLost: 80,
    elixirLost: 60,
    trophyDelta: 12,
    attackersDefeated: w1.troops.length,
    totalAttackers: w1.troops.length,
  });
  assert.equal(afterDef.trophies, v.trophies + 12);
  assert.equal(afterDef.gold, v.gold - 80);
  assert.equal(afterDef.defenseLog.length, 1);
});

test('wall formation presets scale by TH level, never overlap, and distinctly reshape buildings', async () => {
  const { WALL_FORMATIONS, previewWallFormation, applyWallFormation } = await import('./wallLayouts');
  assert.ok(WALL_FORMATIONS.some((f) => f.category === 'defense'));
  assert.ok(WALL_FORMATIONS.some((f) => f.category === 'unique'));

  for (const thLevel of [1, 3, 6, 10]) {
    let v = createInitialVillage(0);
    v = {
      ...v,
      gold: 50000,
      buildings: v.buildings.map((b) => (b.type === 'town_hall' ? { ...b, level: thLevel } : b)),
    };
    const signatures = new Set<string>();
    for (const def of WALL_FORMATIONS) {
      const prev = previewWallFormation(v, def.id, true, true);
      assert.ok(prev.targetCells.length > 0, `${def.id} at TH${thLevel} should produce cells`);
      assert.ok(prev.targetCells.length <= prev.maxAllowed, `${def.id} at TH${thLevel} should obey wall cap`);
      assert.equal(prev.previewBuildings.length, v.buildings.filter((b) => b.type !== 'wall').length);

      const sig = prev.previewBuildings
        .map((b) => `${b.id}@${b.gridX},${b.gridZ}`)
        .sort()
        .join('|');
      signatures.add(sig);

      const applied = applyWallFormation(v, def.id, true, 100, true);
      assert.ok(applied.rearranged + applied.bought > 0);
      // Verify zero overlaps across ALL buildings and walls in the resulting village!
      const allTiles = new Set<string>();
      for (const b of applied.state.buildings) {
        const size = BUILDING_DEFS[b.type].size;
        for (let dx = 0; dx < size; dx++) {
          for (let dz = 0; dz < size; dz++) {
            const k = `${b.gridX + dx},${b.gridZ + dz}`;
            assert.ok(!allTiles.has(k), `overlap at ${k} for ${b.type} in ${def.id} TH${thLevel}`);
            allTiles.add(k);
          }
        }
      }
    }
    assert.ok(signatures.size >= 7, `expected distinct building layouts across formations at TH${thLevel}, got ${signatures.size}`);
  }

  // Verify switching directly from one applied formation to another moves buildings visibly
  let v5 = createInitialVillage(0);
  v5 = {
    ...v5,
    gold: 50000,
    buildings: v5.buildings.map((b) => (b.type === 'town_hall' ? { ...b, level: 5 } : b)),
  };
  const step1 = applyWallFormation(v5, 'kompartemen', true, 100, true);
  const step2 = applyWallFormation(step1.state, 'hati', true, 200, true);
  assert.ok(step2.buildingsMoved >= 6, `expected many buildings to move from kompartemen to hati, moved ${step2.buildingsMoved}`);

  // Test free rearrange without spending gold
  const base = createInitialVillage(0);
  const freeMove = applyWallFormation(base, 'berlian', false, 200, true);
  assert.equal(freeMove.spentGold, 0);
  assert.equal(freeMove.bought, 0);
  assert.ok(freeMove.rearranged > 0);
  assert.ok(freeMove.buildingsMoved > 0, 'buildings should also harmonize to match formation');
});

test('auto-upgrade walls levels up lowest walls across levels and on tickVillage', async () => {
  const { upgradeAllWallsToMax, applyDefenseResult } = await import('./rules');
  let v = createInitialVillage(1000);
  v = {
    ...v,
    gold: 2000,
    buildings: v.buildings.map((b) => (b.type === 'town_hall' ? { ...b, level: 2 } : b)),
  };

  // Manual all-wall upgrade should upgrade across levels up to TH2 cap (Lv.3)
  const bulk = upgradeAllWallsToMax(v);
  assert.ok(bulk.upgraded >= 10);
  assert.ok(bulk.spentGold > 0);
  assert.ok(bulk.state.buildings.filter((b) => b.type === 'wall').every((b) => b.level >= 2));

  // Auto-upgrade toggle on tickVillage should automatically upgrade walls when Gold is available
  let autoV = createInitialVillage(2000);
  autoV = {
    ...autoV,
    gold: 1000,
    settings: { ...autoV.settings, autoUpgradeWalls: true },
  };
  const ticked = tickVillage(autoV, 3000);
  assert.ok(ticked.wallsAutoUpgraded > 0, 'tickVillage should auto-upgrade walls when enabled');
  assert.ok(ticked.state.gold < autoV.gold);

  // applyDefenseResult should schedule the next automatic bot raid
  const afterRaid = applyDefenseResult(autoV, {
    id: 'def_t1',
    attackerName: 'Iron Wolves',
    timestamp: 5000,
    stars: 0,
    destructionPercent: 10,
    goldLost: 0,
    elixirLost: 0,
    trophyDelta: 12,
    attackersDefeated: 8,
    totalAttackers: 8,
  });
  assert.ok(afterRaid.nextRaidAt > Date.now());
});

test('trailer choreography chapters, camera poses, and TH10 showcase village are valid', async () => {
  const {
    TRAILER_BATTLE_WAVES,
    TRAILER_CHAPTERS,
    TRAILER_DURATION_SEC,
    TRAILER_ENDCARD_START_SEC,
    TRAILER_FORMATION_SEQUENCE,
    createTrailerBattleTarget,
    createTrailerShowcaseVillage,
    getTrailerCameraPose,
    getTrailerChapterAtTime,
    getTrailerTransitionState,
  } = await import('./trailer');

  assert.equal(TRAILER_DURATION_SEC, 60.0);
  assert.equal(TRAILER_ENDCARD_START_SEC, 51.0);
  assert.equal(TRAILER_CHAPTERS.length, 6);
  assert.equal(TRAILER_CHAPTERS[0].startSec, 0);
  assert.equal(TRAILER_CHAPTERS[TRAILER_CHAPTERS.length - 1].endSec, TRAILER_DURATION_SEC);
  for (let i = 1; i < TRAILER_CHAPTERS.length; i++) {
    assert.equal(TRAILER_CHAPTERS[i].startSec, TRAILER_CHAPTERS[i - 1].endSec);
  }

  assert.equal(getTrailerChapterAtTime(0).id, 'teaser');
  assert.equal(getTrailerChapterAtTime(10.0).id, 'build');
  assert.equal(getTrailerChapterAtTime(22.0).id, 'formation');
  assert.equal(getTrailerChapterAtTime(34.0).id, 'battle');
  assert.equal(getTrailerChapterAtTime(46.0).id, 'victory');
  assert.equal(getTrailerChapterAtTime(55.0).id, 'coming_soon');

  for (const t of [0, 3, 10, 15, 22, 34, 38, 42, 46, 55, 60]) {
    const pose = getTrailerCameraPose(t);
    assert.ok(pose.pos.every((n) => Number.isFinite(n)));
    assert.ok(pose.target.every((n) => Number.isFinite(n)));
    assert.ok(pose.fov >= 25 && pose.fov <= 50);

    const fx = getTrailerTransitionState(t);
    assert.ok(fx.fadeBlack >= 0 && fx.fadeBlack <= 1);
    assert.ok(fx.goldFlash >= 0 && fx.goldFlash <= 1);
    assert.ok(fx.teaserCardOpacity >= 0 && fx.teaserCardOpacity <= 1);
    assert.ok(fx.vignette >= 0 && fx.vignette <= 1);
  }
  assert.ok(getTrailerTransitionState(3.0).teaserCardOpacity > 0.8);
  assert.ok(getTrailerTransitionState(30.0).goldFlash > 0.4);

  assert.equal(TRAILER_FORMATION_SEQUENCE.length, 5);
  for (const step of TRAILER_FORMATION_SEQUENCE) {
    const v = createTrailerShowcaseVillage(step.formationId);
    assert.equal(getTownHallLevel(v), 10);
    const occupied = new Set<string>();
    for (const b of v.buildings) {
      const size = BUILDING_DEFS[b.type].size;
      for (let dx = 0; dx < size; dx++) {
        for (let dz = 0; dz < size; dz++) {
          const k = `${b.gridX + dx},${b.gridZ + dz}`;
          assert.ok(!occupied.has(k), `trailer showcase ${step.formationId} overlap at ${k}`);
          occupied.add(k);
        }
      }
    }
  }

  const target = createTrailerBattleTarget();
  assert.ok(target.buildings.length >= 40);
  assert.ok(TRAILER_BATTLE_WAVES.length >= 28);
});

test('trailer video recorder cover crop and mime picker work cleanly', async () => {
  const { computeCoverRect, pickSupportedVideoMimeType, TRAILER_DOWNLOAD_FILENAME } = await import('./trailerRecorder');
  assert.equal(TRAILER_DOWNLOAD_FILENAME, 'kingdom-clash-trailer.webm');

  // Exact 16:9 match keeps full dimensions
  const exact = computeCoverRect(1280, 720, 1280, 720);
  assert.deepEqual(exact, { sx: 0, sy: 0, sw: 1280, sh: 720 });

  // Portrait mobile canvas crops vertically into 16:9 widescreen cleanly
  const portrait = computeCoverRect(390, 844, 1280, 720);
  assert.equal(portrait.sw, 390);
  assert.ok(portrait.sh < 844 && portrait.sy > 0);

  // Ultra-wide canvas crops horizontally
  const ultra = computeCoverRect(2560, 720, 1280, 720);
  assert.equal(ultra.sh, 720);
  assert.ok(ultra.sw < 2560 && ultra.sx > 0);

  assert.equal(
    pickSupportedVideoMimeType((m) => m === 'video/webm;codecs=vp8,opus'),
    'video/webm;codecs=vp8,opus'
  );
  assert.equal(pickSupportedVideoMimeType(() => false), null);
});

test('modern CoC troop training is 100% free (0 Elixir) with quick fill and clear camp', async () => {
  const { clearArmyCamp, quickFillArmyCamp, queueTroopTraining } = await import('./rules');
  const now = 1000;
  let v = createInitialVillage(now);
  v.elixir = 0; // Zero Elixir in storage

  // Clear army camp completely
  const cleared = clearArmyCamp(v);
  assert.ok(cleared.cleared > 0);
  assert.equal(getArmyUsed(cleared.state), 0);
  assert.equal(cleared.state.trainingQueue.length, 0);

  // Training a troop with 0 elixir succeeds and leaves elixir at 0
  const trained = queueTroopTraining(cleared.state, 'barbarian', now);
  assert.equal(trained.ok, true);
  assert.equal(trained.state.elixir, 0);

  // Quick fill army camp fills to capacity for 0 elixir
  const filled = quickFillArmyCamp(cleared.state, true, now);
  assert.equal(filled.ok, true);
  assert.equal(filled.state.elixir, 0);
  assert.equal(getArmyUsed(filled.state), getArmyCapacity(filled.state));
  assert.ok(filled.state.troops.barbarian > 0);
  assert.ok(filled.state.troops.archer > 0);
});

test('Barbarian King Iron Fist buff/revert and combat juice scale accurately', async () => {
  const {
    BARBARIAN_KING_CONFIG,
    applyIronFistBuff,
    getBuildingDestructionJuice,
    getDamageTextStyle,
    revertIronFistBuff,
  } = await import('./hero');

  const baseSpeed = 4.4;
  const wounded = {
    hp: 900,
    maxHp: BARBARIAN_KING_CONFIG.attackHp,
    damage: BARBARIAN_KING_CONFIG.attackDamage,
    moveSpeed: baseSpeed,
  };
  const buffed = applyIronFistBuff(wounded, BARBARIAN_KING_CONFIG.attackDamage, baseSpeed);
  assert.equal(buffed.hp, 1550);
  assert.equal(buffed.damage, 220);
  assert.ok(buffed.moveSpeed > baseSpeed);

  const clamped = applyIronFistBuff({ ...wounded, hp: 1800 }, BARBARIAN_KING_CONFIG.attackDamage, baseSpeed);
  assert.equal(clamped.hp, BARBARIAN_KING_CONFIG.attackHp, 'Iron Fist heal must not exceed maxHp');

  const reverted = revertIronFistBuff(buffed, BARBARIAN_KING_CONFIG.attackDamage, baseSpeed);
  assert.equal(reverted.hp, buffed.hp, 'reverting Iron Fist keeps current HP');
  assert.equal(reverted.damage, BARBARIAN_KING_CONFIG.attackDamage);
  assert.equal(reverted.moveSpeed, baseSpeed);

  const thJuice = getBuildingDestructionJuice('town_hall');
  const wallJuice = getBuildingDestructionJuice('wall');
  assert.ok(thJuice.particleCount > wallJuice.particleCount);
  assert.ok(thJuice.trauma > wallJuice.trauma);
  assert.ok(thJuice.hitstopSec > 0);
  assert.equal(thJuice.callout, 'HANCUR!');

  const heroTxt = getDamageTextStyle(110, { isHero: true });
  assert.equal(heroTxt.isCrit, true);
  assert.equal(heroTxt.color, '#facc15');
  const mortarTxt = getDamageTextStyle(45, { isMortar: true });
  assert.equal(mortarTxt.isCrit, true);
  const normalTxt = getDamageTextStyle(16);
  assert.equal(normalTxt.isCrit, false);
});

test('upgrade tracker categorizes pending, upgrading, maxed buildings and groups walls', async () => {
  const { getVillageUpgradeOverview } = await import('./upgradeTracker');
  const { getMaxAllowedLevel, startBuildingUpgrade } = await import('./rules');

  const initial = createInitialVillage(1000);
  const overview = getVillageUpgradeOverview(initial);

  // Starter village has 10 walls at Lv.1 (max Lv.2 at TH1) grouped into 1 wall summary
  assert.equal(overview.walls.totalWalls, 10);
  assert.equal(overview.walls.pendingCount, 10);
  assert.equal(overview.walls.lowestLevel, 1);
  assert.equal(overview.walls.maxWallLevel, 2);

  // Decorations (flag, pine_tree) must never appear in upgrade lists
  const allListedTypes = [
    ...overview.pending.map((x) => x.type),
    ...overview.upgrading.map((x) => x.type),
    ...overview.maxed.map((x) => x.type),
  ];
  assert.ok(!allListedTypes.includes('flag'));
  assert.ok(!allListedTypes.includes('pine_tree'));
  assert.ok(!allListedTypes.includes('wall'));

  // Town Hall Lv.1 should be pending (can go up to Lv.10)
  assert.ok(overview.pending.some((item) => item.type === 'town_hall' && item.isTownHall));
  assert.equal(overview.pendingBadgeCount, overview.pending.length + 1);

  // Starting an upgrade moves that building into upgrading
  const target = overview.pending.find((item) => !item.isTownHall && item.canStart);
  assert.ok(target, 'expected at least one affordable non-TH building');
  const afterStart = startBuildingUpgrade(initial, target.id, 1000);
  const afterStartOverview = getVillageUpgradeOverview(afterStart);
  assert.ok(afterStartOverview.upgrading.some((u) => u.id === target.id));
  assert.ok(!afterStartOverview.pending.some((p) => p.id === target.id));

  // Low resources should drop affordableCount
  const brokeOverview = getVillageUpgradeOverview({ ...initial, gold: 0, elixir: 0 });
  assert.equal(brokeOverview.affordableCount, 0);

  // Maxing every non-TH building and wall for TH1 achieves 100% TH completion
  const thLevel = 1;
  const maxedVillage = {
    ...initial,
    buildings: initial.buildings.map((b) => {
      if (b.type === 'town_hall') return { ...b, level: thLevel, upgradeEndTime: null };
      const cap = getMaxAllowedLevel(b.type, thLevel);
      return { ...b, level: Math.max(b.level, cap), upgradeEndTime: null };
    }),
  };
  const maxedOverview = getVillageUpgradeOverview(maxedVillage);
  assert.equal(maxedOverview.walls.pendingCount, 0);
  assert.equal(maxedOverview.completionPercent, 100);
  assert.equal(maxedOverview.allNonTHMaxed, true);
  // Only Town Hall itself remains pending so player knows they can upgrade to TH2
  assert.equal(maxedOverview.pendingBadgeCount, 1);
  assert.equal(maxedOverview.pending[0].type, 'town_hall');
});

test('graphicsConfig presets, quality gating, and procedural forest instancing are valid', async () => {
  const {
    COLOR_GRADING_PRESETS,
    createSeededRng,
    generateIslandForestLayout,
    getColorGradingPresetForMode,
    getShadowMapResolution,
    getTargetPixelRatio,
    shouldEnablePlanarReflection,
    shouldEnablePostProcessing,
  } = await import('./graphicsConfig');

  assert.equal(getColorGradingPresetForMode('home'), COLOR_GRADING_PRESETS.home);
  assert.equal(getColorGradingPresetForMode('battle'), COLOR_GRADING_PRESETS.battle);
  assert.equal(getColorGradingPresetForMode('trailer'), COLOR_GRADING_PRESETS.trailer);
  assert.ok(COLOR_GRADING_PRESETS.trailer.bloomStrength > COLOR_GRADING_PRESETS.home.bloomStrength);
  assert.ok(COLOR_GRADING_PRESETS.home.bloomThreshold >= 1.0);
  assert.ok(COLOR_GRADING_PRESETS.home.sharpen > 0 && COLOR_GRADING_PRESETS.home.sharpen <= 0.6);

  // Crisp DPR & shadow resolution scale smoothly across mobile & desktop tiers
  assert.equal(getTargetPixelRatio('low', true, 3, false), 1);
  assert.equal(getTargetPixelRatio('high', false, 2, true), 1);
  assert.ok(getTargetPixelRatio('medium', false, 2, false) >= 1.5);
  assert.equal(getTargetPixelRatio('high', false, 2, false), 2);
  assert.equal(getShadowMapResolution('low', true), 512);
  assert.equal(getShadowMapResolution('medium', true), 1024);
  assert.equal(getShadowMapResolution('medium', false), 2048);

  // Quality & software WebGL gating (lightweight defaults to prevent lag)
  assert.equal(shouldEnablePostProcessing('high', false), true);
  assert.equal(shouldEnablePostProcessing('medium', false), false);
  assert.equal(shouldEnablePostProcessing('low', false), false);
  assert.equal(shouldEnablePostProcessing('high', true), false);
  assert.equal(shouldEnablePlanarReflection('medium', false), false);
  assert.equal(shouldEnablePlanarReflection('low', false), false);
  assert.equal(shouldEnablePlanarReflection('high', true), false);

  // Seeded RNG reproducibility
  const r1 = createSeededRng(12345);
  const r2 = createSeededRng(12345);
  assert.equal(r1(), r2());
  assert.equal(r1(), r2());

  // Forest layout stays strictly outside the playable build grid (halfIsland = 44 for 44x44 map)
  const half = 44;
  const layout = generateIslandForestLayout(half, 4242);
  assert.ok(layout.length >= 90);
  for (const t of layout) {
    assert.ok(
      Math.abs(t.x) > half + 1.5 || Math.abs(t.z) > half + 1.5,
      `tree (${t.x}, ${t.z}) intruded on playable grid`
    );
    assert.ok(t.scale >= 0.75 && t.scale <= 1.35);
    assert.ok(t.tintIndex >= 0 && t.tintIndex < 5);
  }
});

test('44x44 map expansion centers starter village, enemy villages, and migrates legacy 24x24 saves', async () => {
  const { GRID_SIZE, ISLAND_WORLD_SIZE } = await import('./catalog');
  const { migrateVillageGrid } = await import('./rules');
  const { ENEMY_VILLAGES } = await import('./enemyVillages');

  assert.equal(GRID_SIZE, 44);
  assert.equal(ISLAND_WORLD_SIZE, 88);

  const starter = createInitialVillage(1000);
  assert.equal(starter.gridSize, 44);
  const starterTh = starter.buildings.find((b) => b.type === 'town_hall')!;
  assert.equal(starterTh.gridX, 20);
  assert.equal(starterTh.gridZ, 20);

  // All 22 enemy villages sit cleanly inside the 44x44 buildable area centered around TH (19..22)
  assert.equal(ENEMY_VILLAGES.length, 22);
  for (const ev of ENEMY_VILLAGES) {
    const th = ev.buildings.find((b) => b.type === 'town_hall')!;
    assert.ok(th.gridX >= 18 && th.gridX <= 23, `${ev.id} TH X=${th.gridX} not centered`);
    assert.ok(th.gridZ >= 18 && th.gridZ <= 23, `${ev.id} TH Z=${th.gridZ} not centered`);
    for (const b of ev.buildings) {
      const size = BUILDING_DEFS[b.type].size;
      assert.ok(b.gridX >= 1 && b.gridX + size <= GRID_SIZE - 1, `${ev.id} ${b.type} out of X bounds`);
      assert.ok(b.gridZ >= 1 && b.gridZ + size <= GRID_SIZE - 1, `${ev.id} ${b.type} out of Z bounds`);
    }
  }

  // Legacy 24x24 save migration shifts buildings by +10, +10 and is idempotent
  const legacySave = {
    ...starter,
    gridSize: undefined,
    buildings: [{ ...starterTh, gridX: 10, gridZ: 10 }],
  };
  const migrated = migrateVillageGrid(legacySave);
  assert.equal(migrated.gridSize, 44);
  assert.equal(migrated.buildings[0].gridX, 20);
  assert.equal(migrated.buildings[0].gridZ, 20);

  const migratedAgain = migrateVillageGrid(migrated);
  assert.equal(migratedAgain.buildings[0].gridX, 20);
  assert.equal(migratedAgain.buildings[0].gridZ, 20);
});

test('expanded 44x44 wall caps, 14 formations, and mobile quality helpers work cleanly', async () => {
  const { getMaxAllowedCount } = await import('./rules');
  const { WALL_FORMATIONS } = await import('./wallLayouts');
  const { detectMobileDevice, getDefaultGraphicsQuality } = await import('./graphicsConfig');

  // Expanded wall cap scales up to 250 at TH10 for the 44x44 map
  assert.equal(getMaxAllowedCount('wall', 1), 25);
  assert.equal(getMaxAllowedCount('wall', 5), 125);
  assert.equal(getMaxAllowedCount('wall', 10), 250);

  // 14 formations total (7 defense + 7 unique)
  assert.equal(WALL_FORMATIONS.length, 14);
  assert.equal(WALL_FORMATIONS.filter((f) => f.category === 'defense').length, 7);
  assert.equal(WALL_FORMATIONS.filter((f) => f.category === 'unique').length, 7);

  // Node environment gracefully detects non-mobile and defaults to medium (not heavy high)
  assert.equal(detectMobileDevice(), false);
  assert.equal(getDefaultGraphicsQuality(), 'medium');
});

test('expanded village buildings and wall-jumping villagers work cleanly', async () => {
  const { getMaxAllowedCount } = await import('./rules');
  const {
    buildWallTileSet,
    createVillagersForVillage,
    getDesiredVillagerCount,
    gridToCenterWorld,
    stepVillagers,
    worldToWallGridKey,
  } = await import('./villagers');

  // New charming buildings registered & available from TH1
  for (const t of ['cottage', 'windmill', 'market_stall', 'torch_pillar'] as const) {
    assert.ok(BUILDING_DEFS[t]);
    assert.equal(BUILDING_DEFS[t].isDecoration, true);
    assert.ok(getMaxAllowedCount(t, 1) >= 1);
    assert.ok(getMaxAllowedCount(t, 10) >= 8);
  }

  // Expanded TH10 building limits for the 44x44 map
  assert.equal(getMaxAllowedCount('gold_mine', 10), 12);
  assert.equal(getMaxAllowedCount('elixir_collector', 10), 12);
  assert.equal(getMaxAllowedCount('cannon', 10), 10);
  assert.equal(getMaxAllowedCount('archer_tower', 10), 10);
  assert.equal(getMaxAllowedCount('cottage', 10), 24);

  // Starter village includes the new neighborhood buildings without overlap
  const v = createInitialVillage(1000);
  const types = new Set(v.buildings.map((b) => b.type));
  assert.ok(types.has('cottage'));
  assert.ok(types.has('windmill'));
  assert.ok(types.has('market_stall'));
  assert.ok(types.has('torch_pillar'));
  assert.ok(v.buildings.length >= 40);

  // Villager count scales cleanly & respects mobile cap
  const desktopCount = getDesiredVillagerCount(v.buildings, false);
  const mobileCount = getDesiredVillagerCount(v.buildings, true);
  assert.ok(desktopCount >= 14 && desktopCount <= 24);
  assert.ok(mobileCount >= 6 && mobileCount <= 12);

  // Villager detects a wall directly ahead and executes a parabolic jump over it
  const wallPos = gridToCenterWorld(22, 22, 1);
  const wallSet = buildWallTileSet([
    {
      id: 'w_test',
      type: 'wall',
      level: 1,
      gridX: 22,
      gridZ: 22,
      upgradeEndTime: null,
      upgradeTargetLevel: null,
      storedResource: 0,
      lastCollectTime: 1000,
    },
  ]);
  assert.ok(wallSet.has(worldToWallGridKey(wallPos.x, wallPos.z)));

  const villagers = createVillagersForVillage(v.buildings, false);
  const jumper = villagers[0];
  jumper.x = wallPos.x - 1.2;
  jumper.z = wallPos.z;
  jumper.y = 0;
  jumper.targetX = wallPos.x + 6;
  jumper.targetZ = wallPos.z;
  jumper.pauseTimer = 0;
  jumper.isJumping = false;
  jumper.jumpCooldown = 0;

  let sawTakeoff = false;
  let sawLand = false;
  let peakY = 0;
  for (let i = 0; i < 40; i++) {
    const events = stepVillagers([jumper], wallSet, [{ x: wallPos.x + 8, z: wallPos.z }], 0.05, i * 0.05);
    for (const ev of events) {
      if (ev.type === 'takeoff') sawTakeoff = true;
      if (ev.type === 'land') sawLand = true;
    }
    if (jumper.y > peakY) peakY = jumper.y;
  }
  assert.ok(sawTakeoff, 'villager should launch when approaching a wall');
  assert.ok(peakY >= 2.0, `villager vault jump should clear wall crest (peakY=${peakY})`);
  assert.ok(sawLand, 'villager should land cleanly after clearing the wall');
  assert.ok(!jumper.isJumping && jumper.y >= 0 && jumper.y <= 0.2, `expected grounded walk-bob y, got ${jumper.y}`);
});

test('Android APK config and GitHub Actions workflow comply with review and security rules', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const root = process.cwd();

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.name, 'kingdom-clash');
  assert.equal(pkg.version, '1.0.0');
  assert.ok(pkg.dependencies['@capacitor/core']);
  assert.ok(pkg.dependencies['@capacitor/android']);
  assert.ok(pkg.dependencies['@capacitor/cli']);
  assert.ok(fs.existsSync(path.join(root, 'package-lock.json')), 'package-lock.json must exist for npm ci in CI');

  const capCfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
  assert.equal(capCfg.appId, 'com.kingdomclash.game');
  assert.equal(capCfg.appName, 'KINGDOM CLASH');
  assert.equal(capCfg.webDir, 'dist');
  assert.equal(capCfg.server.androidScheme, 'https');
  assert.equal(capCfg.android.allowMixedContent, false);

  const varsGradle = fs.readFileSync(path.join(root, 'android/variables.gradle'), 'utf8');
  assert.match(varsGradle, /minSdkVersion\s*=\s*24/);
  assert.match(varsGradle, /compileSdkVersion\s*=\s*35/);
  assert.match(varsGradle, /targetSdkVersion\s*=\s*35/);

  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:hardwareAccelerated="true"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:exported="true"/);

  const appGradle = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  assert.match(appGradle, /applicationId\s+"com\.kingdomclash\.game"/);
  assert.match(appGradle, /JavaVersion\.VERSION_21/);
  assert.match(appGradle, /ANDROID_KEYSTORE_PATH/);

  const workflow = fs.readFileSync(path.join(root, '.github/workflows/android-apk.yml'), 'utf8');
  assert.match(workflow, /^permissions:\s*\{\s*\}/m, 'workflow must declare empty least-privilege top-level permissions');
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /timeout-minutes:\s*25/);
  assert.match(workflow, /actions\/checkout@v4/);
  assert.match(workflow, /actions\/setup-node@v4/);
  assert.match(workflow, /actions\/setup-java@v4/);
  assert.match(workflow, /Configure Android SDK \(API 35\)/);
  assert.match(workflow, /platforms;android-35/);
  assert.match(workflow, /build-tools;35\.0\.0/);
  assert.doesNotMatch(workflow, /android-actions\/setup-android@v3/);
  assert.match(workflow, /gradle\/actions\/setup-gradle@v4/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
  assert.match(workflow, /actions\/download-artifact@v4/);
  assert.doesNotMatch(workflow, /upload-artifact@v[123]\b/, 'must not use deprecated upload-artifact versions');
  assert.match(workflow, /npm ci/);
  assert.match(workflow, /npm run lint/);
  assert.match(workflow, /npm test/);
  assert.match(workflow, /npm run build/);
  assert.match(workflow, /npx cap sync android/);
  assert.match(workflow, /\.\/gradlew assembleDebug/);
  assert.match(workflow, /github\.event_name != 'pull_request'/);
});

test('village backup JSON, KC1 recovery code, Android backup XML, and Firestore rules work cleanly', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const {
    BACKUP_CODE_PREFIX,
    decodeVillageBackupCode,
    decodeVillageBackupJson,
    encodeVillageBackupCode,
    encodeVillageBackupJson,
    estimateVillageProgressScore,
    isFreshStarterVillage,
    sanitizeVillageState,
  } = await import('./backup');

  const starter = createInitialVillage(1000);
  assert.equal(isFreshStarterVillage(starter), true);

  let progressed = {
    ...starter,
    gold: 25000,
    trophies: 420,
    totalWins: 7,
    buildings: starter.buildings.map((b) => (b.type === 'town_hall' ? { ...b, level: 4 } : b)),
  };
  assert.equal(isFreshStarterVillage(progressed), false);
  assert.ok(estimateVillageProgressScore(progressed) > estimateVillageProgressScore(starter));

  // JSON envelope export/import round-trip preserves Town Hall, gold, trophies, and buildings
  const jsonText = encodeVillageBackupJson(progressed, 5000);
  const fromJson = decodeVillageBackupJson(jsonText);
  assert.ok(fromJson);
  assert.equal(getTownHallLevel(fromJson), 4);
  assert.equal(fromJson.gold, 25000);
  assert.equal(fromJson.trophies, 420);
  assert.equal(fromJson.totalWins, 7);

  // KC1 recovery code round-trip works cleanly and rejects malformed strings
  const code = encodeVillageBackupCode(progressed);
  assert.ok(code.startsWith(BACKUP_CODE_PREFIX));
  const fromCode = decodeVillageBackupCode(code);
  assert.ok(fromCode);
  assert.equal(getTownHallLevel(fromCode), 4);
  assert.equal(fromCode.trophies, 420);
  assert.equal(decodeVillageBackupCode('KC1:invalid!!!'), null);
  assert.equal(decodeVillageBackupCode('random text'), null);

  // Sanitize rejects missing Town Hall
  assert.equal(sanitizeVillageState({ buildings: [{ id: 'w1', type: 'wall', level: 1, gridX: 2, gridZ: 2 }] }), null);

  // Android Auto Backup XML + Manifest rules present
  const root = process.cwd();
  const manifest = fs.readFileSync(path.join(root, 'android/app/src/main/AndroidManifest.xml'), 'utf8');
  assert.match(manifest, /android:fullBackupContent="@xml\/backup_rules"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/res/xml/backup_rules.xml')));
  assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/res/xml/data_extraction_rules.xml')));

  // Firestore security rules protect villageSaves/{userId}
  const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
  assert.match(rules, /match \/villageSaves\/\{userId\}/);
  assert.match(rules, /allow list:\s*if false;/);
  assert.match(rules, /email_verified == true/);

  // Native Android KingdomBackupPlugin & MainActivity registration + popup WebView guard
  const pluginJava = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/kingdomclash/game/KingdomBackupPlugin.java'),
    'utf8'
  );
  assert.match(pluginJava, /@CapacitorPlugin\(name\s*=\s*"KingdomBackup"\)/);
  assert.match(pluginJava, /MediaStore\.Downloads\.EXTERNAL_CONTENT_URI/);
  assert.match(pluginJava, /ACTION_OPEN_DOCUMENT/);
  assert.match(pluginJava, /ACTION_CREATE_DOCUMENT/);

  const mainActivity = fs.readFileSync(
    path.join(root, 'android/app/src/main/java/com/kingdomclash/game/MainActivity.java'),
    'utf8'
  );
  assert.match(mainActivity, /registerPlugin\(KingdomBackupPlugin\.class\)/);

  const cloudSaveSrc = fs.readFileSync(path.join(root, 'src/game/cloudSave.ts'), 'utf8');
  assert.match(cloudSaveSrc, /Capacitor\.isNativePlatform\(\)/);
  const firebaseSrc = fs.readFileSync(path.join(root, 'src/game/firebase.ts'), 'utf8');
  assert.match(firebaseSrc, /initializeAuth/);
});

