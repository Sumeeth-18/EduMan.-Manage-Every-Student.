'use client';

import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  ArrowRight,
  Award,
  CheckSquare,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  IndianRupee,
  Moon,
  Sun,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { auth, googleProvider } from '@/src/lib/firebase';
import type { ThemePreference } from '@/src/lib/types';
import { EduManFooter, type FooterScreenLink } from './EduManFooter';
import { EduManLogo } from './EduManLogo';
import { PWAInstallButton } from './PWAControls';

export type PublicScreen = 'home' | 'features' | 'signin' | 'signup';

interface AuthGateProps {
  theme: ThemePreference;
  onToggleTheme: () => void;
  onStartGuestTour: () => void;
  initialScreen?: PublicScreen;
  checkingSession?: boolean;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';
  const msg = err instanceof Error ? err.message : 'Authentication failed. Please try again.';

  if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
    return 'Email & Password sign-in is not yet enabled in Firebase Authentication. Enable Email/Password under Authentication → Sign-in method in your Firebase console, or use Continue with Google.';
  }
  if (code === 'auth/email-already-in-use' || msg.includes('email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In to continue.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Incorrect email or password. Check your details or reset your password.';
  }
  if (code === 'auth/weak-password') {
    return 'Choose a stronger password with at least 8 characters.';
  }
  if (code === 'auth/invalid-email') {
    return 'Enter a valid email address.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment before trying again.';
  }
  if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
    return 'Google sign-in window was closed before completing authentication.';
  }
  return msg;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  theme,
  onToggleTheme,
  onStartGuestTour,
  initialScreen = 'home',
  checkingSession = false,
}) => {
  const [screen, setScreen] = useState<PublicScreen>(initialScreen);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  // Email/Password state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const switchScreen = (next: PublicScreen) => {
    setScreen(next);
    setErrorMsg(null);
    setInfoMsg(null);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleGoogleAuth = async () => {
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      setErrorMsg('Enter your full name to create an account.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 120) });
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setErrorMsg('Enter your email address above first to receive a reset link.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setInfoMsg(`Password reset email sent to ${email.trim()}.`);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const footerLinks: FooterScreenLink[] = [
    { label: 'Home', onClick: () => switchScreen('home'), active: screen === 'home' },
    { label: 'Features', onClick: () => switchScreen('features'), active: screen === 'features' },
    { label: 'Guest Tour', onClick: onStartGuestTour },
    { label: 'Sign In', onClick: () => switchScreen('signin'), active: screen === 'signin' },
    {
      label: 'Create Workspace',
      onClick: () => switchScreen('signup'),
      active: screen === 'signup',
    },
  ];

  return (
    <div className="flex min-h-dvh flex-col bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      {/* 3-Zone Top Navigation */}
      <header className="border-b border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-[#151515]/95">
        <div className="mx-auto flex max-w-[72rem] flex-wrap items-center justify-between gap-4 px-[var(--space-page-x)] py-[clamp(0.75rem,1.5dvh,1rem)]">
          <button
            type="button"
            onClick={() => switchScreen('home')}
            className="flex shrink-0 items-center gap-3 text-left"
          >
            <EduManLogo size="sm" />
            <span className="font-serif text-xl tracking-tight text-[#0E324D] dark:text-white">
              EduMan.
            </span>
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-[clamp(1rem,2dvw,1.75rem)] text-sm font-medium text-neutral-600 dark:text-neutral-300 md:flex"
          >
            {footerLinks.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={link.onClick}
                className={`shrink-0 transition hover:text-[#204E72] hover:underline dark:hover:text-[#B3CCE0] ${
                  link.active ? 'font-semibold text-[#0E324D] dark:text-white' : ''
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-[2.5rem] w-[2.5rem] items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200 dark:hover:bg-neutral-800"
            >
              {theme === 'dark' ? (
                <Sun className="h-[1rem] w-[1rem]" aria-hidden="true" />
              ) : (
                <Moon className="h-[1rem] w-[1rem]" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => switchScreen(screen === 'signup' ? 'signin' : 'signup')}
              className="inline-flex min-h-[2.5rem] shrink-0 items-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1em] py-[0.5em] text-sm font-semibold text-white transition hover:bg-[#0E324D]"
            >
              <span>
                {checkingSession
                  ? 'Checking session...'
                  : screen === 'signup'
                    ? 'Sign In'
                    : 'Create Workspace'}
              </span>
              <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Viewport — Single Focused Screen at a Time */}
      <main className="eduman-container mx-auto flex w-full max-w-[72rem] flex-1 flex-col justify-center px-[var(--space-page-x)] py-[clamp(2rem,5dvh,4rem)]">
        <AnimatePresence mode="wait">
          {screen === 'home' && (
            <motion.section
              key="home"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-[clamp(2rem,5dvh,3.5rem)]"
            >
              <div className="mx-auto max-w-[46rem] text-center">
                <h1 className="eduman-hero-title font-serif text-[#0E324D] dark:text-white">
                  Every student. One calm workspace.
                </h1>
                <p className="mx-auto mt-4 max-w-[34rem] text-[clamp(0.95rem,0.9rem+0.25dvw,1.0625rem)] leading-relaxed text-neutral-600 dark:text-neutral-300">
                  Students, attendance, fee ledgers, and parent updates in one place.
                </p>

                <div className="mt-[clamp(1.5rem,3dvh,2rem)] flex flex-wrap items-center justify-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => switchScreen('signup')}
                    className="inline-flex min-h-[3rem] items-center gap-[0.6em] rounded-lg bg-[#204E72] px-[1.5em] py-[0.75em] text-sm font-semibold text-white transition hover:bg-[#0E324D]"
                  >
                    <span>Create Workspace</span>
                    <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onStartGuestTour}
                    className="inline-flex min-h-[3rem] items-center gap-[0.5em] rounded-lg border border-[#3F6038]/50 bg-[#B0C9AB]/20 px-[1.35em] py-[0.75em] text-sm font-semibold text-[#2C4727] transition hover:bg-[#B0C9AB]/35 dark:border-[#B0C9AB]/40 dark:bg-[#3F6038]/25 dark:text-[#B0C9AB] dark:hover:bg-[#3F6038]/40"
                  >
                    <Compass className="h-[1em] w-[1em]" aria-hidden="true" />
                    <span>Guest Tour</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => switchScreen('signin')}
                    className="inline-flex min-h-[3rem] items-center gap-[0.5em] rounded-lg border border-neutral-300 bg-white px-[1.5em] py-[0.75em] text-sm font-semibold text-neutral-800 transition hover:bg-neutral-100 dark:border-neutral-700 dark:bg-[#171717] dark:text-neutral-100 dark:hover:bg-neutral-800"
                  >
                    <span>Sign In</span>
                  </button>
                </div>
              </div>

              {/* Clean 4-item at-a-glance strip */}
              <div className="eduman-grid-4">
                {[
                  {
                    icon: GraduationCap,
                    title: 'Students & Parents',
                    summary: 'Central records with verified guardian links.',
                  },
                  {
                    icon: CheckSquare,
                    title: 'Attendance',
                    summary: 'Fast batch registers reviewed before publishing.',
                  },
                  {
                    icon: IndianRupee,
                    title: 'Fee Ledgers',
                    summary: 'Track balances, discounts, and receipts.',
                  },
                  {
                    icon: Award,
                    title: 'Exams & Notices',
                    summary: 'Publish results, homework, and circulars.',
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <div
                      key={card.title}
                      className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]"
                    >
                      <div className="inline-flex h-[2.5rem] w-[2.5rem] items-center justify-center rounded-lg bg-[#B3CCE0]/30 text-[#204E72] dark:bg-[#204E72]/30 dark:text-[#B3CCE0]">
                        <Icon className="h-[1.25rem] w-[1.25rem]" aria-hidden="true" />
                      </div>
                      <h2 className="mt-3.5 text-sm font-semibold text-[#0E324D] dark:text-white">
                        {card.title}
                      </h2>
                      <p className="mt-1 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                        {card.summary}
                      </p>
                    </div>
                  );
                })}
              </div>
            </motion.section>
          )}

          {screen === 'features' && (
            <motion.section
              key="features"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-8"
            >
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-6 dark:border-neutral-800">
                <h1 className="eduman-page-title font-serif text-[#0E324D] dark:text-white">
                  Clear tools for every team
                </h1>
                <button
                  type="button"
                  onClick={() => switchScreen('signup')}
                  className="inline-flex min-h-[2.75rem] items-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1.35em] py-[0.625em] text-sm font-semibold text-white transition hover:bg-[#0E324D]"
                >
                  <span>Create Workspace</span>
                  <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
                </button>
              </div>

              <div className="eduman-grid-3">
                {[
                  {
                    title: 'Institutes & Branches',
                    desc: 'Isolated organisation codes and academic sessions for each campus.',
                  },
                  {
                    title: 'Guardian Access',
                    desc: 'Parents view attendance, fees, homework, and marks only for linked children.',
                  },
                  {
                    title: 'Reviewed Attendance',
                    desc: 'Draft registers require explicit teacher review before publishing.',
                  },
                  {
                    title: 'External Fee Tracking',
                    desc: 'Record cash, UPI, or bank transfer payments with clean printable receipts.',
                  },
                  {
                    title: 'Schedules & Homework',
                    desc: 'Share weekly timetables, calendar dates, and study links effortlessly.',
                  },
                  {
                    title: 'Role Permissions',
                    desc: 'Built-in Owner, Admin, Teacher, Accountant, Parent, and custom roles.',
                  },
                ].map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]"
                  >
                    <h2 className="eduman-section-title font-semibold text-[#0E324D] dark:text-white">
                      {item.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">
                      {item.desc}
                    </p>
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {(screen === 'signin' || screen === 'signup') && (
            <motion.section
              key={screen}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mx-auto w-full max-w-[28rem]"
            >
              <div className="rounded-xl border border-neutral-200 bg-white p-[clamp(1.25rem,3dvw,1.75rem)] dark:border-neutral-800 dark:bg-[#171717]">
                {/* Two Clear Mode Tabs */}
                <div className="grid grid-cols-2 gap-1 rounded-lg bg-neutral-100 p-1 dark:bg-[#111111]">
                  <button
                    type="button"
                    onClick={() => switchScreen('signin')}
                    className={`min-h-[2.5rem] rounded-md px-2 text-xs font-semibold transition ${
                      screen === 'signin'
                        ? 'bg-white text-[#0E324D] shadow-sm dark:bg-[#1E1E1E] dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => switchScreen('signup')}
                    className={`min-h-[2.5rem] rounded-md px-2 text-xs font-semibold transition ${
                      screen === 'signup'
                        ? 'bg-white text-[#0E324D] shadow-sm dark:bg-[#1E1E1E] dark:text-white'
                        : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                    }`}
                  >
                    Create Workspace
                  </button>
                </div>

                <h1 className="mt-6 eduman-page-title font-serif text-[#0E324D] dark:text-white">
                  {screen === 'signin' ? 'Sign in' : 'Create account'}
                </h1>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mt-5 rounded-lg border border-red-300 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                  >
                    {errorMsg}
                  </div>
                )}

                {infoMsg && (
                  <div
                    role="status"
                    className="mt-5 rounded-lg border border-[#3F6038]/40 bg-[#B0C9AB]/25 px-3.5 py-3 text-xs leading-relaxed text-[#2C4727] dark:text-[#B0C9AB]"
                  >
                    {infoMsg}
                  </div>
                )}

                <form
                  onSubmit={(e) =>
                    void (screen === 'signin' ? handleEmailSignIn(e) : handleEmailSignUp(e))
                  }
                  className="mt-5 space-y-4"
                >
                  {screen === 'signup' && (
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Full Name
                      </label>
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        maxLength={120}
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Your full name"
                        className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                      />
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="auth-email"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Email Address
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@institute.edu"
                      className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="auth-password"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Password
                      </label>
                      {screen === 'signin' && (
                        <button
                          type="button"
                          onClick={() => void handlePasswordReset()}
                          disabled={busy}
                          className="text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative mt-1.5">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete={screen === 'signin' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={screen === 'signup' ? 'At least 8 characters' : 'Enter password'}
                        className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-3.5 pr-11 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-1 flex w-9 items-center justify-center rounded-md text-neutral-500 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[2.875rem] w-full items-center justify-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1.25em] py-[0.625em] text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-60"
                  >
                    <span>
                      {busy
                        ? screen === 'signin'
                          ? 'Signing in...'
                          : 'Creating account...'
                        : screen === 'signin'
                          ? 'Sign In'
                          : 'Create Account & Continue'}
                    </span>
                    <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-neutral-400">
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                  <span>or</span>
                  <span className="h-px flex-1 bg-neutral-200 dark:bg-neutral-800" />
                </div>

                <button
                  type="button"
                  onClick={() => void handleGoogleAuth()}
                  disabled={busy}
                  className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-[0.5em] rounded-lg border border-neutral-300 bg-white px-[1em] py-[0.625em] text-sm font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100 dark:hover:bg-neutral-800"
                >
                  <span>Continue with Google</span>
                </button>

                <div className="mt-5 border-t border-neutral-200 pt-4 text-center dark:border-neutral-800">
                  <button
                    type="button"
                    onClick={onStartGuestTour}
                    className="inline-flex items-center gap-[0.45em] text-xs font-semibold text-[#204E72] hover:underline dark:text-[#B3CCE0]"
                  >
                    <Compass className="h-[1em] w-[1em]" aria-hidden="true" />
                    <span>Explore full app in Guest Tour</span>
                  </button>
                </div>
              </div>
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <EduManFooter
        screenLinks={footerLinks}
        ctaLabel={screen === 'signup' ? 'Sign In Instead' : 'Create Workspace'}
        onCtaClick={() => switchScreen(screen === 'signup' ? 'signin' : 'signup')}
      />
    </div>
  );
};
