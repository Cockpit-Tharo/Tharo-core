'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ProjectState } from '@/features/vastuflow/state/project-state';

interface ProjectInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (info: ProjectState['projectInfo']) => void;
  currentInfo: ProjectState['projectInfo'];
}

export default function ProjectInfoModal({
  isOpen,
  onClose,
  onSave,
  currentInfo,
}: ProjectInfoModalProps) {
  const [info, setInfo] = useState<ProjectState['projectInfo']>(currentInfo);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(info);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="project-details-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#18181d] text-slate-900 dark:text-zinc-100 shadow-2xl overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-4">
          <div>
            <h2
              id="project-details-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-zinc-100"
            >
              Project Details
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Included on the exported PDF layout report cover and summary
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close project details"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
              Client or Unit Name
            </label>
            <input
              type="text"
              placeholder="e.g. Sharma Family"
              value={info.clientName}
              onChange={(e) => setInfo({ ...info, clientName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
                Property Category
              </label>
              <select
                value={info.propertyType}
                onChange={(e) => setInfo({ ...info, propertyType: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                <option value="Residential">Residential</option>
                <option value="Corporate">Corporate</option>
                <option value="Agricultural">Agricultural</option>
                <option value="Commercial">Commercial</option>
                <option value="Other">Other</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
                Prepared By
              </label>
              <input
                type="text"
                placeholder="Advisor or Team Name"
                value={info.consultantName}
                onChange={(e) => setInfo({ ...info, consultantName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-zinc-300 mb-1.5">
              Location or Address
            </label>
            <input
              type="text"
              placeholder="e.g. Mumbai, Maharashtra"
              value={info.address}
              onChange={(e) => setInfo({ ...info, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Save Details
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
