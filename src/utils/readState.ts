import type {
  Affiliation,
  ReflectionEntry,
  StaffChildReadMarker,
  StaffNote,
} from '../types/models';

export function getAffiliationName(
  affiliationId: string | undefined,
  affiliations: Affiliation[]
): string {
  if (!affiliationId) return '未所属';
  return affiliations.find((a) => a.id === affiliationId)?.name ?? '未所属';
}

export function getLatestReflectionTimestamp(entries: ReflectionEntry[]): string {
  let latest = '';
  for (const e of entries) {
    const ts = e.updatedAt || e.createdAt || e.recordedAt || '';
    if (ts > latest) latest = ts;
  }
  return latest;
}

export function getLatestStaffNoteTimestamp(notes: StaffNote[]): string {
  let latest = '';
  for (const n of notes) {
    const ts = n.updatedAt || n.createdAt || '';
    if (ts > latest) latest = ts;
  }
  return latest;
}

export function hasUnreadReflections(
  entries: ReflectionEntry[],
  staffReadState: Record<string, Record<string, StaffChildReadMarker>>,
  staffId: string,
  childId: string
): boolean {
  const latest = getLatestReflectionTimestamp(entries);
  if (!latest) return false;
  const lastSeen = staffReadState[staffId]?.[childId]?.lastSeenReflectionAt ?? '';
  return latest > lastSeen;
}

export function hasUnreadStaffNotes(
  notes: StaffNote[],
  staffReadState: Record<string, Record<string, StaffChildReadMarker>>,
  staffId: string,
  childId: string
): boolean {
  const latest = getLatestStaffNoteTimestamp(notes);
  if (!latest) return false;
  const lastSeen = staffReadState[staffId]?.[childId]?.lastSeenStaffNoteAt ?? '';
  return latest > lastSeen;
}
