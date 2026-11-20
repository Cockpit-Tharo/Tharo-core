import React, { Suspense } from 'react';
import { BranchProvider } from '@/context/BranchContext';
import { VastuWorkspaceShell } from '@/features/vastuflow/components/VastuWorkspaceShell';

interface DeveloperVastuPageProps {
  searchParams: Promise<{ mode?: string; unitId?: string }>;
}

async function DeveloperVastuInner({ searchParams }: DeveloperVastuPageProps) {
  const params = await searchParams;
  const initialMode = params?.mode === 'map-builder' ? 'map-builder' : 'analysis';
  const initialTargetId = typeof params?.unitId === 'string' ? params.unitId : '';

  return (
    <BranchProvider activeVertical="developer_os">
      <VastuWorkspaceShell
        key={initialMode}
        osMode="developer_os"
        initialMode={initialMode}
        initialTargetId={initialTargetId}
      />
    </BranchProvider>
  );
}

export default function DeveloperVastuPage(props: DeveloperVastuPageProps) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAF8] text-[#1C1A15] text-sm font-medium">
          Loading Developer OS VastuFlow Studio...
        </div>
      }
    >
      <DeveloperVastuInner searchParams={props.searchParams} />
    </Suspense>
  );
}
