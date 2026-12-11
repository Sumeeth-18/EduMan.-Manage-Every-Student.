'use client';

import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { usePWAInstall } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="inline-flex min-h-[2.5rem] shrink-0 items-center gap-[0.5em] rounded-lg border border-[#204E72]/30 bg-[#B3CCE0]/25 px-[0.75em] py-[0.5em] text-xs font-medium text-[#0E324D] transition hover:bg-[#B3CCE0]/40 dark:border-[#B3CCE0]/30 dark:bg-[#204E72]/30 dark:text-[#B3CCE0]"
      >
        <Download className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
        <span>{compact ? 'Install' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[2.5rem] shrink-0 items-center gap-[0.5em] rounded-lg border border-neutral-300 px-[0.75em] py-[0.5em] text-xs font-medium text-neutral-700 transition hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
        >
          <Smartphone className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          >
            <div className="max-h-[85dvh] w-full max-w-[24rem] overflow-y-auto rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#191919]">
              <div className="flex items-start justify-between gap-4">
                <h2 id="ios-install-title" className="eduman-section-title font-semibold text-neutral-900 dark:text-neutral-100">
                  Install EduMan.
                </h2>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close installation guide"
                  className="inline-flex h-[2.25rem] w-[2.25rem] shrink-0 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                >
                  <X className="h-[1rem] w-[1rem]" aria-hidden="true" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-neutral-700 dark:text-neutral-300">
                <li>1. Tap Share in Safari.</li>
                <li>2. Select Add to Home Screen.</li>
                <li>3. Confirm to launch EduMan.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[2.5rem] w-full rounded-lg bg-[#204E72] px-[1em] py-[0.6em] text-sm font-medium text-white hover:bg-[#0E324D]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex max-w-[calc(100dvw-2rem)] items-center gap-[0.5em] rounded-lg border border-amber-700/40 bg-amber-900 px-[0.875em] py-[0.5em] text-xs font-medium text-amber-50 shadow-sm"
    >
      <WifiOff className="h-[1em] w-[1em] shrink-0" aria-hidden="true" />
      <span>Offline — Reconnect to sync changes.</span>
    </div>
  );
};
