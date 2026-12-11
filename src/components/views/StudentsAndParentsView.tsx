'use client';

import React, { useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  createEnquiryRecord,
  createStudentRecord,
  createVerifiedParentLink,
  reviewProfileCorrectionRequest,
  revokeParentLinkRecord,
  submitProfileCorrectionRequest,
  updateEnquiryStatus,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import { hasPermission, isStaffRole } from '@/src/lib/rbac';
import type {
  Enquiry,
  ParentAccessScope,
  ParentStudentLink,
  Student,
  UserMembership,
} from '@/src/lib/types';

interface StudentsViewProps {
  mode: 'students' | 'parents';
  data: WorkspaceDataset;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  actorUid: string;
  actorName: string;
  onChanged: () => Promise<void>;
}

type StudentTab = 'roster' | 'enquiries' | 'corrections';

const ALL_PARENT_SCOPES: { id: ParentAccessScope; label: string }[] = [
  { id: 'attendance', label: 'Finalized Attendance' },
  { id: 'fees', label: 'Fee Ledgers & Receipts' },
  { id: 'exams', label: 'Published Exam Results' },
  { id: 'homework', label: 'Homework & Materials' },
  { id: 'communication', label: 'Notices & Queries' },
];

export const StudentsAndParentsView: React.FC<StudentsViewProps> = ({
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
  const canWriteStudents = hasPermission(roleSource, 'students.write', isSuperAdmin);
  const canManageParentLinks = hasPermission(roleSource, 'parent_links.manage', isSuperAdmin);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [studentTab, setStudentTab] = useState<StudentTab>('roster');
  const [showDrawer, setShowDrawer] = useState(false);

  // Student form state
  const [studentCode, setStudentCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [selectedBatchId, setSelectedBatchId] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [studentNotes, setStudentNotes] = useState('');
  const [searchFilter, setSearchFilter] = useState('');

  // Enquiry form state
  const [enqStudent, setEnqStudent] = useState('');
  const [enqParent, setEnqParent] = useState('');
  const [enqPhone, setEnqPhone] = useState('');
  const [enqCourse, setEnqCourse] = useState('');
  const [enqNotes, setEnqNotes] = useState('');

  // Parent Link form state
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkParentUid, setLinkParentUid] = useState('');
  const [relationship, setRelationship] = useState<'mother' | 'father' | 'guardian'>('mother');
  const [dpdpConsentCaptured, setDpdpConsentCaptured] = useState(false);
  const [dpdpConsentMethod, setDpdpConsentMethod] = useState(
    'Signed admission & guardian consent form',
  );
  const [linkScopes, setLinkScopes] = useState<ParentAccessScope[]>([
    'attendance',
    'fees',
    'exams',
    'homework',
    'communication',
  ]);
  const [revokingLink, setRevokingLink] = useState<ParentStudentLink | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  // Parent profile correction state
  const [corrStudentId, setCorrStudentId] = useState('');
  const [corrField, setCorrField] = useState('Guardian Contact');
  const [corrValue, setCorrValue] = useState('');
  const [corrReason, setCorrReason] = useState('');

  const parentMembers = data.members.filter((m) => m.role === 'parent' && m.status === 'active');

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const batch = data.batches.find((b) => b.id === selectedBatchId);
      await createStudentRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          studentCode,
          fullName,
          batchIds: batch ? [batch.id] : [],
          batchNames: batch ? [batch.name] : [],
          guardianName,
          guardianContact,
          notes: studentNotes,
        },
      );
      setStudentCode('');
      setFullName('');
      setGuardianName('');
      setGuardianContact('');
      setStudentNotes('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Student profile saved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to save student.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await createEnquiryRecord(data.institute.id, actorUid, {
        studentName: enqStudent,
        parentName: enqParent,
        phone: enqPhone,
        interestedCourse: enqCourse,
        notes: enqNotes,
      });
      setEnqStudent('');
      setEnqParent('');
      setEnqPhone('');
      setEnqCourse('');
      setEnqNotes('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Admissions enquiry logged.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to log enquiry.' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateParentLink = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const student = data.students.find((s) => s.id === linkStudentId);
      const parentMember = parentMembers.find((p) => p.uid === linkParentUid);
      if (!student || !parentMember) {
        throw new Error('Select both a student and an active Parent workspace member.');
      }
      await createVerifiedParentLink(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          student,
          parentMember,
          relationship,
          dpdpConsentCaptured,
          dpdpConsentMethod,
          scope: linkScopes,
        },
      );
      setDpdpConsentCaptured(false);
      setShowDrawer(false);
      await onChanged();
      setFeedback({
        type: 'ok',
        text: `Verified ${relationship} link created and student access synced.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to link parent.' });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokingLink) return;
    setBusy(true);
    setFeedback(null);
    try {
      await revokeParentLinkRecord(
        data.institute.id,
        revokingLink,
        { uid: actorUid, name: actorName, role: roleName },
        revokeReason,
      );
      setRevokingLink(null);
      setRevokeReason('');
      await onChanged();
      setFeedback({
        type: 'ok',
        text: 'Parent access immediately revoked and logged in audit trail.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to revoke link.' });
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const student = data.students.find((s) => s.id === (corrStudentId || data.students[0]?.id));
      if (!student) throw new Error('No linked student selected.');
      await submitProfileCorrectionRequest(
        data.institute.id,
        { uid: actorUid, name: actorName },
        {
          student,
          fieldLabel: corrField,
          proposedValue: corrValue,
          reason: corrReason,
        },
      );
      setCorrValue('');
      setCorrReason('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Profile correction request submitted for staff review.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to submit request.' });
    } finally {
      setBusy(false);
    }
  };

  const filteredStudents = data.students.filter((s) => {
    const q = searchFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.studentCode.toLowerCase().includes(q) ||
      s.batchNames.join(' ').toLowerCase().includes(q)
    );
  });

  const primaryCtaLabel =
    mode === 'parents'
      ? showDrawer
        ? 'Close Form'
        : 'Link Parent'
      : !isStaff
        ? showDrawer
          ? 'Close Form'
          : 'Request Update'
        : studentTab === 'enquiries'
          ? showDrawer
            ? 'Close Form'
            : 'Log Enquiry'
          : showDrawer
            ? 'Close Form'
            : 'Add Student';

  const canShowPrimaryCta =
    mode === 'parents'
      ? isStaff && canManageParentLinks
      : !isStaff
        ? data.students.length > 0
        : canWriteStudents && studentTab !== 'corrections';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
        <div>
          <h1 className="font-serif text-2xl text-[#0E324D] dark:text-white">
            {mode === 'parents'
              ? 'Guardian Links'
              : isStaff
                ? 'Students & Admissions'
                : 'Linked Children'}
          </h1>
          <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
            {mode === 'parents'
              ? 'Link verified parent accounts to students with consent and scope control.'
              : isStaff
                ? 'Manage enrolled students, enquiries, and profile update requests.'
                : 'View your linked children and submit update requests for staff review.'}
          </p>
        </div>

        {canShowPrimaryCta && (
          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showDrawer ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Plus className="h-4 w-4" aria-hidden="true" />
            )}
            {primaryCtaLabel}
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

      {mode === 'students' && (
        <div className="space-y-5">
          {isStaff && (
            <div className="inline-flex rounded-lg border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#171717]">
              {(
                [
                  { id: 'roster', label: `Roster (${data.students.length})` },
                  { id: 'enquiries', label: `Enquiries (${data.enquiries.length})` },
                  { id: 'corrections', label: `Corrections (${data.profileCorrections.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setStudentTab(t.id);
                    setShowDrawer(false);
                  }}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                    studentTab === t.id
                      ? 'bg-[#204E72] text-white'
                      : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* Toggleable Creation / Request Panels */}
          {showDrawer && isStaff && canWriteStudents && studentTab === 'roster' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Enroll New Student
              </h2>
              <form onSubmit={(e) => void handleCreateStudent(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="stu-code" className="block text-xs font-medium">
                    Student Code *
                  </label>
                  <input
                    id="stu-code"
                    type="text"
                    required
                    maxLength={40}
                    value={studentCode}
                    onChange={(e) => setStudentCode(e.target.value.toUpperCase())}
                    placeholder="STU-2026-01"
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs uppercase focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="stu-batch" className="block text-xs font-medium">
                    Assign Batch
                  </label>
                  <select
                    id="stu-batch"
                    value={selectedBatchId}
                    onChange={(e) => setSelectedBatchId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="">No batch yet</option>
                    {data.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.subject})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="stu-name" className="block text-xs font-medium">
                    Full Name *
                  </label>
                  <input
                    id="stu-name"
                    type="text"
                    required
                    maxLength={120}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Student full name"
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="stu-gname" className="block text-xs font-medium">
                    Primary Guardian Name
                  </label>
                  <input
                    id="stu-gname"
                    type="text"
                    maxLength={120}
                    value={guardianName}
                    onChange={(e) => setGuardianName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="stu-gcontact" className="block text-xs font-medium">
                    Guardian Phone / Email
                  </label>
                  <input
                    id="stu-gcontact"
                    type="text"
                    maxLength={200}
                    value={guardianContact}
                    onChange={(e) => setGuardianContact(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="stu-notes" className="block text-xs font-medium">
                    Operational Notes
                  </label>
                  <input
                    id="stu-notes"
                    type="text"
                    maxLength={500}
                    value={studentNotes}
                    onChange={(e) => setStudentNotes(e.target.value)}
                    placeholder="Optional short notes"
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D] disabled:opacity-50"
                  >
                    {busy ? 'Saving...' : 'Save Student Profile'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {showDrawer && isStaff && canWriteStudents && studentTab === 'enquiries' && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Log Admissions Enquiry
              </h2>
              <form onSubmit={(e) => void handleCreateEnquiry(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  placeholder="Prospective Student Name *"
                  value={enqStudent}
                  onChange={(e) => setEnqStudent(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  placeholder="Parent / Guardian *"
                  value={enqParent}
                  onChange={(e) => setEnqParent(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="tel"
                  required
                  placeholder="Phone *"
                  value={enqPhone}
                  onChange={(e) => setEnqPhone(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  placeholder="Interested Course / Class *"
                  value={enqCourse}
                  onChange={(e) => setEnqCourse(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  placeholder="Follow-up notes"
                  value={enqNotes}
                  onChange={(e) => setEnqNotes(e.target.value)}
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111] sm:col-span-2"
                />
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
                  >
                    {busy ? 'Saving...' : 'Save Enquiry'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {showDrawer && !isStaff && data.students.length > 0 && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Request Profile Update
              </h2>
              <form onSubmit={(e) => void handleSubmitCorrection(e)} className="mt-4 grid gap-3 sm:grid-cols-4">
                <select
                  value={corrStudentId || data.students[0]?.id}
                  onChange={(e) => setCorrStudentId(e.target.value)}
                  aria-label="Select linked child"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                >
                  {data.students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={corrField}
                  onChange={(e) => setCorrField(e.target.value)}
                  placeholder="Field (e.g. Phone)"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  value={corrValue}
                  onChange={(e) => setCorrValue(e.target.value)}
                  placeholder="Corrected value"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <input
                  type="text"
                  required
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Reason for update"
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
                <div className="sm:col-span-4">
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
                  >
                    Submit Correction Request
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Roster Tab (or Parent view) */}
          {(!isStaff || studentTab === 'roster') && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3 dark:border-neutral-800">
                <h2 className="text-sm font-semibold">
                  {isStaff ? `Student Roster (${filteredStudents.length})` : `Linked Children (${filteredStudents.length})`}
                </h2>
                <input
                  type="search"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filter by name, code, or batch"
                  aria-label="Filter students"
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs focus:border-[#204E72] focus:outline-none dark:border-neutral-700 dark:bg-[#111111] sm:w-56"
                />
              </div>

              {filteredStudents.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  {isStaff
                    ? 'No students enrolled yet. Click Add Student above to enroll your first student.'
                    : 'No verified linked children found for your account in this institute yet.'}
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2.5 pr-3 font-medium">Code</th>
                        <th className="py-2.5 pr-3 font-medium">Student Name</th>
                        <th className="py-2.5 pr-3 font-medium">Batches</th>
                        <th className="py-2.5 pr-3 font-medium">Guardian</th>
                        <th className="py-2.5 font-medium text-right">Linked Parents</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {filteredStudents.map((stu: Student) => (
                        <tr key={stu.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                          <td className="py-3 pr-3 font-mono font-medium text-[#204E72] dark:text-[#B3CCE0]">
                            {stu.studentCode}
                          </td>
                          <td className="py-3 pr-3 font-medium text-neutral-900 dark:text-neutral-100">
                            {stu.fullName}
                          </td>
                          <td className="py-3 pr-3 text-neutral-600 dark:text-neutral-300">
                            {stu.batchNames.length > 0 ? stu.batchNames.join(', ') : 'Unassigned'}
                          </td>
                          <td className="py-3 pr-3 text-neutral-600 dark:text-neutral-300">
                            {stu.guardianName || '—'}
                          </td>
                          <td className="py-3 text-right font-mono tabular-nums text-neutral-600 dark:text-neutral-300">
                            {stu.linkedParentUids.length}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Enquiries Tab */}
          {isStaff && studentTab === 'enquiries' && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Admissions Enquiries ({data.enquiries.length})
              </h2>
              {data.enquiries.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No enquiries recorded yet. Click Log Enquiry above to add one.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.enquiries.map((enq: Enquiry) => (
                    <div key={enq.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-xs font-semibold">
                          {enq.studentName} · Guardian: {enq.parentName}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          {enq.phone} · Course: {enq.interestedCourse}
                        </p>
                      </div>
                      {canWriteStudents && (
                        <select
                          aria-label={`Update enquiry status for ${enq.studentName}`}
                          value={enq.status}
                          onChange={(e) => {
                            void updateEnquiryStatus(
                              data.institute.id,
                              enq.id,
                              e.target.value as Enquiry['status'],
                            ).then(onChanged);
                          }}
                          className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                        >
                          <option value="new">New</option>
                          <option value="contacted">Contacted</option>
                          <option value="enrolled">Enrolled</option>
                          <option value="closed">Closed</option>
                        </select>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Corrections Tab (Staff) or Submitted Corrections (Parent) */}
          {((isStaff && studentTab === 'corrections') || (!isStaff && data.profileCorrections.length > 0)) && (
            <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold">
                Profile Correction Requests ({data.profileCorrections.length})
              </h2>
              {data.profileCorrections.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No profile correction requests pending.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                  {data.profileCorrections.map((req) => (
                    <div key={req.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-xs font-semibold">
                          {req.studentName} · {req.fieldLabel} → {req.proposedValue}
                        </p>
                        <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                          Reason: {req.reason} · Status: {req.status}
                        </p>
                      </div>
                      {isStaff && canWriteStudents && req.status === 'pending' && (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              void reviewProfileCorrectionRequest(
                                data.institute.id,
                                req,
                                { uid: actorUid, name: actorName, role: roleName },
                                'approved',
                              ).then(onChanged);
                            }}
                            className="rounded-lg bg-[#3F6038] px-3 py-1.5 text-xs font-medium text-white"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void reviewProfileCorrectionRequest(
                                data.institute.id,
                                req,
                                { uid: actorUid, name: actorName, role: roleName },
                                'rejected',
                              ).then(onChanged);
                            }}
                            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium dark:border-neutral-700"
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
          )}
        </div>
      )}

      {mode === 'parents' && (
        <div className="space-y-5">
          {showDrawer && isStaff && canManageParentLinks && (
            <section className="rounded-xl border border-[#204E72]/30 bg-white p-5 dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="text-sm font-semibold text-[#0E324D] dark:text-white">
                Verify & Link Parent to Student
              </h2>
              <form onSubmit={(e) => void handleCreateParentLink(e)} className="mt-4 space-y-3.5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label htmlFor="lnk-student" className="block text-xs font-medium">
                      Student *
                    </label>
                    <select
                      id="lnk-student"
                      required
                      value={linkStudentId}
                      onChange={(e) => setLinkStudentId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    >
                      <option value="">Select student...</option>
                      {data.students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({s.studentCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="lnk-parent" className="block text-xs font-medium">
                      Parent Account *
                    </label>
                    <select
                      id="lnk-parent"
                      required
                      value={linkParentUid}
                      onChange={(e) => setLinkParentUid(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    >
                      <option value="">Select active parent...</option>
                      {parentMembers.map((p) => (
                        <option key={p.uid} value={p.uid}>
                          {p.displayName} ({p.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="lnk-rel" className="block text-xs font-medium">
                      Relationship *
                    </label>
                    <select
                      id="lnk-rel"
                      value={relationship}
                      onChange={(e) =>
                        setRelationship(e.target.value as 'mother' | 'father' | 'guardian')
                      }
                      className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    >
                      <option value="mother">Mother</option>
                      <option value="father">Father</option>
                      <option value="guardian">Legal Guardian</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium">Permitted Visibility Scope</span>
                  <div className="mt-2 flex flex-wrap gap-3">
                    {ALL_PARENT_SCOPES.map((sc) => (
                      <label key={sc.id} className="flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={linkScopes.includes(sc.id)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setLinkScopes((prev) => [...prev, sc.id]);
                            } else {
                              setLinkScopes((prev) => prev.filter((item) => item !== sc.id));
                            }
                          }}
                        />
                        <span>{sc.label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="lnk-method" className="block text-xs font-medium">
                    Guardian Consent Method
                  </label>
                  <input
                    id="lnk-method"
                    type="text"
                    maxLength={120}
                    value={dpdpConsentMethod}
                    onChange={(e) => setDpdpConsentMethod(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <label className="flex items-start gap-2 rounded-lg border border-neutral-200 p-3 text-xs dark:border-neutral-800">
                  <input
                    type="checkbox"
                    checked={dpdpConsentCaptured}
                    onChange={(e) => setDpdpConsentCaptured(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    I confirm verifiable parent or guardian consent has been collected for this link.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0E324D] disabled:opacity-50"
                >
                  {busy ? 'Linking...' : 'Verify & Link Guardian'}
                </button>
              </form>
            </section>
          )}

          <section className="rounded-xl border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-[#171717]">
            <h2 className="text-sm font-semibold">
              Verified & Historical Guardian Links ({data.parentLinks.length})
            </h2>
            {data.parentLinks.length === 0 ? (
              <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                No guardian links recorded yet. Invite a Parent member under Institute settings, then click Link Parent above.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                {data.parentLinks.map((lnk) => (
                  <div key={lnk.id} className="flex flex-wrap items-start justify-between gap-3 py-3.5">
                    <div>
                      <p className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
                        {lnk.parentName} ({lnk.relationship}) → {lnk.studentName}{' '}
                        <span className="font-mono text-neutral-500">{lnk.studentCode}</span>
                      </p>
                      <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                        Status: <span className="font-medium">{lnk.verificationStatus}</span> · Consent:{' '}
                        {lnk.dpdpConsentCaptured ? 'Recorded' : 'Missing'} · Scope: {lnk.scope.join(', ')}
                      </p>
                      {lnk.revocationReason && (
                        <p className="mt-1 text-xs text-red-600 dark:text-red-400">
                          Revocation reason: {lnk.revocationReason}
                        </p>
                      )}
                    </div>

                    {isStaff && canManageParentLinks && lnk.verificationStatus === 'verified' && (
                      <button
                        type="button"
                        onClick={() => setRevokingLink(lnk)}
                        className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-300 dark:hover:bg-red-950/40"
                      >
                        Revoke Access
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {revokingLink && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#181818]">
            <h2 className="text-base font-semibold">Revoke Parent–Student Access</h2>
            <p className="mt-1.5 text-xs text-neutral-600 dark:text-neutral-300">
              Immediately revokes {revokingLink.parentName}&apos;s access to {revokingLink.studentName}&apos;s records.
            </p>
            <form onSubmit={(e) => void handleConfirmRevoke(e)} className="mt-4 space-y-3">
              <label htmlFor="revoke-reason" className="block text-xs font-medium">
                Audit Reason (minimum 3 characters) *
              </label>
              <input
                id="revoke-reason"
                type="text"
                required
                minLength={3}
                maxLength={240}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="e.g. Guardian custody update or parent request"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRevokingLink(null)}
                  className="rounded-lg border border-neutral-300 px-3.5 py-2 text-xs font-medium dark:border-neutral-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
                >
                  Confirm Revocation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
