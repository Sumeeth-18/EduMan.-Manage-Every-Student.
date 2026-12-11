'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { firebaseConfig } from '@/src/lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
  isPermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isQuotaError: false,
      isPermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error.message || 'An unexpected error occurred.';
    let display = raw;
    let isQuotaError = raw.includes('Quota exceeded') || raw.includes('Free daily');
    let isPermissionError = raw.includes('Missing or insufficient permissions');

    try {
      const parsed = JSON.parse(raw) as { error?: string; operationType?: string; path?: string };
      if (parsed && typeof parsed.error === 'string') {
        display = `${parsed.error}${parsed.path ? ` (${parsed.operationType} on ${parsed.path})` : ''}`;
        isQuotaError = isQuotaError || parsed.error.includes('Quota exceeded');
        isPermissionError =
          isPermissionError || parsed.error.includes('Missing or insufficient permissions');
      }
    } catch {
      // Plain error message
    }

    return {
      hasError: true,
      message: display,
      isQuotaError,
      isPermissionError,
    };
  }

  componentDidCatch(error: Error) {
    console.error('EduMan ErrorBoundary caught:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const upgradeLink = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/databases/${firebaseConfig.firestoreDatabaseId}/data?openUpgradeDialog=true`;

    return (
      <div className="flex min-h-dvh items-center justify-center bg-neutral-50 p-[var(--space-card)] text-neutral-900 dark:bg-[#111111] dark:text-neutral-100">
        <div className="w-full max-w-[32rem] rounded-xl border border-neutral-200 bg-white p-[var(--space-card)] dark:border-neutral-800 dark:bg-[#181818]">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-[1.25rem] w-[1.25rem] shrink-0 text-red-600 dark:text-red-400" aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="eduman-section-title font-semibold">
                {this.state.isQuotaError
                  ? 'Daily quota reached'
                  : this.state.isPermissionError
                    ? 'Access restricted'
                    : 'Something went wrong'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                {this.state.message}
              </p>
              {this.state.isQuotaError && (
                <p className="mt-3 text-xs text-neutral-600 dark:text-neutral-400">
                  Spark free-tier quotas reset daily at midnight Pacific. Review usage at{' '}
                  <a
                    href={upgradeLink}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[#204E72] dark:text-[#B3CCE0]"
                  >
                    Firebase Console
                  </a>
                  .
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex min-h-[2.5rem] items-center gap-[0.5em] rounded-lg bg-[#204E72] px-[1em] py-[0.5em] text-sm font-medium text-white hover:bg-[#0E324D]"
                >
                  <RefreshCw className="h-[1em] w-[1em]" aria-hidden="true" />
                  Reload
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }
}
