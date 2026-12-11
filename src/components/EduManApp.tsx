'use client';

import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { ArrowRight, KeyRound, LogOut, MailCheck, Moon, Sun } from 'lucide-react';
import { auth, testFirestoreConnection } from '@/src/lib/firebase';
import {
  ensureUserBootstrapped,
  getDemoSessionContext,
  listPendingInvitesForEmail,
  listUserMemberships,
  loadInstituteWorkspaceData,
  resetDemoWorkspace,
  updateUserProfileSettings,
  type GuestPerspective,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import type {
  AppSectionId,
  MemberInvite,
  ThemePreference,
  UserMembership,
  UserProfile,
} from '@/src/lib/types';
import { AuthGate, type PublicScreen } from './AuthGate';
import { EduManFooter } from './EduManFooter';
import { EduManLogo } from './EduManLogo';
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
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<{ type: 'info' | 'err'; text: string } | null>(
    null,
  );
  const [otpStep, setOtpStep] = useState<'code' | 'link'>('code');
  const [otpCode, setOtpCode] = useState('');
  const [otpChallengeToken, setOtpChallengeToken] = useState('');
  const [otpExpiresAt, setOtpExpiresAt] = useState<number | null>(null);
  const [otpRemainingSec, setOtpRemainingSec] = useState<number>(0);
  const [otpCooldownSec, setOtpCooldownSec] = useState<number>(0);
  const autoOtpSentUidRef = useRef<string | null>(null);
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
  const [guestPreview, setGuestPreview] = useState(false);
  const [guestPerspective, setGuestPerspective] = useState<GuestPerspective>('staff');
  const [guestRevision, setGuestRevision] = useState(0);
  const [guestAuthTarget, setGuestAuthTarget] = useState<PublicScreen>('home');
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
        setVerifyNotice(null);
        if (fbUser) {
          setGuestPreview(false);
          setEmailVerified(fbUser.emailVerified);
          if (fbUser.emailVerified) {
            void bootstrapSession(fbUser);
          }
        } else {
          setEmailVerified(false);
          autoOtpSentUidRef.current = null;
          setOtpStep('code');
          setOtpCode('');
          setOtpChallengeToken('');
          setOtpExpiresAt(null);
          setOtpRemainingSec(0);
          setOtpCooldownSec(0);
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
    if (!authReady || !user || !emailVerified || !activeInstituteId) return;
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
  }, [authReady, user, emailVerified, activeInstituteId, memberships, isSuperAdmin]);

  useEffect(() => {
    if (!activeInstituteId || showOnboarding || !emailVerified) return;
    const timer = window.setTimeout(() => {
      void loadWorkspace();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeInstituteId, showOnboarding, emailVerified, loadWorkspace]);

  const handleToggleTheme = () => {
    const next: ThemePreference = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (user && emailVerified) {
      void updateUserProfileSettings(user.uid, { themePreference: next }).catch(() => undefined);
    }
  };

  const handleSendOtpCode = useCallback(async (targetUser: User, isManual = true) => {
    setVerifyBusy(true);
    if (isManual) setVerifyNotice(null);
    try {
      const token = await targetUser.getIdToken();
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as {
        ok?: boolean;
        expiresAt?: number;
        challengeToken?: string;
        error?: string;
        retryAfterSec?: number;
      };
      if (!res.ok) {
        if (json.retryAfterSec) {
          setOtpCooldownSec(json.retryAfterSec);
        }
        if (res.status === 429 && !isManual) {
          setVerifyNotice({
            type: 'info',
            text: `A 6-digit code was recently sent to ${targetUser.email}. Enter it below or resend in ${json.retryAfterSec ?? 60}s.`,
          });
          return;
        }
        setVerifyNotice({
          type: 'err',
          text: json.error || 'Could not send 6-digit verification email.',
        });
        return;
      }
      if (json.challengeToken) setOtpChallengeToken(json.challengeToken);
      if (json.expiresAt) {
        setOtpExpiresAt(json.expiresAt);
        setOtpRemainingSec(Math.max(0, Math.ceil((json.expiresAt - Date.now()) / 1000)));
      }
      setOtpCooldownSec(60);
      setOtpCode('');
      setVerifyNotice({
        type: 'info',
        text: `A unique 6-digit code was sent to ${targetUser.email}. Valid for 10 minutes.`,
      });
    } catch {
      setVerifyNotice({
        type: 'err',
        text: 'Unable to send verification code right now.',
      });
    } finally {
      setVerifyBusy(false);
    }
  }, []);

  // Countdown timers for 10-minute OTP expiry and 60s resend cooldown
  useEffect(() => {
    if (!user || emailVerified) return;
    const timer = window.setInterval(() => {
      if (otpExpiresAt) {
        setOtpRemainingSec(Math.max(0, Math.ceil((otpExpiresAt - Date.now()) / 1000)));
      }
      setOtpCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [user, emailVerified, otpExpiresAt]);

  // Check OTP status on unverified session load and auto-send once if needed
  useEffect(() => {
    if (!user || emailVerified) return;
    if (autoOtpSentUidRef.current === user.uid) return;
    autoOtpSentUidRef.current = user.uid;

    let cancelled = false;
    void (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/auth/otp/status', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (cancelled) return;
        if (res.ok) {
          const json = (await res.json()) as { otpVerified?: boolean };
          if (json.otpVerified) {
            setOtpStep('link');
            return;
          }
        }
      } catch {
        // Proceed to send code cleanly
      }
      if (!cancelled) {
        await handleSendOtpCode(user, false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, emailVerified, handleSendOtpCode]);

  const handleVerifyOtpCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const cleanCode = otpCode.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(cleanCode)) {
      setVerifyNotice({ type: 'err', text: 'Enter the 6-digit numeric code from your email.' });
      return;
    }
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          code: cleanCode,
          challengeToken: otpChallengeToken || undefined,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        firebaseEmailVerified?: boolean;
      };
      if (!res.ok || !json.ok) {
        setVerifyNotice({
          type: 'err',
          text: json.error || 'Verification failed. Check your 6-digit code.',
        });
        return;
      }

      await user.reload();
      await user.getIdToken(true);
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        setUser(refreshed);
        setEmailVerified(true);
        await bootstrapSession(refreshed);
        return;
      }

      await sendEmailVerification(user).catch(() => undefined);
      setOtpStep('link');
      setVerifyNotice({
        type: 'info',
        text: `6-digit code verified. Open the activation link sent to ${user.email}, then tap Continue.`,
      });
    } catch {
      setVerifyNotice({ type: 'err', text: 'Unable to verify code right now.' });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleCheckEmailVerification = async () => {
    if (!user) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await user.reload();
      await user.getIdToken(true);
      const refreshed = auth.currentUser;
      if (refreshed?.emailVerified) {
        setUser(refreshed);
        setEmailVerified(true);
        await bootstrapSession(refreshed);
      } else {
        setVerifyNotice({
          type: 'err',
          text: 'Activation link not confirmed yet. Open the link in your inbox, then tap Continue.',
        });
      }
    } catch (err) {
      setVerifyNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to check verification status right now.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await sendEmailVerification(user);
      setVerifyNotice({
        type: 'info',
        text: `Activation link sent again to ${user.email}.`,
      });
    } catch (err) {
      setVerifyNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to resend activation link right now.',
      });
    } finally {
      setVerifyBusy(false);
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

  const handleStartGuestTour = () => {
    resetDemoWorkspace();
    setGuestPerspective('staff');
    setActiveSection('overview');
    setGuestPreview(true);
    setGuestRevision((r) => r + 1);
  };

  const handleExitGuestPreview = (target: 'home' | 'signin' | 'signup' = 'home') => {
    setGuestPreview(false);
    setGuestAuthTarget(target);
    setActiveSection('overview');
  };

  const handleSwitchGuestPerspective = (next: GuestPerspective) => {
    setGuestPerspective(next);
    setActiveSection('overview');
  };

  if ((!authReady || !user) && guestPreview) {
    // Include guestRevision so state refreshes cleanly after any in-memory demo write
    const demoSession = getDemoSessionContext(guestPerspective);
    void guestRevision;
    const demoChanged = async () => {
      setGuestRevision((r) => r + 1);
    };

    return (
      <>
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
              Opening Guest Tour...
            </div>
          }
        >
          <AppShell
            institute={demoSession.dataset.institute}
            currentMember={demoSession.dataset.currentMember}
            membership={demoSession.membership}
            allMemberships={[demoSession.membership]}
            isSuperAdmin={false}
            userEmail={demoSession.userProfile.email}
            userDisplayName={demoSession.userProfile.displayName}
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            onSwitchWorkspace={() => undefined}
            onManageWorkspaces={() => handleExitGuestPreview('signup')}
            onRefresh={() => setGuestRevision((r) => r + 1)}
            refreshing={false}
            theme={theme}
            onToggleTheme={handleToggleTheme}
            isGuestPreview
            guestPerspective={guestPerspective}
            onSwitchGuestPerspective={handleSwitchGuestPerspective}
            onExitGuestPreview={handleExitGuestPreview}
          >
            {activeSection === 'overview' && (
              <OverviewView
                data={demoSession.dataset}
                membership={demoSession.membership}
                isSuperAdmin={false}
                onNavigate={setActiveSection}
              />
            )}
            {(activeSection === 'students' || activeSection === 'parents') && (
              <StudentsAndParentsView
                mode={activeSection}
                data={demoSession.dataset}
                membership={demoSession.membership}
                isSuperAdmin={false}
                actorUid={demoSession.actor.uid}
                actorName={demoSession.actor.name}
                onChanged={demoChanged}
              />
            )}
            {(activeSection === 'academics' || activeSection === 'attendance') && (
              <AcademicsAndAttendanceView
                mode={activeSection}
                data={demoSession.dataset}
                membership={demoSession.membership}
                isSuperAdmin={false}
                actorUid={demoSession.actor.uid}
                actorName={demoSession.actor.name}
                onChanged={demoChanged}
              />
            )}
            {(activeSection === 'fees' || activeSection === 'exams') && (
              <FeesAndExamsView
                mode={activeSection}
                data={demoSession.dataset}
                membership={demoSession.membership}
                isSuperAdmin={false}
                actorUid={demoSession.actor.uid}
                actorName={demoSession.actor.name}
                onChanged={demoChanged}
              />
            )}
            {(activeSection === 'timetable' ||
              activeSection === 'homework' ||
              activeSection === 'communication') && (
              <LearningAndCommsView
                mode={activeSection}
                data={demoSession.dataset}
                membership={demoSession.membership}
                isSuperAdmin={false}
                actorUid={demoSession.actor.uid}
                actorName={demoSession.actor.name}
                onChanged={demoChanged}
              />
            )}
            {(activeSection === 'staff' ||
              activeSection === 'reports' ||
              activeSection === 'search' ||
              activeSection === 'institute' ||
              activeSection === 'audit' ||
              activeSection === 'privacy') && (
              <GovernanceAndAdminView
                mode={activeSection}
                data={demoSession.dataset}
                userProfile={demoSession.userProfile}
                membership={demoSession.membership}
                isSuperAdmin={false}
                actorUid={demoSession.actor.uid}
                actorName={demoSession.actor.name}
                onChanged={demoChanged}
              />
            )}
          </AppShell>
        </Suspense>
        <OfflineIndicator />
      </>
    );
  }

  if (!authReady || !user) {
    return (
      <>
        <AuthGate
          theme={theme}
          onToggleTheme={handleToggleTheme}
          onStartGuestTour={handleStartGuestTour}
          initialScreen={guestAuthTarget}
          checkingSession={!authReady}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (!emailVerified) {
    const mins = Math.floor(otpRemainingSec / 60);
    const secs = otpRemainingSec % 60;
    const countdownLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

    return (
      <div className="flex min-h-dvh flex-col bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
        <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#151515]">
          <div className="mx-auto flex max-w-[64rem] flex-wrap items-center justify-between gap-4 px-[var(--space-page-x)] py-[clamp(0.75rem,1.5dvh,1rem)]">
            <div className="flex items-center gap-3">
              <EduManLogo size="sm" />
              <span className="font-serif text-xl text-[#0E324D] dark:text-white">EduMan.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTheme}
                aria-label="Toggle theme"
                className="inline-flex h-[2.5rem] w-[2.5rem] items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200"
              >
                {theme === 'dark' ? (
                  <Sun className="h-[1rem] w-[1rem]" aria-hidden="true" />
                ) : (
                  <Moon className="h-[1rem] w-[1rem]" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="inline-flex min-h-[2.5rem] items-center gap-[0.45em] rounded-lg border border-neutral-200 bg-white px-[0.875em] py-[0.5em] text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200"
              >
                <LogOut className="h-[1em] w-[1em]" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[28rem] flex-1 items-center px-[var(--space-page-x)] py-[var(--space-page-y)]">
          <div className="w-full rounded-xl border border-neutral-200 bg-white p-[clamp(1.25rem,3dvw,1.75rem)] dark:border-neutral-800 dark:bg-[#171717]">
            <div className="inline-flex h-[2.75rem] w-[2.75rem] items-center justify-center rounded-lg bg-[#B3CCE0]/30 text-[#204E72] dark:bg-[#204E72]/30 dark:text-[#B3CCE0]">
              {otpStep === 'code' ? (
                <KeyRound className="h-[1.25rem] w-[1.25rem]" aria-hidden="true" />
              ) : (
                <MailCheck className="h-[1.25rem] w-[1.25rem]" aria-hidden="true" />
              )}
            </div>
            <h1 className="mt-4 eduman-page-title font-serif text-[#0E324D] dark:text-white">
              {otpStep === 'code' ? 'Verify your email' : 'Check your inbox'}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              {otpStep === 'code' ? (
                <>
                  Code sent to{' '}
                  <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-white break-all">
                    {user.email}
                  </span>
                  . Expires in{' '}
                  <span className="font-mono text-xs font-semibold text-[#204E72] dark:text-[#B3CCE0]">
                    {otpExpiresAt ? (otpRemainingSec > 0 ? countdownLabel : 'Expired') : '10:00'}
                  </span>
                  .
                </>
              ) : (
                <>
                  Open the activation link sent to{' '}
                  <span className="font-mono text-xs font-semibold text-neutral-900 dark:text-white break-all">
                    {user.email}
                  </span>
                  , then tap Continue.
                </>
              )}
            </p>

            {verifyNotice && (
              <div
                role="status"
                className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs ${
                  verifyNotice.type === 'err'
                    ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
                    : 'border-[#3F6038]/40 bg-[#B0C9AB]/20 text-[#2C4727] dark:text-[#B0C9AB]'
                }`}
              >
                {verifyNotice.text}
              </div>
            )}

            {otpStep === 'code' ? (
              <form onSubmit={(e) => void handleVerifyOtpCode(e)} className="mt-5 space-y-3">
                <div>
                  <label
                    htmlFor="otp-code-input"
                    className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                  >
                    6-Digit Code
                  </label>
                  <input
                    id="otp-code-input"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-4 py-3 text-center font-mono text-2xl font-bold tracking-[0.35em] text-[#0E324D] focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifyBusy || otpCode.length !== 6}
                  className="inline-flex min-h-[2.875rem] w-full items-center justify-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1.25em] py-[0.625em] text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-60"
                >
                  <span>{verifyBusy ? 'Verifying...' : 'Verify Code'}</span>
                  <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={verifyBusy || otpCooldownSec > 0}
                  onClick={() => void handleSendOtpCode(user, true)}
                  className="inline-flex min-h-[2.5rem] w-full items-center justify-center rounded-lg border border-neutral-200 px-[1em] py-[0.5em] text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  {otpCooldownSec > 0
                    ? `Resend Code (${otpCooldownSec}s)`
                    : 'Resend Code'}
                </button>
              </form>
            ) : (
              <>
                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleCheckEmailVerification()}
                  className="mt-6 inline-flex min-h-[2.875rem] w-full items-center justify-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1.25em] py-[0.625em] text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-60"
                >
                  <span>{verifyBusy ? 'Checking...' : "Continue"}</span>
                  <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  disabled={verifyBusy}
                  onClick={() => void handleResendVerification()}
                  className="mt-3 inline-flex min-h-[2.5rem] w-full items-center justify-center rounded-lg border border-neutral-200 px-[1em] py-[0.5em] text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
                >
                  Resend Link
                </button>
              </>
            )}
          </div>
        </main>

        <EduManFooter
          screenLinks={[
            { label: 'Verify Email', onClick: () => undefined, active: true },
            { label: 'Sign Out', onClick: () => void signOut(auth) },
          ]}
          ctaLabel={otpStep === 'code' ? 'Resend Code' : 'Check & Continue'}
          onCtaClick={() =>
            void (otpStep === 'code'
              ? handleSendOtpCode(user, true)
              : handleCheckEmailVerification())
          }
        />
        <OfflineIndicator />
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
        Loading workspace profile...
      </div>
    );
  }

  if (showOnboarding || !activeInstituteId || (!workspaceData && !loadingWorkspace)) {
    return (
      <>
        <Suspense
          fallback={
            <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
              Loading workspaces...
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
      <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
        Opening workspace...
      </div>
    );
  }

  const activeMembership =
    memberships.find((m) => m.instituteId === workspaceData.institute.id) ?? null;

  return (
    <>
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#F8FAFC] text-sm text-neutral-600 dark:bg-[#111111] dark:text-neutral-300">
            Opening workspace...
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
