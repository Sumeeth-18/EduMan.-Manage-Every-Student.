'use client';

import React from 'react';
import { X } from 'lucide-react';

export type LegalDocType = 'privacy' | 'terms';

interface LegalModalProps {
  docType: LegalDocType | null;
  onClose: () => void;
}

export const LegalModal: React.FC<LegalModalProps> = ({ docType, onClose }) => {
  if (!docType) return null;

  const isPrivacy = docType === 'privacy';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="legal-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#171717]">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <div>
            <h2
              id="legal-modal-title"
              className="font-serif text-2xl text-[#0E324D] dark:text-white"
            >
              {isPrivacy ? 'Privacy Policy' : 'Terms of Use'}
            </h2>
            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
              EduMan. — Manage Every Student
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close legal document"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 text-neutral-600 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-300 dark:hover:bg-neutral-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isPrivacy ? (
          <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
            <p>
              <strong>1. Minimum Necessary Data:</strong> EduMan stores only the academic,
              attendance, fee ledger, and verified guardian contact details required by your
              institute to operate daily learning workflows.
            </p>
            <p>
              <strong>2. Strict Institute Isolation:</strong> Every institute workspace is isolated
              by organisation ID. Staff access only their assigned functions, and parents view
              only verified linked children.
            </p>
            <p>
              <strong>3. Guardian Consent & Child Protection:</strong> Students do not use separate
              public accounts or open directories. Parent linking requires authorised staff
              verification and recorded guardian consent, and can be revoked at any time.
            </p>
            <p>
              <strong>4. Responsible AI & Data Rights:</strong> Student records are never used to
              train external AI models. You can review, request corrections to, or delete your
              personal account profile from Privacy & Account inside your workspace.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3.5 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
            <p>
              <strong>1. Workspace Responsibility:</strong> Institute Owners and authorised
              Administrators manage their workspace members, permissions, and parent invitations,
              and are responsible for accurate student and guardian records.
            </p>
            <p>
              <strong>2. Teacher & Staff Accountability:</strong> Attendance registers require
              explicit teacher review before finalisation. Published exam results and official
              announcements require authorised staff approval.
            </p>
            <p>
              <strong>3. External Fee Recording Only:</strong> EduMan helps institutes track fee
              structures, instalments, balances, and downloadable receipts for payments collected
              externally (such as cash, UPI, or bank transfer). EduMan does not hold or process
              funds.
            </p>
            <p>
              <strong>4. Acceptable Use:</strong> Users must protect their credentials, respect
              institute data boundaries, and refrain from sharing student information with
              unauthorised third parties.
            </p>
          </div>
        )}

        <div className="mt-6 flex justify-end border-t border-neutral-200 pt-4 dark:border-neutral-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg bg-[#204E72] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#0E324D]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
