'use client';

import React from 'react';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  CalendarDays,
  CheckSquare,
  GraduationCap,
  IndianRupee,
  Megaphone,
  UserCheck,
} from 'lucide-react';
import { formatTimestamp, type WorkspaceDataset } from '@/src/lib/eduman-service';
import { formatRoleLabel, hasPermission, isStaffRole } from '@/src/lib/rbac';
import type { AppSectionId, UserMembership } from '@/src/lib/types';
import { paiseToInr } from '@/src/lib/validation';

interface OverviewViewProps {
  data: WorkspaceDataset;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  onNavigate: (section: AppSectionId) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  data,
  membership,
  isSuperAdmin,
  onNavigate,
}) => {
  const roleSource = data.currentMember ?? membership;
  const isStaff = isSuperAdmin || isStaffRole(roleSource?.role);
  const canViewFees = !isStaff || hasPermission(roleSource, 'fees.read', isSuperAdmin);

  const activeStudents = data.students.filter((s) => s.status === 'active').length;
  const activeBatches = data.batches.filter((b) => b.status === 'active').length;
  const totalCollectedPaise = data.feeLedgers.reduce((acc, l) => acc + l.paidAmountPaise, 0);
  const totalBalancePaise = data.feeLedgers.reduce((acc, l) => acc + l.balancePaise, 0);
  const openQueries = data.parentQueries.filter((q) => q.status === 'open').length;
  const pendingCorrections = data.profileCorrections.filter((c) => c.status === 'pending').length;
  const publishedAnnouncements = data.announcements.filter((a) => a.status === 'published').slice(0, 4);
  const upcomingEvents = data.calendarEvents.slice(0, 4);

  return (
    <div className="space-y-[clamp(1.25rem,3dvh,2rem)]">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div className="min-w-0">
          <h1 className="eduman-page-title font-serif text-[#0E324D] dark:text-white">
            {data.institute.name}
          </h1>
          <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
            {roleSource ? formatRoleLabel(roleSource.role, roleSource.customRoleName) : 'Super Admin'} ·{' '}
            {data.institute.sessionLabel} · {data.institute.branchName} ·{' '}
            <span className="font-mono">{data.institute.orgCode}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isStaff && hasPermission(roleSource, 'attendance.take', isSuperAdmin) && (
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex min-h-[2.5rem] items-center gap-[0.45em] rounded-lg bg-[#204E72] px-[1em] py-[0.5em] text-xs font-semibold text-white hover:bg-[#0E324D]"
            >
              <CheckSquare className="h-[1em] w-[1em]" aria-hidden="true" />
              Take Attendance
            </button>
          )}
          {isStaff && hasPermission(roleSource, 'fees.collect', isSuperAdmin) && (
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="inline-flex min-h-[2.5rem] items-center gap-[0.45em] rounded-lg border border-neutral-300 bg-white px-[1em] py-[0.5em] text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#181818] dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              <IndianRupee className="h-[1em] w-[1em]" aria-hidden="true" />
              Record Payment
            </button>
          )}
          {!isStaff && (
            <button
              type="button"
              onClick={() => onNavigate('communication')}
              className="inline-flex min-h-[2.5rem] items-center gap-[0.45em] rounded-lg bg-[#204E72] px-[1em] py-[0.5em] text-xs font-semibold text-white hover:bg-[#0E324D]"
            >
              <Megaphone className="h-[1em] w-[1em]" aria-hidden="true" />
              Message Staff
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <section aria-label="Workspace key figures" className="eduman-grid-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>{isStaff ? 'Students' : 'Linked Children'}</span>
            <GraduationCap className="h-[1rem] w-[1rem] text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono eduman-kpi-value font-bold text-neutral-900 dark:text-white">
            {activeStudents}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {activeBatches} active batches
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>{isStaff ? 'Attendance' : 'Attendance'}</span>
            <CheckSquare className="h-[1rem] w-[1rem] text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono eduman-kpi-value font-bold text-neutral-900 dark:text-white">
            {isStaff
              ? data.attendanceSessions.filter((s) => s.status === 'finalized').length
              : data.attendanceEntries.length}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {isStaff
              ? `${data.attendanceSessions.filter((s) => s.status === 'draft').length} draft pending`
              : 'Finalized entries'}
          </p>
        </div>

        {canViewFees ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span>{isStaff ? 'Collected Fees' : 'Paid Fees'}</span>
              <IndianRupee className="h-[1rem] w-[1rem] text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono eduman-kpi-value font-bold text-neutral-900 dark:text-white">
              {paiseToInr(totalCollectedPaise)}
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
              Due: {paiseToInr(totalBalancePaise)}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span>Published Exams</span>
              <Award className="h-[1rem] w-[1rem] text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono eduman-kpi-value font-bold text-neutral-900 dark:text-white">
              {data.exams.filter((e) => e.published).length}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {data.homework.length} study items
            </p>
          </div>
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Open Requests</span>
            <UserCheck className="h-[1rem] w-[1rem] text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono eduman-kpi-value font-bold text-neutral-900 dark:text-white">
            {openQueries + pendingCorrections}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {openQueries} queries · {pendingCorrections} updates
          </p>
        </div>
      </section>

      {/* Two-Column Action & Feed */}
      <div className="grid gap-6 @lg:grid-cols-12">
        <section className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717] @lg:col-span-7">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="eduman-section-title font-semibold text-[#0E324D] dark:text-white">
              Notices
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('communication')}
              className="inline-flex items-center gap-[0.3em] text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
            >
              View all
              <ArrowUpRight className="h-[1em] w-[1em]" aria-hidden="true" />
            </button>
          </div>

          {publishedAnnouncements.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                No notices published yet.
              </p>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => onNavigate('communication')}
                  className="mt-3 inline-flex min-h-[2.375rem] items-center rounded-lg border border-neutral-300 px-[0.875em] py-[0.4em] text-xs font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                >
                  Compose Notice
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {publishedAnnouncements.map((ann) => (
                <article key={ann.id} className="py-4 first:pt-3 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                      {ann.title}
                    </h3>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {ann.audience} · {ann.approvedByName} · {formatTimestamp(ann.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">
                    {ann.body}
                  </p>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#171717] @lg:col-span-5">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="eduman-section-title font-semibold text-[#0E324D] dark:text-white">
              Upcoming dates
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
            >
              Schedule
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {upcomingEvents.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                No calendar events or holidays scheduled.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-3">
              {upcomingEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="flex items-start justify-between gap-3 border-b border-neutral-100 pb-3 last:border-none last:pb-0 dark:border-neutral-800"
                >
                  <div>
                    <p className="text-sm font-medium text-neutral-900 dark:text-neutral-100">
                      {ev.title}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                      Category: {ev.category.replace('_', ' ')}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#204E72] dark:text-[#B3CCE0]">
                    {ev.eventDate}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 border-t border-neutral-200 pt-4 dark:border-neutral-800">
            <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
              Quick links
            </p>
            <div className="mt-2.5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-2">
              <button
                type="button"
                onClick={() => onNavigate('students')}
                className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <GraduationCap className="h-3.5 w-3.5 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
                {isStaff ? 'Students' : 'My Children'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('homework')}
                className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <BookOpen className="h-3.5 w-3.5 text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
                Homework
              </button>
              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <Award className="h-3.5 w-3.5 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
                Exams
              </button>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="flex items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-800"
              >
                <CalendarDays className="h-3.5 w-3.5 text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
                Timetable
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
