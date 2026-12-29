export const GOOGLE_CLIENT_ID =
  '803077191824-fp0c6a6u6gphm1t5ul73dripc65bts5e.apps.googleusercontent.com';

export const DEFAULT_GOOGLE_CLIENT_ID: string = GOOGLE_CLIENT_ID;

export const CLIENT_ID_STORAGE_KEY = 'kokoro_note_google_client_id';
export const GOOGLE_DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_FOLDER_NAME = 'こころの星空ノート データ';
export const MAX_DAILY_BACKUPS = 10;
export const MAX_BEFORE_RESTORE_BACKUPS = 2;
export const AUTO_SYNC_DEBOUNCE_MS = 5000;

export function getEffectiveGoogleClientId(): string {
  return GOOGLE_CLIENT_ID;
}

export function isGoogleClientConfigured(): boolean {
  const id = getEffectiveGoogleClientId();
  return Boolean(id && id !== 'YOUR_GOOGLE_CLIENT_ID');
}
