'use client';

import React, { useState } from 'react';
import { Download, Plus, Printer, X } from 'lucide-react';
import {
  createExamRecord,
  createFeeLedgerRecord,
  publishExamResults,
  recordExternalFeePayment,
  saveExamMarksBatch,
  type WorkspaceDataset,
} from '@/src/lib/eduman-service';
import { hasPermission, isStaffRole } from '@/src/lib/rbac';
import type {
  Exam,
  ExternalPaymentMethod,
  FeeEntryType,
  FeeLedger,
  FeePayment,
  UserMembership,
} from '@/src/lib/types';
import { paiseToInr } from '@/src/lib/validation';

interface FeesExamsProps {
  mode: 'fees' | 'exams';
  data: WorkspaceDataset;
  membership: UserMembership | null;
  isSuperAdmin: boolean;
  actorUid: string;
  actorName: string;
  onChanged: () => Promise<void>;
}

export const FeesAndExamsView: React.FC<FeesExamsProps> = ({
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
  const canCollectFees = hasPermission(roleSource, 'fees.collect', isSuperAdmin);
  const canCorrectFees = hasPermission(roleSource, 'fees.correct_void', isSuperAdmin);
  const canManageExams = hasPermission(roleSource, 'exams.manage', isSuperAdmin);
  const canPublishExams = hasPermission(roleSource, 'exams.publish', isSuperAdmin);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [feeTab, setFeeTab] = useState<'ledgers' | 'receipts'>('ledgers');
  const [showDrawer, setShowDrawer] = useState(false);

  // Fee ledger form
  const [feeStudentId, setFeeStudentId] = useState('');
  const [feeBatchId, setFeeBatchId] = useState('');
  const [feeTitle, setFeeTitle] = useState('Monthly Tuition Fee');
  const [baseRupees, setBaseRupees] = useState('2500');
  const [discountRupees, setDiscountRupees] = useState('0');
  const [scholarshipRupees, setScholarshipRupees] = useState('0');
  const [fineRupees, setFineRupees] = useState('0');
  const [dueDate, setDueDate] = useState(new Date().toISOString().slice(0, 10));

  // Payment modal state
  const [activeLedger, setActiveLedger] = useState<FeeLedger | null>(null);
  const [payRupees, setPayRupees] = useState('');
  const [payMethod, setPayMethod] = useState<ExternalPaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [payType, setPayType] = useState<FeeEntryType>('payment');
  const [payReason, setPayReason] = useState('');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiptModal, setReceiptModal] = useState<FeePayment | null>(null);

  // Exam form & marks entry
  const [examTitle, setExamTitle] = useState('');
  const [examBatchId, setExamBatchId] = useState(data.batches[0]?.id ?? '');
  const [examSubject, setExamSubject] = useState('');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [maxMarks, setMaxMarks] = useState(100);
  const [passMarks, setPassMarks] = useState(35);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [marksDraft, setMarksDraft] = useState<Record<string, number>>({});

  const handleCreateLedger = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const student = data.students.find((s) => s.id === feeStudentId);
      if (!student) throw new Error('Select a student first.');
      const batch = data.batches.find((b) => b.id === feeBatchId) ?? null;
      await createFeeLedgerRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          student,
          batch,
          feeTitle,
          baseRupees,
          discountRupees,
          scholarshipRupees,
          fineRupees,
          dueDate,
        },
      );
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Fee ledger entry created.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create fee ledger.' });
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeLedger) return;
    setBusy(true);
    setFeedback(null);
    try {
      await recordExternalFeePayment(
        data.institute.id,
        activeLedger,
        { uid: actorUid, name: actorName, role: roleName },
        {
          amountRupees: payRupees,
          method: payMethod,
          externalRef: payRef,
          entryType: payType,
          reason: payReason,
          paidDate: payDate,
        },
      );
      setActiveLedger(null);
      setPayRupees('');
      setPayRef('');
      setPayReason('');
      await onChanged();
      setFeedback({
        type: 'ok',
        text: 'Payment entry recorded and receipt generated.',
      });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to record entry.' });
    } finally {
      setBusy(false);
    }
  };

  const downloadReceiptTxt = (p: FeePayment) => {
    const lines = [
      `${data.institute.name} (${data.institute.orgCode})`,
      `Official External Fee Receipt`,
      `----------------------------------------`,
      `Receipt No : ${p.receiptNumber}`,
      `Date       : ${p.paidDate}`,
      `Student    : ${p.studentName} (${p.studentCode})`,
      `Entry Type : ${p.entryType.toUpperCase()}`,
      `Method     : ${p.method.toUpperCase()}`,
      `Ref / Note : ${p.externalRef || 'N/A'}`,
      `Amount     : ${paiseToInr(p.amountPaise)}`,
      `Recorded By: ${p.recordedByName}`,
      p.reason ? `Reason     : ${p.reason}` : '',
      `----------------------------------------`,
      `Note: Payment collected externally outside EduMan.`,
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.receiptNumber}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const batch = data.batches.find((b) => b.id === examBatchId);
      if (!batch) throw new Error('Select a batch first.');
      await createExamRecord(
        data.institute.id,
        { uid: actorUid, name: actorName, role: roleName },
        {
          title: examTitle,
          batch,
          subject: examSubject || batch.subject,
          examDate,
          maxMarks: Number(maxMarks),
          passMarks: Number(passMarks),
        },
      );
      setExamTitle('');
      setShowDrawer(false);
      await onChanged();
      setFeedback({ type: 'ok', text: 'Exam created in draft state.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to create exam.' });
    } finally {
      setBusy(false);
    }
  };

  const openMarksEditor = (exam: Exam) => {
    setSelectedExam(exam);
    const initial: Record<string, number> = {};
    const studentsInBatch = data.students.filter((s) => s.batchIds.includes(exam.batchId));
    for (const s of studentsInBatch) {
      const ex = data.examMarks.find((m) => m.examId === exam.id && m.studentId === s.id);
      initial[s.id] = ex?.marksObtained ?? 0;
    }
    setMarksDraft(initial);
  };

  const handleSaveMarks = async () => {
    if (!selectedExam) return;
    setBusy(true);
    setFeedback(null);
    try {
      const studentsInBatch = data.students.filter((s) => s.batchIds.includes(selectedExam.batchId));
      await saveExamMarksBatch(
        data.institute.id,
        selectedExam,
        studentsInBatch.map((s) => ({
          student: s,
          marksObtained: Number(marksDraft[s.id] ?? 0),
        })),
        data.examMarks,
        { uid: actorUid, name: actorName, role: roleName },
      );
      await onChanged();
      setFeedback({ type: 'ok', text: 'Exam marks saved.' });
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Unable to save marks.' });
    } finally {
      setBusy(false);
    }
  };

  const showPrimaryCta =
    mode === 'fees'
      ? isStaff && canCollectFees && feeTab === 'ledgers'
      : isStaff && canManageExams;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-[0.75rem] border-b border-neutral-200 pb-[0.875rem] dark:border-neutral-800">
        <h1 className="eduman-page-title font-serif text-[#0E324D] dark:text-white">
          {mode === 'fees' ? 'Fees & receipts' : 'Exams & results'}
        </h1>

        {showPrimaryCta && (
          <button
            type="button"
            onClick={() => setShowDrawer((v) => !v)}
            className="inline-flex min-h-[2.5rem] items-center gap-[0.375rem] rounded-lg bg-[#204E72] px-[1rem] py-[0.5rem] text-xs font-semibold text-white hover:bg-[#0E324D]"
          >
            {showDrawer ? (
              <X className="h-[1rem] w-[1rem]" aria-hidden="true" />
            ) : (
              <Plus className="h-[1rem] w-[1rem]" aria-hidden="true" />
            )}
            {showDrawer
              ? 'Close'
              : mode === 'fees'
                ? 'Assign fee'
                : 'New exam'}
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

      {mode === 'fees' && (
        <div className="space-y-5">
          <div className="inline-flex flex-wrap gap-[0.25rem] rounded-lg border border-neutral-200 bg-white p-[0.25rem] dark:border-neutral-800 dark:bg-[#171717]">
            <button
              type="button"
              onClick={() => {
                setFeeTab('ledgers');
                setShowDrawer(false);
              }}
              className={`rounded-md px-[0.875rem] py-[0.375rem] text-xs font-semibold transition ${
                feeTab === 'ledgers'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Ledgers ({data.feeLedgers.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setFeeTab('receipts');
                setShowDrawer(false);
              }}
              className={`rounded-md px-[0.875rem] py-[0.375rem] text-xs font-semibold transition ${
                feeTab === 'receipts'
                  ? 'bg-[#204E72] text-white'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              Receipts ({data.feePayments.length})
            </button>
          </div>

          {showDrawer && isStaff && canCollectFees && feeTab === 'ledgers' && (
            <section className="eduman-card-pad rounded-xl border border-[#204E72]/30 bg-white dark:border-neutral-700 dark:bg-[#171717]">
              <h2 className="eduman-section-title font-semibold text-[#0E324D] dark:text-white">
                Assign fee
              </h2>
              <form onSubmit={(e) => void handleCreateLedger(e)} className="eduman-form-grid mt-[1rem]">
                <div>
                  <label htmlFor="fee-stu" className="block text-xs font-medium">
                    Student *
                  </label>
                  <select
                    id="fee-stu"
                    required
                    value={feeStudentId}
                    onChange={(e) => setFeeStudentId(e.target.value)}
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
                  <label htmlFor="fee-batch" className="block text-xs font-medium">
                    Batch (optional)
                  </label>
                  <select
                    id="fee-batch"
                    value={feeBatchId}
                    onChange={(e) => {
                      setFeeBatchId(e.target.value);
                      const b = data.batches.find((bat) => bat.id === e.target.value);
                      if (b && b.defaultFeePaise > 0) {
                        setBaseRupees(String(b.defaultFeePaise / 100));
                      }
                    }}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="">Custom / Individual fee</option>
                    {data.batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({paiseToInr(b.defaultFeePaise)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="fee-title" className="block text-xs font-medium">
                    Fee Description *
                  </label>
                  <input
                    id="fee-title"
                    type="text"
                    required
                    maxLength={140}
                    value={feeTitle}
                    onChange={(e) => setFeeTitle(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="fee-base" className="block text-xs font-medium">
                    Base (INR) *
                  </label>
                  <input
                    id="fee-base"
                    type="text"
                    required
                    value={baseRupees}
                    onChange={(e) => setBaseRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="fee-disc" className="block text-xs font-medium">
                    Discount (INR)
                  </label>
                  <input
                    id="fee-disc"
                    type="text"
                    value={discountRupees}
                    onChange={(e) => setDiscountRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="fee-schol" className="block text-xs font-medium">
                    Scholarship (INR)
                  </label>
                  <input
                    id="fee-schol"
                    type="text"
                    value={scholarshipRupees}
                    onChange={(e) => setScholarshipRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="fee-fine" className="block text-xs font-medium">
                    Fine (INR)
                  </label>
                  <input
                    id="fee-fine"
                    type="text"
                    value={fineRupees}
                    onChange={(e) => setFineRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div>
                  <label htmlFor="fee-due" className="block text-xs font-medium">
                    Due Date *
                  </label>
                  <input
                    id="fee-due"
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>

                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[2.375rem] rounded-lg bg-[#204E72] px-[1rem] py-[0.5rem] text-xs font-semibold text-white hover:bg-[#0E324D]"
                  >
                    Save ledger
                  </button>
                </div>
              </form>
            </section>
          )}

          {feeTab === 'ledgers' && (
            <section className="eduman-card-pad rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="eduman-section-title font-semibold">Fee ledgers ({data.feeLedgers.length})</h2>
              {data.feeLedgers.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No fee ledgers assigned yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2 pr-3 font-medium">Student</th>
                        <th className="py-2 pr-3 font-medium">Fee Item</th>
                        <th className="py-2 pr-3 font-medium text-right">Net</th>
                        <th className="py-2 pr-3 font-medium text-right">Paid</th>
                        <th className="py-2 pr-3 font-medium text-right">Balance</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        {isStaff && canCollectFees && <th className="py-2 text-right font-medium">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {data.feeLedgers.map((l) => (
                        <tr key={l.id}>
                          <td className="py-2.5 pr-3">
                            <p className="font-medium">{l.studentName}</p>
                            <p className="font-mono text-xs text-neutral-500 dark:text-neutral-400">{l.studentCode}</p>
                          </td>
                          <td className="py-2.5 pr-3">
                            <p>{l.feeTitle}</p>
                            <p className="text-xs text-neutral-500 dark:text-neutral-400">Due {l.dueDate}</p>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {paiseToInr(l.netAmountPaise)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-[#3F6038] dark:text-[#B0C9AB]">
                            {paiseToInr(l.paidAmountPaise)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold tabular-nums">
                            {paiseToInr(l.balancePaise)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="capitalize font-medium">{l.status}</span>
                            <span className="block text-xs text-neutral-500 dark:text-neutral-400">
                              {l.remindersPaused ? 'Reminders paused' : 'Active'}
                            </span>
                          </td>
                          {isStaff && canCollectFees && (
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveLedger(l);
                                  setPayType('payment');
                                  setPayRupees(String(Math.max(0, l.balancePaise / 100)));
                                }}
                                className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                              >
                                Record Entry
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {feeTab === 'receipts' && (
            <section className="eduman-card-pad rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="eduman-section-title font-semibold">
                Receipts ({data.feePayments.length})
              </h2>
              {data.feePayments.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No payment receipts recorded yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2 pr-3 font-medium">Receipt</th>
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Student</th>
                        <th className="py-2 pr-3 font-medium">Type & Method</th>
                        <th className="py-2 pr-3 font-medium text-right">Amount</th>
                        <th className="py-2 text-right font-medium">Receipt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {data.feePayments.map((p) => (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 font-mono text-[#204E72] dark:text-[#B3CCE0]">
                            {p.receiptNumber}
                          </td>
                          <td className="py-2.5 pr-3 font-mono tabular-nums">{p.paidDate}</td>
                          <td className="py-2.5 pr-3 font-medium">{p.studentName}</td>
                          <td className="py-2.5 pr-3 uppercase">
                            {p.entryType} · {p.method.replace('_', ' ')}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {paiseToInr(p.amountPaise)}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => setReceiptModal(p)}
                              className="text-xs font-medium text-[#204E72] hover:underline dark:text-[#B3CCE0]"
                            >
                              View / Print
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {mode === 'exams' && (
        <div className="space-y-5">
          {!isStaff ? (
            <section className="eduman-card-pad rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#171717]">
              <h2 className="eduman-section-title font-semibold">
                Published marks ({data.examMarks.length})
              </h2>
              {data.examMarks.length === 0 ? (
                <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                  No published exam results available for your linked children yet.
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-neutral-200 text-neutral-500 dark:border-neutral-800 dark:text-neutral-400">
                        <th className="py-2 pr-3 font-medium">Exam</th>
                        <th className="py-2 pr-3 font-medium">Student</th>
                        <th className="py-2 pr-3 font-medium text-right">Score</th>
                        <th className="py-2 font-medium text-right">Grade</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                      {data.examMarks.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2.5 pr-3 font-medium">{m.examTitle}</td>
                          <td className="py-2.5 pr-3">{m.studentName}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                            {m.marksObtained} / {m.maxMarks}
                          </td>
                          <td className="py-2.5 text-right font-mono font-semibold">{m.grade}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ) : (
            <>
              {showDrawer && canManageExams && (
                <section className="eduman-card-pad rounded-xl border border-[#204E72]/30 bg-white dark:border-neutral-700 dark:bg-[#171717]">
                  <h2 className="eduman-section-title font-semibold text-[#0E324D] dark:text-white">
                    New exam
                  </h2>
                  <form onSubmit={(e) => void handleCreateExam(e)} className="eduman-form-grid mt-[1rem]">
                    <input
                      type="text"
                      required
                      placeholder="Exam Title (e.g. Unit Test 1) *"
                      value={examTitle}
                      onChange={(e) => setExamTitle(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <select
                      required
                      value={examBatchId}
                      onChange={(e) => setExamBatchId(e.target.value)}
                      aria-label="Exam batch"
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    >
                      <option value="">Select batch...</option>
                      {data.batches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.subject})
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      placeholder="Subject (optional)"
                      value={examSubject}
                      onChange={(e) => setExamSubject(e.target.value)}
                      className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                    />
                    <div>
                      <label htmlFor="ex-date" className="block text-xs text-neutral-500 dark:text-neutral-400">
                        Date
                      </label>
                      <input
                        id="ex-date"
                        type="date"
                        required
                        value={examDate}
                        onChange={(e) => setExamDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      />
                    </div>
                    <div>
                      <label htmlFor="ex-max" className="block text-xs text-neutral-500 dark:text-neutral-400">
                        Max Marks
                      </label>
                      <input
                        id="ex-max"
                        type="number"
                        min={1}
                        value={maxMarks}
                        onChange={(e) => setMaxMarks(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      />
                    </div>
                    <div>
                      <label htmlFor="ex-pass" className="block text-xs text-neutral-500 dark:text-neutral-400">
                        Pass Marks
                      </label>
                      <input
                        id="ex-pass"
                        type="number"
                        min={0}
                        value={passMarks}
                        onChange={(e) => setPassMarks(Number(e.target.value))}
                        className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                      />
                    </div>
                    <div className="col-span-full">
                      <button
                        type="submit"
                        disabled={busy}
                        className="min-h-[2.5rem] rounded-lg bg-[#204E72] px-[1.25rem] py-[0.5rem] text-xs font-semibold text-white hover:bg-[#0E324D]"
                      >
                        Save draft
                      </button>
                    </div>
                  </form>
                </section>
              )}

              <section className="eduman-card-pad rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#171717]">
                <h2 className="eduman-section-title font-semibold">Exams ({data.exams.length})</h2>
                {data.exams.length === 0 ? (
                  <p className="py-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
                    No exams yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-neutral-100 dark:divide-neutral-800">
                    {data.exams.map((ex) => (
                      <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div>
                          <p className="text-xs font-semibold">
                            {ex.title} · {ex.batchName}
                          </p>
                          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            <span className="font-mono">{ex.examDate}</span> · {ex.subject} · Max{' '}
                            {ex.maxMarks} (Pass {ex.passMarks}) ·{' '}
                            <span className="font-medium">
                              {ex.published ? 'Published to Parents' : 'Unpublished Draft'}
                            </span>
                          </p>
                        </div>
                        <div className="flex gap-2">
                          {canManageExams && (
                            <button
                              type="button"
                              onClick={() => openMarksEditor(ex)}
                              className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-medium hover:bg-neutral-50 dark:border-neutral-700 dark:hover:bg-neutral-800"
                            >
                              Enter Marks
                            </button>
                          )}
                          {canPublishExams && !ex.published && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                void publishExamResults(
                                  data.institute.id,
                                  ex,
                                  data.examMarks,
                                  { uid: actorUid, name: actorName, role: roleName },
                                ).then(onChanged);
                              }}
                              className="rounded-lg bg-[#3F6038] px-3 py-1.5 text-xs font-semibold text-white"
                            >
                              Publish Results
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {selectedExam && (
                  <div className="mt-6 border-t border-neutral-200 pt-5 dark:border-neutral-800">
                    <h3 className="eduman-section-title font-semibold">
                      Marks — {selectedExam.title} (Max {selectedExam.maxMarks})
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {data.students
                        .filter((s) => s.batchIds.includes(selectedExam.batchId))
                        .map((s) => (
                          <div key={s.id} className="flex flex-wrap items-center justify-between gap-[0.75rem] text-xs">
                            <span>
                              {s.fullName} (<span className="font-mono">{s.studentCode}</span>)
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={selectedExam.maxMarks}
                              value={marksDraft[s.id] ?? 0}
                              onChange={(e) =>
                                setMarksDraft((prev) => ({
                                  ...prev,
                                  [s.id]: Number(e.target.value),
                                }))
                              }
                              className="w-[6rem] rounded-lg border border-neutral-300 bg-white px-[0.625rem] py-[0.375rem] text-right font-mono dark:border-neutral-700 dark:bg-[#111111]"
                            />
                          </div>
                        ))}
                    </div>
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveMarks()}
                        className="rounded-lg bg-[#204E72] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E324D]"
                      >
                        Save Marks Draft
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedExam(null)}
                        className="rounded-lg border border-neutral-300 px-3 py-2 text-xs dark:border-neutral-700"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* Payment Entry Modal */}
      {activeLedger && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-[1rem]"
        >
          <div className="eduman-card-pad max-h-[85dvh] w-full max-w-[28rem] overflow-y-auto rounded-xl border border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#181818]">
            <div className="flex items-start justify-between gap-[0.75rem]">
              <div>
                <h2 className="text-base font-semibold">Record payment</h2>
                <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                  {activeLedger.studentName} · {activeLedger.feeTitle} · Balance{' '}
                  {paiseToInr(activeLedger.balancePaise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveLedger(null)}
                aria-label="Close payment modal"
                className="p-1 text-neutral-500"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRecordPayment(e)} className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pay-type" className="block text-xs font-medium">
                    Entry Type
                  </label>
                  <select
                    id="pay-type"
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as FeeEntryType)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="payment">Payment Received</option>
                    {canCorrectFees && (
                      <>
                        <option value="correction">Correction (-)</option>
                        <option value="void">Void (-)</option>
                        <option value="refund">Refund (-)</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label htmlFor="pay-method" className="block text-xs font-medium">
                    Payment Method
                  </label>
                  <select
                    id="pay-method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as ExternalPaymentMethod)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI (External)</option>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="cheque">Cheque</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pay-amt" className="block text-xs font-medium">
                    Amount (INR) *
                  </label>
                  <input
                    id="pay-amt"
                    type="text"
                    required
                    value={payRupees}
                    onChange={(e) => setPayRupees(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
                <div>
                  <label htmlFor="pay-date" className="block text-xs font-medium">
                    Date *
                  </label>
                  <input
                    id="pay-date"
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-mono text-xs dark:border-neutral-700 dark:bg-[#111111]"
                  />
                </div>
              </div>

              <input
                type="text"
                placeholder="UPI Ref / Cheque No / Cash Voucher"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
              />

              {payType !== 'payment' && (
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Required audit reason *"
                  value={payReason}
                  onChange={(e) => setPayReason(e.target.value)}
                  className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs dark:border-neutral-700 dark:bg-[#111111]"
                />
              )}

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[2.5rem] rounded-lg bg-[#204E72] px-[1rem] py-[0.5rem] text-xs font-semibold text-white hover:bg-[#0E324D]"
              >
                {busy ? 'Saving...' : 'Save & generate receipt'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-[1rem]"
        >
          <div className="eduman-card-pad max-h-[85dvh] w-full max-w-[28rem] overflow-y-auto rounded-xl border border-neutral-200 bg-white text-neutral-900 dark:border-neutral-800 dark:bg-[#181818] dark:text-neutral-100">
            <div className="flex items-start justify-between gap-[0.75rem] border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <div>
                <h2 className="font-serif text-xl text-[#0E324D] dark:text-white">
                  {data.institute.name}
                </h2>
                <p className="text-xs text-neutral-500 dark:text-neutral-400">
                  <span className="font-mono">{data.institute.orgCode}</span> · Receipt
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceiptModal(null)}
                aria-label="Close receipt"
                className="p-1 text-neutral-500 print:hidden"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Receipt Number</dt>
                <dd className="font-mono font-semibold">{receiptModal.receiptNumber}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Student</dt>
                <dd className="font-medium">
                  {receiptModal.studentName} ({receiptModal.studentCode})
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Payment Date</dt>
                <dd className="font-mono tabular-nums">{receiptModal.paidDate}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Method & Entry</dt>
                <dd className="uppercase">
                  {receiptModal.method.replace('_', ' ')} · {receiptModal.entryType}
                </dd>
              </div>
              {receiptModal.externalRef && (
                <div className="flex justify-between">
                  <dt className="text-neutral-500">External Ref</dt>
                  <dd className="font-mono">{receiptModal.externalRef}</dd>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-200 pt-2 text-sm font-bold dark:border-neutral-800">
                <dt>Amount</dt>
                <dd className="font-mono tabular-nums">{paiseToInr(receiptModal.amountPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Recorded By</dt>
                <dd>{receiptModal.recordedByName}</dd>
              </div>
            </dl>

            <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400">
              Recorded externally outside EduMan. EduMan does not process or hold funds.
            </p>

            <div className="mt-5 flex justify-end gap-2 print:hidden">
              <button
                type="button"
                onClick={() => downloadReceiptTxt(receiptModal)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-2 text-xs font-medium dark:border-neutral-700"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Receipt
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#204E72] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
