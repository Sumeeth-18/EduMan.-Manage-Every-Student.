'use client';

import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import { signOut } from 'firebase/auth';
import { Building2, Check, LogOut, MailPlus, Moon, Shield, Sun } from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import { claimMemberInvite, createInstituteWorkspace } from '@/src/lib/eduman-service';
import type { MemberInvite, ThemePreference, UserMembership } from '@/src/lib/types';
import { normalizeOrgCode } from '@/src/lib/validation';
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
  const [name, setName] = useState('');
  const [orgCode, setOrgCode] = useState('');
  const [branchName, setBranchName] = useState('Main Campus');
  const [sessionLabel, setSessionLabel] = useState('2026-27');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        address,
      });
      await onWorkspaceCreatedOrClaimed(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create institute workspace.');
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
    <div className="min-h-screen bg-[#F8FAFC] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
      <header className="mx-auto flex max-w-5xl items-center justify-between gap-4 border-b border-neutral-200 px-6 py-4 dark:border-neutral-800">
        <div className="flex items-center gap-3">
          <EduManLogo size="sm" />
          <div>
            <p className="font-serif text-lg leading-none text-[#0E324D] dark:text-white">EduMan.</p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Signed in as {user.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isSuperAdmin && (
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#3F6038]/40 bg-[#B0C9AB]/20 px-3 py-2 text-xs font-medium text-[#3F6038] hover:bg-[#B0C9AB]/35 dark:text-[#B0C9AB]"
            >
              <Shield className="h-4 w-4" aria-hidden="true" />
              Super Admin Console
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label="Toggle theme"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-200"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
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
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <h1 className="font-serif text-3xl text-[#0E324D] dark:text-white">
            Select or Create an Institute Workspace
          </h1>
          <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">
            Each institute operates inside an isolated tenant boundary with its own organisation code, staff roles, and parent records.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
          >
            {error}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            {pendingInvites.length > 0 && (
              <section className="rounded-xl border border-[#3F6038]/40 bg-white p-5 dark:border-[#3F6038]/50 dark:bg-[#171717]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#3F6038] dark:text-[#B0C9AB]">
                  <MailPlus className="h-4 w-4" aria-hidden="true" />
                  <h2>Pending Verified Invitations ({pendingInvites.length})</h2>
                </div>
                <div className="mt-4 space-y-3">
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
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#3F6038] px-3.5 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                        Accept & Join
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                Your Authorised Workspaces ({memberships.length})
              </h2>
              {memberships.length === 0 ? (
                <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
                  No institute workspace linked yet. Create a new institute on the right or ask your institute owner to send an invitation to{' '}
                  <span className="font-mono text-xs">{user.email}</span>.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {memberships.map((m) => (
                    <button
                      key={m.instituteId}
                      type="button"
                      onClick={() => onSelectInstitute(m.instituteId)}
                      className="flex w-full items-center justify-between gap-3 rounded-lg border border-neutral-200 p-4 text-left transition hover:border-[#204E72] hover:bg-[#B3CCE0]/10 dark:border-neutral-800 dark:hover:border-[#B3CCE0]/50 dark:hover:bg-[#204E72]/20"
                    >
                      <div>
                        <p className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                          {m.instituteName}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          <span className="font-mono">{m.orgCode}</span> · Role:{' '}
                          {m.customRoleName || m.role} · Status: {m.status}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-[#204E72] dark:text-[#B3CCE0]">
                        Open Workspace
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717] lg:col-span-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#0E324D] dark:text-white">
              <Building2 className="h-4 w-4 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
              <h2>Create New Institute Workspace</h2>
            </div>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              Starts on Starter Free (₹0/month, no payment card required). You become the workspace Owner.
            </p>

            <form onSubmit={(e) => void handleCreate(e)} className="mt-5 space-y-4">
              <div>
                <label htmlFor="inst-name" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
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

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="inst-code" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Unique Organisation Code *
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
                <div>
                  <label htmlFor="inst-session" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Academic Session *
                  </label>
                  <input
                    id="inst-session"
                    type="text"
                    required
                    maxLength={64}
                    value={sessionLabel}
                    onChange={(e) => setSessionLabel(e.target.value)}
                    placeholder="2026-27"
                    className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="inst-branch" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                    Primary Branch Name *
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
                <div>
                  <label htmlFor="inst-phone" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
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

              <div>
                <label htmlFor="inst-address" className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  Address
                </label>
                <input
                  id="inst-address"
                  type="text"
                  maxLength={280}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Optional street and city"
                  className="mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3.5 py-2.5 text-sm text-neutral-900 focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] dark:text-neutral-100"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[44px] rounded-lg bg-[#204E72] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0E324D] disabled:opacity-50"
              >
                {busy ? 'Creating Workspace...' : 'Create Institute Workspace'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};
