import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  Unsubscribe,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  createStaffAuthAccount,
  db,
  sendStaffPasswordReset,
} from '../services/firebase';
import {
  bindKioskFacilitySession,
  clearKioskChildSession,
  clearLegacyLocalStorageData,
  createFacilityWithAdmin,
  createStaffMemberInFirestore,
  deleteAffiliationCascade,
  deleteChildCascade,
  deleteFacilityAndAllData,
  deleteKioskSession,
  deleteReflectionAndNotifications,
  deleteStaffMemberInFirestore,
  deleteStaffNoteAndNotifications,
  enterKioskChildSession,
  fetchFacilityInfo,
  fetchStaffUserProfile,
  lockSecretPocketGrant,
  migrateLegacyDataToFirestore,
  readLegacyLocalStorageData,
  resolveFacilityByCode,
  saveAffiliationDoc,
  saveChildDoc,
  saveReflectionAndNotification,
  saveStaffNoteAndNotification,
  saveStaffReadStateDoc,
  stripUndefined,
  unlockSecretPocketWithLog,
  updateChildFields,
  updateStaffMemberInFirestore,
  writeRestoredDataToFirestore,
} from '../services/firestoreData';
import { validateAppDataState } from '../services/googleDrive';
import {
  Affiliation,
  AppDataState,
  ChildProfile,
  DepthLevel,
  FacilityInfo,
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
  StaffRole,
} from '../types/models';
import { toDateKey } from '../utils/dateUtils';
import { getFiscalYear } from '../utils/gradeUtils';
import { generateId } from '../utils/id';

const KIOSK_CODE_SESSION_KEY = 'kokoro_note_kiosk_code';
const MAX_NOTIFICATIONS = 500;

export interface KioskFacilityInfo {
  facilityId: string;
  facilityName: string;
  facilityCode: string;
}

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
    noteCommentReadState: {},
    notifications: [],
    notificationReadState: {},
  };
}

function buildPreview(text: string): string | undefined {
  const normalized = text.trim().replace(/\s+/g, ' ');
  if (!normalized) return undefined;
  return normalized.length > 60 ? `${normalized.slice(0, 60)}…` : normalized;
}

function prependNotification(
  prev: StaffNotification[],
  item: StaffNotification
): StaffNotification[] {
  return [item, ...prev].slice(0, MAX_NOTIFICATIONS);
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
  authReady: boolean;
  facility: FacilityInfo | null;
  currentStaff: StaffMember | null;
  kioskFacility: KioskFacilityInfo | null;
  kioskActiveChildId: string | null;
  legacyLocalData: AppDataState | null;
  postResetNotice: string | null;
  clearPostResetNotice: () => void;
  registerFacilityAndAdmin: (
    facilityName: string,
    staffName: string,
    email: string,
    password: string
  ) => Promise<void>;
  loginStaff: (email: string, password: string) => Promise<void>;
  logoutStaff: () => Promise<void>;
  connectKioskFacility: (facilityCode: string) => Promise<void>;
  enterKioskChild: (
    childId: string,
    passcode: PasscodeSymbolId[]
  ) => Promise<void>;
  exitKioskChild: () => Promise<void>;
  disconnectKioskFacility: () => Promise<void>;
  unlockChildSecretEntries: (
    childId: string,
    childName: string,
    staffName: string,
    reason: string
  ) => Promise<SecretPocketEntry[]>;
  lockChildSecretEntries: (childId: string) => Promise<void>;
  migrateLegacyLocalStorage: () => Promise<{
    children: number;
    reflections: number;
    staffNotes: number;
  }>;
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
  addStaffNoteComment: (
    noteId: string,
    authorStaffId: string,
    authorName: string,
    body: string
  ) => StaffNoteComment | null;
  deleteStaffNoteComment: (noteId: string, commentId: string) => void;
  addStaffNoteReply: (
    noteId: string,
    commentId: string,
    authorStaffId: string,
    authorName: string,
    body: string
  ) => StaffNoteReply | null;
  deleteStaffNoteReply: (noteId: string, commentId: string, replyId: string) => void;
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
  markNoteCommentsAndRepliesRead: (staffId: string, noteId: string) => void;
  markNotificationRead: (staffId: string, notificationId: string) => void;
  markAllNotificationsRead: (staffId: string) => void;
  recordSecretAccessLog: (
    childId: string,
    childName: string,
    staffName: string,
    reason: string
  ) => SecretAccessLog;
  addStaffMember: (
    name: string,
    email: string,
    password: string,
    affiliationId?: string,
    role?: StaffRole
  ) => Promise<StaffMember | null>;
  updateStaffMember: (
    id: string,
    updates: { name: string; affiliationId?: string; role?: StaffRole }
  ) => Promise<void>;
  sendStaffPasswordResetEmail: (email: string) => Promise<void>;
  removeStaffMember: (id: string) => Promise<void>;
  resetAllDataEmpty: () => Promise<void>;
  restoreFromDriveData: (nextData: AppDataState) => Promise<void>;
  clearPendingSync: () => void;
}

const AppDataContext = createContext<AppDataContextType | undefined>(undefined);

export function AppDataProvider({ children: childrenNodes }: { children: ReactNode }) {
  const [data, setData] = useState<AppDataState>(() => createEmptyData());
  const [dataRevision, setDataRevision] = useState(0);
  const [hasPendingSync, setHasPendingSync] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [facility, setFacility] = useState<FacilityInfo | null>(null);
  const [currentStaff, setCurrentStaff] = useState<StaffMember | null>(null);
  const [kioskFacility, setKioskFacility] = useState<KioskFacilityInfo | null>(null);
  const [kioskActiveChildId, setKioskActiveChildId] = useState<string | null>(null);
  const [legacyLocalData, setLegacyLocalData] = useState<AppDataState | null>(() =>
    readLegacyLocalStorageData(validateAppDataState)
  );
  const [postResetNotice, setPostResetNotice] = useState<string | null>(null);

  const clearPostResetNotice = useCallback(() => {
    setPostResetNotice(null);
  }, []);

  const dataRef = useRef(data);
  const facilityRef = useRef(facility);
  const currentStaffRef = useRef(currentStaff);
  const kioskFacilityRef = useRef(kioskFacility);
  const suppressAuthObserverRef = useRef(false);

  const facilityUnsubsRef = useRef<Unsubscribe[]>([]);
  const childUnsubsRef = useRef<Unsubscribe[]>([]);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  useEffect(() => {
    facilityRef.current = facility;
  }, [facility]);
  useEffect(() => {
    currentStaffRef.current = currentStaff;
  }, [currentStaff]);
  useEffect(() => {
    kioskFacilityRef.current = kioskFacility;
  }, [kioskFacility]);

  const stopChildListeners = useCallback(() => {
    for (const unsub of childUnsubsRef.current) {
      unsub();
    }
    childUnsubsRef.current = [];
  }, []);

  const stopAllListeners = useCallback(() => {
    stopChildListeners();
    for (const unsub of facilityUnsubsRef.current) {
      unsub();
    }
    facilityUnsubsRef.current = [];
  }, [stopChildListeners]);

  const activeFacilityId =
    facility?.id ?? kioskFacility?.facilityId ?? null;

  const markLocalRevision = useCallback(() => {
    setDataRevision((r) => r + 1);
    setHasPendingSync(true);
  }, []);

  const clearPendingSync = useCallback(() => {
    setHasPendingSync(false);
  }, []);

  const startStaffSubscriptions = useCallback(
    (facilityId: string, staffUid: string) => {
      stopAllListeners();
      const unsubs: Unsubscribe[] = [];

      unsubs.push(
        onSnapshot(
          doc(db, 'facilities', facilityId),
          (snap) => {
            if (snap.exists()) {
              setFacility(snap.data() as FacilityInfo);
            }
          },
          (err) => console.warn('facility snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'affiliations'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as Affiliation);
            setData((prev) => ({ ...prev, affiliations: list }));
          },
          (err) => console.warn('affiliations snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'children'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ChildProfile);
            setData((prev) => ({ ...prev, children: list }));
          },
          (err) => console.warn('children snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'reflections'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ReflectionEntry);
            setData((prev) => ({ ...prev, reflections: list }));
          },
          (err) => console.warn('reflections snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'staffNotes'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as StaffNote);
            setData((prev) => ({ ...prev, staffNotes: list }));
          },
          (err) => console.warn('staffNotes snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'secretAccessLogs'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as SecretAccessLog);
            setData((prev) => ({ ...prev, secretAccessLogs: list }));
          },
          (err) => console.warn('secretAccessLogs snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'staffMembers'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as StaffMember);
            setData((prev) => ({ ...prev, staffMembers: list }));
            const mine = list.find((m) => m.id === staffUid);
            if (mine) {
              setCurrentStaff(mine);
            }
          },
          (err) => console.warn('staffMembers snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'notifications'),
          (snap) => {
            const list = snap.docs
              .map((d) => d.data() as StaffNotification)
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setData((prev) => ({ ...prev, notifications: list }));
          },
          (err) => console.warn('notifications snapshot error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          doc(db, 'facilities', facilityId, 'staffReadStates', staffUid),
          (snap) => {
            const raw = snap.exists()
              ? (snap.data() as {
                  childReadState?: Record<string, StaffChildReadMarker>;
                  noteCommentReadState?: Record<string, StaffNoteCommentReadMarker>;
                  notificationReadState?: Record<string, string>;
                })
              : {};
            setData((prev) => ({
              ...prev,
              staffReadState: {
                ...prev.staffReadState,
                [staffUid]: raw.childReadState ?? {},
              },
              noteCommentReadState: {
                ...prev.noteCommentReadState,
                [staffUid]: raw.noteCommentReadState ?? {},
              },
              notificationReadState: {
                ...prev.notificationReadState,
                [staffUid]: raw.notificationReadState ?? {},
              },
            }));
          },
          (err) => console.warn('staffReadStates snapshot error:', err)
        )
      );

      facilityUnsubsRef.current = unsubs;
    },
    [stopAllListeners]
  );

  const startKioskBaseSubscriptions = useCallback(
    (facilityId: string) => {
      stopAllListeners();
      const unsubs: Unsubscribe[] = [];

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'affiliations'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as Affiliation);
            setData((prev) => ({ ...prev, affiliations: list }));
          },
          (err) => console.warn('kiosk affiliations error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'facilities', facilityId, 'children'),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ChildProfile);
            setData((prev) => ({ ...prev, children: list }));
          },
          (err) => console.warn('kiosk children error:', err)
        )
      );

      facilityUnsubsRef.current = unsubs;
    },
    [stopAllListeners]
  );

  const startKioskChildSubscriptions = useCallback(
    (facilityId: string, childId: string) => {
      stopChildListeners();
      const unsubs: Unsubscribe[] = [];

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'facilities', facilityId, 'reflections'),
            where('childId', '==', childId)
          ),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as ReflectionEntry);
            setData((prev) => ({ ...prev, reflections: list }));
          },
          (err) => console.warn('kiosk reflections error:', err)
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'facilities', facilityId, 'secretEntries'),
            where('childId', '==', childId)
          ),
          (snap) => {
            const list = snap.docs.map((d) => d.data() as SecretPocketEntry);
            setData((prev) => ({ ...prev, secretEntries: list }));
          },
          (err) => console.warn('kiosk secretEntries error:', err)
        )
      );

      childUnsubsRef.current = unsubs;
    },
    [stopChildListeners]
  );

  // Observe Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (suppressAuthObserverRef.current) {
        return;
      }

      if (!user) {
        stopAllListeners();
        setFacility(null);
        setCurrentStaff(null);
        setKioskFacility(null);
        setKioskActiveChildId(null);
        setData(createEmptyData());
        setHasPendingSync(false);
        setAuthReady(true);
        return;
      }

      if (user.isAnonymous) {
        const storedCode = sessionStorage.getItem(KIOSK_CODE_SESSION_KEY);
        if (storedCode) {
          try {
            const resolved = await resolveFacilityByCode(storedCode);
            if (resolved) {
              await bindKioskFacilitySession({
                facilityId: resolved.facilityId,
                anonUid: user.uid,
                facilityCode: resolved.facilityCode,
              });
              setKioskFacility(resolved);
              setKioskActiveChildId(null);
              startKioskBaseSubscriptions(resolved.facilityId);
              setAuthReady(true);
              return;
            }
          } catch (err) {
            console.warn('Failed to rebind kiosk session:', err);
          }
        }
        setAuthReady(true);
        return;
      }

      // Non-anonymous staff session
      try {
        const profile = await fetchStaffUserProfile(user.uid);
        if (!profile) {
          stopAllListeners();
          setFacility(null);
          setCurrentStaff(null);
          setData(createEmptyData());
          setAuthReady(true);
          return;
        }
        const fac = await fetchFacilityInfo(profile.facilityId);
        const staffMember: StaffMember = {
          id: profile.uid,
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          role: profile.role,
          ...(profile.affiliationId ? { affiliationId: profile.affiliationId } : {}),
          createdAt: profile.createdAt,
        };
        setKioskFacility(null);
        setKioskActiveChildId(null);
        setFacility(fac);
        setCurrentStaff(staffMember);
        startStaffSubscriptions(profile.facilityId, profile.uid);
      } catch (err) {
        console.warn('Failed to restore staff session:', err);
      } finally {
        setAuthReady(true);
      }
    });

    return () => {
      unsub();
      stopAllListeners();
    };
  }, [startKioskBaseSubscriptions, startStaffSubscriptions, stopAllListeners]);

  const registerFacilityAndAdmin = useCallback(
    async (
      facilityName: string,
      staffName: string,
      email: string,
      password: string
    ) => {
      setPostResetNotice(null);
      suppressAuthObserverRef.current = true;
      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const created = await createFacilityWithAdmin({
          uid: cred.user.uid,
          facilityName,
          staffName,
          email,
        });
        setKioskFacility(null);
        setKioskActiveChildId(null);
        setFacility(created.facility);
        setCurrentStaff(created.staffMember);
        setData({
          ...createEmptyData(),
          staffMembers: [created.staffMember],
        });
        setLegacyLocalData(readLegacyLocalStorageData(validateAppDataState));
        startStaffSubscriptions(created.facility.id, created.staffMember.id);
        setAuthReady(true);
      } finally {
        suppressAuthObserverRef.current = false;
      }
    },
    [startStaffSubscriptions]
  );

  const loginStaff = useCallback(
    async (email: string, password: string) => {
      setPostResetNotice(null);
      suppressAuthObserverRef.current = true;
      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const profile = await fetchStaffUserProfile(cred.user.uid);
        if (!profile) {
          await signOut(auth);
          throw new Error('このアカウントに紐づく職員情報が見つかりません。');
        }
        const fac = await fetchFacilityInfo(profile.facilityId);
        const staffMember: StaffMember = {
          id: profile.uid,
          uid: profile.uid,
          name: profile.name,
          email: profile.email,
          role: profile.role,
          ...(profile.affiliationId ? { affiliationId: profile.affiliationId } : {}),
          createdAt: profile.createdAt,
        };
        setKioskFacility(null);
        setKioskActiveChildId(null);
        setFacility(fac);
        setCurrentStaff(staffMember);
        setLegacyLocalData(readLegacyLocalStorageData(validateAppDataState));
        startStaffSubscriptions(profile.facilityId, profile.uid);
        setAuthReady(true);
      } finally {
        suppressAuthObserverRef.current = false;
      }
    },
    [startStaffSubscriptions]
  );

  const logoutStaff = useCallback(async () => {
    stopAllListeners();
    setFacility(null);
    setCurrentStaff(null);
    setKioskFacility(null);
    setKioskActiveChildId(null);
    setData(createEmptyData());
    setHasPendingSync(false);
    await signOut(auth);
  }, [stopAllListeners]);

  const connectKioskFacility = useCallback(
    async (rawCode: string) => {
      suppressAuthObserverRef.current = true;
      try {
        let user = auth.currentUser;
        if (!user || !user.isAnonymous) {
          if (user) {
            await signOut(auth);
          }
          const cred = await signInAnonymously(auth);
          user = cred.user;
        }
        const resolved = await resolveFacilityByCode(rawCode);
        if (!resolved) {
          throw new Error('施設コードが見つかりませんでした。番号をご確認ください。');
        }
        await bindKioskFacilitySession({
          facilityId: resolved.facilityId,
          anonUid: user.uid,
          facilityCode: resolved.facilityCode,
        });
        sessionStorage.setItem(KIOSK_CODE_SESSION_KEY, resolved.facilityCode);
        setFacility(null);
        setCurrentStaff(null);
        setData(createEmptyData());
        setKioskFacility(resolved);
        setKioskActiveChildId(null);
        startKioskBaseSubscriptions(resolved.facilityId);
        setAuthReady(true);
      } finally {
        suppressAuthObserverRef.current = false;
      }
    },
    [startKioskBaseSubscriptions]
  );

  const enterKioskChild = useCallback(
    async (childId: string, passcode: PasscodeSymbolId[]) => {
      const kf = kioskFacilityRef.current;
      const user = auth.currentUser;
      if (!kf || !user || !user.isAnonymous) {
        throw new Error('施設との接続が切れています。再度接続してください。');
      }
      await enterKioskChildSession({
        facilityId: kf.facilityId,
        anonUid: user.uid,
        facilityCode: kf.facilityCode,
        childId,
        passcodeAttempt: passcode,
      });
      setKioskActiveChildId(childId);
      startKioskChildSubscriptions(kf.facilityId, childId);
    },
    [startKioskChildSubscriptions]
  );

  const exitKioskChild = useCallback(async () => {
    stopChildListeners();
    setKioskActiveChildId(null);
    setData((prev) => ({
      ...prev,
      reflections: [],
      secretEntries: [],
    }));
    const kf = kioskFacilityRef.current;
    const user = auth.currentUser;
    if (kf && user && user.isAnonymous) {
      try {
        await clearKioskChildSession({
          facilityId: kf.facilityId,
          anonUid: user.uid,
          facilityCode: kf.facilityCode,
        });
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [stopChildListeners]);

  const disconnectKioskFacility = useCallback(async () => {
    stopAllListeners();
    sessionStorage.removeItem(KIOSK_CODE_SESSION_KEY);
    const kf = kioskFacilityRef.current;
    const user = auth.currentUser;
    setKioskFacility(null);
    setKioskActiveChildId(null);
    setData(createEmptyData());
    if (kf && user && user.isAnonymous) {
      await deleteKioskSession(kf.facilityId, user.uid);
    }
    if (user && user.isAnonymous) {
      await signOut(auth);
    }
  }, [stopAllListeners]);

  const unlockChildSecretEntries = useCallback(
    async (
      childId: string,
      childName: string,
      staffName: string,
      reason: string
    ): Promise<SecretPocketEntry[]> => {
      const fac = facilityRef.current;
      const staff = currentStaffRef.current;
      if (!fac || !staff) {
        throw new Error('ログイン情報が見つかりません。');
      }
      const { entries } = await unlockSecretPocketWithLog({
        facilityId: fac.id,
        childId,
        childName,
        staffUid: staff.id,
        staffName,
        reason,
      });
      return entries;
    },
    []
  );

  const lockChildSecretEntries = useCallback(async (childId: string) => {
    const fac = facilityRef.current;
    const staff = currentStaffRef.current;
    if (!fac || !staff) return;
    await lockSecretPocketGrant(fac.id, staff.id, childId);
  }, []);

  const migrateLegacyLocalStorage = useCallback(async () => {
    const fac = facilityRef.current;
    const staff = currentStaffRef.current;
    if (!fac || !staff) {
      throw new Error('施設へログインしてから移行してください。');
    }
    const legacy = readLegacyLocalStorageData(validateAppDataState);
    if (!legacy) {
      throw new Error('移行可能な旧データが見つかりませんでした。');
    }
    const summary = await migrateLegacyDataToFirestore({
      facilityId: fac.id,
      staffUid: staff.id,
      legacy,
    });
    clearLegacyLocalStorageData();
    setLegacyLocalData(null);
    markLocalRevision();
    return summary;
  }, [markLocalRevision]);

  const persistStaffReadMarkers = useCallback(
    (
      staffId: string,
      childReadState: Record<string, StaffChildReadMarker>,
      noteCommentReadState: Record<string, StaffNoteCommentReadMarker>,
      notificationReadState: Record<string, string>
    ) => {
      const facId = facilityRef.current?.id;
      if (!facId || !staffId) return;
      void saveStaffReadStateDoc({
        facilityId: facId,
        staffUid: staffId,
        childReadState,
        noteCommentReadState,
        notificationReadState,
      }).catch((err) => console.warn('Failed to save staff read state:', err));
    },
    []
  );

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
        secretEntryCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      setData((prev) => ({
        ...prev,
        children: [...prev.children, profile],
      }));
      if (activeFacilityId) {
        void saveChildDoc(activeFacilityId, profile).catch((err) =>
          console.error('Failed to add child:', err)
        );
      }
      markLocalRevision();
      return profile;
    },
    [activeFacilityId, markLocalRevision]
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

      const existing = dataRef.current.children.find((c) => c.id === childId);
      if (!existing) return;

      const nextChild: ChildProfile = {
        ...existing,
        name: trimmedName,
        gradeLabel: trimmedGrade,
        gradeBaseFiscalYear: getFiscalYear(nowDate),
        updatedAt: now,
      };
      if (validPreschoolAge !== undefined) {
        nextChild.preschoolAge = validPreschoolAge;
      } else {
        delete nextChild.preschoolAge;
      }
      if (cleanAffiliationId !== undefined) {
        nextChild.affiliationId = cleanAffiliationId;
      } else {
        delete nextChild.affiliationId;
      }

      setData((prev) => ({
        ...prev,
        children: prev.children.map((c) => (c.id === childId ? nextChild : c)),
      }));
      if (activeFacilityId) {
        void saveChildDoc(activeFacilityId, nextChild).catch((err) =>
          console.error('Failed to update child:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const deleteChild = useCallback(
    (childId: string) => {
      const cur = dataRef.current;
      const reflectionIds = cur.reflections
        .filter((r) => r.childId === childId)
        .map((r) => r.id);
      const noteIds = cur.staffNotes
        .filter((n) => n.childId === childId)
        .map((n) => n.id);
      const notificationIds = cur.notifications
        .filter((n) => n.childId === childId)
        .map((n) => n.id);

      setData((prev) => ({
        ...prev,
        children: prev.children.filter((c) => c.id !== childId),
        reflections: prev.reflections.filter((r) => r.childId !== childId),
        secretEntries: prev.secretEntries.filter((s) => s.childId !== childId),
        staffNotes: prev.staffNotes.filter((n) => n.childId !== childId),
        notifications: prev.notifications.filter((n) => n.childId !== childId),
      }));

      if (activeFacilityId) {
        void deleteChildCascade({
          facilityId: activeFacilityId,
          childId,
          reflectionIds,
          noteIds,
          notificationIds,
        }).catch((err) => console.error('Failed to delete child cascade:', err));

        // Clean up secret entries if admin
        if (currentStaffRef.current?.role === 'admin') {
          void getDocs(
            query(
              collection(db, 'facilities', activeFacilityId, 'secretEntries'),
              where('childId', '==', childId)
            )
          )
            .then(async (snap) => {
              if (snap.empty) return;
              const batch = writeBatch(db);
              for (const d of snap.docs) {
                batch.delete(d.ref);
              }
              await batch.commit();
            })
            .catch(() => {});
        }
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const addAffiliation = useCallback(
    (name: string): Affiliation | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      if (dataRef.current.affiliations.some((a) => a.name === trimmed)) {
        return null;
      }
      const created: Affiliation = { id: generateId('aff'), name: trimmed };
      setData((prev) => ({
        ...prev,
        affiliations: [...prev.affiliations, created],
      }));
      if (activeFacilityId) {
        void saveAffiliationDoc(activeFacilityId, created).catch((err) =>
          console.error('Failed to save affiliation:', err)
        );
      }
      markLocalRevision();
      return created;
    },
    [activeFacilityId, markLocalRevision]
  );

  const removeAffiliation = useCallback(
    (id: string) => {
      const now = new Date().toISOString();
      const cur = dataRef.current;
      const affectedChildIds = cur.children
        .filter((c) => c.affiliationId === id)
        .map((c) => c.id);
      const affectedStaffIds = cur.staffMembers
        .filter((m) => m.affiliationId === id)
        .map((m) => m.id);

      setData((prev) => ({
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

      if (activeFacilityId) {
        void deleteAffiliationCascade({
          facilityId: activeFacilityId,
          affiliationId: id,
          affectedChildIds,
          affectedStaffIds,
        }).catch((err) => console.error('Failed to delete affiliation:', err));
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const updateChildPasscode = useCallback(
    (childId: string, passcode: PasscodeSymbolId[]) => {
      const now = new Date().toISOString();
      const nextPasscode = [...passcode];
      setData((prev) => ({
        ...prev,
        children: prev.children.map((c) =>
          c.id === childId ? { ...c, passcode: nextPasscode, updatedAt: now } : c
        ),
      }));
      if (activeFacilityId) {
        void updateChildFields(activeFacilityId, childId, {
          passcode: nextPasscode,
          updatedAt: now,
        }).catch((err) => console.error('Failed to update passcode:', err));
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const addCustomFeeling = useCallback(
    (childId: string, word: string) => {
      const trimmed = word.trim();
      if (!trimmed) return;
      const target = dataRef.current.children.find((c) => c.id === childId);
      if (!target || target.customFeelings.includes(trimmed)) return;
      const nextFeelings = [...target.customFeelings, trimmed];
      const now = new Date().toISOString();

      setData((prev) => ({
        ...prev,
        children: prev.children.map((c) =>
          c.id === childId
            ? { ...c, customFeelings: nextFeelings, updatedAt: now }
            : c
        ),
      }));
      if (activeFacilityId) {
        void updateChildFields(activeFacilityId, childId, {
          customFeelings: nextFeelings,
          updatedAt: now,
        }).catch((err) => console.error('Failed to add custom feeling:', err));
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const removeCustomFeeling = useCallback(
    (childId: string, word: string) => {
      const target = dataRef.current.children.find((c) => c.id === childId);
      if (!target) return;
      const nextFeelings = target.customFeelings.filter((w) => w !== word);
      const now = new Date().toISOString();

      setData((prev) => ({
        ...prev,
        children: prev.children.map((c) =>
          c.id === childId
            ? { ...c, customFeelings: nextFeelings, updatedAt: now }
            : c
        ),
      }));
      if (activeFacilityId) {
        void updateChildFields(activeFacilityId, childId, {
          customFeelings: nextFeelings,
          updatedAt: now,
        }).catch((err) => console.error('Failed to remove custom feeling:', err));
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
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
      const child = dataRef.current.children.find((c) => c.id === input.childId);
      const childName = child?.name ?? 'こども';
      const preview = buildPreview(
        [...input.weathers, ...input.feelings].join('・') || input.freeNote
      );
      const notif: StaffNotification = {
        id: generateId('notif'),
        type: 'reflection_created',
        childId: input.childId,
        childName,
        actorName: childName,
        reflectionId: entry.id,
        ...(preview ? { preview } : {}),
        createdAt: iso,
      };

      setData((prev) => ({
        ...prev,
        reflections: [entry, ...prev.reflections],
        notifications: prependNotification(prev.notifications, notif),
      }));
      if (activeFacilityId) {
        void saveReflectionAndNotification(activeFacilityId, entry, notif).catch(
          (err) => console.error('Failed to add reflection:', err)
        );
      }
      markLocalRevision();
      return entry;
    },
    [activeFacilityId, markLocalRevision]
  );

  const updateReflection = useCallback(
    (id: string, input: Omit<NewReflectionInput, 'childId'>) => {
      const now = new Date().toISOString();
      const target = dataRef.current.reflections.find((r) => r.id === id);
      if (!target) return;

      const updated: ReflectionEntry = {
        ...target,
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
      };

      const child = dataRef.current.children.find((c) => c.id === target.childId);
      const childName = child?.name ?? 'こども';
      const preview = buildPreview(
        [...input.weathers, ...input.feelings].join('・') || input.freeNote
      );
      const notif: StaffNotification = {
        id: generateId('notif'),
        type: 'reflection_updated',
        childId: target.childId,
        childName,
        actorName: childName,
        reflectionId: target.id,
        ...(preview ? { preview } : {}),
        createdAt: now,
      };

      setData((prev) => ({
        ...prev,
        reflections: prev.reflections.map((r) => (r.id === id ? updated : r)),
        notifications: prependNotification(prev.notifications, notif),
      }));
      if (activeFacilityId) {
        void saveReflectionAndNotification(activeFacilityId, updated, notif).catch(
          (err) => console.error('Failed to update reflection:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const deleteReflection = useCallback(
    (id: string) => {
      const notifIds = dataRef.current.notifications
        .filter((n) => n.reflectionId === id)
        .map((n) => n.id);
      setData((prev) => ({
        ...prev,
        reflections: prev.reflections.filter((r) => r.id !== id),
        notifications: prev.notifications.filter((n) => n.reflectionId !== id),
      }));
      if (activeFacilityId) {
        void deleteReflectionAndNotifications(activeFacilityId, id, notifIds).catch(
          (err) => console.error('Failed to delete reflection:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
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

      const nextCount = dataRef.current.secretEntries.filter(
        (s) => s.childId === childId
      ).length + 1;

      setData((prev) => ({
        ...prev,
        secretEntries: [entry, ...prev.secretEntries],
        children: prev.children.map((c) =>
          c.id === childId
            ? { ...c, secretEntryCount: nextCount, updatedAt: iso }
            : c
        ),
      }));

      if (activeFacilityId) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'facilities', activeFacilityId, 'secretEntries', entry.id),
          stripUndefined(entry)
        );
        batch.update(doc(db, 'facilities', activeFacilityId, 'children', childId), {
          secretEntryCount: nextCount,
          updatedAt: iso,
        });
        void batch.commit().catch((err) =>
          console.error('Failed to add secret entry:', err)
        );
      }
      markLocalRevision();
      return entry;
    },
    [activeFacilityId, markLocalRevision]
  );

  const deleteSecretEntry = useCallback(
    (id: string) => {
      const target = dataRef.current.secretEntries.find((s) => s.id === id);
      const now = new Date().toISOString();
      const nextCount = target
        ? Math.max(
            0,
            dataRef.current.secretEntries.filter(
              (s) => s.childId === target.childId && s.id !== id
            ).length
          )
        : 0;

      setData((prev) => ({
        ...prev,
        secretEntries: prev.secretEntries.filter((s) => s.id !== id),
        ...(target
          ? {
              children: prev.children.map((c) =>
                c.id === target.childId
                  ? { ...c, secretEntryCount: nextCount, updatedAt: now }
                  : c
              ),
            }
          : {}),
      }));

      if (activeFacilityId) {
        const batch = writeBatch(db);
        batch.delete(doc(db, 'facilities', activeFacilityId, 'secretEntries', id));
        if (target) {
          batch.update(
            doc(db, 'facilities', activeFacilityId, 'children', target.childId),
            {
              secretEntryCount: nextCount,
              updatedAt: now,
            }
          );
        }
        void batch.commit().catch((err) =>
          console.error('Failed to delete secret entry:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const addStaffNote = useCallback(
    (input: NewStaffNoteInput, actorStaffId?: string): StaffNote => {
      const now = new Date().toISOString();
      const note: StaffNote = {
        id: generateId('note'),
        childId: input.childId,
        dateKey: input.dateKey,
        ...(actorStaffId ? { authorStaffId: actorStaffId } : {}),
        authorName: input.authorName,
        observation: input.observation.trim(),
        interaction: input.interaction.trim(),
        handover: input.handover.trim(),
        freeNote: input.freeNote.trim(),
        createdAt: now,
        updatedAt: now,
        comments: [],
      };
      const child = dataRef.current.children.find((c) => c.id === input.childId);
      const childName = child?.name ?? 'こども';
      const preview = buildPreview(
        note.handover || note.observation || note.interaction || note.freeNote
      );
      const notif: StaffNotification = {
        id: generateId('notif'),
        type: 'staff_note_created',
        childId: input.childId,
        childName,
        actorName: input.authorName,
        ...(actorStaffId ? { actorStaffId } : {}),
        noteId: note.id,
        ...(preview ? { preview } : {}),
        createdAt: now,
      };

      setData((prev) => {
        const nextReadState = { ...prev.staffReadState };
        if (actorStaffId) {
          const staffMap = { ...(nextReadState[actorStaffId] ?? {}) };
          staffMap[input.childId] = {
            ...(staffMap[input.childId] ?? {}),
            lastSeenStaffNoteAt: now,
          };
          nextReadState[actorStaffId] = staffMap;
          persistStaffReadMarkers(
            actorStaffId,
            staffMap,
            prev.noteCommentReadState[actorStaffId] ?? {},
            prev.notificationReadState[actorStaffId] ?? {}
          );
        }
        return {
          ...prev,
          staffNotes: [note, ...prev.staffNotes],
          staffReadState: nextReadState,
          notifications: prependNotification(prev.notifications, notif),
        };
      });

      if (activeFacilityId) {
        void saveStaffNoteAndNotification(activeFacilityId, note, notif).catch(
          (err) => console.error('Failed to save staff note:', err)
        );
      }
      markLocalRevision();
      return note;
    },
    [activeFacilityId, markLocalRevision, persistStaffReadMarkers]
  );

  const updateStaffNote = useCallback(
    (
      id: string,
      input: Omit<NewStaffNoteInput, 'childId' | 'authorName'>,
      actorStaffId?: string
    ) => {
      const now = new Date().toISOString();
      const targetNote = dataRef.current.staffNotes.find((n) => n.id === id);
      if (!targetNote) return;

      const updated: StaffNote = {
        ...targetNote,
        dateKey: input.dateKey,
        observation: input.observation.trim(),
        interaction: input.interaction.trim(),
        handover: input.handover.trim(),
        freeNote: input.freeNote.trim(),
        updatedAt: now,
      };

      setData((prev) => {
        const nextReadState = { ...prev.staffReadState };
        if (actorStaffId) {
          const staffMap = { ...(nextReadState[actorStaffId] ?? {}) };
          staffMap[targetNote.childId] = {
            ...(staffMap[targetNote.childId] ?? {}),
            lastSeenStaffNoteAt: now,
          };
          nextReadState[actorStaffId] = staffMap;
          persistStaffReadMarkers(
            actorStaffId,
            staffMap,
            prev.noteCommentReadState[actorStaffId] ?? {},
            prev.notificationReadState[actorStaffId] ?? {}
          );
        }
        return {
          ...prev,
          staffNotes: prev.staffNotes.map((n) => (n.id === id ? updated : n)),
          staffReadState: nextReadState,
        };
      });

      if (activeFacilityId) {
        void saveStaffNoteAndNotification(activeFacilityId, updated).catch((err) =>
          console.error('Failed to update staff note:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision, persistStaffReadMarkers]
  );

  const deleteStaffNote = useCallback(
    (id: string) => {
      const notifIds = dataRef.current.notifications
        .filter((n) => n.noteId === id)
        .map((n) => n.id);
      setData((prev) => ({
        ...prev,
        staffNotes: prev.staffNotes.filter((n) => n.id !== id),
        notifications: prev.notifications.filter((n) => n.noteId !== id),
      }));
      if (activeFacilityId) {
        void deleteStaffNoteAndNotifications(activeFacilityId, id, notifIds).catch(
          (err) => console.error('Failed to delete staff note:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const addStaffNoteComment = useCallback(
    (
      noteId: string,
      authorStaffId: string,
      authorName: string,
      body: string
    ): StaffNoteComment | null => {
      const trimmed = body.trim();
      if (!trimmed || !noteId || !authorStaffId) return null;
      const targetNote = dataRef.current.staffNotes.find((n) => n.id === noteId);
      if (!targetNote) return null;

      const now = new Date().toISOString();
      const comment: StaffNoteComment = {
        id: generateId('cmt'),
        authorStaffId,
        authorName,
        body: trimmed,
        createdAt: now,
        replies: [],
      };

      const updatedNote: StaffNote = {
        ...targetNote,
        comments: [...(targetNote.comments ?? []), comment],
      };

      const child = dataRef.current.children.find((c) => c.id === targetNote.childId);
      const childName = child?.name ?? 'こども';
      const preview = buildPreview(trimmed);
      const notif: StaffNotification = {
        id: generateId('notif'),
        type: 'note_comment_added',
        childId: targetNote.childId,
        childName,
        actorName: authorName,
        actorStaffId: authorStaffId,
        noteId,
        commentId: comment.id,
        ...(preview ? { preview } : {}),
        createdAt: now,
      };

      setData((prev) => {
        const nextCommentReadState = { ...prev.noteCommentReadState };
        const staffMap = { ...(nextCommentReadState[authorStaffId] ?? {}) };
        staffMap[noteId] = {
          ...(staffMap[noteId] ?? {}),
          lastSeenCommentAt: now,
        };
        nextCommentReadState[authorStaffId] = staffMap;
        persistStaffReadMarkers(
          authorStaffId,
          prev.staffReadState[authorStaffId] ?? {},
          staffMap,
          prev.notificationReadState[authorStaffId] ?? {}
        );
        return {
          ...prev,
          staffNotes: prev.staffNotes.map((n) => (n.id === noteId ? updatedNote : n)),
          noteCommentReadState: nextCommentReadState,
          notifications: prependNotification(prev.notifications, notif),
        };
      });

      if (activeFacilityId) {
        void saveStaffNoteAndNotification(activeFacilityId, updatedNote, notif).catch(
          (err) => console.error('Failed to add comment:', err)
        );
      }
      markLocalRevision();
      return comment;
    },
    [activeFacilityId, markLocalRevision, persistStaffReadMarkers]
  );

  const deleteStaffNoteComment = useCallback(
    (noteId: string, commentId: string) => {
      const targetNote = dataRef.current.staffNotes.find((n) => n.id === noteId);
      if (!targetNote) return;
      const updatedNote: StaffNote = {
        ...targetNote,
        comments: (targetNote.comments ?? []).filter((c) => c.id !== commentId),
      };
      const notifIds = dataRef.current.notifications
        .filter((n) => n.commentId === commentId)
        .map((n) => n.id);

      setData((prev) => ({
        ...prev,
        staffNotes: prev.staffNotes.map((n) => (n.id === noteId ? updatedNote : n)),
        notifications: prev.notifications.filter((n) => n.commentId !== commentId),
      }));

      if (activeFacilityId) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'facilities', activeFacilityId, 'staffNotes', noteId),
          stripUndefined(updatedNote)
        );
        for (const nId of notifIds) {
          batch.delete(doc(db, 'facilities', activeFacilityId, 'notifications', nId));
        }
        void batch.commit().catch((err) =>
          console.error('Failed to delete comment:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const addStaffNoteReply = useCallback(
    (
      noteId: string,
      commentId: string,
      authorStaffId: string,
      authorName: string,
      body: string
    ): StaffNoteReply | null => {
      const trimmed = body.trim();
      if (!trimmed || !noteId || !commentId || !authorStaffId) return null;
      const targetNote = dataRef.current.staffNotes.find((n) => n.id === noteId);
      if (!targetNote) return null;

      const now = new Date().toISOString();
      const reply: StaffNoteReply = {
        id: generateId('rep'),
        authorStaffId,
        authorName,
        body: trimmed,
        createdAt: now,
      };
      const updatedNote: StaffNote = {
        ...targetNote,
        comments: (targetNote.comments ?? []).map((c) =>
          c.id === commentId ? { ...c, replies: [...(c.replies ?? []), reply] } : c
        ),
      };

      const child = dataRef.current.children.find((c) => c.id === targetNote.childId);
      const childName = child?.name ?? 'こども';
      const preview = buildPreview(trimmed);
      const notif: StaffNotification = {
        id: generateId('notif'),
        type: 'note_reply_added',
        childId: targetNote.childId,
        childName,
        actorName: authorName,
        actorStaffId: authorStaffId,
        noteId,
        commentId,
        replyId: reply.id,
        ...(preview ? { preview } : {}),
        createdAt: now,
      };

      setData((prev) => {
        const nextCommentReadState = { ...prev.noteCommentReadState };
        const staffMap = { ...(nextCommentReadState[authorStaffId] ?? {}) };
        staffMap[noteId] = {
          ...(staffMap[noteId] ?? {}),
          lastSeenReplyAt: now,
        };
        nextCommentReadState[authorStaffId] = staffMap;
        persistStaffReadMarkers(
          authorStaffId,
          prev.staffReadState[authorStaffId] ?? {},
          staffMap,
          prev.notificationReadState[authorStaffId] ?? {}
        );
        return {
          ...prev,
          staffNotes: prev.staffNotes.map((n) => (n.id === noteId ? updatedNote : n)),
          noteCommentReadState: nextCommentReadState,
          notifications: prependNotification(prev.notifications, notif),
        };
      });

      if (activeFacilityId) {
        void saveStaffNoteAndNotification(activeFacilityId, updatedNote, notif).catch(
          (err) => console.error('Failed to add reply:', err)
        );
      }
      markLocalRevision();
      return reply;
    },
    [activeFacilityId, markLocalRevision, persistStaffReadMarkers]
  );

  const deleteStaffNoteReply = useCallback(
    (noteId: string, commentId: string, replyId: string) => {
      const targetNote = dataRef.current.staffNotes.find((n) => n.id === noteId);
      if (!targetNote) return;
      const updatedNote: StaffNote = {
        ...targetNote,
        comments: (targetNote.comments ?? []).map((c) =>
          c.id === commentId
            ? { ...c, replies: (c.replies ?? []).filter((r) => r.id !== replyId) }
            : c
        ),
      };
      const notifIds = dataRef.current.notifications
        .filter((n) => n.replyId === replyId)
        .map((n) => n.id);

      setData((prev) => ({
        ...prev,
        staffNotes: prev.staffNotes.map((n) => (n.id === noteId ? updatedNote : n)),
        notifications: prev.notifications.filter((n) => n.replyId !== replyId),
      }));

      if (activeFacilityId) {
        const batch = writeBatch(db);
        batch.set(
          doc(db, 'facilities', activeFacilityId, 'staffNotes', noteId),
          stripUndefined(updatedNote)
        );
        for (const nId of notifIds) {
          batch.delete(doc(db, 'facilities', activeFacilityId, 'notifications', nId));
        }
        void batch.commit().catch((err) =>
          console.error('Failed to delete reply:', err)
        );
      }
      markLocalRevision();
    },
    [activeFacilityId, markLocalRevision]
  );

  const markChildReflectionsRead = useCallback(
    (staffId: string, childId: string, latestTimestamp: string) => {
      if (!staffId || !childId || !latestTimestamp) return;
      const cur = dataRef.current;
      const currentSeen = cur.staffReadState[staffId]?.[childId]?.lastSeenReflectionAt ?? '';
      if (currentSeen >= latestTimestamp) return;

      const nextChildMap = {
        ...(cur.staffReadState[staffId] ?? {}),
        [childId]: {
          ...(cur.staffReadState[staffId]?.[childId] ?? {}),
          lastSeenReflectionAt: latestTimestamp,
        },
      };

      setData((prev) => ({
        ...prev,
        staffReadState: {
          ...prev.staffReadState,
          [staffId]: nextChildMap,
        },
      }));
      persistStaffReadMarkers(
        staffId,
        nextChildMap,
        cur.noteCommentReadState[staffId] ?? {},
        cur.notificationReadState[staffId] ?? {}
      );
    },
    [persistStaffReadMarkers]
  );

  const markChildStaffNotesRead = useCallback(
    (staffId: string, childId: string, latestTimestamp: string) => {
      if (!staffId || !childId || !latestTimestamp) return;
      const cur = dataRef.current;
      const currentSeen = cur.staffReadState[staffId]?.[childId]?.lastSeenStaffNoteAt ?? '';
      if (currentSeen >= latestTimestamp) return;

      const nextChildMap = {
        ...(cur.staffReadState[staffId] ?? {}),
        [childId]: {
          ...(cur.staffReadState[staffId]?.[childId] ?? {}),
          lastSeenStaffNoteAt: latestTimestamp,
        },
      };

      setData((prev) => ({
        ...prev,
        staffReadState: {
          ...prev.staffReadState,
          [staffId]: nextChildMap,
        },
      }));
      persistStaffReadMarkers(
        staffId,
        nextChildMap,
        cur.noteCommentReadState[staffId] ?? {},
        cur.notificationReadState[staffId] ?? {}
      );
    },
    [persistStaffReadMarkers]
  );

  const markNoteCommentsAndRepliesRead = useCallback(
    (staffId: string, noteId: string) => {
      if (!staffId || !noteId) return;
      const cur = dataRef.current;
      const note = cur.staffNotes.find((n) => n.id === noteId);
      if (!note) return;

      let latestComment = '';
      let latestReply = '';
      for (const comment of note.comments ?? []) {
        if (comment.authorStaffId !== staffId && comment.createdAt > latestComment) {
          latestComment = comment.createdAt;
        }
        for (const reply of comment.replies ?? []) {
          if (reply.authorStaffId !== staffId && reply.createdAt > latestReply) {
            latestReply = reply.createdAt;
          }
        }
      }

      const existing = cur.noteCommentReadState[staffId]?.[noteId] ?? {};
      const nextCommentSeen =
        latestComment &&
        (!existing.lastSeenCommentAt || latestComment > existing.lastSeenCommentAt)
          ? latestComment
          : existing.lastSeenCommentAt;
      const nextReplySeen =
        latestReply && (!existing.lastSeenReplyAt || latestReply > existing.lastSeenReplyAt)
          ? latestReply
          : existing.lastSeenReplyAt;

      if (
        nextCommentSeen === existing.lastSeenCommentAt &&
        nextReplySeen === existing.lastSeenReplyAt
      ) {
        return;
      }

      const nextCommentMap = {
        ...(cur.noteCommentReadState[staffId] ?? {}),
        [noteId]: {
          ...(nextCommentSeen ? { lastSeenCommentAt: nextCommentSeen } : {}),
          ...(nextReplySeen ? { lastSeenReplyAt: nextReplySeen } : {}),
        },
      };

      setData((prev) => ({
        ...prev,
        noteCommentReadState: {
          ...prev.noteCommentReadState,
          [staffId]: nextCommentMap,
        },
      }));
      persistStaffReadMarkers(
        staffId,
        cur.staffReadState[staffId] ?? {},
        nextCommentMap,
        cur.notificationReadState[staffId] ?? {}
      );
    },
    [persistStaffReadMarkers]
  );

  const markNotificationRead = useCallback(
    (staffId: string, notificationId: string) => {
      if (!staffId || !notificationId) return;
      const cur = dataRef.current;
      if (cur.notificationReadState[staffId]?.[notificationId]) return;

      const now = new Date().toISOString();
      const nextNotifMap = {
        ...(cur.notificationReadState[staffId] ?? {}),
        [notificationId]: now,
      };
      setData((prev) => ({
        ...prev,
        notificationReadState: {
          ...prev.notificationReadState,
          [staffId]: nextNotifMap,
        },
      }));
      persistStaffReadMarkers(
        staffId,
        cur.staffReadState[staffId] ?? {},
        cur.noteCommentReadState[staffId] ?? {},
        nextNotifMap
      );
    },
    [persistStaffReadMarkers]
  );

  const markAllNotificationsRead = useCallback(
    (staffId: string) => {
      if (!staffId) return;
      const cur = dataRef.current;
      const now = new Date().toISOString();
      const existing = cur.notificationReadState[staffId] ?? {};
      const nextNotifMap = { ...existing };
      let changed = false;

      for (const notif of cur.notifications) {
        if (notif.actorStaffId && notif.actorStaffId === staffId) continue;
        if (!nextNotifMap[notif.id]) {
          nextNotifMap[notif.id] = now;
          changed = true;
        }
      }
      if (!changed) return;

      setData((prev) => ({
        ...prev,
        notificationReadState: {
          ...prev.notificationReadState,
          [staffId]: nextNotifMap,
        },
      }));
      persistStaffReadMarkers(
        staffId,
        cur.staffReadState[staffId] ?? {},
        cur.noteCommentReadState[staffId] ?? {},
        nextNotifMap
      );
    },
    [persistStaffReadMarkers]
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
        staffUid: currentStaffRef.current?.id,
        staffName,
        reason: reason.trim(),
        accessedAt: new Date().toISOString(),
      };
      setData((prev) => ({
        ...prev,
        secretAccessLogs: [log, ...prev.secretAccessLogs],
      }));
      if (activeFacilityId) {
        void setDoc(
          doc(db, 'facilities', activeFacilityId, 'secretAccessLogs', log.id),
          stripUndefined(log)
        ).catch((err) => console.error('Failed to record access log:', err));
      }
      return log;
    },
    [activeFacilityId]
  );

  const addStaffMember = useCallback(
    async (
      name: string,
      email: string,
      password: string,
      affiliationId?: string,
      role: StaffRole = 'staff'
    ): Promise<StaffMember | null> => {
      const fac = facilityRef.current;
      if (!fac) {
        throw new Error('施設情報が見つかりません。');
      }
      const trimmedName = name.trim();
      const trimmedEmail = email.trim();
      if (!trimmedName || !trimmedEmail || !password) return null;

      const uid = await createStaffAuthAccount(trimmedEmail, password);
      const member = await createStaffMemberInFirestore({
        facilityId: fac.id,
        uid,
        name: trimmedName,
        email: trimmedEmail,
        role,
        affiliationId: affiliationId?.trim() || undefined,
      });
      setData((prev) => {
        if (prev.staffMembers.some((s) => s.id === member.id)) return prev;
        return {
          ...prev,
          staffMembers: [...prev.staffMembers, member],
        };
      });
      markLocalRevision();
      return member;
    },
    [markLocalRevision]
  );

  const updateStaffMember = useCallback(
    async (
      id: string,
      updates: { name: string; affiliationId?: string; role?: StaffRole }
    ) => {
      const fac = facilityRef.current;
      const existing = dataRef.current.staffMembers.find((s) => s.id === id);
      if (!fac || !existing || !updates.name.trim()) return;

      await updateStaffMemberInFirestore({
        facilityId: fac.id,
        staffUid: id,
        currentMember: existing,
        name: updates.name,
        affiliationId: updates.affiliationId,
        role: updates.role,
      });
      markLocalRevision();
    },
    [markLocalRevision]
  );

  const sendStaffPasswordResetEmail = useCallback(async (email: string) => {
    await sendStaffPasswordReset(email);
  }, []);

  const removeStaffMember = useCallback(
    async (id: string) => {
      const fac = facilityRef.current;
      if (!fac) return;
      if (dataRef.current.staffMembers.length <= 1) return;
      if (currentStaffRef.current?.id === id) return;
      await deleteStaffMemberInFirestore(fac.id, id);
      markLocalRevision();
    },
    [markLocalRevision]
  );

  const resetAllDataEmpty = useCallback(async () => {
    const fac = facilityRef.current;
    const staff = currentStaffRef.current;
    if (!fac || !staff) {
      throw new Error('施設情報またはログイン情報が見つかりません。');
    }
    if (staff.role !== 'admin') {
      throw new Error('全データの削除は管理者アカウントのみ実行できます。');
    }

    suppressAuthObserverRef.current = true;
    stopAllListeners();
    try {
      await deleteFacilityAndAllData({ facility: fac, adminUid: staff.id });
      sessionStorage.removeItem(KIOSK_CODE_SESSION_KEY);
      setFacility(null);
      setCurrentStaff(null);
      setKioskFacility(null);
      setKioskActiveChildId(null);
      setData(createEmptyData());
      setHasPendingSync(false);

      const user = auth.currentUser;
      if (user) {
        try {
          await deleteUser(user);
        } catch {
          await signOut(auth);
        }
      }
      setPostResetNotice(
        '施設とすべてのデータを削除しました。新しく施設を作成して始められます。'
      );
    } finally {
      suppressAuthObserverRef.current = false;
    }
  }, [stopAllListeners]);

  const restoreFromDriveData = useCallback(
    async (nextData: AppDataState) => {
      const fac = facilityRef.current;
      const staff = currentStaffRef.current;
      if (!fac || !staff) {
        throw new Error('復元を実行する施設または職員情報が見つかりません。');
      }
      await writeRestoredDataToFirestore({
        facilityId: fac.id,
        staffUid: staff.id,
        existingStaffMembers: dataRef.current.staffMembers,
        restored: nextData,
      });
      setHasPendingSync(false);
    },
    []
  );

  const value: AppDataContextType = {
    data,
    dataRevision,
    hasPendingSync,
    authReady,
    facility,
    currentStaff,
    kioskFacility,
    kioskActiveChildId,
    legacyLocalData,
    postResetNotice,
    clearPostResetNotice,
    registerFacilityAndAdmin,
    loginStaff,
    logoutStaff,
    connectKioskFacility,
    enterKioskChild,
    exitKioskChild,
    disconnectKioskFacility,
    unlockChildSecretEntries,
    lockChildSecretEntries,
    migrateLegacyLocalStorage,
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
    addStaffNoteComment,
    deleteStaffNoteComment,
    addStaffNoteReply,
    deleteStaffNoteReply,
    markChildReflectionsRead,
    markChildStaffNotesRead,
    markNoteCommentsAndRepliesRead,
    markNotificationRead,
    markAllNotificationsRead,
    recordSecretAccessLog,
    addStaffMember,
    updateStaffMember,
    sendStaffPasswordResetEmail,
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
