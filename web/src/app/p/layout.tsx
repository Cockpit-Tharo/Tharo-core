import React from 'react';

export default function PublicListingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen w-full bg-white dark:bg-[#090d16] text-slate-900 dark:text-slate-100 antialiased selection:bg-rose-500 selection:text-white">
      {children}
    </div>
  );
}

