import React, { Suspense } from 'react';
import { BranchProvider } from '@/context/BranchContext';
import { VastuWorkspaceShell } from '@/features/vastuflow/components/VastuWorkspaceShell';

interface BrokerVastuPageProps {
  searchParams: Promise<{ mode?: string; propertyId?: string }>;
}

async function BrokerVastuInner({ searchParams }: BrokerVastuPageProps) {
  const params = await searchParams;
  const initialMode = params?.mode === 'map-builder' ? 'map-builder' : 'analysis';
  const initialTargetId = typeof params?.propertyId === 'string' ? params.propertyId : '';

  return (
    <BranchProvider activeVertical="broker_os">
      <VastuWorkspaceShell
        key={initialMode}
        osMode="broker_os"
        initialMode={initialMode}
        initialTargetId={initialTargetId}
      />
    </BranchProvider>
  );
}

export default function BrokerVastuPage(props: BrokerVastuPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAF8] text-[#1C1A15] text-sm font-medium">
          Loading Broker OS VastuFlow Studio...
        </div>
      }
    >
      <BrokerVastuInner searchParams={props.searchParams} />
    </Suspense>
  );
}
