'use client';

import React from 'react';
import { ProjectState, ProjectAction } from '@/features/vastuflow/state/project-state';
import { Phase, isPhaseAtLeast } from '@/features/vastuflow/state/phase';
import { VastuItem } from '@/features/vastuflow/core/geometry/vastu-rules';

interface PlacementPanelProps {
  state: ProjectState;
  dispatch: React.Dispatch<ProjectAction>;
}

const ITEMS: VastuItem[] = [
  'Entrance',
  'Pooja/Mandir',
  'Kitchen',
  'Master Bedroom',
  'Kids Bedroom',
  'Toilets',
  'Washing Machine',
  'Study Table',
  'Dining Table',
  'Office Desk',
  'Locker',
  'Water Pump/Bore',
  'Underground Watertank',
  'Overhead Watertank',
  'Trophies and Medals',
  'Family Photo',
  'Fridge',
  'Inverter',
  'Dustbin',
  'Mirror',
  'Clock',
  'Generator',
  'AC',
  'Shoe Rack',
  'Stairs',
  'Balcony',
  'Custom',
];

export default function PlacementPanel({ state, dispatch }: PlacementPanelProps) {
  if (!isPhaseAtLeast(state.phase, Phase.ANALYZED)) return null;

  return (
    <div className="panel-section">
      <div className="panel-section-title">Place Rooms and Fixtures</div>

      <div className="trace-hint">
        {state.activePlacement
          ? `Click on the floor plan canvas to place ${state.activePlacement}.`
          : 'Choose a room or fixture below, then click its location on the floor plan.'}
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        {ITEMS.map((item) => {
          const isActive = state.activePlacement === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() =>
                dispatch({
                  type: 'START_PLACEMENT',
                  itemType: isActive ? null : item,
                })
              }
              className={`min-h-[30px] px-2 py-1.5 rounded-lg border text-[11.5px] font-medium text-center transition-colors cursor-pointer truncate ${
                isActive
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-white/10 text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800'
              }`}
              title={item}
            >
              {item}
            </button>
          );
        })}
      </div>

      {state.activePlacement === 'Custom' && (
        <div className="mt-3">
          <label className="block text-[11.5px] font-medium text-slate-600 dark:text-zinc-300 mb-1">
            Custom Item Name
          </label>
          <input
            type="text"
            placeholder="e.g. Home Server, Terrace Sit-out"
            value={state.customPlacementName}
            onChange={(e) =>
              dispatch({ type: 'SET_CUSTOM_PLACEMENT_NAME', name: e.target.value })
            }
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
          />
        </div>
      )}
    </div>
  );
}
