'use client';

import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { EduManLogo } from './EduManLogo';
import { LegalModal, type LegalDocType } from './LegalModal';

export interface FooterScreenLink {
  label: string;
  onClick: () => void;
  active?: boolean;
}

interface EduManFooterProps {
  screenLinks: FooterScreenLink[];
  ctaLabel: string;
  onCtaClick: () => void;
}

export const EduManFooter: React.FC<EduManFooterProps> = ({
  screenLinks,
  ctaLabel,
  onCtaClick,
}) => {
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);

  return (
    <>
      <footer className="border-t border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#151515]">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-6 py-10 md:flex-row md:items-center md:justify-between">
          {/* App Name, Official Logo & Short Description */}
          <div className="max-w-sm">
            <div className="flex items-center gap-3">
              <EduManLogo size="sm" />
              <div>
                <p className="font-serif text-lg leading-none text-[#0E324D] dark:text-white">
                  EduMan.
                </p>
                <p className="mt-1 text-xs font-medium text-[#3F6038] dark:text-[#B0C9AB]">
                  Manage Every Student
                </p>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              Clean, secure institute management for student records, attendance, fee ledgers,
              exams, and parent updates.
            </p>
          </div>

          {/* Screen Links + Legals */}
          <div className="flex flex-wrap gap-10 text-xs">
            <div>
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">Screens</p>
              <ul className="mt-2.5 space-y-2">
                {screenLinks.map((link) => (
                  <li key={link.label}>
                    <button
                      type="button"
                      onClick={link.onClick}
                      className={`text-left transition hover:underline ${
                        link.active
                          ? 'font-semibold text-[#204E72] dark:text-[#B3CCE0]'
                          : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100'
                      }`}
                    >
                      {link.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <p className="font-semibold text-neutral-900 dark:text-neutral-100">Legal</p>
              <ul className="mt-2.5 space-y-2">
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalDoc('privacy')}
                    className="text-left text-neutral-600 transition hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    Privacy Policy
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setLegalDoc('terms')}
                    className="text-left text-neutral-600 transition hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-100"
                  >
                    Terms of Use
                  </button>
                </li>
              </ul>
            </div>
          </div>

          {/* Bold Footer CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={onCtaClick}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-lg bg-[#204E72] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0E324D]"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  );
};
