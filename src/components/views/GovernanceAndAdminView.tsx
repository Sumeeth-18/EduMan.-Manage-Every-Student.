'use client';

import React, { useEffect, useState } from 'react';
import { signOut } from 'firebase/auth';
import { Download, Plus, Search, Sparkles, X } from 'lucide-react';
import { auth } from '@/src/lib/firebase';
import {
  createBranchRecord,
  createCustomRoleRecord,
  createLeaveRequestRecord,
  createMemberInviteRecord,
  deleteOwnUserAccountProfile,
  formatTimestamp,
  isDemoInstitute,
  listOwnPlanPreviewRequests,
  listSuperAdminConsoleData,
  requestPreviewPlanChange,
  resolveSuperAdminPlanPreview,
  reviewLeaveRequestRecord,
  revokeInviteRecord,
  updateInstituteSettings,
  updateMemberProfileAndStatus,
  updateUserProfileSettings,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import {
  ALL_PERMISSIONS,
  formatRoleLabel,
  getBaseRolePermissions,
  hasPermission,
  isStaffRole,
} from '@/src/lib/rbac';
import {
  PLAN_CATALOG,
  type AppSectionId,
  type BaseCustomRole,
  type Institute,
  type MemberRole,
  type PermissionKey,
  type PlanPreviewRequest,
  type PlanTier,
  type UserMembership,
  type UserProfile,
} from '@/src/lib/types';
import { paiseToInr } from '@/src/lib/validation';

interface GovernanceAdminProps {
  mode: Extract<
    AppSectionId,
    'staff' | 'reports' | 'search' | 'institute' | 'audit' | 'privacy' | 'superadmin'
  >;
  data: WorkspaceDataset;
  userProfile: UserProfile;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  actorUid: string;
  actorName: string;
  onChanged: () => Promise<void>;
}

type InstituteTab = 'settings' | 'branches' | 'invites' | 'roles' | 'plans';

function escapeCsvCell(val: unknown): string {
  let str = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export const GovernanceAndAdminView: React.FC<GovernanceAdminProps> = ({
  mode,
  data,
  userProfile,
  membership,
  isSuperAdmin,
  actorUid,
  actorName,
  onChanged,
}) => {
  const roleSource = data.currentMember ?? membership;
  const isStaff = isSuperAdmin || isStaffRole(roleSource?.role);
  const roleName = roleSource?.role ?? (isSuperAdmin ? 'owner' : 'parent');
  const actorPerms = roleSource?.permissions ?? [];

  const canManageInstitute = hasPermission(roleSource, 'institute.manage', isSuperAdmin);
  const canManageBranches = hasPermission(roleSource, 'branches.manage', isSuperAdmin);
  const canManageMembers = hasPermission(roleSource, 'members.manage', isSuperAdmin);
  const canManageCustomRoles = hasPermission(roleSource, 'custom_roles.manage', isSuperAdmin);
  const canReviewLeaves = hasPermission(roleSource, 'leaves.review', isSuperAdmin);
  const canViewReports = hasPermission(roleSource, 'reports.view', isSuperAdmin);
  const canUseAiDraft = hasPermission(roleSource, 'ai.draft', isSuperAdmin);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [staffTab, setStaffTab] = useState<'members' | 'leaves'>('members');
  const [instTab, setInstTab] = useState<InstituteTab>('settings');
  const [showDrawer, setShowDrawer] = useState(false);

  // Leave state
  const [leaveFrom, setLeaveFrom] = useState(new Date().toISOString().slice(0, 10));
  const [leaveTo, setLeaveTo] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  // Institute settings
  const [instName, setInstName] = useState(data.institute.name);
  const [instBranch, setInstBranch] = useState(data.institute.branchName);
  const [instSession, setInstSession] = useState(data.institute.sessionLabel);
  const [instPhone, setInstPhone] = useState(data.institute.phone ?? '');
  const [instEmail, setInstEmail] = useState(data.institute.email ?? '');
  const [instAddress, setInstAddress] = useState(data.institute.address ?? '');

  // Branch form
  const [brName, setBrName] = useState('');
  const [brCode, setBrCode] = useState('');
  const [brHead, setBrHead] = useState('');
  const [brPhone, setBrPhone] = useState('');

  // Invite form
  const [invEmail, setInvEmail] = useState('');
  const [invName, setInvName] = useState('');
  const [invRole, setInvRole] = useState<Exclude<MemberRole, 'owner'>>('teacher');
  const [invCustomRoleId, setInvCustomRoleId] = useState('');

  // Custom role builder
  const [crName, setCrName] = useState('');
  const [crBaseRole, setCrBaseRole] = useState<BaseCustomRole>('teacher');
  const [crPerms, setCrPerms] = useState<PermissionKey[]>(getBaseRolePermissions('teacher'));

  // Search & Reports AI
  const [globalQuery, setGlobalQuery] = useState('');
  const [aiReportSummary, setAiReportSummary] = useState<string | null>(null);
  const [aiSummarizing, setAiSummarizing] = useState(false);

  // Super Admin & Plan previews
  const [ownPlanReqs, setOwnPlanReqs] = useState<PlanPreviewRequest[]>([]);
  const [saInstitutes, setSaInstitutes] = useState<Institute[]>([]);
  const [saPlanReqs, setSaPlanReqs] = useState<PlanPreviewRequest[]>([]);
  const [planNotes, setPlanNotes] = useState('');

  useEffect(() => {
    if (mode === 'institute') {
      void listOwnPlanPreviewRequests(actorUid).then(setOwnPlanReqs).catch(() => undefined);
    }
    if (mode === 'superadmin' && isSuperAdmin) {
      void listSuperAdminConsoleData()
        .then((res) => {
          setSaInstitutes(res.institutes);
          setSaPlanReqs(res.planRequests);
        })
        .catch(() => undefined);
    }
  }, [mode, actorUid, isSuperAdmin]);

  const handleSaveInstitute = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await updateInstituteSettings(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          name: instName,
          branchName: instBranch,
          sessionLabel: instSession,
          phone: instPhone,
          email: instEmail,
          address: instAddress,
        },
      );
      await onChanged();
      setFeedback({ type: 'ok', text: 'Institute details updated.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to update.' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createBranchRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        { name: brName, code: brCode, headName: brHead, phone: brPhone },
      );
      setBrName('');
      setBrCode('');
      setBrHead('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Branch added.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to add branch.' });
    } finally {
      setBusy(false);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const customRole =
        invRole === 'custom'
          ? data.customRoles.find((r) => r.id === invCustomRoleId) ?? null
          : null;
      if (invRole === 'custom' && !customRole) {
        throw new Error('Create and select a Custom Role template first.');
      }
      await createMemberInviteRecord(
        data.institute,
        {
          uid: actorUid,
          name: actorName,
          role: roleName,
          permissions: actorPerms,
          isSuperAdmin,
        },
        { email: invEmail, displayName: invName, role: invRole, customRole },
      );
      setInvEmail('');
      setInvName('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: 'Invitation created. The recipient can accept it after signing in.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to invite.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createCustomRoleRecord(
        data.institute.id,
        {
          uid: actorUid,
          name: actorName,
          role: roleName,
          permissions: actorPerms,
          isSuperAdmin,
        },
        { name: crName, baseRole: crBaseRole, permissions: crPerms },
      );
      setCrName('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Custom role template saved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save role.' });
    } finally {
      setBusy(false);
    }
  };

  const handleExportFeesCsv = () => {
    const header = [
      'Student Code',
      'Student Name',
      'Fee Title',
      'Net INR',
      'Paid INR',
      'Balance INR',
      'Due Date',
      'Status',
    ];
    const rows = data.feeLedgers.map((l) => [
      escapeCsvCell(l.studentCode),
      escapeCsvCell(l.studentName),
      escapeCsvCell(l.feeTitle),
      escapeCsvCell((l.netAmountPaise / 100).toFixed(2)),
      escapeCsvCell((l.paidAmountPaise / 100).toFixed(2)),
      escapeCsvCell((l.balancePaise / 100).toFixed(2)),
      escapeCsvCell(l.dueDate),
      escapeCsvCell(l.status),
    ]);
    const csv = [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${data.institute.orgCode}-fee-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSummarizeReportAi = async () => {
    setAiSummarizing(true);
    setFeedback(null);
    try {
      const totalNet = data.feeLedgers.reduce((s, l) => s + l.netAmountPaise, 0);
      const totalPaid = data.feeLedgers.reduce((s, l) => s + l.paidAmountPaise, 0);
      const totalBal = data.feeLedgers.reduce((s, l) => s + l.balancePaise, 0);
      if (isDemoInstitute(data.institute.id)) {
        const activeStudents = data.students.filter((s) => s.status === 'active').length;
        const activeBatches = data.batches.filter((b) => b.status === 'active').length;
        const finalizedSessions = data.attendanceSessions.filter(
          (s) => s.status === 'finalized',
        ).length;
        const openQueries = data.parentQueries.filter((q) => q.status === 'open').length;
        setAiReportSummary(
          `${data.institute.name} currently manages ${activeStudents} active students across ${activeBatches} active batches with ${finalizedSessions} finalized attendance register(s).\n\nFee collections stand at ${paiseToInr(totalPaid)} out of ${paiseToInr(totalNet)} net billed (${paiseToInr(totalBal)} outstanding balance). There are ${openQueries} open parent queries awaiting staff resolution.`,
        );
        return;
      }
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required.');
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          task: 'summarize_report',
          instituteName: data.institute.name,
          stats: {
            activeStudents: data.students.filter((s) => s.status === 'active').length,
            activeBatches: data.batches.filter((b) => b.status === 'active').length,
            finalizedAttendanceSessions: data.attendanceSessions.filter((s) => s.status === 'finalized').length,
            totalNetInr: paiseToInr(totalNet),
            totalCollectedInr: paiseToInr(totalPaid),
            totalBalanceInr: paiseToInr(totalBal),
            openParentQueries: data.parentQueries.filter((q) => q.status === 'open').length,
          },
        }),
      });
      const json = (await res.json()) as { body?: string; error?: string };
      if (!res.ok) throw new Error(json.error || 'AI summary unavailable.');
      setAiReportSummary(json.body ?? '');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to summarize.' });
    } finally {
      setAiSummarizing(false);
    }
  };

  const qLower = globalQuery.trim().toLowerCase();
  const matchedStudents = qLower
    ? data.students.filter(
        (s) => s.fullName.toLowerCase().includes(qLower) || s.studentCode.toLowerCase().includes(qLower),
      )
    : [];
  const matchedBatches = qLower
    ? data.batches.filter(
        (b) => b.name.toLowerCase().includes(qLower) || b.subject.toLowerCase().includes(qLower),
      )
    : [];
  const matchedReceipts = qLower
    ? data.feePayments.filter(
        (p) =>
          p.receiptNumber.toLowerCase().includes(qLower) ||
          p.studentName.toLowerCase().includes(qLower),
      )
    : [];

  const showStaffCta = mode === 'staff' && isStaff && staffTab === 'leaves';
  const showInstCta =
    mode === 'institute' &&
    ((instTab === 'branches' && canManageBranches) ||
      (instTab === 'invites' && canManageMembers) ||
      (instTab === 'roles' && canManageCustomRoles));

  const instCtaLabel = showDrawer
    ? 'Close Form'
    : instTab === 'branches'
      ? 'Add Branch'
      : instTab === 'invites'
        ? 'Invite Member'
        : 'New Custom Role';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <h1 className="font-serif text-2xl text-[#0E324D] dark:text-white">
            {mode === 'staff' && 'Staff & Leave Requests'}
            {mode === 'reports' && 'Reports & Exports'}
            {mode === 'search' && 'Workspace Search'}
            {mode === 'institute' && 'Institute & Roles'}
            {mode === 'audit' && 'Audit Trail'}
            {mode === 'privacy' && 'Privacy & Account Controls'}
            {mode === 'superadmin' && 'Platform Console'}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {mode === 'staff' && 'Manage active institute members and staff leave approvals.'}
            {mode === 'reports' && 'Export fee ledgers and generate quick operational summaries.'}
            {mode === 'search' && 'Search across students, batches, and fee receipts.'}
            {mode === 'institute' && 'Configure institute profile, branches, invites, roles, and plans.'}
            {mode === 'audit' && 'Immutable record of key administrative actions.'}
            {mode === 'privacy' && 'Review privacy controls and manage your personal account.'}
            {mode === 'superadmin' && 'Monitor platform institutes and plan preview requests.'}
          </p>
        </div>

        {showStaffCta && (
          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showDrawer ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {showDrawer ? 'Close Form' : 'Apply Leave'}
          </button>
        )}

        {showInstCta && (
          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showDrawer ? <X className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            {instCtaLabel}
          </button>
        )}

        {mode === 'reports' && canViewReports && (
          <button
            type="button"
            onClick={handleExportFeesCsv}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Export Fee CSV
          </button>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'ok'
              ? 'border-[#3F6038]/40 bg-[#B0C9AB]/20 text-[#3F6038] dark:text-[#B0C9AB]'
              : 'border-red-300 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {mode === 'staff' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
            <button
              type="button"
              onClick={() => {
                setStaffTab('members');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                staffTab === 'members'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Members ({data.members.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setStaffTab('leaves');
                setShowDrawer(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                staffTab === 'leaves'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Leave Requests ({data.leaveRequests.length})
            </button>
          </div>

          {staffTab === 'members' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Staff & Parent Members ({data.members.length})
              </h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                      <th className="py-2 pr-3 font-medium">Name</th>
                      <th className="py-2 pr-3 font-medium">Email</th>
                      <th className="py-2 pr-3 font-medium">Role</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                      {canManageMembers && <th className="py-2 text-right font-medium">Control</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {data.members.map((m) => (
                      <tr key={m.uid}>
                        <td className="py-2.5 pr-3 font-medium">{m.displayName}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px]">{m.email}</td>
                        <td className="py-2.5 pr-3">{formatRoleLabel(m.role, m.customRoleName)}</td>
                        <td className="py-2.5 pr-3 capitalize">{m.status}</td>
                        {canManageMembers && (
                          <td className="py-2.5 text-right">
                            {m.role !== 'owner' && (
                              <button
                                type="button"
                                onClick={() => {
                                  void updateMemberProfileAndStatus(
                                    data.institute.id,
                                    m,
                                    { uid: actorUid, name: actorName, role: roleName },
                                    { status: m.status === 'active' ? 'suspended' : 'active' },
                                  ).then(onChanged);
                                }}
                                className="rounded-lg border border-neutral-300 px-2.5 py-1 text-xs dark:border-neutral-700"
                              >
                                {m.status === 'active' ? 'Suspend' : 'Activate'}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {staffTab === 'leaves' && (
            <>
              {showDrawer && isStaff && (
                <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
                  <h2 className="text-sm font-semibold">Apply for Staff Leave</h2>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      setBusy(true);
                      void createLeaveRequestRecord(
                        data.institute.id,
                        { uid: actorUid, name: actorName },
                        { fromDate: leaveFrom, toDate: leaveTo, reason: leaveReason },
                      )
                        .then(async () => {
                          setLeaveReason('');
                          setShowDrawer(false);
                          await onChanged();
                          setFeedback({ type: 'ok', text: 'Leave request submitted.' });
                        })
                        .catch((err) =>
                          setFeedback({
                            type: 'err',
                            text: err instanceof Error ? err.message : 'Unable to submit leave.',
                          }),
                        )
                        .finally(() => setBusy(false));
                    }}
                    className="mt-3 grid gap-3 sm:grid-cols-2"
                  >
                    <input
                      type="date"
                      required
                      value={leaveFrom}
                      onChange={(e) => setLeaveFrom(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <input
                      type="date"
                      required
                      value={leaveTo}
                      onChange={(e) => setLeaveTo(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <textarea
                      required
                      rows={2}
                      placeholder="Reason for leave *"
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                    />
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                      >
                        Submit Leave Request
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
                <h2 className="text-sm font-semibold">
                  Staff Leave Requests ({data.leaveRequests.length})
                </h2>
                {data.leaveRequests.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    No leave requests submitted yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                    {data.leaveRequests.map((lv) => (
                      <div key={lv.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                        <div>
                          <p className="font-semibold">
                            {lv.staffName} · <span className="font-mono">{lv.fromDate}</span> to{' '}
                            <span className="font-mono">{lv.toDate}</span>
                          </p>
                          <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                            {lv.reason} · Status: <span className="capitalize font-medium">{lv.status}</span>
                          </p>
                        </div>
                        {canReviewLeaves && lv.status === 'pending' && (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                void reviewLeaveRequestRecord(
                                  data.institute.id,
                                  lv,
                                  { uid: actorUid, name: actorName, role: roleName },
                                  'approved',
                                ).then(onChanged);
                              }}
                              className="rounded-lg bg-[#3F6038] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void reviewLeaveRequestRecord(
                                  data.institute.id,
                                  lv,
                                  { uid: actorUid, name: actorName, role: roleName },
                                  'rejected',
                                ).then(onChanged);
                              }}
                              className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs dark:border-neutral-700"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {mode === 'reports' && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Operational & Financial Summary</h2>
            {canUseAiDraft && (
              <button
                type="button"
                disabled={aiSummarizing}
                onClick={() => void handleSummarizeReportAi()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-neutral-300 px-3.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 disabled:opacity-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {aiSummarizing ? 'Summarizing...' : 'AI Operational Summary'}
              </button>
            )}
          </div>

          {aiReportSummary && (
            <div className="mt-4 rounded-lg border border-neutral-200 bg-neutral-50 p-4 text-xs leading-relaxed dark:border-neutral-800 dark:bg-[#111111]">
              <p className="font-semibold text-[#204E72] dark:text-[#B3CCE0]">
                Operational Summary (Draft)
              </p>
              <p className="mt-1.5 whitespace-pre-line">{aiReportSummary}</p>
            </div>
          )}

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
              <p className="text-xs text-neutral-500">Total Net Billed</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                {paiseToInr(data.feeLedgers.reduce((s, l) => s + l.netAmountPaise, 0))}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
              <p className="text-xs text-neutral-500">Total Collected</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[#3F6038] dark:text-[#B0C9AB]">
                {paiseToInr(data.feeLedgers.reduce((s, l) => s + l.paidAmountPaise, 0))}
              </p>
            </div>
            <div className="rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
              <p className="text-xs text-neutral-500">Outstanding Balance</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums">
                {paiseToInr(data.feeLedgers.reduce((s, l) => s + l.balancePaise, 0))}
              </p>
            </div>
          </div>
        </section>
      )}

      {mode === 'search' && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-neutral-400" aria-hidden="true" />
            <input
              type="search"
              value={globalQuery}
              onChange={(e) => setGlobalQuery(e.target.value)}
              placeholder="Search students, codes, batches, or receipt numbers..."
              aria-label="Global workspace search"
              className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
            />
          </div>

          {!qLower ? (
            <p className="py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
              Enter at least 1 character to search records inside {data.institute.name}.
            </p>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Students ({matchedStudents.length})
                </h3>
                <ul className="mt-2 space-y-2 text-xs">
                  {matchedStudents.map((s) => (
                    <li key={s.id} className="rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800">
                      <p className="font-semibold">{s.fullName}</p>
                      <p className="font-mono text-neutral-500">{s.studentCode}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Batches ({matchedBatches.length})
                </h3>
                <ul className="mt-2 space-y-2 text-xs">
                  {matchedBatches.map((b) => (
                    <li key={b.id} className="rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800">
                      <p className="font-semibold">{b.name}</p>
                      <p className="text-neutral-500">{b.subject} · {b.teacherName}</p>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Receipts ({matchedReceipts.length})
                </h3>
                <ul className="mt-2 space-y-2 text-xs">
                  {matchedReceipts.map((p) => (
                    <li key={p.id} className="rounded-lg border border-neutral-200 p-2.5 dark:border-neutral-800">
                      <p className="font-mono font-semibold">{p.receiptNumber}</p>
                      <p className="text-neutral-500">
                        {p.studentName} · {paiseToInr(p.amountPaise)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </section>
      )}

      {mode === 'institute' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1 rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
            {(
              [
                { id: 'settings', label: 'Settings' },
                { id: 'branches', label: `Branches (${data.branches.length})` },
                { id: 'invites', label: `Invitations (${data.invites.length})` },
                { id: 'roles', label: `Custom Roles (${data.customRoles.length})` },
                { id: 'plans', label: 'Plans' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setInstTab(t.id);
                  setShowDrawer(false);
                }}
                className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                  instTab === t.id
                    ? 'bg-[#204E72] text-white'
                    : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {instTab === 'settings' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Institute Workspace Settings</h2>
              {canManageInstitute ? (
                <form onSubmit={(e) => void handleSaveInstitute(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <input
                    type="text"
                    required
                    value={instName}
                    onChange={(e) => setInstName(e.target.value)}
                    placeholder="Institute Name"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                  />
                  <input
                    type="text"
                    required
                    value={instBranch}
                    onChange={(e) => setInstBranch(e.target.value)}
                    placeholder="Primary Branch"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="text"
                    required
                    value={instSession}
                    onChange={(e) => setInstSession(e.target.value)}
                    placeholder="Academic Session"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="tel"
                    value={instPhone}
                    onChange={(e) => setInstPhone(e.target.value)}
                    placeholder="Phone"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="email"
                    value={instEmail}
                    onChange={(e) => setInstEmail(e.target.value)}
                    placeholder="Contact Email"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  <input
                    type="text"
                    value={instAddress}
                    onChange={(e) => setInstAddress(e.target.value)}
                    placeholder="Address"
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                  />
                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                    >
                      Save Institute Settings
                    </button>
                  </div>
                </form>
              ) : (
                <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-neutral-500">Institute</dt>
                    <dd className="font-semibold">{data.institute.name}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Primary Branch</dt>
                    <dd className="font-semibold">{data.institute.branchName}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Session</dt>
                    <dd className="font-semibold">{data.institute.sessionLabel}</dd>
                  </div>
                  <div>
                    <dt className="text-neutral-500">Org Code</dt>
                    <dd className="font-mono font-semibold">{data.institute.orgCode}</dd>
                  </div>
                </dl>
              )}
            </section>
          )}

          {instTab === 'branches' && (
            <div className="space-y-5">
              {showDrawer && canManageBranches && (
                <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
                  <h2 className="text-sm font-semibold">Add Branch</h2>
                  <form onSubmit={(e) => void handleAddBranch(e)} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      placeholder="Branch Name *"
                      value={brName}
                      onChange={(e) => setBrName(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Branch Code *"
                      value={brCode}
                      onChange={(e) => setBrCode(e.target.value.toUpperCase())}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs uppercase dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <input
                      type="text"
                      placeholder="Branch Head Name"
                      value={brHead}
                      onChange={(e) => setBrHead(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <input
                      type="tel"
                      placeholder="Phone"
                      value={brPhone}
                      onChange={(e) => setBrPhone(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                      >
                        Save Branch
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
                <h2 className="text-sm font-semibold">Branches ({data.branches.length})</h2>
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.branches.map((br) => (
                    <div key={br.id} className="py-2.5 text-xs">
                      <span className="font-semibold">{br.name}</span> ·{' '}
                      <span className="font-mono text-[#204E72] dark:text-[#B3CCE0]">{br.code}</span>
                      {br.headName ? ` · Head: ${br.headName}` : ''}
                    </div>
                  ))}
                </div>
              </section>
            </div>
          )}

          {instTab === 'invites' && (
            <div className="space-y-5">
              {showDrawer && canManageMembers && (
                <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
                  <h2 className="text-sm font-semibold">Invite Staff or Parent Member</h2>
                  <form onSubmit={(e) => void handleInviteMember(e)} className="mt-3 grid gap-3 sm:grid-cols-2">
                    <input
                      type="email"
                      required
                      placeholder="Verified Email Address *"
                      value={invEmail}
                      onChange={(e) => setInvEmail(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Display Name *"
                      value={invName}
                      onChange={(e) => setInvName(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <select
                      value={invRole}
                      onChange={(e) => setInvRole(e.target.value as Exclude<MemberRole, 'owner'>)}
                      aria-label="Invited role"
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    >
                      <option value="teacher">Teacher</option>
                      <option value="parent">Parent</option>
                      <option value="admin">Admin</option>
                      <option value="manager">Manager</option>
                      <option value="accountant">Accountant</option>
                      <option value="receptionist">Receptionist</option>
                      <option value="custom">Custom Role</option>
                    </select>
                    {invRole === 'custom' && (
                      <select
                        required
                        value={invCustomRoleId}
                        onChange={(e) => setInvCustomRoleId(e.target.value)}
                        aria-label="Select custom role"
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                      >
                        <option value="">Select Custom Role Template...</option>
                        {data.customRoles.map((cr) => (
                          <option key={cr.id} value={cr.id}>
                            {cr.name} (based on {cr.baseRole})
                          </option>
                        ))}
                      </select>
                    )}
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                      >
                        Send Invitation
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
                <h2 className="text-sm font-semibold">Invitations ({data.invites.length})</h2>
                {data.invites.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    No invitations sent yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                    {data.invites.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                        <div>
                          <p className="font-mono">{inv.email}</p>
                          <p className="text-neutral-500">
                            {inv.customRoleName || inv.role} · {inv.status}
                          </p>
                        </div>
                        {inv.status === 'pending' && canManageMembers && (
                          <button
                            type="button"
                            onClick={() => {
                              void revokeInviteRecord(data.institute.id, inv.id, {
                                uid: actorUid,
                                name: actorName,
                                role: roleName,
                              }).then(onChanged);
                            }}
                            className="text-xs text-red-600 hover:underline dark:text-red-400"
                          >
                            Revoke
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {instTab === 'roles' && (
            <div className="space-y-5">
              {showDrawer && canManageCustomRoles && (
                <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
                  <h2 className="text-sm font-semibold">Custom Role Builder</h2>
                  <form onSubmit={(e) => void handleCreateCustomRole(e)} className="mt-3 space-y-3">
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        type="text"
                        required
                        placeholder="Custom Role Name *"
                        value={crName}
                        onChange={(e) => setCrName(e.target.value)}
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      />
                      <select
                        value={crBaseRole}
                        onChange={(e) => {
                          const base = e.target.value as BaseCustomRole;
                          setCrBaseRole(base);
                          setCrPerms(getBaseRolePermissions(base));
                        }}
                        aria-label="Base role template"
                        className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      >
                        <option value="teacher">Base: Teacher</option>
                        <option value="manager">Base: Manager</option>
                        <option value="accountant">Base: Accountant</option>
                        <option value="receptionist">Base: Receptionist</option>
                        <option value="admin">Base: Admin</option>
                      </select>
                    </div>
                    <div className="max-h-52 space-y-1.5 overflow-y-auto rounded-lg border border-neutral-200 p-3 dark:border-neutral-800">
                      {ALL_PERMISSIONS.map((perm) => (
                        <label key={perm.key} className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            checked={crPerms.includes(perm.key)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setCrPerms((prev) => [...prev, perm.key]);
                              } else {
                                setCrPerms((prev) => prev.filter((p) => p !== perm.key));
                              }
                            }}
                          />
                          <span>
                            <span className="font-medium">{perm.module}:</span> {perm.label}
                          </span>
                        </label>
                      ))}
                    </div>
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white"
                    >
                      Save Custom Role Template
                    </button>
                  </form>
                </section>
              )}

              <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
                <h2 className="text-sm font-semibold">Custom Roles ({data.customRoles.length})</h2>
                {data.customRoles.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    No custom roles created yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                    {data.customRoles.map((cr) => (
                      <div key={cr.id} className="py-2.5 text-xs">
                        <p className="font-semibold">{cr.name}</p>
                        <p className="mt-0.5 text-neutral-500 dark:text-neutral-400">
                          Base: {cr.baseRole} · {cr.permissions.length} permissions enabled
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {instTab === 'plans' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Subscription Plans</h2>
              <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                Active plan: <span className="font-semibold">{PLAN_CATALOG[data.institute.planTier].label}</span>. Paid tiers are preview-only with no active billing.
              </p>

              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {(['starter_free', 'growth_inr', 'multi_branch_pro'] as PlanTier[]).map((tierId) => {
                  const plan = PLAN_CATALOG[tierId];
                  const isCurrent = data.institute.planTier === tierId;
                  return (
                    <div
                      key={tierId}
                      className={`flex flex-col justify-between rounded-xl border p-4 ${
                        isCurrent
                          ? 'border-[#204E72] bg-[#B3CCE0]/10 dark:border-[#B3CCE0]/60 dark:bg-[#204E72]/20'
                          : 'border-neutral-200 dark:border-neutral-800'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold">{plan.label}</p>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {plan.audience}
                        </p>
                        <p className="mt-3 font-mono text-lg font-bold">{plan.monthlyInrLabel}</p>
                        <ul className="mt-3 space-y-1.5 text-xs text-neutral-600 dark:text-neutral-300">
                          <li>· {plan.studentLimitLabel}</li>
                          <li>· {plan.branchLimitLabel}</li>
                          {plan.highlights.map((h) => (
                            <li key={h}>· {h}</li>
                          ))}
                        </ul>
                      </div>

                      {canManageInstitute && !isCurrent && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setBusy(true);
                            void requestPreviewPlanChange(data.institute, tierId, actorUid, planNotes)
                              .then(async () => {
                                const list = await listOwnPlanPreviewRequests(actorUid);
                                setOwnPlanReqs(list);
                                setFeedback({
                                  type: 'ok',
                                  text: `Submitted preview plan request (${plan.label}).`,
                                });
                              })
                              .catch((err) =>
                                setFeedback({
                                  type: 'err',
                                  text: err instanceof Error ? err.message : 'Unable to submit request.',
                                }),
                              )
                              .finally(() => setBusy(false));
                          }}
                          className="mt-4 min-h-[38px] rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                        >
                          Request Preview Review
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {canManageInstitute && (
                <div className="mt-4">
                  <input
                    type="text"
                    value={planNotes}
                    onChange={(e) => setPlanNotes(e.target.value)}
                    placeholder="Optional note for plan preview request..."
                    className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                  {ownPlanReqs.length > 0 && (
                    <p className="mt-2 text-xs text-neutral-500">
                      Recent requests:{' '}
                      {ownPlanReqs.map((r) => `${r.requestedPlan} (${r.status})`).join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {mode === 'audit' && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
          <h2 className="text-sm font-semibold">
            Institute Audit Log ({data.auditLogs.length})
          </h2>
          {data.auditLogs.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-500">No audit entries recorded yet.</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    <th className="py-2 pr-3 font-medium">When</th>
                    <th className="py-2 pr-3 font-medium">Actor</th>
                    <th className="py-2 pr-3 font-medium">Action</th>
                    <th className="py-2 font-medium">Summary & Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] tabular-nums">
                        {formatTimestamp(log.createdAt)}
                      </td>
                      <td className="py-2.5 pr-3">
                        {log.actorName} ({log.actorRole})
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#204E72] dark:text-[#B3CCE0]">
                        {log.action}
                      </td>
                      <td className="py-2.5">
                        <p>{log.summary}</p>
                        {log.reason && (
                          <p className="text-[11px] text-neutral-500">Reason: {log.reason}</p>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {mode === 'privacy' && (
        <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717]">
          <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
            Privacy Notice & Account Controls
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
            EduMan stores only the minimum operational records required to run your institute — student profiles, verified guardian links, attendance registers, external payment receipts, and academic schedules. Student records are never used to train external AI models, no student-facing public directories exist, and all parent access requires staff verification and recorded guardian consent.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setBusy(true);
                void updateUserProfileSettings(actorUid, { acceptDpdpNotice: true })
                  .then(async () => {
                    await onChanged();
                    setFeedback({ type: 'ok', text: 'Privacy notice acknowledgement recorded.' });
                  })
                  .finally(() => setBusy(false));
              }}
              className="min-h-[40px] rounded-lg bg-[#3F6038] px-4 py-2 text-xs font-semibold text-white"
            >
              {userProfile.dpdpNoticeAcceptedAt
                ? 'Privacy Notice Acknowledged'
                : 'Acknowledge Privacy Notice'}
            </button>
            <button
              type="button"
              onClick={() => {
                if (isDemoInstitute(data.institute.id)) {
                  setFeedback({
                    type: 'ok',
                    text: 'Sample preview profiles reset automatically when you exit the Guest Tour.',
                  });
                  return;
                }
                if (
                  typeof window !== 'undefined' &&
                  userProfile.activeInstituteId !== undefined
                ) {
                  void deleteOwnUserAccountProfile(actorUid)
                    .then(() => signOut(auth))
                    .catch((err) =>
                      setFeedback({
                        type: 'err',
                        text: err instanceof Error ? err.message : 'Unable to delete profile.',
                      }),
                    );
                }
              }}
              className="min-h-[40px] rounded-lg border border-red-300 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300"
            >
              Delete My Personal Profile & Sign Out
            </button>
          </div>
        </section>
      )}

      {mode === 'superadmin' && isSuperAdmin && (
        <div className="space-y-6">
          <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <h2 className="text-sm font-semibold">
              Platform Institutes ({saInstitutes.length})
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                    <th className="py-2 pr-3 font-medium">Institute</th>
                    <th className="py-2 pr-3 font-medium">Code</th>
                    <th className="py-2 pr-3 font-medium">Plan</th>
                    <th className="py-2 pr-3 font-medium text-right">AI Daily</th>
                    <th className="py-2 font-medium text-right">Email Monthly</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {saInstitutes.map((inst) => (
                    <tr key={inst.id}>
                      <td className="py-2.5 pr-3 font-medium">{inst.name}</td>
                      <td className="py-2.5 pr-3 font-mono">{inst.orgCode}</td>
                      <td className="py-2.5 pr-3">{PLAN_CATALOG[inst.planTier]?.label ?? inst.planTier}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {inst.aiDailyUsed ?? 0} / {inst.aiDailyLimit ?? 25}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {inst.emailMonthlyUsed ?? 0} / {inst.emailMonthlyLimit ?? 500}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <h2 className="text-sm font-semibold">
              Preview Plan Change Requests ({saPlanReqs.length})
            </h2>
            {saPlanReqs.length === 0 ? (
              <p className="py-6 text-xs text-neutral-500">No plan preview requests submitted.</p>
            ) : (
              <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                {saPlanReqs.map((req) => (
                  <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                    <div>
                      <p className="font-semibold">
                        {req.instituteName} · {req.currentPlan} → {req.requestedPlan}
                      </p>
                      <p className="text-neutral-500">
                        Status: {req.status} {req.notes ? `· ${req.notes}` : ''}
                      </p>
                    </div>
                    {req.status === 'preview_pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const targetDef = PLAN_CATALOG[req.requestedPlan];
                            void resolveSuperAdminPlanPreview(
                              req,
                              'preview_approved',
                              targetDef.aiDailyLimit,
                              targetDef.emailMonthlyLimit,
                            ).then(async () => {
                              const res = await listSuperAdminConsoleData();
                              setSaInstitutes(res.institutes);
                              setSaPlanReqs(res.planRequests);
                            });
                          }}
                          className="rounded-lg bg-[#3F6038] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Approve Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void resolveSuperAdminPlanPreview(req, 'preview_declined', 25, 500).then(
                              async () => {
                                const res = await listSuperAdminConsoleData();
                                setSaPlanReqs(res.planRequests);
                              },
                            );
                          }}
                          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs dark:border-neutral-700"
                        >
                          Decline
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
