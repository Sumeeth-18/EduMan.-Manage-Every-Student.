'use client';

import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, testFirestoreConnection } from '@/src/lib/firebase';
import {
  ensureUserBootstrapped,
  listPendingInvitesForEmail,
  listUserMemberships,
  loadInstituteWorkspaceData,
  updateUserProfileSettings,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import type {
  AppSectionId,
  MemberInvite,
  ThemePreference,
  UserMembership,
  UserProfile,
} from '@/src/lib/types';
import { AuthGate } from './AuthGate';
import { OfflineIndicator } from './PWAControls';

const AppShell = lazy(() => import('./AppShell').then((m) => ({ default: m.AppShell })));
const WorkspaceOnboarding = lazy(() =>
  import('./WorkspaceOnboarding').then((m) => ({ default: m.WorkspaceOnboarding })),
);
const AcademicsAndAttendanceView = lazy(() =>
  import('./views/AcademicsAndAttendanceView').then((m) => ({
    default: m.AcademicsAndAttendanceView,
  })),
);
const FeesAndExamsView = lazy(() =>
  import('./views/FeesAndExamsView').then((m) => ({ default: m.FeesAndExamsView })),
);
const GovernanceAndAdminView = lazy(() =>
  import('./views/GovernanceAndAdminView').then((m) => ({ default: m.GovernanceAndAdminView })),
);
const LearningAndCommsView = lazy(() =>
  import('./views/LearningAndCommsView').then((m) => ({ default: m.LearningAndCommsView })),
);
const OverviewView = lazy(() =>
  import('./views/OverviewView').then((m) => ({ default: m.OverviewView })),
);
const StudentsAndParentsView = lazy(() =>
  import('./views/StudentsAndParentsView').then((m) => ({ default: m.StudentsAndParentsView })),
);

export const EduManApp: React.FC = () => {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [memberships, setMemberships] = useState<UserMembership[]>([]);
  const [pendingInvites, setPendingInvites] = useState<MemberInvite[]>([]);
  const [activeInstituteId, setActiveInstituteId] = useState<string | null>(null);
  const [workspaceData, setWorkspaceData] = useState<WorkspaceDataset | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [activeSection, setActiveSection] = useState<AppSectionId>('overview');
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [theme, setTheme] = useState<ThemePreference>('light');
  const [asyncError, setAsyncError] = useState<Error | null>(null);

  if (asyncError) {
    throw asyncError;
  }

  // Sync Tailwind .dark class with theme state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const bootstrapSession = useCallback(async (currentUser: User) => {
    try {
      await testFirestoreConnection();
      const { profile, isSuperAdmin: sa } = await ensureUserBootstrapped(currentUser);
      setUserProfile(profile);
      setIsSuperAdmin(sa);
      setTheme(profile.themePreference === 'dark' ? 'dark' : 'light');

      const [mems, invites] = await Promise.all([
        listUserMemberships(currentUser.uid),
        listPendingInvitesForEmail(currentUser.email ?? ''),
      ]);
      setMemberships(mems);
      setPendingInvites(invites);

      const savedId = profile.activeInstituteId;
      const validSaved = mems.some((m) => m.instituteId === savedId && m.status === 'active');
      if (validSaved && savedId) {
        setActiveInstituteId(savedId);
        setShowOnboarding(false);
      } else if (mems.length > 0) {
        const firstActive = mems.find((m) => m.status === 'active') ?? mems[0];
        setActiveInstituteId(firstActive.instituteId);
        setShowOnboarding(false);
      } else {
        setActiveInstituteId(null);
        setShowOnboarding(true);
      }
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    }
  }, []);

  useEffect(() => {
    let settled = false;
    const fallbackTimer = window.setTimeout(() => {
      if (!settled) {
        setAuthReady(true);
      }
    }, 4000);

    const unsub = onAuthStateChanged(
      auth,
      (fbUser) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setUser(fbUser);
        setAuthReady(true);
        if (fbUser) {
          void bootstrapSession(fbUser);
        } else {
          setUserProfile(null);
          setIsSuperAdmin(false);
          setMemberships([]);
          setPendingInvites([]);
          setActiveInstituteId(null);
          setWorkspaceData(null);
        }
      },
      (err) => {
        settled = true;
        window.clearTimeout(fallbackTimer);
        setAuthReady(true);
        setAsyncError(err instanceof Error ? err : new Error(String(err)));
      },
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, [bootstrapSession]);

  const loadWorkspace = useCallback(async () => {
    if (!authReady || !user || !activeInstituteId) return;
    setLoadingWorkspace(true);
    try {
      const activeMembership =
        memberships.find((m) => m.instituteId === activeInstituteId) ?? null;
      const data = await loadInstituteWorkspaceData({
        instituteId: activeInstituteId,
        uid: user.uid,
        membership: activeMembership,
        isSuperAdmin,
      });
      setWorkspaceData(data);
      if (!data) {
        setShowOnboarding(true);
      }
    } catch (err) {
      setAsyncError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoadingWorkspace(false);
    }
  }, [authReady, user, activeInstituteId, memberships, isSuperAdmin]);

  useEffect(() => {
    if (!activeInstituteId || showOnboarding) return;
    const timer = window.setTimeout(() => {
      void loadWorkspace();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeInstituteId, showOnboarding, loadWorkspace]);

  const handleToggleTheme = () => {
    const next: ThemePreference = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user) {
      void updateUserProfileSettings(user.uid, { themePreference: next }).catch(() => undefined);
    }
  };

  const handleSwitchWorkspace = (instituteId: string) => {
    setActiveInstituteId(instituteId);
    setActiveSection('overview');
    setShowOnboarding(false);
    if (user) {
      void updateUserProfileSettings(user.uid, { activeInstituteId: instituteId }).catch(
        () => undefined,
      );
    }
  };

  const handleWorkspaceCreatedOrClaimed = async (instituteId: string) => {
    if (!user) return;
    const [mems, invites] = await Promise.all([
      listUserMemberships(user.uid),
      listPendingInvitesForEmail(user.email ?? ''),
    ]);
    setMemberships(mems);
    setPendingInvites(invites);
    setActiveInstituteId(instituteId);
    setActiveSection('overview');
    setShowOnboarding(false);
  };

  if (!authReady || !user) {
    return (
      <>
        <AuthGate
          theme={theme}
          onToggleTheme={handleToggleTheme}
          checkingSession={!authReady}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!userProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
        Loading verified profile and memberships...
      </div>
    );
  }

  if (showOnboarding || !activeInstituteId || (!workspaceData && !loadingWorkspace)) {
    return (
      <>
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
              Loading workspace selector...
            </div>
          }
        >
          <WorkspaceOnboarding
            user={user}
            displayName={userProfile.displayName}
            memberships={memberships}
            pendingInvites={pendingInvites}
            isSuperAdmin={isSuperAdmin}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            onSelectInstitute={handleSwitchWorkspace}
            onOpenSuperAdmin={() => {
              if (memberships[0]) {
                setActiveInstituteId(memberships[0].instituteId);
                setActiveSection('superadmin');
                setShowOnboarding(false);
              }
            }}
            onWorkspaceCreatedOrClaimed={handleWorkspaceCreatedOrClaimed}
          />
        </Suspense>
        <OfflineIndicator />
      </>
    );
  }

  if (!workspaceData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
        Loading institute workspace...
      </div>
    );
  }

  const activeMembership =
    memberships.find((m) => m.instituteId === workspaceData.institute.id) ?? null;

  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
            Loading EduMan. workspace...
          </div>
        }
      >
        <AppShell
          institute={workspaceData.institute}
          currentMember={workspaceData.currentMember}
          membership={activeMembership}
          allMemberships={memberships}
          isSuperAdmin={isSuperAdmin}
          userEmail={userProfile.email}
          userDisplayName={userProfile.displayName}
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onSwitchWorkspace={handleSwitchWorkspace}
          onManageWorkspaces={() => setShowOnboarding(true)}
          onRefresh={() => void loadWorkspace()}
          refreshing={loadingWorkspace}
          theme={theme}
          onToggleTheme={handleToggleTheme}
        >
          {activeSection === 'overview' && (
            <OverviewView
              data={workspaceData}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              onNavigate={setActiveSection}
            />
          )}
          {(activeSection === 'students' || activeSection === 'parents') && (
            <StudentsAndParentsView
              mode={activeSection}
              data={workspaceData}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              actorUid={user.uid}
              actorName={userProfile.displayName}
              onChanged={loadWorkspace}
            />
          )}
          {(activeSection === 'academics' || activeSection === 'attendance') && (
            <AcademicsAndAttendanceView
              mode={activeSection}
              data={workspaceData}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              actorUid={user.uid}
              actorName={userProfile.displayName}
              onChanged={loadWorkspace}
            />
          )}
          {(activeSection === 'fees' || activeSection === 'exams') && (
            <FeesAndExamsView
              mode={activeSection}
              data={workspaceData}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              actorUid={user.uid}
              actorName={userProfile.displayName}
              onChanged={loadWorkspace}
            />
          )}
          {(activeSection === 'timetable' ||
            activeSection === 'homework' ||
            activeSection === 'communication') && (
            <LearningAndCommsView
              mode={activeSection}
              data={workspaceData}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              actorUid={user.uid}
              actorName={userProfile.displayName}
              onChanged={loadWorkspace}
            />
          )}
          {(activeSection === 'staff' ||
            activeSection === 'reports' ||
            activeSection === 'search' ||
            activeSection === 'institute' ||
            activeSection === 'audit' ||
            activeSection === 'privacy' ||
            activeSection === 'superadmin') && (
            <GovernanceAndAdminView
              mode={activeSection}
              data={workspaceData}
              userProfile={userProfile}
              membership={activeMembership}
              isSuperAdmin={isSuperAdmin}
              actorUid={user.uid}
              actorName={userProfile.displayName}
              onChanged={async () => {
                await bootstrapSession(user);
                await loadWorkspace();
              }}
            />
          )}
        </AppShell>
      </Suspense>
      <OfflineIndicator />
    </>
  );
};
