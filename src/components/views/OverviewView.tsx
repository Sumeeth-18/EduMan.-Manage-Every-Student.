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
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-5 dark:border-neutral-800">
        <div>
          <p className="text-xs font-medium text-[#3F6038] dark:text-[#B0C9AB]">
            {isStaff ? 'Institute Operations Overview' : 'Parent Portal Overview'} ·{' '}
            {roleSource ? formatRoleLabel(roleSource.role, roleSource.customRoleName) : 'Super Admin'}
          </p>
          <h1 className="mt-1 font-serif text-3xl text-[#0E324D] dark:text-white">
            {data.institute.name}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            Session {data.institute.sessionLabel} · {data.institute.branchName} · Code{' '}
            <span className="font-mono">{data.institute.orgCode}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isStaff && hasPermission(roleSource, 'attendance.take', isSuperAdmin) && (
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
            >
              <CheckSquare className="h-4 w-4" aria-hidden="true" />
              Take Attendance
            </button>
          )}
          {isStaff && hasPermission(roleSource, 'fees.collect', isSuperAdmin) && (
            <button
              type="button"
              onClick={() => onNavigate('fees')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-[#181818] dark:text-neutral-100 dark:hover:bg-neutral-800"
            >
              <IndianRupee className="h-4 w-4" aria-hidden="true" />
              Record External Payment
            </button>
          )}
          {!isStaff && (
            <button
              type="button"
              onClick={() => onNavigate('communication')}
              className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
            >
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              Message Institute
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <section aria-label="Workspace key figures" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>{isStaff ? 'Active Students' : 'Linked Children'}</span>
            <GraduationCap className="h-4 w-4 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-white">
            {activeStudents}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            Across {activeBatches} active batches
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>{isStaff ? 'Finalized Sessions' : 'Attendance Records'}</span>
            <CheckSquare className="h-4 w-4 text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-white">
            {isStaff
              ? data.attendanceSessions.filter((s) => s.status === 'finalized').length
              : data.attendanceEntries.length}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {isStaff
              ? `${data.attendanceSessions.filter((s) => s.status === 'draft').length} draft awaiting review`
              : 'Verified finalized entries only'}
          </p>
        </div>

        {canViewFees ? (
          <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span>{isStaff ? 'Collected Fees' : 'Paid Fees'}</span>
              <IndianRupee className="h-4 w-4 text-[#3F6038] dark:text-[#B0C9AB]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-white">
              {paiseToInr(totalCollectedPaise)}
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-neutral-500 dark:text-neutral-400">
              Balance due: {paiseToInr(totalBalancePaise)}
            </p>
          </div>
        ) : (
          <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
              <span>Published Exams</span>
              <Award className="h-4 w-4 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-white">
              {data.exams.filter((e) => e.published).length}
            </p>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              {data.homework.length} homework & materials posted
            </p>
          </div>
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
          <div className="flex items-center justify-between text-xs text-neutral-500 dark:text-neutral-400">
            <span>Queries & Corrections</span>
            <UserCheck className="h-4 w-4 text-[#204E72] dark:text-[#B3CCE0]" aria-hidden="true" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-neutral-900 dark:text-white">
            {openQueries + pendingCorrections}
          </p>
          <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
            {openQueries} open queries · {pendingCorrections} correction requests
          </p>
        </div>
      </section>

      {/* Two-Column Action & Feed */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717] lg:col-span-7">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
              Recent Published Notices
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('communication')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
            >
              Open Communication
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {publishedAnnouncements.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                No published announcements yet.
              </p>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => onNavigate('communication')}
                  className="mt-3 inline-flex min-h-[38px] items-center rounded-lg border border-neutral-300 px-3.5 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                >
                  Draft First Announcement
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
                      Audience: {ann.audience} · Approved by {ann.approvedByName} ·{' '}
                      {formatTimestamp(ann.createdAt)}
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

        <section className="rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717] lg:col-span-5">
          <div className="flex items-center justify-between border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
              Upcoming Academic Calendar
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
              Quick Access Modules
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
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
