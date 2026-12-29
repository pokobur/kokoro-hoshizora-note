export type DepthLevel = 'light' | 'normal' | 'deep';

export type PasscodeSymbolId =
  | 'moon'
  | 'star'
  | 'bird'
  | 'leaf'
  | 'wave'
  | 'flower'
  | 'candle'
  | 'book'
  | 'key';

export type StaffRole = 'admin' | 'staff';

export interface FacilityInfo {
  id: string;
  name: string;
  facilityCode: string;
  createdAt: string;
  createdByUid: string;
}

export interface StaffUserProfile {
  uid: string;
  facilityId: string;
  name: string;
  email: string;
  role: StaffRole;
  affiliationId?: string;
  createdAt: string;
}

export interface Affiliation {
  id: string;
  name: string;
}

export interface StaffChildReadMarker {
  lastSeenReflectionAt?: string;
  lastSeenStaffNoteAt?: string;
}

export interface ChildProfile {
  id: string;
  name: string;
  gradeLabel: string;
  preschoolAge?: number;
  gradeBaseFiscalYear?: number;
  affiliationId?: string;
  passcode: PasscodeSymbolId[];
  customFeelings: string[];
  secretEntryCount?: number;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface ReflectionEntry {
  id: string;
  childId: string;
  recordedAt: string;
  dateKey: string;
  depth: DepthLevel;
  weathers: string[];
  feelings: string[];
  scenes: string[];
  sceneNote: string;
  bodyFeelings: string[];
  bodyNote: string;
  innerPrompt: string;
  innerAnswer: string;
  helpOrShowTags: string[];
  helpOrShowNote: string;
  tomorrowWishTags: string[];
  tomorrowWishNote: string;
  freeNote: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface SecretPocketEntry {
  id: string;
  childId: string;
  recordedAt: string;
  dateKey: string;
  title: string;
  body: string;
  feelingTag?: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface StaffNoteReply {
  id: string;
  authorStaffId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface StaffNoteComment {
  id: string;
  authorStaffId: string;
  authorName: string;
  body: string;
  createdAt: string;
  replies: StaffNoteReply[];
}

export interface StaffNote {
  id: string;
  childId: string;
  dateKey: string;
  authorStaffId?: string;
  authorName: string;
  observation: string;
  interaction: string;
  handover: string;
  freeNote: string;
  createdAt: string;
  updatedAt: string;
  comments?: StaffNoteComment[];
  isSample?: boolean;
}

export interface StaffNoteCommentReadMarker {
  lastSeenCommentAt?: string;
  lastSeenReplyAt?: string;
}

export type StaffNotificationType =
  | 'reflection_created'
  | 'reflection_updated'
  | 'staff_note_created'
  | 'note_comment_added'
  | 'note_reply_added';

export interface StaffNotification {
  id: string;
  type: StaffNotificationType;
  childId: string;
  childName: string;
  actorName: string;
  actorStaffId?: string;
  noteId?: string;
  reflectionId?: string;
  commentId?: string;
  replyId?: string;
  preview?: string;
  createdAt: string;
}

export interface SecretAccessLog {
  id: string;
  childId: string;
  childName: string;
  staffUid?: string;
  staffName: string;
  reason: string;
  accessedAt: string;
  isSample?: boolean;
}

export interface StaffMember {
  id: string;
  uid?: string;
  name: string;
  email?: string;
  role?: StaffRole;
  password?: string;
  affiliationId?: string;
  createdAt?: string;
}

export interface AppDataState {
  schemaVersion: 1;
  affiliations: Affiliation[];
  children: ChildProfile[];
  reflections: ReflectionEntry[];
  secretEntries: SecretPocketEntry[];
  staffNotes: StaffNote[];
  secretAccessLogs: SecretAccessLog[];
  staffMembers: StaffMember[];
  staffReadState: Record<string, Record<string, StaffChildReadMarker>>;
  noteCommentReadState: Record<string, Record<string, StaffNoteCommentReadMarker>>;
  notifications: StaffNotification[];
  notificationReadState: Record<string, Record<string, string>>;
}
