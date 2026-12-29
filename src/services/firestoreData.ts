import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import {
  Affiliation,
  AppDataState,
  ChildProfile,
  FacilityInfo,
  PasscodeSymbolId,
  ReflectionEntry,
  SecretAccessLog,
  SecretPocketEntry,
  StaffChildReadMarker,
  StaffMember,
  StaffNote,
  StaffNoteCommentReadMarker,
  StaffNotification,
  StaffRole,
  StaffUserProfile,
} from '../types/models';
import { generateId } from '../utils/id';
import { db } from './firebase';

const LEGACY_STORAGE_KEYS = [
  'kokoro_hoshizora_note_data_v1',
  'kokoro_hoshizora_note_pending_sync',
  'kokoro_note_sample_purged_v1',
  'kokoro_note_device_id',
  'kokoro_note_last_backup_at',
  'kokoro_note_last_synced_exported_at',
  'kokoro_note_google_client_id',
] as const;

const FACILITY_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeFacilityCode(raw: string): string {
  return raw.trim().replace(/[-\s]/g, '').toUpperCase();
}

export function generateFacilityCode(): string {
  let result = '';
  for (let i = 0; i < 8; i += 1) {
    result +=
      FACILITY_CODE_CHARS[Math.floor(Math.random() * FACILITY_CODE_CHARS.length)];
  }
  return result;
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        cleaned[key] = stripUndefined(val);
      }
    }
    return cleaned as T;
  }
  return value;
}

async function commitOperations(
  operations: Array<(batch: WriteBatch) => void>
): Promise<void> {
  const CHUNK_SIZE = 380;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = operations.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

export async function fetchStaffUserProfile(
  uid: string
): Promise<StaffUserProfile | null> {
  const snap = await getDoc(doc(db, 'userProfiles', uid));
  if (!snap.exists()) return null;
  return snap.data() as StaffUserProfile;
}

export async function fetchFacilityInfo(
  facilityId: string
): Promise<FacilityInfo | null> {
  const snap = await getDoc(doc(db, 'facilities', facilityId));
  if (!snap.exists()) return null;
  return snap.data() as FacilityInfo;
}

export async function createFacilityWithAdmin(params: {
  uid: string;
  facilityName: string;
  staffName: string;
  email: string;
}): Promise<{
  facility: FacilityInfo;
  profile: StaffUserProfile;
  staffMember: StaffMember;
}> {
  const now = new Date().toISOString();
  const facilityId = generateId('fac');

  let facilityCode = generateFacilityCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, 'facilityCodes', facilityCode));
    if (!existing.exists()) break;
    facilityCode = generateFacilityCode();
  }

  const facility: FacilityInfo = {
    id: facilityId,
    name: params.facilityName.trim(),
    facilityCode,
    createdAt: now,
    createdByUid: params.uid,
  };

  const profile: StaffUserProfile = {
    uid: params.uid,
    facilityId,
    name: params.staffName.trim(),
    email: params.email.trim(),
    role: 'admin',
    createdAt: now,
  };

  const staffMember: StaffMember = {
    id: params.uid,
    uid: params.uid,
    name: params.staffName.trim(),
    email: params.email.trim(),
    role: 'admin',
    createdAt: now,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'facilities', facilityId), stripUndefined(facility));
  batch.set(doc(db, 'facilityCodes', facilityCode), {
    facilityId,
    facilityName: facility.name,
    createdAt: now,
  });
  batch.set(doc(db, 'userProfiles', params.uid), stripUndefined(profile));
  batch.set(
    doc(db, 'facilities', facilityId, 'staffMembers', params.uid),
    stripUndefined(staffMember)
  );
  await batch.commit();

  return { facility, profile, staffMember };
}

export async function resolveFacilityByCode(rawCode: string): Promise<{
  facilityId: string;
  facilityName: string;
  facilityCode: string;
} | null> {
  const code = normalizeFacilityCode(rawCode);
  if (!code) return null;
  const snap = await getDoc(doc(db, 'facilityCodes', code));
  if (!snap.exists()) return null;
  const data = snap.data() as { facilityId: string; facilityName: string };
  return {
    facilityId: data.facilityId,
    facilityName: data.facilityName,
    facilityCode: code,
  };
}

export async function bindKioskFacilitySession(params: {
  facilityId: string;
  anonUid: string;
  facilityCode: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'facilities', params.facilityId, 'kioskSessions', params.anonUid),
    {
      uid: params.anonUid,
      facilityId: params.facilityId,
      facilityCode: params.facilityCode,
      activeChildId: null,
      passcodeAttempt: [],
      verifiedAt: null,
      updatedAt: now,
    }
  );
}

export async function enterKioskChildSession(params: {
  facilityId: string;
  anonUid: string;
  facilityCode: string;
  childId: string;
  passcodeAttempt: PasscodeSymbolId[];
}): Promise<void> {
  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'facilities', params.facilityId, 'kioskSessions', params.anonUid),
    {
      uid: params.anonUid,
      facilityId: params.facilityId,
      facilityCode: params.facilityCode,
      activeChildId: params.childId,
      passcodeAttempt: [...params.passcodeAttempt],
      verifiedAt: now,
      updatedAt: now,
    }
  );
}

export async function clearKioskChildSession(params: {
  facilityId: string;
  anonUid: string;
  facilityCode: string;
}): Promise<void> {
  const now = new Date().toISOString();
  await setDoc(
    doc(db, 'facilities', params.facilityId, 'kioskSessions', params.anonUid),
    {
      uid: params.anonUid,
      facilityId: params.facilityId,
      facilityCode: params.facilityCode,
      activeChildId: null,
      passcodeAttempt: [],
      verifiedAt: null,
      updatedAt: now,
    }
  );
}

export async function deleteKioskSession(
  facilityId: string,
  anonUid: string
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'facilities', facilityId, 'kioskSessions', anonUid));
  } catch {
    // Best-effort cleanup
  }
}

export async function createStaffMemberInFirestore(params: {
  facilityId: string;
  uid: string;
  name: string;
  email: string;
  role: StaffRole;
  affiliationId?: string;
}): Promise<StaffMember> {
  const now = new Date().toISOString();
  const profile: StaffUserProfile = {
    uid: params.uid,
    facilityId: params.facilityId,
    name: params.name.trim(),
    email: params.email.trim(),
    role: params.role,
    ...(params.affiliationId ? { affiliationId: params.affiliationId } : {}),
    createdAt: now,
  };
  const member: StaffMember = {
    id: params.uid,
    uid: params.uid,
    name: params.name.trim(),
    email: params.email.trim(),
    role: params.role,
    ...(params.affiliationId ? { affiliationId: params.affiliationId } : {}),
    createdAt: now,
  };
  const batch = writeBatch(db);
  batch.set(doc(db, 'userProfiles', params.uid), stripUndefined(profile));
  batch.set(
    doc(db, 'facilities', params.facilityId, 'staffMembers', params.uid),
    stripUndefined(member)
  );
  await batch.commit();
  return member;
}

export async function updateStaffMemberInFirestore(params: {
  facilityId: string;
  staffUid: string;
  currentMember: StaffMember;
  name: string;
  affiliationId?: string;
  role?: StaffRole;
}): Promise<void> {
  const trimmedName = params.name.trim();
  const nextRole = params.role ?? params.currentMember.role ?? 'staff';
  const batch = writeBatch(db);
  const memberPayload: StaffMember = {
    ...params.currentMember,
    name: trimmedName,
    role: nextRole,
  };
  if (params.affiliationId && params.affiliationId.trim()) {
    memberPayload.affiliationId = params.affiliationId.trim();
  } else {
    delete memberPayload.affiliationId;
  }

  batch.set(
    doc(db, 'facilities', params.facilityId, 'staffMembers', params.staffUid),
    stripUndefined(memberPayload)
  );

  const profileUpdates: Record<string, unknown> = {
    name: trimmedName,
    role: nextRole,
    affiliationId:
      params.affiliationId && params.affiliationId.trim()
        ? params.affiliationId.trim()
        : null,
  };
  batch.update(doc(db, 'userProfiles', params.staffUid), profileUpdates);
  await batch.commit();
}

export async function deleteStaffMemberInFirestore(
  facilityId: string,
  staffUid: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'facilities', facilityId, 'staffMembers', staffUid));
  batch.delete(doc(db, 'facilities', facilityId, 'staffReadStates', staffUid));
  batch.delete(doc(db, 'userProfiles', staffUid));
  await batch.commit();
}

export async function unlockSecretPocketWithLog(params: {
  facilityId: string;
  childId: string;
  childName: string;
  staffUid: string;
  staffName: string;
  reason: string;
}): Promise<{ log: SecretAccessLog; entries: SecretPocketEntry[] }> {
  const now = new Date().toISOString();
  const trimmedReason = params.reason.trim();
  const log: SecretAccessLog = {
    id: generateId('log'),
    childId: params.childId,
    childName: params.childName,
    staffUid: params.staffUid,
    staffName: params.staffName,
    reason: trimmedReason,
    accessedAt: now,
  };

  const batch = writeBatch(db);
  batch.set(
    doc(db, 'facilities', params.facilityId, 'secretAccessLogs', log.id),
    stripUndefined(log)
  );
  batch.set(
    doc(
      db,
      'facilities',
      params.facilityId,
      'secretAccessGrants',
      `${params.staffUid}_${params.childId}`
    ),
    {
      staffUid: params.staffUid,
      childId: params.childId,
      logId: log.id,
      reason: trimmedReason,
      grantedAt: now,
    }
  );
  await batch.commit();

  const entriesSnap = await getDocs(
    query(
      collection(db, 'facilities', params.facilityId, 'secretEntries'),
      where('childId', '==', params.childId)
    )
  );
  const entries = entriesSnap.docs.map((d) => d.data() as SecretPocketEntry);
  return { log, entries };
}

export async function lockSecretPocketGrant(
  facilityId: string,
  staffUid: string,
  childId: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(
        db,
        'facilities',
        facilityId,
        'secretAccessGrants',
        `${staffUid}_${childId}`
      )
    );
  } catch {
    // Ignore if already deleted
  }
}

export async function saveStaffReadStateDoc(params: {
  facilityId: string;
  staffUid: string;
  childReadState: Record<string, StaffChildReadMarker>;
  noteCommentReadState: Record<string, StaffNoteCommentReadMarker>;
  notificationReadState: Record<string, string>;
}): Promise<void> {
  await setDoc(
    doc(db, 'facilities', params.facilityId, 'staffReadStates', params.staffUid),
    stripUndefined({
      childReadState: params.childReadState,
      noteCommentReadState: params.noteCommentReadState,
      notificationReadState: params.notificationReadState,
      updatedAt: new Date().toISOString(),
    })
  );
}

export function readLegacyLocalStorageData(
  validateFn: (raw: unknown) => { ok: true; data: AppDataState } | { ok: false; error: string }
): AppDataState | null {
  try {
    const raw = localStorage.getItem('kokoro_hoshizora_note_data_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const validated = validateFn(parsed);
    if (!validated.ok) return null;
    const d = validated.data;
    const hasContent =
      d.affiliations.length > 0 ||
      d.children.length > 0 ||
      d.reflections.length > 0 ||
      d.secretEntries.length > 0 ||
      d.staffNotes.length > 0 ||
      d.secretAccessLogs.length > 0;
    return hasContent ? d : null;
  } catch {
    return null;
  }
}

export function clearLegacyLocalStorageData(): void {
  try {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage removal errors
  }
}

export async function migrateLegacyDataToFirestore(params: {
  facilityId: string;
  staffUid: string;
  legacy: AppDataState;
}): Promise<{ children: number; reflections: number; staffNotes: number }> {
  const { facilityId, staffUid, legacy } = params;
  const ops: Array<(batch: WriteBatch) => void> = [];
  const validChildIds = new Set(legacy.children.map((c) => c.id));

  for (const aff of legacy.affiliations) {
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'affiliations', aff.id),
        stripUndefined(aff)
      )
    );
  }

  const secretCountByChild = new Map<string, number>();
  for (const sec of legacy.secretEntries) {
    if (!validChildIds.has(sec.childId)) continue;
    secretCountByChild.set(
      sec.childId,
      (secretCountByChild.get(sec.childId) ?? 0) + 1
    );
  }

  // Write children before dependent documents so batch chunking satisfies exists/existsAfter checks
  for (const child of legacy.children) {
    const withCount: ChildProfile = {
      ...child,
      secretEntryCount:
        child.secretEntryCount ?? secretCountByChild.get(child.id) ?? 0,
    };
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'children', child.id),
        stripUndefined(withCount)
      )
    );
  }

  for (const sec of legacy.secretEntries) {
    if (!validChildIds.has(sec.childId)) continue;
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'secretEntries', sec.id),
        stripUndefined(sec)
      )
    );
  }

  for (const ref of legacy.reflections) {
    if (!validChildIds.has(ref.childId)) continue;
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'reflections', ref.id),
        stripUndefined(ref)
      )
    );
  }

  for (const note of legacy.staffNotes) {
    if (!validChildIds.has(note.childId)) continue;
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'staffNotes', note.id),
        stripUndefined(note)
      )
    );
  }

  for (const notif of legacy.notifications ?? []) {
    if (!validChildIds.has(notif.childId)) continue;
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'notifications', notif.id),
        stripUndefined(notif)
      )
    );
  }

  for (const log of legacy.secretAccessLogs) {
    if (!log.reason.trim() || !validChildIds.has(log.childId)) continue;
    const migratedLog: SecretAccessLog = {
      ...log,
      staffUid,
    };
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'secretAccessLogs', migratedLog.id),
        stripUndefined(migratedLog)
      )
    );
  }

  await commitOperations(ops);

  return {
    children: legacy.children.length,
    reflections: legacy.reflections.length,
    staffNotes: legacy.staffNotes.length,
  };
}

export async function clearFacilityContentForRestore(
  facilityId: string,
  staffMembers: StaffMember[]
): Promise<void> {
  const ops: Array<(batch: WriteBatch) => void> = [];
  const collectionsToDelete = [
    'affiliations',
    'children',
    'reflections',
    'staffNotes',
    'notifications',
  ] as const;

  for (const colName of collectionsToDelete) {
    const snap = await getDocs(collection(db, 'facilities', facilityId, colName));
    for (const d of snap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
  }

  for (const member of staffMembers) {
    const nextMember: StaffMember = { ...member };
    delete nextMember.affiliationId;
    ops.push((b) =>
      b.set(
        doc(db, 'facilities', facilityId, 'staffMembers', member.id),
        stripUndefined(nextMember)
      )
    );
    ops.push((b) =>
      b.update(doc(db, 'userProfiles', member.id), { affiliationId: null })
    );
    ops.push((b) =>
      b.delete(doc(db, 'facilities', facilityId, 'staffReadStates', member.id))
    );
  }

  await commitOperations(ops);
}

export async function deleteFacilityAndAllData(params: {
  facility: FacilityInfo;
  adminUid: string;
}): Promise<void> {
  const { facility, adminUid } = params;
  const facilityId = facility.id;

  // Step 1: Mark facility as resetting so admin cleanup rules take effect atomically
  await updateDoc(doc(db, 'facilities', facilityId), {
    resetInProgress: true,
  });

  // Step 2: Collect deletes across all facility subcollections + other staff profiles + facilityCode
  const ops: Array<(batch: WriteBatch) => void> = [];
  const subcollections = [
    'affiliations',
    'children',
    'reflections',
    'staffNotes',
    'secretEntries',
    'secretAccessLogs',
    'secretAccessGrants',
    'notifications',
    'staffReadStates',
    'kioskSessions',
  ] as const;

  for (const colName of subcollections) {
    const snap = await getDocs(collection(db, 'facilities', facilityId, colName));
    for (const d of snap.docs) {
      ops.push((b) => b.delete(d.ref));
    }
  }

  const staffSnap = await getDocs(
    collection(db, 'facilities', facilityId, 'staffMembers')
  );
  for (const d of staffSnap.docs) {
    ops.push((b) => b.delete(d.ref));
    if (d.id !== adminUid) {
      ops.push((b) => b.delete(doc(db, 'userProfiles', d.id)));
    }
  }

  if (facility.facilityCode) {
    ops.push((b) => b.delete(doc(db, 'facilityCodes', facility.facilityCode)));
  }

  await commitOperations(ops);

  // Step 3: Delete facility doc and admin userProfile together in one final atomic batch
  const finalBatch = writeBatch(db);
  finalBatch.delete(doc(db, 'facilities', facilityId));
  finalBatch.delete(doc(db, 'userProfiles', adminUid));
  await finalBatch.commit();
}

export async function writeRestoredDataToFirestore(params: {
  facilityId: string;
  staffUid: string;
  existingStaffMembers: StaffMember[];
  restored: AppDataState;
}): Promise<void> {
  const { facilityId, staffUid, existingStaffMembers, restored } = params;

  await clearFacilityContentForRestore(facilityId, existingStaffMembers);

  await migrateLegacyDataToFirestore({
    facilityId,
    staffUid,
    legacy: restored,
  });

  // Persist current staff member's read markers from the restored payload if present
  const childReadState = restored.staffReadState?.[staffUid] ?? {};
  const noteCommentReadState = restored.noteCommentReadState?.[staffUid] ?? {};
  const notificationReadState = restored.notificationReadState?.[staffUid] ?? {};
  await saveStaffReadStateDoc({
    facilityId,
    staffUid,
    childReadState,
    noteCommentReadState,
    notificationReadState,
  });
}

export async function updateChildFields(
  facilityId: string,
  childId: string,
  fields: Record<string, unknown>
): Promise<void> {
  await updateDoc(
    doc(db, 'facilities', facilityId, 'children', childId),
    stripUndefined(fields)
  );
}

export async function saveAffiliationDoc(
  facilityId: string,
  affiliation: Affiliation
): Promise<void> {
  await setDoc(
    doc(db, 'facilities', facilityId, 'affiliations', affiliation.id),
    stripUndefined(affiliation)
  );
}

export async function deleteAffiliationCascade(params: {
  facilityId: string;
  affiliationId: string;
  affectedChildIds: string[];
  affectedStaffIds: string[];
}): Promise<void> {
  const now = new Date().toISOString();
  const ops: Array<(batch: WriteBatch) => void> = [
    (b) =>
      b.delete(
        doc(db, 'facilities', params.facilityId, 'affiliations', params.affiliationId)
      ),
  ];
  for (const childId of params.affectedChildIds) {
    ops.push((b) =>
      b.update(doc(db, 'facilities', params.facilityId, 'children', childId), {
        affiliationId: null,
        updatedAt: now,
      })
    );
  }
  for (const memberId of params.affectedStaffIds) {
    ops.push((b) =>
      b.update(doc(db, 'facilities', params.facilityId, 'staffMembers', memberId), {
        affiliationId: null,
      })
    );
    ops.push((b) =>
      b.update(doc(db, 'userProfiles', memberId), { affiliationId: null })
    );
  }
  await commitOperations(ops);
}

export async function deleteChildCascade(params: {
  facilityId: string;
  childId: string;
  reflectionIds: string[];
  noteIds: string[];
  notificationIds: string[];
}): Promise<void> {
  const ops: Array<(batch: WriteBatch) => void> = [
    (b) => b.delete(doc(db, 'facilities', params.facilityId, 'children', params.childId)),
  ];
  for (const rId of params.reflectionIds) {
    ops.push((b) =>
      b.delete(doc(db, 'facilities', params.facilityId, 'reflections', rId))
    );
  }
  for (const nId of params.noteIds) {
    ops.push((b) =>
      b.delete(doc(db, 'facilities', params.facilityId, 'staffNotes', nId))
    );
  }
  for (const notifId of params.notificationIds) {
    ops.push((b) =>
      b.delete(doc(db, 'facilities', params.facilityId, 'notifications', notifId))
    );
  }
  await commitOperations(ops);
}

export async function saveChildDoc(
  facilityId: string,
  child: ChildProfile
): Promise<void> {
  await setDoc(
    doc(db, 'facilities', facilityId, 'children', child.id),
    stripUndefined(child)
  );
}

export async function saveReflectionAndNotification(
  facilityId: string,
  entry: ReflectionEntry,
  notif?: StaffNotification
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'facilities', facilityId, 'reflections', entry.id),
    stripUndefined(entry)
  );
  if (notif) {
    batch.set(
      doc(db, 'facilities', facilityId, 'notifications', notif.id),
      stripUndefined(notif)
    );
  }
  await batch.commit();
}

export async function deleteReflectionAndNotifications(
  facilityId: string,
  reflectionId: string,
  notificationIds: string[]
): Promise<void> {
  const ops: Array<(batch: WriteBatch) => void> = [
    (b) => b.delete(doc(db, 'facilities', facilityId, 'reflections', reflectionId)),
  ];
  for (const nId of notificationIds) {
    ops.push((b) =>
      b.delete(doc(db, 'facilities', facilityId, 'notifications', nId))
    );
  }
  await commitOperations(ops);
}

export async function saveStaffNoteAndNotification(
  facilityId: string,
  note: StaffNote,
  notif?: StaffNotification
): Promise<void> {
  const batch = writeBatch(db);
  batch.set(
    doc(db, 'facilities', facilityId, 'staffNotes', note.id),
    stripUndefined(note)
  );
  if (notif) {
    batch.set(
      doc(db, 'facilities', facilityId, 'notifications', notif.id),
      stripUndefined(notif)
    );
  }
  await batch.commit();
}

export async function deleteStaffNoteAndNotifications(
  facilityId: string,
  noteId: string,
  notificationIds: string[]
): Promise<void> {
  const ops: Array<(batch: WriteBatch) => void> = [
    (b) => b.delete(doc(db, 'facilities', facilityId, 'staffNotes', noteId)),
  ];
  for (const nId of notificationIds) {
    ops.push((b) =>
      b.delete(doc(db, 'facilities', facilityId, 'notifications', nId))
    );
  }
  await commitOperations(ops);
}
