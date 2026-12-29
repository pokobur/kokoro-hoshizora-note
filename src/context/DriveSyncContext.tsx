import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AUTO_SYNC_DEBOUNCE_MS,
  getEffectiveGoogleClientId,
  isGoogleClientConfigured,
  MAX_DAILY_BACKUPS,
} from '../config';
import {
  downloadBackupJson,
  DriveApiError,
  findBackupFolder,
  findOrCreateBackupFolder,
  getBeforeRestoreFileName,
  getDailyBackupFileName,
  getErrorMessage,
  listBackupFiles,
  pruneBeforeRestoreBackups,
  pruneDailyBackups,
  requestAccessToken,
  upsertBackupFile,
  validateDrivePayload,
} from '../services/googleDrive';
import {
  DriveBackupFile,
  DriveBackupPayload,
  DriveSyncConflict,
  DriveSyncNotice,
} from '../types/drive';
import { generateId } from '../utils/id';
import { useAppData } from './AppDataContext';

const STORAGE_KEYS = {
  DEVICE_ID: 'kokoro_note_device_id',
  LAST_BACKUP_AT: 'kokoro_note_last_backup_at',
  LAST_SYNCED_EXPORTED_AT: 'kokoro_note_last_synced_exported_at',
} as const;

export type RestoreModalStep = 'loading' | 'list' | 'confirm' | 'restoring' | 'completed';

export interface RestoreModalState {
  isOpen: boolean;
  step: RestoreModalStep;
  dailyFiles: DriveBackupFile[];
  beforeRestoreFiles: DriveBackupFile[];
  selectedFile: DriveBackupFile | null;
  selectedPayload: DriveBackupPayload | null;
  isFetchingFile: boolean;
  error: string | null;
}

const INITIAL_RESTORE_STATE: RestoreModalState = {
  isOpen: false,
  step: 'loading',
  dailyFiles: [],
  beforeRestoreFiles: [],
  selectedFile: null,
  selectedPayload: null,
  isFetchingFile: false,
  error: null,
};

interface DriveSyncContextType {
  deviceId: string;
  isConnected: boolean;
  isConnecting: boolean;
  isSyncing: boolean;
  hasPendingSync: boolean;
  lastBackupAt: string | null;
  lastSyncedExportedAt: string | null;
  statusNotice: DriveSyncNotice | null;
  conflict: DriveSyncConflict | null;
  restoreModal: RestoreModalState;
  connectAndSync: () => Promise<void>;
  syncNow: () => Promise<void>;
  resolveConflictByOverwrite: () => Promise<void>;
  resolveConflictByRestore: () => void;
  openRestoreModal: () => Promise<void>;
  closeRestoreModal: () => void;
  backToRestoreList: () => void;
  selectRestoreFile: (file: DriveBackupFile) => Promise<void>;
  confirmRestore: () => Promise<void>;
  clearStatusNotice: () => void;
}

const DriveSyncContext = createContext<DriveSyncContextType | undefined>(undefined);

function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    if (existing && existing.trim().length > 0) {
      return existing;
    }
    const created = generateId('dev');
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, created);
    return created;
  } catch {
    return generateId('dev');
  }
}

function readStorageString(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorageString(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage errors
  }
}

export function DriveSyncProvider({ children: childrenNodes }: { children: ReactNode }) {
  const {
    data,
    dataRevision,
    hasPendingSync,
    clearPendingSync,
    restoreFromDriveData,
  } = useAppData();

  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(() =>
    readStorageString(STORAGE_KEYS.LAST_BACKUP_AT)
  );
  const [lastSyncedExportedAt, setLastSyncedExportedAt] = useState<string | null>(() =>
    readStorageString(STORAGE_KEYS.LAST_SYNCED_EXPORTED_AT)
  );
  const [statusNotice, setStatusNotice] = useState<DriveSyncNotice | null>(null);
  const [conflict, setConflict] = useState<DriveSyncConflict | null>(null);
  const [restoreModal, setRestoreModal] = useState<RestoreModalState>(INITIAL_RESTORE_STATE);

  // Access token is strictly memory-only
  const accessTokenRef = useRef<string | null>(null);
  const tokenExpiresAtRef = useRef<number>(0);
  const expiryTimerRef = useRef<number | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isBusyRef = useRef(false);

  const dataRef = useRef(data);
  const dataRevisionRef = useRef(dataRevision);
  const hasPendingSyncRef = useRef(hasPendingSync);
  const lastBackupAtRef = useRef(lastBackupAt);
  const lastSyncedExportedAtRef = useRef(lastSyncedExportedAt);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  useEffect(() => {
    dataRevisionRef.current = dataRevision;
  }, [dataRevision]);
  useEffect(() => {
    hasPendingSyncRef.current = hasPendingSync;
  }, [hasPendingSync]);
  useEffect(() => {
    lastBackupAtRef.current = lastBackupAt;
  }, [lastBackupAt]);
  useEffect(() => {
    lastSyncedExportedAtRef.current = lastSyncedExportedAt;
  }, [lastSyncedExportedAt]);

  const clearExpiryTimer = useCallback(() => {
    if (expiryTimerRef.current !== null) {
      window.clearTimeout(expiryTimerRef.current);
      expiryTimerRef.current = null;
    }
  }, []);

  const invalidateToken = useCallback(
    (notice?: DriveSyncNotice) => {
      clearExpiryTimer();
      accessTokenRef.current = null;
      tokenExpiresAtRef.current = 0;
      setIsConnected(false);
      if (notice) {
        setStatusNotice(notice);
      }
    },
    [clearExpiryTimer]
  );

  const isTokenValid = useCallback((): boolean => {
    return accessTokenRef.current !== null && Date.now() < tokenExpiresAtRef.current;
  }, []);

  const setToken = useCallback(
    (accessToken: string, expiresIn: number) => {
      clearExpiryTimer();
      const safeExpiresIn = Math.max(60, expiresIn);
      const bufferMs = 30 * 1000;
      const ttlMs = Math.max(10 * 1000, safeExpiresIn * 1000 - bufferMs);

      accessTokenRef.current = accessToken;
      tokenExpiresAtRef.current = Date.now() + ttlMs;
      setIsConnected(true);

      expiryTimerRef.current = window.setTimeout(() => {
        accessTokenRef.current = null;
        tokenExpiresAtRef.current = 0;
        setIsConnected(false);
        setStatusNotice({
          type: hasPendingSyncRef.current ? 'warning' : 'info',
          text: hasPendingSyncRef.current
            ? 'Google連携の有効期限が切れました。未同期の記録があるため、再連携すると保存されます。'
            : 'Google連携の有効期限が切れました。自動同期を続けるには再度連携してください。',
        });
      }, ttlMs);
    },
    [clearExpiryTimer]
  );

  useEffect(() => {
    return () => {
      clearExpiryTimer();
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, [clearExpiryTimer]);

  const buildPayload = useCallback((): DriveBackupPayload => {
    return {
      schemaVersion: 1,
      appId: 'kokoro-hoshizora-note',
      exportedAt: new Date().toISOString(),
      deviceId,
      data: dataRef.current,
    };
  }, [deviceId]);

  const hasAnyContent = useCallback((): boolean => {
    const d = dataRef.current;
    return (
      d.children.length > 0 ||
      d.reflections.length > 0 ||
      d.secretEntries.length > 0 ||
      d.staffNotes.length > 0
    );
  }, []);

  const performBackup = useCallback(
    async ({ forceOverwrite = false }: { forceOverwrite?: boolean } = {}): Promise<boolean> => {
      if (!hasAnyContent()) {
        return false;
      }
      if (isBusyRef.current) {
        return false;
      }
      if (!isTokenValid() || !accessTokenRef.current) {
        invalidateToken({
          type: 'warning',
          text: 'Googleドライブと未連携のため端末に保存しています。連携するとDriveへ同期されます。',
        });
        return false;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatusNotice({
          type: 'warning',
          text: 'オフラインのため端末に保存しています。通信回復後にDriveへ同期します。',
        });
        return false;
      }

      isBusyRef.current = true;
      setIsSyncing(true);
      const revisionAtStart = dataRevisionRef.current;

      try {
        const token = accessTokenRef.current;
        const folderId = await findOrCreateBackupFolder(token);
        const { dailyFiles } = await listBackupFiles(token, folderId);

        if (!forceOverwrite && dailyFiles.length > 0) {
          const latestRemote = dailyFiles[0];
          const remoteRaw = await downloadBackupJson(token, latestRemote.id);
          const validated = validateDrivePayload(remoteRaw);

          if (!validated.ok) {
            setStatusNotice({
              type: 'error',
              text: `ドライブ上の最新データの形式が正しくないため、上書きを停止しました（${validated.error}）。`,
            });
            return false;
          }

          const remotePayload = validated.payload;
          const syncedAt = lastSyncedExportedAtRef.current;

          if (!syncedAt) {
            setConflict({
              remoteFile: latestRemote,
              remotePayload,
              reason: 'initial-conflict',
            });
            setStatusNotice({
              type: 'warning',
              text: 'Googleドライブに既存のデータが見つかりました。復元するか上書きするかを選択してください。',
            });
            return false;
          }

          const remoteTime = Date.parse(remotePayload.exportedAt);
          const syncedTime = Date.parse(syncedAt);
          if (
            remotePayload.deviceId !== deviceId &&
            !Number.isNaN(remoteTime) &&
            (Number.isNaN(syncedTime) || remoteTime > syncedTime)
          ) {
            setConflict({
              remoteFile: latestRemote,
              remotePayload,
              reason: 'remote-newer',
            });
            setStatusNotice({
              type: 'warning',
              text: '別の端末で新しいデータが保存されています。復元するか上書きするかを選択してください。',
            });
            return false;
          }
        }

        const payload = buildPayload();
        const todayFileName = getDailyBackupFileName();
        const existingTodayFile = dailyFiles.find((f) => f.name === todayFileName);

        await upsertBackupFile(
          token,
          folderId,
          todayFileName,
          payload,
          existingTodayFile?.id
        );

        writeStorageString(STORAGE_KEYS.LAST_BACKUP_AT, payload.exportedAt);
        writeStorageString(STORAGE_KEYS.LAST_SYNCED_EXPORTED_AT, payload.exportedAt);
        setLastBackupAt(payload.exportedAt);
        setLastSyncedExportedAt(payload.exportedAt);
        setConflict(null);

        if (dataRevisionRef.current === revisionAtStart) {
          clearPendingSync();
        }

        try {
          await pruneDailyBackups(token, folderId);
        } catch (pruneError) {
          console.warn('Old backup pruning failed:', pruneError);
        }

        setStatusNotice({
          type: 'success',
          text: 'Googleドライブにデータを同期しました。',
        });
        return true;
      } catch (err) {
        if (err instanceof DriveApiError && err.code === 'TOKEN_EXPIRED') {
          invalidateToken({
            type: 'warning',
            text: err.userMessage,
          });
        } else {
          setStatusNotice({
            type: 'error',
            text: getErrorMessage(err),
          });
        }
        return false;
      } finally {
        isBusyRef.current = false;
        setIsSyncing(false);
      }
    },
    [buildPayload, clearPendingSync, deviceId, hasAnyContent, invalidateToken, isTokenValid]
  );

  // Debounced auto-sync 5 seconds after changes when connected
  useEffect(() => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }

    if (
      dataRevision === 0 ||
      !hasPendingSync ||
      !hasAnyContent() ||
      conflict !== null
    ) {
      return;
    }

    if (!isConnected || !isTokenValid()) {
      return;
    }

    debounceTimerRef.current = window.setTimeout(() => {
      debounceTimerRef.current = null;
      void performBackup({ forceOverwrite: false });
    }, AUTO_SYNC_DEBOUNCE_MS);

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
    };
  }, [
    dataRevision,
    hasPendingSync,
    isConnected,
    conflict,
    hasAnyContent,
    isTokenValid,
    performBackup,
  ]);

  // Sync automatically when coming back online if connected and pending
  useEffect(() => {
    const handleOnline = () => {
      if (hasPendingSyncRef.current && isTokenValid() && conflict === null) {
        void performBackup({ forceOverwrite: false });
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [conflict, isTokenValid, performBackup]);

  const connectAndSync = useCallback(async () => {
    if (!isGoogleClientConfigured()) {
      setStatusNotice({
        type: 'warning',
        text: 'Google Client IDが設定されていません。設定欄からClient IDを入力してください。',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatusNotice({
        type: 'warning',
        text: 'オフラインのためGoogle連携を開けません。接続後に再度お試しください。',
      });
      return;
    }

    if (isBusyRef.current) return;
    isBusyRef.current = true;
    setIsConnecting(true);

    try {
      const clientId = getEffectiveGoogleClientId();
      const { accessToken, expiresIn } = await requestAccessToken(clientId);
      setToken(accessToken, expiresIn);

      const folderId = await findBackupFolder(accessToken);
      const dailyFiles = folderId
        ? (await listBackupFiles(accessToken, folderId)).dailyFiles
        : [];

      if (!hasAnyContent()) {
        if (dailyFiles.length > 0) {
          setStatusNotice({
            type: 'info',
            text: 'Googleドライブに既存データが見つかりました。「Googleドライブから復元」から読み込めます（空のデータでは上書きしません）。',
          });
        } else {
          setStatusNotice({
            type: 'info',
            text: 'Googleドライブと連携しました。記録が増えると自動的に専用フォルダへ保存されます。',
          });
        }
        return;
      }

      if (dailyFiles.length > 0) {
        const latestRemote = dailyFiles[0];
        const remoteRaw = await downloadBackupJson(accessToken, latestRemote.id);
        const validated = validateDrivePayload(remoteRaw);

        if (!validated.ok) {
          setStatusNotice({
            type: 'error',
            text: `ドライブ上の最新データの形式が不正なため確認できませんでした（${validated.error}）。`,
          });
          return;
        }

        const remotePayload = validated.payload;
        const syncedAt = lastSyncedExportedAtRef.current;

        if (!syncedAt) {
          setConflict({
            remoteFile: latestRemote,
            remotePayload,
            reason: 'initial-conflict',
          });
          setStatusNotice({
            type: 'warning',
            text: 'Googleドライブに既存のデータが見つかりました。復元するか上書きするかを選択してください。',
          });
          return;
        }

        const remoteTime = Date.parse(remotePayload.exportedAt);
        const syncedTime = Date.parse(syncedAt);
        if (
          remotePayload.deviceId !== deviceId &&
          !Number.isNaN(remoteTime) &&
          (Number.isNaN(syncedTime) || remoteTime > syncedTime)
        ) {
          setConflict({
            remoteFile: latestRemote,
            remotePayload,
            reason: 'remote-newer',
          });
          setStatusNotice({
            type: 'warning',
            text: '別の端末で新しいデータが保存されています。復元するか上書きするかを選択してください。',
          });
          return;
        }
      }

      if (hasPendingSyncRef.current || !lastSyncedExportedAtRef.current) {
        isBusyRef.current = false;
        setIsConnecting(false);
        await performBackup({ forceOverwrite: false });
        return;
      }

      setStatusNotice({
        type: 'success',
        text: 'Googleドライブと連携しました。データは最新の状態です。',
      });
    } catch (err) {
      setStatusNotice({
        type: 'error',
        text: getErrorMessage(err),
      });
    } finally {
      isBusyRef.current = false;
      setIsConnecting(false);
    }
  }, [deviceId, hasAnyContent, performBackup, setToken]);

  const syncNow = useCallback(async () => {
    if (!isTokenValid()) {
      await connectAndSync();
      return;
    }
    await performBackup({ forceOverwrite: false });
  }, [connectAndSync, isTokenValid, performBackup]);

  const resolveConflictByOverwrite = useCallback(async () => {
    if (!isTokenValid()) {
      await connectAndSync();
      if (!isTokenValid()) return;
    }
    await performBackup({ forceOverwrite: true });
  }, [connectAndSync, isTokenValid, performBackup]);

  const resolveConflictByRestore = useCallback(() => {
    if (!conflict) return;
    setRestoreModal({
      isOpen: true,
      step: 'confirm',
      dailyFiles: [conflict.remoteFile],
      beforeRestoreFiles: [],
      selectedFile: conflict.remoteFile,
      selectedPayload: conflict.remotePayload,
      isFetchingFile: false,
      error: null,
    });
  }, [conflict]);

  const ensureValidTokenInteractive = useCallback(async (): Promise<string> => {
    if (isTokenValid() && accessTokenRef.current) {
      return accessTokenRef.current;
    }
    const clientId = getEffectiveGoogleClientId();
    const { accessToken, expiresIn } = await requestAccessToken(clientId);
    setToken(accessToken, expiresIn);
    return accessToken;
  }, [isTokenValid, setToken]);

  const openRestoreModal = useCallback(async () => {
    if (!isGoogleClientConfigured()) {
      setStatusNotice({
        type: 'warning',
        text: 'Google Client IDが設定されていません。',
      });
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatusNotice({
        type: 'warning',
        text: 'オフラインのためGoogleドライブから復元できません。',
      });
      return;
    }

    setRestoreModal({
      ...INITIAL_RESTORE_STATE,
      isOpen: true,
      step: 'loading',
    });

    try {
      const token = await ensureValidTokenInteractive();
      const folderId = await findBackupFolder(token);
      if (!folderId) {
        setRestoreModal((prev) => ({
          ...prev,
          step: 'list',
          dailyFiles: [],
          beforeRestoreFiles: [],
          error: null,
        }));
        return;
      }

      const { dailyFiles, beforeRestoreFiles } = await listBackupFiles(token, folderId);
      setRestoreModal((prev) => ({
        ...prev,
        step: 'list',
        dailyFiles: dailyFiles.slice(0, MAX_DAILY_BACKUPS),
        beforeRestoreFiles,
        error: null,
      }));
    } catch (err) {
      if (err instanceof DriveApiError && err.code === 'TOKEN_EXPIRED') {
        invalidateToken();
      }
      setRestoreModal((prev) => ({
        ...prev,
        step: 'list',
        error: getErrorMessage(err),
      }));
    }
  }, [ensureValidTokenInteractive, invalidateToken]);

  const closeRestoreModal = useCallback(() => {
    setRestoreModal(INITIAL_RESTORE_STATE);
  }, []);

  const backToRestoreList = useCallback(() => {
    setRestoreModal((prev) => {
      if (prev.dailyFiles.length === 0 && prev.beforeRestoreFiles.length === 0) {
        return INITIAL_RESTORE_STATE;
      }
      return {
        ...prev,
        step: 'list',
        selectedFile: null,
        selectedPayload: null,
        error: null,
      };
    });
  }, []);

  const selectRestoreFile = useCallback(
    async (file: DriveBackupFile) => {
      setRestoreModal((prev) => ({
        ...prev,
        isFetchingFile: true,
        error: null,
      }));

      try {
        const token = await ensureValidTokenInteractive();
        const raw = await downloadBackupJson(token, file.id);
        const validated = validateDrivePayload(raw);

        if (!validated.ok) {
          setRestoreModal((prev) => ({
            ...prev,
            isFetchingFile: false,
            error: validated.error,
          }));
          return;
        }

        setRestoreModal((prev) => ({
          ...prev,
          isFetchingFile: false,
          selectedFile: file,
          selectedPayload: validated.payload,
          step: 'confirm',
          error: null,
        }));
      } catch (err) {
        if (err instanceof DriveApiError && err.code === 'TOKEN_EXPIRED') {
          invalidateToken();
        }
        setRestoreModal((prev) => ({
          ...prev,
          isFetchingFile: false,
          error: getErrorMessage(err),
        }));
      }
    },
    [ensureValidTokenInteractive, invalidateToken]
  );

  const confirmRestore = useCallback(async () => {
    const payloadToRestore = restoreModal.selectedPayload;
    if (!payloadToRestore) return;

    setRestoreModal((prev) => ({
      ...prev,
      step: 'restoring',
      error: null,
    }));

    try {
      const token = await ensureValidTokenInteractive();

      if (hasAnyContent()) {
        const folderId = await findOrCreateBackupFolder(token);
        const beforePayload = buildPayload();
        const beforeFileName = getBeforeRestoreFileName();
        await upsertBackupFile(token, folderId, beforeFileName, beforePayload);

        try {
          await pruneBeforeRestoreBackups(token, folderId);
        } catch (pruneErr) {
          console.warn('Failed to prune before-restore backup:', pruneErr);
        }
      }

      restoreFromDriveData(payloadToRestore.data);
      writeStorageString(STORAGE_KEYS.LAST_SYNCED_EXPORTED_AT, payloadToRestore.exportedAt);
      setLastSyncedExportedAt(payloadToRestore.exportedAt);
      setConflict(null);

      setStatusNotice({
        type: 'success',
        text: 'Googleドライブからデータを復元しました。',
      });
      setRestoreModal((prev) => ({
        ...prev,
        step: 'completed',
        error: null,
      }));
    } catch (err) {
      if (err instanceof DriveApiError && err.code === 'TOKEN_EXPIRED') {
        invalidateToken();
      }
      setRestoreModal((prev) => ({
        ...prev,
        step: 'confirm',
        error: getErrorMessage(err),
      }));
    }
  }, [
    buildPayload,
    ensureValidTokenInteractive,
    hasAnyContent,
    invalidateToken,
    restoreFromDriveData,
    restoreModal.selectedPayload,
  ]);

  const clearStatusNotice = useCallback(() => {
    setStatusNotice(null);
  }, []);

  const value: DriveSyncContextType = {
    deviceId,
    isConnected,
    isConnecting,
    isSyncing,
    hasPendingSync,
    lastBackupAt,
    lastSyncedExportedAt,
    statusNotice,
    conflict,
    restoreModal,
    connectAndSync,
    syncNow,
    resolveConflictByOverwrite,
    resolveConflictByRestore,
    openRestoreModal,
    closeRestoreModal,
    backToRestoreList,
    selectRestoreFile,
    confirmRestore,
    clearStatusNotice,
  };

  return (
    <DriveSyncContext.Provider value={value}>{childrenNodes}</DriveSyncContext.Provider>
  );
}

export function useDriveSync(): DriveSyncContextType {
  const ctx = useContext(DriveSyncContext);
  if (!ctx) {
    throw new Error('useDriveSync must be used inside DriveSyncProvider');
  }
  return ctx;
}
