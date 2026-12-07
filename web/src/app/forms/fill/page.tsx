'use client';

import React, { Suspense } from 'react';
import { SalonPublicFormPage } from '../../../components/salon/public/SalonPublicFormPage';

export default function FormsFillPage() {
  return (
    <Suspense
      fallback={
        <div className="public-scroll-page min-h-[100dvh] bg-slate-50 flex items-center justify-center p-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] text-sm text-slate-500">
          Loading consultation form...
        </div>
      }
    >
      <SalonPublicFormPage />
    </Suspense>
  );
}
