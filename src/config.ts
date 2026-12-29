export const DEFAULT_GOOGLE_CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '925147842986-3hpnpee4usc8uednnkvt90fd0ad7kacg.apps.googleusercontent.com';

export const CLIENT_ID_STORAGE_KEY = 'kokoro_note_google_client_id';
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_FOLDER_NAME = 'こころの星空ノート データ';
export const MAX_DAILY_BACKUPS = 10;
export const MAX_BEFORE_RESTORE_BACKUPS = 2;
export const AUTO_SYNC_DEBOUNCE_MS = 5000;

export function getEffectiveGoogleClientId(): string {
  try {
    const custom = localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (custom && custom.trim().length > 0) {
      return custom.trim();
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_GOOGLE_CLIENT_ID;
}

export function setCustomGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed.length === 0) {
      localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    } else {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage write errors
  }
}

export function isGoogleClientConfigured(): boolean {
  const id = getEffectiveGoogleClientId();
  return Boolean(id && id !== 'YOUR_GOOGLE_CLIENT_ID');
}
