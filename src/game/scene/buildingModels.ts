import * as THREE from 'three';
import { BUILDING_DEFS, TILE_SIZE } from '../catalog';
import { BuildingType } from '../types';

export interface BuiltBuildingModel {
  root: THREE.Group;
  turret?: THREE.Object3D; // rotates to aim (cannon, archer tower, mortar, wizard tower)
  spinner?: THREE.Object3D; // idle spin (gold mine wheel, elixir pump, crystal)
  flag?: THREE.Object3D; // gentle wave
  scaffold?: THREE.Group; // visible during construction/upgrade
  rubble?: THREE.Group; // visible when destroyed in battle
  bodyGroup: THREE.Group; // hides when destroyed
}

function getTierColor(level: number): number {
  if (level >= 9) return 0xf59e0b; // royal gold trim
  if (level >= 7) return 0x3b82f6; // sapphire iron
  if (level >= 5) return 0x8b5cf6; // amethyst
  if (level >= 3) return 0xd97706; // bronze
  return 0x78716c; // timber/stone
}

function getRoofColor(level: number, isEnemy: boolean): number {
  if (isEnemy) {
    if (level >= 8) return 0x6b21a8;
    if (level >= 5) return 0xb91c1c;
    return 0xdc2626;
  }
  if (level >= 8) return 0xf59e0b;
  if (level >= 6) return 0x2563eb;
  if (level >= 4) return 0xea580c;
  return 0xd9480f;
}

export interface BuildingPbrTextures {
  stoneMap: THREE.Texture;
  stoneNormal: THREE.Texture;
  stoneRoughness: THREE.Texture;
  roofMap: THREE.Texture;
  roofNormal: THREE.Texture;
  roofRoughness: THREE.Texture;
  woodMap: THREE.Texture;
  woodNormal: THREE.Texture;
  woodRoughness: THREE.Texture;
  waterNormal: THREE.Texture;
}

let sharedPbr: BuildingPbrTextures | null = null;
const sharedCreaseMat = new THREE.LineBasicMaterial({
  color: 0x24160d,
  transparent: true,
  opacity: 0.24,
});

function addCrease(mesh: THREE.Mesh, thresholdAngle = 36): void {
  const edges = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
  const lines = new THREE.LineSegments(edges, sharedCreaseMat);
  lines.scale.setScalar(1.003);
  mesh.add(lines);
}

export function setBuildingPbrTextures(textures: BuildingPbrTextures | null): void {
  sharedPbr = textures;
}

type SurfaceKind = 'default' | 'stone' | 'roof' | 'wood' | 'emissive';

function mkMat(
  color: number,
  roughness = 0.68,
  metalness = 0.06,
  emissive = 0x000000,
  emissiveIntensity = 0,
  surface: SurfaceKind = 'default'
) {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    envMapIntensity: surface === 'emissive' ? 0.55 : metalness > 0.4 ? 0.85 : 0.35,
    emissive,
    emissiveIntensity,
  });

  if (sharedPbr) {
    if (surface === 'stone') {
      mat.map = sharedPbr.stoneMap;
      mat.normalMap = sharedPbr.stoneNormal;
      mat.normalScale.set(0.38, 0.38);
      mat.roughnessMap = sharedPbr.stoneRoughness;
      mat.roughness = Math.max(0.54, roughness * 0.9);
    } else if (surface === 'roof') {
      mat.map = sharedPbr.roofMap;
      mat.normalMap = sharedPbr.roofNormal;
      mat.normalScale.set(0.42, 0.42);
      mat.roughnessMap = sharedPbr.roofRoughness;
      mat.roughness = Math.max(0.44, roughness * 0.9);
    } else if (surface === 'wood') {
      mat.map = sharedPbr.woodMap;
      mat.normalMap = sharedPbr.woodNormal;
      mat.normalScale.set(0.32, 0.32);
      mat.roughnessMap = sharedPbr.woodRoughness;
      mat.roughness = Math.max(0.58, roughness * 0.9);
    }
  }

  return mat;
}

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  color: number,
  y: number,
  x = 0,
  z = 0,
  roughness = 0.75,
  metalness = 0.05,
  surface: SurfaceKind = 'default'
): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    mkMat(color, roughness, metalness, 0x000000, 0, surface)
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function makeScaffold(sizeWorld: number): THREE.Group {
  const g = new THREE.Group();
  const wood = mkMat(0xa16207, 0.85, 0.02);
  const h = 2.6;
  const half = sizeWorld * 0.44;
  const postGeo = new THREE.BoxGeometry(0.18, h, 0.18);
  const corners = [
    [-half, -half],
    [half, -half],
    [-half, half],
    [half, half],
  ];
  for (const [cx, cz] of corners) {
    const p = new THREE.Mesh(postGeo, wood);
    p.position.set(cx, h / 2, cz);
    p.castShadow = true;
    g.add(p);
  }
  const beamGeoX = new THREE.BoxGeometry(sizeWorld * 0.92, 0.14, 0.14);
  const beamGeoZ = new THREE.BoxGeometry(0.14, 0.14, sizeWorld * 0.92);
  for (const by of [0.9, 1.9]) {
    const b1 = new THREE.Mesh(beamGeoX, wood);
    b1.position.set(0, by, half);
    g.add(b1);
    const b2 = new THREE.Mesh(beamGeoX, wood);
    b2.position.set(0, by, -half);
    g.add(b2);
    const b3 = new THREE.Mesh(beamGeoZ, wood);
    b3.position.set(half, by, 0);
    g.add(b3);
    const b4 = new THREE.Mesh(beamGeoZ, wood);
    b4.position.set(-half, by, 0);
    g.add(b4);
  }
  g.visible = false;
  return g;
}

function makeRubble(sizeWorld: number): THREE.Group {
  const g = new THREE.Group();
  const rockMat = mkMat(0x57534e, 0.92, 0.02);
  const darkMat = mkMat(0x3f3a34, 0.95, 0.02);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(sizeWorld * 0.78, 0.16, sizeWorld * 0.78), darkMat);
  slab.position.y = 0.08;
  slab.receiveShadow = true;
  g.add(slab);
  const count = Math.min(7, Math.max(3, Math.round(sizeWorld * 1.2)));
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const rad = sizeWorld * 0.18 + (i % 2) * 0.25;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 3) * 0.08, 0), rockMat);
    chunk.position.set(Math.cos(angle) * rad, 0.22, Math.sin(angle) * rad);
    chunk.rotation.set(i * 0.8, i * 1.3, i * 0.4);
    chunk.scale.set(1.2, 0.7, 1.0);
    g.add(chunk);
  }
  g.visible = false;
  return g;
}

export function createBuildingModel(
  type: BuildingType,
  level: number,
  isEnemy = false,
  contactShadowTex?: THREE.Texture
): BuiltBuildingModel {
  const def = BUILDING_DEFS[type];
  const sizeWorld = def.size * TILE_SIZE;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const tier = getTierColor(level);
  const roofCol = getRoofColor(level, isEnemy);
  const lvlScale = 1 + Math.min(0.24, (level - 1) * 0.026);
  let turret: THREE.Object3D | undefined;
  let spinner: THREE.Object3D | undefined;
  let flag: THREE.Object3D | undefined;

  // Contact shadow disc beneath building
  if (contactShadowTex && !def.isTrap) {
    const sh = new THREE.Mesh(
      new THREE.CircleGeometry(sizeWorld * 0.64, 18),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      })
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.02;
    root.add(sh);
  }

  // Crisp sunlit limestone pad base for major buildings (CoC figure-ground pop)
  if (!def.isWall && !def.isTrap && !def.isDecoration) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(sizeWorld * 0.9, 0.14, sizeWorld * 0.9),
      mkMat(0xe3dbc8, 0.84, 0.02, 0x000000, 0, 'stone')
    );
    pad.position.y = 0.07;
    pad.receiveShadow = true;
    bodyGroup.add(pad);
  }

  switch (type) {
    case 'town_hall': {
      // Evolves dramatically from TH1 timber hall to TH10 gilded citadel
      const wallCol = level >= 7 ? 0xe5e7eb : level >= 4 ? 0xf3f0e8 : 0xfcf2d6;
      const thBody = addBox(bodyGroup, 4.4, 2.0 + level * 0.14, 4.2, wallCol, 1.0 + level * 0.07, 0, 0, 0.68, 0.06, 'stone');
      addCrease(thBody, 45);
      // Lower stone plinth
      addBox(bodyGroup, 4.8, 0.55, 4.6, 0x9c958b, 0.35, 0, 0, 0.82, 0.04, 'stone');
      // Pitched castle roof
      const roofH = 1.6 + level * 0.1;
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(3.4, roofH, 4),
        mkMat(roofCol, 0.42, level >= 8 ? 0.5 : 0.1, 0x000000, 0, 'roof')
      );
      roof.position.y = 2.0 + level * 0.14 + roofH * 0.48;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      addCrease(roof, 30);
      bodyGroup.add(roof);
      // Ornate doorway arch
      addBox(bodyGroup, 1.1, 1.25, 0.35, 0x5c2606, 0.8, 0, 2.15, 0.8, 0.04, 'wood');
      addBox(bodyGroup, 1.4, 0.25, 0.5, tier, 1.5, 0, 2.18, 0.3, 0.65);
      // Corner turrets scale in with Town Hall level!
      const towerCount = level >= 6 ? 4 : level >= 3 ? 2 : 0;
      const towerPos = [
        [-2.05, 1.9],
        [2.05, 1.9],
        [-2.05, -1.9],
        [2.05, -1.9],
      ];
      for (let i = 0; i < towerCount; i++) {
        const [tx, tz] = towerPos[i];
        addBox(bodyGroup, 0.95, 2.8 + level * 0.12, 0.95, 0xc7c2ba, 1.4 + level * 0.06, tx, tz, 0.74, 0.06, 'stone');
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(0.75, 1.0, 4),
          mkMat(roofCol, 0.38, 0.28, 0x000000, 0, 'roof')
        );
        cap.position.set(tx, 3.3 + level * 0.12, tz);
        cap.rotation.y = Math.PI / 4;
        cap.castShadow = true;
        addCrease(cap, 30);
        bodyGroup.add(cap);
      }
      // Crown spire & royal banner
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.2, 1.4, 6),
        mkMat(0xfbbf24, 0.22, 0.9)
      );
      spire.position.y = 3.2 + level * 0.24;
      bodyGroup.add(spire);
      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.08), mkMat(isEnemy ? 0xef4444 : 0x2563eb, 0.6, 0.1));
      banner.position.set(0.45, 3.65 + level * 0.24, 0);
      bodyGroup.add(banner);
      flag = banner;
      // Warm lantern windows
      const winMat = mkMat(0xfde68a, 0.25, 0.05, 0xd97706, level >= 4 ? 0.45 : 0.32, 'emissive');
      for (const wx of [-1.25, 1.25]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.65, 0.12), winMat);
        w.position.set(wx, 1.45, 2.12);
        bodyGroup.add(w);
      }
      break;
    }

    case 'gold_mine': {
      addBox(bodyGroup, 2.6, 0.45, 2.6, 0x9c958b, 0.32, 0, 0, 0.84, 0.04, 'stone');
      // Timber mine tunnel frame
      const frame = addBox(bodyGroup, 1.9, 1.6, 1.5, 0xb45309, 1.0, 0, -0.35, 0.76, 0.02, 'wood');
      addCrease(frame, 45);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.05, 0.2), mkMat(0x1c1917, 0.95, 0));
      hole.position.set(0, 0.8, 0.45);
      bodyGroup.add(hole);
      // Heap of sparkling gold nuggets
      const goldMat = mkMat(0xfacc15, 0.22, 0.85, 0xb45309, 0.14);
      for (const [gx, gz, r] of [[-0.5, 0.9, 0.32], [0.1, 0.95, 0.38], [0.65, 0.8, 0.28], [0.0, 1.2, 0.24]]) {
        const nugget = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), goldMat);
        nugget.position.set(gx, 0.55, gz);
        nugget.castShadow = true;
        bodyGroup.add(nugget);
      }
      // Spinning gear/wheel on the side
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(1.18, 1.15, -0.2);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 6, 10), mkMat(tier, 0.35, 0.65));
      rim.rotation.y = Math.PI / 2;
      wheelGroup.add(rim);
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.0, 0.12), mkMat(0x5c2606, 0.78, 0.05, 0, 0, 'wood'));
      wheelGroup.add(spoke);
      bodyGroup.add(wheelGroup);
      spinner = wheelGroup;
      break;
    }

    case 'gold_storage': {
      addBox(bodyGroup, 2.8, 0.42, 2.8, 0x8c857b, 0.32, 0, 0, 0.84, 0.05, 'stone');
      // Wooden reinforced vault crate
      const crate = addBox(bodyGroup, 2.2, 1.35 * lvlScale, 2.2, 0x92400e, 0.95, 0, 0, 0.76, 0.05, 'wood');
      addCrease(crate, 45);
      // Metal bands
      addBox(bodyGroup, 2.34, 0.2, 2.34, tier, 0.72, 0, 0, 0.3, 0.75);
      addBox(bodyGroup, 2.34, 0.2, 2.34, tier, 1.28, 0, 0, 0.3, 0.75);
      // Overflowing gold mound
      const mound = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 0.85 + level * 0.06, 8),
        mkMat(0xfacc15, 0.22, 0.88, 0xd97706, 0.14)
      );
      mound.position.y = 1.65;
      mound.castShadow = true;
      bodyGroup.add(mound);
      break;
    }

    case 'elixir_collector': {
      addBox(bodyGroup, 2.6, 0.45, 2.6, 0x8c857b, 0.32, 0, 0, 0.84, 0.06, 'stone');
      // Metal tripod base
      for (const a of [0, 2.1, 4.2]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.5, 0.32), mkMat(tier, 0.35, 0.7));
        leg.position.set(Math.cos(a) * 0.95, 1.0, Math.sin(a) * 0.95);
        leg.castShadow = true;
        bodyGroup.add(leg);
      }
      // Glowing magenta elixir tank
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 0.88, 1.65 * lvlScale, 12),
        mkMat(0xd946ef, 0.18, 0.12, 0x9333ea, 0.28, 'emissive')
      );
      tank.position.y = 1.35;
      tank.castShadow = true;
      bodyGroup.add(tank);
      // Top crystal spinner
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        mkMat(0xf0abfc, 0.15, 0.18, 0xc026d3, 0.45, 'emissive')
      );
      crystal.position.y = 2.65;
      bodyGroup.add(crystal);
      spinner = crystal;
      break;
    }

    case 'elixir_storage': {
      addBox(bodyGroup, 2.8, 0.4, 2.8, 0x8c857b, 0.32, 0, 0, 0.84, 0.05, 'stone');
      // Spherical glowing glass vat held in brass cradle
      const sphere = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.15 * Math.min(1.18, lvlScale), 2),
        mkMat(0xd946ef, 0.15, 0.15, 0x9333ea, 0.32, 'emissive')
      );
      sphere.position.y = 1.48;
      sphere.castShadow = true;
      bodyGroup.add(sphere);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(1.18, 0.12, 8, 16),
        mkMat(tier, 0.28, 0.8)
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 1.1;
      bodyGroup.add(ring);
      break;
    }

    case 'barracks': {
      addBox(bodyGroup, 3.0, 1.45, 2.8, 0xf3f0e8, 0.82, 0, 0, 0.74, 0.04, 'stone');
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.35, 1.25, 4),
        mkMat(isEnemy ? 0xb91c1c : 0x2563eb, 0.5, 0.1, 0x000000, 0, 'roof')
      );
      roof.position.y = 2.15;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      addCrease(roof, 30);
      bodyGroup.add(roof);
      // Crossed training swords badge
      const sword1 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.1), mkMat(0xf1f5f9, 0.22, 0.85));
      sword1.position.set(0, 1.1, 1.48);
      sword1.rotation.z = 0.6;
      bodyGroup.add(sword1);
      const sword2 = sword1.clone();
      sword2.rotation.z = -0.6;
      bodyGroup.add(sword2);
      // Door
      addBox(bodyGroup, 0.9, 0.95, 0.2, 0x5c2606, 0.58, 0, 1.42, 0.78, 0.04, 'wood');
      break;
    }

    case 'army_camp': {
      // Cozy campfire ring with logs and bright flame
      const fireBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.35, 0.22, 10),
        mkMat(0x9c958b, 0.85, 0.02, 0, 0, 'stone')
      );
      fireBase.position.y = 0.22;
      bodyGroup.add(fireBase);
      for (const a of [0, 1.57, 3.14, 4.71]) {
        const log = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 1.2), mkMat(0x92400e, 0.84, 0.02, 0, 0, 'wood'));
        log.position.set(Math.cos(a) * 1.8, 0.25, Math.sin(a) * 1.8);
        log.rotation.y = -a;
        log.castShadow = true;
        bodyGroup.add(log);
      }
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.65, 1.25, 6),
        mkMat(0xfb923c, 0.26, 0.0, 0xf97316, 0.55, 'emissive')
      );
      flame.position.y = 0.92;
      bodyGroup.add(flame);
      spinner = flame;
      // Corner banner posts
      for (const [bx, bz] of [[-2.2, -2.2], [2.2, -2.2]]) {
        addBox(bodyGroup, 0.16, 2.2, 0.16, 0x5c2606, 1.1, bx, bz, 0.82, 0.02, 'wood');
        addBox(bodyGroup, 0.8, 0.45, 0.08, isEnemy ? 0xef4444 : 0x3b82f6, 1.9, bx + 0.36, bz);
      }
      break;
    }

    case 'laboratory': {
      const baseBox = addBox(bodyGroup, 2.9, 1.5, 2.9, 0xebe7df, 0.85, 0, 0, 0.7, 0.08, 'stone');
      addCrease(baseBox, 45);
      // Blue domed observatory roof
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(1.45, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        mkMat(0x0284c7, 0.22, 0.55)
      );
      dome.position.y = 1.6;
      dome.castShadow = true;
      bodyGroup.add(dome);
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.45, 0),
        mkMat(0x38bdf8, 0.14, 0.18, 0x0ea5e9, 0.52, 'emissive')
      );
      orb.position.y = 3.25;
      bodyGroup.add(orb);
      spinner = orb;
      addBox(bodyGroup, 0.85, 0.95, 0.22, 0x312e81, 0.6, 0, 1.46);
      break;
    }

    case 'builder_hut': {
      addBox(bodyGroup, 2.1, 1.25, 2.1, 0xfef3c7, 0.75, 0, 0, 0.78, 0.02, 'wood');
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(1.85, 1.15, 4),
        mkMat(0xb45309, 0.7, 0.04, 0x000000, 0, 'roof')
      );
      roof.position.y = 1.95;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      addCrease(roof, 30);
      bodyGroup.add(roof);
      addBox(bodyGroup, 0.65, 0.85, 0.18, 0x5c2606, 0.52, 0, 1.06, 0.78, 0.02, 'wood');
      // Tiny stone chimney
      addBox(bodyGroup, 0.35, 0.8, 0.35, 0x8c857b, 2.1, 0.6, -0.5, 0.8, 0.04, 'stone');
      break;
    }

    case 'cannon': {
      // Heavy octagonal wooden carriage base
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.2, 1.45, 0.55, 8),
        mkMat(0x92400e, 0.78, 0.04, 0, 0, 'wood')
      );
      base.position.y = 0.4;
      base.castShadow = true;
      bodyGroup.add(base);
      const turretGroup = new THREE.Group();
      turretGroup.position.y = 0.95;
      // Wheels
      for (const wx of [-0.75, 0.75]) {
        const w = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.42, 0.22, 10),
          mkMat(0x5c2606, 0.78, 0.05, 0, 0, 'wood')
        );
        w.rotation.z = Math.PI / 2;
        w.position.set(wx, -0.1, 0);
        turretGroup.add(w);
      }
      // Rotating iron/gold cannon barrel
      const barrelCol = level >= 8 ? 0x1e293b : level >= 4 ? 0x374151 : 0x475569;
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.5, 1.95, 12), mkMat(barrelCol, 0.26, 0.84));
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.22, 0.4);
      barrel.castShadow = true;
      turretGroup.add(barrel);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.09, 8, 12), mkMat(tier, 0.22, 0.88));
      collar.position.set(0, 0.22, 1.25);
      turretGroup.add(collar);
      bodyGroup.add(turretGroup);
      turret = turretGroup;
      break;
    }

    case 'archer_tower': {
      const h = 2.6 + Math.min(1.4, level * 0.14);
      // Four sturdy stilts
      for (const [lx, lz] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, h, 0.34), mkMat(0x92400e, 0.76, 0.03, 0, 0, 'wood'));
        post.position.set(lx, h / 2 + 0.1, lz);
        post.castShadow = true;
        bodyGroup.add(post);
      }
      // Watch platform
      addBox(bodyGroup, 2.5, 0.36, 2.5, 0xc26d18, h + 0.15, 0, 0, 0.72, 0.04, 'wood');
      // Protective parapet
      addBox(bodyGroup, 2.55, 0.48, 0.22, tier, h + 0.52, 0, 1.16, 0.45, 0.45, 'stone');
      addBox(bodyGroup, 2.55, 0.48, 0.22, tier, h + 0.52, 0, -1.16, 0.45, 0.45, 'stone');
      addBox(bodyGroup, 0.22, 0.48, 2.55, tier, h + 0.52, 1.16, 0, 0.45, 0.45, 'stone');
      addBox(bodyGroup, 0.22, 0.48, 2.55, tier, h + 0.52, -1.16, 0, 0.45, 0.45, 'stone');
      // Mini archer silhouette on top
      const archer = new THREE.Group();
      archer.position.y = h + 0.38;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.7, 10), mkMat(isEnemy ? 0xef4444 : 0xec4899, 0.55, 0.05));
      body.position.y = 0.35;
      archer.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), mkMat(0xfde68a, 0.55, 0));
      head.position.y = 0.85;
      archer.add(head);
      bodyGroup.add(archer);
      turret = archer;
      break;
    }

    case 'mortar': {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.55, 0.6, 10),
        mkMat(0x9c958b, 0.8, 0.05, 0, 0, 'stone')
      );
      base.position.y = 0.42;
      base.castShadow = true;
      bodyGroup.add(base);
      const turretGroup = new THREE.Group();
      turretGroup.position.y = 0.75;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.65, 1.05, 12), mkMat(0x334155, 0.28, 0.8));
      bowl.rotation.x = -0.35;
      bowl.position.set(0, 0.55, 0.1);
      bowl.castShadow = true;
      turretGroup.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.12, 8, 12), mkMat(tier, 0.24, 0.82));
      rim.position.set(0, 1.02, -0.05);
      rim.rotation.x = Math.PI / 2 - 0.35;
      turretGroup.add(rim);
      bodyGroup.add(turretGroup);
      turret = turretGroup;
      break;
    }

    case 'wizard_tower': {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.45, 3.2, 8),
        mkMat(0x94a3b8, 0.66, 0.12, 0x000000, 0, 'stone')
      );
      tower.position.y = 1.72;
      tower.castShadow = true;
      bodyGroup.add(tower);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 8, 10), mkMat(tier, 0.24, 0.8));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 3.2;
      bodyGroup.add(ring);
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.62, 0),
        mkMat(0xc084fc, 0.14, 0.18, 0x9333ea, 0.52, 'emissive')
      );
      crystal.position.y = 4.05;
      bodyGroup.add(crystal);
      turret = crystal;
      spinner = crystal;
      break;
    }

    case 'wall': {
      const wallCol =
        level >= 9 ? 0xf59e0b : level >= 7 ? 0x475569 : level >= 5 ? 0x7e22ce : level >= 3 ? 0x9c958b : 0xc27824;
      const trimCol = level >= 9 ? 0xfef08a : level >= 5 ? 0xe879f9 : 0xf3efe6;
      const h = 1.15 + Math.min(0.65, level * 0.06);
      addBox(bodyGroup, 1.92, h, 1.92, wallCol, h / 2, 0, 0, 0.72, level >= 7 ? 0.5 : 0.06, level >= 3 ? 'stone' : 'wood');
      addBox(bodyGroup, 2.02, 0.22, 2.02, trimCol, h + 0.06, 0, 0, 0.42, 0.35, 'stone');
      // Crenellations
      for (const [cx, cz] of [[-0.65, -0.65], [0.65, -0.65], [-0.65, 0.65], [0.65, 0.65]]) {
        addBox(bodyGroup, 0.48, 0.28, 0.48, trimCol, h + 0.28, cx, cz, 0.48, 0.25, 'stone');
      }
      break;
    }

    case 'bomb': {
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.58, 8, 6), mkMat(0x1f2937, 0.35, 0.7));
      sphere.position.y = 0.48;
      bodyGroup.add(sphere);
      const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.35, 6), mkMat(0xf97316, 0.4, 0, 0xef4444, 0.8));
      fuse.position.y = 1.05;
      bodyGroup.add(fuse);
      break;
    }

    case 'spring_trap': {
      addBox(bodyGroup, 1.4, 0.18, 1.4, 0x78350f, 0.1, 0, 0, 0.8, 0.1);
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.14, 8), mkMat(0x94a3b8, 0.3, 0.8));
      plate.position.y = 0.24;
      bodyGroup.add(plate);
      break;
    }

    case 'flag': {
      addBox(bodyGroup, 0.14, 2.4, 0.14, 0x78350f, 1.2);
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.08), mkMat(isEnemy ? 0xef4444 : 0x2563eb, 0.6, 0.05));
      cloth.position.set(0.56, 2.05, 0);
      bodyGroup.add(cloth);
      flag = cloth;
      break;
    }

    case 'pine_tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 1.0, 6), mkMat(0x78350f, 0.9, 0.02));
      trunk.position.y = 0.5;
      trunk.castShadow = true;
      bodyGroup.add(trunk);
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.05, 1.5, 6), mkMat(0x16a34a, 0.82, 0.02));
      c1.position.y = 1.45;
      c1.castShadow = true;
      bodyGroup.add(c1);
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.3, 6), mkMat(0x22c55e, 0.82, 0.02));
      c2.position.y = 2.3;
      c2.castShadow = true;
      bodyGroup.add(c2);
      break;
    }

    case 'fountain': {
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(1.5, 1.65, 0.55, 10),
        mkMat(0xd6d3d1, 0.68, 0.05, 0x000000, 0, 'stone')
      );
      basin.position.y = 0.28;
      basin.castShadow = true;
      bodyGroup.add(basin);
      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(1.25, 1.25, 0.45, 10),
        mkMat(0x38bdf8, 0.08, 0.25, 0x0284c7, 0.45)
      );
      water.position.y = 0.35;
      bodyGroup.add(water);
      const spout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.35, 1.35, 8),
        mkMat(0xe7e5e4, 0.6, 0.08, 0x000000, 0, 'stone')
      );
      spout.position.y = 0.85;
      bodyGroup.add(spout);
      const jet = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        mkMat(0x7dd3fc, 0.14, 0.1, 0x0284c7, 0.4, 'emissive')
      );
      jet.position.y = 1.75;
      bodyGroup.add(jet);
      spinner = jet;
      break;
    }

    case 'cottage': {
      // Cozy cream-and-timber village house with terracotta pitched roof & glowing amber window
      addBox(bodyGroup, 2.75, 0.25, 2.65, 0xc7c2ba, 0.12, 0, 0, 0.8, 0.04, 'stone');
      addBox(bodyGroup, 2.35, 1.55, 2.05, 0xfdf1d4, 0.98, 0, 0, 0.74, 0.03);
      // Timber framing beams
      addBox(bodyGroup, 2.42, 0.16, 2.12, 0x92400e, 1.72, 0, 0, 0.76, 0.04, 'wood');
      addBox(bodyGroup, 0.18, 1.55, 2.12, 0x92400e, 0.98, -1.08, 0, 0.76, 0.04, 'wood');
      addBox(bodyGroup, 0.18, 1.55, 2.12, 0x92400e, 0.98, 1.08, 0, 0.76, 0.04, 'wood');
      // Pitched terracotta gable roof
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(2.15, 1.55, 4),
        mkMat(isEnemy ? 0xb91c1c : 0xd9480f, 0.55, 0.06, 0x000000, 0, 'roof')
      );
      roof.position.y = 2.52;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      addCrease(roof, 30);
      bodyGroup.add(roof);
      // Chimney
      addBox(bodyGroup, 0.42, 1.0, 0.42, 0x9c958b, 2.75, 0.65, -0.45, 0.82, 0.04, 'stone');
      // Wooden door & glowing cottage window
      addBox(bodyGroup, 0.56, 0.9, 0.1, 0x5c2d0c, 0.66, -0.35, 1.05, 0.76, 0.04, 'wood');
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.46, 0.1),
        mkMat(0xfde68a, 0.22, 0.05, 0xf59e0b, 0.55, 'emissive')
      );
      win.position.set(0.55, 1.0, 1.04);
      bodyGroup.add(win);
      break;
    }

    case 'windmill': {
      // Tapered stone tower with conical roof & spinning wooden sails
      addBox(bodyGroup, 2.6, 0.22, 2.6, 0xc7c2ba, 0.11, 0, 0, 0.8, 0.04, 'stone');
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.88, 1.32, 3.3, 12),
        mkMat(0xf3f0e8, 0.7, 0.04, 0x000000, 0, 'stone')
      );
      tower.position.y = 1.82;
      tower.castShadow = true;
      bodyGroup.add(tower);
      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(1.12, 1.15, 12),
        mkMat(isEnemy ? 0x991b1b : 0xb45309, 0.58, 0.05, 0x000000, 0, 'roof')
      );
      cap.position.y = 4.02;
      cap.castShadow = true;
      bodyGroup.add(cap);
      addBox(bodyGroup, 0.56, 0.95, 0.14, 0x5c2d0c, 0.68, 0, 1.18, 0.78, 0.04, 'wood');

      // Rotating 4-blade windmill hub facing forward (+Z)
      const bladeHub = new THREE.Group();
      bladeHub.position.set(0, 3.05, 1.05);
      const hubPin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.35, 8),
        mkMat(0x92400e, 0.68, 0.08, 0, 0, 'wood')
      );
      hubPin.rotation.x = Math.PI / 2;
      bladeHub.add(hubPin);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.05, 0.08), mkMat(0x92400e, 0.74, 0.04, 0, 0, 'wood'));
        spar.position.y = 1.02;
        arm.add(spar);
        const sail = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.55, 0.05), mkMat(0xfef9e7, 0.78, 0.02));
        sail.position.set(0.32, 1.25, 0.03);
        sail.castShadow = true;
        arm.add(sail);
        bladeHub.add(arm);
      }
      bodyGroup.add(bladeHub);
      spinner = bladeHub;
      break;
    }

    case 'market_stall': {
      // Lively medieval market stall with striped awning, counter & crates
      addBox(bodyGroup, 2.75, 0.18, 2.3, 0xeae5db, 0.09, 0, 0, 0.8, 0.03, 'stone');
      // Corner timber posts
      for (const px of [-1.05, 1.05]) {
        for (const pz of [-0.75, 0.75]) {
          addBox(bodyGroup, 0.16, 1.75, 0.16, 0x92400e, 0.96, px, pz, 0.76, 0.04, 'wood');
        }
      }
      // Wooden counter
      addBox(bodyGroup, 2.25, 0.72, 0.88, 0xb45309, 0.54, 0, 0.36, 0.75, 0.04, 'wood');
      // Striped red & cream awning roof
      const stripeColors = isEnemy ? [0xb91c1c, 0xfef3c7] : [0xef4444, 0xfef9e7];
      for (let i = 0; i < 5; i++) {
        const sx = -0.96 + i * 0.48;
        const slat = new THREE.Mesh(
          new THREE.BoxGeometry(0.49, 0.16, 2.05),
          mkMat(stripeColors[i % 2], 0.58, 0.04)
        );
        slat.position.set(sx, 1.92, 0);
        slat.rotation.x = 0.18;
        slat.castShadow = true;
        bodyGroup.add(slat);
      }
      // Colorful produce & coin crates on counter
      addBox(bodyGroup, 0.42, 0.34, 0.42, 0x22c55e, 1.06, -0.58, 0.34, 0.65, 0.05);
      addBox(bodyGroup, 0.42, 0.34, 0.42, 0xf59e0b, 1.06, 0.0, 0.34, 0.55, 0.15);
      addBox(bodyGroup, 0.42, 0.34, 0.42, 0xfacc15, 1.06, 0.58, 0.34, 0.38, 0.65);
      break;
    }

    case 'torch_pillar': {
      // Stone brazier pillar with warm glowing flame
      addBox(bodyGroup, 0.9, 0.28, 0.9, 0x9c958b, 0.14, 0, 0, 0.78, 0.05, 'stone');
      addBox(bodyGroup, 0.48, 1.45, 0.48, 0xc7c2ba, 1.0, 0, 0, 0.7, 0.06, 'stone');
      addBox(bodyGroup, 0.82, 0.28, 0.82, 0x44403c, 1.82, 0, 0, 0.45, 0.48);
      const flame = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        mkMat(0xfbbf24, 0.14, 0.05, 0xf97316, 0.85, 'emissive')
      );
      flame.position.y = 2.24;
      bodyGroup.add(flame);
      spinner = flame;
      break;
    }
  }

  const scaffold = makeScaffold(sizeWorld);
  const rubble = makeRubble(sizeWorld);
  root.add(scaffold);
  root.add(rubble);

  return { root, turret, spinner, flag, scaffold, rubble, bodyGroup };
}
