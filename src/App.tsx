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
  const {
    data,
    currentStaff,
    kioskActiveChildId,
    deleteReflection,
    logoutStaff,
    exitKioskChild,
  } = useAppData();

  const [isStaffUrl, setIsStaffUrl] = useState<boolean>(() =>
    isStaffPath(window.location.pathname)
  );

  // Child area state (/)
  const [childRoute, setChildRoute] = useState<ChildRoute>({ area: 'top' });
  const [editingEntry, setEditingEntry] = useState<ReflectionEntry | null>(null);

  // Staff area state (/staff)
  const [staffRoute, setStaffRoute] = useState<StaffViewRoute>({ view: 'dashboard' });

  // Sync URL popstate (back/forward)
  useEffect(() => {
    const handlePopState = () => {
      const nextIsStaff = isStaffPath(window.location.pathname);
      setIsStaffUrl(nextIsStaff);
      setChildRoute({ area: 'top' });
      setEditingEntry(null);
      setStaffRoute({ view: 'dashboard' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Reset staff route when authenticated staff changes
  useEffect(() => {
    setStaffRoute({ view: 'dashboard' });
  }, [currentStaff?.id]);

  // Reset child route if kiosk session closes
  useEffect(() => {
    if (!kioskActiveChildId && childRoute.area === 'child') {
      setChildRoute({ area: 'top' });
      setEditingEntry(null);
    }
  }, [childRoute.area, kioskActiveChildId]);

  // Always open the top of the page when switching screens or tabs
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [isStaffUrl, childRoute, currentStaff?.id, staffRoute]);

  // Dedicated Staff URL (/staff)
  if (isStaffUrl) {
    if (!currentStaff) {
      return <StaffLoginScreen />;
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
      currentStaff.id
    );

    return (
      <StaffShell
        activeStaffName={currentStaff.name}
        activeView={effectiveView}
        unreadNotificationCount={unreadNotificationCount}
        onNavigate={(view) => setStaffRoute({ view })}
        onLogout={() => {
          setStaffRoute({ view: 'dashboard' });
          void logoutStaff();
        }}
      >
        {effectiveView === 'dashboard' && (
          <StaffDashboardScreen
            activeStaffId={currentStaff.id}
            activeStaffName={currentStaff.name}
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
            activeStaffId={currentStaff.id}
            onSelectChild={(childId) => setStaffRoute({ view: 'detail', childId })}
          />
        )}

        {effectiveView === 'growth' && (
          <StaffGrowthScreen
            activeStaffId={currentStaff.id}
            activeStaffName={currentStaff.name}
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
            activeStaffId={currentStaff.id}
            activeStaffName={currentStaff.name}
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
    if (!child || kioskActiveChildId !== child.id) {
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
          void exitKioskChild();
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
