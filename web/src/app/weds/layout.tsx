import type { Metadata, Viewport } from 'next';
import React from 'react';
import './wedding.css';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
  interactiveWidget: 'resizes-content',
};

export const metadata: Metadata = {
  title: 'Tharo Wedding OS — Living Wedding Celebration Portal',
  description: 'Mobile-first wedding invitations, live ceremony schedules, family hospitality & memories.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Wedding Celebration',
  },
};

export default function WeddingRootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="weds-viewport-shell">{children}</div>;
}
