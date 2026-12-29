import {
  StaffNote,
  StaffNoteCommentReadMarker,
  StaffNotification,
} from '../types/models';

export function getLatestOtherCommentTimestamp(
  note: StaffNote,
  currentStaffId: string
): string | null {
  let latest: string | null = null;
  for (const comment of note.comments ?? []) {
    if (comment.authorStaffId === currentStaffId) continue;
    if (!latest || comment.createdAt > latest) {
      latest = comment.createdAt;
    }
  }
  return latest;
}

export function getLatestOtherReplyTimestamp(
  note: StaffNote,
  currentStaffId: string
): string | null {
  let latest: string | null = null;
  for (const comment of note.comments ?? []) {
    for (const reply of comment.replies ?? []) {
      if (reply.authorStaffId === currentStaffId) continue;
      if (!latest || reply.createdAt > latest) {
        latest = reply.createdAt;
      }
    }
  }
  return latest;
}

export function hasUnreadCommentsForNote(
  note: StaffNote,
  noteCommentReadState: Record<string, Record<string, StaffNoteCommentReadMarker>>,
  currentStaffId: string
): boolean {
  if (!currentStaffId) return false;
  const latest = getLatestOtherCommentTimestamp(note, currentStaffId);
  if (!latest) return false;
  const seen = noteCommentReadState[currentStaffId]?.[note.id]?.lastSeenCommentAt;
  return !seen || latest > seen;
}

export function hasUnreadRepliesForNote(
  note: StaffNote,
  noteCommentReadState: Record<string, Record<string, StaffNoteCommentReadMarker>>,
  currentStaffId: string
): boolean {
  if (!currentStaffId) return false;
  const latest = getLatestOtherReplyTimestamp(note, currentStaffId);
  if (!latest) return false;
  const seen = noteCommentReadState[currentStaffId]?.[note.id]?.lastSeenReplyAt;
  return !seen || latest > seen;
}

export function hasUnreadCommentsForChild(
  notes: StaffNote[],
  noteCommentReadState: Record<string, Record<string, StaffNoteCommentReadMarker>>,
  currentStaffId: string
): boolean {
  if (!currentStaffId) return false;
  return notes.some((note) =>
    hasUnreadCommentsForNote(note, noteCommentReadState, currentStaffId)
  );
}

export function hasUnreadRepliesForChild(
  notes: StaffNote[],
  noteCommentReadState: Record<string, Record<string, StaffNoteCommentReadMarker>>,
  currentStaffId: string
): boolean {
  if (!currentStaffId) return false;
  return notes.some((note) =>
    hasUnreadRepliesForNote(note, noteCommentReadState, currentStaffId)
  );
}

export function getNotificationsForStaff(
  notifications: StaffNotification[],
  currentStaffId: string
): StaffNotification[] {
  return notifications
    .filter((item) => !item.actorStaffId || item.actorStaffId !== currentStaffId)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function isNotificationUnread(
  notification: StaffNotification,
  notificationReadState: Record<string, Record<string, string>>,
  currentStaffId: string
): boolean {
  if (!currentStaffId) return false;
  return !notificationReadState[currentStaffId]?.[notification.id];
}

export function getUnreadNotificationCount(
  notifications: StaffNotification[],
  notificationReadState: Record<string, Record<string, string>>,
  currentStaffId: string
): number {
  if (!currentStaffId) return 0;
  return getNotificationsForStaff(notifications, currentStaffId).filter((n) =>
    isNotificationUnread(n, notificationReadState, currentStaffId)
  ).length;
}
