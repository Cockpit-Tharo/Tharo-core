'use client';

import React, { useEffect } from 'react';
import * as Sentry from '@sentry/nextjs';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_SENTRY_DSN) {
      Sentry.captureException(error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-screen flex items-center justify-center bg-[#f6f7f9] dark:bg-[#0b0c0e] text-[#111827] dark:text-[#f4f5f7] px-4">
        <div className="max-w-md w-full rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#14161c] p-6 shadow-lg">
          <h2 className="text-lg font-semibold tracking-tight">Something went wrong</h2>
          <p className="mt-2 text-sm text-[#5c6670] dark:text-[#9ca3af]">
            An unexpected error interrupted this screen. You can retry without losing your workspace session.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-4 h-9 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-sm font-medium cursor-pointer"
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
