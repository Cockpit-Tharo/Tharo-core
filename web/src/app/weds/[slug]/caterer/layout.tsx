import type { Metadata, Viewport } from 'next';
import React from 'react';
import './caterer.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f8f9fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0c' },
  ],
};

export const metadata: Metadata = {
  title: 'Kitchen & Catering Sheet',
  description: 'Read-only live wedding catering, meal, and drinks forecast.',
  manifest: null,
  referrer: 'no-referrer',
  robots: { index: false, follow: false, nocache: true },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Kitchen Sheet',
  },
};

export default function CatererSheetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="weds-caterer-root public-scroll-page min-h-[100dvh] w-full">
      {children}
    </div>
  );
}
