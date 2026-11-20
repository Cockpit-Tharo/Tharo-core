'use client';

import React, { Suspense } from 'react';
import { SalonPublicFormPage } from '../../../components/salon/public/SalonPublicFormPage';

export default function FormsFillPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">Loading consultation form...</div>}>
      <SalonPublicFormPage />
    </Suspense>
  );
}
