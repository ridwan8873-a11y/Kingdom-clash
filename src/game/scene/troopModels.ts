import * as THREE from 'three';
import { TROOP_DEFS } from '../catalog';
import { TroopType } from '../types';

function mat(color: number, roughness = 0.56, metalness = 0.08, emissive = 0x000000, emissiveIntensity = 0) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    envMapIntensity: metalness > 0.4 ? 0.8 : 0.35,
    emissive,
    emissiveIntensity,
  });
}

export function createTroopModel(type: TroopType): THREE.Group {
  const g = new THREE.Group();
  const def = TROOP_DEFS[type];
  const primary = new THREE.Color(def.color).getHex();
  const accent = new THREE.Color(def.accentColor).getHex();

  switch (type) {
    case 'barbarian': {
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 0.4), mat(0xfdba74, 0.75));
      torso.position.y = 0.62;
      torso.castShadow = true;
      g.add(torso);
      const kilt = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.44), mat(accent, 0.8));
      kilt.position.y = 0.26;
      g.add(kilt);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.42), mat(0xfed7aa, 0.7));
      head.position.y = 1.15;
      g.add(head);
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.22, 0.48), mat(primary, 0.65));
      hair.position.y = 1.38;
      g.add(hair);
      const sword = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.88, 0.16), mat(0xe5e7eb, 0.22, 0.85));
      sword.position.set(0.4, 0.85, 0.2);
      sword.rotation.x = 0.45;
      g.add(sword);
      break;
    }
    case 'archer': {
      const cape = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.85, 6), mat(primary, 0.68));
      cape.position.y = 0.48;
      cape.castShadow = true;
      g.add(cape);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 6, 6), mat(0xfed7aa, 0.7));
      head.position.y = 1.02;
      g.add(head);
      const hair = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.32, 6), mat(accent, 0.65));
      hair.position.y = 1.24;
      g.add(hair);
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 5, 8, Math.PI), mat(0x92400e, 0.75));
      bow.position.set(0.22, 0.7, 0.25);
      bow.rotation.y = Math.PI / 2;
      g.add(bow);
      break;
    }
    case 'giant': {
      g.scale.setScalar(1.45);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.85, 0.56), mat(primary, 0.75));
      body.position.y = 0.72;
      body.castShadow = true;
      g.add(body);
      const pants = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.34, 0.52), mat(accent, 0.82));
      pants.position.y = 0.22;
      g.add(pants);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.44), mat(0xfdba74, 0.72));
      head.position.y = 1.32;
      g.add(head);
      for (const side of [-0.52, 0.52]) {
        const fist = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), mat(0xfdba74, 0.72));
        fist.position.set(side, 0.7, 0.14);
        g.add(fist);
      }
      break;
    }
    case 'goblin': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.34), mat(primary, 0.68));
      body.position.y = 0.42;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.38), mat(0x4ade80, 0.65));
      head.position.y = 0.84;
      g.add(head);
      // Loot sack
      const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mat(0xb45309, 0.82));
      sack.position.set(0, 0.58, -0.28);
      g.add(sack);
      break;
    }
    case 'wizard': {
      const robe = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.05, 6), mat(primary, 0.62));
      robe.position.y = 0.54;
      robe.castShadow = true;
      g.add(robe);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 6), mat(0xfed7aa, 0.7));
      head.position.y = 1.16;
      g.add(head);
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.46, 6), mat(accent, 0.6));
      hood.position.y = 1.42;
      g.add(hood);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), mat(0xf97316, 0.15, 0.1, 0xf97316, 0.9));
      orb.position.set(0.34, 0.92, 0.32);
      g.add(orb);
      break;
    }
    case 'healer': {
      // Floating winged angel healer
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.95, 6), mat(primary, 0.5, 0.08, 0xfef08a, 0.25));
      body.position.y = 0.5;
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 6, 6), mat(0xfef9c3, 0.55));
      head.position.y = 1.1;
      g.add(head);
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.045, 5, 10), mat(0xfacc15, 0.2, 0.85, 0xfacc15, 0.5));
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 1.45;
      g.add(halo);
      for (const sx of [-0.52, 0.52]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.08), mat(0xffffff, 0.4, 0.05));
        wing.position.set(sx, 0.88, -0.18);
        wing.rotation.z = sx < 0 ? 0.35 : -0.35;
        g.add(wing);
      }
      break;
    }
    case 'balloon': {
      // Air balloon with basket
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.4, 0.48), mat(0x78350f, 0.85));
      basket.position.y = 0.25;
      g.add(basket);
      const envelope = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 1), mat(primary, 0.55, 0.1));
      envelope.position.y = 1.38;
      envelope.castShadow = true;
      g.add(envelope);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.08, 6, 10), mat(0x1f2937, 0.5, 0.4));
      band.rotation.x = Math.PI / 2;
      band.position.y = 1.38;
      g.add(band);
      break;
    }
    case 'dragon': {
      g.scale.setScalar(1.3);
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.65, 1.35), mat(primary, 0.52, 0.18, 0x9a3412, 0.2));
      body.position.y = 0.9;
      body.castShadow = true;
      g.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.45, 0.68), mat(accent, 0.5, 0.15));
      head.position.set(0, 1.15, 0.92);
      g.add(head);
      const jawGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mat(0xfde047, 0.2, 0, 0xf97316, 0.9));
      jawGlow.position.set(0, 1.02, 1.32);
      g.add(jawGlow);
      for (const sx of [-0.95, 0.95]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.12, 0.85), mat(accent, 0.58, 0.08));
        wing.position.set(sx, 1.15, 0.05);
        wing.rotation.z = sx < 0 ? 0.35 : -0.35;
        g.add(wing);
      }
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.95, 5), mat(primary, 0.55));
      tail.rotation.x = -Math.PI / 2;
      tail.position.set(0, 0.85, -1.05);
      g.add(tail);
      break;
    }
  }

  return g;
}

export function createBarbarianKingModel(enraged = false): THREE.Group {
  const g = new THREE.Group();
  g.scale.setScalar(enraged ? 1.9 : 1.55);

  const skinMat = mat(0xfdba74, 0.72);
  const goldMat = mat(0xfacc15, 0.25, 0.85, enraged ? 0xf59e0b : 0x000000, enraged ? 0.7 : 0);
  const steelMat = mat(0xe2e8f0, 0.2, 0.88, enraged ? 0xf97316 : 0x000000, enraged ? 0.4 : 0);
  const capeMat = mat(0xb91c1c, 0.78, 0.05);
  const leatherMat = mat(0x78350f, 0.82);

  // Muscular Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.95, 0.58), skinMat);
  torso.position.y = 0.85;
  torso.castShadow = true;
  g.add(torso);

  // Spiked Pauldrons (Shoulders)
  for (const sx of [-0.62, 0.62]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.52), goldMat);
    pauldron.position.set(sx, 1.25, 0);
    g.add(pauldron);
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 4), goldMat);
    spike.position.set(sx < 0 ? sx - 0.1 : sx + 0.1, 1.48, 0);
    g.add(spike);
  }

  // Kilt & Iron Belt
  const kilt = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.44, 0.62), leatherMat);
  kilt.position.y = 0.38;
  g.add(kilt);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.16, 0.66), goldMat);
  belt.position.y = 0.56;
  g.add(belt);

  // Head & Beard
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.52, 0.52), mat(0xfed7aa, 0.68));
  head.position.y = 1.55;
  g.add(head);
  const beard = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.28, 0.56), mat(0xf59e0b, 0.65));
  beard.position.set(0, 1.35, 0.08);
  g.add(beard);

  // Golden Spiked Crown
  const crownBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.58), goldMat);
  crownBase.position.y = 1.82;
  g.add(crownBase);
  for (const [cx, cz] of [[-0.22, 0.22], [0.22, 0.22], [-0.22, -0.22], [0.22, -0.22], [0, 0.26]]) {
    const crownSpike = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), goldMat);
    crownSpike.position.set(cx, 1.98, cz);
    g.add(crownSpike);
  }

  // Royal Crimson Cape
  const cape = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.15, 0.1), capeMat);
  cape.position.set(0, 0.8, -0.36);
  cape.rotation.x = -0.15;
  g.add(cape);

  // Giant Greatsword (Right Hand)
  const swordGroup = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.45, 0.28), steelMat);
  blade.position.y = 0.72;
  blade.castShadow = true;
  swordGroup.add(blade);
  const crossguard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.56), goldMat);
  crossguard.position.y = 0.04;
  swordGroup.add(crossguard);
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.12, 5, 5), goldMat);
  pommel.position.y = -0.22;
  swordGroup.add(pommel);

  swordGroup.position.set(0.65, 0.95, 0.35);
  swordGroup.rotation.x = 0.42;
  swordGroup.rotation.z = -0.15;
  g.add(swordGroup);

  // Iron Fist (Left Hand Gauntlet)
  const gauntletMat = mat(enraged ? 0xf97316 : 0x475569, 0.3, 0.75, enraged ? 0xf97316 : 0x000000, enraged ? 0.9 : 0);
  const gauntlet = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), gauntletMat);
  gauntlet.position.set(-0.65, 0.88, 0.22);
  g.add(gauntlet);

  // Enraged visual aura ring
  if (enraged) {
    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.9, 0.08, 6, 16),
      mat(0xf59e0b, 0.1, 0.2, 0xf59e0b, 1.0)
    );
    aura.rotation.x = Math.PI / 2;
    aura.position.y = 0.12;
    g.add(aura);
  }

  return g;
}
