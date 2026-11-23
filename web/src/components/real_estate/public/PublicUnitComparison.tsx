'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Check } from 'lucide-react';
import { DirectoryCategory, RealEstateProject, RealEstateUnit } from '@/types/realEstate';
import { formatMoneyCompact } from './publicFormatters';
import { PublicMobileAccordion } from './PublicMobileAccordion';
import styles from './publicShowcase.module.css';

interface PublicUnitComparisonProps {
  currentUnit: RealEstateUnit & { category?: DirectoryCategory };
  candidates: Array<RealEstateUnit & { category?: DirectoryCategory }>;
  project: RealEstateProject;
  category: DirectoryCategory;
  isPriceHidden: boolean;
  isBrokerProperty: boolean;
  dirSlug?: string;
  subSlug?: string;
  scopeTitle?: string;
}

export const PublicUnitComparison: React.FC<PublicUnitComparisonProps> = ({
  currentUnit,
  candidates,
  project,
  category,
  isPriceHidden,
  isBrokerProperty,
  dirSlug,
  subSlug,
  scopeTitle
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    candidates.slice(0, 2).map((u) => u._id)
  );
  const [mobileCandidateId, setMobileCandidateId] = useState<string>(() =>
    candidates[0]?._id || ''
  );

  const selectedUnits = useMemo(
    () =>
      selectedIds
        .map((id) => candidates.find((c) => c._id === id))
        .filter((u): u is RealEstateUnit & { category?: DirectoryCategory } => Boolean(u)),
    [selectedIds, candidates]
  );

  if (candidates.length === 0) return null;

  const toggleCandidate = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const linkQuery = (() => {
    const p = new URLSearchParams();
    if (dirSlug) p.set('dir', dirSlug);
    if (subSlug) p.set('sub', subSlug);
    return p.toString() ? `?${p.toString()}` : '';
  })();

  const buildUnitHref = (u: RealEstateUnit) => {
    if (isBrokerProperty || u.projectSlug === 'property') {
      return `/p/property/${encodeURIComponent(u.slug || u.unitNumber || u._id)}${linkQuery}`;
    }
    const key = u.slug || u.unitNumber || u._id;
    return `/p/${encodeURIComponent(u.projectSlug || project.slug || 'project')}/${encodeURIComponent(key)}${linkQuery}`;
  };

  const formatArea = (u: RealEstateUnit) =>
    u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
      ? `${u.landAreaValue} ${u.areaUnit}`
      : `${(u.carpetAreaSqFt || u.superBuiltUpSqFt || 0).toLocaleString('en-IN')} sq.ft`;

  const columns = [currentUnit, ...selectedUnits];

  // Identify standout decision-support values across visible columns when meaningfully distinct
  const areaValues = columns.map((u) =>
    u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
      ? Number(u.landAreaValue) || 0
      : u.carpetAreaSqFt || u.superBuiltUpSqFt || 0
  );
  const maxAreaVal = Math.max(...areaValues);
  const minAreaVal = Math.min(...areaValues);
  const hasDistinctMaxArea = columns.length > 1 && maxAreaVal > minAreaVal;

  const validRates = columns
    .map((u) => {
      const masked = Boolean((u as RealEstateUnit & { priceMasked?: boolean }).priceMasked);
      return !isPriceHidden && !masked && u.baseRatePerSqFt > 0 ? u.baseRatePerSqFt : null;
    })
    .filter((v): v is number => v !== null);
  const minRateVal = validRates.length > 1 ? Math.min(...validRates) : null;
  const maxRateVal = validRates.length > 1 ? Math.max(...validRates) : null;
  const hasDistinctMinRate = minRateVal !== null && maxRateVal !== null && minRateVal < maxRateVal;

  const areaRowLabel = category === 'Agricultural' ? 'Land Area' : 'Usable Area';

  const rows: Array<{
    label: string;
    render: (u: RealEstateUnit & { category?: DirectoryCategory }) => string;
    note?: (u: RealEstateUnit & { category?: DirectoryCategory }) => string | null;
  }> = [
    { label: 'Configuration', render: (u) => u.unitType },
    {
      label: category === 'Agricultural' ? 'Zone / Classification' : 'Floor & Wing',
      render: (u) =>
        category === 'Agricultural'
          ? u.naStatus || u.tower
          : `${u.tower} · Floor ${u.floor}`
    },
    {
      label: areaRowLabel,
      render: formatArea,
      note: (u) => {
        if (!hasDistinctMaxArea) return null;
        const val =
          u.areaUnit && u.areaUnit !== 'Sq.Ft' && u.landAreaValue
            ? Number(u.landAreaValue) || 0
            : u.carpetAreaSqFt || u.superBuiltUpSqFt || 0;
        return val === maxAreaVal ? 'Largest layout' : null;
      }
    },
    ...(!isPriceHidden
      ? [
          {
            label: 'Price',
            render: (u: RealEstateUnit & { priceMasked?: boolean }) =>
              u.priceMasked
                ? 'Price on Request'
                : formatMoneyCompact(u.totalAgreementValue, u.currency)
          },
          ...(category !== 'Agricultural'
            ? [
                {
                  label: 'Base Rate',
                  render: (u: RealEstateUnit & { priceMasked?: boolean }) =>
                    u.priceMasked || !u.baseRatePerSqFt
                      ? 'Not listed'
                      : `${u.currency === 'AED' ? 'AED ' : '₹'}${u.baseRatePerSqFt.toLocaleString('en-IN')}/sq.ft`,
                  note: (u: RealEstateUnit & { priceMasked?: boolean }) => {
                    if (!hasDistinctMinRate || u.priceMasked || !u.baseRatePerSqFt) return null;
                    return u.baseRatePerSqFt === minRateVal ? 'Lowest rate/sq.ft' : null;
                  }
                }
              ]
            : [])
        ]
      : []),
    { label: 'Facing', render: (u) => u.facing || 'Not listed' },
    {
      label: 'Parking',
      render: (u) =>
        u.parkingType && u.parkingType !== 'None'
          ? `${u.parkingSlotsCount || 1} ${u.parkingType}`
          : 'None'
    },
    {
      label: 'Vastu Score',
      render: (u) =>
        u.vastu?.showOnPublic !== false && typeof u.vastu?.complianceScore === 'number'
          ? `${u.vastu.complianceScore}%`
          : 'Not listed'
    },
    {
      label: 'Occupancy',
      render: (u) => (u.isOcReceived ? 'OC Verified' : 'Under Construction')
    },
    { label: 'Status', render: (u) => u.status }
  ];

  const mobileCandidate =
    candidates.find((c) => c._id === mobileCandidateId) || candidates[0];

  return (
    <PublicMobileAccordion
      title={`Compare in ${scopeTitle || project.name}`}
      subtitle={`Select up to 3 available ${isBrokerProperty ? 'listings' : 'units'} to compare attributes side by side`}
      summary={`${candidates.length} available ${isBrokerProperty ? 'listings' : 'units'} to compare`}
      defaultOpenMobile={false}
      headerAction={
        <span className="hidden md:inline text-[13px] font-medium text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
          Comparing {columns.length} {columns.length === 1 ? 'option' : 'options'}
        </span>
      }
    >
      {/* Mobile View: Zero-Horizontal-Scroll 2-Column Stacked Comparison */}
      <div className="md:hidden space-y-3.5">
        <div className="flex flex-wrap gap-2">
          {candidates.map((cand) => {
            const isSelected = mobileCandidate?._id === cand._id;
            return (
              <button
                key={cand._id}
                type="button"
                onClick={() => setMobileCandidateId(cand._id)}
                aria-pressed={isSelected}
                className={`${styles.tactileButton} px-3.5 min-h-[36px] rounded-xl text-[13px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-[#C8410B] text-white shadow-[0_2px_8px_rgba(200,65,11,0.24)]'
                    : 'bg-[#F6F5F2] dark:bg-[#16161B] text-[#181715] dark:text-[#F5F4F2]'
                }`}
              >
                <span>
                  {isBrokerProperty ? cand.unitNumber : `Unit ${cand.unitNumber}`} · {cand.unitType}
                </span>
              </button>
            );
          })}
        </div>

        {mobileCandidate && (
          <AnimatePresence mode="wait">
            <motion.div
              key={mobileCandidate._id}
              initial={{ opacity: 0.35, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0.35, y: -4 }}
              transition={{ duration: 0.16 }}
              className="rounded-[20px] border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#16161B] overflow-hidden"
            >
              {/* 2-Column Header */}
              <div className="grid grid-cols-2 border-b border-black/[0.06] dark:border-white/[0.08]">
                <div className="p-3.5 bg-[#F6F5F2] dark:bg-[#1A1A20]">
                  <span className="text-[11.5px] font-medium text-[#4A4642] dark:text-[#B5B0AA] block">
                    Current Viewing
                  </span>
                  <span className="text-[14px] font-semibold text-[#181715] dark:text-[#F5F4F2] truncate block">
                    {isBrokerProperty ? project.name || currentUnit.unitNumber : `Unit ${currentUnit.unitNumber}`}
                  </span>
                </div>
                <div className="p-3.5">
                  <span className="text-[11.5px] font-medium text-[#4A4642] dark:text-[#B5B0AA] block">
                    Comparing With
                  </span>
                  <a
                    href={buildUnitHref(mobileCandidate)}
                    className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#C8410B] dark:text-[#FB923C] truncate"
                  >
                    <span>
                      {isBrokerProperty ? mobileCandidate.unitNumber : `Unit ${mobileCandidate.unitNumber}`}
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>
              </div>

              {/* Stacked Attribute Rows (Fits 100% Width, Zero Horizontal Scroll) */}
              <div className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {rows.map((row) => {
                  const curNote = row.note ? row.note(currentUnit) : null;
                  const candNote = row.note ? row.note(mobileCandidate) : null;
                  return (
                    <div key={row.label} className="p-3.5 space-y-1.5">
                      <span className="text-[12px] font-medium text-[#4A4642] dark:text-[#B5B0AA] block">
                        {row.label}
                      </span>
                      <div className="grid grid-cols-2 gap-3 text-[13.5px] tabular-nums">
                        <div>
                          <div className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                            {row.render(currentUnit)}
                          </div>
                          {curNote && (
                            <div className="text-[11.5px] font-medium text-[#C8410B] dark:text-[#FB923C]">
                              {curNote}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                            {row.render(mobileCandidate)}
                          </div>
                          {candNote && (
                            <div className="text-[11.5px] font-medium text-[#C8410B] dark:text-[#FB923C]">
                              {candNote}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </AnimatePresence>
        )}
      </div>

      {/* Desktop View: Full Multi-Column Matrix */}
      <div className="hidden md:block space-y-4">
        <div className="flex flex-wrap gap-2">
          {candidates.map((cand) => {
            const isSelected = selectedIds.includes(cand._id);
            return (
              <button
                key={cand._id}
                type="button"
                onClick={() => toggleCandidate(cand._id)}
                aria-pressed={isSelected}
                className={`${styles.tactileButton} px-3.5 min-h-[36px] rounded-xl text-[13.5px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-[#C8410B] text-white shadow-[0_2px_8px_rgba(200,65,11,0.24)]'
                    : 'bg-[#F6F5F2] dark:bg-[#16161B] text-[#181715] dark:text-[#F5F4F2] hover:bg-[#ECEAE5] dark:hover:bg-[#1E1F26]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.14 }}
                    className="inline-flex"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </motion.span>
                )}
                <span>
                  {isBrokerProperty ? cand.unitNumber : `Unit ${cand.unitNumber}`} · {cand.unitType}
                </span>
              </button>
            );
          })}
        </div>

        <div className="rounded-[20px] border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#16161B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px] border-collapse">
              <thead>
                <tr className="border-b border-black/[0.06] dark:border-white/[0.08]">
                  <th
                    className={`${styles.stickyColShadow} sticky left-0 z-10 bg-white dark:bg-[#16161B] py-3.5 px-5 font-medium text-[#4A4642] dark:text-[#B5B0AA] min-w-[156px] text-[13px]`}
                  >
                    Attribute
                  </th>
                  {columns.map((col, idx) => {
                    const isCurrent = idx === 0;
                    return (
                      <th
                        key={col._id}
                        className={`py-3.5 px-5 min-w-[180px] ${
                          isCurrent ? 'bg-[#F6F5F2] dark:bg-[#1A1A20]' : ''
                        }`}
                      >
                        {isCurrent ? (
                          <div>
                            <span className="text-[12.5px] font-medium text-[#4A4642] dark:text-[#B5B0AA] block">
                              Current Viewing
                            </span>
                            <span className="text-[14.5px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                              {isBrokerProperty ? project.name || col.unitNumber : `Unit ${col.unitNumber}`}
                            </span>
                          </div>
                        ) : (
                          <a
                            href={buildUnitHref(col)}
                            className="group inline-flex items-center gap-1 text-[14.5px] font-semibold text-[#181715] dark:text-[#F5F4F2] hover:underline"
                          >
                            <span>{isBrokerProperty ? col.unitNumber : `Unit ${col.unitNumber}`}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#4A4642] dark:text-[#B5B0AA] group-hover:text-[#181715] dark:group-hover:text-white transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                          </a>
                        )}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                {rows.map((row) => (
                  <tr
                    key={row.label}
                    className="hover:bg-[#F6F5F2]/60 dark:hover:bg-white/[0.025] transition-colors"
                  >
                    <td
                      className={`${styles.stickyColShadow} sticky left-0 z-10 bg-white dark:bg-[#16161B] py-3.5 px-5 text-[#4A4642] dark:text-[#B5B0AA] font-medium`}
                    >
                      {row.label}
                    </td>
                    {columns.map((col, idx) => {
                      const rowNote = row.note ? row.note(col) : null;
                      return (
                        <td
                          key={`${row.label}-${col._id}`}
                          className={`py-3.5 px-5 tabular-nums ${
                            idx === 0
                              ? 'bg-[#F6F5F2] dark:bg-[#1A1A20] font-semibold text-[#181715] dark:text-[#F5F4F2]'
                              : 'text-[#181715] dark:text-[#F5F4F2]'
                          }`}
                        >
                          <div>{row.render(col)}</div>
                          {rowNote && (
                            <div className="text-[12px] font-medium text-[#C8410B] dark:text-[#FB923C] mt-0.5">
                              {rowNote}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </PublicMobileAccordion>
  );
};
