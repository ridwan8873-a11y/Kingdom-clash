import React, { useRef, useState } from 'react';
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Download,
  FolderUp,
  HardDrive,
  LogIn,
  LogOut,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import {
  decodeVillageBackupCode,
  decodeVillageBackupJson,
  encodeVillageBackupCode,
  exportBackupFile,
  pickBackupFileFromDevice,
  saveBackupAsFromDevice,
} from '../game/backup';
import { CloudSaveSnapshot } from '../game/cloudSave';
import { getTownHallLevel } from '../game/rules';
import { VillageState } from '../game/types';

export interface CloudAccountInfo {
  ready: boolean;
  uid: string | null;
  displayName: string | null;
  email: string | null;
  syncing: boolean;
  lastSyncedAt: number | null;
  cloudSnapshot: CloudSaveSnapshot | null;
}

interface SaveBackupModalProps {
  village: VillageState;
  cloud: CloudAccountInfo;
  isAndroidNative: boolean;
  onCloudSignIn: () => Promise<void>;
  onCloudSignOut: () => Promise<void>;
  onCloudUploadNow: () => Promise<void>;
  onCloudRestoreNow: () => Promise<void>;
  onRestoreVillage: (restored: VillageState, sourceLabel: string) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function SaveBackupModal({
  village,
  cloud,
  isAndroidNative,
  onCloudSignIn,
  onCloudSignOut,
  onCloudUploadNow,
  onCloudRestoreNow,
  onRestoreVillage,
  onNotify,
  onClose,
}: SaveBackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupCodeInput, setBackupCodeInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const localTH = getTownHallLevel(village);

  const handleExportFile = async () => {
    setBusyAction('export');
    try {
      const res = await exportBackupFile(village);
      if (res.ok) {
        onNotify(`Cadangan disimpan: ${res.locationLabel}`);
      } else {
        onNotify('Gagal mengekspor file cadangan');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveBackupAs = async () => {
    setBusyAction('save_as');
    try {
      const res = await saveBackupAsFromDevice(village);
      if (res.cancelled) return;
      if (res.ok) {
        onNotify(`Cadangan disimpan ke ${res.locationLabel}`);
      } else {
        onNotify('Gagal menyimpan file cadangan');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenRestorePicker = async () => {
    if (!isAndroidNative) {
      fileInputRef.current?.click();
      return;
    }
    setBusyAction('pick_native');
    try {
      const res = await pickBackupFileFromDevice();
      if (res.cancelled) return;
      if (res.village) {
        onRestoreVillage(res.village, `file ${res.name}`);
        onClose();
      } else {
        onNotify('File cadangan tidak valid atau rusak');
      }
    } catch {
      fileInputRef.current?.click();
    } finally {
      setBusyAction(null);
    }
  };

  const handlePickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const decoded = decodeVillageBackupJson(text);
      if (!decoded) {
        onNotify('File cadangan tidak valid atau rusak');
        return;
      }
      onRestoreVillage(decoded, `file ${file.name}`);
      onClose();
    } catch {
      onNotify('Gagal membaca file cadangan');
    }
  };

  const handleCopyCode = async () => {
    try {
      const code = encodeVillageBackupCode(village);
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      onNotify('Kode cadangan desa disalin ke clipboard');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      const code = encodeVillageBackupCode(village);
      setBackupCodeInput(code);
      onNotify('Salin kode di kotak teks bawah secara manual');
    }
  };

  const handleRestoreCode = () => {
    const decoded = decodeVillageBackupCode(backupCodeInput);
    if (!decoded) {
      onNotify('Kode cadangan tidak valid (harus diawali KC1: atau JSON)');
      return;
    }
    onRestoreVillage(decoded, 'kode cadangan');
    setBackupCodeInput('');
    onClose();
  };

  const handleCloudAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const renderQuickCodeSection = () => (
    <div className="pt-2 border-t border-white/10 space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold text-stone-300">Kode Cadangan Cepat (KC1)</span>
        <button
          type="button"
          onClick={() => void handleCopyCode()}
          className="text-[11px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1 cursor-pointer"
        >
          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
          {copiedCode ? 'Tersalin' : 'Salin Kode Saya'}
        </button>
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={backupCodeInput}
          onChange={(e) => setBackupCodeInput(e.target.value)}
          placeholder="Tempel kode KC1:... di sini"
          aria-label="Kode cadangan desa"
          className="flex-1 bg-black/40 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder:text-stone-500 focus:outline-none focus:border-amber-400"
        />
        <button
          type="button"
          onClick={handleRestoreCode}
          disabled={!backupCodeInput.trim()}
          className="game-btn-gold px-3 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer disabled:opacity-40"
        >
          Pulihkan
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
      <div className="game-panel-warm rounded-2xl w-full max-w-md max-h-[88vh] overflow-y-auto p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-extrabold text-amber-100">
              {isAndroidNative ? 'Cadangan Anti-Hapus APK' : 'Cloud & Cadangan APK'}
            </h2>
            <p className="text-[11px] text-amber-200/80">
              Desa saat ini: Town Hall {localTH} · {village.trophies} Trophy · {village.buildings.length} objek
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-300 hover:text-white cursor-pointer"
            aria-label="Tutup panel cadangan"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isAndroidNative ? (
          <>
            {/* Android Native APK Primary Anti-Uninstall Section */}
            <div className="rounded-xl bg-black/25 border border-amber-400/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-extrabold text-amber-100">
                  <HardDrive className="w-4 h-4 text-amber-300" />
                  Cadangan Anti-Hapus APK
                </span>
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300">
                  Otomatis ke Download
                </span>
              </div>
              <p className="text-xs text-stone-300 leading-relaxed">
                Setiap perubahan desa otomatis disimpan ke folder <span className="font-bold text-amber-200">Download/KingdomClash</span> dan tidak ikut terhapus saat APK dicopot. Simpan juga ke Google Drive atau salin kode KC1 sebagai cadangan ganda.
              </p>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleOpenRestorePicker()}
                className="w-full game-btn-gold py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {busyAction === 'pick_native' ? 'Membuka Pemilih File...' : 'Pulihkan Desa dari File HP'}
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleExportFile()}
                  className="game-btn-stone py-2 px-2.5 rounded-xl text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  Simpan ke Download
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleSaveBackupAs()}
                  className="game-btn-stone py-2 px-2.5 rounded-xl text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <FolderUp className="w-3.5 h-3.5" />
                  Simpan ke Drive / Folder
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-black/25 border border-white/10 p-3.5 space-y-2.5">
              {renderQuickCodeSection()}
            </div>

            <div className="rounded-xl bg-black/20 border border-white/10 px-3 py-2.5 text-[11px] text-stone-300 leading-relaxed">
              Sinkronisasi Google Popup tersedia di versi Web. Di APK, gunakan <span className="font-bold text-amber-200">Download/KingdomClash</span>, <span className="font-bold text-sky-200">Simpan ke Drive / Folder</span>, atau <span className="font-bold text-emerald-300">Kode KC1</span> di atas agar data tetap aman saat APK dihapus.
            </div>
          </>
        ) : (
          <>
            {/* Web Browser Cloud Save Section (Firebase Firestore) */}
            <div className="rounded-xl bg-black/25 border border-amber-400/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-extrabold text-amber-100">
                  {cloud.uid ? (
                    <Cloud className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-stone-400" />
                  )}
                  Cloud Save (Anti-Hapus)
                </span>
                <span
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                    cloud.uid ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/10 text-stone-300'
                  }`}
                >
                  {cloud.uid ? 'Terhubung' : 'Belum Login'}
                </span>
              </div>

              {!cloud.uid ? (
                <>
                  <p className="text-xs text-stone-300 leading-relaxed">
                    Masuk dengan Google agar progres desa otomatis tersimpan di cloud dan kembali saat browser dibersihkan atau ganti perangkat.
                  </p>
                  <button
                    type="button"
                    disabled={busyAction !== null || !cloud.ready}
                    onClick={() => void handleCloudAction('login', onCloudSignIn)}
                    className="w-full game-btn-gold py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    {busyAction === 'login' ? 'Menghubungkan...' : 'Masuk Google & Sinkronkan'}
                  </button>
                </>
              ) : (
                <>
                  <div className="text-xs text-stone-200 space-y-0.5">
                    <div className="font-bold text-amber-200">
                      {cloud.displayName || 'Komandan'} {cloud.email ? `(${cloud.email})` : ''}
                    </div>
                    {cloud.cloudSnapshot ? (
                      <div className="text-[11px] text-emerald-300">
                        Data Cloud: Town Hall {cloud.cloudSnapshot.townHallLevel} · {cloud.cloudSnapshot.trophies} Trophy
                      </div>
                    ) : (
                      <div className="text-[11px] text-stone-400">Belum ada data desa di Cloud untuk akun ini.</div>
                    )}
                    {cloud.lastSyncedAt && (
                      <div className="text-[10px] text-stone-400">
                        Sinkron terakhir: {new Date(cloud.lastSyncedAt).toLocaleTimeString('id-ID')}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null || cloud.syncing}
                      onClick={() => void handleCloudAction('upload', onCloudUploadNow)}
                      className="game-btn-gold py-2 px-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${cloud.syncing ? 'animate-spin' : ''}`} />
                      Simpan ke Cloud
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null || !cloud.cloudSnapshot}
                      onClick={() => void handleCloudAction('restore', onCloudRestoreNow)}
                      className="game-btn-stone py-2 px-2.5 rounded-xl text-xs font-bold text-sky-200 flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Pulihkan Cloud
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleCloudAction('logout', onCloudSignOut)}
                    className="w-full game-btn-stone py-1.5 rounded-lg text-[11px] font-bold text-stone-300 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Keluar Akun Google
                  </button>
                </>
              )}
            </div>

            {/* Offline File Backup Section */}
            <div className="rounded-xl bg-black/25 border border-white/10 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-extrabold text-amber-100">
                <HardDrive className="w-4 h-4 text-amber-300" />
                Cadangan File HP (Offline)
              </div>
              <p className="text-[11px] text-stone-300 leading-relaxed">
                Simpan file cadangan (.json) di memori perangkat agar desa dapat dimuat ulang kapan saja meski tanpa internet.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleExportFile()}
                  className="game-btn-stone py-2 px-2.5 rounded-xl text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Simpan File .json
                </button>
                <button
                  type="button"
                  onClick={() => void handleOpenRestorePicker()}
                  className="game-btn-stone py-2 px-2.5 rounded-xl text-xs font-bold text-emerald-300 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Muat File .json
                </button>
              </div>
              {renderQuickCodeSection()}
            </div>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json,text/plain,*/*"
          onChange={(e) => void handlePickFile(e)}
          className="hidden"
          aria-label="Pilih file cadangan desa JSON"
        />
      </div>
    </div>
  );
}
