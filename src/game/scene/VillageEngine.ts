import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BATTLE_DURATION_SEC,
  BUILDING_DEFS,
  GRID_SIZE,
  ISLAND_WORLD_SIZE,
  TILE_SIZE,
  TROOP_DEFS,
  TROOP_TYPES,
  getTroopStatsAtLevel,
} from '../catalog';
import { gameAudio } from '../audio';
import {
  BARBARIAN_KING_CONFIG,
  applyIronFistBuff,
  getBuildingDestructionJuice,
  getDamageTextStyle,
  revertIronFistBuff,
} from '../hero';
import {
  buildBattleBuildings,
  buildPlayerDefenseBuildings,
  canPlaceAt,
  computeBattleResult,
  gridToWorld,
  nextId,
  worldToGrid,
} from '../rules';
import {
  TRAILER_BATTLE_START_SEC,
  TRAILER_BATTLE_WAVES,
  TRAILER_DURATION_SEC,
  TRAILER_FORMATION_SEQUENCE,
  TRAILER_VICTORY_START_SEC,
  createTrailerBattleTarget,
  createTrailerShowcaseVillage,
  getTrailerCameraPose,
  getTrailerChapterAtTime,
} from '../trailer';
import {
  BattleBuildingState,
  BattleProjectileState,
  BattleResult,
  BattleTroopState,
  BuildingType,
  DefenseLogEntry,
  EnemyVillageTemplate,
  GameMode,
  GraphicsQuality,
  PlacedBuilding,
  TroopType,
  VillageState,
} from '../types';
import {
  VillagerState,
  buildWallTileSet,
  createVillagersForVillage,
  extractVillagerWaypoints,
  stepVillagers,
  worldToWallGridKey,
} from '../villagers';
import {
  createSeededRng,
  detectMobileDevice,
  generateIslandForestLayout,
  getColorGradingPresetForMode,
  getDefaultGraphicsQuality,
  getShadowMapResolution,
  getTargetPixelRatio,
  shouldEnablePlanarReflection,
  shouldEnablePostProcessing,
} from '../graphicsConfig';
import { BuiltBuildingModel, createBuildingModel, setBuildingPbrTextures } from './buildingModels';
import {
  PostPipeline,
  ReflectiveOceanSystem,
  VolumetricLightSystem,
  createPostPipeline,
  createReflectiveOcean,
  createVolumetricSunShafts,
} from './graphicsPipeline';
import { ProceduralTextures, createProceduralTextures, getThemeGrassColors } from './textures';
import { createBarbarianKingModel, createTroopModel } from './troopModels';

export interface BattleHudSnapshot {
  destructionPercent: number;
  stars: number;
  timeRemainingSec: number;
  goldLooted: number;
  elixirLooted: number;
  troopsRemaining: number;
  troopsDeployed: number;
  availableTroops: Record<TroopType, number>;
  buildingsDestroyed: number;
  totalBuildings: number;
  townHallDestroyed: boolean;
  heroAvailable: boolean;
  heroDeployed: boolean;
  heroSkillReady: boolean;
  heroSkillActive: boolean;
  heroHpRatio: number;
  heroSkillDurationLeft: number;
}

export interface EngineCallbacks {
  onSelectBuilding: (buildingId: string | null) => void;
  onMoveBuilding: (buildingId: string, gridX: number, gridZ: number) => void;
  onPaintWall: (gridX: number, gridZ: number) => boolean;
  onCollectBuilding: (buildingId: string) => void;
  onDeployTroop: (troopType: TroopType) => void;
  onBattleSnapshot: (snap: BattleHudSnapshot) => void;
  onBattleEnd: (result: BattleResult) => void;
  onDefenseEnd: (entry: DefenseLogEntry) => void;
  onTrailerProgress?: (elapsedSec: number, paused: boolean) => void;
  onToast: (msg: string) => void;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

interface FloatingCombatText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  fontSize: number;
  isCrit: boolean;
  life: number;
  maxLife: number;
  vy: number;
}

interface BuildingVisual {
  data: PlacedBuilding;
  model: BuiltBuildingModel;
  hitBox: THREE.Mesh;
  ring?: THREE.Mesh;
}

interface BattleBuildingVisual {
  state: BattleBuildingState;
  model: BuiltBuildingModel;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
}

interface BattleTroopVisual {
  state: BattleTroopState;
  mesh: THREE.Group;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  isHero?: boolean;
  isDefender?: boolean;
}

const MAX_PARTICLES = 220;
const _tmpVec = new THREE.Vector3();
const _tmpMat = new THREE.Matrix4();
const _tmpQuat = new THREE.Quaternion();
const _tmpScale = new THREE.Vector3();
const _tmpEuler = new THREE.Euler();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class VillageEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private textures: ProceduralTextures;
  private keyLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private grassMesh: THREE.Mesh;
  private islandBorderMesh: THREE.Mesh;
  private oceanSystem: ReflectiveOceanSystem;
  private volumetricLight: VolumetricLightSystem;
  private postPipeline: PostPipeline | null = null;
  private cloudMesh: THREE.InstancedMesh | null = null;
  private cloudSpecs: Array<{ x: number; y: number; z: number; s: number; speed: number }> = [];
  private homeGroup = new THREE.Group();
  private battleGroup = new THREE.Group();
  private decorGroup = new THREE.Group();
  private campTroopsGroup = new THREE.Group();
  private projectileGroup = new THREE.Group();
  private deployZoneRing: THREE.Group;
  private selectRing: THREE.Mesh;
  private moveGhost: THREE.Mesh;
  private builderNpc: THREE.Group;
  private builderJumpTimer = 0;
  private builderJumpCooldown = 0;
  private villagerGroup = new THREE.Group();
  private villagerStates: VillagerState[] = [];
  private villagerMeshes: Array<{
    root: THREE.Group;
    body: THREE.Group;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
    shadow: THREE.Mesh;
  }> = [];
  private villagerWallSet = new Set<string>();
  private villagerWaypoints: Array<{ x: number; z: number }> = [];
  private lastVillagerKey = '';

  // Pooled particle InstancedMesh (zero GC)
  private particleMesh: THREE.InstancedMesh;
  private particles: Particle[] = [];
  private particleCursor = 0;

  // State
  private mode: GameMode = 'title';
  private quality: GraphicsQuality = getDefaultGraphicsQuality();
  private isMobile: boolean = detectMobileDevice();
  private villageBuildings = new Map<string, BuildingVisual>();
  private selectedBuildingId: string | null = null;
  private movingBuildingId: string | null = null;
  private movingBuildingSize = 2;
  private wallPaintMode = false;
  private lastPaintedCellKey = '';
  private isPaintingDrag = false;
  private lastTroopSummaryKey = '';

  // Battle & Defense Raid state
  private currentEnemy: EnemyVillageTemplate | null = null;
  private battleBuildings: BattleBuildingVisual[] = [];
  private battleTroops: BattleTroopVisual[] = [];
  private battleProjectiles: Array<{ state: BattleProjectileState; mesh: THREE.Mesh }> = [];
  private battleTimeRemaining = BATTLE_DURATION_SEC;
  private battleTroopsPool: Record<TroopType, number> = {} as Record<TroopType, number>;
  private battleTroopLevels: Record<TroopType, number> = {} as Record<TroopType, number>;
  private selectedDeployTroop: TroopType = 'barbarian';
  private troopsDeployedCount = 0;
  private battleEnded = false;
  private lastHudPushTime = 0;
  private battleElapsed = 0;
  private defenseAttackerName = '';
  private defenseSpawnQueue: Array<{ type: TroopType; level: number }> = [];
  private defenseSpawnTimer = 0;
  private defenseTotalAttackers = 0;
  private defensePlayerGold = 0;
  private defensePlayerElixir = 0;

  // Hero Barbarian King & Combat Juice
  private heroAvailable = true;
  private heroDeployed = false;
  private heroSkillReady = false;
  private heroSkillActive = false;
  private heroSkillTimer = 0;
  private heroTroopId: string | null = null;
  private deployingHero = false;
  private kingNpc: THREE.Group;
  private kingDefender: BattleTroopVisual | null = null;

  // Floating Combat Text Overlay & Hitstop
  private textCanvas: HTMLCanvasElement | null = null;
  private textCtx: CanvasRenderingContext2D | null = null;
  private floatingTexts: FloatingCombatText[] = [];
  private hitstopTimer = 0;

  // Trailer state
  private trailerElapsed = 0;
  private trailerPaused = false;
  private trailerChapterIndex = -1;
  private trailerFormationStep = -1;
  private trailerSpawnCursor = 0;
  private trailerBattleReady = false;
  private trailerSparkTimer = 0;
  private trailerLastUiPush = 0;
  private trailerShowcaseCache: VillageState[] | null = null;
  private trailerBattleTemplate: EnemyVillageTemplate | null = null;
  private frameCaptureHook: ((canvas: HTMLCanvasElement, trailerElapsed: number) => void) | null = null;

  // Camera & input
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private pointerDownPos = { x: 0, y: 0 };
  private isPointerDown = false;
  private cameraTrauma = 0;
  private titleAngle = 0.65;
  private animFrameId = 0;
  private lastFrameTime = performance.now();
  private elapsedClock = 0;
  private disposed = false;

  // Reusable geometries for projectiles & bars
  private hpBgGeo = new THREE.PlaneGeometry(1.9, 0.22);
  private hpFillGeo = new THREE.PlaneGeometry(1.8, 0.14);
  private hpBgMat = new THREE.MeshBasicMaterial({ color: 0x1c1917, side: THREE.DoubleSide });
  private hpEnemyMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });
  private hpAllyMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide });
  private projGeo = new THREE.SphereGeometry(0.28, 6, 5);
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: this.isMobile ? 'default' : 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = getColorGradingPresetForMode(this.mode).exposure;
    const initDpr = getTargetPixelRatio(
      this.quality,
      this.isMobile,
      window.devicePixelRatio,
      this.isSoftwareGl
    );
    this.renderer.setPixelRatio(initDpr);
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.quality !== 'low';
    this.renderer.shadowMap.type = this.isMobile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // WebGL context loss guard
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    // Scene & crisp Clash-style daytime sky + soft horizon fog
    this.scene = new THREE.Scene();
    const skyColor = new THREE.Color(0x8fd6f7);
    this.scene.background = skyColor;
    this.scene.fog = new THREE.Fog(0x9adbf8, 138, 330);

    // Subtle RoomEnvironment reflections (clean metallic pop without washing out stone)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.42;
    pmrem.dispose();

    // Isometric low-FOV camera
    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.5, 500);
    this.camera.position.set(42, 46, 46);
    this.camera.lookAt(0, 0, 0);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2.25;
    this.controls.minPolarAngle = Math.PI / 6;
    this.controls.minDistance = 24;
    this.controls.maxDistance = 148;
    this.controls.panSpeed = 0.9;
    this.controls.target.set(0, 0, 0);

    // Crisp sunny Clash-style 3-point outdoor daylight rig (1 tight high-res shadow caster)
    this.hemiLight = new THREE.HemisphereLight(0xcbeeff, 0x4b8730, 0.78);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff4db, 1.38);
    this.keyLight.position.set(44, 68, 34);
    this.keyLight.castShadow = !this.isSoftwareGl && this.quality !== 'low';
    const shadowRes = getShadowMapResolution(this.quality, this.isMobile);
    this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
    this.keyLight.shadow.camera.left = -46;
    this.keyLight.shadow.camera.right = 46;
    this.keyLight.shadow.camera.top = 46;
    this.keyLight.shadow.camera.bottom = -46;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 175;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xbbe6ff, 0.38);
    rimLight.position.set(-36, 26, -32);
    this.scene.add(rimLight);

    // Procedural hand-painted CoC textures & shared building PBR maps
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy(), this.isMobile);
    setBuildingPbrTextures({
      stoneMap: this.textures.stoneMap,
      stoneNormal: this.textures.stoneNormal,
      stoneRoughness: this.textures.stoneRoughness,
      roofMap: this.textures.roofMap,
      roofNormal: this.textures.roofNormal,
      roofRoughness: this.textures.roofRoughness,
      woodMap: this.textures.woodMap,
      woodNormal: this.textures.woodNormal,
      woodRoughness: this.textures.woodRoughness,
      waterNormal: this.textures.waterNormal,
    });

    // Planar reflection ocean + animated PBR ripples + coastal foam skirt
    this.oceanSystem = createReflectiveOcean(
      this.textures,
      ISLAND_WORLD_SIZE,
      shouldEnablePlanarReflection(this.quality, this.isSoftwareGl)
    );
    this.scene.add(this.oceanSystem.group);

    // Island natural stratified cliff/soil underside (PBR albedo + normal)
    this.islandBorderMesh = new THREE.Mesh(
      new THREE.BoxGeometry(ISLAND_WORLD_SIZE + 14, 4.2, ISLAND_WORLD_SIZE + 14),
      new THREE.MeshStandardMaterial({
        map: this.textures.cliffMap,
        normalMap: this.textures.cliffNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        color: 0xffffff,
        roughness: 0.88,
      })
    );
    this.islandBorderMesh.position.y = -2.18;
    this.islandBorderMesh.receiveShadow = true;
    this.scene.add(this.islandBorderMesh);

    // Grass shoreline apron outside the playable build grid (harmonized lush CoC green)
    const outerGrass = new THREE.Mesh(
      new THREE.BoxGeometry(ISLAND_WORLD_SIZE + 14.4, 0.4, ISLAND_WORLD_SIZE + 14.4),
      new THREE.MeshStandardMaterial({
        color: 0x59a82b,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughnessMap: this.textures.grassRoughness,
        roughness: 0.9,
        envMapIntensity: 0.24,
      })
    );
    outerGrass.position.y = -0.22;
    outerGrass.receiveShadow = true;
    this.scene.add(outerGrass);

    // Playable checkerboard grass grid (88x88 world units = 44x44 tiles) with crisp hand-painted lawn
    this.grassMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(ISLAND_WORLD_SIZE, ISLAND_WORLD_SIZE),
      new THREE.MeshStandardMaterial({
        map: this.textures.grass,
        normalMap: this.textures.grassNormal,
        normalScale: new THREE.Vector2(0.24, 0.24),
        roughnessMap: this.textures.grassRoughness,
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.25,
      })
    );
    this.grassMesh.rotation.x = -Math.PI / 2;
    this.grassMesh.position.y = 0;
    this.grassMesh.receiveShadow = true;
    this.scene.add(this.grassMesh);

    // Volumetric sun shafts (god rays) & drifting golden pollen motes
    this.volumetricLight = createVolumetricSunShafts(this.textures, this.keyLight.position);
    this.scene.add(this.volumetricLight.group);

    // Decorative natural perimeter (instanced multi-tier pines, grass tufts, wildflowers, rocks, drifting clouds)
    this.scene.add(this.decorGroup);
    this.buildIslandPerimeterDecor();

    // Dynamic groups
    this.scene.add(this.homeGroup);
    this.scene.add(this.campTroopsGroup);
    this.scene.add(this.battleGroup);
    this.scene.add(this.projectileGroup);

    // Selection ring & move ghost
    this.selectRing = new THREE.Mesh(
      new THREE.RingGeometry(1.4, 1.85, 24),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    );
    this.selectRing.rotation.x = -Math.PI / 2;
    this.selectRing.position.y = 0.06;
    this.selectRing.visible = false;
    this.scene.add(this.selectRing);

    this.moveGhost = new THREE.Mesh(
      new THREE.BoxGeometry(1, 0.25, 1),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 })
    );
    this.moveGhost.visible = false;
    this.scene.add(this.moveGhost);

    // Outer battle deployment border highlight
    this.deployZoneRing = this.buildDeployZoneIndicator();
    this.deployZoneRing.visible = false;
    this.scene.add(this.deployZoneRing);

    // Cute patrolling Builder NPC
    this.builderNpc = this.createBuilderNpc();
    this.homeGroup.add(this.builderNpc);

    // Majestic Barbarian King NPC in Home Village
    this.kingNpc = createBarbarianKingModel(false);
    this.kingNpc.position.set(0, 0, 3.2);
    this.homeGroup.add(this.kingNpc);

    // Lively villagers roaming & jumping over walls across the 44x44 map
    this.homeGroup.add(this.villagerGroup);

    // 2D Floating Combat Text Canvas Overlay
    this.textCanvas = document.createElement('canvas');
    this.textCanvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:10;';
    container.appendChild(this.textCanvas);
    this.textCtx = this.textCanvas.getContext('2d');
    this.syncTextCanvasSize(width, height);

    // Pooled InstancedMesh particle buffer
    const pGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
    const pMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, flatShading: true });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 0,
        color: new THREE.Color(0xffffff),
      });
      _tmpMat.makeTranslation(0, -100, 0);
      this.particleMesh.setMatrixAt(i, _tmpMat);
      this.particleMesh.setColorAt(i, new THREE.Color(0xffffff));
    }
    this.scene.add(this.particleMesh);

    // GPU Post-Processing: desktop GPUs only (skipped on mobile & software WebGL for smooth FPS)
    if (!this.isSoftwareGl && !this.isMobile) {
      this.postPipeline = createPostPipeline(this.renderer, this.scene, this.camera, width, height);
      this.postPipeline.applyPreset(getColorGradingPresetForMode(this.mode));
      this.renderer.compile(this.scene, this.camera);
    }

    // Input events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
  }

  public start(): void {
    if (this.animFrameId !== 0 || this.disposed) return;
    this.lastFrameTime = performance.now();
    this.tick();
  }

  private createBuilderNpc(): THREE.Group {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.6, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7, flatShading: true })
    );
    body.position.y = 0.45;
    body.castShadow = true;
    g.add(body);
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.7 })
    );
    head.position.y = 0.92;
    g.add(head);
    const hat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 0.16, 6),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 })
    );
    hat.position.y = 1.12;
    g.add(hat);
    const hammer = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.55, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })
    );
    hammer.position.set(0.36, 0.68, 0.22);
    hammer.rotation.x = 0.5;
    g.add(hammer);
    return g;
  }

  private createVillagerVisual(state: VillagerState): {
    root: THREE.Group;
    body: THREE.Group;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
    shadow: THREE.Mesh;
  } {
    const root = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 8),
      new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    root.add(shadow);

    const body = new THREE.Group();
    root.add(body);

    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.52, 0.32),
      new THREE.MeshStandardMaterial({ color: state.tunicColor, roughness: 0.72, flatShading: true })
    );
    torso.position.y = 0.44;
    torso.castShadow = !this.isMobile;
    body.add(torso);

    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 6, 6),
      new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.7 })
    );
    head.position.y = 0.88;
    body.add(head);

    const hatGeo =
      state.role === 'farmer'
        ? new THREE.ConeGeometry(0.36, 0.22, 6)
        : state.role === 'guard'
        ? new THREE.CylinderGeometry(0.2, 0.24, 0.18, 6)
        : new THREE.CylinderGeometry(0.18, 0.24, 0.14, 6);
    const hat = new THREE.Mesh(
      hatGeo,
      new THREE.MeshStandardMaterial({ color: state.hatColor, roughness: 0.65, flatShading: true })
    );
    hat.position.y = 1.07;
    body.add(hat);

    const armGeo = new THREE.BoxGeometry(0.14, 0.38, 0.14);
    const armMat = new THREE.MeshStandardMaterial({ color: state.tunicColor, roughness: 0.75 });
    const leftArm = new THREE.Mesh(armGeo, armMat);
    leftArm.position.set(-0.29, 0.5, 0);
    body.add(leftArm);
    const rightArm = new THREE.Mesh(armGeo, armMat);
    rightArm.position.set(0.29, 0.5, 0);
    body.add(rightArm);

    // Optional farmer basket / guard spear / merchant sash accent
    if (state.role === 'guard') {
      const spear = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 1.15, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 })
      );
      spear.position.set(0.35, 0.78, 0.1);
      body.add(spear);
    } else if (state.role === 'merchant') {
      const pack = new THREE.Mesh(
        new THREE.BoxGeometry(0.34, 0.34, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
      );
      pack.position.set(0, 0.5, -0.24);
      body.add(pack);
    }

    root.position.set(state.x, 0, state.z);
    return { root, body, leftArm, rightArm, shadow };
  }

  private buildDeployZoneIndicator(): THREE.Group {
    const g = new THREE.Group();
    const half = ISLAND_WORLD_SIZE / 2;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const stripW = 1.1;
    const top = new THREE.Mesh(new THREE.PlaneGeometry(ISLAND_WORLD_SIZE + 1.2, stripW), mat);
    top.rotation.x = -Math.PI / 2;
    top.position.set(0, 0.05, -half + 0.5);
    g.add(top);
    const bottom = top.clone();
    bottom.position.set(0, 0.05, half - 0.5);
    g.add(bottom);
    const left = new THREE.Mesh(new THREE.PlaneGeometry(stripW, ISLAND_WORLD_SIZE - 1.2), mat);
    left.rotation.x = -Math.PI / 2;
    left.position.set(-half + 0.5, 0.05, 0);
    g.add(left);
    const right = left.clone();
    right.position.set(half - 0.5, 0.05, 0);
    g.add(right);
    return g;
  }

  private buildIslandPerimeterDecor(): void {
    const half = ISLAND_WORLD_SIZE / 2;
    const rng = createSeededRng(2026);
    const treePlacements = generateIslandForestLayout(half, 4242);

    // Multi-tier instanced pine forest (trunk + lower bough + upper spire)
    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 1.9, 8);
    const trunkMat = new THREE.MeshStandardMaterial({
      color: 0x92400e,
      map: this.textures.woodMap,
      normalMap: this.textures.woodNormal,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: this.textures.woodRoughness,
      roughness: 0.86,
    });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePlacements.length);
    trunks.castShadow = false;
    trunks.receiveShadow = false;

    const lowerConeGeo = new THREE.ConeGeometry(1.65, 2.35, 8);
    const upperConeGeo = new THREE.ConeGeometry(1.18, 2.25, 8);
    const foliageMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.72, flatShading: false });
    const lowerCones = new THREE.InstancedMesh(lowerConeGeo, foliageMat, treePlacements.length);
    lowerCones.castShadow = false;
    lowerCones.receiveShadow = false;

    const upperCones = new THREE.InstancedMesh(upperConeGeo, foliageMat, treePlacements.length);
    upperCones.castShadow = false;
    upperCones.receiveShadow = false;

    const greenPalette = [
      new THREE.Color(0x369e42),
      new THREE.Color(0x46b84e),
      new THREE.Color(0x2b8536),
      new THREE.Color(0x56c758),
      new THREE.Color(0x3dae58),
    ];

    treePlacements.forEach((tp, idx) => {
      _tmpEuler.set(0, tp.rotY, 0);
      _tmpQuat.setFromEuler(_tmpEuler);

      // Trunk
      _tmpScale.set(tp.scale, tp.scale * tp.heightRatio, tp.scale);
      _tmpMat.compose(_tmpVec.set(tp.x, 0.9 * tp.scale * tp.heightRatio, tp.z), _tmpQuat, _tmpScale);
      trunks.setMatrixAt(idx, _tmpMat);

      // Lower bough cone
      _tmpScale.set(tp.scale, tp.scale * tp.heightRatio, tp.scale);
      _tmpMat.compose(_tmpVec.set(tp.x, 2.2 * tp.scale * tp.heightRatio, tp.z), _tmpQuat, _tmpScale);
      lowerCones.setMatrixAt(idx, _tmpMat);
      lowerCones.setColorAt(idx, greenPalette[tp.tintIndex]);

      // Upper spire cone (brighter sunlit tip tint for crisp Supercell 2-tone foliage)
      const tipColor = greenPalette[tp.tintIndex].clone().offsetHSL(0.015, 0.04, 0.11);
      _tmpScale.set(tp.scale * 0.96, tp.scale * tp.heightRatio * 1.04, tp.scale * 0.96);
      _tmpMat.compose(_tmpVec.set(tp.x, 3.55 * tp.scale * tp.heightRatio, tp.z), _tmpQuat, _tmpScale);
      upperCones.setMatrixAt(idx, _tmpMat);
      upperCones.setColorAt(idx, tipColor);
    });
    trunks.computeBoundingSphere();
    lowerCones.computeBoundingSphere();
    upperCones.computeBoundingSphere();
    this.decorGroup.add(trunks, lowerCones, upperCones);

    // Instanced shoreline & mossy granite rocks
    const rockCount = 52;
    const rockGeo = new THREE.DodecahedronGeometry(1.05, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      normalMap: this.textures.stoneNormal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.9,
      flatShading: true,
    });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const rockPalette = [new THREE.Color(0x8e8982), new THREE.Color(0x78736c), new THREE.Color(0x9ca38c)];
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (rng() - 0.5) * 0.14;
      const dist = half + 5.6 + rng() * 1.6;
      const rx = Math.max(-(half + 6.4), Math.min(half + 6.4, Math.cos(a) * dist * 1.25));
      const rz = Math.max(-(half + 6.4), Math.min(half + 6.4, Math.sin(a) * dist * 1.25));
      const s = 0.58 + rng() * 0.58;
      _tmpEuler.set(rng() * 0.8, rng() * Math.PI * 2, rng() * 0.5);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(s * (1.1 + rng() * 0.35), s * (0.55 + rng() * 0.3), s * (0.9 + rng() * 0.35));
      _tmpMat.compose(_tmpVec.set(rx, 0.15, rz), _tmpQuat, _tmpScale);
      rocks.setMatrixAt(i, _tmpMat);
      rocks.setColorAt(i, rockPalette[i % rockPalette.length]);
    }
    rocks.computeBoundingSphere();
    this.decorGroup.add(rocks);

    // Instanced wildflower & grass tufts along outer meadow apron
    const tuftCount = 130;
    const tuftGeo = new THREE.ConeGeometry(0.24, 0.62, 4);
    const tuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, flatShading: true });
    const tufts = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
    const tuftColors = [
      new THREE.Color(0x52c444),
      new THREE.Color(0x6bd44e),
      new THREE.Color(0xfef08a),
      new THREE.Color(0xffffff),
      new THREE.Color(0xf9a8d4),
    ];
    for (let i = 0; i < tuftCount; i++) {
      const side = i % 4;
      const along = (rng() - 0.5) * (ISLAND_WORLD_SIZE + 9);
      const out = half + 0.9 + rng() * 5.2;
      const tx = side === 0 ? along : side === 1 ? along : side === 2 ? -out : out;
      const tz = side === 0 ? -out : side === 1 ? out : along;
      const ts = 0.65 + rng() * 0.7;
      _tmpEuler.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.set(ts, ts * (0.85 + rng() * 0.4), ts);
      _tmpMat.compose(_tmpVec.set(tx, 0.16 * ts, tz), _tmpQuat, _tmpScale);
      tufts.setMatrixAt(i, _tmpMat);
      tufts.setColorAt(i, rng() < 0.7 ? tuftColors[i % 2] : tuftColors[2 + (i % 3)]);
    }
    tufts.computeBoundingSphere();
    this.decorGroup.add(tufts);

    // Instanced drifting low-poly clouds framing the distant horizon sky
    const cloudCount = 16;
    const cloudGeo = new THREE.DodecahedronGeometry(3.2, 0);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const clouds = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    clouds.frustumCulled = false;
    this.cloudSpecs = [];
    for (let i = 0; i < cloudCount; i++) {
      const angle = (i / cloudCount) * Math.PI * 2 + rng() * 0.25;
      const rad = 82 + rng() * 68;
      const spec = {
        x: Math.cos(angle) * rad,
        y: 18 + rng() * 16,
        z: Math.sin(angle) * rad,
        s: 1.05 + rng() * 1.3,
        speed: 0.6 + rng() * 0.8,
      };
      this.cloudSpecs.push(spec);
      _tmpQuat.identity();
      _tmpScale.set(spec.s * 1.9, spec.s * 0.55, spec.s * 1.15);
      _tmpMat.compose(_tmpVec.set(spec.x, spec.y, spec.z), _tmpQuat, _tmpScale);
      clouds.setMatrixAt(i, _tmpMat);
    }
    clouds.instanceMatrix.needsUpdate = true;
    this.cloudMesh = clouds;
    this.decorGroup.add(clouds);
  }

  public setMode(mode: GameMode): void {
    this.mode = mode;
    if (mode !== 'trailer') {
      this.homeGroup.visible = mode === 'title' || mode === 'home';
      this.campTroopsGroup.visible = mode === 'title' || mode === 'home';
      this.battleGroup.visible =
        mode === 'scouting' || mode === 'battle' || mode === 'defense' || mode === 'result' || mode === 'defense_result';
      this.projectileGroup.visible = mode === 'battle' || mode === 'defense';
      this.deployZoneRing.visible = mode === 'battle';
      this.controls.enabled = mode !== 'title' && !this.wallPaintMode;
      this.camera.fov = 34;
      this.camera.updateProjectionMatrix();
    } else {
      this.controls.enabled = false;
      this.movingBuildingId = null;
      this.wallPaintMode = false;
      this.moveGhost.visible = false;
      this.selectRing.visible = false;
      this.deployZoneRing.visible = false;
    }

    if (mode === 'home' || mode === 'title') {
      const grassMat = this.grassMesh.material as THREE.MeshStandardMaterial;
      grassMat.map = this.textures.grass;
      grassMat.color.setHex(0xffffff);
      grassMat.needsUpdate = true;
      gameAudio.setMode('village');
      this.movingBuildingId = null;
      this.wallPaintMode = false;
      this.moveGhost.visible = false;
      this.clearBattleScene();
    }
    if (mode === 'home') {
      this.resetCamera();
    }
    if (mode === 'battle' || mode === 'defense') {
      gameAudio.setMode('battle');
    }
    if (mode === 'trailer') {
      gameAudio.setMode('trailer');
    }
    const preset = getColorGradingPresetForMode(mode);
    this.volumetricLight.setIntensity(preset.shaftOpacity);
    if (this.postPipeline) {
      this.postPipeline.applyPreset(preset);
    } else {
      this.renderer.toneMappingExposure = preset.exposure;
    }
  }

  public startTrailer(): void {
    if (!this.trailerShowcaseCache) {
      const base = createTrailerShowcaseVillage(TRAILER_FORMATION_SEQUENCE[0].formationId);
      this.trailerShowcaseCache = TRAILER_FORMATION_SEQUENCE.map((step, idx) =>
        idx === 0 ? base : createTrailerShowcaseVillage(step.formationId, base)
      );
    }
    if (!this.trailerBattleTemplate) {
      this.trailerBattleTemplate = createTrailerBattleTarget();
    }
    this.trailerPaused = false;
    this.setMode('trailer');
    this.seekTrailer(0);
  }

  public setTrailerPaused(paused: boolean): void {
    this.trailerPaused = paused;
    this.callbacks.onTrailerProgress?.(this.trailerElapsed, this.trailerPaused);
  }

  public seekTrailer(sec: number): void {
    const clamped = Math.max(0, Math.min(TRAILER_DURATION_SEC, sec));
    this.trailerElapsed = clamped;
    this.trailerChapterIndex = -1;
    this.trailerFormationStep = -1;
    this.trailerSpawnCursor = 0;
    this.trailerBattleReady = false;
    this.trailerSparkTimer = 0;
    this.battleEnded = false;
    this.clearBattleScene();
    this.syncTrailerState(true);
    this.callbacks.onTrailerProgress?.(this.trailerElapsed, this.trailerPaused);
  }

  public isSoftwareRenderer(): boolean {
    return this.isSoftwareGl;
  }

  public setFrameCaptureHook(
    hook: ((canvas: HTMLCanvasElement, trailerElapsed: number) => void) | null
  ): void {
    this.frameCaptureHook = hook;
  }

  public stopTrailer(restoreVillage: VillageState): void {
    this.clearBattleScene();
    this.trailerBattleReady = false;
    this.trailerFormationStep = -1;
    this.camera.fov = 34;
    this.camera.updateProjectionMatrix();
    this.syncHomeVillage(restoreVillage);
  }

  public resetCamera(): void {
    const aspect = this.camera.aspect || 1.6;
    const scale = aspect < 1 ? Math.min(1.65, 1.05 / Math.max(0.45, aspect)) : 1;
    this.camera.position.set(42 * scale, 46 * scale, 46 * scale);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  public setQuality(quality: GraphicsQuality): void {
    this.quality = quality;
    if (this.isSoftwareGl) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    const targetDpr = getTargetPixelRatio(quality, this.isMobile, window.devicePixelRatio, this.isSoftwareGl);
    const shadowRes = getShadowMapResolution(quality, this.isMobile);

    this.renderer.setPixelRatio(targetDpr);
    const enableShadows = quality !== 'low';
    this.renderer.shadowMap.enabled = enableShadows;
    this.keyLight.castShadow = enableShadows;
    if (
      enableShadows &&
      (this.keyLight.shadow.mapSize.x !== shadowRes || this.keyLight.shadow.mapSize.y !== shadowRes)
    ) {
      this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      if (this.keyLight.shadow.map) {
        this.keyLight.shadow.map.dispose();
        this.keyLight.shadow.map = null;
      }
    }
    this.volumetricLight.group.visible = quality !== 'low';
    this.oceanSystem.setReflectionEnabled(false);

    if (this.postPipeline) {
      this.postPipeline.resize(width, height, this.renderer.getPixelRatio());
    }
  }

  public syncHomeVillage(village: VillageState): void {
    const aliveIds = new Set(village.buildings.map((b) => b.id));
    for (const [id, vis] of this.villageBuildings.entries()) {
      if (!aliveIds.has(id)) {
        this.homeGroup.remove(vis.model.root);
        this.homeGroup.remove(vis.hitBox);
        this.villageBuildings.delete(id);
      }
    }

    for (const b of village.buildings) {
      const def = BUILDING_DEFS[b.type];
      const pos = gridToWorld(b.gridX, b.gridZ, def.size);
      const existing = this.villageBuildings.get(b.id);
      if (existing && existing.data.level !== b.level) {
        // Level changed — rebuild model so visual evolves!
        this.homeGroup.remove(existing.model.root);
        this.homeGroup.remove(existing.hitBox);
        this.villageBuildings.delete(b.id);
      }
      let vis = this.villageBuildings.get(b.id);
      if (!vis) {
        const model = createBuildingModel(b.type, b.level, false, this.textures.contactShadow);
        model.root.position.set(pos.x, 0, pos.z);
        this.homeGroup.add(model.root);

        const hitBox = new THREE.Mesh(
          new THREE.BoxGeometry(def.size * TILE_SIZE * 0.94, def.isWall ? 1.8 : 3.2, def.size * TILE_SIZE * 0.94),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hitBox.position.set(pos.x, def.isWall ? 0.9 : 1.6, pos.z);
        hitBox.userData.buildingId = b.id;
        this.homeGroup.add(hitBox);

        let ring: THREE.Mesh | undefined;
        if (b.type === 'gold_mine' || b.type === 'elixir_collector') {
          ring = new THREE.Mesh(
            new THREE.RingGeometry(1.75, 2.08, 18),
            new THREE.MeshBasicMaterial({
              color: b.type === 'gold_mine' ? 0xfacc15 : 0xe879f9,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.78,
              depthWrite: false,
            })
          );
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.08;
          ring.visible = false;
          model.root.add(ring);
        }

        vis = { data: b, model, hitBox, ring };
        this.villageBuildings.set(b.id, vis);
      } else {
        vis.data = b;
        vis.model.root.position.set(pos.x, 0, pos.z);
        vis.hitBox.position.set(pos.x, def.isWall ? 0.9 : 1.6, pos.z);
      }

      if (vis.model.scaffold) {
        vis.model.scaffold.visible = b.upgradeEndTime !== null;
      }
      if (vis.ring) {
        vis.ring.visible = b.storedResource >= 25;
      }
    }

    this.updateSelectionRing();
    this.syncCampTroops(village);
    this.syncVillagers(village);
  }

  private syncVillagers(village: VillageState): void {
    this.villagerWallSet = buildWallTileSet(village.buildings);
    this.villagerWaypoints = extractVillagerWaypoints(village.buildings);

    let cottages = 0;
    let markets = 0;
    let windmills = 0;
    for (const b of village.buildings) {
      if (b.type === 'cottage') cottages += 1;
      else if (b.type === 'market_stall') markets += 1;
      else if (b.type === 'windmill') windmills += 1;
    }
    const key = `${cottages}:${markets}:${windmills}:${this.isMobile ? 'm' : 'd'}`;
    if (key === this.lastVillagerKey && this.villagerStates.length > 0) return;
    this.lastVillagerKey = key;

    while (this.villagerGroup.children.length > 0) {
      this.villagerGroup.remove(this.villagerGroup.children[0]);
    }
    this.villagerMeshes = [];
    this.villagerStates = createVillagersForVillage(village.buildings, this.isMobile);
    for (const st of this.villagerStates) {
      const vis = this.createVillagerVisual(st);
      this.villagerMeshes.push(vis);
      this.villagerGroup.add(vis.root);
    }
  }

  private syncCampTroops(village: VillageState): void {
    const camp = village.buildings.find((b) => b.type === 'army_camp');
    const summary = `${camp?.gridX ?? 0},${camp?.gridZ ?? 0}|` + TROOP_TYPES.map((t) => `${t}:${village.troops[t] || 0}`).join(',');
    if (summary === this.lastTroopSummaryKey) return;
    this.lastTroopSummaryKey = summary;

    while (this.campTroopsGroup.children.length > 0) {
      this.campTroopsGroup.remove(this.campTroopsGroup.children[0]);
    }
    if (!camp) return;
    const center = gridToWorld(camp.gridX, camp.gridZ, BUILDING_DEFS.army_camp.size);
    let shown = 0;
    const maxShown = 14;
    for (const t of TROOP_TYPES) {
      const count = village.troops[t] || 0;
      for (let i = 0; i < count && shown < maxShown; i++) {
        const mesh = createTroopModel(t);
        const angle = (shown / Math.max(1, Math.min(maxShown, 10))) * Math.PI * 2;
        const rad = 2.0 + (shown % 2) * 1.1;
        mesh.position.set(
          center.x + Math.cos(angle) * rad,
          TROOP_DEFS[t].isFlying ? 2.6 : 0,
          center.z + Math.sin(angle) * rad
        );
        mesh.rotation.y = Math.atan2(-Math.cos(angle), -Math.sin(angle));
        this.campTroopsGroup.add(mesh);
        shown += 1;
      }
    }
  }

  public setSelectedBuilding(buildingId: string | null): void {
    this.selectedBuildingId = buildingId;
    this.updateSelectionRing();
  }

  public focusBuilding(buildingId: string): void {
    const vis = this.villageBuildings.get(buildingId);
    if (!vis) return;
    const size = BUILDING_DEFS[vis.data.type].size;
    const pos = gridToWorld(vis.data.gridX, vis.data.gridZ, size);
    const offset = this.camera.position.clone().sub(this.controls.target);
    this.controls.target.set(pos.x, 0, pos.z);
    this.camera.position.copy(this.controls.target).add(offset);
    this.controls.update();
    this.setSelectedBuilding(buildingId);
  }

  public setMoveMode(buildingId: string | null): void {
    this.movingBuildingId = buildingId;
    if (!buildingId) {
      this.moveGhost.visible = false;
      return;
    }
    const vis = this.villageBuildings.get(buildingId);
    if (!vis) {
      this.movingBuildingId = null;
      return;
    }
    const size = BUILDING_DEFS[vis.data.type].size;
    this.movingBuildingSize = size;
    this.moveGhost.scale.set(size * TILE_SIZE * 0.96, 1, size * TILE_SIZE * 0.96);
    const pos = gridToWorld(vis.data.gridX, vis.data.gridZ, size);
    this.moveGhost.position.set(pos.x, 0.14, pos.z);
    this.moveGhost.visible = true;
  }

  private updateSelectionRing(): void {
    if (!this.selectedBuildingId || this.mode !== 'home') {
      this.selectRing.visible = false;
      return;
    }
    const vis = this.villageBuildings.get(this.selectedBuildingId);
    if (!vis) {
      this.selectRing.visible = false;
      return;
    }
    const size = BUILDING_DEFS[vis.data.type].size;
    const pos = gridToWorld(vis.data.gridX, vis.data.gridZ, size);
    this.selectRing.position.set(pos.x, 0.08, pos.z);
    const s = (size * TILE_SIZE) / 3.1;
    this.selectRing.scale.set(s, s, 1);
    this.selectRing.visible = true;
  }

  public spawnBurst(x: number, y: number, z: number, colorHex: number, count = 12): void {
    const col = new THREE.Color(colorHex);
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.5;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.6 + Math.random() * 4.2;
      p.vz = Math.sin(a) * spd;
      p.life = 0;
      p.maxLife = 0.45 + Math.random() * 0.4;
      p.scale = 0.55 + Math.random() * 0.7;
      p.color.copy(col);
      this.particleMesh.setColorAt(this.particleCursor === 0 ? MAX_PARTICLES - 1 : this.particleCursor - 1, col);
    }
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  public triggerScreenShake(trauma: number): void {
    this.cameraTrauma = Math.min(1.2, this.cameraTrauma + trauma);
  }

  private syncTextCanvasSize(width: number, height: number): void {
    if (!this.textCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.textCanvas.width = Math.round(width * dpr);
    this.textCanvas.height = Math.round(height * dpr);
    this.textCanvas.style.width = `${width}px`;
    this.textCanvas.style.height = `${height}px`;
  }

  public spawnFloatingText(
    worldX: number,
    worldY: number,
    worldZ: number,
    text: string,
    color: string,
    fontSize = 14,
    isCrit = false
  ): void {
    if (this.floatingTexts.length >= 40) this.floatingTexts.shift();
    this.floatingTexts.push({
      x: worldX + (Math.random() - 0.5) * 0.4,
      y: worldY + 0.3,
      z: worldZ + (Math.random() - 0.5) * 0.4,
      text,
      color,
      fontSize,
      isCrit,
      life: 0.9,
      maxLife: 0.9,
      vy: 1.8 + Math.random() * 0.6,
    });
  }

  private renderFloatingTexts(dt: number): void {
    if (!this.textCtx || !this.textCanvas) return;
    const ctx = this.textCtx;
    const w = this.textCanvas.width;
    const h = this.textCanvas.height;
    ctx.clearRect(0, 0, w, h);
    if (this.floatingTexts.length === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const halfW = w / 2;
    const halfH = h / 2;

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }

      _tmpVec.set(ft.x, ft.y, ft.z);
      _tmpVec.project(this.camera);

      // Check if behind camera or outside clip space
      if (_tmpVec.z > 1 || _tmpVec.z < -1) continue;

      const sx = (_tmpVec.x * halfW) + halfW;
      const sy = (-(_tmpVec.y * halfH)) + halfH;

      const alpha = Math.min(1, ft.life / (ft.maxLife * 0.4));
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `900 ${Math.round(ft.fontSize * dpr)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.round(3.5 * dpr);
      ctx.strokeStyle = '#0c0a09';
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
      ctx.restore();
    }
  }

  public setDeployingHero(active: boolean): void {
    this.deployingHero = active;
  }

  public isDeployingHero(): boolean {
    return this.deployingHero;
  }

  public deployHeroAt(worldX: number, worldZ: number): void {
    if (this.mode !== 'battle' || this.battleEnded || !this.heroAvailable || this.heroDeployed) return;

    const half = ISLAND_WORLD_SIZE / 2 - 0.8;
    const cx = THREE.MathUtils.clamp(worldX, -half, half);
    const cz = THREE.MathUtils.clamp(worldZ, -half, half);

    // Block dropping on top of living building
    for (const bb of this.battleBuildings) {
      if (bb.state.destroyed || bb.state.isTrap || bb.state.isDecoration) continue;
      const r = (bb.state.size * TILE_SIZE) / 2 + 0.5;
      if (Math.abs(cx - bb.state.worldX) < r && Math.abs(cz - bb.state.worldZ) < r) {
        this.callbacks.onToast('Letakkan Hero di rumput di luar bangunan');
        return;
      }
    }

    const heroHp = 1850;
    const heroDmg = 110;
    const heroId = nextId('king');
    this.heroTroopId = heroId;

    const state: BattleTroopState = {
      id: heroId,
      type: 'barbarian',
      level: 1,
      x: cx,
      z: cz,
      y: 0,
      hp: heroHp,
      maxHp: heroHp,
      damage: heroDmg,
      attackSpeed: 1.1,
      moveSpeed: 2.2 * TILE_SIZE,
      range: 1.6 * TILE_SIZE,
      targetPreference: 'any',
      isFlying: false,
      isRanged: false,
      isHealer: false,
      splashRadius: 1.2 * TILE_SIZE,
      targetId: null,
      attackCooldown: 0.2,
      attackAnim: 0,
      facing: 0,
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };

    const mesh = createBarbarianKingModel(false);
    mesh.position.set(cx, 0, cz);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(1.2, 1.2, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
    hpBarFill.scale.set(1.2, 1.2, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.battleTroops.push({ state, mesh, hpBarBg, hpBarFill, isHero: true });
    this.heroDeployed = true;
    this.heroSkillReady = true;
    this.deployingHero = false;
    this.troopsDeployedCount += 1;

    this.triggerScreenShake(0.32);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    this.spawnBurst(cx, 1.2, cz, 0xfacc15, 22);
    this.spawnFloatingText(cx, 2.8, cz, 'BARBARIAN KING!', '#facc15', 20, true);
    gameAudio.playHeroRoar();
    this.callbacks.onToast('Barbarian King turun ke medan tempur!');
    this.pushBattleHudSnapshot(true);
  }

  public activateHeroSkill(): void {
    if (!this.heroDeployed || !this.heroSkillReady || this.heroSkillActive) return;
    const heroTv = this.battleTroops.find((t) => t.state.id === this.heroTroopId && t.state.alive);
    if (!heroTv) {
      this.callbacks.onToast('Barbarian King sudah gugur!');
      return;
    }

    this.heroSkillReady = false;
    this.heroSkillActive = true;
    this.heroSkillTimer = BARBARIAN_KING_CONFIG.ironFistDurationSec;

    // 1. Instant heal + boost using pure hero config
    const baseSpeed = BARBARIAN_KING_CONFIG.moveSpeedTiles * TILE_SIZE;
    const boosted = applyIronFistBuff(
      {
        hp: heroTv.state.hp,
        maxHp: heroTv.state.maxHp,
        damage: heroTv.state.damage,
        moveSpeed: heroTv.state.moveSpeed,
      },
      BARBARIAN_KING_CONFIG.attackDamage,
      baseSpeed
    );
    heroTv.state.hp = boosted.hp;
    heroTv.state.damage = boosted.damage;
    heroTv.state.moveSpeed = boosted.moveSpeed;

    // 2. Visual enrage transformation
    this.battleGroup.remove(heroTv.mesh);
    const enragedMesh = createBarbarianKingModel(true);
    enragedMesh.position.set(heroTv.state.x, heroTv.state.y, heroTv.state.z);
    heroTv.mesh = enragedMesh;
    this.battleGroup.add(enragedMesh);

    // 3. Summon loyal Barbarian bodyguards
    for (let i = 0; i < BARBARIAN_KING_CONFIG.ironFistSummonCount; i++) {
      const angle = (i / BARBARIAN_KING_CONFIG.ironFistSummonCount) * Math.PI * 2;
      const bx = heroTv.state.x + Math.cos(angle) * 1.8;
      const bz = heroTv.state.z + Math.sin(angle) * 1.8;
      this.spawnSummonedBarbarian(bx, bz);
    }

    // 4. Combat juice: screen shake, hitstop, sound, gold shockwave, floating text
    this.triggerScreenShake(0.48);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.055);
    this.spawnBurst(heroTv.state.x, 1.2, heroTv.state.z, 0xfacc15, 28);
    this.spawnBurst(heroTv.state.x, 0.6, heroTv.state.z, 0xf97316, 20);
    this.spawnFloatingText(heroTv.state.x, 3.2, heroTv.state.z, 'IRON FIST!', '#facc15', 24, true);
    gameAudio.playIronFist();
    this.callbacks.onToast('IRON FIST aktif! Barbarian King mengamuk!');
    this.pushBattleHudSnapshot(true);
  }

  private spawnSummonedBarbarian(worldX: number, worldZ: number): void {
    const tType = 'barbarian';
    const def = TROOP_DEFS[tType];
    const lvl = this.battleTroopLevels[tType] || 1;
    const stats = getTroopStatsAtLevel(tType, lvl);
    const half = ISLAND_WORLD_SIZE / 2 - 0.8;
    const cx = THREE.MathUtils.clamp(worldX, -half, half);
    const cz = THREE.MathUtils.clamp(worldZ, -half, half);

    const state: BattleTroopState = {
      id: nextId('sum_barb'),
      type: tType,
      level: lvl,
      x: cx,
      z: cz,
      y: 0,
      hp: Math.round(stats.hp * 1.25),
      maxHp: Math.round(stats.hp * 1.25),
      damage: Math.round(stats.damage * 1.4),
      attackSpeed: def.attackSpeed * 0.85,
      moveSpeed: def.moveSpeed * TILE_SIZE * 1.3,
      range: def.range * TILE_SIZE,
      targetPreference: 'any',
      isFlying: false,
      isRanged: false,
      isHealer: false,
      splashRadius: 0,
      targetId: null,
      attackCooldown: 0.15,
      attackAnim: 0,
      facing: 0,
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };

    const mesh = createTroopModel(tType);
    mesh.position.set(cx, 0, cz);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(0.65, 0.85, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
    hpBarFill.scale.set(0.65, 0.85, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.battleTroops.push({ state, mesh, hpBarBg, hpBarFill });
    this.spawnBurst(cx, 0.8, cz, 0xfacc15, 8);
  }

  private spawnDefenseKing(): void {
    if (this.kingDefender) return;
    const heroHp = 2200;
    const state: BattleTroopState = {
      id: 'def_king',
      type: 'barbarian',
      level: 1,
      x: 0,
      z: 2.2,
      y: 0,
      hp: heroHp,
      maxHp: heroHp,
      damage: 130,
      attackSpeed: 1.0,
      moveSpeed: 2.3 * TILE_SIZE,
      range: 1.6 * TILE_SIZE,
      targetPreference: 'any',
      isFlying: false,
      isRanged: false,
      isHealer: false,
      splashRadius: 1.2 * TILE_SIZE,
      targetId: null,
      attackCooldown: 0.25,
      attackAnim: 0,
      facing: 0,
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };
    const mesh = createBarbarianKingModel(false);
    mesh.position.set(0, 0, 2.2);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(1.2, 1.2, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
    hpBarFill.scale.set(1.2, 1.2, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.kingDefender = { state, mesh, hpBarBg, hpBarFill, isHero: true, isDefender: true };
  }

  private stepDefenseKing(dt: number): void {
    if (!this.kingDefender || !this.kingDefender.state.alive) return;
    const king = this.kingDefender.state;
    king.attackCooldown = Math.max(0, king.attackCooldown - dt);
    king.attackAnim = Math.max(0, king.attackAnim - dt);

    // Find closest alive attacker
    let closest: BattleTroopVisual | null = null;
    let closestDist = 14 * TILE_SIZE;
    for (const tv of this.battleTroops) {
      if (!tv.state.alive) continue;
      const d = Math.hypot(tv.state.x - king.x, tv.state.z - king.z);
      if (d < closestDist) {
        closestDist = d;
        closest = tv;
      }
    }

    if (closest) {
      const dx = closest.state.x - king.x;
      const dz = closest.state.z - king.z;
      const dist = Math.hypot(dx, dz);
      king.facing = Math.atan2(dx, dz);

      if (dist > king.range) {
        const step = king.moveSpeed * dt;
        king.x += (dx / Math.max(0.01, dist)) * step;
        king.z += (dz / Math.max(0.01, dist)) * step;
      } else if (king.attackCooldown <= 0) {
        king.attackCooldown = king.attackSpeed;
        king.attackAnim = 0.25;
        this.applyDamageToTroop(closest, king.damage);
        this.spawnBurst(closest.state.x, 1.0, closest.state.z, 0xfacc15, 12);
        this.triggerScreenShake(0.12);
        gameAudio.playSwordSlash();
        if (closest.state.alive && !closest.state.isFlying) {
          king.hp = Math.max(0, king.hp - Math.round(closest.state.damage * 0.45));
          if (king.hp <= 0) {
            king.alive = false;
            king.deathTimer = 0.4;
            this.kingDefender.mesh.visible = false;
            this.kingDefender.hpBarBg.visible = false;
            this.kingDefender.hpBarFill.visible = false;
            this.spawnBurst(king.x, 1.2, king.z, 0xfacc15, 22);
            this.spawnFloatingText(king.x, 3.0, king.z, 'KING GUGUR', '#f87171', 18, true);
          }
        }
      }
    } else {
      // Idle patrol near Town Hall
      const px = Math.cos(this.elapsedClock * 0.8) * 3;
      const pz = 2.2 + Math.sin(this.elapsedClock * 0.8) * 3;
      king.x = THREE.MathUtils.damp(king.x, px, 2, dt);
      king.z = THREE.MathUtils.damp(king.z, pz, 2, dt);
      king.facing = this.elapsedClock * 0.8 + Math.PI / 2;
    }

    const bob = Math.abs(Math.sin(this.elapsedClock * 7)) * 0.12;
    this.kingDefender.mesh.position.set(king.x, bob, king.z);
    this.kingDefender.mesh.rotation.y = king.facing;
    this.kingDefender.mesh.rotation.x = king.attackAnim > 0 ? 0.35 : 0;

    if (king.hp < king.maxHp) {
      const ratio = Math.max(0.01, king.hp / king.maxHp);
      this.kingDefender.hpBarBg.visible = true;
      this.kingDefender.hpBarFill.visible = true;
      this.kingDefender.hpBarBg.position.set(king.x, 2.8, king.z);
      this.kingDefender.hpBarFill.position.set(king.x, 2.8, king.z);
      this.kingDefender.hpBarBg.lookAt(this.camera.position);
      this.kingDefender.hpBarFill.lookAt(this.camera.position);
      this.kingDefender.hpBarFill.scale.set(1.2 * ratio, 1.2, 1);
    }
  }

  public loadEnemyPreview(enemy: EnemyVillageTemplate): void {
    this.clearBattleScene();
    this.currentEnemy = enemy;
    const themeColors = getThemeGrassColors(enemy.theme);
    const grassMat = this.grassMesh.material as THREE.MeshStandardMaterial;
    grassMat.map = this.textures.grassEnemy;
    grassMat.color.setHex(themeColors.c1);
    grassMat.needsUpdate = true;

    const states = buildBattleBuildings(enemy);
    for (const bs of states) {
      const model = createBuildingModel(bs.type, bs.level, true, this.textures.contactShadow);
      model.root.position.set(bs.worldX, 0, bs.worldZ);
      this.battleGroup.add(model.root);

      const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
      hpBarBg.position.set(bs.worldX, bs.isWall ? 2.4 : 4.6, bs.worldZ);
      hpBarBg.visible = false;
      this.battleGroup.add(hpBarBg);

      const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpEnemyMat);
      hpBarFill.position.set(bs.worldX, bs.isWall ? 2.4 : 4.6, bs.worldZ);
      hpBarFill.visible = false;
      this.battleGroup.add(hpBarFill);

      this.battleBuildings.push({ state: bs, model, hpBarBg, hpBarFill });
    }
    this.resetCamera();
  }

  public startBattle(
    enemy: EnemyVillageTemplate,
    availableTroops: Record<TroopType, number>,
    troopLevels: Record<TroopType, number>,
    selectedTroop: TroopType
  ): void {
    this.loadEnemyPreview(enemy);
    this.battleTroopsPool = { ...availableTroops };
    this.battleTroopLevels = { ...troopLevels };
    this.selectedDeployTroop = selectedTroop;
    this.battleTimeRemaining = BATTLE_DURATION_SEC;
    this.battleElapsed = 0;
    this.troopsDeployedCount = 0;
    this.battleEnded = false;
    this.setMode('battle');
    this.pushBattleHudSnapshot(true);
  }

  public setWallPaintMode(active: boolean): void {
    this.wallPaintMode = active;
    this.lastPaintedCellKey = '';
    this.isPaintingDrag = false;
    this.controls.enabled = !active && this.mode !== 'title';
    if (active) {
      this.movingBuildingId = null;
      this.selectedBuildingId = null;
      this.selectRing.visible = false;
      this.moveGhost.scale.set(TILE_SIZE * 0.96, 1, TILE_SIZE * 0.96);
      this.moveGhost.position.set(0, 0.14, 0);
      (this.moveGhost.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
      this.moveGhost.visible = true;
    } else if (!this.movingBuildingId) {
      this.moveGhost.visible = false;
    }
  }

  public startDefenseRaid(
    village: VillageState,
    attackerName: string,
    enemyTroops: Array<{ type: TroopType; level: number }>
  ): void {
    this.clearBattleScene();
    this.currentEnemy = null;
    this.defenseAttackerName = attackerName;
    this.defenseSpawnQueue = [...enemyTroops];
    this.defenseTotalAttackers = enemyTroops.length;
    this.defenseSpawnTimer = 0.25;
    this.defensePlayerGold = village.gold;
    this.defensePlayerElixir = village.elixir;
    this.battleTroopsPool = TROOP_TYPES.reduce((acc, t) => {
      acc[t] = 0;
      return acc;
    }, {} as Record<TroopType, number>);
    this.battleTimeRemaining = 90;
    this.battleElapsed = 0;
    this.troopsDeployedCount = 0;
    this.battleEnded = false;

    const grassMat = this.grassMesh.material as THREE.MeshStandardMaterial;
    grassMat.map = this.textures.grass;
    grassMat.color.setHex(0xffffff);
    grassMat.needsUpdate = true;

    const states = buildPlayerDefenseBuildings(village);
    for (const bs of states) {
      const model = createBuildingModel(bs.type, bs.level, false, this.textures.contactShadow);
      model.root.position.set(bs.worldX, 0, bs.worldZ);
      this.battleGroup.add(model.root);

      const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
      hpBarBg.position.set(bs.worldX, bs.isWall ? 2.4 : 4.6, bs.worldZ);
      hpBarBg.visible = false;
      this.battleGroup.add(hpBarBg);

      const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
      hpBarFill.position.set(bs.worldX, bs.isWall ? 2.4 : 4.6, bs.worldZ);
      hpBarFill.visible = false;
      this.battleGroup.add(hpBarFill);

      this.battleBuildings.push({ state: bs, model, hpBarBg, hpBarFill });
    }

    this.spawnDefenseKing();
    this.setMode('defense');
    this.resetCamera();
    this.pushBattleHudSnapshot(true);
  }

  public setSelectedDeployTroop(t: TroopType): void {
    this.selectedDeployTroop = t;
  }

  public forceEndBattle(): void {
    if (this.battleEnded) return;
    if (this.mode === 'battle' && this.currentEnemy) {
      this.finishBattle();
    } else if (this.mode === 'defense') {
      this.finishDefenseRaid();
    }
  }

  private finishDefenseRaid(): void {
    if (this.battleEnded) return;
    this.battleEnded = true;
    const countable = this.battleBuildings.filter((b) => b.state.countsForDestruction);
    const destroyed = countable.filter((b) => b.state.destroyed);
    const total = Math.max(1, countable.length);
    const pct = Math.min(100, Math.round((destroyed.length / total) * 100));
    const th = this.battleBuildings.find((b) => b.state.type === 'town_hall');
    const thDown = Boolean(th && th.state.destroyed);
    const stars = pct >= 100 ? 3 : (thDown ? 1 : 0) + (pct >= 50 ? 1 : 0);
    const defeated = this.battleTroops.filter((t) => !t.state.alive).length;
    const ratio = destroyed.length / total;
    const goldLost = Math.min(Math.round(this.defensePlayerGold * 0.14), Math.round(this.defensePlayerGold * ratio * 0.15));
    const elixirLost = Math.min(Math.round(this.defensePlayerElixir * 0.14), Math.round(this.defensePlayerElixir * ratio * 0.15));
    const remainingAttackers = this.battleTroops.filter((t) => t.state.alive).length + this.defenseSpawnQueue.length;
    const endedEarly = stars === 0 && remainingAttackers > 0 && this.battleTimeRemaining > 0;
    const trophyDelta = stars === 0 ? (endedEarly ? 0 : 12) : -stars * 5;

    const entry: DefenseLogEntry = {
      id: nextId('def'),
      attackerName: this.defenseAttackerName,
      timestamp: Date.now(),
      stars,
      destructionPercent: pct,
      goldLost,
      elixirLost,
      trophyDelta,
      attackersDefeated: defeated,
      totalAttackers: this.defenseTotalAttackers,
    };
    if (stars === 0) gameAudio.playVictory();
    else gameAudio.playDefeat();
    this.callbacks.onDefenseEnd(entry);
  }

  private finishBattle(): void {
    if (this.battleEnded || !this.currentEnemy) return;
    this.battleEnded = true;
    const aliveTroops = this.battleTroops.filter((t) => t.state.alive).length;
    const result = computeBattleResult(
      this.currentEnemy,
      this.battleBuildings.map((b) => b.state),
      aliveTroops,
      this.troopsDeployedCount,
      this.battleElapsed
    );
    if (result.stars > 0) gameAudio.playVictory();
    else gameAudio.playDefeat();
    this.callbacks.onBattleEnd(result);
  }

  private clearBattleScene(): void {
    while (this.battleGroup.children.length > 0) {
      this.battleGroup.remove(this.battleGroup.children[0]);
    }
    while (this.projectileGroup.children.length > 0) {
      this.projectileGroup.remove(this.projectileGroup.children[0]);
    }
    this.battleBuildings = [];
    this.battleTroops = [];
    this.battleProjectiles = [];
    this.heroDeployed = false;
    this.heroSkillReady = false;
    this.heroSkillActive = false;
    this.heroSkillTimer = 0;
    this.heroTroopId = null;
    this.deployingHero = false;
    this.kingDefender = null;
    this.floatingTexts = [];
  }

  private deployTroopAt(worldX: number, worldZ: number): void {
    if (this.mode !== 'battle' || this.battleEnded) return;
    const tType = this.selectedDeployTroop;
    const remaining = this.battleTroopsPool[tType] || 0;
    if (remaining <= 0) {
      this.callbacks.onToast('Pilih pasukan lain yang masih tersedia');
      return;
    }
    // Check if inside playable island bounds (allow dropping near edges or anywhere outside occupied building pads)
    const half = ISLAND_WORLD_SIZE / 2 - 0.8;
    const cx = THREE.MathUtils.clamp(worldX, -half, half);
    const cz = THREE.MathUtils.clamp(worldZ, -half, half);

    // Block dropping directly on top of a living building
    for (const bb of this.battleBuildings) {
      if (bb.state.destroyed || bb.state.isTrap || bb.state.isDecoration) continue;
      const r = (bb.state.size * TILE_SIZE) / 2 + 0.5;
      if (Math.abs(cx - bb.state.worldX) < r && Math.abs(cz - bb.state.worldZ) < r) {
        this.callbacks.onToast('Letakkan pasukan di area rumput di luar bangunan');
        return;
      }
    }

    const def = TROOP_DEFS[tType];
    const lvl = this.battleTroopLevels[tType] || 1;
    const stats = getTroopStatsAtLevel(tType, lvl);

    const state: BattleTroopState = {
      id: nextId('trp'),
      type: tType,
      level: lvl,
      x: cx,
      z: cz,
      y: def.isFlying ? 3.8 : 0,
      hp: stats.hp,
      maxHp: stats.hp,
      damage: stats.damage,
      attackSpeed: def.attackSpeed,
      moveSpeed: def.moveSpeed * TILE_SIZE,
      range: def.range * TILE_SIZE,
      targetPreference: def.targetPreference,
      isFlying: def.isFlying,
      isRanged: def.isRanged,
      isHealer: Boolean(def.isHealer),
      splashRadius: (def.splashRadius || 0) * TILE_SIZE,
      targetId: null,
      attackCooldown: 0.25,
      attackAnim: 0,
      facing: 0,
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };

    const mesh = createTroopModel(tType);
    mesh.position.set(cx, state.y, cz);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(0.65, 0.85, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
    hpBarFill.scale.set(0.65, 0.85, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.battleTroops.push({ state, mesh, hpBarBg, hpBarFill });
    this.battleTroopsPool[tType] = remaining - 1;
    this.troopsDeployedCount += 1;
    this.callbacks.onDeployTroop(tType);
    this.spawnBurst(cx, state.y + 0.5, cz, new THREE.Color(def.color).getHex(), 8);
    gameAudio.playDeploy();
    this.pushBattleHudSnapshot(true);
  }

  private getPointerWorld(clientX: number, clientY: number): THREE.Vector3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hit = new THREE.Vector3();
    return this.raycaster.ray.intersectPlane(_groundPlane, hit);
  }

  private tryPaintWallAt(clientX: number, clientY: number): void {
    const hit = this.getPointerWorld(clientX, clientY);
    if (!hit) return;
    const { gridX, gridZ } = worldToGrid(hit.x, hit.z, 1);
    const key = `${gridX},${gridZ}`;
    if (key === this.lastPaintedCellKey) return;
    this.lastPaintedCellKey = key;
    const pos = gridToWorld(gridX, gridZ, 1);
    this.moveGhost.position.set(pos.x, 0.14, pos.z);
    const ok = this.callbacks.onPaintWall(gridX, gridZ);
    (this.moveGhost.material as THREE.MeshBasicMaterial).color.setHex(ok ? 0x22c55e : 0xef4444);
    if (ok) {
      this.spawnBurst(pos.x, 0.7, pos.z, 0xfbbf24, 6);
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    this.isPointerDown = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    gameAudio.unlock();
    if (this.mode === 'home' && this.wallPaintMode) {
      this.isPaintingDrag = true;
      this.lastPaintedCellKey = '';
      this.tryPaintWallAt(e.clientX, e.clientY);
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (this.mode !== 'home') return;
    if (this.wallPaintMode) {
      const hit = this.getPointerWorld(e.clientX, e.clientY);
      if (hit) {
        const { gridX, gridZ } = worldToGrid(hit.x, hit.z, 1);
        const pos = gridToWorld(gridX, gridZ, 1);
        this.moveGhost.position.set(pos.x, 0.14, pos.z);
        const arr = Array.from(this.villageBuildings.values()).map((v) => v.data);
        const valid = canPlaceAt(arr, gridX, gridZ, 1);
        (this.moveGhost.material as THREE.MeshBasicMaterial).color.setHex(valid ? 0x22c55e : 0xef4444);
      }
      if (this.isPaintingDrag) {
        this.tryPaintWallAt(e.clientX, e.clientY);
      }
      return;
    }
    if (!this.movingBuildingId) return;
    const hit = this.getPointerWorld(e.clientX, e.clientY);
    if (!hit) return;
    const { gridX, gridZ } = worldToGrid(hit.x, hit.z, this.movingBuildingSize);
    const pos = gridToWorld(gridX, gridZ, this.movingBuildingSize);
    this.moveGhost.position.set(pos.x, 0.14, pos.z);
    const arr = Array.from(this.villageBuildings.values()).map((v) => v.data);
    const valid = canPlaceAt(arr, gridX, gridZ, this.movingBuildingSize, this.movingBuildingId);
    (this.moveGhost.material as THREE.MeshBasicMaterial).color.setHex(valid ? 0x22c55e : 0xef4444);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown) return;
    this.isPointerDown = false;
    if (this.isPaintingDrag) {
      this.isPaintingDrag = false;
      this.lastPaintedCellKey = '';
      return;
    }
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 8) return; // Ignore camera drags/pans

    if (this.mode === 'battle') {
      const hit = this.getPointerWorld(e.clientX, e.clientY);
      if (hit) {
        if (this.deployingHero && this.heroAvailable && !this.heroDeployed) {
          this.deployHeroAt(hit.x, hit.z);
        } else {
          this.deployTroopAt(hit.x, hit.z);
        }
      }
      return;
    }

    if (this.mode === 'home') {
      if (this.wallPaintMode) return;
      if (this.movingBuildingId) {
        const hit = this.getPointerWorld(e.clientX, e.clientY);
        if (hit) {
          const { gridX, gridZ } = worldToGrid(hit.x, hit.z, this.movingBuildingSize);
          const arr = Array.from(this.villageBuildings.values()).map((v) => v.data);
          if (canPlaceAt(arr, gridX, gridZ, this.movingBuildingSize, this.movingBuildingId)) {
            this.callbacks.onMoveBuilding(this.movingBuildingId, gridX, gridZ);
            this.setMoveMode(null);
            gameAudio.playBuild();
          } else {
            this.callbacks.onToast('Area tidak kosong atau di luar grid');
          }
        }
        return;
      }

      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hitBoxes = Array.from(this.villageBuildings.values()).map((v) => v.hitBox);
      const hits = this.raycaster.intersectObjects(hitBoxes, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.buildingId as string;
        const vis = this.villageBuildings.get(id);
        if (vis && (vis.data.type === 'gold_mine' || vis.data.type === 'elixir_collector') && vis.data.storedResource >= 25) {
          this.callbacks.onCollectBuilding(id);
          this.spawnBurst(
            vis.model.root.position.x,
            2.2,
            vis.model.root.position.z,
            vis.data.type === 'gold_mine' ? 0xfacc15 : 0xe879f9,
            10
          );
        }
        this.setSelectedBuilding(id);
        this.callbacks.onSelectBuilding(id);
        gameAudio.playClick();
      } else {
        this.setSelectedBuilding(null);
        this.callbacks.onSelectBuilding(null);
      }
    }
  };

  private renderFrame(): void {
    if (this.postPipeline && shouldEnablePostProcessing(this.quality, this.isSoftwareGl)) {
      this.postPipeline.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.postPipeline) {
      this.postPipeline.resize(width, height, this.renderer.getPixelRatio());
    }
    this.syncTextCanvasSize(width, height);
    this.renderFrame();
  }

  private spawnProjectile(spec: Omit<BattleProjectileState, 'id' | 'x' | 'y' | 'z' | 'progress'>): void {
    const mesh = new THREE.Mesh(
      this.projGeo,
      new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.color,
        emissiveIntensity: spec.kind === 'arrow' ? 0.2 : 0.75,
        roughness: 0.3,
      })
    );
    const s = spec.kind === 'mortar' ? 1.5 : spec.kind === 'cannonball' ? 1.0 : spec.kind === 'arrow' ? 0.45 : 0.85;
    mesh.scale.setScalar(s);
    mesh.position.set(spec.fromX, spec.fromY, spec.fromZ);
    this.projectileGroup.add(mesh);
    this.battleProjectiles.push({
      mesh,
      state: {
        ...spec,
        id: nextId('prj'),
        x: spec.fromX,
        y: spec.fromY,
        z: spec.fromZ,
        progress: 0,
      },
    });
  }

  private spawnDefenseAttacker(type: TroopType, level: number): void {
    const def = TROOP_DEFS[type];
    const stats = getTroopStatsAtLevel(type, level);
    const half = ISLAND_WORLD_SIZE / 2 - 1.8;
    const side = Math.floor(Math.random() * 4);
    const offset = (Math.random() * 2 - 1) * (half - 4);
    const x = side === 0 ? offset : side === 1 ? offset : side === 2 ? -half : half;
    const z = side === 0 ? -half : side === 1 ? half : offset;

    const state: BattleTroopState = {
      id: nextId('raider'),
      type,
      level,
      x,
      z,
      y: def.isFlying ? 3.8 : 0,
      hp: stats.hp,
      maxHp: stats.hp,
      damage: stats.damage,
      attackSpeed: def.attackSpeed,
      moveSpeed: def.moveSpeed * TILE_SIZE,
      range: def.range * TILE_SIZE,
      targetPreference: def.targetPreference,
      isFlying: def.isFlying,
      isRanged: def.isRanged,
      isHealer: Boolean(def.isHealer),
      splashRadius: (def.splashRadius || 0) * TILE_SIZE,
      targetId: null,
      attackCooldown: 0.25,
      attackAnim: 0,
      facing: 0,
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };

    const mesh = createTroopModel(type);
    mesh.position.set(x, state.y, z);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(0.65, 0.85, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpEnemyMat);
    hpBarFill.scale.set(0.65, 0.85, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.battleTroops.push({ state, mesh, hpBarBg, hpBarFill });
    this.troopsDeployedCount += 1;
    this.spawnBurst(x, state.y + 0.5, z, 0xef4444, 6);
    gameAudio.playDeploy();
  }

  private stepBattle(dt: number): void {
    const isDefense = this.mode === 'defense';
    if (this.battleEnded || (!isDefense && !this.currentEnemy)) return;
    this.battleElapsed += dt;
    this.battleTimeRemaining = Math.max(0, this.battleTimeRemaining - dt);

    if (isDefense && this.defenseSpawnQueue.length > 0) {
      this.defenseSpawnTimer -= dt;
      if (this.defenseSpawnTimer <= 0) {
        const next = this.defenseSpawnQueue.shift()!;
        this.spawnDefenseAttacker(next.type, next.level);
        this.defenseSpawnTimer = 0.55;
      }
    }

    if (isDefense) {
      this.stepDefenseKing(dt);
    }

    // Active Hero Iron Fist timer countdown
    if (this.heroSkillActive && this.heroSkillTimer > 0) {
      this.heroSkillTimer = Math.max(0, this.heroSkillTimer - dt);
      if (this.heroSkillTimer <= 0) {
        this.heroSkillActive = false;
        const heroTv = this.battleTroops.find((t) => t.state.id === this.heroTroopId && t.state.alive);
        if (heroTv) {
          const baseSpeed = BARBARIAN_KING_CONFIG.moveSpeedTiles * TILE_SIZE;
          const reverted = revertIronFistBuff(
            {
              hp: heroTv.state.hp,
              maxHp: heroTv.state.maxHp,
              damage: heroTv.state.damage,
              moveSpeed: heroTv.state.moveSpeed,
            },
            BARBARIAN_KING_CONFIG.attackDamage,
            baseSpeed
          );
          heroTv.state.damage = reverted.damage;
          heroTv.state.moveSpeed = reverted.moveSpeed;
          this.battleGroup.remove(heroTv.mesh);
          const normalMesh = createBarbarianKingModel(false);
          normalMesh.position.set(heroTv.state.x, heroTv.state.y, heroTv.state.z);
          heroTv.mesh = normalMesh;
          this.battleGroup.add(normalMesh);
        }
      }
    }

    // 1. Update Troops AI & movement
    for (const tv of this.battleTroops) {
      const tr = tv.state;
      if (!tr.alive) {
        if (tr.deathTimer > 0) {
          tr.deathTimer -= dt;
          tv.mesh.scale.multiplyScalar(Math.max(0.05, 1 - dt * 3.8));
          tv.mesh.rotation.z += dt * 4.5;
          if (tr.deathTimer <= 0) {
            tv.mesh.visible = false;
            tv.hpBarBg.visible = false;
            tv.hpBarFill.visible = false;
          }
        }
        continue;
      }

      tr.attackCooldown = Math.max(0, tr.attackCooldown - dt);
      tr.hitFlash = Math.max(0, tr.hitFlash - dt);

      // Healer AI targets wounded friendly ground troop
      if (tr.isHealer) {
        let bestAlly: BattleTroopVisual | null = null;
        let lowestRatio = 0.99;
        for (const ally of this.battleTroops) {
          if (!ally.state.alive || ally.state.isFlying) continue;
          const ratio = ally.state.hp / ally.state.maxHp;
          if (ratio < lowestRatio) {
            lowestRatio = ratio;
            bestAlly = ally;
          }
        }
        if (bestAlly) {
          const dx = bestAlly.state.x - tr.x;
          const dz = bestAlly.state.z - tr.z;
          const dist = Math.hypot(dx, dz);
          if (dist > tr.range) {
            const step = tr.moveSpeed * dt;
            tr.x += (dx / dist) * step;
            tr.z += (dz / dist) * step;
            tr.facing = Math.atan2(dx, dz);
          } else if (tr.attackCooldown <= 0) {
            tr.attackCooldown = tr.attackSpeed;
            this.spawnProjectile({
              kind: 'heal',
              fromX: tr.x,
              fromY: tr.y,
              fromZ: tr.z,
              toX: bestAlly.state.x,
              toY: 0.9,
              toZ: bestAlly.state.z,
              speed: 2.2,
              arcHeight: 1.5,
              damage: tr.damage,
              splashRadius: 1.5,
              isFriendly: true,
              targetId: bestAlly.state.id,
              color: '#4ade80',
            });
            gameAudio.playMagic();
          }
        }
      } else {
        // Offensive troop targeting
        let target: BattleBuildingVisual | null = null;
        if (tr.targetId) {
          target = this.battleBuildings.find((b) => b.state.id === tr.targetId && !b.state.destroyed) || null;
        }
        if (!target) {
          target = this.findBestTargetBuilding(tr);
          tr.targetId = target ? target.state.id : null;
        }

        if (target) {
          const bs = target.state;
          const dx = bs.worldX - tr.x;
          const dz = bs.worldZ - tr.z;
          const centerDist = Math.hypot(dx, dz);
          const padRadius = (bs.size * TILE_SIZE) / 2;
          const effDist = Math.max(0, centerDist - padRadius);
          tr.facing = Math.atan2(dx, dz);

          if (effDist > tr.range) {
            const step = tr.moveSpeed * dt;
            const nx = tr.x + (dx / Math.max(0.01, centerDist)) * step;
            const nz = tr.z + (dz / Math.max(0.01, centerDist)) * step;
            // Ground units check if blocked by an intact wall
            if (!tr.isFlying) {
              const blockingWall = this.battleBuildings.find(
                (w) =>
                  w.state.isWall &&
                  !w.state.destroyed &&
                  Math.abs(nx - w.state.worldX) < 1.25 &&
                  Math.abs(nz - w.state.worldZ) < 1.25
              );
              if (blockingWall) {
                tr.targetId = blockingWall.state.id;
                target = blockingWall;
              } else {
                tr.x = nx;
                tr.z = nz;
              }
            } else {
              tr.x = nx;
              tr.z = nz;
            }
          } else if (tr.attackCooldown <= 0) {
            tr.attackCooldown = tr.attackSpeed;
            tr.attackAnim = 0.22;
            const isResourceBonus = tr.type === 'goblin' && (bs.type === 'gold_mine' || bs.type === 'gold_storage' || bs.type === 'elixir_collector' || bs.type === 'elixir_storage');
            const dmg = isResourceBonus ? tr.damage * 2 : tr.damage;

            if (tr.isRanged) {
              this.spawnProjectile({
                kind: tr.type === 'wizard' || tr.type === 'dragon' ? 'fireball' : 'arrow',
                fromX: tr.x,
                fromY: tr.y + 1.0,
                fromZ: tr.z,
                toX: bs.worldX,
                toY: 1.4,
                toZ: bs.worldZ,
                speed: tr.type === 'archer' ? 3.2 : 2.3,
                arcHeight: tr.type === 'archer' ? 1.8 : 0.8,
                damage: dmg,
                splashRadius: tr.splashRadius,
                isFriendly: true,
                targetId: bs.id,
                color: tr.type === 'archer' ? '#fde047' : '#f97316',
              });
              if (tr.type === 'archer') gameAudio.playArrow();
              else gameAudio.playMagic();
            } else {
              this.applyDamageToBuilding(target, dmg, Boolean(tv.isHero));
              if (tv.isHero) {
                this.spawnBurst(bs.worldX, 1.3, bs.worldZ, this.heroSkillActive ? 0xf97316 : 0xfacc15, this.heroSkillActive ? 16 : 9);
                this.triggerScreenShake(this.heroSkillActive ? 0.2 : 0.1);
                gameAudio.playSwordSlash();
              } else if (tr.type === 'balloon') {
                this.spawnBurst(bs.worldX, 1.0, bs.worldZ, 0xf97316, 14);
                this.triggerScreenShake(0.18);
                gameAudio.playExplosion();
              }
            }
          }
        }
      }

      // Sync troop mesh transform + lively bob/attack tilt
      tr.attackAnim = Math.max(0, tr.attackAnim - dt);
      const bob = Math.sin(this.elapsedClock * 8 + tr.x) * (tr.isFlying ? 0.25 : 0.14);
      tv.mesh.position.set(tr.x, tr.y + Math.abs(bob), tr.z);
      tv.mesh.rotation.y = tr.facing;
      tv.mesh.rotation.x = tr.attackAnim > 0 ? 0.35 : 0;

      // Health bar billboard
      if (tr.hp < tr.maxHp) {
        const ratio = Math.max(0.01, tr.hp / tr.maxHp);
        const barW = tv.isHero ? 1.2 : 0.65;
        const barH = tv.isHero ? 1.2 : 0.85;
        const barY = tv.isHero ? 2.8 : 2.1;
        tv.hpBarBg.visible = true;
        tv.hpBarFill.visible = true;
        tv.hpBarBg.position.set(tr.x, tr.y + barY, tr.z);
        tv.hpBarFill.position.set(tr.x, tr.y + barY, tr.z);
        tv.hpBarBg.lookAt(this.camera.position);
        tv.hpBarFill.lookAt(this.camera.position);
        tv.hpBarFill.scale.set(barW * ratio, barH, 1);
      }
    }

    // 2. Traps & Defensive Towers
    for (const bv of this.battleBuildings) {
      const bs = bv.state;
      if (bs.destroyed) continue;

      if (bs.isTrap && !bs.trapTriggered) {
        const victim = this.battleTroops.find(
          (t) => t.state.alive && !t.state.isFlying && Math.hypot(t.state.x - bs.worldX, t.state.z - bs.worldZ) < bs.range
        );
        if (victim) {
          bs.trapTriggered = true;
          bs.destroyed = true;
          bv.model.bodyGroup.visible = false;
          this.spawnBurst(bs.worldX, 0.8, bs.worldZ, 0xf97316, 16);
          gameAudio.playExplosion();
          this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.32);
          for (const t of this.battleTroops) {
            if (t.state.alive && !t.state.isFlying && Math.hypot(t.state.x - bs.worldX, t.state.z - bs.worldZ) <= bs.splashRadius) {
              this.applyDamageToTroop(t, bs.damage);
            }
          }
        }
        continue;
      }

      if (bs.damage <= 0) continue;
      bs.fireCooldown = Math.max(0, bs.fireCooldown - dt);
      bs.recoil = Math.max(0, bs.recoil - dt * 3);

      // Find nearest valid troop in range
      let target: BattleTroopVisual | null = null;
      let bestDist = bs.range;
      for (const tv of this.battleTroops) {
        if (!tv.state.alive) continue;
        if (tv.state.isFlying && !bs.canAir) continue;
        if (!tv.state.isFlying && !bs.canGround) continue;
        const d = Math.hypot(tv.state.x - bs.worldX, tv.state.z - bs.worldZ);
        if (d <= bestDist) {
          bestDist = d;
          target = tv;
        }
      }

      if (target) {
        bs.aimAngle = Math.atan2(target.state.x - bs.worldX, target.state.z - bs.worldZ);
        if (bv.model.turret) {
          bv.model.turret.rotation.y = bs.aimAngle;
        }
        if (bs.fireCooldown <= 0) {
          bs.fireCooldown = bs.fireRate;
          bs.recoil = 0.35;
          const kind =
            bs.type === 'cannon'
              ? 'cannonball'
              : bs.type === 'archer_tower'
              ? 'arrow'
              : bs.type === 'mortar'
              ? 'mortar'
              : 'magic';
          this.spawnProjectile({
            kind,
            fromX: bs.worldX,
            fromY: bs.type === 'archer_tower' || bs.type === 'wizard_tower' ? 3.8 : 1.5,
            fromZ: bs.worldZ,
            toX: target.state.x,
            toY: target.state.y + 0.8,
            toZ: target.state.z,
            speed: kind === 'mortar' ? 0.95 : kind === 'arrow' ? 3.2 : 2.1,
            arcHeight: kind === 'mortar' ? 8.5 : kind === 'arrow' ? 1.8 : 0.9,
            damage: bs.damage,
            splashRadius: bs.splashRadius,
            isFriendly: false,
            targetId: target.state.id,
            color: kind === 'magic' ? '#c084fc' : kind === 'arrow' ? '#f8fafc' : '#1f2937',
          });
          if (kind === 'cannonball' || kind === 'mortar') gameAudio.playCannon();
          else if (kind === 'arrow') gameAudio.playArrow();
          else gameAudio.playMagic();
        }
      }
      if (bv.model.turret && bs.type === 'cannon') {
        bv.model.turret.position.y = 0.95 + bs.recoil * 0.12;
      }
    }

    // 3. Advance projectiles
    for (let i = this.battleProjectiles.length - 1; i >= 0; i--) {
      const pObj = this.battleProjectiles[i];
      const p = pObj.state;
      p.progress += p.speed * dt;
      const t = Math.min(1, p.progress);
      p.x = THREE.MathUtils.lerp(p.fromX, p.toX, t);
      p.z = THREE.MathUtils.lerp(p.fromZ, p.toZ, t);
      const baseY = THREE.MathUtils.lerp(p.fromY, p.toY, t);
      p.y = baseY + Math.sin(t * Math.PI) * p.arcHeight;
      pObj.mesh.position.set(p.x, p.y, p.z);

      if (t >= 1) {
        if (p.kind === 'heal') {
          for (const ally of this.battleTroops) {
            if (!ally.state.alive || ally.state.isFlying) continue;
            if (Math.hypot(ally.state.x - p.toX, ally.state.z - p.toZ) <= p.splashRadius + 0.8) {
              ally.state.hp = Math.min(ally.state.maxHp, ally.state.hp + p.damage);
            }
          }
          this.spawnBurst(p.toX, 0.8, p.toZ, 0x4ade80, 6);
        } else if (p.isFriendly) {
          if (p.splashRadius > 0) {
            for (const bv of this.battleBuildings) {
              if (!bv.state.destroyed && Math.hypot(bv.state.worldX - p.toX, bv.state.worldZ - p.toZ) <= p.splashRadius + 1.5) {
                this.applyDamageToBuilding(bv, p.damage);
              }
            }
            this.spawnBurst(p.toX, 1.0, p.toZ, 0xf97316, 10);
          } else {
            const bv = this.battleBuildings.find((b) => b.state.id === p.targetId && !b.state.destroyed);
            if (bv) this.applyDamageToBuilding(bv, p.damage);
          }
        } else {
          if (p.splashRadius > 0) {
            for (const tv of this.battleTroops) {
              if (!tv.state.alive) continue;
              if (Math.hypot(tv.state.x - p.toX, tv.state.z - p.toZ) <= p.splashRadius) {
                this.applyDamageToTroop(tv, p.damage, p.kind === 'mortar');
              }
            }
            this.spawnBurst(p.toX, 0.6, p.toZ, p.kind === 'magic' ? 0xa855f7 : 0xf97316, p.kind === 'mortar' ? 24 : 12);
            if (p.kind === 'mortar') {
              this.spawnBurst(p.toX, 0.4, p.toZ, 0x57534e, 10);
              this.triggerScreenShake(0.36);
              this.hitstopTimer = Math.max(this.hitstopTimer, 0.032);
              gameAudio.playHeavyMortar();
            }
          } else {
            const tv = this.battleTroops.find((x) => x.state.id === p.targetId && x.state.alive);
            if (tv) this.applyDamageToTroop(tv, p.damage, p.kind === 'mortar');
          }
        }
        this.projectileGroup.remove(pObj.mesh);
        this.battleProjectiles.splice(i, 1);
      }
    }

    // 4. Update building health bars
    for (const bv of this.battleBuildings) {
      const bs = bv.state;
      if (bs.destroyed || bs.hp >= bs.maxHp) {
        bv.hpBarBg.visible = false;
        bv.hpBarFill.visible = false;
      } else {
        const ratio = Math.max(0.01, bs.hp / bs.maxHp);
        bv.hpBarBg.visible = true;
        bv.hpBarFill.visible = true;
        bv.hpBarBg.lookAt(this.camera.position);
        bv.hpBarFill.lookAt(this.camera.position);
        bv.hpBarFill.scale.set(ratio, 1, 1);
      }
    }

    // 5. Check victory / defeat / timeout (skip auto-finish during scripted trailer battle)
    if (this.mode === 'trailer') return;

    const countable = this.battleBuildings.filter((b) => b.state.countsForDestruction);
    const allDestroyed = countable.length > 0 && countable.every((b) => b.state.destroyed);
    const anyLeftInPool = isDefense
      ? this.defenseSpawnQueue.length > 0
      : TROOP_TYPES.some((t) => (this.battleTroopsPool[t] || 0) > 0) || (this.heroAvailable && !this.heroDeployed);
    const anyAliveOnField = this.battleTroops.some((t) => t.state.alive);

    if (allDestroyed || this.battleTimeRemaining <= 0 || (!anyLeftInPool && !anyAliveOnField && this.troopsDeployedCount > 0)) {
      if (isDefense) this.finishDefenseRaid();
      else this.finishBattle();
      return;
    }

    // Throttle HUD update to ~8Hz
    if (performance.now() - this.lastHudPushTime > 125) {
      this.pushBattleHudSnapshot(false);
    }
  }

  private findBestTargetBuilding(tr: BattleTroopState): BattleBuildingVisual | null {
    const candidates = this.battleBuildings.filter((b) => !b.state.destroyed && b.state.countsForDestruction);
    if (candidates.length === 0) return null;

    let preferred = candidates;
    if (tr.targetPreference === 'defense') {
      const defs = candidates.filter((b) => b.state.damage > 0);
      if (defs.length > 0) preferred = defs;
    } else if (tr.targetPreference === 'resource') {
      const res = candidates.filter(
        (b) =>
          b.state.type === 'gold_mine' ||
          b.state.type === 'gold_storage' ||
          b.state.type === 'elixir_collector' ||
          b.state.type === 'elixir_storage' ||
          b.state.type === 'town_hall'
      );
      if (res.length > 0) preferred = res;
    }

    let best: BattleBuildingVisual | null = null;
    let bestDist = Infinity;
    for (const c of preferred) {
      const d = Math.hypot(c.state.worldX - tr.x, c.state.worldZ - tr.z);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best;
  }

  private applyDamageToBuilding(bv: BattleBuildingVisual, damage: number, isHero = false): void {
    const bs = bv.state;
    if (bs.destroyed) return;
    bs.hp = Math.max(0, bs.hp - damage);
    bs.hitFlash = 0.08;
    const style = getDamageTextStyle(damage, { isHero });
    if (this.floatingTexts.length < 35 || isHero) {
      this.spawnFloatingText(bs.worldX, bs.isWall ? 1.8 : 2.9, bs.worldZ, `-${Math.round(damage)}`, style.color, style.fontSize, style.isCrit);
    }
    if (bs.hp <= 0) {
      bs.destroyed = true;
      bv.model.bodyGroup.visible = false;
      if (bv.model.rubble) bv.model.rubble.visible = true;
      bv.hpBarBg.visible = false;
      bv.hpBarFill.visible = false;

      const juice = getBuildingDestructionJuice(bs.type);
      this.spawnBurst(bs.worldX, 1.5, bs.worldZ, juice.primaryColor, juice.particleCount);
      this.spawnBurst(bs.worldX, 1.1, bs.worldZ, juice.secondaryColor, Math.max(6, Math.round(juice.particleCount * 0.45)));
      if (juice.callout) {
        this.spawnFloatingText(bs.worldX, 3.8, bs.worldZ, juice.callout, '#facc15', 22, true);
      }
      gameAudio.playExplosion();
      this.triggerScreenShake(juice.trauma);
      if (juice.hitstopSec > 0) {
        this.hitstopTimer = Math.max(this.hitstopTimer, juice.hitstopSec);
      }
      this.pushBattleHudSnapshot(true);
    }
  }

  private applyDamageToTroop(tv: BattleTroopVisual, damage: number, isMortar = false): void {
    const tr = tv.state;
    if (!tr.alive) return;
    tr.hp = Math.max(0, tr.hp - damage);
    const style = getDamageTextStyle(damage, { isMortar });
    if (this.floatingTexts.length < 35 || isMortar || tv.isHero) {
      this.spawnFloatingText(tr.x, tr.y + (tv.isHero ? 2.6 : 1.7), tr.z, `-${Math.round(damage)}`, style.color, style.fontSize, style.isCrit);
    }
    if (tr.hp <= 0) {
      tr.alive = false;
      tr.deathTimer = 0.32;
      this.spawnBurst(tr.x, tr.y + 0.8, tr.z, tv.isHero ? 0xfacc15 : 0xf87171, tv.isHero ? 20 : 8);
      if (tv.isHero) {
        this.spawnFloatingText(tr.x, 3.0, tr.z, 'KING GUGUR', '#f87171', 18, true);
        this.triggerScreenShake(0.32);
      }
    }
  }

  private pushBattleHudSnapshot(force: boolean): void {
    if (!force && performance.now() - this.lastHudPushTime < 120) return;
    this.lastHudPushTime = performance.now();
    const isDefense = this.mode === 'defense';
    if (!isDefense && !this.currentEnemy) return;
    const countable = this.battleBuildings.filter((b) => b.state.countsForDestruction);
    const destroyed = countable.filter((b) => b.state.destroyed);
    const total = Math.max(1, countable.length);
    const pct = Math.min(100, Math.round((destroyed.length / total) * 100));
    const th = this.battleBuildings.find((b) => b.state.type === 'town_hall');
    const thDown = Boolean(th && th.state.destroyed);
    const stars = pct >= 100 ? 3 : (thDown ? 1 : 0) + (pct >= 50 ? 1 : 0);
    const ratio = destroyed.length / total;

    const aliveAttackers = isDefense
      ? this.battleTroops.filter((t) => t.state.alive).length + this.defenseSpawnQueue.length
      : TROOP_TYPES.reduce((sum, t) => sum + (this.battleTroopsPool[t] || 0), 0);

    const activeHero = isDefense
      ? this.kingDefender
      : this.heroTroopId
      ? this.battleTroops.find((t) => t.state.id === this.heroTroopId) || null
      : null;
    const heroHpRatio = activeHero
      ? Math.max(0, activeHero.state.alive ? activeHero.state.hp / activeHero.state.maxHp : 0)
      : 1;

    this.callbacks.onBattleSnapshot({
      destructionPercent: pct,
      stars,
      timeRemainingSec: Math.ceil(this.battleTimeRemaining),
      goldLooted: isDefense
        ? Math.min(Math.round(this.defensePlayerGold * 0.14), Math.round(this.defensePlayerGold * ratio * 0.15))
        : Math.round(this.currentEnemy!.rewardGold * (stars === 3 ? 1 : Math.max(ratio, thDown ? 0.35 : ratio))),
      elixirLooted: isDefense
        ? Math.min(Math.round(this.defensePlayerElixir * 0.14), Math.round(this.defensePlayerElixir * ratio * 0.15))
        : Math.round(this.currentEnemy!.rewardElixir * (stars === 3 ? 1 : Math.max(ratio, thDown ? 0.35 : ratio))),
      troopsRemaining: aliveAttackers,
      troopsDeployed: this.troopsDeployedCount,
      availableTroops: { ...this.battleTroopsPool },
      buildingsDestroyed: destroyed.length,
      totalBuildings: countable.length,
      townHallDestroyed: thDown,
      heroAvailable: isDefense ? Boolean(this.kingDefender && this.kingDefender.state.alive) : this.heroAvailable,
      heroDeployed: isDefense ? Boolean(this.kingDefender) : this.heroDeployed,
      heroSkillReady: !isDefense && this.heroDeployed && this.heroSkillReady && Boolean(activeHero?.state.alive),
      heroSkillActive: !isDefense && this.heroSkillActive,
      heroHpRatio,
      heroSkillDurationLeft: Math.ceil(this.heroSkillTimer),
    });
  }

  private updateParticles(dt: number): void {
    let anyActive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyActive = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _tmpMat.makeTranslation(0, -100, 0);
        this.particleMesh.setMatrixAt(i, _tmpMat);
        continue;
      }
      p.vy -= 11.5 * dt;
      p.x += p.vx * dt;
      p.y = Math.max(0.1, p.y + p.vy * dt);
      p.z += p.vz * dt;
      const ratio = 1 - p.life / p.maxLife;
      const s = p.scale * ratio;
      _tmpEuler.set(p.life * 6, p.life * 4, 0);
      _tmpQuat.setFromEuler(_tmpEuler);
      _tmpScale.setScalar(s);
      _tmpMat.compose(_tmpVec.set(p.x, p.y, p.z), _tmpQuat, _tmpScale);
      this.particleMesh.setMatrixAt(i, _tmpMat);
    }
    if (anyActive) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private spawnTrailerTroop(type: TroopType, level: number, worldX: number, worldZ: number): void {
    const def = TROOP_DEFS[type];
    const stats = getTroopStatsAtLevel(type, level);
    const state: BattleTroopState = {
      id: nextId('trp'),
      type,
      level,
      x: worldX,
      z: worldZ,
      y: def.isFlying ? 3.8 : 0,
      hp: stats.hp * 1.45,
      maxHp: stats.hp * 1.45,
      damage: stats.damage * 1.75,
      attackSpeed: def.attackSpeed,
      moveSpeed: def.moveSpeed * TILE_SIZE * 1.25,
      range: def.range * TILE_SIZE,
      targetPreference: def.targetPreference,
      isFlying: def.isFlying,
      isRanged: def.isRanged,
      isHealer: Boolean(def.isHealer),
      splashRadius: (def.splashRadius || 0) * TILE_SIZE,
      targetId: null,
      attackCooldown: 0.15,
      attackAnim: 0,
      facing: Math.atan2(-worldX, -worldZ),
      hitFlash: 0,
      alive: true,
      deathTimer: 0,
    };

    const mesh = createTroopModel(type);
    mesh.position.set(worldX, state.y, worldZ);
    this.battleGroup.add(mesh);

    const hpBarBg = new THREE.Mesh(this.hpBgGeo, this.hpBgMat);
    hpBarBg.scale.set(0.65, 0.85, 1);
    hpBarBg.visible = false;
    this.battleGroup.add(hpBarBg);

    const hpBarFill = new THREE.Mesh(this.hpFillGeo, this.hpAllyMat);
    hpBarFill.scale.set(0.65, 0.85, 1);
    hpBarFill.visible = false;
    this.battleGroup.add(hpBarFill);

    this.battleTroops.push({ state, mesh, hpBarBg, hpBarFill });
    this.troopsDeployedCount += 1;
    this.spawnBurst(worldX, state.y + 0.6, worldZ, new THREE.Color(def.color).getHex(), 9);
  }

  private syncTrailerState(fromSeek: boolean): void {
    const t = this.trailerElapsed;
    const chapter = getTrailerChapterAtTime(t);
    if (chapter.index !== this.trailerChapterIndex) {
      this.trailerChapterIndex = chapter.index;
      if (!fromSeek || t < 0.4) {
        gameAudio.playTrailerSting(chapter.index);
      }
      if (chapter.id === 'battle' || chapter.id === 'victory') {
        this.cameraTrauma = Math.min(1, this.cameraTrauma + 0.5);
      } else if (chapter.id === 'coming_soon' && !fromSeek) {
        this.spawnBurst(0, 4.5, 0, 0xfbbf24, 22);
        this.spawnBurst(-10, 3.8, 6, 0x38bdf8, 12);
        this.spawnBurst(10, 3.8, -6, 0xf43f5e, 12);
      }
    }

    // Apply cinematic camera pose cleanly (aspect-scaled on narrow mobile viewports)
    const pose = getTrailerCameraPose(t);
    const aspect = this.camera.aspect || 1.6;
    const scale = aspect < 1 ? Math.min(1.48, 1.04 / Math.max(0.48, aspect)) : 1;
    this.camera.position.set(pose.pos[0] * scale, pose.pos[1] * scale, pose.pos[2] * scale);
    if (Math.abs(this.camera.fov - pose.fov) > 0.05) {
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);

    if (t < TRAILER_BATTLE_START_SEC) {
      // Showcase Acts 1 & 2: Home Village & Wall/Building Formation Morph
      this.homeGroup.visible = true;
      this.campTroopsGroup.visible = true;
      this.battleGroup.visible = false;
      this.projectileGroup.visible = false;
      this.deployZoneRing.visible = false;

      if (this.trailerBattleReady) {
        this.clearBattleScene();
        this.trailerBattleReady = false;
      }

      const grassMat = this.grassMesh.material as THREE.MeshStandardMaterial;
      if (grassMat.map !== this.textures.grass) {
        grassMat.map = this.textures.grass;
        grassMat.color.setHex(0xffffff);
        grassMat.needsUpdate = true;
      }

      let targetStep = 0;
      for (let i = TRAILER_FORMATION_SEQUENCE.length - 1; i >= 0; i--) {
        if (t >= TRAILER_FORMATION_SEQUENCE[i].atSec) {
          targetStep = i;
          break;
        }
      }
      if (targetStep !== this.trailerFormationStep && this.trailerShowcaseCache) {
        this.trailerFormationStep = targetStep;
        this.syncHomeVillage(this.trailerShowcaseCache[targetStep]);
        if (targetStep > 0 && !fromSeek) {
          gameAudio.playBuild();
          this.spawnBurst(0, 2.2, 0, 0xfacc15, 18);
          this.spawnBurst(-8, 1.6, 5, 0x38bdf8, 10);
          this.spawnBurst(8, 1.6, -5, 0x4ade80, 10);
        }
      }
    } else {
      // Combat & Victory Acts 3 & 4
      this.homeGroup.visible = false;
      this.campTroopsGroup.visible = false;
      this.battleGroup.visible = true;
      this.projectileGroup.visible = true;
      this.deployZoneRing.visible = false;

      if (!this.trailerBattleReady) {
        this.trailerBattleReady = true;
        if (!this.trailerBattleTemplate) {
          this.trailerBattleTemplate = createTrailerBattleTarget();
        }
        this.loadEnemyPreview(this.trailerBattleTemplate);
        // Re-apply trailer camera immediately after loadEnemyPreview's resetCamera
        this.camera.position.set(pose.pos[0] * scale, pose.pos[1] * scale, pose.pos[2] * scale);
        this.camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
        this.battleTimeRemaining = 90;
        this.battleElapsed = 0;
        this.troopsDeployedCount = 0;
        this.battleEnded = false;
        this.trailerSpawnCursor = 0;

        // If user skipped straight into Act 3/4, fast-simulate prior waves briefly so combat is already raging
        if (fromSeek && t > TRAILER_BATTLE_START_SEC + 0.4) {
          while (
            this.trailerSpawnCursor < TRAILER_BATTLE_WAVES.length &&
            TRAILER_BATTLE_WAVES[this.trailerSpawnCursor].atSec <= t
          ) {
            const w = TRAILER_BATTLE_WAVES[this.trailerSpawnCursor++];
            this.spawnTrailerTroop(w.type, w.level, w.x, w.z);
          }
          const simSpan = Math.min(3.2, t - TRAILER_BATTLE_START_SEC);
          let rem = simSpan;
          while (rem > 0) {
            const s = Math.min(0.05, rem);
            this.stepBattle(s);
            rem -= s;
          }
        }
      }

      while (
        this.trailerSpawnCursor < TRAILER_BATTLE_WAVES.length &&
        t >= TRAILER_BATTLE_WAVES[this.trailerSpawnCursor].atSec
      ) {
        const w = TRAILER_BATTLE_WAVES[this.trailerSpawnCursor++];
        this.spawnTrailerTroop(w.type, w.level, w.x, w.z);
        if (!fromSeek) gameAudio.playDeploy();
      }
    }
  }

  private stepTrailer(dt: number): void {
    if (!this.trailerPaused) {
      // Allow gentle endless hero orbit once End Card settles at TRAILER_DURATION_SEC
      if (this.trailerElapsed < TRAILER_DURATION_SEC) {
        this.trailerElapsed = Math.min(TRAILER_DURATION_SEC, this.trailerElapsed + dt);
      } else {
        this.trailerElapsed += dt * 0.5;
      }
    }

    this.syncTrailerState(false);

    if (!this.trailerPaused) {
      if (this.trailerElapsed < TRAILER_BATTLE_START_SEC) {
        // Festive resource & tower sparkles in Acts 1 & 2
        this.trailerSparkTimer += dt;
        if (this.trailerSparkTimer >= 0.42) {
          this.trailerSparkTimer = 0;
          const visuals = Array.from(this.villageBuildings.values()).filter((v) => !v.data.upgradeEndTime && v.data.type !== 'wall');
          if (visuals.length > 0) {
            const pick = visuals[Math.floor((this.trailerElapsed * 7) % visuals.length)];
            const color =
              pick.data.type === 'elixir_collector' || pick.data.type === 'elixir_storage' || pick.data.type === 'wizard_tower'
                ? 0xe879f9
                : 0xfacc15;
            this.spawnBurst(pick.model.root.position.x, 2.5, pick.model.root.position.z, color, 8);
          }
        }
      } else {
        // Active battle physics (slow-motion during Victory Act 4!)
        const slowFactor = this.trailerElapsed >= TRAILER_VICTORY_START_SEC ? 0.45 : 1.0;
        let rem = dt * slowFactor;
        while (rem > 0) {
          const step = Math.min(0.05, rem);
          this.stepBattle(step);
          rem -= step;
        }
      }
    }

    const nowMs = performance.now();
    if (nowMs - this.trailerLastUiPush > 100) {
      this.trailerLastUiPush = nowMs;
      this.callbacks.onTrailerProgress?.(Math.min(TRAILER_DURATION_SEC, this.trailerElapsed), this.trailerPaused);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
    const dt = Math.min(this.mode === 'trailer' && this.isSoftwareGl ? 0.95 : 0.05, rawDt);
    this.lastFrameTime = now;
    this.elapsedClock += dt;

    // Cinematic camera flyover on Title screen or Trailer Mode
    if (this.mode === 'title') {
      this.titleAngle += dt * 0.14;
      this.camera.position.set(Math.cos(this.titleAngle) * 58, 40, Math.sin(this.titleAngle) * 58);
      this.camera.lookAt(0, 1.5, 0);
    } else if (this.mode === 'trailer') {
      this.stepTrailer(dt);
    } else {
      this.controls.update();
    }

    // Idle village animations + Builder NPC hammering active upgrades
    if (this.mode === 'title' || this.mode === 'home' || (this.mode === 'trailer' && this.homeGroup.visible)) {
      let activeUpgradePos: THREE.Vector3 | null = null;
      for (const vis of this.villageBuildings.values()) {
        if (vis.model.spinner) {
          if (vis.data.type === 'windmill') {
            vis.model.spinner.rotation.z -= dt * 1.45;
          } else if (vis.data.type === 'torch_pillar') {
            vis.model.spinner.rotation.y += dt * 3.8;
            const flick = 0.9 + Math.sin(this.elapsedClock * 11 + vis.data.gridX * 3) * 0.16;
            vis.model.spinner.scale.set(flick, flick * 1.12, flick);
          } else {
            vis.model.spinner.rotation.y += dt * 2.2;
            if (vis.data.type === 'elixir_collector' || vis.data.type === 'laboratory') {
              vis.model.spinner.position.y = (vis.data.type === 'laboratory' ? 3.25 : 2.65) + Math.sin(this.elapsedClock * 3) * 0.14;
            }
          }
        }
        if (vis.model.flag) {
          vis.model.flag.rotation.y = Math.sin(this.elapsedClock * 3.8 + vis.data.gridX) * 0.18;
        }
        if (vis.data.upgradeEndTime !== null && !activeUpgradePos) {
          activeUpgradePos = vis.model.root.position;
        }
      }
      if (this.builderJumpCooldown > 0) {
        this.builderJumpCooldown = Math.max(0, this.builderJumpCooldown - dt);
      }
      const prevBx = this.builderNpc.position.x;
      const prevBz = this.builderNpc.position.z;
      if (activeUpgradePos) {
        const tx = activeUpgradePos.x + 2.2;
        const tz = activeUpgradePos.z + 1.8;
        this.builderNpc.position.x = THREE.MathUtils.damp(this.builderNpc.position.x, tx, 2.5, dt);
        this.builderNpc.position.z = THREE.MathUtils.damp(this.builderNpc.position.z, tz, 2.5, dt);
        this.builderNpc.rotation.y = Math.atan2(activeUpgradePos.x - this.builderNpc.position.x, activeUpgradePos.z - this.builderNpc.position.z);
      } else {
        const px = Math.cos(this.elapsedClock * 0.4) * 5.2;
        const pz = Math.sin(this.elapsedClock * 0.4) * 5.2;
        this.builderNpc.position.x = THREE.MathUtils.damp(this.builderNpc.position.x, px, 2, dt);
        this.builderNpc.position.z = THREE.MathUtils.damp(this.builderNpc.position.z, pz, 2, dt);
        this.builderNpc.rotation.y = Math.atan2(px - prevBx, pz - prevBz) || this.builderNpc.rotation.y;
      }
      if (
        this.builderJumpTimer <= 0 &&
        this.builderJumpCooldown <= 0 &&
        this.villagerWallSet.has(worldToWallGridKey(this.builderNpc.position.x, this.builderNpc.position.z))
      ) {
        this.builderJumpTimer = 0.56;
        this.builderJumpCooldown = 0.65;
        this.spawnBurst(this.builderNpc.position.x, 0.2, this.builderNpc.position.z, 0xe7e5e4, 4);
      }
      if (this.builderJumpTimer > 0) {
        this.builderJumpTimer = Math.max(0, this.builderJumpTimer - dt);
        const p = 1 - this.builderJumpTimer / 0.56;
        this.builderNpc.position.y = 4 * 2.5 * p * (1 - p);
      } else {
        this.builderNpc.position.y = Math.abs(Math.sin(this.elapsedClock * (activeUpgradePos ? 8 : 6))) * 0.14;
      }

      // Lively villagers strolling between houses & vaulting smoothly over walls
      if (this.villagerStates.length > 0) {
        const events = stepVillagers(
          this.villagerStates,
          this.villagerWallSet,
          this.villagerWaypoints,
          dt,
          this.elapsedClock
        );
        if (!this.isMobile || events.length <= 2) {
          for (let i = 0; i < Math.min(events.length, 3); i++) {
            const ev = events[i];
            this.spawnBurst(ev.x, 0.18, ev.z, ev.type === 'takeoff' ? 0xf5f5f4 : 0xd6d3d1, 3);
          }
        }
        for (let i = 0; i < this.villagerStates.length; i++) {
          const st = this.villagerStates[i];
          const vis = this.villagerMeshes[i];
          if (!vis) continue;
          vis.root.position.set(st.x, 0, st.z);
          vis.body.position.y = st.y;
          vis.body.rotation.y = st.yaw;
          // Playful forward pitch when vaulting over a wall
          vis.body.rotation.x = st.isJumping ? Math.sin((st.jumpTimer / st.jumpDuration) * Math.PI) * 0.36 : 0;
          // Swing arms while strolling, raise arms when jumping over a wall or waving
          if (st.isJumping) {
            vis.leftArm.rotation.x = -2.2;
            vis.rightArm.rotation.x = -2.2;
          } else if (st.isPaused) {
            vis.leftArm.rotation.x = -1.1 + Math.sin(st.walkPhase * 1.6) * 0.55;
            vis.rightArm.rotation.x = -0.3;
          } else {
            const swing = Math.sin(st.walkPhase) * 0.65;
            vis.leftArm.rotation.x = swing;
            vis.rightArm.rotation.x = -swing;
          }
          // Shrink ground shadow disc during high wall vault for clear 3D depth
          const shadowScale = Math.max(0.45, 1 - st.y * 0.18);
          vis.shadow.scale.setScalar(shadowScale);
        }
      }

      // Gentle bob for camp troops
      this.campTroopsGroup.children.forEach((child, idx) => {
        child.rotation.y += Math.sin(this.elapsedClock * 1.4 + idx) * 0.005;
      });

      // Majestic Barbarian King patrol near Town Hall in home village
      const kx = Math.cos(this.elapsedClock * 0.32) * 3.6;
      const kz = 2.6 + Math.sin(this.elapsedClock * 0.32) * 2.2;
      this.kingNpc.position.x = THREE.MathUtils.damp(this.kingNpc.position.x, kx, 2, dt);
      this.kingNpc.position.z = THREE.MathUtils.damp(this.kingNpc.position.z, kz, 2, dt);
      this.kingNpc.position.y = Math.abs(Math.sin(this.elapsedClock * 5.2)) * 0.09;
      this.kingNpc.rotation.y = Math.atan2(kx - this.kingNpc.position.x, kz - this.kingNpc.position.z) || this.elapsedClock * 0.32;
    }

    if (this.mode === 'battle' || this.mode === 'defense') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      } else {
        this.stepBattle(dt);
      }
    }

    this.oceanSystem.update(dt, this.elapsedClock);
    if (this.quality !== 'low') {
      this.volumetricLight.update(this.elapsedClock);
    }

    // Subtle drifting sky clouds (paused on low quality to save per-frame GPU buffer uploads)
    if (this.cloudMesh && this.quality !== 'low') {
      for (let i = 0; i < this.cloudSpecs.length; i++) {
        const spec = this.cloudSpecs[i];
        spec.x += spec.speed * dt;
        if (spec.x > 160) spec.x = -160;
        _tmpQuat.identity();
        _tmpScale.set(spec.s * 1.9, spec.s * 0.55, spec.s * 1.15);
        _tmpMat.compose(_tmpVec.set(spec.x, spec.y, spec.z), _tmpQuat, _tmpScale);
        this.cloudMesh.setMatrixAt(i, _tmpMat);
      }
      this.cloudMesh.instanceMatrix.needsUpdate = true;
    }

    this.updateParticles(dt);

    // Subtle decaying trauma camera shake
    if (this.cameraTrauma > 0.001) {
      this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 1.9);
      const shake = this.cameraTrauma * this.cameraTrauma * 0.78;
      this.camera.position.x += (Math.random() - 0.5) * shake;
      this.camera.position.y += (Math.random() - 0.5) * shake;
    }

    this.renderFrame();
    this.renderFloatingTexts(dt);
    if (this.frameCaptureHook && this.mode === 'trailer') {
      this.frameCaptureHook(this.renderer.domElement, this.trailerElapsed);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.animFrameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.animFrameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          this.animFrameId = window.setTimeout(cb, 80);
        }
      };
      this.animFrameId = window.setTimeout(poll, 8);
      return;
    }
    this.animFrameId = requestAnimationFrame(() => {
      if (this.disposed) return;
      this.animFrameId = window.setTimeout(cb, 140);
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    clearTimeout(this.animFrameId);
    if (this.resizeObserver) this.resizeObserver.disconnect();
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.dispose();
    if (this.postPipeline) {
      this.postPipeline.dispose();
      this.postPipeline = null;
    }
    this.oceanSystem.dispose();
    this.volumetricLight.dispose();
    setBuildingPbrTextures(null);
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
    if (this.textCanvas && this.textCanvas.parentNode === this.container) {
      this.container.removeChild(this.textCanvas);
    }
  }
}
