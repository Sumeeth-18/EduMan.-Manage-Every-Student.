'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  createBatchRecord,
  createCourseRecord,
  saveAttendanceRegister,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import { hasPermission, isStaffRole } from '@/src/lib/rbac';
import type { AttendanceMarkStatus, UserMembership } from '@/src/lib/types';
import { paiseToInr } from '@/src/lib/validation';

interface AcademicsAttendanceProps {
  mode: 'academics' | 'attendance';
  data: WorkspaceDataset;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  actorUid: string;
  actorName: string;
  onChanged: () => Promise<void>;
}

export const AcademicsAndAttendanceView: React.FC<AcademicsAttendanceProps> = ({
  mode,
  data,
  membership,
  isSuperAdmin,
  actorUid,
  actorName,
  onChanged,
}) => {
  const roleSource = data.currentMember ?? membership;
  const isStaff = isSuperAdmin || isStaffRole(roleSource?.role);
  const roleName = roleSource?.role ?? (isSuperAdmin ? 'owner' : 'parent');
  const canManageAcademics = hasPermission(roleSource, 'academics.manage', isSuperAdmin);
  const canTakeAttendance = hasPermission(roleSource, 'attendance.take', isSuperAdmin);
  const canCorrectFinalized = hasPermission(roleSource, 'attendance.correct_finalized', isSuperAdmin);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [acadTab, setAcadTab] = useState<'batches' | 'courses'>('batches');
  const [attTab, setAttTab] = useState<'register' | 'history'>('register');
  const [showAcadForm, setShowAcadForm] = useState(false);

  // Course & Batch form state
  const [courseName, setCourseName] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [subjectsCsv, setSubjectsCsv] = useState('Mathematics, Science');
  const [batchName, setBatchName] = useState('');
  const [batchCourseId, setBatchCourseId] = useState('');
  const [batchSubject, setBatchSubject] = useState('');
  const [batchTeacherUid, setBatchTeacherUid] = useState('');
  const [batchTeacherName, setBatchTeacherName] = useState(actorName);
  const [batchBranchId, setBatchBranchId] = useState('');
  const [batchRoom, setBatchRoom] = useState('');
  const [batchSchedule, setBatchSchedule] = useState('Mon / Wed / Fri · 4:00 PM');
  const [batchFeeRupees, setBatchFeeRupees] = useState('2500');

  // Attendance register state
  const [attBatchId, setAttBatchId] = useState<string>(data.batches[0]?.id ?? '');
  const [attDate, setAttDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [marksMap, setMarksMap] = useState<Record<string, AttendanceMarkStatus>>({});
  const [remarksMap, setRemarksMap] = useState<Record<string, string>>({});
  const [explicitReviewConfirmed, setExplicitReviewConfirmed] = useState(false);
  const [correctionReason, setCorrectionReason] = useState('');

  const activeBatch = data.batches.find((b) => b.id === attBatchId) ?? data.batches[0] ?? null;
  const batchStudents = activeBatch
    ? data.students.filter((s) => s.status === 'active' && s.batchIds.includes(activeBatch.id))
    : [];

  const sessionId = activeBatch ? `${activeBatch.id}_${attDate}` : '';
  const existingSession =
    data.attendanceSessions.find((s) => s.id === sessionId) ?? null;
  const existingEntries = data.attendanceEntries.filter((e) => e.sessionId === sessionId);

  const getMarkForStudent = (studentId: string): AttendanceMarkStatus => {
    const key = `${sessionId}:${studentId}`;
    if (marksMap[key]) return marksMap[key];
    return existingEntries.find((e) => e.studentId === studentId)?.status ?? 'present';
  };

  const getRemarkForStudent = (studentId: string): string => {
    const key = `${sessionId}:${studentId}`;
    if (remarksMap[key] !== undefined) return remarksMap[key];
    return existingEntries.find((e) => e.studentId === studentId)?.remarks ?? '';
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createCourseRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          name: courseName,
          code: courseCode,
          subjectsCsv,
          academicSession: data.institute.sessionLabel,
        },
      );
      setCourseName('');
      setCourseCode('');
      setShowAcadForm(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Course saved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create course.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const course = data.courses.find((c) => c.id === batchCourseId);
      const branch = data.branches.find((b) => b.id === batchBranchId);
      const teacher = data.members.find((m) => m.uid === batchTeacherUid);
      await createBatchRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          name: batchName,
          courseId: course?.id,
          courseName: course?.name || 'General Programme',
          subject: batchSubject,
          branchId: branch?.id,
          branchName: branch?.name ?? data.institute.branchName,
          teacherUid: teacher?.uid,
          teacherName: teacher?.displayName || batchTeacherName || actorName,
          room: batchRoom,
          scheduleSummary: batchSchedule,
          academicSession: data.institute.sessionLabel,
          defaultFeeRupees: batchFeeRupees,
        },
      );
      setBatchName('');
      setBatchSubject('');
      setShowAcadForm(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Batch created.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create batch.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAttendance = async (finalize: boolean) => {
    if (!activeBatch) return;
    setBusy(true);
    setFeedback(null);
    try {
      await saveAttendanceRegister({
        instituteId: data.institute.id,
        batch: activeBatch,
        date: attDate,
        entries: batchStudents.map((stu) => ({
          student: stu,
          status: getMarkForStudent(stu.id),
          remarks: getRemarkForStudent(stu.id),
        })),
        finalize,
        explicitReviewConfirmed,
        existingSession,
        existingEntries,
        correctionReason,
        actor: { uid: actorUid, name: actorName, role: roleName },
      });
      setExplicitReviewConfirmed(false);
      setCorrectionReason('');
      await onChanged();
      setFeedback({
        type: 'ok',
        text:
          existingSession?.status === 'finalized'
            ? 'Finalized attendance updated and logged.'
            : finalize
              ? 'Attendance confirmed and finalized.'
              : 'Draft attendance saved.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save attendance.' });
    } finally {
      setBusy(false);
    }
  };

  const staffMembers = data.members.filter((m) => m.role !== 'parent' && m.status === 'active');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <h1 className="font-serif text-2xl text-[#0E324D] dark:text-white">
            {mode === 'academics' ? 'Courses & Batches' : 'Batch Attendance'}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {mode === 'academics'
              ? 'Manage programmes, class batches, assigned teachers, and default fees.'
              : isStaff
                ? 'Review every student and confirm marks to publish finalized attendance.'
                : 'Finalized attendance records for your linked children.'}
          </p>
        </div>

        {mode === 'academics' && canManageAcademics && (
          <button
            type="button"
            onClick={() => setShowAcadForm((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showAcadForm ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            {showAcadForm
              ? 'Close Form'
              : acadTab === 'batches'
                ? 'New Batch'
                : 'Add Course'}
          </button>
        )}

        {mode === 'attendance' && isStaff && (
          <button
            type="button"
            onClick={() => setAttTab((prev) => (prev === 'register' ? 'history' : 'register'))}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {attTab === 'register' ? 'View Session History' : 'Open Register'}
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

      {mode === 'academics' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
            <button
              type="button"
              onClick={() => {
                setAcadTab('batches');
                setShowAcadForm(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                acadTab === 'batches'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Batches ({data.batches.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setAcadTab('courses');
                setShowAcadForm(false);
              }}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                acadTab === 'courses'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Courses ({data.courses.length})
            </button>
          </div>

          {showAcadForm && canManageAcademics && acadTab === 'courses' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">Add Course</h2>
              <form onSubmit={(e) => void handleCreateCourse(e)} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Course Name (e.g. Class 10 CBSE)"
                  value={courseName}
                  onChange={(e) => setCourseName(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  placeholder="Code (e.g. CBSE-10)"
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value.toUpperCase())}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs uppercase dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  placeholder="Subjects comma-separated"
                  value={subjectsCsv}
                  onChange={(e) => setSubjectsCsv(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
                  >
                    Save Course
                  </button>
                </div>
              </form>
            </section>
          )}

          {showAcadForm && canManageAcademics && acadTab === 'batches' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Create Class Batch
              </h2>
              <form onSubmit={(e) => void handleCreateBatch(e)} className="mt-3 grid gap-3 sm:grid-cols-3">
                <input
                  type="text"
                  required
                  placeholder="Batch Name (e.g. Morning Math A) *"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <select
                  value={batchCourseId}
                  onChange={(e) => setBatchCourseId(e.target.value)}
                  aria-label="Course"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="">General Programme</option>
                  {data.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Primary Subject *"
                  value={batchSubject}
                  onChange={(e) => setBatchSubject(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <select
                  value={batchTeacherUid}
                  onChange={(e) => {
                    setBatchTeacherUid(e.target.value);
                    const m = staffMembers.find((st) => st.uid === e.target.value);
                    if (m) setBatchTeacherName(m.displayName);
                  }}
                  aria-label="Assigned teacher"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="">Assign teacher name...</option>
                  {staffMembers.map((st) => (
                    <option key={st.uid} value={st.uid}>
                      {st.displayName} ({st.role})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  placeholder="Teacher Name *"
                  value={batchTeacherName}
                  onChange={(e) => setBatchTeacherName(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  placeholder="Default Fee (INR)"
                  value={batchFeeRupees}
                  onChange={(e) => setBatchFeeRupees(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Room"
                  value={batchRoom}
                  onChange={(e) => setBatchRoom(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <select
                  value={batchBranchId}
                  onChange={(e) => setBatchBranchId(e.target.value)}
                  aria-label="Branch"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  <option value="">{data.institute.branchName}</option>
                  {data.branches.map((br) => (
                    <option key={br.id} value={br.id}>
                      {br.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Schedule summary"
                  value={batchSchedule}
                  onChange={(e) => setBatchSchedule(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
                  >
                    Create Batch
                  </button>
                </div>
              </form>
            </section>
          )}

          {acadTab === 'batches' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Active Batches ({data.batches.length})</h2>
              {data.batches.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No batches created yet. Click New Batch above to get started.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2 pr-3 font-medium">Batch</th>
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 pr-3 font-medium">Teacher</th>
                        <th className="py-2 pr-3 font-medium">Schedule</th>
                        <th className="py-2 font-medium text-right">Default Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {data.batches.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2.5 pr-3 font-medium">{b.name}</td>
                          <td className="py-2.5 pr-3">{b.subject}</td>
                          <td className="py-2.5 pr-3">{b.teacherName}</td>
                          <td className="py-2.5 pr-3 text-neutral-500 dark:text-neutral-400">
                            {b.scheduleSummary || b.room || '—'}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {paiseToInr(b.defaultFeePaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {acadTab === 'courses' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">Courses ({data.courses.length})</h2>
              {data.courses.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No courses configured yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.courses.map((c) => (
                    <div key={c.id} className="py-3">
                      <p className="text-xs font-semibold">
                        {c.name} · <span className="font-mono text-[#204E72] dark:text-[#B3CCE0]">{c.code}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        Subjects: {c.subjects.join(', ')} · Session {c.academicSession}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {mode === 'attendance' && (
        <>
          {!isStaff ? (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Finalized Attendance History ({data.attendanceEntries.length})
              </h2>
              {data.attendanceEntries.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No finalized attendance records available for your linked children yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Student</th>
                        <th className="py-2 pr-3 font-medium">Batch</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 font-medium">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {data.attendanceEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">{entry.date}</td>
                          <td className="py-2.5 pr-3 font-medium">{entry.studentName}</td>
                          <td className="py-2.5 pr-3">{entry.batchName}</td>
                          <td className="py-2.5 pr-3 font-medium capitalize">{entry.status}</td>
                          <td className="py-2.5 text-neutral-500 dark:text-neutral-400">
                            {entry.remarks || '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : attTab === 'register' ? (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="att-batch" className="block text-xs font-medium">
                    Select Batch
                  </label>
                  <select
                    id="att-batch"
                    value={activeBatch?.id ?? ''}
                    onChange={(e) => {
                      setAttBatchId(e.target.value);
                      setExplicitReviewConfirmed(false);
                      setCorrectionReason('');
                    }}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    {data.batches.length === 0 && <option value="">No batches created</option>}
                    {data.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.subject})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="att-date" className="block text-xs font-medium">
                    Session Date
                  </label>
                  <input
                    id="att-date"
                    type="date"
                    value={attDate}
                    onChange={(e) => {
                      setAttDate(e.target.value);
                      setExplicitReviewConfirmed(false);
                      setCorrectionReason('');
                    }}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div className="flex flex-col justify-end">
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">Register State</p>
                  <p className="mt-1 text-sm font-semibold">
                    {existingSession
                      ? existingSession.status === 'finalized'
                        ? `Finalized by ${existingSession.reviewedByName}`
                        : 'Editable Draft'
                      : 'New Register'}
                  </p>
                </div>
              </div>

              {!activeBatch ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  Create a batch under Courses & Batches to mark attendance.
                </p>
              ) : batchStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No active students assigned to {activeBatch.name}.
                </p>
              ) : (
                <div className="mt-5 space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                          <th className="py-2 pr-3 font-medium">Code</th>
                          <th className="py-2 pr-3 font-medium">Learner</th>
                          <th className="py-2 pr-3 font-medium">Status</th>
                          <th className="py-2 font-medium">Remarks</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                        {batchStudents.map((stu) => {
                          const status = getMarkForStudent(stu.id);
                          const key = `${sessionId}:${stu.id}`;
                          const locked =
                            existingSession?.status === 'finalized' && !canCorrectFinalized;
                          return (
                            <tr key={stu.id}>
                              <td className="py-2.5 pr-3 font-mono">{stu.studentCode}</td>
                              <td className="py-2.5 pr-3 font-medium">{stu.fullName}</td>
                              <td className="py-2.5 pr-3">
                                <div className="inline-flex rounded-lg border border-neutral-200 p-0.5 dark:border-neutral-700">
                                  {(['present', 'absent', 'late'] as AttendanceMarkStatus[]).map(
                                    (opt) => (
                                      <button
                                        key={opt}
                                        type="button"
                                        disabled={locked}
                                        onClick={() =>
                                          setMarksMap((prev) => ({ ...prev, [key]: opt }))
                                        }
                                        className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition ${
                                          status === opt
                                            ? opt === 'present'
                                              ? 'bg-[#3F6038] text-white'
                                              : opt === 'absent'
                                                ? 'bg-red-700 text-white'
                                                : 'bg-amber-700 text-white'
                                            : 'text-neutral-600 hover:bg-neutral-100 dark:text-neutral-300 dark:hover:bg-neutral-800'
                                        }`}
                                      >
                                        {opt}
                                      </button>
                                    ),
                                  )}
                                </div>
                              </td>
                              <td className="py-2.5">
                                <input
                                  type="text"
                                  disabled={locked}
                                  maxLength={240}
                                  value={getRemarkForStudent(stu.id)}
                                  onChange={(e) =>
                                    setRemarksMap((prev) => ({
                                      ...prev,
                                      [key]: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional note"
                                  className="w-full min-w-[140px] rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {canTakeAttendance && existingSession?.status !== 'finalized' && (
                    <div className="flex flex-col gap-3 rounded-lg border border-neutral-200 p-4 dark:border-neutral-800">
                      <label className="flex items-start gap-2.5 text-xs font-medium">
                        <input
                          type="checkbox"
                          checked={explicitReviewConfirmed}
                          onChange={(e) => setExplicitReviewConfirmed(e.target.checked)}
                          className="mt-0.5"
                        />
                        <span>
                          I have reviewed every learner on this register and confirm finalisation.
                        </span>
                      </label>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSaveAttendance(false)}
                          className="min-h-[40px] rounded-lg border border-neutral-300 px-4 py-2 text-xs font-semibold hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                        >
                          Save Draft
                        </button>
                        <button
                          type="button"
                          disabled={busy || !explicitReviewConfirmed}
                          onClick={() => void handleSaveAttendance(true)}
                          className="min-h-[40px] rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D] disabled:opacity-50"
                        >
                          Confirm & Finalize Attendance
                        </button>
                      </div>
                    </div>
                  )}

                  {existingSession?.status === 'finalized' && canCorrectFinalized && (
                    <div className="flex flex-col gap-3 rounded-lg border border-amber-300/60 bg-amber-50/40 p-4 dark:border-amber-800/50 dark:bg-amber-950/20">
                      <p className="text-xs font-semibold">
                        Post-Finalisation Correction (Audited)
                      </p>
                      <input
                        type="text"
                        value={correctionReason}
                        onChange={(e) => setCorrectionReason(e.target.value)}
                        placeholder="Required audit reason for correcting finalized attendance..."
                        className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      />
                      <div>
                        <button
                          type="button"
                          disabled={busy || correctionReason.trim().length < 3}
                          onClick={() => void handleSaveAttendance(true)}
                          className="min-h-[40px] rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D] disabled:opacity-50"
                        >
                          Save Audited Correction
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Recent Attendance Sessions ({data.attendanceSessions.length})
              </h2>
              {data.attendanceSessions.length === 0 ? (
                <p className="py-6 text-xs text-neutral-500 dark:text-neutral-400">
                  No sessions saved yet.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.attendanceSessions.slice(0, 15).map((s) => (
                    <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                      <div>
                        <span className="font-mono">{s.date}</span> ·{' '}
                        <span className="font-semibold">{s.batchName}</span> ·{' '}
                        <span className="capitalize">{s.status}</span>
                      </div>
                      <div className="font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                        P:{s.presentCount} · A:{s.absentCount} · L:{s.lateCount}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
};
