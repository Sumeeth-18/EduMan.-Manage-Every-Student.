import React from 'react';
import { createRoot } from 'react-dom/client';
import '../app/globals.css';
import { EduManApp } from './components/EduManApp';
import { ErrorBoundary } from './components/ErrorBoundary';

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <ErrorBoundary>
        <EduManApp />
      </ErrorBoundary>
    </React.StrictMode>,
  );
}
