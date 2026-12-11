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
        <div className="mx-auto flex max-w-[72rem] flex-col gap-8 px-[var(--space-page-x)] py-[clamp(1.75rem,3.5dvh,2.5rem)] md:flex-row md:items-center md:justify-between">
          {/* App Name, Symbol & Short Description */}
          <div className="max-w-[24rem]">
            <div className="flex items-center gap-3">
              <EduManLogo size="sm" />
              <p className="font-serif text-lg leading-none text-[#0E324D] dark:text-white">
                EduMan.
              </p>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              Calm institute management for students, attendance, fees, exams, and parent updates.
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
              className="inline-flex min-h-[2.75rem] items-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1.25em] py-[0.625em] text-sm font-semibold text-white transition hover:bg-[#0E324D]"
            >
              <span>{ctaLabel}</span>
              <ArrowRight className="h-[1em] w-[1em]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </footer>

      <LegalModal docType={legalDoc} onClose={() => setLegalDoc(null)} />
    </>
  );
};
