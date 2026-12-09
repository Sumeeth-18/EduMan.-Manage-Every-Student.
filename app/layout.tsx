import type { Metadata, Viewport } from 'next';
import './globals.css';

export const viewport: Viewport = {
  themeColor: '#204E72',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'EduMan. — Manage Every Student',
  description:
    'Manage Every Student — Multi-institute Education Management Platform (Education ERP) for tutors, tuition centres, coaching centres and educational organisations.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'EduMan.',
  },
  icons: {
    icon: '/pwa-192x192.png',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'EduMan. — Manage Every Student',
    description:
      'Multi-institute Education Management Platform (Education ERP) with strict institute isolation, role-based access control, and human-accountable workflows.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EduMan. — Manage Every Student',
    description:
      'Multi-institute Education Management Platform (Education ERP) for tutors, tuition centres, coaching centres and educational organisations.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Calistoga&family=Inter:wght@400;500;600;700&family=Space+Mono:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen font-sans antialiased" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
