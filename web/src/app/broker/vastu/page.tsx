import React, { Suspense } from 'react';
import { BranchProvider } from '@/context/BranchContext';
import { VastuWorkspaceShell } from '@/features/vastuflow/components/VastuWorkspaceShell';

interface BrokerVastuPageProps {
  searchParams: Promise<{ mode?: string; propertyId?: string; autoload?: string; returnTo?: string }>;
}

async function BrokerVastuInner({ searchParams }: BrokerVastuPageProps) {
  const params = await searchParams;
  const initialMode = params?.mode === 'map-builder' ? 'map-builder' : 'analysis';
  const initialTargetId = typeof params?.propertyId === 'string' ? params.propertyId : '';
  const autoLoadPlan = params?.autoload === '1' || params?.autoload === 'true';
  const returnTo = typeof params?.returnTo === 'string' ? params.returnTo : '';

  return (
    <BranchProvider activeVertical="broker_os">
      <VastuWorkspaceShell
        key={initialMode}
        osMode="broker_os"
        initialMode={initialMode}
        initialTargetId={initialTargetId}
        autoLoadPlan={autoLoadPlan}
        returnTo={returnTo}
      />
    </BranchProvider>
  );
}

export default function BrokerVastuPage(props: BrokerVastuPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc] dark:bg-[#0a0a0c] text-slate-900 dark:text-zinc-100 text-sm font-medium">
          Loading Floor Plan Studio
        </div>
      }
    >
      <BrokerVastuInner searchParams={props.searchParams} />
    </Suspense>
  );
}
