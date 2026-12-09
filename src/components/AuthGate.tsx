'use client';

import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { auth, googleProvider } from '@/src/lib/firebase';
import type { ThemePreference } from '@/src/lib/types';
import { EduManLogo } from './EduManLogo';
import { PWAInstallButton } from './PWAControls';

interface AuthGateProps {
  theme: ThemePreference;
  onToggleTheme: () => void;
  checkingSession?: boolean;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  theme,
  onToggleTheme,
  checkingSession = false,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in popup was closed before completing authentication.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
        <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
          <EduManLogo size="sm" />
          <span className="font-serif text-xl tracking-tight text-[#0E324D] dark:text-white">
            EduMan.
          </span>
        </div>

        <nav className="hidden items-center gap-6 text-sm font-medium text-neutral-600 dark:text-neutral-300 md:flex">
          <a href="#modules" className="whitespace-nowrap shrink-0 hover:text-[#204E72] dark:hover:text-[#B3CCE0]">
            Modules
          </a>
          <a href="#workflows" className="whitespace-nowrap shrink-0 hover:text-[#204E72] dark:hover:text-[#B3CCE0]">
            Workflows
          </a>
          <a href="#privacy" className="whitespace-nowrap shrink-0 hover:text-[#204E72] dark:hover:text-[#B3CCE0]">
            Privacy & Cost
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#191919] dark:text-neutral-200 dark:hover:bg-neutral-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => void handleGoogleSignIn()}
            disabled={signingIn}
            className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap shrink-0 rounded-lg bg-[#204E72] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#0E324D] disabled:opacity-60"
          >
            <span>
              {signingIn
                ? 'Signing in...'
                : checkingSession
                  ? 'Sign In (Checking session...)'
                  : 'Sign In'}
            </span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-12 lg:py-16">
        <section className="grid items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-center lg:col-span-7">
            <div className="flex items-center gap-3 text-xs font-medium text-[#3F6038] dark:text-[#B0C9AB]">
              <span>Education Management Platform</span>
              <span aria-hidden="true">·</span>
              <span>Manage Every Student</span>
              <span aria-hidden="true">·</span>
              <span>100% Free Starter Core</span>
            </div>

            <h1 className="mt-4 max-w-2xl font-serif text-4xl leading-tight text-[#0E324D] dark:text-white sm:text-5xl [text-wrap:balance]">
              One organised workspace for every student, parent, batch, and fee ledger.
            </h1>

            <p className="mt-5 max-w-xl text-base leading-relaxed text-neutral-600 dark:text-neutral-300">
              Built for individual tutors, tuition centres, coaching institutes, and multi-branch academies. Replace scattered paper registers and spreadsheets with strict institute isolation, teacher-reviewed attendance, and auditable external fee receipts.
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => void handleGoogleSignIn()}
                disabled={signingIn}
                className="inline-flex min-h-[44px] items-center gap-2.5 whitespace-nowrap rounded-lg bg-[#204E72] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-60"
              >
                <span>{signingIn ? 'Connecting to Google...' : 'Continue with Google'}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="text-xs text-neutral-500 dark:text-neutral-400">
                No payment card required · Role-isolated multi-institute access
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-7 dark:border-neutral-800 dark:bg-[#171717] lg:col-span-5">
            <div className="flex items-center gap-4 border-b border-neutral-200 pb-5 dark:border-neutral-800">
              <EduManLogo size="lg" />
              <div>
                <h2 className="font-serif text-2xl text-[#0E324D] dark:text-white">EduMan.</h2>
                <p className="text-sm text-[#3F6038] dark:text-[#B0C9AB]">Manage Every Student</p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">Strict Institute & Parent Isolation</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    Every document carries a validated organisation ID. Parents only view verified linked children, finalised attendance, and published exam results.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">Human Accountability Built In</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    Attendance requires explicit teacher review before finalisation. External fee receipts auto-pause reminders upon settlement. AI stays strictly draft-only.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Lock className="mt-0.5 h-5 w-5 shrink-0 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
                <div>
                  <p className="text-sm font-semibold">Verified Google Identity</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                    Sign in with Google to create a new institute workspace or claim an email-verified staff or parent invitation.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="modules" className="mt-14 border-t border-neutral-200 pt-10 dark:border-neutral-800">
          <h2 className="text-lg font-semibold text-[#0E324D] dark:text-white">
            Core Education ERP Modules
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                title: 'Institutes & Branches',
                desc: 'Unique organisation codes, branch directories, academic sessions, and clean workspace switching.',
              },
              {
                title: 'Students & Guardian Links',
                desc: 'Verified parent-student linking with DPDP consent logging, scope control, and instant revocation.',
              },
              {
                title: 'Batch Attendance',
                desc: 'Editable prefilled register, mandatory teacher confirmation, and reasoned post-finalisation corrections.',
              },
              {
                title: 'External Fee Ledgers',
                desc: 'Paise-accurate discounts, scholarships, fines, cash/UPI/bank receipts, and reminder auto-stop.',
              },
              {
                title: 'Exams & Results',
                desc: 'Draft marks entry separated from authorised parent-visible result publication.',
              },
              {
                title: 'Timetable & Calendar',
                desc: 'Batch schedules, teacher/room allocation, holidays, exams, and schedule notices.',
              },
              {
                title: 'Homework & Materials',
                desc: 'Batch-organised study material metadata and validated HTTPS links (view-only for parents).',
              },
              {
                title: 'RBAC & Audit Trail',
                desc: 'Eight standard roles plus administrator custom role builder and append-only audit logs.',
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]"
              >
                <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="workflows" className="mt-12 border-t border-neutral-200 pt-10 dark:border-neutral-800">
          <div className="grid gap-6 md:grid-cols-3">
            <div>
              <h3 className="text-sm font-semibold text-[#0E324D] dark:text-[#B3CCE0]">
                01. Attendance Safety Rule
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                Unreviewed registers stay in draft and never silently become confirmed attendance or alert parents.
              </p>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#0E324D] dark:text-[#B3CCE0]">
                02. External Payments Only
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                EduMan does not process or hold money. Record external cash, UPI, bank transfer, or cheque payments with printable receipts.
              </p>
            </div>
            <div id="privacy">
              <h3 className="text-sm font-semibold text-[#0E324D] dark:text-[#B3CCE0]">
                03. DPDP-Conscious Design
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
                No student logins, no public directories, verifiable guardian linking, and zero paid cards attached.
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
