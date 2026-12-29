import { useEffect, useState } from 'react';
import { RestoreModal } from './components/common/RestoreModal';
import { ChildHomeScreen } from './components/child/ChildHomeScreen';
import { ChildRecordScreen } from './components/child/ChildRecordScreen';
import { ChildSecretPocketScreen } from './components/child/ChildSecretPocketScreen';
import { ChildShell, ChildTab } from './components/child/ChildShell';
import { ChildSkyScreen } from './components/child/ChildSkyScreen';
import {
  StaffChildDetailScreen,
  StaffChildTab,
} from './components/staff/StaffChildDetailScreen';
import { StaffChildListScreen } from './components/staff/StaffChildListScreen';
import { StaffDashboardScreen } from './components/staff/StaffDashboardScreen';
import { StaffGrowthScreen } from './components/staff/StaffGrowthScreen';
import { StaffHandoverScreen } from './components/staff/StaffHandoverScreen';
import { StaffLoginScreen } from './components/staff/StaffLoginScreen';
import { StaffSettingsScreen } from './components/staff/StaffSettingsScreen';
import { StaffShell } from './components/staff/StaffShell';
import { TopScreen } from './components/TopScreen';
import { AppDataProvider, useAppData } from './context/AppDataContext';
import { DriveSyncProvider } from './context/DriveSyncContext';
import { ReflectionEntry } from './types/models';
import { getUnreadNotificationCount } from './utils/notificationState';

type ChildRoute =
  | { area: 'top' }
  | { area: 'child'; childId: string; tab: ChildTab };

type StaffViewRoute =
  | { view: 'dashboard' }
  | { view: 'list' }
  | { view: 'growth' }
  | { view: 'handover' }
  | {
      view: 'detail';
      childId: string;
      initialTab?: StaffChildTab;
      focusNoteId?: string;
      focusReflectionId?: string;
      autoOpenComments?: boolean;
    }
  | { view: 'settings' };

function isStaffPath(pathname: string): boolean {
  return pathname === '/staff' || pathname.startsWith('/staff/');
}

function AppContent() {
  const { data, deleteReflection } = useAppData();

  const [isStaffUrl, setIsStaffUrl] = useState<boolean>(() =>
    isStaffPath(window.location.pathname)
  );

  // Child area state (/)
  const [childRoute, setChildRoute] = useState<ChildRoute>({ area: 'top' });
  const [editingEntry, setEditingEntry] = useState<ReflectionEntry | null>(null);

  // Staff area state (/staff)
  const [authenticatedStaffId, setAuthenticatedStaffId] = useState<string | null>(null);
  const [staffRoute, setStaffRoute] = useState<StaffViewRoute>({ view: 'dashboard' });

  // Sync URL popstate (back/forward)
  useEffect(() => {
    const handlePopState = () => {
      const nextIsStaff = isStaffPath(window.location.pathname);
      setIsStaffUrl(nextIsStaff);
      setChildRoute({ area: 'top' });
      setEditingEntry(null);
      setAuthenticatedStaffId(null);
      setStaffRoute({ view: 'dashboard' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Keep authenticated staff member valid if roster changes
  const authenticatedStaff = authenticatedStaffId
    ? data.staffMembers.find((m) => m.id === authenticatedStaffId) ?? null
    : null;

  useEffect(() => {
    if (authenticatedStaffId && !authenticatedStaff) {
      setAuthenticatedStaffId(null);
    }
  }, [authenticatedStaff, authenticatedStaffId]);

  // Always open the top of the page when switching screens or tabs
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [isStaffUrl, childRoute, authenticatedStaffId, staffRoute]);

  // Dedicated Staff URL (/staff)
  if (isStaffUrl) {
    if (!authenticatedStaff) {
      return (
        <StaffLoginScreen
          onAuthenticated={(member) => {
            setAuthenticatedStaffId(member.id);
            setStaffRoute({ view: 'dashboard' });
          }}
        />
      );
    }

    const selectedChild =
      staffRoute.view === 'detail'
        ? data.children.find((c) => c.id === staffRoute.childId) ?? null
        : null;

    const effectiveView =
      staffRoute.view === 'detail' && !selectedChild ? 'list' : staffRoute.view;

    const unreadNotificationCount = getUnreadNotificationCount(
      data.notifications,
      data.notificationReadState,
      authenticatedStaff.id
    );

    return (
      <StaffShell
        activeStaffName={authenticatedStaff.name}
        activeView={effectiveView}
        unreadNotificationCount={unreadNotificationCount}
        onNavigate={(view) => setStaffRoute({ view })}
        onLogout={() => {
          setAuthenticatedStaffId(null);
          setStaffRoute({ view: 'dashboard' });
        }}
      >
        {effectiveView === 'dashboard' && (
          <StaffDashboardScreen
            activeStaffId={authenticatedStaff.id}
            activeStaffName={authenticatedStaff.name}
            onOpenNotificationTarget={(target) =>
              setStaffRoute({
                view: 'detail',
                childId: target.childId,
                initialTab: target.tab,
                focusNoteId: target.noteId,
                focusReflectionId: target.reflectionId,
                autoOpenComments: target.autoOpenComments,
              })
            }
            onGoToList={() => setStaffRoute({ view: 'list' })}
            onGoToGrowth={() => setStaffRoute({ view: 'growth' })}
          />
        )}

        {effectiveView === 'list' && (
          <StaffChildListScreen
            activeStaffId={authenticatedStaff.id}
            onSelectChild={(childId) => setStaffRoute({ view: 'detail', childId })}
          />
        )}

        {effectiveView === 'growth' && (
          <StaffGrowthScreen
            activeStaffId={authenticatedStaff.id}
            activeStaffName={authenticatedStaff.name}
            onBackToList={() => setStaffRoute({ view: 'list' })}
            onOpenChildDetail={(childId) => setStaffRoute({ view: 'detail', childId })}
          />
        )}

        {effectiveView === 'handover' && (
          <StaffHandoverScreen
            onSelectChild={(childId) => setStaffRoute({ view: 'detail', childId })}
          />
        )}

        {effectiveView === 'detail' && selectedChild && (
          <StaffChildDetailScreen
            child={selectedChild}
            activeStaffId={authenticatedStaff.id}
            activeStaffName={authenticatedStaff.name}
            onBackToList={() => setStaffRoute({ view: 'list' })}
            initialTab={staffRoute.view === 'detail' ? staffRoute.initialTab : undefined}
            focusNoteId={staffRoute.view === 'detail' ? staffRoute.focusNoteId : undefined}
            focusReflectionId={
              staffRoute.view === 'detail' ? staffRoute.focusReflectionId : undefined
            }
            autoOpenComments={
              staffRoute.view === 'detail' ? staffRoute.autoOpenComments : undefined
            }
          />
        )}

        {effectiveView === 'settings' && <StaffSettingsScreen />}
      </StaffShell>
    );
  }

  // Child area (/)
  const handleEnterChild = (childId: string) => {
    setEditingEntry(null);
    setChildRoute({ area: 'child', childId, tab: 'home' });
  };

  if (childRoute.area === 'child') {
    const child = data.children.find((c) => c.id === childRoute.childId);
    if (!child) {
      return <TopScreen onEnterChild={handleEnterChild} />;
    }

    const childReflections = data.reflections.filter((r) => r.childId === child.id);
    const childSecrets = data.secretEntries.filter((s) => s.childId === child.id);

    return (
      <ChildShell
        child={child}
        activeTab={childRoute.tab}
        onChangeTab={(tab) => {
          setEditingEntry(null);
          setChildRoute({ area: 'child', childId: child.id, tab });
        }}
        onExit={() => {
          setEditingEntry(null);
          setChildRoute({ area: 'top' });
        }}
      >
        {childRoute.tab === 'home' && (
          <ChildHomeScreen
            child={child}
            entries={childReflections}
            onNavigate={(tab) => {
              setEditingEntry(null);
              setChildRoute({ area: 'child', childId: child.id, tab });
            }}
            onEditEntry={(entry) => {
              setEditingEntry(entry);
              setChildRoute({ area: 'child', childId: child.id, tab: 'record' });
            }}
            onDeleteEntry={(entry) => deleteReflection(entry.id)}
          />
        )}

        {childRoute.tab === 'record' && (
          <ChildRecordScreen
            key={editingEntry ? editingEntry.id : 'new-record'}
            child={child}
            editingEntry={editingEntry}
            onSaved={() => {
              setEditingEntry(null);
              setChildRoute({ area: 'child', childId: child.id, tab: 'home' });
            }}
            onCancelEdit={() => {
              setEditingEntry(null);
              setChildRoute({ area: 'child', childId: child.id, tab: 'sky' });
            }}
            onGoToSky={() => {
              setEditingEntry(null);
              setChildRoute({ area: 'child', childId: child.id, tab: 'sky' });
            }}
          />
        )}

        {childRoute.tab === 'sky' && (
          <ChildSkyScreen
            child={child}
            entries={childReflections}
            onEditEntry={(entry) => {
              setEditingEntry(entry);
              setChildRoute({ area: 'child', childId: child.id, tab: 'record' });
            }}
            onDeleteEntry={(entry) => deleteReflection(entry.id)}
            onGoRecord={() => {
              setEditingEntry(null);
              setChildRoute({ area: 'child', childId: child.id, tab: 'record' });
            }}
          />
        )}

        {childRoute.tab === 'secret' && (
          <ChildSecretPocketScreen child={child} entries={childSecrets} />
        )}
      </ChildShell>
    );
  }

  return <TopScreen onEnterChild={handleEnterChild} />;
}

export function App() {
  return (
    <AppDataProvider>
      <DriveSyncProvider>
        <AppContent />
        <RestoreModal />
      </DriveSyncProvider>
    </AppDataProvider>
  );
}

export default App;
