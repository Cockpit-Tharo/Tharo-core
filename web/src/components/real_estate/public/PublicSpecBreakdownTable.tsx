'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Copy } from 'lucide-react';
import { DirectoryCategory, RealEstateProject, RealEstateUnit } from '@/types/realEstate';
import { formatMoneyCompact } from './publicFormatters';
import { PublicMobileAccordion } from './PublicMobileAccordion';
import styles from './publicShowcase.module.css';

interface PublicSpecBreakdownTableProps {
  unit: RealEstateUnit & { category?: DirectoryCategory };
  project: RealEstateProject;
  category: DirectoryCategory;
  isPriceHidden: boolean;
  isLegalHidden: boolean;
  isBrokerProperty: boolean;
}

interface SpecRow {
  label: string;
  value: string;
  copyable?: boolean;
}

export const PublicSpecBreakdownTable: React.FC<PublicSpecBreakdownTableProps> = ({
  unit,
  project,
  category,
  isPriceHidden,
  isLegalHidden,
  isBrokerProperty
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [mobileRoomOpen, setMobileRoomOpen] = useState(false);
  const [mobileStatOpen, setMobileStatOpen] = useState(false);

  const handleCopySpec = (label: string, value: string) => {
    if (typeof navigator === 'undefined' || !navigator.clipboard) return;
    navigator.clipboard.writeText(value);
    setCopiedKey(label);
    setTimeout(() => {
      setCopiedKey((prev) => (prev === label ? null : prev));
    }, 1800);
  };

  const areaLabel =
    unit.areaUnit && unit.areaUnit !== 'Sq.Ft' && unit.landAreaValue
      ? `${unit.landAreaValue} ${unit.areaUnit}`
      : `${(unit.carpetAreaSqFt || unit.superBuiltUpSqFt || 0).toLocaleString('en-IN')} sq.ft`;

  const coreRows: SpecRow[] = [
    { label: 'Category', value: category },
    { label: 'Configuration', value: unit.unitType },
    {
      label: category === 'Agricultural' ? 'Land Area' : 'Usable Carpet Area',
      value: areaLabel
    },
    ...(category !== 'Agricultural' && unit.superBuiltUpSqFt > 0
      ? [{ label: 'Built-Up Area', value: `${unit.superBuiltUpSqFt.toLocaleString('en-IN')} sq.ft` }]
      : []),
    ...(unit.balconyAreaSqFt && unit.balconyAreaSqFt > 0
      ? [{ label: 'Balcony / Deck Area', value: `${unit.balconyAreaSqFt.toLocaleString('en-IN')} sq.ft` }]
      : []),
    ...(!isBrokerProperty && unit.tower
      ? [{ label: category === 'Agricultural' ? 'Sector / Zone' : 'Tower / Wing', value: unit.tower }]
      : []),
    ...(!isBrokerProperty && category !== 'Agricultural'
      ? [{ label: 'Floor Level', value: `Floor ${unit.floor}` }]
      : []),
    ...(unit.facing ? [{ label: 'Facing', value: unit.facing }] : []),
    ...(unit.orientation ? [{ label: 'Orientation', value: unit.orientation }] : []),
    ...(!isPriceHidden && unit.baseRatePerSqFt > 0 && category !== 'Agricultural'
      ? [
          {
            label: 'Base Rate',
            value: `${unit.currency === 'AED' ? 'AED ' : '₹'}${unit.baseRatePerSqFt.toLocaleString('en-IN')} / sq.ft`
          }
        ]
      : []),
    ...(category === 'Agricultural' && unit.surveyNumber
      ? [{ label: 'Survey / Gat No', value: unit.surveyNumber, copyable: true }]
      : []),
    ...(category === 'Agricultural' && unit.naStatus
      ? [{ label: 'Land Classification', value: unit.naStatus }]
      : []),
    ...(category === 'Corporate' && unit.camPerSqFt
      ? [{ label: 'CAM Charge', value: `${unit.currency === 'AED' ? 'AED ' : '₹'}${unit.camPerSqFt} / sq.ft` }]
      : []),
    ...(category === 'Corporate' && unit.monthlyLeaseRent
      ? [{ label: 'Monthly Lease Rent', value: formatMoneyCompact(unit.monthlyLeaseRent, unit.currency) }]
      : []),
    ...(unit.parkingType && unit.parkingType !== 'None'
      ? [
          {
            label: 'Parking Allocation',
            value: `${unit.parkingSlotsCount || 1} ${unit.parkingType}`
          }
        ]
      : []),
    ...(unit.isOcReceived ? [{ label: 'Occupancy Certificate', value: 'OC Received' }] : []),
    { label: 'Availability Status', value: unit.status }
  ];

  const statutoryRows: SpecRow[] = [
    ...(project.status ? [{ label: 'Project Status', value: project.status }] : []),
    ...(!isLegalHidden && project.reraNumber && project.reraNumber !== 'Verified Upon Inquiry'
      ? [{ label: 'RERA Registration', value: project.reraNumber, copyable: true }]
      : []),
    ...(project.permissibleFsi ? [{ label: 'Permissible FSI', value: String(project.permissibleFsi) }] : []),
    ...(project.openSpacePct ? [{ label: 'Open Green Space', value: `${project.openSpacePct}%` }] : []),
    ...(category === 'Corporate' && project.corporateMeta?.grade
      ? [{ label: 'Building Grade', value: project.corporateMeta.grade }]
      : []),
    ...(category === 'Corporate' && project.corporateMeta?.leaseYieldPct
      ? [{ label: 'Benchmark Yield', value: `${project.corporateMeta.leaseYieldPct}%` }]
      : []),
    ...(category === 'Corporate' && project.corporateMeta?.lockInMonths
      ? [{ label: 'Lease Lock-in', value: `${project.corporateMeta.lockInMonths} months` }]
      : []),
    ...(category === 'Agricultural' && project.agriculturalMeta?.waterSource
      ? [{ label: 'Water Source', value: project.agriculturalMeta.waterSource }]
      : []),
    ...(category === 'Agricultural' && project.agriculturalMeta?.roadAccess
      ? [{ label: 'Road Access', value: project.agriculturalMeta.roadAccess }]
      : []),
    ...(category === 'Agricultural' && project.agriculturalMeta?.soilType
      ? [{ label: 'Soil Profile', value: project.agriculturalMeta.soilType }]
      : [])
  ];

  const roomSpecs = Array.isArray(unit.assets?.architecturalSpecs)
    ? unit.assets.architecturalSpecs.filter((s) => s.spaceName || s.dimensions)
    : [];

  const renderSpecRows = (rows: SpecRow[]) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 text-[14px]">
      {rows.map((row) => {
        const isCopied = copiedKey === row.label;
        return (
          <div
            key={row.label}
            className="flex items-center justify-between gap-4 py-2.5 px-2.5 -mx-2.5 rounded-lg border-b border-black/[0.05] dark:border-white/[0.06] hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
          >
            <span className="text-[#4A4642] dark:text-[#B5B0AA]">{row.label}</span>
            <span className="flex items-center gap-2 font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums text-right">
              <span>{row.value}</span>
              {row.copyable && (
                <button
                  type="button"
                  onClick={() => handleCopySpec(row.label, row.value)}
                  aria-label={`Copy ${row.label}: ${row.value}`}
                  title={isCopied ? 'Copied' : `Copy ${row.label}`}
                  className={`${styles.tactileButton} inline-flex items-center gap-1 px-2 min-h-[26px] rounded-md bg-white/85 dark:bg-[#23242C] border border-black/[0.08] dark:border-white/10 text-[12px] font-medium text-[#4A4642] dark:text-[#B5B0AA] hover:text-[#181715] dark:hover:text-white cursor-pointer shrink-0`}
                >
                  {isCopied ? (
                    <>
                      <Check className="w-3 h-3 text-[#15803D] dark:text-[#4ADE80]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              )}
            </span>
          </div>
        );
      })}
    </div>
  );

  const specSummary = [
    `${coreRows.length} specs`,
    roomSpecs.length > 0 ? `${roomSpecs.length} rooms` : null,
    statutoryRows.length > 0 ? 'Regulatory info' : null
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <PublicMobileAccordion
      title="Spec Breakdown"
      subtitle="Verified dimensions, statutory classification, and structural attributes"
      summary={specSummary}
      defaultOpenMobile={true}
    >
      <div className="space-y-4">
        {/* Core Unit / Property Table */}
        <div className="rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B] p-5 sm:p-6">
          <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2] mb-3.5">
            {isBrokerProperty ? 'Property Specifications' : 'Unit Specifications'}
          </h3>
          {renderSpecRows(coreRows)}
        </div>

        {/* Room-by-Room & Finish Schedule: Stacked Cards on Mobile, Clean Table on Desktop */}
        {roomSpecs.length > 0 && (
          <div className="rounded-[20px] border border-black/[0.07] dark:border-white/[0.09] bg-white dark:bg-[#16161B] overflow-hidden">
            {/* Desktop Header */}
            <div className="hidden md:block px-6 py-4 bg-[#F6F5F2] dark:bg-[#1A1A20]">
              <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                Room &amp; Finish Schedule
              </h3>
            </div>

            {/* Mobile Accordion Header */}
            <button
              type="button"
              onClick={() => setMobileRoomOpen((prev) => !prev)}
              aria-expanded={mobileRoomOpen}
              className="md:hidden w-full px-5 py-4 bg-[#F6F5F2] dark:bg-[#1A1A20] flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                  Room &amp; Finish Schedule
                </h3>
                <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5">
                  {roomSpecs.length} {roomSpecs.length === 1 ? 'space' : 'spaces'} · dimensions &amp; finishes
                </p>
              </div>
              <motion.span
                animate={{ rotate: mobileRoomOpen ? 180 : 0 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="text-[#4A4642] dark:text-[#B5B0AA] shrink-0"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </button>

            {/* Mobile Stacked Cards (Zero Horizontal Scroll) */}
            <AnimatePresence initial={false}>
              {mobileRoomOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="md:hidden overflow-hidden divide-y divide-black/[0.06] dark:divide-white/[0.06]"
                >
                  {roomSpecs.map((spec, idx) => (
                    <div key={`${spec.spaceName}-${idx}`} className="p-4 space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold text-[14.5px] text-[#181715] dark:text-[#F5F4F2]">
                          {spec.spaceName}
                        </span>
                        <span className="text-[13.5px] font-medium text-[#181715] dark:text-[#D4D4D8] tabular-nums shrink-0">
                          {spec.dimensions || 'Not listed'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-[13px] pt-0.5">
                        <div>
                          <span className="text-[#4A4642] dark:text-[#B5B0AA] block text-[12px]">Flooring</span>
                          <span className="text-[#181715] dark:text-[#F5F4F2]">
                            {spec.flooring || 'Not listed'}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#4A4642] dark:text-[#B5B0AA] block text-[12px]">Fittings</span>
                          <span className="text-[#181715] dark:text-[#F5F4F2]">
                            {spec.fixtures || 'Standard'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-[14px] border-collapse">
                <thead>
                  <tr className="border-y border-black/[0.06] dark:border-white/[0.08] text-[#4A4642] dark:text-[#B5B0AA] text-[13px]">
                    <th className="py-3 px-6 font-medium">Space</th>
                    <th className="py-3 px-4 font-medium">Dimensions</th>
                    <th className="py-3 px-4 font-medium">Flooring</th>
                    <th className="py-3 px-6 font-medium">Fittings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.06]">
                  {roomSpecs.map((spec, idx) => (
                    <tr
                      key={`${spec.spaceName}-${idx}`}
                      className="hover:bg-[#F6F5F2]/65 dark:hover:bg-white/[0.03] transition-colors"
                    >
                      <td className="py-3.5 px-6 font-semibold text-[#181715] dark:text-[#F5F4F2]">
                        {spec.spaceName}
                      </td>
                      <td className="py-3.5 px-4 text-[#4A4642] dark:text-[#D4D4D8] tabular-nums whitespace-nowrap">
                        {spec.dimensions || 'Not listed'}
                      </td>
                      <td className="py-3.5 px-4 text-[#4A4642] dark:text-[#D4D4D8]">
                        {spec.flooring || 'Not listed'}
                      </td>
                      <td className="py-3.5 px-6 text-[#4A4642] dark:text-[#B5B0AA]">
                        {spec.fixtures || 'Standard'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Project & Land / Commercial Attributes */}
        {statutoryRows.length > 0 && (
          <div className="rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B] overflow-hidden">
            {/* Desktop Always Open */}
            <div className="hidden md:block p-6">
              <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2] mb-3.5">
                Project &amp; Regulatory Overview
              </h3>
              {renderSpecRows(statutoryRows)}
            </div>

            {/* Mobile Collapsible */}
            <div className="md:hidden">
              <button
                type="button"
                onClick={() => setMobileStatOpen((prev) => !prev)}
                aria-expanded={mobileStatOpen}
                className="w-full p-5 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div>
                  <h3 className="text-[15px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                    Project &amp; Regulatory Overview
                  </h3>
                  <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] mt-0.5">
                    {statutoryRows.length} regulatory details
                  </p>
                </div>
                <motion.span
                  animate={{ rotate: mobileStatOpen ? 180 : 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="text-[#4A4642] dark:text-[#B5B0AA] shrink-0"
                >
                  <ChevronDown className="w-4 h-4" />
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {mobileStatOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden px-5 pb-5"
                  >
                    {renderSpecRows(statutoryRows)}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </PublicMobileAccordion>
  );
};
