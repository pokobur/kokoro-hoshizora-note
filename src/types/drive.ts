import { AppDataState } from './models';

export interface DriveBackupPayload {
  schemaVersion: 1;
  appId: 'kokoro-hoshizora-note';
  exportedAt: string;
  deviceId: string;
  data: AppDataState;
}

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime?: string;
  kind: 'daily' | 'before-restore';
  dateKey: string;
  displayDate: string;
}

export interface DriveSyncConflict {
  remoteFile: DriveBackupFile;
  remotePayload: DriveBackupPayload;
  reason: 'remote-newer' | 'initial-conflict';
}

export interface DriveSyncNotice {
  type: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export interface GoogleTokenResponse {
  access_token: string;
  expires_in: number;
  scope: string;
  token_type: string;
  error?: string;
  error_description?: string;
}

export interface GoogleTokenClientError {
  type: 'popup_closed' | 'popup_failed_to_open' | 'unknown' | string;
  message?: string;
}

export interface GoogleTokenClientConfig {
  client_id: string;
  scope: string;
  callback: (response: GoogleTokenResponse) => void;
  error_callback?: (error: GoogleTokenClientError) => void;
}

export interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: GoogleTokenClientConfig) => GoogleTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}
