import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArmyModal } from './components/ArmyModal';
import { ActiveBattleHud, DefenseHud, ScoutOverlay } from './components/BattleHud';
import { BattleResultModal } from './components/BattleResultModal';
import { BottomDock } from './components/BottomDock';
import { BuildingPanel } from './components/BuildingPanel';
import { DefenseLogModal, DefenseResultModal } from './components/DefenseModals';
import { CloudAccountInfo, SaveBackupModal } from './components/SaveBackupModal';
import { SettingsModal } from './components/SettingsModal';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import { TrailerOverlay, TrailerRecordingState } from './components/TrailerOverlay';
import { UpgradeTrackerModal } from './components/UpgradeTrackerModal';
import { WallConfigModal } from './components/WallConfigModal';
import { gameAudio } from './game/audio';
import {
  estimateVillageProgressScore,
  isCapacitorAndroidNative,
  isFreshStarterVillage,
  mirrorBackupToNativeStorage,
  readBackupFromNativeStorage,
} from './game/backup';
import { BUILDING_DEFS, TROOP_TYPES } from './game/catalog';
import {
  loadCloudVillage,
  saveCloudVillage,
  signInWithGoogleCloud,
  signOutCloud,
  subscribeCloudAuth,
} from './game/cloudSave';
import { getVillageUpgradeOverview } from './game/upgradeTracker';
import { TRAILER_DURATION_SEC } from './game/trailer';
import { TrailerVideoRecorder, triggerVideoDownload } from './game/trailerRecorder';
import { WallFormationId, applyWallFormation } from './game/wallLayouts';
import {
  AUTO_RAID_COOLDOWN_MS,
  applyBattleResult,
  applyDefenseResult,
  buildWallsAroundTownHall,
  buyBuilding,
  clearArmyCamp,
  collectAllResources,
  collectResource,
  createInitialVillage,
  finishBuildingUpgradeNow,
  generateEnemyRaidWave,
  getArmyCapacity,
  getBuilderStatus,
  getBuildingCount,
  getMaxAllowedCount,
  getStorageCapacity,
  getTownHallLevel,
  loadVillageFromStorage,
  pickNextOpponent,
  queueTroopTraining,
  quickFillArmyCamp,
  saveVillageToStorage,
  startBuildingUpgrade,
  startTroopUpgrade,
  tickVillage,
  upgradeAllWallsToMax,
} from './game/rules';
import { BattleHudSnapshot, VillageEngine } from './game/scene/VillageEngine';
import {
  BattleResult,
  BuildingType,
  DefenseLogEntry,
  EnemyVillageTemplate,
  GameMode,
  GameSettings,
  TroopType,
  VillageState,
} from './game/types';

function createInitialVillageSafe(): VillageState {
  const loaded = loadVillageFromStorage();
  if (loaded) {
    return tickVillage(loaded, Date.now()).state;
  }
  return createInitialVillage(Date.now());
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<VillageEngine | null>(null);

  const [village, setVillage] = useState<VillageState>(createInitialVillageSafe);
  const [mode, setMode] = useState<GameMode>(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1') {
      return 'home';
    }
    return 'title';
  });
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selectedBuildingId, setSelectedBuildingId] = useState<string | null>(null);
  const [movingBuildingId, setMovingBuildingId] = useState<string | null>(null);
  const [wallPaintMode, setWallPaintMode] = useState<boolean>(false);
  const [openModal, setOpenModal] = useState<'none' | 'shop' | 'army' | 'settings' | 'defense_log' | 'wall_config' | 'upgrades' | 'backup'>('none');
  const [isAndroidNative, setIsAndroidNative] = useState<boolean>(false);
  const [cloud, setCloud] = useState<CloudAccountInfo>({
    ready: false,
    uid: null,
    displayName: null,
    email: null,
    syncing: false,
    lastSyncedAt: null,
    cloudSnapshot: null,
  });
  const [enemy, setEnemy] = useState<EnemyVillageTemplate | null>(null);
  const [selectedDeployTroop, setSelectedDeployTroop] = useState<TroopType>('barbarian');
  const [deployingHero, setDeployingHero] = useState<boolean>(false);
  const [battleSnap, setBattleSnap] = useState<BattleHudSnapshot | null>(null);
  const [battleResult, setBattleResult] = useState<BattleResult | null>(null);
  const [defenseAttackerName, setDefenseAttackerName] = useState<string>('Goblin Raider');
  const [defenseResult, setDefenseResult] = useState<DefenseLogEntry | null>(null);
  const [incomingRaidSec, setIncomingRaidSec] = useState<number | null>(null);
  const [trailerElapsed, setTrailerElapsed] = useState<number>(0);
  const [trailerPaused, setTrailerPaused] = useState<boolean>(false);
  const [trailerOrigin, setTrailerOrigin] = useState<'title' | 'home'>('title');
  const [recordingState, setRecordingState] = useState<TrailerRecordingState>('idle');
  const canDownloadTrailer = useMemo(() => TrailerVideoRecorder.isSupported(), []);
  const recorderRef = useRef<TrailerVideoRecorder | null>(null);
  const recordedBlobRef = useRef<Blob | null>(null);
  const recordingDoneRef = useRef<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastWallErrorRef = useRef<number>(0);

  const showToast = (msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  };

  // Refs for stable callbacks passed into Three.js engine & debounced backup sync
  const stateRef = useRef(village);
  stateRef.current = village;
  const cloudRef = useRef(cloud);
  cloudRef.current = cloud;
  const dirtyBackupRef = useRef<boolean>(false);
  const lastNativeMirrorRef = useRef<number>(0);
  const lastCloudUploadRef = useRef<number>(0);

  const commitVillageState = (next: VillageState) => {
    stateRef.current = next;
    setVillage(next);
    saveVillageToStorage(next);
    dirtyBackupRef.current = true;
  };

  const persistVillage = (updater: (prev: VillageState) => VillageState) => {
    setVillage((prev) => {
      const next = updater(prev);
      stateRef.current = next;
      saveVillageToStorage(next);
      dirtyBackupRef.current = true;
      return next;
    });
  };

  // Keep body data-state in sync for accessibility & automated verification
  useEffect(() => {
    document.body.dataset.state = mode === 'home' ? 'playing' : mode;
  }, [mode]);

  // Mount Three.js engine ONCE
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new VillageEngine(el, {
      onSelectBuilding: (id) => {
        setSelectedBuildingId(id);
      },
      onMoveBuilding: (buildingId, gridX, gridZ) => {
        persistVillage((prev) => ({
          ...prev,
          buildings: prev.buildings.map((b) => (b.id === buildingId ? { ...b, gridX, gridZ } : b)),
        }));
        setMovingBuildingId(null);
        showToast('Bangunan berhasil dipindahkan');
      },
      onPaintWall: (gridX, gridZ) => {
        const res = buyBuilding(stateRef.current, 'wall', gridX, gridZ, Date.now());
        if (res.ok) {
          commitVillageState(res.state);
          gameAudio.playBuild();
          return true;
        }
        const now = Date.now();
        if (res.reason && now - lastWallErrorRef.current > 1200) {
          lastWallErrorRef.current = now;
          showToast(res.reason);
        }
        return false;
      },
      onCollectBuilding: (buildingId) => {
        const res = collectResource(stateRef.current, buildingId);
        if (res.amount > 0) {
          commitVillageState(res.state);
          if (res.resourceType === 'gold') gameAudio.playCollectGold();
          else gameAudio.playCollectElixir();
          showToast(`+${res.amount} ${res.resourceType === 'gold' ? 'Gold' : 'Elixir'}`);
        }
      },
      onDeployTroop: (troopType) => {
        persistVillage((prev) => ({
          ...prev,
          troops: {
            ...prev.troops,
            [troopType]: Math.max(0, (prev.troops[troopType] || 0) - 1),
          },
        }));
      },
      onBattleSnapshot: (snap) => {
        setBattleSnap(snap);
        if (snap.heroDeployed) setDeployingHero(false);
      },
      onBattleEnd: (result) => {
        setDeployingHero(false);
        setBattleResult(result);
        setMode('result');
        persistVillage((prev) => applyBattleResult(prev, result));
      },
      onDefenseEnd: (entry) => {
        setDefenseResult(entry);
        setMode('defense_result');
        persistVillage((prev) => applyDefenseResult(prev, entry));
      },
      onTrailerProgress: (elapsedSec, paused) => {
        setTrailerElapsed(elapsedSec);
        setTrailerPaused(paused);
      },
      onToast: (msg) => showToast(msg),
    });

    engineRef.current = engine;
    engine.setQuality(stateRef.current.settings.quality);
    engine.syncHomeVillage(stateRef.current);
    engine.setMode(mode);
    engine.start();

    return () => {
      engine.dispose();
      engineRef.current = null;
      gameAudio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync village updates to 3D scene (preserve trailer showcase when mode === 'trailer')
  useEffect(() => {
    if (mode !== 'trailer') {
      engineRef.current?.syncHomeVillage(village);
    }
    engineRef.current?.setQuality(village.settings.quality);
    gameAudio.setSettings(village.settings.musicEnabled, village.settings.sfxEnabled);
  }, [village, mode]);

  // Sync mode changes to 3D scene
  useEffect(() => {
    engineRef.current?.setMode(mode);
    if (mode !== 'home') {
      setWallPaintMode(false);
      engineRef.current?.setWallPaintMode(false);
    }
  }, [mode]);

  // Keyboard Enter/Space on Title Screen
  useEffect(() => {
    if (mode !== 'title') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        handleStartGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode]);

  // Restore village helper (from Cloud Save, Android Documents file, or backup code)
  const applyRestoredVillage = (restored: VillageState, sourceLabel: string) => {
    const ticked = tickVillage(restored, Date.now()).state;
    stateRef.current = ticked;
    setVillage(ticked);
    saveVillageToStorage(ticked);
    dirtyBackupRef.current = false;
    void mirrorBackupToNativeStorage(ticked);
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    engineRef.current?.syncHomeVillage(ticked);
    showToast(`Desa TH ${getTownHallLevel(ticked)} dipulihkan dari ${sourceLabel}!`);
  };

  // Boot check: detect Capacitor Android + auto-recover from native backup if localStorage was wiped
  useEffect(() => {
    let active = true;
    void isCapacitorAndroidNative().then(async (native) => {
      if (!active) return;
      setIsAndroidNative(native);
      if (native) {
        if (!loadVillageFromStorage()) {
          const recovered = await readBackupFromNativeStorage();
          if (active && recovered) {
            applyRestoredVillage(recovered, 'cadangan perangkat');
            return;
          }
        }
        void mirrorBackupToNativeStorage(stateRef.current);
      }
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to Firebase Cloud Auth & auto-restore / auto-sync on sign-in
  useEffect(() => {
    const unsubscribe = subscribeCloudAuth(async ({ ready, user }) => {
      if (!user) {
        setCloud({
          ready,
          uid: null,
          displayName: null,
          email: null,
          syncing: false,
          lastSyncedAt: null,
          cloudSnapshot: null,
        });
        return;
      }

      setCloud((prev) => ({
        ...prev,
        ready,
        uid: user.uid,
        displayName: user.displayName || 'Komandan',
        email: user.email,
        syncing: true,
      }));

      try {
        const snap = await loadCloudVillage(user.uid);
        if (snap) {
          const localVillage = stateRef.current;
          const localScore = estimateVillageProgressScore(localVillage);
          const cloudScore = estimateVillageProgressScore(snap.village);
          const shouldAutoRestore =
            isFreshStarterVillage(localVillage) || cloudScore > localScore + 200;

          if (shouldAutoRestore) {
            applyRestoredVillage(snap.village, 'Cloud Save');
          }
          setCloud({
            ready,
            uid: user.uid,
            displayName: user.displayName || snap.displayName,
            email: user.email,
            syncing: false,
            lastSyncedAt: snap.updatedAtMs,
            cloudSnapshot: snap,
          });
        } else {
          // First login with no cloud doc yet: upload current village if not empty
          const syncedAt = await saveCloudVillage(user.uid, user.displayName || 'Komandan', stateRef.current);
          lastCloudUploadRef.current = syncedAt;
          setCloud({
            ready,
            uid: user.uid,
            displayName: user.displayName || 'Komandan',
            email: user.email,
            syncing: false,
            lastSyncedAt: syncedAt,
            cloudSnapshot: {
              village: stateRef.current,
              townHallLevel: getTownHallLevel(stateRef.current),
              trophies: stateRef.current.trophies,
              updatedAtMs: syncedAt,
              displayName: user.displayName || 'Komandan',
            },
          });
        }
      } catch {
        setCloud((prev) => ({ ...prev, ready, syncing: false }));
      }
    });

    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced native Documents mirror & Cloud Save sync + lifecycle flush on app background
  useEffect(() => {
    const flushBackups = (forceCloud = false) => {
      const now = Date.now();
      if (dirtyBackupRef.current && now - lastNativeMirrorRef.current >= 4000) {
        lastNativeMirrorRef.current = now;
        void mirrorBackupToNativeStorage(stateRef.current);
      }
      const c = cloudRef.current;
      if (
        c.uid &&
        !c.syncing &&
        dirtyBackupRef.current &&
        (forceCloud || now - lastCloudUploadRef.current >= 15_000)
      ) {
        lastCloudUploadRef.current = now;
        dirtyBackupRef.current = false;
        const snapshotVillage = stateRef.current;
        void saveCloudVillage(c.uid, c.displayName || 'Komandan', snapshotVillage)
          .then((syncedAt) => {
            setCloud((prev) =>
              prev.uid === c.uid
                ? {
                    ...prev,
                    lastSyncedAt: syncedAt,
                    cloudSnapshot: {
                      village: snapshotVillage,
                      townHallLevel: getTownHallLevel(snapshotVillage),
                      trophies: snapshotVillage.trophies,
                      updatedAtMs: syncedAt,
                      displayName: prev.displayName || 'Komandan',
                    },
                  }
                : prev
            );
          })
          .catch(() => {
            dirtyBackupRef.current = true;
          });
      }
    };

    const syncTimer = window.setInterval(() => flushBackups(false), 5000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flushBackups(true);
        void mirrorBackupToNativeStorage(stateRef.current);
      }
    };
    const onPageHide = () => {
      flushBackups(true);
      void mirrorBackupToNativeStorage(stateRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, []);

  // 1-second simulation ticker for upgrades, resource production, barracks training & lab research
  useEffect(() => {
    const id = window.setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      setVillage((prev) => {
        const res = tickVillage(prev, t);
        if (res.state !== prev) {
          stateRef.current = res.state;
          saveVillageToStorage(res.state);
          if (res.completedUpgrades.length > 0) {
            dirtyBackupRef.current = true;
            gameAudio.playUpgradeComplete();
            showToast('Upgrade bangunan selesai!');
          }
          if (res.labFinished) {
            dirtyBackupRef.current = true;
            gameAudio.playUpgradeComplete();
            showToast(`Riset ${res.labFinished} selesai!`);
          }
          if (res.wallsAutoUpgraded > 0) {
            dirtyBackupRef.current = true;
            gameAudio.playUpgradeComplete();
            showToast(`${res.wallsAutoUpgraded} pagar otomatis naik level!`);
          }
          return res.state;
        }
        return prev;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Automatic bot raid trigger when scheduled raid countdown expires while idle on Home Village
  useEffect(() => {
    const canRaidNow =
      mode === 'home' &&
      openModal === 'none' &&
      !wallPaintMode &&
      !movingBuildingId &&
      village.autoRaidEnabled;

    if (!canRaidNow) {
      if (incomingRaidSec !== null) setIncomingRaidSec(null);
      return;
    }

    if (nowMs >= village.nextRaidAt) {
      if (incomingRaidSec === null) {
        setIncomingRaidSec(4);
      } else if (incomingRaidSec > 1) {
        setIncomingRaidSec(incomingRaidSec - 1);
      } else {
        setIncomingRaidSec(null);
        handleStartDefenseRaid();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nowMs, mode, openModal, wallPaintMode, movingBuildingId, village.autoRaidEnabled, village.nextRaidAt]);

  const handleStartGame = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    setMode('home');
  };

  const handleOpenTrailer = (origin: 'title' | 'home') => {
    gameAudio.unlock();
    gameAudio.playClick();
    setTrailerOrigin(origin);
    setOpenModal('none');
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    setTrailerElapsed(0);
    setTrailerPaused(false);
    setMode('trailer');
    engineRef.current?.startTrailer();
  };

  const handleCancelTrailerRecording = () => {
    engineRef.current?.setFrameCaptureHook(null);
    recorderRef.current?.cancel();
    recorderRef.current = null;
    recordingDoneRef.current = false;
    setRecordingState(recordedBlobRef.current ? 'ready' : 'idle');
  };

  const handleDownloadTrailerVideo = () => {
    if (recordedBlobRef.current && recordingState === 'ready') {
      triggerVideoDownload(recordedBlobRef.current);
      showToast('Video trailer diunduh (kingdom-clash-trailer.webm)');
      return;
    }
    if (!TrailerVideoRecorder.isSupported() || !engineRef.current) {
      showToast('Browser ini belum mendukung perekaman video WebM');
      return;
    }
    try {
      gameAudio.unlock();
      gameAudio.playClick();
      const useFastRes = engineRef.current.isSoftwareRenderer() || village.settings.quality === 'low';
      const recWidth = useFastRes ? 854 : 1280;
      const recHeight = useFastRes ? 480 : 720;
      const rec = new TrailerVideoRecorder(recWidth, recHeight);
      const audioStream =
        village.settings.musicEnabled || village.settings.sfxEnabled ? gameAudio.getAudioStream() : null;
      rec.start(audioStream);
      recorderRef.current = rec;
      recordingDoneRef.current = false;
      setRecordingState('recording');
      setTrailerElapsed(0);
      setTrailerPaused(false);
      engineRef.current.setTrailerPaused(false);
      engineRef.current.seekTrailer(0);
      engineRef.current.setFrameCaptureHook((canvas, elapsed) => {
        rec.renderFrame(canvas, elapsed);
        if (!recordingDoneRef.current && elapsed >= TRAILER_DURATION_SEC) {
          recordingDoneRef.current = true;
          engineRef.current?.setFrameCaptureHook(null);
          setRecordingState('saving');
          rec.stop().then((blob) => {
            recorderRef.current = null;
            if (blob.size > 0) {
              recordedBlobRef.current = blob;
              triggerVideoDownload(blob);
              setRecordingState('ready');
              showToast('Trailer berhasil diunduh (kingdom-clash-trailer.webm)!');
            } else {
              setRecordingState('idle');
              showToast('Gagal menyimpan video trailer');
            }
          });
        }
      });
      showToast('Merekam trailer 60 detik untuk diunduh...');
    } catch {
      handleCancelTrailerRecording();
      showToast('Tidak dapat memulai perekaman video trailer');
    }
  };

  const handleExitTrailer = (targetMode: 'title' | 'home') => {
    gameAudio.playClick();
    if (recordingState === 'recording') {
      handleCancelTrailerRecording();
    }
    engineRef.current?.stopTrailer(stateRef.current);
    setMode(targetMode);
  };

  const handleCollectAll = () => {
    const res = collectAllResources(stateRef.current);
    if (res.gold > 0 || res.elixir > 0) {
      commitVillageState(res.state);
      if (res.gold > 0) gameAudio.playCollectGold();
      else gameAudio.playCollectElixir();
      showToast(`Terkumpul +${res.gold} Gold · +${res.elixir} Elixir`);
    } else {
      showToast('Gudang penuh atau belum ada hasil');
    }
  };

  const handleCollectOne = (id: string) => {
    const res = collectResource(stateRef.current, id);
    if (res.amount > 0) {
      commitVillageState(res.state);
      if (res.resourceType === 'gold') gameAudio.playCollectGold();
      else gameAudio.playCollectElixir();
      showToast(`+${res.amount} ${res.resourceType === 'gold' ? 'Gold' : 'Elixir'}`);
    }
  };

  const handleToggleWallPaint = (active: boolean) => {
    gameAudio.playClick();
    setOpenModal('none');
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(active);
    engineRef.current?.setWallPaintMode(active);
    if (active) {
      showToast('Ketuk atau seret di rumput untuk memasang pagar');
    }
  };

  const handleAutoWallRing = () => {
    const res = buildWallsAroundTownHall(stateRef.current, Date.now());
    if (res.placed > 0) {
      commitVillageState(res.state);
      gameAudio.playBuild();
      setOpenModal('none');
      showToast(`${res.placed} pagar dipasang mengelilingi Town Hall!`);
    } else {
      showToast(res.reason || 'Tidak bisa memasang pagar keliling TH');
    }
  };

  const handleUpgradeAllWalls = () => {
    const res = upgradeAllWallsToMax(stateRef.current);
    if (res.upgraded > 0) {
      commitVillageState(res.state);
      gameAudio.playUpgradeComplete();
      showToast(`${res.upgraded} pagar otomatis naik (maks Lv.${res.maxReachedLevel}, -${res.spentGold} Gold)!`);
    } else {
      showToast(res.reason || 'Tidak ada pagar yang bisa di-upgrade');
    }
  };

  const handleToggleAutoUpgradeWalls = () => {
    gameAudio.playClick();
    const nextEnabled = !stateRef.current.settings.autoUpgradeWalls;
    let nextState: VillageState = {
      ...stateRef.current,
      settings: {
        ...stateRef.current.settings,
        autoUpgradeWalls: nextEnabled,
      },
    };
    let upgradedNow = 0;
    let spentNow = 0;
    if (nextEnabled) {
      const autoRes = upgradeAllWallsToMax(nextState);
      if (autoRes.upgraded > 0) {
        nextState = autoRes.state;
        upgradedNow = autoRes.upgraded;
        spentNow = autoRes.spentGold;
      }
    }
    commitVillageState(nextState);
    if (upgradedNow > 0) {
      gameAudio.playUpgradeComplete();
      showToast(`Auto-Upgrade Pagar AKTIF! ${upgradedNow} pagar langsung naik (-${spentNow} Gold)`);
    } else {
      showToast(nextEnabled ? 'Auto-Upgrade Pagar AKTIF (otomatis upgrade saat Gold cukup)' : 'Auto-Upgrade Pagar NONAKTIF');
    }
  };

  const handleToggleAutoRaid = () => {
    gameAudio.playClick();
    persistVillage((prev) => {
      const next = !prev.autoRaidEnabled;
      return {
        ...prev,
        autoRaidEnabled: next,
        nextRaidAt: next ? Math.max(prev.nextRaidAt, Date.now() + AUTO_RAID_COOLDOWN_MS) : prev.nextRaidAt,
      };
    });
  };

  const handleOpenWallConfig = () => {
    gameAudio.playClick();
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    setSelectedBuildingId(null);
    engineRef.current?.setSelectedBuilding(null);
    setMovingBuildingId(null);
    setOpenModal('wall_config');
  };

  const handleApplyWallFormation = (
    formationId: WallFormationId,
    buyMissing: boolean,
    rearrangeBuildings = true
  ) => {
    const res = applyWallFormation(stateRef.current, formationId, buyMissing, Date.now(), rearrangeBuildings);
    commitVillageState(res.state);
    setOpenModal('none');
    gameAudio.playBuild();
    const parts: string[] = [];
    if (res.buildingsMoved > 0) parts.push(`${res.buildingsMoved} bangunan ditata`);
    if (res.rearranged > 0) parts.push(`${res.rearranged} pagar`);
    if (res.bought > 0) parts.push(`+${res.bought} baru (-${res.spentGold} Gold)`);
    showToast(`Formasi ${res.formationName}: ${parts.join(', ') || 'siap'}`);
  };

  const handleBuyBuilding = (type: BuildingType) => {
    if (type === 'wall') {
      handleToggleWallPaint(true);
      return;
    }
    const res = buyBuilding(stateRef.current, type, undefined, undefined, Date.now());
    if (res.ok) {
      commitVillageState(res.state);
      gameAudio.playBuild();
      setOpenModal('none');
      if (res.createdId) {
        setSelectedBuildingId(res.createdId);
        engineRef.current?.setSelectedBuilding(res.createdId);
      }
      showToast(`${BUILDING_DEFS[type].name} dibangun!`);
    } else {
      showToast(res.reason || 'Tidak bisa membeli bangunan');
    }
  };

  const handleUpgradeBuilding = (id: string) => {
    persistVillage((prev) => startBuildingUpgrade(prev, id, Date.now()));
    gameAudio.playBuild();
    showToast('Upgrade dimulai!');
  };

  const handleFinishUpgradeNow = (id: string) => {
    persistVillage((prev) => finishBuildingUpgradeNow(prev, id));
    gameAudio.playUpgradeComplete();
    showToast('Bangunan selesai di-upgrade!');
  };

  const handleMoveStart = (id: string) => {
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    setMovingBuildingId(id);
    engineRef.current?.setMoveMode(id);
  };

  const handleCancelMove = () => {
    setMovingBuildingId(null);
    engineRef.current?.setMoveMode(null);
  };

  const handleTrainTroop = (type: TroopType) => {
    const res = queueTroopTraining(stateRef.current, type, Date.now());
    if (res.ok) {
      commitVillageState(res.state);
      gameAudio.playClick();
    } else {
      showToast(res.reason || 'Tidak bisa melatih pasukan');
    }
  };

  const handleFinishTrainingQueue = () => {
    persistVillage((prev) => {
      if (prev.trainingQueue.length === 0) return prev;
      const nextTroops = { ...prev.troops };
      for (const q of prev.trainingQueue) {
        nextTroops[q.troopType] = (nextTroops[q.troopType] || 0) + 1;
      }
      return { ...prev, troops: nextTroops, trainingQueue: [] };
    });
    gameAudio.playUpgradeComplete();
    showToast('Semua pasukan siap di Army Camp!');
  };

  const handleQuickFillArmy = () => {
    const res = quickFillArmyCamp(stateRef.current, true, Date.now());
    if (res.ok) {
      commitVillageState(res.state);
      gameAudio.playUpgradeComplete();
      showToast(`Latih cepat: +${res.added} pasukan siap tempur (Gratis 0 Elixir)!`);
    } else {
      showToast(res.reason || 'Army Camp sudah penuh');
    }
  };

  const handleClearArmyCamp = () => {
    const res = clearArmyCamp(stateRef.current);
    commitVillageState(res.state);
    gameAudio.playClick();
    showToast(res.cleared > 0 ? `${res.cleared} pasukan dikosongkan dari Army Camp` : 'Army Camp sudah kosong');
  };

  const handleUpgradeTroop = (type: TroopType) => {
    const res = startTroopUpgrade(stateRef.current, type, Date.now());
    if (res.ok) {
      commitVillageState(res.state);
      gameAudio.playBuild();
      showToast(`Riset ${type} dimulai!`);
    } else {
      showToast(res.reason || 'Tidak bisa meriset pasukan');
    }
  };

  const handleStartScout = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    setOpenModal('none');
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    const th = getTownHallLevel(village);
    const target = pickNextOpponent(th, enemy?.id ?? null);
    setEnemy(target);
    setMode('scouting');
    engineRef.current?.loadEnemyPreview(target);
  };

  const handleNextOpponent = () => {
    gameAudio.playClick();
    const th = getTownHallLevel(village);
    const target = pickNextOpponent(th, enemy?.id ?? null);
    setEnemy(target);
    engineRef.current?.loadEnemyPreview(target);
  };

  const handleStartBattle = () => {
    if (!enemy) return;
    const firstAvailable = TROOP_TYPES.find((t) => (village.troops[t] || 0) > 0) || 'barbarian';
    setSelectedDeployTroop(firstAvailable);
    setDeployingHero(false);
    setBattleResult(null);
    setMode('battle');
    engineRef.current?.startBattle(enemy, village.troops, village.troopLevels, firstAvailable);
  };

  const handleStartDefenseRaid = () => {
    gameAudio.unlock();
    gameAudio.playClick();
    setOpenModal('none');
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    const current = stateRef.current;
    const wave = generateEnemyRaidWave(getTownHallLevel(current));
    setDefenseAttackerName(wave.attackerName);
    setDefenseResult(null);
    setMode('defense');
    engineRef.current?.startDefenseRaid(current, wave.attackerName, wave.troops);
    showToast(`${wave.attackerName} sedang menyerang desamu!`);
  };

  const handleSelectDeployTroop = (t: TroopType) => {
    setSelectedDeployTroop(t);
    setDeployingHero(false);
    engineRef.current?.setDeployingHero(false);
    engineRef.current?.setSelectedDeployTroop(t);
  };

  const handleToggleDeployHero = () => {
    const next = !deployingHero;
    setDeployingHero(next);
    engineRef.current?.setDeployingHero(next);
    if (next) {
      gameAudio.playClick();
      showToast('Ketuk rumput untuk menurunkan Barbarian King');
    }
  };

  const handleActivateHeroSkill = () => {
    engineRef.current?.activateHeroSkill();
  };

  const handleReturnHome = () => {
    gameAudio.playClick();
    setBattleResult(null);
    setDefenseResult(null);
    setBattleSnap(null);
    setMode('home');
    engineRef.current?.syncHomeVillage(stateRef.current);
  };

  const handleToggleMute = () => {
    persistVillage((prev) => {
      const nextMute = prev.settings.musicEnabled || prev.settings.sfxEnabled;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          musicEnabled: !nextMute,
          sfxEnabled: !nextMute,
        },
      };
    });
  };

  const handleChangeSettings = (nextSettings: GameSettings) => {
    persistVillage((prev) => ({ ...prev, settings: nextSettings }));
  };

  const handleResetVillage = () => {
    const fresh = createInitialVillage(Date.now());
    commitVillageState(fresh);
    setSelectedBuildingId(null);
    setMovingBuildingId(null);
    setWallPaintMode(false);
    engineRef.current?.setWallPaintMode(false);
    setOpenModal('none');
    engineRef.current?.syncHomeVillage(fresh);
    showToast('Desa direset ke awal');
  };

  // Derived HUD numbers
  const thLevel = useMemo(() => getTownHallLevel(village), [village]);
  const storageCap = useMemo(() => getStorageCapacity(village), [village]);
  const builders = useMemo(() => getBuilderStatus(village), [village]);
  const armyCap = useMemo(() => getArmyCapacity(village), [village]);
  const wallsOwned = useMemo(() => getBuildingCount(village, 'wall'), [village]);
  const wallsMax = useMemo(() => getMaxAllowedCount('wall', thLevel), [thLevel]);
  const armyCount = useMemo(
    () => TROOP_TYPES.reduce((s, t) => s + (village.troops[t] || 0), 0),
    [village]
  );
  const armyHousing = useMemo(
    () =>
      TROOP_TYPES.reduce(
        (s, t) =>
          s +
          (village.troops[t] || 0) *
            (t === 'giant' || t === 'balloon' ? 5 : t === 'wizard' ? 4 : t === 'healer' ? 8 : t === 'dragon' ? 12 : 1),
        0
      ),
    [village]
  );
  const collectibleTotal = useMemo(
    () =>
      village.buildings.reduce(
        (sum, b) => sum + (b.type === 'gold_mine' || b.type === 'elixir_collector' ? Math.floor(b.storedResource) : 0),
        0
      ),
    [village]
  );
  const selectedBuilding = useMemo(
    () => (selectedBuildingId ? village.buildings.find((b) => b.id === selectedBuildingId) ?? null : null),
    [selectedBuildingId, village]
  );
  const upgradeOverview = useMemo(() => getVillageUpgradeOverview(village), [village]);

  const handleFocusBuilding = (buildingId: string) => {
    gameAudio.playClick();
    setOpenModal('none');
    setSelectedBuildingId(buildingId);
    engineRef.current?.focusBuilding(buildingId);
  };

  const raidRemainingSec = Math.max(0, Math.ceil((village.nextRaidAt - nowMs) / 1000));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#8ed6f8]">
      {/* Isolated Full-Viewport WebGL Mount */}
      <div ref={mountRef} data-testid="game-canvas-container" className="fixed inset-0 z-0" />

      {/* Title Screen */}
      {mode === 'title' && (
        <TitleScreen
          onStart={handleStartGame}
          onWatchTrailer={() => handleOpenTrailer('title')}
          onOpenBackup={() => setOpenModal('backup')}
          cloudConnected={Boolean(cloud.uid)}
          isAndroidNative={isAndroidNative}
        />
      )}

      {/* Cinematic 3D Trailer Mode */}
      {mode === 'trailer' && (
        <TrailerOverlay
          elapsedSec={trailerElapsed}
          paused={trailerPaused}
          muted={!village.settings.musicEnabled && !village.settings.sfxEnabled}
          recordingState={recordingState}
          canDownload={canDownloadTrailer}
          onTogglePause={() => {
            if (recordingState === 'recording') return;
            const next = !trailerPaused;
            setTrailerPaused(next);
            engineRef.current?.setTrailerPaused(next);
          }}
          onSeek={(sec) => {
            if (recordingState === 'recording') return;
            setTrailerElapsed(sec);
            engineRef.current?.seekTrailer(sec);
          }}
          onRestart={() => {
            if (recordingState === 'recording') return;
            setTrailerElapsed(0);
            setTrailerPaused(false);
            engineRef.current?.setTrailerPaused(false);
            engineRef.current?.seekTrailer(0);
          }}
          onToggleMute={handleToggleMute}
          onDownloadVideo={handleDownloadTrailerVideo}
          onCancelDownload={() => {
            handleCancelTrailerRecording();
            showToast('Perekaman trailer dibatalkan');
          }}
          onPlayNow={() => handleExitTrailer('home')}
          onClose={() => handleExitTrailer(trailerOrigin)}
        />
      )}

      {/* Home Village HUD */}
      {mode === 'home' && (
        <>
          <TopHud
            gold={village.gold}
            maxGold={storageCap.gold}
            elixir={village.elixir}
            maxElixir={storageCap.elixir}
            trophies={village.trophies}
            thLevel={thLevel}
            buildersAvailable={builders.available}
            buildersTotal={builders.total}
            pendingUpgradeCount={upgradeOverview.pendingBadgeCount}
            collectibleTotal={collectibleTotal}
            muted={!village.settings.musicEnabled && !village.settings.sfxEnabled}
            autoRaidEnabled={village.autoRaidEnabled}
            raidRemainingSec={raidRemainingSec}
            onCollectAll={handleCollectAll}
            onOpenUpgrades={() => {
              gameAudio.playClick();
              setOpenModal('upgrades');
            }}
            onOpenDefense={() => {
              gameAudio.playClick();
              setOpenModal('defense_log');
            }}
            onToggleMute={handleToggleMute}
            onOpenSettings={() => setOpenModal('settings')}
          />

          {incomingRaidSec !== null && (
            <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
              <div className="game-panel-warm border border-rose-400/60 rounded-2xl px-4 py-2 flex items-center gap-3 shadow-xl">
                <span className="text-xs sm:text-sm font-extrabold text-rose-200 animate-pulse">
                  Pasukan musuh menyerbu desa dalam {incomingRaidSec}d!
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setIncomingRaidSec(null);
                    persistVillage((prev) => ({ ...prev, nextRaidAt: Date.now() + AUTO_RAID_COOLDOWN_MS }));
                  }}
                  className="game-btn-stone px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer"
                >
                  Tunda
                </button>
              </div>
            </div>
          )}

          {selectedBuilding && !movingBuildingId && !wallPaintMode && openModal === 'none' && (
            <BuildingPanel
              building={selectedBuilding}
              village={village}
              nowMs={nowMs}
              onUpgrade={handleUpgradeBuilding}
              onFinishNow={handleFinishUpgradeNow}
              onMove={handleMoveStart}
              onCollect={handleCollectOne}
              onOpenArmy={() => setOpenModal('army')}
              onUpgradeAllWalls={handleUpgradeAllWalls}
              onToggleAutoUpgradeWalls={handleToggleAutoUpgradeWalls}
              onStartWallPaint={() => handleToggleWallPaint(true)}
              onOpenWallConfig={handleOpenWallConfig}
              onClose={() => {
                setSelectedBuildingId(null);
                engineRef.current?.setSelectedBuilding(null);
              }}
            />
          )}

          <BottomDock
            armyCount={armyHousing}
            armyCap={armyCap}
            onOpenShop={() => {
              gameAudio.playClick();
              setOpenModal('shop');
            }}
            onOpenArmy={() => {
              gameAudio.playClick();
              setOpenModal('army');
            }}
            onStartScout={handleStartScout}
            movingBuilding={movingBuildingId !== null}
            onCancelMove={handleCancelMove}
            wallPaintMode={wallPaintMode}
            wallsOwned={wallsOwned}
            wallsMax={wallsMax}
            wallCost={BUILDING_DEFS.wall.baseCost}
            onAutoWallRing={handleAutoWallRing}
            onOpenWallConfig={handleOpenWallConfig}
            onExitWallPaint={() => handleToggleWallPaint(false)}
          />
        </>
      )}

      {/* Scouting Enemy Village */}
      {mode === 'scouting' && enemy && (
        <ScoutOverlay
          enemy={enemy}
          armyCount={armyCount}
          onNext={handleNextOpponent}
          onAttack={handleStartBattle}
          onHome={handleReturnHome}
        />
      )}

      {/* Active Battle */}
      {mode === 'battle' && enemy && battleSnap && (
        <ActiveBattleHud
          enemy={enemy}
          snap={battleSnap}
          selectedTroop={selectedDeployTroop}
          deployingHero={deployingHero}
          onSelectTroop={handleSelectDeployTroop}
          onToggleDeployHero={handleToggleDeployHero}
          onActivateHeroSkill={handleActivateHeroSkill}
          onEndBattle={() => engineRef.current?.forceEndBattle()}
        />
      )}

      {/* Active Defense Raid */}
      {mode === 'defense' && battleSnap && (
        <DefenseHud
          attackerName={defenseAttackerName}
          snap={battleSnap}
          onEndRaid={() => engineRef.current?.forceEndBattle()}
        />
      )}

      {/* Battle Result Modal */}
      {mode === 'result' && battleResult && (
        <BattleResultModal result={battleResult} onReturnHome={handleReturnHome} />
      )}

      {/* Defense Result Modal */}
      {mode === 'defense_result' && defenseResult && (
        <DefenseResultModal entry={defenseResult} onReturnHome={handleReturnHome} />
      )}

      {/* Modals */}
      {openModal === 'shop' && (
        <ShopModal
          village={village}
          onBuy={handleBuyBuilding}
          onStartWallPaint={() => handleToggleWallPaint(true)}
          onAutoWallRing={handleAutoWallRing}
          onOpenWallConfig={handleOpenWallConfig}
          onUpgradeAllWalls={handleUpgradeAllWalls}
          onToggleAutoUpgradeWalls={handleToggleAutoUpgradeWalls}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'wall_config' && (
        <WallConfigModal
          village={village}
          onApply={handleApplyWallFormation}
          onUpgradeAllWalls={handleUpgradeAllWalls}
          onToggleAutoUpgradeWalls={handleToggleAutoUpgradeWalls}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'army' && (
        <ArmyModal
          village={village}
          nowMs={nowMs}
          onTrain={handleTrainTroop}
          onFinishQueue={handleFinishTrainingQueue}
          onUpgradeTroop={handleUpgradeTroop}
          onQuickFill={handleQuickFillArmy}
          onClearArmy={handleClearArmyCamp}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'defense_log' && (
        <DefenseLogModal
          log={village.defenseLog || []}
          autoRaidEnabled={village.autoRaidEnabled}
          raidRemainingSec={raidRemainingSec}
          onToggleAutoRaid={handleToggleAutoRaid}
          onStartRaid={handleStartDefenseRaid}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'upgrades' && (
        <UpgradeTrackerModal
          overview={upgradeOverview}
          gold={village.gold}
          elixir={village.elixir}
          nowMs={nowMs}
          onUpgrade={handleUpgradeBuilding}
          onFinishNow={handleFinishUpgradeNow}
          onUpgradeAllWalls={handleUpgradeAllWalls}
          onFocusBuilding={handleFocusBuilding}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'settings' && (
        <SettingsModal
          settings={village.settings}
          cloudConnected={Boolean(cloud.uid)}
          onChange={handleChangeSettings}
          onOpenBackup={() => setOpenModal('backup')}
          onOpenTrailer={() => handleOpenTrailer('home')}
          onResetVillage={handleResetVillage}
          onClose={() => setOpenModal('none')}
        />
      )}

      {openModal === 'backup' && (
        <SaveBackupModal
          village={village}
          cloud={cloud}
          isAndroidNative={isAndroidNative}
          onCloudSignIn={async () => {
            try {
              await signInWithGoogleCloud();
              showToast('Berhasil terhubung ke Google Cloud Save!');
            } catch {
              showToast('Login Google dibatalkan atau membutuhkan koneksi internet');
            }
          }}
          onCloudSignOut={async () => {
            await signOutCloud();
            showToast('Keluar dari akun Cloud Save');
          }}
          onCloudUploadNow={async () => {
            if (!cloud.uid) return;
            setCloud((prev) => ({ ...prev, syncing: true }));
            try {
              const snapshotVillage = stateRef.current;
              const syncedAt = await saveCloudVillage(cloud.uid, cloud.displayName || 'Komandan', snapshotVillage);
              lastCloudUploadRef.current = syncedAt;
              dirtyBackupRef.current = false;
              setCloud((prev) => ({
                ...prev,
                syncing: false,
                lastSyncedAt: syncedAt,
                cloudSnapshot: {
                  village: snapshotVillage,
                  townHallLevel: getTownHallLevel(snapshotVillage),
                  trophies: snapshotVillage.trophies,
                  updatedAtMs: syncedAt,
                  displayName: prev.displayName || 'Komandan',
                },
              }));
              showToast('Progres desa berhasil disimpan ke Cloud!');
            } catch {
              setCloud((prev) => ({ ...prev, syncing: false }));
              showToast('Gagal menyimpan ke Cloud, coba lagi nanti');
            }
          }}
          onCloudRestoreNow={async () => {
            if (!cloud.uid) return;
            setCloud((prev) => ({ ...prev, syncing: true }));
            try {
              const snap = await loadCloudVillage(cloud.uid);
              setCloud((prev) => ({
                ...prev,
                syncing: false,
                cloudSnapshot: snap,
                lastSyncedAt: snap?.updatedAtMs ?? prev.lastSyncedAt,
              }));
              if (snap) {
                applyRestoredVillage(snap.village, 'Cloud Save');
                setOpenModal('none');
              } else {
                showToast('Data Cloud belum tersedia');
              }
            } catch {
              setCloud((prev) => ({ ...prev, syncing: false }));
              showToast('Gagal memuat data dari Cloud');
            }
          }}
          onRestoreVillage={applyRestoredVillage}
          onNotify={showToast}
          onClose={() => setOpenModal('none')}
        />
      )}

      {/* Subtle Transient Toast */}
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <div className="game-panel rounded-xl px-4 py-2 text-xs sm:text-sm font-bold text-amber-200 shadow-lg">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
