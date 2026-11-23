'use client';

import React, { useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import {
  DirectoryCategory,
  PublicTaxContext,
  RealEstateProject,
  RealEstateUnit
} from '@/types/realEstate';
import {
  BUILTIN_INDIAN_TAX_PRESETS,
  formatMoneyCompact,
  formatMoneyFull
} from './publicFormatters';
import { PublicMobileAccordion } from './PublicMobileAccordion';
import styles from './publicShowcase.module.css';

interface PublicFinancialCalculatorsProps {
  unit: RealEstateUnit & { category?: DirectoryCategory };
  project: RealEstateProject;
  category: DirectoryCategory;
  taxContext?: PublicTaxContext | null;
  isPriceHidden: boolean;
  isCostSheetHidden: boolean;
}

const TAB_SPRING = { type: 'spring' as const, stiffness: 500, damping: 36 };
const DOWN_PAYMENT_TICKS = [10, 20, 35, 50, 60];
const INTEREST_TICKS = [7.5, 8.5, 9.5, 11.0];
const TENURE_TICKS = [10, 15, 20, 25, 30];
const RENT_TICKS = [60, 120, 220, 350];
const ESCALATION_TICKS = [0, 5, 10, 15];

export const PublicFinancialCalculators: React.FC<PublicFinancialCalculatorsProps> = ({
  unit,
  project,
  category,
  taxContext,
  isPriceHidden,
  isCostSheetHidden
}) => {
  const showCommercialTab = category === 'Corporate';
  const [activeTab, setActiveTab] = useState<'emi' | 'cost' | 'yield'>('emi');

  // Home Loan EMI state
  const [downPaymentPct, setDownPaymentPct] = useState(20);
  const [interestRatePct, setInterestRatePct] = useState(8.5);
  const [tenureYears, setTenureYears] = useState(20);

  // All-Inclusive Cost Estimator state
  const presets = useMemo(
    () => (taxContext?.presets && taxContext.presets.length > 0 ? taxContext.presets : BUILTIN_INDIAN_TAX_PRESETS),
    [taxContext]
  );
  const [selectedStateCode, setSelectedStateCode] = useState<string>(
    () => taxContext?.activeStatePreset || project.taxOverrides?.statePreset || 'MH'
  );
  const [femaleBuyerRebate, setFemaleBuyerRebate] = useState(false);

  // Commercial Lease Yield state
  const effectiveAreaSqFt = Math.max(100, unit.carpetAreaSqFt || unit.superBuiltUpSqFt || 1000);
  const initialMonthlyRentPerSqFt = unit.monthlyLeaseRent
    ? Math.max(20, Math.round(unit.monthlyLeaseRent / effectiveAreaSqFt))
    : 110;
  const [rentPerSqFt, setRentPerSqFt] = useState(initialMonthlyRentPerSqFt);
  const [escalationPct, setEscalationPct] = useState(5);

  const agreementValue = Math.max(0, unit.totalAgreementValue || 0);
  const isAed = unit.currency === 'AED' || project.country === 'AE';
  const currencySymbol = isAed ? 'AED ' : '₹';

  if (isPriceHidden || isCostSheetHidden || agreementValue <= 0) {
    return (
      <section className="space-y-3">
        <h2 className="text-[20px] sm:text-[22px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
          Financial Calculators
        </h2>
        <div className="p-5 rounded-2xl border border-black/[0.07] dark:border-white/10 bg-[#F6F5F2] dark:bg-[#16161B] flex items-start gap-3 text-[14px] text-[#4A4642] dark:text-[#B5B0AA]">
          <Lock className="w-4 h-4 shrink-0 mt-0.5 text-[#4A4642] dark:text-[#B5B0AA]" />
          <p className="leading-relaxed">
            Monthly EMI, stamp duty, GST, and cost sheet estimators are hidden on this shared link per the seller or advisor sharing policy. Request full pricing above for an itemized sheet.
          </p>
        </div>
      </section>
    );
  }

  // EMI computation
  const downPaymentAmount = Math.round((agreementValue * downPaymentPct) / 100);
  const loanPrincipal = Math.max(0, agreementValue - downPaymentAmount);
  const monthlyRate = interestRatePct / 12 / 100;
  const totalMonths = tenureYears * 12;
  const monthlyEmi =
    monthlyRate > 0 && totalMonths > 0
      ? Math.round(
          (loanPrincipal * monthlyRate * Math.pow(1 + monthlyRate, totalMonths)) /
            (Math.pow(1 + monthlyRate, totalMonths) - 1)
        )
      : totalMonths > 0
        ? Math.round(loanPrincipal / totalMonths)
        : 0;
  const totalPayable = monthlyEmi * totalMonths;
  const totalInterest = Math.max(0, totalPayable - loanPrincipal);
  const principalSharePct = totalPayable > 0 ? Math.round((loanPrincipal / totalPayable) * 100) : 100;

  // All-Inclusive Indian Cost Breakdown computation
  const activePreset =
    presets.find((p) => p.code === selectedStateCode) || presets[0] || BUILTIN_INDIAN_TAX_PRESETS[0];
  const circleRateRate =
    unit.circleRatePerSqFt || project.taxOverrides?.circleRatePerSqFt || taxContext?.taxProfile?.defaultCircleRatePerSqFt || 0;
  const circleRateFloorValue = circleRateRate > 0 ? Math.round(effectiveAreaSqFt * circleRateRate) : 0;
  const stampBaseValue = Math.max(agreementValue, circleRateFloorValue);
  const effectiveStampPct = Math.max(
    0,
    activePreset.stampDutyPct - (femaleBuyerRebate ? activePreset.femaleBuyerRebatePct : 0)
  );
  const stampDutyAmount = Math.round((stampBaseValue * effectiveStampPct) / 100);
  const rawRegistration = Math.round((stampBaseValue * activePreset.registrationPct) / 100);
  const registrationAmount =
    activePreset.registrationCap > 0
      ? Math.min(rawRegistration, activePreset.registrationCap)
      : rawRegistration;

  let gstPct = 0;
  if (category === 'Agricultural' || unit.isOcReceived) {
    gstPct = 0;
  } else if (category === 'Corporate') {
    gstPct = activePreset.commercialGstPct;
  } else {
    gstPct = activePreset.underConstructionGstPct;
  }
  const gstAmount = Math.round((agreementValue * gstPct) / 100);
  const totalOnRoadCost = agreementValue + stampDutyAmount + registrationAmount + gstAmount;

  // All-Inclusive UAE (AED) Transfer Fee computation
  const dldTransferFee = Math.round(agreementValue * 0.04);
  const trusteeFee = 4200;
  const totalAedCost = agreementValue + dldTransferFee + trusteeFee;

  // Commercial Yield computation
  const monthlyGrossRent = rentPerSqFt * effectiveAreaSqFt;
  const annualGrossRent = monthlyGrossRent * 12;
  const annualCamCost = (unit.camPerSqFt || 0) * effectiveAreaSqFt * 12;
  const netAnnualYieldIncome = Math.max(0, annualGrossRent - annualCamCost);
  const grossYieldPct = agreementValue > 0 ? Number(((annualGrossRent / agreementValue) * 100).toFixed(2)) : 0;
  const netYieldPct = agreementValue > 0 ? Number(((netAnnualYieldIncome / agreementValue) * 100).toFixed(2)) : 0;
  const paybackYears = netAnnualYieldIncome > 0 ? Number((agreementValue / netAnnualYieldIncome).toFixed(1)) : 0;
  const year5MonthlyRent = Math.round(monthlyGrossRent * Math.pow(1 + escalationPct / 100, 5));

  const tabs: Array<{ id: 'emi' | 'cost' | 'yield'; label: string }> = [
    { id: 'emi', label: 'Loan EMI' },
    { id: 'cost', label: 'All-Inclusive Cost' },
    ...(showCommercialTab ? [{ id: 'yield' as const, label: 'Lease Yield' }] : [])
  ];

  const renderTickRow = (
    ticks: number[],
    currentVal: number,
    onSelect: (val: number) => void,
    formatTick: (val: number) => string
  ) => (
    <div className="flex items-center justify-between gap-2 pt-1">
      {ticks.map((tick) => {
        const isActive = Math.abs(currentVal - tick) < 0.05;
        return (
          <button
            key={tick}
            type="button"
            onClick={() => onSelect(tick)}
            className={`${styles.tactileButton} px-1.5 py-0.5 rounded text-[12px] tabular-nums cursor-pointer ${
              isActive
                ? 'font-semibold text-[#181715] dark:text-[#F5F4F2]'
                : 'text-[#4A4642]/80 dark:text-[#B5B0AA]/80 hover:text-[#181715] dark:hover:text-[#F5F4F2]'
            }`}
          >
            {formatTick(tick)}
          </button>
        );
      })}
    </div>
  );

  const tabSwitcher = (
    <div className={`${styles.segmentedTrack} inline-flex items-center p-1 rounded-xl self-start`}>
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`${styles.tactileButton} relative px-3.5 min-h-[34px] rounded-lg text-[13px] font-medium cursor-pointer`}
          >
            {active && (
              <motion.span
                layoutId="public-calc-tab"
                transition={TAB_SPRING}
                className="absolute inset-0 rounded-lg bg-white dark:bg-[#23242C] shadow-[0_1px_4px_rgba(24,23,21,0.12)]"
              />
            )}
            <span
              className={`relative z-10 ${
                active
                  ? 'text-[#181715] dark:text-white font-semibold'
                  : 'text-[#4A4642] dark:text-[#D4D4D8]'
              }`}
            >
              {tab.label}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    <MotionConfig reducedMotion="user">
      <PublicMobileAccordion
        title="Loan & Cost Calculators"
        subtitle={
          isAed
            ? 'Estimate monthly mortgage EMI and Dubai Land Department transfer fees before booking'
            : 'Estimate monthly EMI and statutory stamp duty, registration, and GST before booking'
        }
        summary={
          isAed
            ? 'Monthly mortgage EMI & DLD transfer fees'
            : 'Monthly EMI, stamp duty, registration & GST'
        }
        defaultOpenMobile={false}
        headerAction={tabSwitcher}
      >

        <div className="rounded-[20px] bg-[#F6F5F2] dark:bg-[#16161B] p-5 sm:p-7">
          <AnimatePresence mode="wait">
            {activeTab === 'emi' && (
              <motion.div
                key="calc-tab-emi"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 md:grid-cols-12 gap-7 items-center"
              >
                {/* Sliders */}
                <div className="md:col-span-7 space-y-5">
                  <div className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-[14px]">
                      <label htmlFor="calc-downpayment" className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                        Down Payment ({downPaymentPct}%)
                      </label>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                        {formatMoneyCompact(downPaymentAmount, unit.currency)}
                      </span>
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="absolute inset-x-0 h-[6px] rounded-full bg-black/[0.1] dark:bg-white/[0.14] pointer-events-none overflow-hidden">
                        <div
                          className="h-full bg-[#C8410B] dark:bg-[#F97316] rounded-full transition-[width] duration-200 ease-out"
                          style={{ width: `${((downPaymentPct - 10) / 50) * 100}%` }}
                        />
                      </div>
                      <input
                        id="calc-downpayment"
                        type="range"
                        min={10}
                        max={60}
                        step={5}
                        value={downPaymentPct}
                        onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                        className={`${styles.rangeInput} relative z-10`}
                      />
                    </div>
                    {renderTickRow(DOWN_PAYMENT_TICKS, downPaymentPct, setDownPaymentPct, (v) => `${v}%`)}
                  </div>

                  <div className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-[14px]">
                      <label htmlFor="calc-interest" className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                        Interest Rate (p.a.)
                      </label>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                        {interestRatePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="absolute inset-x-0 h-[6px] rounded-full bg-black/[0.1] dark:bg-white/[0.14] pointer-events-none overflow-hidden">
                        <div
                          className="h-full bg-[#C8410B] dark:bg-[#F97316] rounded-full transition-[width] duration-200 ease-out"
                          style={{ width: `${((interestRatePct - 6.5) / 7.5) * 100}%` }}
                        />
                      </div>
                      <input
                        id="calc-interest"
                        type="range"
                        min={6.5}
                        max={14}
                        step={0.1}
                        value={interestRatePct}
                        onChange={(e) => setInterestRatePct(Number(e.target.value))}
                        className={`${styles.rangeInput} relative z-10`}
                      />
                    </div>
                    {renderTickRow(INTEREST_TICKS, interestRatePct, setInterestRatePct, (v) => `${v.toFixed(1)}%`)}
                  </div>

                  <div className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-[14px]">
                      <label htmlFor="calc-tenure" className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                        Loan Tenure
                      </label>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                        {tenureYears} years
                      </span>
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="absolute inset-x-0 h-[6px] rounded-full bg-black/[0.1] dark:bg-white/[0.14] pointer-events-none overflow-hidden">
                        <div
                          className="h-full bg-[#C8410B] dark:bg-[#F97316] rounded-full transition-[width] duration-200 ease-out"
                          style={{ width: `${((tenureYears - 5) / 25) * 100}%` }}
                        />
                      </div>
                      <input
                        id="calc-tenure"
                        type="range"
                        min={5}
                        max={30}
                        step={1}
                        value={tenureYears}
                        onChange={(e) => setTenureYears(Number(e.target.value))}
                        className={`${styles.rangeInput} relative z-10`}
                      />
                    </div>
                    {renderTickRow(TENURE_TICKS, tenureYears, setTenureYears, (v) => `${v} yrs`)}
                  </div>
                </div>

                {/* Output Summary */}
                <div className="md:col-span-5 rounded-2xl bg-white dark:bg-[#1A1A20] p-5 sm:p-6 shadow-[0_2px_12px_rgba(24,23,21,0.05)] border border-black/[0.05] dark:border-white/[0.08] space-y-4">
                  <div>
                    <span className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] block">
                      Estimated Monthly EMI
                    </span>
                    <span className="text-[26px] leading-tight font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums mt-0.5 block">
                      {formatMoneyFull(monthlyEmi, unit.currency)}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="h-2 w-full rounded bg-black/[0.08] dark:bg-white/10 overflow-hidden flex">
                      <div
                        className="h-full bg-[#C8410B] dark:bg-[#F97316] transition-[width] duration-200 ease-out"
                        style={{ width: `${principalSharePct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] tabular-nums">
                      <span>Principal ({principalSharePct}%)</span>
                      <span>Interest ({100 - principalSharePct}%)</span>
                    </div>
                  </div>

                  <div className="space-y-2.5 text-[14px] pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07] tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Loan Amount</span>
                      <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(loanPrincipal, unit.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Total Interest</span>
                      <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(totalInterest, unit.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Total Repayment</span>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(totalPayable, unit.currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'cost' && (
              <motion.div
                key="calc-tab-cost"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                {isAed ? (
                  <>
                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1A20] divide-y divide-black/[0.05] dark:divide-white/[0.06] text-[14px] tabular-nums overflow-hidden">
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">Agreement Value</span>
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(agreementValue, 'AED')}
                        </span>
                      </div>
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                          DLD Transfer Fee (4%)
                        </span>
                        <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(dldTransferFee, 'AED')}
                        </span>
                      </div>
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                          Registration Trustee &amp; Admin Fee
                        </span>
                        <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(trusteeFee, 'AED')}
                        </span>
                      </div>
                      <div className="px-5 py-4 flex justify-between items-center bg-[#F6F5F2]/80 dark:bg-[#141418]">
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          Estimated All-Inclusive Outflow
                        </span>
                        <span className="text-[17px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(totalAedCost, 'AED')}
                        </span>
                      </div>
                    </div>
                    <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] leading-relaxed">
                      Includes standard 4% Dubai Land Department transfer fee and Trustee administration fee.
                    </p>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <div>
                        <label
                          htmlFor="calc-state-preset"
                          className="block text-[13px] font-medium text-[#181715] dark:text-[#E7E5E4] mb-1.5"
                        >
                          State Stamp Duty &amp; Registration Preset
                        </label>
                        <select
                          id="calc-state-preset"
                          value={activePreset.code}
                          onChange={(e) => setSelectedStateCode(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-black/[0.08] dark:border-white/12 bg-white dark:bg-[#1A1A20] text-[14px] text-[#181715] dark:text-[#F5F4F2] focus:border-[#C8410B]/45 dark:focus:border-[#FB923C]/45 focus:outline-none transition-colors"
                        >
                          {presets.map((p) => (
                            <option key={p.code} value={p.code}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      {activePreset.femaleBuyerRebatePct > 0 && (
                        <label className="flex items-center gap-2.5 py-2.5 text-[13.5px] font-medium text-[#181715] dark:text-[#E7E5E4] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={femaleBuyerRebate}
                            onChange={(e) => setFemaleBuyerRebate(e.target.checked)}
                            className="w-4 h-4 rounded accent-[#C8410B]"
                          />
                          <span>Apply Female Buyer Rebate ({activePreset.femaleBuyerRebatePct}% Stamp Duty)</span>
                        </label>
                      )}
                    </div>

                    <div className="rounded-2xl border border-black/[0.07] dark:border-white/10 bg-white dark:bg-[#1A1A20] divide-y divide-black/[0.05] dark:divide-white/[0.06] text-[14px] tabular-nums overflow-hidden">
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">Agreement Value</span>
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(agreementValue, unit.currency)}
                        </span>
                      </div>
                      {circleRateFloorValue > agreementValue && (
                        <div className="px-5 py-3.5 flex justify-between items-center text-[#4A4642] dark:text-[#B5B0AA]">
                          <span>Circle Rate Guidance Floor (Stamp Base)</span>
                          <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                            {formatMoneyFull(circleRateFloorValue, unit.currency)}
                          </span>
                        </div>
                      )}
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                          Stamp Duty ({effectiveStampPct.toFixed(1)}%)
                        </span>
                        <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(stampDutyAmount, unit.currency)}
                        </span>
                      </div>
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                          Registration ({activePreset.registrationPct}%
                          {activePreset.registrationCap > 0
                            ? `, capped at ₹${activePreset.registrationCap.toLocaleString('en-IN')}`
                            : ''}
                          )
                        </span>
                        <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(registrationAmount, unit.currency)}
                        </span>
                      </div>
                      <div className="px-5 py-3.5 flex justify-between items-center">
                        <span className="text-[#4A4642] dark:text-[#B5B0AA]">
                          GST ({gstPct}%{unit.isOcReceived ? ' · OC Exempt' : ''})
                        </span>
                        <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(gstAmount, unit.currency)}
                        </span>
                      </div>
                      <div className="px-5 py-4 flex justify-between items-center bg-[#F6F5F2]/80 dark:bg-[#141418]">
                        <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          Estimated All-Inclusive Outflow
                        </span>
                        <span className="text-[17px] font-semibold text-[#181715] dark:text-[#F5F4F2]">
                          {formatMoneyFull(totalOnRoadCost, unit.currency)}
                        </span>
                      </div>
                    </div>

                    <p className="text-[12.5px] text-[#4A4642] dark:text-[#B5B0AA] leading-relaxed">
                      {activePreset.notes}
                    </p>
                  </>
                )}
              </motion.div>
            )}

            {activeTab === 'yield' && showCommercialTab && (
              <motion.div
                key="calc-tab-yield"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-1 md:grid-cols-12 gap-7 items-center"
              >
                <div className="md:col-span-7 space-y-5">
                  <div className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-[14px]">
                      <label htmlFor="calc-rent-sqft" className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                        Expected Monthly Rent / sq.ft
                      </label>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                        {currencySymbol}
                        {rentPerSqFt.toLocaleString(isAed ? 'en-US' : 'en-IN')} / sq.ft
                      </span>
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="absolute inset-x-0 h-[6px] rounded-full bg-black/[0.1] dark:bg-white/[0.14] pointer-events-none overflow-hidden">
                        <div
                          className="h-full bg-[#C8410B] dark:bg-[#F97316] rounded-full transition-[width] duration-200 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, ((rentPerSqFt - 40) / 410) * 100))}%`
                          }}
                        />
                      </div>
                      <input
                        id="calc-rent-sqft"
                        type="range"
                        min={40}
                        max={450}
                        step={5}
                        value={rentPerSqFt}
                        onChange={(e) => setRentPerSqFt(Number(e.target.value))}
                        className={`${styles.rangeInput} relative z-10`}
                      />
                    </div>
                    {renderTickRow(RENT_TICKS, rentPerSqFt, setRentPerSqFt, (v) => `${currencySymbol}${v}`)}
                  </div>

                  <div className="space-y-1.5 group">
                    <div className="flex items-center justify-between text-[14px]">
                      <label htmlFor="calc-escalation" className="font-medium text-[#181715] dark:text-[#E7E5E4]">
                        Annual Lease Escalation
                      </label>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2] tabular-nums">
                        {escalationPct}% / yr
                      </span>
                    </div>
                    <div className="relative h-6 flex items-center">
                      <div className="absolute inset-x-0 h-[6px] rounded-full bg-black/[0.1] dark:bg-white/[0.14] pointer-events-none overflow-hidden">
                        <div
                          className="h-full bg-[#C8410B] dark:bg-[#F97316] rounded-full transition-[width] duration-200 ease-out"
                          style={{
                            width: `${Math.min(100, Math.max(0, (escalationPct / 15) * 100))}%`
                          }}
                        />
                      </div>
                      <input
                        id="calc-escalation"
                        type="range"
                        min={0}
                        max={15}
                        step={1}
                        value={escalationPct}
                        onChange={(e) => setEscalationPct(Number(e.target.value))}
                        className={`${styles.rangeInput} relative z-10`}
                      />
                    </div>
                    {renderTickRow(ESCALATION_TICKS, escalationPct, setEscalationPct, (v) => `${v}%`)}
                  </div>
                </div>

                <div className="md:col-span-5 rounded-2xl bg-white dark:bg-[#1A1A20] p-5 sm:p-6 shadow-[0_2px_12px_rgba(24,23,21,0.05)] border border-black/[0.05] dark:border-white/[0.08] space-y-3 text-[14px] tabular-nums">
                  <div>
                    <span className="text-[13px] text-[#4A4642] dark:text-[#B5B0AA] block">Gross Annual Yield</span>
                    <span className="text-[26px] leading-tight font-semibold text-[#181715] dark:text-[#F5F4F2] mt-0.5 block">
                      {grossYieldPct}% p.a.
                    </span>
                  </div>
                  <div className="space-y-2.5 pt-2.5 border-t border-black/[0.06] dark:border-white/[0.07]">
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Monthly Gross Rent</span>
                      <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(monthlyGrossRent, unit.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Net Yield (Post CAM)</span>
                      <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">{netYieldPct}%</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Projected Year 5 Monthly</span>
                      <span className="font-medium text-[#181715] dark:text-[#F5F4F2]">
                        {formatMoneyCompact(year5MonthlyRent, unit.currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#4A4642] dark:text-[#B5B0AA]">Estimated Payback</span>
                      <span className="font-semibold text-[#181715] dark:text-[#F5F4F2]">
                        {paybackYears} years
                      </span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </PublicMobileAccordion>
    </MotionConfig>
  );
};
