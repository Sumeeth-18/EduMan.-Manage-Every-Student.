'use client';

import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { ArrowLeft, ArrowRight, Check, LogOut, MailPlus, Moon, Plus, Shield, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { auth } from '@/src/lib/firebase';
import { claimMemberInvite, createInstituteWorkspace } from '@/src/lib/eduman-service';
import type { MemberInvite, ThemePreference, UserMembership } from '@/src/lib/types';
import { normalizeOrgCode } from '@/src/lib/validation';
import { EduManFooter } from './EduManFooter';
import { EduManLogo } from './EduManLogo';

interface WorkspaceOnboardingProps {
  user: User;
  displayName: string;
  memberships: UserMembership[];
  pendingInvites: MemberInvite[];
  isSuperAdmin: boolean;
  theme: ThemePreference;
  onToggleTheme: () => void;
  onSelectInstitute: (instituteId: string) => void;
  onOpenSuperAdmin: () => void;
  onWorkspaceCreatedOrClaimed: (instituteId: string) => Promise<void>;
}

export const WorkspaceOnboarding: React.FC<WorkspaceOnboardingProps> = ({
  user,
  displayName,
  memberships,
  pendingInvites,
  isSuperAdmin,
  theme,
  onToggleTheme,
  onSelectInstitute,
  onOpenSuperAdmin,
  onWorkspaceCreatedOrClaimed,
}) => {
  const hasExisting = memberships.length > 0 || pendingInvites.length > 0;
  const [view, setView] = useState<'list' | 'create'>(hasExisting ? 'list' : 'create');
  const [step, setStep] = useState<1 | 2>(1);

  const [name, setName] = useState('');
  const [orgCode, setOrgCode] = useState('');
  const [branchName, setBranchName] = useState('Main Campus');
  const [sessionLabel, setSessionLabel] = useState('2026-27');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2) {
      setError('Enter your institute or centre name.');
      return;
    }
    if (normalizeOrgCode(orgCode).length < 3) {
      setError('Organisation code must be at least 3 characters.');
      return;
    }
    setStep(2);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await createInstituteWorkspace(user, displayName, {
        name,
        orgCode,
        branchName,
        sessionLabel,
        phone,
        email: user.email ?? '',
        address: '',
      });
      await onWorkspaceCreatedOrClaimed(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create workspace.');
    } finally {
      setBusy(false);
    }
  };

  const handleClaim = async (invite: MemberInvite) => {
    setBusy(true);
    setError(null);
    try {
      await claimMemberInvite(user, invite);
      await onWorkspaceCreatedOrClaimed(invite.organisationId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim invitation.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      <header className="border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#151515]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <EduManLogo size="sm" />
            <div>
              <p className="font-serif text-lg leading-none text-[#0E324D] dark:text-white">
                EduMan.
              </p>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                {user.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isSuperAdmin && memberships.length > 0 && (
              <button
                type="button"
                onClick={onOpenSuperAdmin}
                className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3F6038]/40 bg-[#B0C9AB]/20 px-3 py-2 text-xs font-medium text-[#3F6038] hover:bg-[#B0C9AB]/35 dark:text-[#B0C9AB]"
              >
                <Shield className="h-4 w-4" aria-hidden="true" />
                Super Admin
              </button>
            )}
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 py-12">
        {hasExisting && (
          <div className="mb-6 flex items-center justify-between gap-4">
            <div className="inline-flex gap-1 rounded-lg bg-neutral-200/70 p-1 dark:bg-[#191919]">
              <button
                type="button"
                onClick={() => {
                  setView('list');
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md px-4 text-xs font-semibold transition ${
                  view === 'list'
                    ? 'bg-white text-[#0E324D] shadow-sm dark:bg-[#242424] dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                }`}
              >
                Your Workspaces ({memberships.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setView('create');
                  setStep(1);
                  setError(null);
                }}
                className={`min-h-[38px] rounded-md px-4 text-xs font-semibold transition ${
                  view === 'create'
                    ? 'bg-white text-[#0E324D] shadow-sm dark:bg-[#242424] dark:text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400'
                }`}
              >
                Create Workspace
              </button>
            </div>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <AnimatePresence mode="wait">
          {view === 'list' ? (
            <motion.section
              key="list"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="space-y-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h1 className="font-serif text-3xl text-[#0E324D] dark:text-white">
                    Choose a workspace
                  </h1>
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                    Open an institute workspace or accept a pending invitation.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setView('create');
                    setStep(1);
                  }}
                  className="inline-flex min-h-[42px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#204E72] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#0E324D]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  New Workspace
                </button>
              </div>

              {pendingInvites.length > 0 && (
                <div className="rounded-xl border border-[#3F6038]/40 bg-white p-5 dark:border-[#3F6038]/50 dark:bg-[#171717]">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#3F6038] dark:text-[#B0C9AB]">
                    <MailPlus className="h-4 w-4" aria-hidden="true" />
                    <h2>Pending Invitations ({pendingInvites.length})</h2>
                  </div>
                  <div className="mt-3 space-y-2.5">
                    {pendingInvites.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3.5 dark:border-neutral-800"
                      >
                        <div>
                          <p className="text-sm font-semibold">{inv.instituteName}</p>
                          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-mono">{inv.orgCode}</span> · Role:{' '}
                            {inv.customRoleName || inv.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleClaim(inv)}
                          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3F6038] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          <Check className="h-4 w-4" aria-hidden="true" />
                          Accept & Join
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {memberships.map((m) => (
                  <button
                    key={m.instituteId}
                    type="button"
                    onClick={() => onSelectInstitute(m.instituteId)}
                    className="flex w-full items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white p-5 text-left transition hover:border-[#204E72] hover:bg-[#B3CCE0]/10 dark:border-neutral-800 dark:bg-[#171717] dark:hover:border-[#B3CCE0]/50"
                  >
                    <div>
                      <p className="text-base font-semibold text-[#0E324D] dark:text-white">
                        {m.instituteName}
                      </p>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        <span className="font-mono">{m.orgCode}</span> · Role:{' '}
                        {m.customRoleName || m.role}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#204E72] dark:text-[#B3CCE0]">
                      Open
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            </motion.section>
          ) : (
            <motion.section
              key={`create-${step}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.15 }}
              className="mx-auto w-full max-w-lg rounded-xl border border-neutral-200 bg-white p-7 dark:border-neutral-800 dark:bg-[#171717]"
            >
              <p className="text-xs font-medium text-[#3F6038] dark:text-[#B0C9AB]">
                Step {step} of 2
              </p>
              <h1 className="mt-1.5 font-serif text-2xl text-[#0E324D] dark:text-white">
                {step === 1 ? 'Name your institute' : 'Set branch and session'}
              </h1>
              <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                {step === 1
                  ? 'Every workspace keeps its own students, staff, and records isolated.'
                  : 'Confirm your starting branch and academic session.'}
              </p>

              {step === 1 ? (
                <form onSubmit={handleNextStep} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="inst-name"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Institute or Centre Name *
                    </label>
                    <input
                      id="inst-name"
                      type="text"
                      required
                      maxLength={140}
                      value={name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setName(val);
                        if (!orgCode) {
                          setOrgCode(normalizeOrgCode(val).slice(0, 12));
                        }
                      }}
                      placeholder="e.g. Vidya Academy Bengaluru"
                      className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inst-code"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Organisation Code *
                    </label>
                    <input
                      id="inst-code"
                      type="text"
                      required
                      maxLength={32}
                      value={orgCode}
                      onChange={(e) => setOrgCode(normalizeOrgCode(e.target.value))}
                      placeholder="VIDYA-BLR"
                      className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 font-mono text-sm uppercase text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#204E72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0E324D]"
                  >
                    <span>Continue</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <form onSubmit={(e) => void handleCreate(e)} className="mt-6 space-y-4">
                  <div>
                    <label
                      htmlFor="inst-branch"
                      className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                    >
                      Primary Branch *
                    </label>
                    <input
                      id="inst-branch"
                      type="text"
                      required
                      maxLength={120}
                      value={branchName}
                      onChange={(e) => setBranchName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="inst-session"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Academic Session *
                      </label>
                      <input
                        id="inst-session"
                        type="text"
                        required
                        maxLength={64}
                        value={sessionLabel}
                        onChange={(e) => setSessionLabel(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="inst-phone"
                        className="block text-xs font-medium text-neutral-700 dark:text-neutral-300"
                      >
                        Contact Phone
                      </label>
                      <input
                        id="inst-phone"
                        type="tel"
                        maxLength={32}
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98..."
                        className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="inline-flex min-h-[46px] items-center gap-1.5 rounded-lg border border-neutral-300 px-4 py-2.5 text-sm font-medium text-neutral-700 transition hover:bg-neutral-50 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
                    >
                      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                      Back
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex flex-1 min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#204E72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-50"
                    >
                      <span>{busy ? 'Creating...' : 'Launch Workspace'}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </form>
              )}
            </motion.section>
          )}
        </AnimatePresence>
      </main>

      <EduManFooter
        screenLinks={[
          ...(hasExisting
            ? [
                {
                  label: 'Workspaces',
                  onClick: () => setView('list'),
                  active: view === 'list',
                },
              ]
            : []),
          {
            label: 'Create Workspace',
            onClick: () => {
              setView('create');
              setStep(1);
            },
            active: view === 'create',
          },
          { label: 'Sign Out', onClick: () => void signOut(auth) },
        ]}
        ctaLabel={view === 'list' ? 'Create Workspace' : 'View Workspaces'}
        onCtaClick={() => {
          if (view === 'list' || !hasExisting) {
            setView('create');
            setStep(1);
          } else {
            setView('list');
          }
        }}
      />
    </div>
  );
};
