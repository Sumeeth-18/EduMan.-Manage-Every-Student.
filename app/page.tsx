import { EduManApp } from '@/src/components/EduManApp';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';

export default function HomePage() {
  return (
    <ErrorBoundary>
      <EduManApp />
    </ErrorBoundary>
  );
}
