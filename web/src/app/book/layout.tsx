import React from 'react';

export default function BookLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="public-scroll-page fixed inset-0 w-full h-[100dvh] overflow-y-auto overflow-x-hidden overscroll-y-contain bg-slate-50 dark:bg-[#070b14]">
      {children}
    </div>
  );
}

