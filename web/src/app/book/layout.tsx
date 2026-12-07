import React from 'react';

export default function BookLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="public-scroll-page fixed inset-0 w-full h-[100dvh] overflow-y-auto overflow-x-clip overscroll-y-contain bg-slate-50 dark:bg-[#070b14] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      {children}
    </div>
  );
}

