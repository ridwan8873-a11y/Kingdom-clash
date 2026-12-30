import * as THREE from 'three';
import { GRID_SIZE } from '../catalog';

export interface ProceduralTextures {
  grass: THREE.CanvasTexture;
  grassEnemy: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  stoneMap: THREE.CanvasTexture;
  stoneBump: THREE.CanvasTexture;
  stoneNormal: THREE.CanvasTexture;
  stoneRoughness: THREE.CanvasTexture;
  roofMap: THREE.CanvasTexture;
  roofNormal: THREE.CanvasTexture;
  roofRoughness: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodNormal: THREE.CanvasTexture;
  woodRoughness: THREE.CanvasTexture;
  cliffMap: THREE.CanvasTexture;
  cliffNormal: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  sunMote: THREE.CanvasTexture;
  shoreFoam: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  repeatX: number,
  repeatY: number,
  aniso: number,
  isColor: boolean
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = aniso;
  tex.needsUpdate = true;
  return tex;
}

/** Converts a grayscale height array into a tileable tangent-space normal CanvasTexture (linear space). */
function heightToNormalTexture(
  heightData: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  aniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  const sample = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return heightData[wy * size + wx];
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const hL = sample(x - 1, y);
      const hR = sample(x + 1, y);
      const hU = sample(x, y - 1);
      const hD = sample(x, y + 1);

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      d[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      d[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      d[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  return configureTexture(new THREE.CanvasTexture(canvas), repeatX, repeatY, aniso, false);
}

function makeRoughnessTexture(
  values: Float32Array,
  size: number,
  repeatX: number,
  repeatY: number,
  aniso: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  for (let i = 0; i < size * size; i++) {
    const v = Math.max(0, Math.min(255, Math.round(values[i] * 255)));
    const idx = i * 4;
    d[idx] = v;
    d[idx + 1] = v;
    d[idx + 2] = v;
    d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return configureTexture(new THREE.CanvasTexture(canvas), repeatX, repeatY, aniso, false);
}

/** Deterministic seamless value noise for clean stylized procedural textures */
function tileNoise(x: number, y: number, period: number, seed: number): number {
  const hash = (ix: number, iy: number) => {
    const px = ((ix % period) + period) % period;
    const py = ((iy % period) + period) % period;
    const n = Math.sin(px * 127.1 + py * 311.7 + seed * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbmTileable(u: number, v: number, baseFreq: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = baseFreq;
  for (let i = 0; i < 3; i++) {
    sum += tileNoise(u * freq, v * freq, freq, seed + i * 19) * amp;
    freq *= 2;
    amp *= 0.5;
  }
  return sum;
}

export function createProceduralTextures(maxAnisotropy = 4, compact = false): ProceduralTextures {
  const anisoCap = compact ? Math.min(4, maxAnisotropy) : Math.min(16, maxAnisotropy);
  const grassRepeat = GRID_SIZE / 2;

  // 1. Clash-of-Clans Lush Hand-Painted Checkerboard Meadow Grass
  const makeGrassAlbedo = (
    c1: string,
    c2: string,
    tuftLight: string,
    tuftDark: string,
    petalColor: string,
    centerColor: string
  ) => {
    const size = compact ? 256 : 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const tile = size / 2;

    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const isLight = (x + y) % 2 === 0;
        ctx.fillStyle = isLight ? c1 : c2;
        ctx.fillRect(x * tile, y * tile, tile, tile);

        // Crisp, subtle Supercell lawn-tile bevel highlight + shadow edge
        ctx.strokeStyle = isLight ? 'rgba(255,255,225,0.12)' : 'rgba(20,55,10,0.08)';
        ctx.lineWidth = Math.max(2, size / 128);
        ctx.strokeRect(x * tile + 1, y * tile + 1, tile - 2, tile - 2);
      }
    }

    // Crisp hand-painted grass blade clusters (clean vector strokes, zero muddy noise)
    const tuftCount = compact ? 90 : 180;
    const bladeScale = size / 512;
    for (let i = 0; i < tuftCount; i++) {
      const gx = ((i * 137 + (i % 7) * 31) % (size - 16)) + 8;
      const gy = ((i * 211 + (i % 5) * 29) % (size - 16)) + 8;
      ctx.strokeStyle = i % 3 === 0 ? tuftDark : tuftLight;
      ctx.globalAlpha = i % 3 === 0 ? 0.22 : 0.28;
      ctx.lineWidth = Math.max(1.2, 2.2 * bladeScale);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3.5 * bladeScale, gy - 7.5 * bladeScale);
      ctx.moveTo(gx + 1.5 * bladeScale, gy);
      ctx.lineTo(gx + 1.8 * bladeScale, gy - 9.0 * bladeScale);
      ctx.moveTo(gx + 3 * bladeScale, gy);
      ctx.lineTo(gx + 6.5 * bladeScale, gy - 6.8 * bladeScale);
      ctx.stroke();
    }

    // Crisp CoC clover patches & painted daisies
    const flowerCount = compact ? 7 : 12;
    for (let i = 0; i < flowerCount; i++) {
      const fx = ((i * 173 + 47) % (size - 24)) + 12;
      const fy = ((i * 269 + 63) % (size - 24)) + 12;
      const r = (2.6 + (i % 2) * 0.8) * bladeScale;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = petalColor;
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(fx + Math.cos(a) * r * 1.15, fy + Math.sin(a) * r * 1.15, r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = centerColor;
      ctx.beginPath();
      ctx.arc(fx, fy, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    return configureTexture(new THREE.CanvasTexture(canvas), grassRepeat, grassRepeat, anisoCap, true);
  };

  // Gentle velvety grass relief (low strength so grass looks plush & crisp, never noisy)
  const grassSize = compact ? 64 : 128;
  const grassH = new Float32Array(grassSize * grassSize);
  const grassR = new Float32Array(grassSize * grassSize);
  for (let y = 0; y < grassSize; y++) {
    for (let x = 0; x < grassSize; x++) {
      const u = x / grassSize;
      const v = y / grassSize;
      const checker = (Math.floor(u * 2) + Math.floor(v * 2)) % 2;
      const n = fbmTileable(u, v, 6, 11);
      grassH[y * grassSize + x] = n * 0.65 + 0.35;
      grassR[y * grassSize + x] = (checker === 0 ? 0.78 : 0.84) + (n - 0.5) * 0.06;
    }
  }
  const grassNormal = heightToNormalTexture(grassH, grassSize, 0.72, grassRepeat, grassRepeat, anisoCap);
  const grassRoughness = makeRoughnessTexture(grassR, grassSize, grassRepeat, grassRepeat, anisoCap);

  // 2. Crisp Hand-Painted Stylized Ashlar Stone Set (Albedo Detail + Gentle Normal + Clean Roughness)
  const stoneSize = compact ? 128 : 256;
  const stoneH = new Float32Array(stoneSize * stoneSize);
  const stoneR = new Float32Array(stoneSize * stoneSize);
  const stoneAlbedoCanvas = document.createElement('canvas');
  stoneAlbedoCanvas.width = stoneSize;
  stoneAlbedoCanvas.height = stoneSize;
  const sactx = stoneAlbedoCanvas.getContext('2d')!;
  const saImg = sactx.createImageData(stoneSize, stoneSize);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = stoneSize;
  bumpCanvas.height = stoneSize;
  const bctx = bumpCanvas.getContext('2d')!;
  const bImg = bctx.createImageData(stoneSize, stoneSize);

  const brickH = stoneSize / 4;
  const brickW = stoneSize / 4;
  const mortarPx = Math.max(2, Math.round(stoneSize / 64));

  for (let y = 0; y < stoneSize; y++) {
    for (let x = 0; x < stoneSize; x++) {
      const row = Math.floor(y / brickH);
      const localY = y % brickH;
      const offsetX = row % 2 === 0 ? 0 : brickW / 2;
      const sx = (x + offsetX) % stoneSize;
      const col = Math.floor(sx / brickW);
      const localX = sx % brickW;

      const isMortar =
        localX < mortarPx ||
        localX >= brickW - mortarPx ||
        localY < mortarPx ||
        localY >= brickH - mortarPx;
      const grain = fbmTileable(x / stoneSize, y / stoneSize, 8, 31);
      const brickTint = (((row * 7 + col * 13) % 5) - 2) * 0.018;

      let heightVal = 0.72;
      let roughVal = 0.58;
      let albedoLum = 0.94;

      if (isMortar) {
        heightVal = 0.25;
        roughVal = 0.86;
        albedoLum = 0.72;
      } else {
        const edgeDistX = Math.min(localX - mortarPx, brickW - mortarPx - 1 - localX) / (brickW * 0.14);
        const edgeDistY = Math.min(localY - mortarPx, brickH - mortarPx - 1 - localY) / (brickH * 0.18);
        const bevel = Math.min(1, Math.min(edgeDistX, edgeDistY));
        // Subtle sunlit top-edge highlight on each stone block for Supercell hand-painted crispness
        const topHighlight = localY < mortarPx + brickH * 0.16 ? 0.05 : 0;
        heightVal = 0.56 + bevel * 0.34 + (grain - 0.5) * 0.06;
        roughVal = 0.54 + (1 - bevel) * 0.14 + (grain - 0.5) * 0.05;
        albedoLum = Math.min(1.0, 0.92 + bevel * 0.05 + topHighlight + brickTint + (grain - 0.5) * 0.04);
      }

      const i = y * stoneSize + x;
      stoneH[i] = heightVal;
      stoneR[i] = roughVal;

      const idx = i * 4;
      const lumByte = Math.max(0, Math.min(255, Math.round(albedoLum * 255)));
      saImg.data[idx] = lumByte;
      saImg.data[idx + 1] = lumByte;
      saImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(lumByte * 0.985)));
      saImg.data[idx + 3] = 255;

      const shade = Math.round(heightVal * 255);
      bImg.data[idx] = shade;
      bImg.data[idx + 1] = shade;
      bImg.data[idx + 2] = shade;
      bImg.data[idx + 3] = 255;
    }
  }
  sactx.putImageData(saImg, 0, 0);
  bctx.putImageData(bImg, 0, 0);

  const stoneMap = configureTexture(new THREE.CanvasTexture(stoneAlbedoCanvas), 1.5, 1.5, anisoCap, true);
  const stoneBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), 1.5, 1.5, anisoCap, false);
  const stoneNormal = heightToNormalTexture(stoneH, stoneSize, 1.45, 1.5, 1.5, anisoCap);
  const stoneRoughness = makeRoughnessTexture(stoneR, stoneSize, 1.5, 1.5, anisoCap);

  // 3. Hand-Painted Stylized Scalloped Roof Shingle Set
  const roofSize = compact ? 128 : 256;
  const roofH = new Float32Array(roofSize * roofSize);
  const roofR = new Float32Array(roofSize * roofSize);
  const roofAlbedoCanvas = document.createElement('canvas');
  roofAlbedoCanvas.width = roofSize;
  roofAlbedoCanvas.height = roofSize;
  const ractx = roofAlbedoCanvas.getContext('2d')!;
  const raImg = ractx.createImageData(roofSize, roofSize);

  const shingleH = roofSize / 8;
  const shingleW = roofSize / 4;

  for (let y = 0; y < roofSize; y++) {
    for (let x = 0; x < roofSize; x++) {
      const row = Math.floor(y / shingleH);
      const localY = (y % shingleH) / shingleH;
      const sx = (x + (row % 2) * (shingleW / 2)) % roofSize;
      const col = Math.floor(sx / shingleW);
      const localX = (sx % shingleW) / shingleW;

      const arch = Math.sin(localX * Math.PI);
      const seamX = localX < 0.05 || localX > 0.95;
      const seamY = localY > 0.88;
      const grain = fbmTileable(x / roofSize, y / roofSize, 10, 47);
      const tileTone = (((row * 5 + col * 11) % 5) - 2) * 0.022;

      const hVal = arch * 0.45 + (0.3 + localY * 0.7) * 0.48 + grain * 0.07 - (seamY ? 0.28 : 0);
      const rVal = 0.42 + (1 - arch) * 0.16 + (seamY ? 0.18 : 0);
      const lum = Math.min(
        1.0,
        (seamY ? 0.72 : seamX ? 0.82 : 0.89 + arch * 0.08 + (1 - localY) * 0.05) + tileTone
      );

      const i = y * roofSize + x;
      roofH[i] = Math.max(0, hVal);
      roofR[i] = rVal;

      const idx = i * 4;
      const b = Math.max(0, Math.min(255, Math.round(lum * 255)));
      raImg.data[idx] = b;
      raImg.data[idx + 1] = b;
      raImg.data[idx + 2] = b;
      raImg.data[idx + 3] = 255;
    }
  }
  ractx.putImageData(raImg, 0, 0);

  const roofMap = configureTexture(new THREE.CanvasTexture(roofAlbedoCanvas), 3, 2, anisoCap, true);
  const roofNormal = heightToNormalTexture(roofH, roofSize, 1.35, 3, 2, anisoCap);
  const roofRoughness = makeRoughnessTexture(roofR, roofSize, 3, 2, anisoCap);

  // 4. Clean Stylized Timber Plank Set
  const woodSize = compact ? 128 : 256;
  const woodH = new Float32Array(woodSize * woodSize);
  const woodR = new Float32Array(woodSize * woodSize);
  const woodAlbedoCanvas = document.createElement('canvas');
  woodAlbedoCanvas.width = woodSize;
  woodAlbedoCanvas.height = woodSize;
  const wactx = woodAlbedoCanvas.getContext('2d')!;
  const waImg = wactx.createImageData(woodSize, woodSize);
  const plankStep = woodSize / 4;

  for (let y = 0; y < woodSize; y++) {
    for (let x = 0; x < woodSize; x++) {
      const u = x / woodSize;
      const v = y / woodSize;
      const plankIdx = Math.floor(y / plankStep);
      const localY = y % plankStep;
      const isSeam = localY < Math.max(2, woodSize / 64);
      const grain = Math.sin((v * 20 + fbmTileable(u, v, 5, 77) * 2.4) * Math.PI * 2) * 0.5 + 0.5;
      const plankShift = ((plankIdx * 3) % 3 - 1) * 0.025;

      const i = y * woodSize + x;
      woodH[i] = isSeam ? 0.15 : 0.62 + grain * 0.28;
      woodR[i] = isSeam ? 0.88 : 0.64 + (1 - grain) * 0.16;

      const lum = isSeam ? 0.72 : Math.min(1.0, 0.88 + grain * 0.08 + plankShift);
      const idx = i * 4;
      const b = Math.max(0, Math.min(255, Math.round(lum * 255)));
      waImg.data[idx] = b;
      waImg.data[idx + 1] = b;
      waImg.data[idx + 2] = Math.round(b * 0.96);
      waImg.data[idx + 3] = 255;
    }
  }
  wactx.putImageData(waImg, 0, 0);

  const woodMap = configureTexture(new THREE.CanvasTexture(woodAlbedoCanvas), 1.5, 1.5, anisoCap, true);
  const woodNormal = heightToNormalTexture(woodH, woodSize, 1.15, 1.5, 1.5, anisoCap);
  const woodRoughness = makeRoughnessTexture(woodR, woodSize, 1.5, 1.5, anisoCap);

  // 5. Stratified Cliff / Soil Island Side PBR (clean stylized warm earth bands)
  const cliffSize = compact ? 64 : 128;
  const cliffH = new Float32Array(cliffSize * cliffSize);
  const cliffCanvas = document.createElement('canvas');
  cliffCanvas.width = cliffSize;
  cliffCanvas.height = cliffSize;
  const cctx = cliffCanvas.getContext('2d')!;
  const cimg = cctx.createImageData(cliffSize, cliffSize);
  for (let y = 0; y < cliffSize; y++) {
    for (let x = 0; x < cliffSize; x++) {
      const u = x / cliffSize;
      const v = y / cliffSize;
      const strata = Math.sin((v * 5 + fbmTileable(u, v, 4, 91) * 1.1) * Math.PI * 2) * 0.5 + 0.5;
      const rock = fbmTileable(u, v, 8, 103);
      const h = strata * 0.6 + rock * 0.4;
      cliffH[y * cliffSize + x] = h;
      const idx = (y * cliffSize + x) * 4;
      const r = 138 + h * 54 - v * 26;
      const g = 104 + h * 42 - v * 22;
      const b = 68 + h * 28 - v * 14;
      cimg.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      cimg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      cimg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      cimg.data[idx + 3] = 255;
    }
  }
  cctx.putImageData(cimg, 0, 0);
  const cliffMap = configureTexture(new THREE.CanvasTexture(cliffCanvas), 6, 1, anisoCap, true);
  const cliffNormal = heightToNormalTexture(cliffH, cliffSize, 1.8, 6, 1, anisoCap);

  // 6. Seamless Animated Water Ripple Normal Map
  const waterSize = compact ? 64 : 128;
  const waterH = new Float32Array(waterSize * waterSize);
  for (let y = 0; y < waterSize; y++) {
    for (let x = 0; x < waterSize; x++) {
      const u = x / waterSize;
      const v = y / waterSize;
      const wave1 = Math.sin((u * 2 + v * 1) * Math.PI * 2 + fbmTileable(u, v, 4, 205) * 2.0) * 0.28;
      const wave2 = Math.cos((u * 1 - v * 3) * Math.PI * 2 + fbmTileable(u, v, 6, 217) * 1.6) * 0.22;
      const ripple = fbmTileable(u, v, 8, 211) * 0.4;
      waterH[y * waterSize + x] = 0.5 + wave1 * 0.35 + wave2 * 0.35 + (ripple - 0.5) * 0.6;
    }
  }
  const waterNormal = heightToNormalTexture(waterH, waterSize, 1.35, 14, 14, anisoCap);

  // 7. Crisp Soft Radial Contact Shadow Disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sctx = shadowCanvas.getContext('2d')!;
  const grad = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(18, 38, 12, 0.52)');
  grad.addColorStop(0.62, 'rgba(18, 38, 12, 0.22)');
  grad.addColorStop(1, 'rgba(18, 38, 12, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);

  // 8. Soft golden sun-mote sprite texture
  const moteCanvas = document.createElement('canvas');
  moteCanvas.width = 64;
  moteCanvas.height = 64;
  const mctx = moteCanvas.getContext('2d')!;
  const mgrad = mctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  mgrad.addColorStop(0, 'rgba(255, 248, 210, 1.0)');
  mgrad.addColorStop(0.35, 'rgba(255, 232, 150, 0.55)');
  mgrad.addColorStop(1, 'rgba(255, 220, 120, 0)');
  mctx.fillStyle = mgrad;
  mctx.fillRect(0, 0, 64, 64);
  const sunMote = new THREE.CanvasTexture(moteCanvas);
  sunMote.colorSpace = THREE.SRGBColorSpace;

  // 9. Crisp stylized coastal shoreline foam border
  const foamSize = compact ? 128 : 256;
  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = foamSize;
  foamCanvas.height = foamSize;
  const fctx = foamCanvas.getContext('2d')!;
  fctx.clearRect(0, 0, foamSize, foamSize);
  const drawEdgeBand = (pad: number, alpha: number, width: number) => {
    fctx.strokeStyle = `rgba(232, 250, 255, ${alpha})`;
    fctx.lineWidth = width;
    fctx.lineJoin = 'round';
    fctx.strokeRect(pad, pad, foamSize - pad * 2, foamSize - pad * 2);
  };
  drawEdgeBand(36, 0.28, 20);
  drawEdgeBand(44, 0.55, 9);
  drawEdgeBand(50, 0.82, 4);
  const shoreFoam = new THREE.CanvasTexture(foamCanvas);
  shoreFoam.colorSpace = THREE.SRGBColorSpace;

  // Vibrant Clash-of-Clans sunny lawn green + crisp enemy turf
  const grass = makeGrassAlbedo('#73c43c', '#63b530', '#96e257', '#4e9b22', '#ffffff', '#fde047');
  const grassEnemy = makeGrassAlbedo('#7eb83e', '#6da430', '#a0da5b', '#558922', '#fed7aa', '#f97316');

  return {
    grass,
    grassEnemy,
    grassNormal,
    grassRoughness,
    stoneMap,
    stoneBump,
    stoneNormal,
    stoneRoughness,
    roofMap,
    roofNormal,
    roofRoughness,
    woodMap,
    woodNormal,
    woodRoughness,
    cliffMap,
    cliffNormal,
    waterNormal,
    contactShadow,
    sunMote,
    shoreFoam,
    dispose: () => {
      grass.dispose();
      grassEnemy.dispose();
      grassNormal.dispose();
      grassRoughness.dispose();
      stoneMap.dispose();
      stoneBump.dispose();
      stoneNormal.dispose();
      stoneRoughness.dispose();
      roofMap.dispose();
      roofNormal.dispose();
      roofRoughness.dispose();
      woodMap.dispose();
      woodNormal.dispose();
      woodRoughness.dispose();
      cliffMap.dispose();
      cliffNormal.dispose();
      waterNormal.dispose();
      contactShadow.dispose();
      sunMote.dispose();
      shoreFoam.dispose();
    },
  };
}

export function getThemeGrassColors(theme: string): { c1: number; c2: number } {
  switch (theme) {
    case 'forest':
      return { c1: 0xd2f5c4, c2: 0xbde8ad };
    case 'desert':
      return { c1: 0xffe4ad, c2: 0xf2cf8a };
    case 'volcanic':
      return { c1: 0xd9b3a8, c2: 0xc2988c };
    case 'royal':
      return { c1: 0xd8f7d9, c2: 0xc1ecc4 };
    case 'stone':
      return { c1: 0xe3ecd8, c2: 0xcbd8c0 };
    default:
      return { c1: 0xf0fce6, c2: 0xdbf0cc };
  }
}
