import { Capacitor, registerPlugin } from '@capacitor/core';
import { BUILDING_DEFS, GRID_SIZE, TROOP_TYPES } from './catalog';
import { createInitialVillage, getTownHallLevel, migrateVillageGrid, saveVillageToStorage } from './rules';
import { BuildingType, PlacedBuilding, TroopType, VillageState } from './types';

export const BACKUP_CODE_PREFIX = 'KC1:';
export const BACKUP_FILENAME = 'kingdom-clash-save.json';
export const NATIVE_DOCUMENTS_SUBPATH = `KingdomClash/${BACKUP_FILENAME}`;
export const NATIVE_DATA_SUBPATH = 'kingdom-clash-backup.json';

export interface KingdomBackupPluginInterface {
  writeDownloadBackup(options: { data: string }): Promise<{ ok: boolean; publicPath?: string }>;
  readInternalBackup(): Promise<{ found: boolean; data?: string }>;
  pickBackupFile(): Promise<{ cancelled: boolean; name?: string; data?: string }>;
  saveBackupAs(options: { data: string; filename?: string }): Promise<{ cancelled: boolean; name?: string }>;
}

const KingdomBackup = registerPlugin<KingdomBackupPluginInterface>('KingdomBackup');

interface BackupEnvelopeV1 {
  app: 'kingdom-clash';
  format: 1;
  exportedAt: number;
  townHallLevel: number;
  trophies: number;
  village: VillageState;
}

function toFiniteInt(value: unknown, fallback: number, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeBuilding(raw: unknown): PlacedBuilding | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const type = obj.type as BuildingType;
  if (typeof type !== 'string' || !(type in BUILDING_DEFS)) return null;
  const id = typeof obj.id === 'string' && obj.id.trim().length > 0 ? obj.id.slice(0, 64) : `${type}_${Math.random().toString(36).slice(2, 8)}`;
  const size = BUILDING_DEFS[type].size;
  const maxGrid = Math.max(0, GRID_SIZE - size);
  return {
    id,
    type,
    level: toFiniteInt(obj.level, 1, 1, 20),
    gridX: toFiniteInt(obj.gridX, 1, 0, maxGrid),
    gridZ: toFiniteInt(obj.gridZ, 1, 0, maxGrid),
    upgradeEndTime: typeof obj.upgradeEndTime === 'number' && Number.isFinite(obj.upgradeEndTime) ? Math.round(obj.upgradeEndTime) : null,
    upgradeTargetLevel: typeof obj.upgradeTargetLevel === 'number' && Number.isFinite(obj.upgradeTargetLevel) ? toFiniteInt(obj.upgradeTargetLevel, 1, 1, 20) : null,
    storedResource: toFiniteInt(obj.storedResource, 0, 0, 100_000_000),
    lastCollectTime: typeof obj.lastCollectTime === 'number' && Number.isFinite(obj.lastCollectTime) ? Math.round(obj.lastCollectTime) : Date.now(),
  };
}

export function sanitizeVillageState(raw: unknown): VillageState | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<VillageState>;
  if (!Array.isArray(parsed.buildings) || parsed.buildings.length === 0) return null;

  const buildings: PlacedBuilding[] = [];
  for (const b of parsed.buildings) {
    const clean = sanitizeBuilding(b);
    if (clean) buildings.push(clean);
    if (buildings.length >= 500) break;
  }
  if (!buildings.some((b) => b.type === 'town_hall')) return null;

  const fallback = createInitialVillage();
  const troops = { ...fallback.troops };
  const troopLevels = { ...fallback.troopLevels };
  for (const t of TROOP_TYPES) {
    troops[t] = toFiniteInt(parsed.troops?.[t], fallback.troops[t], 0, 10_000);
    troopLevels[t] = toFiniteInt(parsed.troopLevels?.[t], 1, 1, 20);
  }

  const trainingQueue = Array.isArray(parsed.trainingQueue)
    ? parsed.trainingQueue
        .filter((item): item is VillageState['trainingQueue'][number] => {
          return Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.troopType === 'string' &&
              TROOP_TYPES.includes(item.troopType as TroopType) &&
              typeof item.finishTime === 'number'
          );
        })
        .slice(0, 150)
        .map((item) => ({
          id: item.id.slice(0, 64),
          troopType: item.troopType,
          finishTime: Math.round(item.finishTime),
          durationSec: toFiniteInt(item.durationSec, 1, 1, 86_400),
        }))
    : [];

  const labRaw = parsed.labUpgrade;
  const labUpgrade =
    labRaw &&
    typeof labRaw === 'object' &&
    typeof labRaw.troopType === 'string' &&
    TROOP_TYPES.includes(labRaw.troopType as TroopType) &&
    typeof labRaw.endTime === 'number'
      ? {
          troopType: labRaw.troopType,
          targetLevel: toFiniteInt(labRaw.targetLevel, 2, 2, 20),
          endTime: Math.round(labRaw.endTime),
        }
      : null;

  const defenseLog = Array.isArray(parsed.defenseLog)
    ? parsed.defenseLog
        .filter((entry) => Boolean(entry && typeof entry === 'object' && typeof entry.id === 'string'))
        .slice(0, 12)
        .map((entry) => ({
          id: String(entry.id).slice(0, 64),
          attackerName: String(entry.attackerName || 'Raider').slice(0, 48),
          timestamp: toFiniteInt(entry.timestamp, Date.now(), 0),
          stars: toFiniteInt(entry.stars, 0, 0, 3),
          destructionPercent: toFiniteInt(entry.destructionPercent, 0, 0, 100),
          goldLost: toFiniteInt(entry.goldLost, 0, 0),
          elixirLost: toFiniteInt(entry.elixirLost, 0, 0),
          trophyDelta: toFiniteInt(entry.trophyDelta, 0, -500, 500),
          attackersDefeated: toFiniteInt(entry.attackersDefeated, 0, 0, 500),
          totalAttackers: toFiniteInt(entry.totalAttackers, 0, 0, 500),
        }))
    : [];

  const quality = parsed.settings?.quality;
  const validQuality = quality === 'low' || quality === 'medium' || quality === 'high' ? quality : fallback.settings.quality;

  const merged: VillageState = {
    version: toFiniteInt(parsed.version, 1, 1, 100),
    gridSize: toFiniteInt(parsed.gridSize, 24, 24, GRID_SIZE),
    gold: toFiniteInt(parsed.gold, fallback.gold, 0, 100_000_000),
    elixir: toFiniteInt(parsed.elixir, fallback.elixir, 0, 100_000_000),
    trophies: toFiniteInt(parsed.trophies, fallback.trophies, 0, 100_000),
    buildings,
    troops,
    troopLevels,
    trainingQueue,
    labUpgrade,
    lastSavedAt: toFiniteInt(parsed.lastSavedAt, Date.now(), 0),
    totalWins: toFiniteInt(parsed.totalWins, 0, 0, 1_000_000),
    totalStars: toFiniteInt(parsed.totalStars, 0, 0, 1_000_000),
    defenseLog,
    autoRaidEnabled: typeof parsed.autoRaidEnabled === 'boolean' ? parsed.autoRaidEnabled : true,
    nextRaidAt: toFiniteInt(parsed.nextRaidAt, Date.now() + 90_000, 0),
    settings: {
      quality: validQuality,
      musicEnabled: typeof parsed.settings?.musicEnabled === 'boolean' ? parsed.settings.musicEnabled : fallback.settings.musicEnabled,
      sfxEnabled: typeof parsed.settings?.sfxEnabled === 'boolean' ? parsed.settings.sfxEnabled : fallback.settings.sfxEnabled,
      autoUpgradeWalls: typeof parsed.settings?.autoUpgradeWalls === 'boolean' ? parsed.settings.autoUpgradeWalls : false,
    },
  };

  return migrateVillageGrid(merged);
}

export function encodeVillageBackupJson(state: VillageState, exportedAt = Date.now()): string {
  const envelope: BackupEnvelopeV1 = {
    app: 'kingdom-clash',
    format: 1,
    exportedAt,
    townHallLevel: getTownHallLevel(state),
    trophies: Math.round(state.trophies),
    village: {
      ...state,
      lastSavedAt: exportedAt,
    },
  };
  return JSON.stringify(envelope, null, 2);
}

export function decodeVillageBackupJson(rawText: string): VillageState | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (parsed.app === 'kingdom-clash' && parsed.village && typeof parsed.village === 'object') {
      return sanitizeVillageState(parsed.village);
    }
    return sanitizeVillageState(parsed);
  } catch {
    return null;
  }
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function encodeVillageBackupCode(state: VillageState): string {
  const compactJson = JSON.stringify({
    app: 'kingdom-clash',
    format: 1,
    exportedAt: Date.now(),
    village: state,
  });
  const encoded = bytesToBase64(new TextEncoder().encode(compactJson));
  return `${BACKUP_CODE_PREFIX}${encoded}`;
}

export function decodeVillageBackupCode(rawInput: string): VillageState | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    return decodeVillageBackupJson(trimmed);
  }
  if (!trimmed.startsWith(BACKUP_CODE_PREFIX)) {
    return null;
  }
  try {
    const b64 = trimmed.slice(BACKUP_CODE_PREFIX.length).replace(/\s+/g, '');
    const jsonText = new TextDecoder().decode(base64ToBytes(b64));
    return decodeVillageBackupJson(jsonText);
  } catch {
    return null;
  }
}

export function estimateVillageProgressScore(state: VillageState): number {
  const th = getTownHallLevel(state);
  const buildingScore = state.buildings.reduce((sum, b) => sum + b.level * (b.type === 'wall' ? 1 : 4), 0);
  const researchScore = TROOP_TYPES.reduce((sum, t) => sum + ((state.troopLevels[t] || 1) - 1) * 15, 0);
  return th * 1000 + buildingScore + researchScore + state.totalWins * 50 + state.trophies;
}

export function isFreshStarterVillage(state: VillageState): boolean {
  const th = getTownHallLevel(state);
  if (th > 1 || state.totalWins > 0 || state.totalStars > 0 || state.defenseLog.length > 0) return false;
  if (state.labUpgrade !== null) return false;
  const anyUpgraded = state.buildings.some((b) => b.level > 1 || b.upgradeEndTime !== null);
  if (anyUpgraded) return false;
  return state.buildings.length <= 50;
}

export async function isCapacitorAndroidNative(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function mirrorBackupToNativeStorage(state: VillageState): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  try {
    if (!Capacitor.isNativePlatform()) return false;
    const payload = encodeVillageBackupJson(state);

    // 1. Primary native MediaStore.Downloads + internal filesDir (survives uninstall on Android 10-15)
    try {
      const nativeRes = await KingdomBackup.writeDownloadBackup({ data: payload });
      if (nativeRes?.ok) return true;
    } catch {
      // Fall through to @capacitor/filesystem fallback
    }

    // 2. Fallback via @capacitor/filesystem
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    await Filesystem.writeFile({
      path: NATIVE_DATA_SUBPATH,
      data: payload,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    });

    try {
      await Filesystem.writeFile({
        path: NATIVE_DOCUMENTS_SUBPATH,
        data: payload,
        directory: Directory.Documents,
        encoding: Encoding.UTF8,
        recursive: true,
      });
    } catch {
      // Ignore if OEM blocks recursive Documents overwrite when a prior-UID file exists
    }
    return true;
  } catch {
    return false;
  }
}

export async function readBackupFromNativeStorage(): Promise<VillageState | null> {
  if (typeof window === 'undefined') return null;
  try {
    if (!Capacitor.isNativePlatform()) return null;

    // 1. Primary native MediaStore.Downloads / filesDir read
    try {
      const nativeRes = await KingdomBackup.readInternalBackup();
      if (nativeRes?.found && typeof nativeRes.data === 'string') {
        const decoded = decodeVillageBackupJson(nativeRes.data);
        if (decoded) {
          saveVillageToStorage(decoded);
          return decoded;
        }
      }
    } catch {
      // Fall through to @capacitor/filesystem fallback
    }

    // 2. Fallback via @capacitor/filesystem
    const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
    for (const target of [
      { directory: Directory.Data, path: NATIVE_DATA_SUBPATH },
      { directory: Directory.Documents, path: NATIVE_DOCUMENTS_SUBPATH },
    ]) {
      try {
        const res = await Filesystem.readFile({
          path: target.path,
          directory: target.directory,
          encoding: Encoding.UTF8,
        });
        if (typeof res.data === 'string') {
          const decoded = decodeVillageBackupJson(res.data);
          if (decoded) {
            saveVillageToStorage(decoded);
            return decoded;
          }
        }
      } catch {
        // Try next directory
      }
    }
    return null;
  } catch {
    return null;
  }
}

export async function exportBackupFile(state: VillageState): Promise<{ ok: boolean; locationLabel: string }> {
  const payload = encodeVillageBackupJson(state);
  if (typeof window !== 'undefined') {
    try {
      if (Capacitor.isNativePlatform()) {
        try {
          const nativeRes = await KingdomBackup.writeDownloadBackup({ data: payload });
          if (nativeRes?.ok) {
            return {
              ok: true,
              locationLabel: nativeRes.publicPath || `Download/${NATIVE_DOCUMENTS_SUBPATH}`,
            };
          }
        } catch {
          // Fall through to @capacitor/filesystem fallback
        }

        const { Directory, Encoding, Filesystem } = await import('@capacitor/filesystem');
        const stampedName = `KingdomClash/kingdom-clash-backup-th${getTownHallLevel(state)}-${new Date().toISOString().slice(0, 10)}.json`;
        await Filesystem.writeFile({
          path: stampedName,
          data: payload,
          directory: Directory.Documents,
          encoding: Encoding.UTF8,
          recursive: true,
        });
        return { ok: true, locationLabel: `Documents/${stampedName}` };
      }
    } catch {
      // Fall through to browser download
    }

    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = BACKUP_FILENAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { ok: true, locationLabel: BACKUP_FILENAME };
  }
  return { ok: false, locationLabel: '' };
}

export async function saveBackupAsFromDevice(
  state: VillageState
): Promise<{ ok: boolean; cancelled: boolean; locationLabel: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, cancelled: false, locationLabel: '' };
  }
  if (!Capacitor.isNativePlatform()) {
    const res = await exportBackupFile(state);
    return { ok: res.ok, cancelled: false, locationLabel: res.locationLabel };
  }
  try {
    const payload = encodeVillageBackupJson(state);
    const stampedName = `kingdom-clash-th${getTownHallLevel(state)}-${new Date().toISOString().slice(0, 10)}.json`;
    const res = await KingdomBackup.saveBackupAs({ data: payload, filename: stampedName });
    if (res?.cancelled) {
      return { ok: false, cancelled: true, locationLabel: '' };
    }
    return {
      ok: true,
      cancelled: false,
      locationLabel: res?.name || stampedName,
    };
  } catch {
    return { ok: false, cancelled: false, locationLabel: '' };
  }
}

export async function pickBackupFileFromDevice(): Promise<{
  cancelled: boolean;
  name: string;
  village: VillageState | null;
  invalid?: boolean;
}> {
  if (typeof window === 'undefined' || !Capacitor.isNativePlatform()) {
    return { cancelled: false, name: '', village: null };
  }
  const res = await KingdomBackup.pickBackupFile();
  if (res?.cancelled) {
    return { cancelled: true, name: '', village: null };
  }
  const name = res?.name || BACKUP_FILENAME;
  if (typeof res?.data !== 'string') {
    return { cancelled: false, name, village: null, invalid: true };
  }
  const decoded = decodeVillageBackupJson(res.data);
  if (!decoded) {
    return { cancelled: false, name, village: null, invalid: true };
  }
  return { cancelled: false, name, village: decoded };
}
