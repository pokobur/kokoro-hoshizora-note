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

export interface StaffNote {
  id: string;
  childId: string;
  dateKey: string;
  authorName: string;
  observation: string;
  interaction: string;
  handover: string;
  freeNote: string;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
}

export interface SecretAccessLog {
  id: string;
  childId: string;
  childName: string;
  staffName: string;
  reason: string;
  accessedAt: string;
  isSample?: boolean;
}

export interface StaffMember {
  id: string;
  name: string;
  password: string;
  affiliationId?: string;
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
}
