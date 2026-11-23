'use client';

import React from 'react';
import { Check, CircleDot } from 'lucide-react';
import { Phase, phaseIndex } from '@/features/vastuflow/state/phase';

interface StepBarProps {
  phase: Phase;
}

const WORKFLOW_STAGES: { label: string; minPhase: Phase; donePhase: Phase }[] = [
  { label: 'Upload Plan', minPhase: Phase.IDLE, donePhase: Phase.IMAGE_LOADED },
  { label: 'Orient', minPhase: Phase.IMAGE_LOADED, donePhase: Phase.ALIGNED },
  { label: 'Scale', minPhase: Phase.ALIGNED, donePhase: Phase.TRACING },
  { label: 'Outline Flat', minPhase: Phase.TRACING, donePhase: Phase.ANALYZED },
  { label: 'Results', minPhase: Phase.ANALYZED, donePhase: Phase.REPORT_READY },
];

export default function StepBar({ phase }: StepBarProps) {
  const currentIdx = phaseIndex(phase);

  return (
    <div className="step-bar" aria-label="Floor plan workflow progress">
      <div className="steps">
        {WORKFLOW_STAGES.map((stage, idx) => {
          const minIdx = phaseIndex(stage.minPhase);
          const doneIdx = phaseIndex(stage.donePhase);
          const isDone = currentIdx >= doneIdx && !(stage.minPhase === Phase.ANALYZED && phase === Phase.ANALYZED);
          const isActive = !isDone && currentIdx >= minIdx;
          const stepClass = isDone ? 'done' : isActive ? 'active' : '';

          return (
            <React.Fragment key={stage.label}>
              {idx > 0 && <div className={`step-connector ${isDone || isActive ? 'done' : ''}`} />}
              <div className={`step ${stepClass}`}>
                <span className="step-node">
                  {isDone ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <CircleDot className="w-3.5 h-3.5" />
                  )}
                </span>
                <span className="step-label">{stage.label}</span>
              </div>
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}
