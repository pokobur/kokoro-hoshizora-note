import {
  DRIVE_FOLDER_NAME,
  GOOGLE_DRIVE_SCOPE,
  MAX_BEFORE_RESTORE_BACKUPS,
  MAX_DAILY_BACKUPS,
} from '../config';
import { DriveBackupFile, DriveBackupPayload } from '../types/drive';
import {
  Affiliation,
  AppDataState,
  ChildProfile,
  PasscodeSymbolId,
  ReflectionEntry,
  SecretAccessLog,
  SecretPocketEntry,
  StaffChildReadMarker,
  StaffMember,
  StaffNote,
  StaffNoteComment,
  StaffNoteCommentReadMarker,
  StaffNoteReply,
  StaffNotification,
  StaffNotificationType,
} from '../types/models';
import { pad2 } from '../utils/dateUtils';

export const DAILY_BACKUP_REGEX = /^kokoro-hoshizora-note-(\d{8})\.json$/;
export const BEFORE_RESTORE_REGEX =
  /^kokoro-hoshizora-note-before-restore-(\d{8})-(\d{6})\.json$/;

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

const VALID_PASSCODE_IDS = new Set<string>([
  'moon',
  'star',
  'bird',
  'leaf',
  'wave',
  'flower',
  'candle',
  'book',
  'key',
]);

export type DriveErrorCode =
  | 'NOT_CONFIGURED'
  | 'OFFLINE'
  | 'TOKEN_EXPIRED'
  | 'QUOTA_EXCEEDED'
  | 'POPUP_BLOCKED'
  | 'POPUP_CLOSED'
  | 'PERMISSION_DENIED'
  | 'INVALID_FORMAT'
  | 'UNKNOWN';

export class DriveApiError extends Error {
  readonly code: DriveErrorCode;
  readonly userMessage: string;

  constructor(code: DriveErrorCode, userMessage: string, causeMessage?: string) {
    super(causeMessage || userMessage);
    this.name = 'DriveApiError';
    this.code = code;
    this.userMessage = userMessage;
  }
}

export function getDailyBackupFileName(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  return `kokoro-hoshizora-note-${yyyy}${mm}${dd}.json`;
}

export function getBeforeRestoreFileName(date: Date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = pad2(date.getMonth() + 1);
  const dd = pad2(date.getDate());
  const hh = pad2(date.getHours());
  const min = pad2(date.getMinutes());
  const ss = pad2(date.getSeconds());
  return `kokoro-hoshizora-note-before-restore-${yyyy}${mm}${dd}-${hh}${min}${ss}.json`;
}

export function parseDriveBackupFile(raw: {
  id: string;
  name: string;
  modifiedTime?: string;
}): DriveBackupFile | null {
  const dailyMatch = DAILY_BACKUP_REGEX.exec(raw.name);
  if (dailyMatch) {
    const ymd = dailyMatch[1];
    const displayDate = `${ymd.slice(0, 4)}/${ymd.slice(4, 6)}/${ymd.slice(6, 8)}`;
    return {
      id: raw.id,
      name: raw.name,
      modifiedTime: raw.modifiedTime,
      kind: 'daily',
      dateKey: ymd,
      displayDate,
    };
  }

  const beforeMatch = BEFORE_RESTORE_REGEX.exec(raw.name);
  if (beforeMatch) {
    const ymd = beforeMatch[1];
    const hms = beforeMatch[2];
    const displayDate = `${ymd.slice(0, 4)}/${ymd.slice(4, 6)}/${ymd.slice(6, 8)} ${hms.slice(0, 2)}:${hms.slice(2, 4)}:${hms.slice(4, 6)}`;
    return {
      id: raw.id,
      name: raw.name,
      modifiedTime: raw.modifiedTime,
      kind: 'before-restore',
      dateKey: `${ymd}-${hms}`,
      displayDate,
    };
  }

  return null;
}

export async function ensureGisLoaded(): Promise<void> {
  if (window.google?.accounts?.oauth2?.initTokenClient) {
    return;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new DriveApiError(
      'OFFLINE',
      'オフラインのためGoogle連携を開けません。インターネット接続を確認してください。'
    );
  }

  await new Promise<void>((resolve, reject) => {
    const timeoutMs = 10000;
    const startTime = Date.now();

    let script = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );

    if (!script) {
      script = document.createElement('script');
      script.src = GIS_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const onError = () => {
      cleanup();
      reject(
        new DriveApiError(
          'OFFLINE',
          'Googleの認証スクリプトを読み込めませんでした。通信環境を確認してください。'
        )
      );
    };

    const intervalId = window.setInterval(() => {
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        cleanup();
        resolve();
        return;
      }
      if (Date.now() - startTime >= timeoutMs) {
        cleanup();
        reject(
          new DriveApiError(
            'UNKNOWN',
            'Google連携の読み込みがタイムアウトしました。再度お試しください。'
          )
        );
      }
    }, 100);

    const cleanup = () => {
      window.clearInterval(intervalId);
      script?.removeEventListener('error', onError);
    };

    script.addEventListener('error', onError);
  });
}

export async function requestAccessToken(
  clientId: string
): Promise<{ accessToken: string; expiresIn: number }> {
  await ensureGisLoaded();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new DriveApiError(
      'UNKNOWN',
      'Google認証クライアントの初期化に失敗しました。'
    );
  }

  return new Promise<{ accessToken: string; expiresIn: number }>((resolve, reject) => {
    let settled = false;

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: GOOGLE_DRIVE_SCOPE,
      callback: (response) => {
        if (settled) return;
        settled = true;

        if (response.error || !response.access_token) {
          if (response.error === 'access_denied') {
            reject(
              new DriveApiError(
                'PERMISSION_DENIED',
                'Googleドライブへのアクセス許可がキャンセルされました。'
              )
            );
            return;
          }
          reject(
            new DriveApiError(
              'UNKNOWN',
              'Googleアカウントとの連携に失敗しました。もう一度お試しください。',
              response.error_description || response.error
            )
          );
          return;
        }

        resolve({
          accessToken: response.access_token,
          expiresIn: typeof response.expires_in === 'number' ? response.expires_in : 3600,
        });
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;

        if (err.type === 'popup_closed') {
          reject(
            new DriveApiError(
              'POPUP_CLOSED',
              '連携画面が閉じられました。保存するにはもう一度連携してください。'
            )
          );
          return;
        }
        if (err.type === 'popup_failed_to_open') {
          reject(
            new DriveApiError(
              'POPUP_BLOCKED',
              '連携画面を開けませんでした。ポップアップを許可してお試しください。'
            )
          );
          return;
        }
        reject(
          new DriveApiError(
            'UNKNOWN',
            'Google連携画面を開けませんでした。ブラウザ設定や通信環境を確認してください。',
            err.message
          )
        );
      },
    });

    try {
      tokenClient.requestAccessToken();
    } catch (e) {
      if (settled) return;
      settled = true;
      reject(
        new DriveApiError(
          'UNKNOWN',
          'Google連携の起動に失敗しました。',
          e instanceof Error ? e.message : String(e)
        )
      );
    }
  });
}

async function driveFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<Response> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new DriveApiError(
      'OFFLINE',
      'オフラインのためGoogleドライブに保存できません。端末に保持し、接続後に同期します。'
    );
  }

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers });
  } catch (err) {
    if (err instanceof TypeError) {
      throw new DriveApiError(
        'OFFLINE',
        'ネットワークに接続できないためGoogleドライブと通信できません。',
        err.message
      );
    }
    throw new DriveApiError(
      'UNKNOWN',
      'Googleドライブとの通信中にエラーが発生しました。',
      err instanceof Error ? err.message : String(err)
    );
  }

  if (response.ok) {
    return response;
  }

  let errorReason = '';
  let errorMessage = '';
  try {
    const body = (await response.json()) as {
      error?: {
        message?: string;
        errors?: Array<{ reason?: string; message?: string }>;
      };
    };
    errorMessage = body.error?.message || '';
    errorReason = body.error?.errors?.[0]?.reason || '';
  } catch {
    // Ignore non-JSON error body
  }

  if (response.status === 401) {
    throw new DriveApiError(
      'TOKEN_EXPIRED',
      'Googleドライブとの連携期限が切れました。再度「Googleドライブと連携・同期」ボタンを押してください。',
      errorMessage
    );
  }

  if (response.status === 403) {
    const combined = `${errorReason} ${errorMessage}`.toLowerCase();
    if (
      combined.includes('storagequotaexceeded') ||
      combined.includes('quotaexceeded') ||
      combined.includes('quota')
    ) {
      throw new DriveApiError(
        'QUOTA_EXCEEDED',
        'Googleドライブの空き容量が不足しているため保存できません。',
        errorMessage
      );
    }
    throw new DriveApiError(
      'PERMISSION_DENIED',
      'Googleドライブへのアクセス権限が不足しています。再度連携してください。',
      errorMessage
    );
  }

  if (response.status === 429 || response.status >= 500) {
    throw new DriveApiError(
      'UNKNOWN',
      'Googleドライブ側のサーバーが一時的に混雑しています。しばらくしてからお試しください。',
      errorMessage
    );
  }

  throw new DriveApiError(
    'UNKNOWN',
    `Googleドライブとの通信に失敗しました（エラー ${response.status}）。`,
    errorMessage
  );
}

export async function findBackupFolder(accessToken: string): Promise<string | null> {
  const escapedName = DRIVE_FOLDER_NAME.replace(/'/g, "\\'");
  const q = `name = '${escapedName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name)',
    spaces: 'drive',
    pageSize: '10',
  });

  const res = await driveFetch(`${DRIVE_FILES_API}?${params.toString()}`, accessToken);
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  return data.files && data.files.length > 0 ? data.files[0].id : null;
}

export async function findOrCreateBackupFolder(accessToken: string): Promise<string> {
  const existingId = await findBackupFolder(accessToken);
  if (existingId) {
    return existingId;
  }

  const res = await driveFetch(`${DRIVE_FILES_API}?fields=id`, accessToken, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  const created = (await res.json()) as { id?: string };
  if (!created.id) {
    throw new DriveApiError(
      'UNKNOWN',
      'Googleドライブに専用フォルダを作成できませんでした。'
    );
  }
  return created.id;
}

export async function listBackupFiles(
  accessToken: string,
  folderId: string
): Promise<{
  dailyFiles: DriveBackupFile[];
  beforeRestoreFiles: DriveBackupFile[];
}> {
  const dailyFiles: DriveBackupFile[] = [];
  const beforeRestoreFiles: DriveBackupFile[] = [];

  let pageToken: string | undefined;
  do {
    const escapedFolderId = folderId.replace(/'/g, "\\'");
    const params = new URLSearchParams({
      q: `'${escapedFolderId}' in parents and trashed = false`,
      fields: 'nextPageToken,files(id,name,modifiedTime)',
      pageSize: '100',
      spaces: 'drive',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await driveFetch(`${DRIVE_FILES_API}?${params.toString()}`, accessToken);
    const data = (await res.json()) as {
      nextPageToken?: string;
      files?: Array<{ id: string; name: string; modifiedTime?: string }>;
    };

    for (const rawFile of data.files || []) {
      const parsed = parseDriveBackupFile(rawFile);
      if (!parsed) continue;
      if (parsed.kind === 'daily') {
        dailyFiles.push(parsed);
      } else {
        beforeRestoreFiles.push(parsed);
      }
    }

    pageToken = data.nextPageToken;
  } while (pageToken);

  const sortNewestFirst = (a: DriveBackupFile, b: DriveBackupFile) => {
    const dateDiff = b.dateKey.localeCompare(a.dateKey);
    if (dateDiff !== 0) return dateDiff;
    return (b.modifiedTime || '').localeCompare(a.modifiedTime || '');
  };

  dailyFiles.sort(sortNewestFirst);
  beforeRestoreFiles.sort(sortNewestFirst);

  return { dailyFiles, beforeRestoreFiles };
}

export async function downloadBackupJson(
  accessToken: string,
  fileId: string
): Promise<unknown> {
  const res = await driveFetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
    accessToken
  );
  const text = await res.text();
  try {
    return JSON.parse(text) as unknown;
  } catch (err) {
    throw new DriveApiError(
      'INVALID_FORMAT',
      'ドライブ上のファイルが正しいJSON形式ではありません。',
      err instanceof Error ? err.message : String(err)
    );
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function validateChildProfile(raw: unknown): ChildProfile | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    typeof raw.name !== 'string' ||
    typeof raw.gradeLabel !== 'string' ||
    !Array.isArray(raw.passcode) ||
    raw.passcode.length === 0 ||
    !raw.passcode.every((p) => typeof p === 'string' && VALID_PASSCODE_IDS.has(p)) ||
    !isStringArray(raw.customFeelings) ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string'
  ) {
    return null;
  }

  const preschoolAge =
    typeof raw.preschoolAge === 'number' &&
    Number.isInteger(raw.preschoolAge) &&
    raw.preschoolAge >= 0 &&
    raw.preschoolAge <= 5
      ? raw.preschoolAge
      : undefined;
  const gradeBaseFiscalYear =
    typeof raw.gradeBaseFiscalYear === 'number' &&
    Number.isInteger(raw.gradeBaseFiscalYear)
      ? raw.gradeBaseFiscalYear
      : undefined;

  const affiliationId =
    typeof raw.affiliationId === 'string' && raw.affiliationId.length > 0
      ? raw.affiliationId
      : undefined;
  const secretEntryCount =
    typeof raw.secretEntryCount === 'number' &&
    Number.isInteger(raw.secretEntryCount) &&
    raw.secretEntryCount >= 0
      ? raw.secretEntryCount
      : undefined;

  return {
    id: raw.id,
    name: raw.name,
    gradeLabel: raw.gradeLabel,
    ...(preschoolAge !== undefined ? { preschoolAge } : {}),
    ...(gradeBaseFiscalYear !== undefined ? { gradeBaseFiscalYear } : {}),
    ...(affiliationId !== undefined ? { affiliationId } : {}),
    ...(secretEntryCount !== undefined ? { secretEntryCount } : {}),
    passcode: raw.passcode as PasscodeSymbolId[],
    customFeelings: raw.customFeelings,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(typeof raw.isSample === 'boolean' ? { isSample: raw.isSample } : {}),
  };
}

function validateReflectionEntry(raw: unknown): ReflectionEntry | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.childId) ||
    typeof raw.recordedAt !== 'string' ||
    typeof raw.dateKey !== 'string' ||
    (raw.depth !== 'light' && raw.depth !== 'normal' && raw.depth !== 'deep') ||
    !isStringArray(raw.weathers) ||
    !isStringArray(raw.feelings) ||
    !isStringArray(raw.scenes) ||
    typeof raw.sceneNote !== 'string' ||
    !isStringArray(raw.bodyFeelings) ||
    typeof raw.bodyNote !== 'string' ||
    typeof raw.innerPrompt !== 'string' ||
    typeof raw.innerAnswer !== 'string' ||
    !isStringArray(raw.helpOrShowTags) ||
    typeof raw.helpOrShowNote !== 'string' ||
    !isStringArray(raw.tomorrowWishTags) ||
    typeof raw.tomorrowWishNote !== 'string' ||
    typeof raw.freeNote !== 'string' ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string'
  ) {
    return null;
  }

  return {
    id: raw.id,
    childId: raw.childId,
    recordedAt: raw.recordedAt,
    dateKey: raw.dateKey,
    depth: raw.depth,
    weathers: raw.weathers,
    feelings: raw.feelings,
    scenes: raw.scenes,
    sceneNote: raw.sceneNote,
    bodyFeelings: raw.bodyFeelings,
    bodyNote: raw.bodyNote,
    innerPrompt: raw.innerPrompt,
    innerAnswer: raw.innerAnswer,
    helpOrShowTags: raw.helpOrShowTags,
    helpOrShowNote: raw.helpOrShowNote,
    tomorrowWishTags: raw.tomorrowWishTags,
    tomorrowWishNote: raw.tomorrowWishNote,
    freeNote: raw.freeNote,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(typeof raw.isSample === 'boolean' ? { isSample: raw.isSample } : {}),
  };
}

function validateSecretEntry(raw: unknown): SecretPocketEntry | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.childId) ||
    typeof raw.recordedAt !== 'string' ||
    typeof raw.dateKey !== 'string' ||
    typeof raw.title !== 'string' ||
    typeof raw.body !== 'string' ||
    (raw.feelingTag !== undefined && typeof raw.feelingTag !== 'string') ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string'
  ) {
    return null;
  }

  return {
    id: raw.id,
    childId: raw.childId,
    recordedAt: raw.recordedAt,
    dateKey: raw.dateKey,
    title: raw.title,
    body: raw.body,
    ...(raw.feelingTag !== undefined ? { feelingTag: raw.feelingTag } : {}),
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(typeof raw.isSample === 'boolean' ? { isSample: raw.isSample } : {}),
  };
}

const VALID_NOTIFICATION_TYPES = new Set<StaffNotificationType>([
  'reflection_created',
  'reflection_updated',
  'staff_note_created',
  'note_comment_added',
  'note_reply_added',
]);

function validateStaffNoteReply(raw: unknown): StaffNoteReply | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    typeof raw.authorStaffId !== 'string' ||
    typeof raw.authorName !== 'string' ||
    typeof raw.body !== 'string' ||
    typeof raw.createdAt !== 'string'
  ) {
    return null;
  }
  return {
    id: raw.id,
    authorStaffId: raw.authorStaffId,
    authorName: raw.authorName,
    body: raw.body,
    createdAt: raw.createdAt,
  };
}

function validateStaffNoteComment(raw: unknown): StaffNoteComment | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    typeof raw.authorStaffId !== 'string' ||
    typeof raw.authorName !== 'string' ||
    typeof raw.body !== 'string' ||
    typeof raw.createdAt !== 'string'
  ) {
    return null;
  }
  const replies: StaffNoteReply[] = [];
  if (Array.isArray(raw.replies)) {
    for (const item of raw.replies) {
      const r = validateStaffNoteReply(item);
      if (!r) return null;
      replies.push(r);
    }
  }
  return {
    id: raw.id,
    authorStaffId: raw.authorStaffId,
    authorName: raw.authorName,
    body: raw.body,
    createdAt: raw.createdAt,
    replies,
  };
}

function validateStaffNote(raw: unknown): StaffNote | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.childId) ||
    typeof raw.dateKey !== 'string' ||
    typeof raw.authorName !== 'string' ||
    typeof raw.observation !== 'string' ||
    typeof raw.interaction !== 'string' ||
    typeof raw.handover !== 'string' ||
    typeof raw.freeNote !== 'string' ||
    typeof raw.createdAt !== 'string' ||
    typeof raw.updatedAt !== 'string'
  ) {
    return null;
  }

  let comments: StaffNoteComment[] | undefined;
  if (Array.isArray(raw.comments)) {
    const parsedComments: StaffNoteComment[] = [];
    for (const item of raw.comments) {
      const c = validateStaffNoteComment(item);
      if (!c) return null;
      parsedComments.push(c);
    }
    comments = parsedComments;
  }

  return {
    id: raw.id,
    childId: raw.childId,
    dateKey: raw.dateKey,
    ...(typeof raw.authorStaffId === 'string' && raw.authorStaffId.length > 0
      ? { authorStaffId: raw.authorStaffId }
      : {}),
    authorName: raw.authorName,
    observation: raw.observation,
    interaction: raw.interaction,
    handover: raw.handover,
    freeNote: raw.freeNote,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    ...(comments !== undefined ? { comments } : {}),
    ...(typeof raw.isSample === 'boolean' ? { isSample: raw.isSample } : {}),
  };
}

function validateSecretAccessLog(raw: unknown): SecretAccessLog | null {
  if (!isRecord(raw)) return null;
  if (
    !isNonEmptyString(raw.id) ||
    !isNonEmptyString(raw.childId) ||
    typeof raw.childName !== 'string' ||
    typeof raw.staffName !== 'string' ||
    typeof raw.reason !== 'string' ||
    typeof raw.accessedAt !== 'string'
  ) {
    return null;
  }

  return {
    id: raw.id,
    childId: raw.childId,
    childName: raw.childName,
    ...(typeof raw.staffUid === 'string' && raw.staffUid.length > 0
      ? { staffUid: raw.staffUid }
      : {}),
    staffName: raw.staffName,
    reason: raw.reason,
    accessedAt: raw.accessedAt,
    ...(typeof raw.isSample === 'boolean' ? { isSample: raw.isSample } : {}),
  };
}

function validateStaffMember(raw: unknown): StaffMember | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.id) || typeof raw.name !== 'string') {
    return null;
  }
  const password =
    typeof raw.password === 'string' && raw.password.length > 0
      ? raw.password
      : undefined;
  const affiliationId =
    typeof raw.affiliationId === 'string' && raw.affiliationId.length > 0
      ? raw.affiliationId
      : undefined;
  const uid =
    typeof raw.uid === 'string' && raw.uid.length > 0 ? raw.uid : undefined;
  const email =
    typeof raw.email === 'string' && raw.email.length > 0 ? raw.email : undefined;
  const role =
    raw.role === 'admin' || raw.role === 'staff' ? raw.role : undefined;
  const createdAt =
    typeof raw.createdAt === 'string' ? raw.createdAt : undefined;
  return {
    id: raw.id,
    name: raw.name,
    ...(uid !== undefined ? { uid } : {}),
    ...(email !== undefined ? { email } : {}),
    ...(role !== undefined ? { role } : {}),
    ...(password !== undefined ? { password } : {}),
    ...(affiliationId !== undefined ? { affiliationId } : {}),
    ...(createdAt !== undefined ? { createdAt } : {}),
  };
}

function validateAffiliation(raw: unknown): Affiliation | null {
  if (!isRecord(raw)) return null;
  if (!isNonEmptyString(raw.id) || typeof raw.name !== 'string') {
    return null;
  }
  return { id: raw.id, name: raw.name };
}

function validateStaffReadState(
  raw: unknown
): Record<string, Record<string, StaffChildReadMarker>> {
  if (!isRecord(raw)) return {};
  const result: Record<string, Record<string, StaffChildReadMarker>> = {};
  for (const [staffId, childMap] of Object.entries(raw)) {
    if (!isRecord(childMap)) continue;
    const validChildren: Record<string, StaffChildReadMarker> = {};
    for (const [childId, marker] of Object.entries(childMap)) {
      if (!isRecord(marker)) continue;
      const entry: StaffChildReadMarker = {};
      if (typeof marker.lastSeenReflectionAt === 'string') {
        entry.lastSeenReflectionAt = marker.lastSeenReflectionAt;
      }
      if (typeof marker.lastSeenStaffNoteAt === 'string') {
        entry.lastSeenStaffNoteAt = marker.lastSeenStaffNoteAt;
      }
      validChildren[childId] = entry;
    }
    result[staffId] = validChildren;
  }
  return result;
}

function validateNoteCommentReadState(
  raw: unknown
): Record<string, Record<string, StaffNoteCommentReadMarker>> {
  if (!isRecord(raw)) return {};
  const result: Record<string, Record<string, StaffNoteCommentReadMarker>> = {};
  for (const [staffId, noteMap] of Object.entries(raw)) {
    if (!isRecord(noteMap)) continue;
    const validNotes: Record<string, StaffNoteCommentReadMarker> = {};
    for (const [noteId, marker] of Object.entries(noteMap)) {
      if (!isRecord(marker)) continue;
      const entry: StaffNoteCommentReadMarker = {};
      if (typeof marker.lastSeenCommentAt === 'string') {
        entry.lastSeenCommentAt = marker.lastSeenCommentAt;
      }
      if (typeof marker.lastSeenReplyAt === 'string') {
        entry.lastSeenReplyAt = marker.lastSeenReplyAt;
      }
      validNotes[noteId] = entry;
    }
    result[staffId] = validNotes;
  }
  return result;
}

function validateNotifications(raw: unknown): StaffNotification[] {
  if (!Array.isArray(raw)) return [];
  const items: StaffNotification[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    if (
      !isNonEmptyString(item.id) ||
      typeof item.type !== 'string' ||
      !VALID_NOTIFICATION_TYPES.has(item.type as StaffNotificationType) ||
      !isNonEmptyString(item.childId) ||
      typeof item.childName !== 'string' ||
      typeof item.actorName !== 'string' ||
      typeof item.createdAt !== 'string'
    ) {
      continue;
    }
    items.push({
      id: item.id,
      type: item.type as StaffNotificationType,
      childId: item.childId,
      childName: item.childName,
      actorName: item.actorName,
      ...(typeof item.actorStaffId === 'string' && item.actorStaffId.length > 0
        ? { actorStaffId: item.actorStaffId }
        : {}),
      ...(typeof item.noteId === 'string' && item.noteId.length > 0
        ? { noteId: item.noteId }
        : {}),
      ...(typeof item.reflectionId === 'string' && item.reflectionId.length > 0
        ? { reflectionId: item.reflectionId }
        : {}),
      ...(typeof item.commentId === 'string' && item.commentId.length > 0
        ? { commentId: item.commentId }
        : {}),
      ...(typeof item.replyId === 'string' && item.replyId.length > 0
        ? { replyId: item.replyId }
        : {}),
      ...(typeof item.preview === 'string' ? { preview: item.preview } : {}),
      createdAt: item.createdAt,
    });
  }
  return items;
}

function validateNotificationReadState(
  raw: unknown
): Record<string, Record<string, string>> {
  if (!isRecord(raw)) return {};
  const result: Record<string, Record<string, string>> = {};
  for (const [staffId, notifMap] of Object.entries(raw)) {
    if (!isRecord(notifMap)) continue;
    const validMap: Record<string, string> = {};
    for (const [notifId, readAt] of Object.entries(notifMap)) {
      if (typeof readAt === 'string') {
        validMap[notifId] = readAt;
      }
    }
    result[staffId] = validMap;
  }
  return result;
}

export function validateAppDataState(
  raw: unknown
): { ok: true; data: AppDataState } | { ok: false; error: string } {
  if (!isRecord(raw) || raw.schemaVersion !== 1) {
    return { ok: false, error: 'データ本体（data）の形式が不正です。' };
  }

  if (
    !Array.isArray(raw.children) ||
    !Array.isArray(raw.reflections) ||
    !Array.isArray(raw.secretEntries) ||
    !Array.isArray(raw.staffNotes) ||
    !Array.isArray(raw.secretAccessLogs) ||
    !Array.isArray(raw.staffMembers)
  ) {
    return { ok: false, error: '必要なデータ配列が不足しています。' };
  }

  const affiliations: Affiliation[] = [];
  if (Array.isArray(raw.affiliations)) {
    for (const item of raw.affiliations) {
      const v = validateAffiliation(item);
      if (!v) return { ok: false, error: '所属データの形式が不正です。' };
      affiliations.push(v);
    }
  }

  const children: ChildProfile[] = [];
  for (const item of raw.children) {
    const v = validateChildProfile(item);
    if (!v) return { ok: false, error: 'こどもプロフィールの形式が不正です。' };
    children.push(v);
  }

  const reflections: ReflectionEntry[] = [];
  for (const item of raw.reflections) {
    const v = validateReflectionEntry(item);
    if (!v) return { ok: false, error: 'こどもの記録データの形式が不正です。' };
    reflections.push(v);
  }

  const secretEntries: SecretPocketEntry[] = [];
  for (const item of raw.secretEntries) {
    const v = validateSecretEntry(item);
    if (!v) return { ok: false, error: '秘密ポケットデータの形式が不正です。' };
    secretEntries.push(v);
  }

  const staffNotes: StaffNote[] = [];
  for (const item of raw.staffNotes) {
    const v = validateStaffNote(item);
    if (!v) return { ok: false, error: '育成記録データの形式が不正です。' };
    staffNotes.push(v);
  }

  const secretAccessLogs: SecretAccessLog[] = [];
  for (const item of raw.secretAccessLogs) {
    const v = validateSecretAccessLog(item);
    if (!v) return { ok: false, error: '秘密ポケット参照ログの形式が不正です。' };
    secretAccessLogs.push(v);
  }

  const staffMembers: StaffMember[] = [];
  for (const item of raw.staffMembers) {
    const v = validateStaffMember(item);
    if (!v) return { ok: false, error: '支援者リストの形式が不正です。' };
    staffMembers.push(v);
  }

  const staffReadState = validateStaffReadState(raw.staffReadState);
  const noteCommentReadState = validateNoteCommentReadState(raw.noteCommentReadState);
  const notifications = validateNotifications(raw.notifications);
  const notificationReadState = validateNotificationReadState(raw.notificationReadState);

  return {
    ok: true,
    data: {
      schemaVersion: 1,
      affiliations,
      children,
      reflections,
      secretEntries,
      staffNotes,
      secretAccessLogs,
      staffMembers,
      staffReadState,
      noteCommentReadState,
      notifications,
      notificationReadState,
    },
  };
}

export function validateDrivePayload(
  raw: unknown
): { ok: true; payload: DriveBackupPayload } | { ok: false; error: string } {
  if (!isRecord(raw)) {
    return {
      ok: false,
      error: 'バックアップデータの形式が不正です（オブジェクトではありません）。',
    };
  }

  if (raw.schemaVersion !== 1 || raw.appId !== 'kokoro-hoshizora-note') {
    return {
      ok: false,
      error: '「こころの星空ノート」の対応形式ではないデータです。',
    };
  }

  if (typeof raw.exportedAt !== 'string' || Number.isNaN(Date.parse(raw.exportedAt))) {
    return { ok: false, error: '作成日時（exportedAt）が不正です。' };
  }

  if (typeof raw.deviceId !== 'string' || raw.deviceId.trim().length === 0) {
    return { ok: false, error: '端末ID（deviceId）が不正です。' };
  }

  const dataCheck = validateAppDataState(raw.data);
  if (!dataCheck.ok) {
    return dataCheck;
  }

  return {
    ok: true,
    payload: {
      schemaVersion: 1,
      appId: 'kokoro-hoshizora-note',
      exportedAt: raw.exportedAt,
      deviceId: raw.deviceId,
      data: dataCheck.data,
    },
  };
}

export async function upsertBackupFile(
  accessToken: string,
  folderId: string,
  fileName: string,
  payload: DriveBackupPayload,
  existingFileId?: string
): Promise<string> {
  const jsonContent = JSON.stringify(payload, null, 2);

  if (existingFileId) {
    const res = await driveFetch(
      `${DRIVE_UPLOAD_API}/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id`,
      accessToken,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: jsonContent,
      }
    );
    const updated = (await res.json()) as { id?: string };
    return updated.id || existingFileId;
  }

  const boundary = `-------kokoro_note_boundary_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const metadata = JSON.stringify({
    name: fileName,
    parents: [folderId],
    mimeType: 'application/json',
  });

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  const created = (await res.json()) as { id?: string };
  if (!created.id) {
    throw new DriveApiError(
      'UNKNOWN',
      'Googleドライブへのデータ保存に失敗しました。'
    );
  }
  return created.id;
}

export async function deleteFilePermanently(
  accessToken: string,
  fileId: string
): Promise<void> {
  await driveFetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}

export async function pruneDailyBackups(
  accessToken: string,
  folderId: string
): Promise<void> {
  const { dailyFiles } = await listBackupFiles(accessToken, folderId);
  const validDailyFiles = dailyFiles.filter((file) => DAILY_BACKUP_REGEX.test(file.name));
  const filesToDelete = validDailyFiles.slice(MAX_DAILY_BACKUPS);

  for (const file of filesToDelete) {
    if (!DAILY_BACKUP_REGEX.test(file.name)) continue;
    await deleteFilePermanently(accessToken, file.id);
  }
}

export async function pruneBeforeRestoreBackups(
  accessToken: string,
  folderId: string
): Promise<void> {
  const { beforeRestoreFiles } = await listBackupFiles(accessToken, folderId);
  const validFiles = beforeRestoreFiles.filter((file) =>
    BEFORE_RESTORE_REGEX.test(file.name)
  );
  const filesToDelete = validFiles.slice(MAX_BEFORE_RESTORE_BACKUPS);

  for (const file of filesToDelete) {
    if (!BEFORE_RESTORE_REGEX.test(file.name)) continue;
    await deleteFilePermanently(accessToken, file.id);
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof DriveApiError) {
    return error.userMessage;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Googleドライブとの通信に失敗しました。';
}
