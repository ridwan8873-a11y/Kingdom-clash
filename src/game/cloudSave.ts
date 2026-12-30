import { Capacitor } from '@capacitor/core';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { sanitizeVillageState } from './backup';
import { getTownHallLevel } from './rules';
import { VillageState } from './types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface CloudSaveSnapshot {
  village: VillageState;
  townHallLevel: number;
  trophies: number;
  updatedAtMs: number;
  displayName: string;
}

const knownExistingCloudDocs = new Set<string>();

function buildFirestoreVillageFields(state: VillageState, uid: string, displayName: string) {
  const clean = sanitizeVillageState(state) ?? state;
  const thLevel = Math.max(1, Math.min(10, Math.round(getTownHallLevel(clean))));

  return {
    ownerId: uid,
    displayName: (displayName || 'Komandan').slice(0, 80),
    townHallLevel: thLevel,
    version: Math.max(1, Math.min(100, Math.round(clean.version || 1))),
    gridSize: Math.max(24, Math.min(44, Math.round(clean.gridSize || 44))),
    gold: Math.max(0, Math.min(100_000_000, Math.round(clean.gold))),
    elixir: Math.max(0, Math.min(100_000_000, Math.round(clean.elixir))),
    trophies: Math.max(0, Math.min(100_000, Math.round(clean.trophies))),
    totalWins: Math.max(0, Math.min(1_000_000, Math.round(clean.totalWins))),
    totalStars: Math.max(0, Math.min(1_000_000, Math.round(clean.totalStars))),
    buildings: clean.buildings.slice(0, 500).map((b) => ({
      id: b.id,
      type: b.type,
      level: Math.round(b.level),
      gridX: Math.round(b.gridX),
      gridZ: Math.round(b.gridZ),
      upgradeEndTime: b.upgradeEndTime !== null ? Math.round(b.upgradeEndTime) : null,
      upgradeTargetLevel: b.upgradeTargetLevel !== null ? Math.round(b.upgradeTargetLevel) : null,
      storedResource: Math.round(b.storedResource),
      lastCollectTime: Math.round(b.lastCollectTime),
    })),
    troops: { ...clean.troops },
    troopLevels: { ...clean.troopLevels },
    trainingQueue: clean.trainingQueue.slice(0, 150).map((q) => ({
      id: q.id,
      troopType: q.troopType,
      finishTime: Math.round(q.finishTime),
      durationSec: Math.round(q.durationSec),
    })),
    labUpgrade: clean.labUpgrade
      ? {
          troopType: clean.labUpgrade.troopType,
          targetLevel: Math.round(clean.labUpgrade.targetLevel),
          endTime: Math.round(clean.labUpgrade.endTime),
        }
      : null,
    lastSavedAt: Math.max(0, Math.round(clean.lastSavedAt || Date.now())),
    defenseLog: clean.defenseLog.slice(0, 12).map((d) => ({
      id: d.id,
      attackerName: String(d.attackerName).slice(0, 48),
      timestamp: Math.round(d.timestamp),
      stars: Math.round(d.stars),
      destructionPercent: Math.round(d.destructionPercent),
      goldLost: Math.round(d.goldLost),
      elixirLost: Math.round(d.elixirLost),
      trophyDelta: Math.round(d.trophyDelta),
      attackersDefeated: Math.round(d.attackersDefeated),
      totalAttackers: Math.round(d.totalAttackers),
    })),
    autoRaidEnabled: Boolean(clean.autoRaidEnabled),
    nextRaidAt: Math.max(0, Math.round(clean.nextRaidAt || Date.now() + 90_000)),
    settings: {
      quality: clean.settings.quality,
      musicEnabled: Boolean(clean.settings.musicEnabled),
      sfxEnabled: Boolean(clean.settings.sfxEnabled),
      autoUpgradeWalls: Boolean(clean.settings.autoUpgradeWalls),
    },
  };
}

export async function signInWithGoogleCloud(): Promise<User> {
  if (Capacitor.isNativePlatform()) {
    throw new Error(
      'Login Google popup tidak tersedia di APK WebView. Gunakan Download/KingdomClash, Simpan ke Drive, atau Kode KC1.'
    );
  }
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

export async function signOutCloud(): Promise<void> {
  await signOut(auth);
}

export function subscribeCloudAuth(
  onChange: (state: { ready: boolean; user: User | null }) => void
): () => void {
  if (Capacitor.isNativePlatform()) {
    onChange({ ready: true, user: null });
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    onChange({ ready: true, user });
  });
}

export async function loadCloudVillage(uid: string): Promise<CloudSaveSnapshot | null> {
  const path = `villageSaves/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'villageSaves', uid));
    if (!snap.exists()) return null;
    knownExistingCloudDocs.add(uid);
    const data = snap.data();
    const village = sanitizeVillageState(data);
    if (!village) return null;
    const updatedAtTs = data.updatedAt as { toMillis?: () => number } | undefined;
    const updatedAtMs =
      updatedAtTs && typeof updatedAtTs.toMillis === 'function'
        ? updatedAtTs.toMillis()
        : village.lastSavedAt;
    return {
      village,
      townHallLevel: getTownHallLevel(village),
      trophies: village.trophies,
      updatedAtMs,
      displayName: typeof data.displayName === 'string' ? data.displayName : 'Komandan',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCloudVillage(
  uid: string,
  displayName: string,
  village: VillageState
): Promise<number> {
  const path = `villageSaves/${uid}`;
  const docRef = doc(db, 'villageSaves', uid);
  const fields = buildFirestoreVillageFields(village, uid, displayName);

  try {
    let exists = knownExistingCloudDocs.has(uid);
    if (!exists) {
      const existingSnap = await getDoc(docRef);
      exists = existingSnap.exists();
      if (exists) knownExistingCloudDocs.add(uid);
    }

    if (!exists) {
      await setDoc(docRef, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownExistingCloudDocs.add(uid);
    } else {
      const { ownerId: _ownerId, ...mutableFields } = fields;
      await updateDoc(docRef, {
        ...mutableFields,
        updatedAt: serverTimestamp(),
      });
    }
    return Date.now();
  } catch (error) {
    handleFirestoreError(error, existsOrWriteOp(knownExistingCloudDocs.has(uid)), path);
  }
}

function existsOrWriteOp(existed: boolean): OperationType {
  return existed ? OperationType.UPDATE : OperationType.CREATE;
}
