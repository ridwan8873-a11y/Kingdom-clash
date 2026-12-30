import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  COLOR_GRADING_PRESETS,
  ColorGradingPreset,
  createSeededRng,
} from '../graphicsConfig';
import { ProceduralTextures } from './textures';

/** Custom filmic color-grading + crisp 5-tap clarity sharpen + split-toning + vignette shader pass */
const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uSharpen: { value: 0.34 },
    uContrast: { value: 1.07 },
    uSaturation: { value: 1.13 },
    uHighlightTint: { value: new THREE.Vector3(1.02, 1.01, 0.98) },
    uShadowTint: { value: new THREE.Vector3(0.95, 0.98, 1.04) },
    uVignette: { value: 0.12 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uSharpen;
    uniform float uContrast;
    uniform float uSaturation;
    uniform vec3 uHighlightTint;
    uniform vec3 uShadowTint;
    uniform float uVignette;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 center = max(texel.rgb, vec3(0.0));

      // Lightweight 5-tap crisp clarity filter so stonework, roofs & lawn edges never blur
      vec2 stepUv = 1.0 / max(uResolution, vec2(1.0));
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, stepUv.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, stepUv.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(stepUv.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(stepUv.x, 0.0)).rgb;
      vec3 blurAvg = 0.25 * (n + s + e + w);
      vec3 col = max(center + (center - blurAvg) * uSharpen, vec3(0.0));

      // Gentle luminance-aware split toning (warm sunlight highs, crisp cool sky shadows)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = clamp(1.0 - smoothstep(0.04, 0.48, luma), 0.0, 1.0);
      float highlightMask = clamp(smoothstep(0.35, 1.15, luma), 0.0, 1.0);
      col *= mix(vec3(1.0), uShadowTint, shadowMask * 0.55);
      col *= mix(vec3(1.0), uHighlightTint, highlightMask * 0.65);

      // Pivoted contrast in linear space around mid-gray
      float pivot = 0.18;
      col = max(pivot * pow(max(col / pivot, vec3(1e-4)), vec3(uContrast)), vec3(0.0));

      // Clean vibrant saturation boost
      float newLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = max(mix(vec3(newLuma), col, uSaturation), vec3(0.0));

      // Soft edge vignette
      vec2 centered = (vUv - 0.5) * vec2(1.0, 1.08);
      float vig = smoothstep(0.45, 1.02, length(centered));
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

export interface PostPipeline {
  composer: EffectComposer;
  bloomPass: UnrealBloomPass;
  gradingPass: ShaderPass;
  applyPreset: (preset: ColorGradingPreset) => void;
  resize: (width: number, height: number, pixelRatio: number) => void;
  dispose: () => void;
}

export function createPostPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): PostPipeline {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const preset = COLOR_GRADING_PRESETS.home;
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(width / 4)), Math.max(1, Math.floor(height / 4))),
    preset.bloomStrength,
    preset.bloomRadius,
    preset.bloomThreshold
  );
  composer.addPass(bloomPass);

  const gradingPass = new ShaderPass(ColorGradingShader);
  const initPr = renderer.getPixelRatio();
  gradingPass.uniforms.uResolution.value.set(Math.max(1, width * initPr), Math.max(1, height * initPr));
  composer.addPass(gradingPass);

  // OutputPass performs ACESFilmicToneMapping + LinearToSRGB
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const applyPreset = (p: ColorGradingPreset) => {
    renderer.toneMappingExposure = p.exposure;
    bloomPass.enabled = p.bloomStrength > 0.01;
    bloomPass.strength = p.bloomStrength;
    bloomPass.threshold = p.bloomThreshold;
    bloomPass.radius = p.bloomRadius;
    gradingPass.uniforms.uSharpen.value = p.sharpen;
    gradingPass.uniforms.uContrast.value = p.contrast;
    gradingPass.uniforms.uSaturation.value = p.saturation;
    gradingPass.uniforms.uHighlightTint.value.set(p.highlightTint[0], p.highlightTint[1], p.highlightTint[2]);
    gradingPass.uniforms.uShadowTint.value.set(p.shadowTint[0], p.shadowTint[1], p.shadowTint[2]);
    gradingPass.uniforms.uVignette.value = p.vignetteStrength;
  };
  applyPreset(preset);

  return {
    composer,
    bloomPass,
    gradingPass,
    applyPreset,
    resize: (w: number, h: number, pr: number) => {
      composer.setPixelRatio(pr);
      composer.setSize(w, h);
      gradingPass.uniforms.uResolution.value.set(Math.max(1, w * pr), Math.max(1, h * pr));
      bloomPass.resolution.set(Math.max(1, Math.floor(w / 4)), Math.max(1, Math.floor(h / 4)));
    },
    dispose: () => {
      bloomPass.dispose();
      composer.dispose();
    },
  };
}

export interface ReflectiveOceanSystem {
  group: THREE.Group;
  reflector: Reflector | null;
  waterMesh: THREE.Mesh;
  foamMesh: THREE.Mesh;
  setReflectionEnabled: (enabled: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

export function createReflectiveOcean(
  textures: ProceduralTextures,
  islandOuterSize: number,
  enableReflector: boolean
): ReflectiveOceanSystem {
  const group = new THREE.Group();
  const waterY = -3.6;

  // Real planar Reflector mirror beneath the semi-transparent ocean surface
  let reflector: Reflector | null = null;
  if (enableReflector) {
    const mirrorGeo = new THREE.PlaneGeometry(640, 640);
    reflector = new Reflector(mirrorGeo, {
      clipBias: 0.004,
      textureWidth: 512,
      textureHeight: 512,
      color: 0x6ba9c9,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.y = waterY - 0.05;
    group.add(reflector);
  }

  // Crisp tropical CoC-style coastal ocean surface (vibrant turquoise-blue, no glare)
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x269ad6,
    roughness: 0.36,
    metalness: 0.06,
    envMapIntensity: 0.32,
    normalMap: textures.waterNormal,
    normalScale: new THREE.Vector2(0.1, 0.1),
    transparent: enableReflector,
    opacity: enableReflector ? 0.72 : 1.0,
    depthWrite: !enableReflector,
  });
  const waterGeo = new THREE.PlaneGeometry(640, 640);
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.rotation.x = -Math.PI / 2;
  waterMesh.position.y = waterY;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Soft shoreline foam skirt ringing the island cliffs
  const foamGeo = new THREE.PlaneGeometry(islandOuterSize + 15.5, islandOuterSize + 15.5);
  const foamMat = new THREE.MeshBasicMaterial({
    map: textures.shoreFoam,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const foamMesh = new THREE.Mesh(foamGeo, foamMat);
  foamMesh.rotation.x = -Math.PI / 2;
  foamMesh.position.y = waterY + 0.06;
  group.add(foamMesh);

  const setReflectionEnabled = (enabled: boolean) => {
    if (reflector) {
      reflector.visible = enabled;
    }
    const active = enabled && reflector !== null;
    waterMat.transparent = active;
    waterMat.opacity = active ? 0.68 : 1.0;
    waterMat.depthWrite = !active;
    waterMat.needsUpdate = true;
  };

  return {
    group,
    reflector,
    waterMesh,
    foamMesh,
    setReflectionEnabled,
    update: (dt: number, elapsed: number) => {
      textures.waterNormal.offset.x = (textures.waterNormal.offset.x + dt * 0.022) % 1;
      textures.waterNormal.offset.y = (textures.waterNormal.offset.y + dt * 0.015) % 1;
      const pulse = 1.0 + Math.sin(elapsed * 1.45) * 0.018;
      foamMesh.scale.set(pulse, pulse, 1);
      foamMat.opacity = 0.56 + Math.sin(elapsed * 1.9) * 0.12;
    },
    dispose: () => {
      waterGeo.dispose();
      waterMat.dispose();
      foamGeo.dispose();
      foamMat.dispose();
      if (reflector) {
        reflector.dispose();
        reflector.geometry.dispose();
      }
    },
  };
}

export interface VolumetricLightSystem {
  group: THREE.Group;
  setIntensity: (opacity: number) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
}

/**
 * Creates soft diagonal volumetric sun shafts (god rays) aligned with the key light
 * plus gently drifting golden sun motes floating across the village plateau.
 */
export function createVolumetricSunShafts(
  textures: ProceduralTextures,
  sunDirection: THREE.Vector3
): VolumetricLightSystem {
  const group = new THREE.Group();

  const shaftUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.0 },
    uColor: { value: new THREE.Color(0xfff1c2) },
  };

  const shaftMat = new THREE.ShaderMaterial({
    uniforms: shaftUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalWorld;
      varying vec3 vViewDir;

      void main() {
        float horiz = sin(vUv.x * 3.14159265);
        horiz = pow(max(horiz, 0.0), 2.0);
        float vert = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float facing = pow(abs(dot(normalize(vNormalWorld), normalize(vViewDir))), 0.75);
        float rays = 0.78 + 0.22 * sin(vUv.x * 12.0 + uTime * 0.22);
        float alpha = horiz * vert * facing * rays * uOpacity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });

  // Gentle trailer-only diagonal sun shafts (hidden during normal play to prevent glare/lag)
  const dir = sunDirection.clone().normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, dir);

  const shaftsGroup = new THREE.Group();
  shaftsGroup.visible = false;
  const specs: Array<{ x: number; y: number; z: number; w: number; h: number; twist: number }> = [
    { x: 2, y: 15, z: 0, w: 12, h: 34, twist: 0.2 },
    { x: -9, y: 16, z: -5, w: 10, h: 32, twist: 1.1 },
  ];

  const shaftGeos: THREE.BufferGeometry[] = [];
  for (const s of specs) {
    const geo = new THREE.PlaneGeometry(s.w, s.h);
    shaftGeos.push(geo);
    const mesh = new THREE.Mesh(geo, shaftMat);
    mesh.position.set(s.x, s.y, s.z);
    mesh.quaternion.copy(quat);
    mesh.rotateY(s.twist);
    shaftsGroup.add(mesh);
  }
  group.add(shaftsGroup);

  // Subtle lightweight drifting sunlit pollen motes
  const moteCount = 24;
  const rng = createSeededRng(7331);
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePositions[i * 3] = (rng() - 0.5) * 80;
    motePositions[i * 3 + 1] = 2.0 + rng() * 14.0;
    motePositions[i * 3 + 2] = (rng() - 0.5) * 80;
    moteSeeds[i] = rng() * Math.PI * 2;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  const moteMat = new THREE.PointsMaterial({
    map: textures.sunMote,
    color: 0xfff3c4,
    size: 0.55,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  return {
    group,
    setIntensity: (opacity: number) => {
      shaftUniforms.uOpacity.value = opacity;
      shaftsGroup.visible = opacity > 0.002;
      moteMat.opacity = opacity > 0.002 ? 0.36 : 0.2;
    },
    update: (elapsed: number) => {
      if (shaftsGroup.visible) {
        shaftUniforms.uTime.value = elapsed;
      }
      const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < moteCount; i++) {
        const s = moteSeeds[i];
        const y = 2.0 + ((posAttr.getY(i) - 2.0 + 0.006) % 12.0);
        posAttr.setY(i, y);
        posAttr.setX(i, posAttr.getX(i) + Math.sin(elapsed * 0.4 + s) * 0.004);
        posAttr.setZ(i, posAttr.getZ(i) + Math.cos(elapsed * 0.32 + s) * 0.004);
      }
      posAttr.needsUpdate = true;
    },
    dispose: () => {
      shaftGeos.forEach((g) => g.dispose());
      shaftMat.dispose();
      moteGeo.dispose();
      moteMat.dispose();
    },
  };
}
