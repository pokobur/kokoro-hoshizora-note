import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { validateAppDataState } from '../services/googleDrive';
import {
  Affiliation,
  AppDataState,
  ChildProfile,
  DepthLevel,
  PasscodeSymbolId,
  ReflectionEntry,
  SecretAccessLog,
  SecretPocketEntry,
  StaffMember,
  StaffNote,
} from '../types/models';
import { toDateKey } from '../utils/dateUtils';
import { getFiscalYear } from '../utils/gradeUtils';
import { generateId } from '../utils/id';

const DATA_STORAGE_KEY = 'kokoro_hoshizora_note_data_v1';
const PENDING_SYNC_STORAGE_KEY = 'kokoro_hoshizora_note_pending_sync';
const SAMPLE_PURGED_KEY = 'kokoro_note_sample_purged_v1';

const LEGACY_SAMPLE_STAFF_IDS = new Set(['staff_sato', 'staff_takahashi', 'staff_tanaka']);
const LEGACY_SAMPLE_AFF_IDS = new Set(['aff_hikari', 'aff_sora', 'aff_aoba']);

function createEmptyData(): AppDataState {
  return {
    schemaVersion: 1,
    affiliations: [],
    children: [],
    reflections: [],
    secretEntries: [],
    staffNotes: [],
    secretAccessLogs: [],
    staffMembers: [],
    staffReadState: {},
  };
}

export interface NewReflectionInput {
  childId: string;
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
}

export interface NewStaffNoteInput {
  childId: string;
  dateKey: string;
  authorName: string;
  observation: string;
  interaction: string;
  handover: string;
  freeNote: string;
}

interface AppDataContextType {
  data: AppDataState;
  dataRevision: number;
  hasPendingSync: boolean;
  addChild: (
    name: string,
    gradeLabel: string,
    passcode: PasscodeSymbolId[],
    preschoolAge?: number,
    affiliationId?: string
  ) => ChildProfile;
  updateChildProfile: (
    childId: string,
    updates: {
      name: string;
      gradeLabel: string;
      preschoolAge?: number;
      affiliationId?: string;
    }
  ) => void;
  deleteChild: (childId: string) => void;
  updateChildPasscode: (childId: string, passcode: PasscodeSymbolId[]) => void;
  addAffiliation: (name: string) => Affiliation | null;
  removeAffiliation: (id: string) => void;
  addCustomFeeling: (childId: string, word: string) => void;
  removeCustomFeeling: (childId: string, word: string) => void;
  addReflection: (input: NewReflectionInput) => ReflectionEntry;
  updateReflection: (id: string, input: Omit<NewReflectionInput, 'childId'>) => void;
  deleteReflection: (id: string) => void;
  addSecretEntry: (
    childId: string,
    title: string,
    body: string,
    feelingTag?: string
  ) => SecretPocketEntry;
  deleteSecretEntry: (id: string) => void;
  addStaffNote: (input: NewStaffNoteInput, actorStaffId?: string) => StaffNote;
  updateStaffNote: (
    id: string,
    input: Omit<NewStaffNoteInput, 'childId' | 'authorName'>,
    actorStaffId?: string
  ) => void;
  deleteStaffNote: (id: string) => void;
  markChildReflectionsRead: (
    staffId: string,
    childId: string,
    latestTimestamp: string
  ) => void;
  markChildStaffNotesRead: (
    staffId: string,
    childId: string,
    latestTimestamp: string
  ) => void;
  recordSecretAccessLog: (
    childId: string,
    childName: string,
    staffName: string,
    reason: string
  ) => SecretAccessLog;
  addStaffMember: (
    name: string,
    password: string,
    affiliationId?: string
  ) => StaffMember | null;
  updateStaffMember: (
    id: string,
    updates: { name: string; affiliationId?: string; password?: string }
  ) => void;
  updateStaffPassword: (id: string, nextPassword: string) => void;
  removeStaffMember: (id: string) => void;
  resetAllDataEmpty: () => void;
  restoreFromDriveData: (nextData: AppDataState) => void;
  clearPendingSync: () => void;
}

const AppDataContext = createContext<AppDataContextType | undefined>(undefined);

function purgeLegacySampleItems(state: AppDataState): AppDataState {
  const purgedChildren = state.children.filter((c) => !c.isSample);
  const validChildIds = new Set(purgedChildren.map((c) => c.id));
  const purgedAffiliations = state.affiliations.filter(
    (a) => !LEGACY_SAMPLE_AFF_IDS.has(a.id)
  );
  const validAffIds = new Set(purgedAffiliations.map((a) => a.id));

  const nextReadState: Record<string, typeof state.staffReadState[string]> = {};
  for (const [staffId, childMap] of Object.entries(state.staffReadState)) {
    if (LEGACY_SAMPLE_STAFF_IDS.has(staffId)) continue;
    const filteredChildMap: typeof childMap = {};
    for (const [childId, marker] of Object.entries(childMap)) {
      if (validChildIds.has(childId)) {
        filteredChildMap[childId] = marker;
      }
    }
    nextReadState[staffId] = filteredChildMap;
  }

  return {
    schemaVersion: 1,
    affiliations: purgedAffiliations,
    children: purgedChildren.map((c) =>
      c.affiliationId && !validAffIds.has(c.affiliationId)
        ? { ...c, affiliationId: undefined }
        : c
    ),
    reflections: state.reflections.filter(
      (r) => !r.isSample && validChildIds.has(r.childId)
    ),
    secretEntries: state.secretEntries.filter(
      (s) => !s.isSample && validChildIds.has(s.childId)
    ),
    staffNotes: state.staffNotes.filter(
      (n) => !n.isSample && validChildIds.has(n.childId)
    ),
    secretAccessLogs: state.secretAccessLogs.filter((l) => !l.isSample),
    staffMembers: state.staffMembers
      .filter((m) => !LEGACY_SAMPLE_STAFF_IDS.has(m.id))
      .map((m) =>
        m.affiliationId && !validAffIds.has(m.affiliationId)
          ? { ...m, affiliationId: undefined }
          : m
      ),
    staffReadState: nextReadState,
  };
}

function loadInitialData(): AppDataState {
  try {
    const raw = localStorage.getItem(DATA_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      const validated = validateAppDataState(parsed);
      if (validated.ok) {
        if (localStorage.getItem(SAMPLE_PURGED_KEY) !== '1') {
          const cleaned = purgeLegacySampleItems(validated.data);
          localStorage.setItem(SAMPLE_PURGED_KEY, '1');
          localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(cleaned));
          return cleaned;
        }
        return validated.data;
      }
    }
    localStorage.setItem(SAMPLE_PURGED_KEY, '1');
  } catch {
    // Fall back to empty data on corrupted/unavailable storage
  }
  return createEmptyData();
}

function loadPendingSyncFlag(): boolean {
  try {
    return localStorage.getItem(PENDING_SYNC_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function AppDataProvider({ children: childrenNodes }: { children: ReactNode }) {
  const [data, setData] = useState<AppDataState>(() => loadInitialData());
  const [dataRevision, setDataRevision] = useState(0);
  const [hasPendingSync, setHasPendingSync] = useState<boolean>(() => loadPendingSyncFlag());

  useEffect(() => {
    try {
      localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota errors
    }
  }, [data]);

  useEffect(() => {
    try {
      localStorage.setItem(PENDING_SYNC_STORAGE_KEY, hasPendingSync ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [hasPendingSync]);

  const mutateData = useCallback((updater: (prev: AppDataState) => AppDataState) => {
    setData((prev) => updater(prev));
    setDataRevision((r) => r + 1);
    setHasPendingSync(true);
  }, []);

  const clearPendingSync = useCallback(() => {
    setHasPendingSync(false);
  }, []);

  const restoreFromDriveData = useCallback((nextData: AppDataState) => {
    setData(nextData);
    setHasPendingSync(false);
  }, []);

  const addChild = useCallback(
    (
      name: string,
      gradeLabel: string,
      passcode: PasscodeSymbolId[],
      preschoolAge?: number,
      affiliationId?: string
    ): ChildProfile => {
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const trimmedGrade = gradeLabel.trim();
      const validPreschoolAge =
        trimmedGrade === '未就学児' &&
        typeof preschoolAge === 'number' &&
        Number.isInteger(preschoolAge) &&
        preschoolAge >= 0 &&
        preschoolAge <= 5
          ? preschoolAge
          : undefined;
      const cleanAffiliationId =
        affiliationId && affiliationId.trim().length > 0 ? affiliationId : undefined;
      const profile: ChildProfile = {
        id: generateId('child'),
        name: name.trim(),
        gradeLabel: trimmedGrade,
        ...(validPreschoolAge !== undefined ? { preschoolAge: validPreschoolAge } : {}),
        gradeBaseFiscalYear: getFiscalYear(nowDate),
        ...(cleanAffiliationId !== undefined ? { affiliationId: cleanAffiliationId } : {}),
        passcode: [...passcode],
        customFeelings: [],
        createdAt: now,
        updatedAt: now,
      };
      mutateData((prev) => ({
        ...prev,
        children: [...prev.children, profile],
      }));
      return profile;
    },
    [mutateData]
  );

  const updateChildProfile = useCallback(
    (
      childId: string,
      updates: {
        name: string;
        gradeLabel: string;
        preschoolAge?: number;
        affiliationId?: string;
      }
    ) => {
      const trimmedName = updates.name.trim();
      if (!trimmedName) return;
      const nowDate = new Date();
      const now = nowDate.toISOString();
      const trimmedGrade = updates.gradeLabel.trim();
      const validPreschoolAge =
        trimmedGrade === '未就学児' &&
        typeof updates.preschoolAge === 'number' &&
        Number.isInteger(updates.preschoolAge) &&
        updates.preschoolAge >= 0 &&
        updates.preschoolAge <= 5
          ? updates.preschoolAge
          : undefined;
      const cleanAffiliationId =
        updates.affiliationId && updates.affiliationId.trim().length > 0
          ? updates.affiliationId
          : undefined;

      mutateData((prev) => ({
        ...prev,
        children: prev.children.map((c) => {
          if (c.id !== childId) return c;
          const next: ChildProfile = {
            ...c,
            name: trimmedName,
            gradeLabel: trimmedGrade,
            gradeBaseFiscalYear: getFiscalYear(nowDate),
            updatedAt: now,
          };
          if (validPreschoolAge !== undefined) {
            next.preschoolAge = validPreschoolAge;
          } else {
            delete next.preschoolAge;
          }
          if (cleanAffiliationId !== undefined) {
            next.affiliationId = cleanAffiliationId;
          } else {
            delete next.affiliationId;
          }
          return next;
        }),
      }));
    },
    [mutateData]
  );

  const deleteChild = useCallback(
    (childId: string) => {
      mutateData((prev) => {
        const nextReadState: typeof prev.staffReadState = {};
        for (const [staffId, childMap] of Object.entries(prev.staffReadState)) {
          const rest = { ...childMap };
          delete rest[childId];
          nextReadState[staffId] = rest;
        }
        return {
          ...prev,
          children: prev.children.filter((c) => c.id !== childId),
          reflections: prev.reflections.filter((r) => r.childId !== childId),
          secretEntries: prev.secretEntries.filter((s) => s.childId !== childId),
          staffNotes: prev.staffNotes.filter((n) => n.childId !== childId),
          staffReadState: nextReadState,
        };
      });
    },
    [mutateData]
  );

  const addAffiliation = useCallback(
    (name: string): Affiliation | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const created: Affiliation = { id: generateId('aff'), name: trimmed };
      mutateData((prev) => {
        if (prev.affiliations.some((a) => a.name === trimmed)) {
          return prev;
        }
        return {
          ...prev,
          affiliations: [...prev.affiliations, created],
        };
      });
      return created;
    },
    [mutateData]
  );

  const removeAffiliation = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      mutateData((prev) => ({
        ...prev,
        affiliations: prev.affiliations.filter((a) => a.id !== id),
        children: prev.children.map((c) => {
          if (c.affiliationId !== id) return c;
          const next = { ...c, updatedAt: now };
          delete next.affiliationId;
          return next;
        }),
        staffMembers: prev.staffMembers.map((m) => {
          if (m.affiliationId !== id) return m;
          const next = { ...m };
          delete next.affiliationId;
          return next;
        }),
      }));
    },
    [mutateData]
  );

  const updateChildPasscode = useCallback(
    (childId: string, passcode: PasscodeSymbolId[]) => {
      const now = new Date().toISOString();
      mutateData((prev) => ({
        ...prev,
        children: prev.children.map((c) =>
          c.id === childId ? { ...c, passcode: [...passcode], updatedAt: now } : c
        ),
      }));
    },
    [mutateData]
  );

  const addCustomFeeling = useCallback(
    (childId: string, word: string) => {
      const trimmed = word.trim();
      if (!trimmed) return;
      const now = new Date().toISOString();
      mutateData((prev) => ({
        ...prev,
        children: prev.children.map((c) => {
          if (c.id !== childId) return c;
          if (c.customFeelings.includes(trimmed)) return c;
          return {
            ...c,
            customFeelings: [...c.customFeelings, trimmed],
            updatedAt: now,
          };
        }),
      }));
    },
    [mutateData]
  );

  const removeCustomFeeling = useCallback(
    (childId: string, word: string) => {
      const now = new Date().toISOString();
      mutateData((prev) => ({
        ...prev,
        children: prev.children.map((c) =>
          c.id === childId
            ? {
                ...c,
                customFeelings: c.customFeelings.filter((w) => w !== word),
                updatedAt: now,
              }
            : c
        ),
      }));
    },
    [mutateData]
  );

  const addReflection = useCallback(
    (input: NewReflectionInput): ReflectionEntry => {
      const nowDate = new Date();
      const iso = nowDate.toISOString();
      const entry: ReflectionEntry = {
        id: generateId('ref'),
        childId: input.childId,
        recordedAt: iso,
        dateKey: toDateKey(nowDate),
        depth: input.depth,
        weathers: [...input.weathers],
        feelings: [...input.feelings],
        scenes: [...input.scenes],
        sceneNote: input.sceneNote.trim(),
        bodyFeelings: [...input.bodyFeelings],
        bodyNote: input.bodyNote.trim(),
        innerPrompt: input.innerPrompt,
        innerAnswer: input.innerAnswer.trim(),
        helpOrShowTags: [...input.helpOrShowTags],
        helpOrShowNote: input.helpOrShowNote.trim(),
        tomorrowWishTags: [...input.tomorrowWishTags],
        tomorrowWishNote: input.tomorrowWishNote.trim(),
        freeNote: input.freeNote.trim(),
        createdAt: iso,
        updatedAt: iso,
      };
      mutateData((prev) => ({
        ...prev,
        reflections: [entry, ...prev.reflections],
      }));
      return entry;
    },
    [mutateData]
  );

  const updateReflection = useCallback(
    (id: string, input: Omit<NewReflectionInput, 'childId'>) => {
      const now = new Date().toISOString();
      mutateData((prev) => ({
        ...prev,
        reflections: prev.reflections.map((r) =>
          r.id === id
            ? {
                ...r,
                depth: input.depth,
                weathers: [...input.weathers],
                feelings: [...input.feelings],
                scenes: [...input.scenes],
                sceneNote: input.sceneNote.trim(),
                bodyFeelings: [...input.bodyFeelings],
                bodyNote: input.bodyNote.trim(),
                innerPrompt: input.innerPrompt,
                innerAnswer: input.innerAnswer.trim(),
                helpOrShowTags: [...input.helpOrShowTags],
                helpOrShowNote: input.helpOrShowNote.trim(),
                tomorrowWishTags: [...input.tomorrowWishTags],
                tomorrowWishNote: input.tomorrowWishNote.trim(),
                freeNote: input.freeNote.trim(),
                updatedAt: now,
              }
            : r
        ),
      }));
    },
    [mutateData]
  );

  const deleteReflection = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        reflections: prev.reflections.filter((r) => r.id !== id),
      }));
    },
    [mutateData]
  );

  const addSecretEntry = useCallback(
    (
      childId: string,
      title: string,
      body: string,
      feelingTag?: string
    ): SecretPocketEntry => {
      const nowDate = new Date();
      const iso = nowDate.toISOString();
      const entry: SecretPocketEntry = {
        id: generateId('sec'),
        childId,
        recordedAt: iso,
        dateKey: toDateKey(nowDate),
        title: title.trim(),
        body: body.trim(),
        ...(feelingTag && feelingTag.trim() ? { feelingTag: feelingTag.trim() } : {}),
        createdAt: iso,
        updatedAt: iso,
      };
      mutateData((prev) => ({
        ...prev,
        secretEntries: [entry, ...prev.secretEntries],
      }));
      return entry;
    },
    [mutateData]
  );

  const deleteSecretEntry = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        secretEntries: prev.secretEntries.filter((s) => s.id !== id),
      }));
    },
    [mutateData]
  );

  const addStaffNote = useCallback(
    (input: NewStaffNoteInput, actorStaffId?: string): StaffNote => {
      const now = new Date().toISOString();
      const note: StaffNote = {
        id: generateId('note'),
        childId: input.childId,
        dateKey: input.dateKey,
        authorName: input.authorName,
        observation: input.observation.trim(),
        interaction: input.interaction.trim(),
        handover: input.handover.trim(),
        freeNote: input.freeNote.trim(),
        createdAt: now,
        updatedAt: now,
      };
      mutateData((prev) => {
        const nextReadState = { ...prev.staffReadState };
        if (actorStaffId) {
          const staffMap = { ...(nextReadState[actorStaffId] ?? {}) };
          staffMap[input.childId] = {
            ...(staffMap[input.childId] ?? {}),
            lastSeenStaffNoteAt: now,
          };
          nextReadState[actorStaffId] = staffMap;
        }
        return {
          ...prev,
          staffNotes: [note, ...prev.staffNotes],
          staffReadState: nextReadState,
        };
      });
      return note;
    },
    [mutateData]
  );

  const updateStaffNote = useCallback(
    (
      id: string,
      input: Omit<NewStaffNoteInput, 'childId' | 'authorName'>,
      actorStaffId?: string
    ) => {
      const now = new Date().toISOString();
      mutateData((prev) => {
        const targetNote = prev.staffNotes.find((n) => n.id === id);
        const nextReadState = { ...prev.staffReadState };
        if (actorStaffId && targetNote) {
          const staffMap = { ...(nextReadState[actorStaffId] ?? {}) };
          staffMap[targetNote.childId] = {
            ...(staffMap[targetNote.childId] ?? {}),
            lastSeenStaffNoteAt: now,
          };
          nextReadState[actorStaffId] = staffMap;
        }
        return {
          ...prev,
          staffNotes: prev.staffNotes.map((n) =>
            n.id === id
              ? {
                  ...n,
                  dateKey: input.dateKey,
                  observation: input.observation.trim(),
                  interaction: input.interaction.trim(),
                  handover: input.handover.trim(),
                  freeNote: input.freeNote.trim(),
                  updatedAt: now,
                }
              : n
          ),
          staffReadState: nextReadState,
        };
      });
    },
    [mutateData]
  );

  const deleteStaffNote = useCallback(
    (id: string) => {
      mutateData((prev) => ({
        ...prev,
        staffNotes: prev.staffNotes.filter((n) => n.id !== id),
      }));
    },
    [mutateData]
  );

  const markChildReflectionsRead = useCallback(
    (staffId: string, childId: string, latestTimestamp: string) => {
      if (!staffId || !childId || !latestTimestamp) return;
      setData((prev) => {
        const current = prev.staffReadState[staffId]?.[childId]?.lastSeenReflectionAt ?? '';
        if (current >= latestTimestamp) return prev;
        return {
          ...prev,
          staffReadState: {
            ...prev.staffReadState,
            [staffId]: {
              ...(prev.staffReadState[staffId] ?? {}),
              [childId]: {
                ...(prev.staffReadState[staffId]?.[childId] ?? {}),
                lastSeenReflectionAt: latestTimestamp,
              },
            },
          },
        };
      });
    },
    []
  );

  const markChildStaffNotesRead = useCallback(
    (staffId: string, childId: string, latestTimestamp: string) => {
      if (!staffId || !childId || !latestTimestamp) return;
      setData((prev) => {
        const current = prev.staffReadState[staffId]?.[childId]?.lastSeenStaffNoteAt ?? '';
        if (current >= latestTimestamp) return prev;
        return {
          ...prev,
          staffReadState: {
            ...prev.staffReadState,
            [staffId]: {
              ...(prev.staffReadState[staffId] ?? {}),
              [childId]: {
                ...(prev.staffReadState[staffId]?.[childId] ?? {}),
                lastSeenStaffNoteAt: latestTimestamp,
              },
            },
          },
        };
      });
    },
    []
  );

  const recordSecretAccessLog = useCallback(
    (
      childId: string,
      childName: string,
      staffName: string,
      reason: string
    ): SecretAccessLog => {
      const log: SecretAccessLog = {
        id: generateId('log'),
        childId,
        childName,
        staffName,
        reason: reason.trim(),
        accessedAt: new Date().toISOString(),
      };
      mutateData((prev) => ({
        ...prev,
        secretAccessLogs: [log, ...prev.secretAccessLogs],
      }));
      return log;
    },
    [mutateData]
  );

  const addStaffMember = useCallback(
    (name: string, password: string, affiliationId?: string): StaffMember | null => {
      const trimmed = name.trim();
      const trimmedPw = password.trim();
      if (!trimmed || !trimmedPw) return null;
      const cleanAffiliationId =
        affiliationId && affiliationId.trim().length > 0 ? affiliationId : undefined;
      const member: StaffMember = {
        id: generateId('staff'),
        name: trimmed,
        password: trimmedPw,
        ...(cleanAffiliationId !== undefined ? { affiliationId: cleanAffiliationId } : {}),
      };
      mutateData((prev) => {
        if (prev.staffMembers.some((s) => s.name === trimmed)) {
          return prev;
        }
        return {
          ...prev,
          staffMembers: [...prev.staffMembers, member],
        };
      });
      return member;
    },
    [mutateData]
  );

  const updateStaffMember = useCallback(
    (
      id: string,
      updates: { name: string; affiliationId?: string; password?: string }
    ) => {
      const trimmedName = updates.name.trim();
      if (!trimmedName) return;
      const cleanAffiliationId =
        updates.affiliationId && updates.affiliationId.trim().length > 0
          ? updates.affiliationId
          : undefined;
      const trimmedPw = updates.password?.trim() ?? '';

      mutateData((prev) => ({
        ...prev,
        staffMembers: prev.staffMembers.map((s) => {
          if (s.id !== id) return s;
          const next: StaffMember = {
            ...s,
            name: trimmedName,
            password: trimmedPw.length > 0 ? trimmedPw : s.password,
          };
          if (cleanAffiliationId !== undefined) {
            next.affiliationId = cleanAffiliationId;
          } else {
            delete next.affiliationId;
          }
          return next;
        }),
      }));
    },
    [mutateData]
  );

  const updateStaffPassword = useCallback(
    (id: string, nextPassword: string) => {
      const trimmedPw = nextPassword.trim();
      if (!trimmedPw) return;
      mutateData((prev) => ({
        ...prev,
        staffMembers: prev.staffMembers.map((s) =>
          s.id === id ? { ...s, password: trimmedPw } : s
        ),
      }));
    },
    [mutateData]
  );

  const removeStaffMember = useCallback(
    (id: string) => {
      mutateData((prev) => {
        if (prev.staffMembers.length <= 1) return prev;
        return {
          ...prev,
          staffMembers: prev.staffMembers.filter((s) => s.id !== id),
        };
      });
    },
    [mutateData]
  );

  const resetAllDataEmpty = useCallback(() => {
    mutateData((prev) => ({
      schemaVersion: 1,
      affiliations: [],
      children: [],
      reflections: [],
      secretEntries: [],
      staffNotes: [],
      secretAccessLogs: [],
      staffMembers: prev.staffMembers.map((m) => {
        const next = { ...m };
        delete next.affiliationId;
        return next;
      }),
      staffReadState: {},
    }));
  }, [mutateData]);

  const value: AppDataContextType = {
    data,
    dataRevision,
    hasPendingSync,
    addChild,
    updateChildProfile,
    deleteChild,
    updateChildPasscode,
    addAffiliation,
    removeAffiliation,
    addCustomFeeling,
    removeCustomFeeling,
    addReflection,
    updateReflection,
    deleteReflection,
    addSecretEntry,
    deleteSecretEntry,
    addStaffNote,
    updateStaffNote,
    deleteStaffNote,
    markChildReflectionsRead,
    markChildStaffNotesRead,
    recordSecretAccessLog,
    addStaffMember,
    updateStaffMember,
    updateStaffPassword,
    removeStaffMember,
    resetAllDataEmpty,
    restoreFromDriveData,
    clearPendingSync,
  };

  return (
    <AppDataContext.Provider value={value}>{childrenNodes}</AppDataContext.Provider>
  );
}

export function useAppData(): AppDataContextType {
  const ctx = useContext(AppDataContext);
  if (!ctx) {
    throw new Error('useAppData must be used inside AppDataProvider');
  }
  return ctx;
}
