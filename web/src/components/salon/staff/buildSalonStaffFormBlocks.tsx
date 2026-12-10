'use client';

import React, { useMemo, useState } from 'react';
import {
  SalonService,
  SalonStaff,
  SalonStaffCommissionRule,
} from '@/types/salon';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonTimePicker } from '../shared/SalonTimePicker';
import { SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { CheckCircle2, FileSearch, FileText, Plus, Upload, X } from 'lucide-react';
import {
  BLOOD_GROUP_OPTIONS,
  DOC_SLOT_DEFINITIONS,
  EMPLOYMENT_TYPES,
  GENDER_OPTIONS,
  STAFF_ROLE_OPTIONS,
  StaffFormState,
  WEEKDAY_OPTIONS,
  calculateAgeFromDob,
  computeNetShiftHours,
  readFileAsAttachment,
} from './salonStaffHelpers';
import { StaffDocumentPreviewTarget } from './SalonDocumentPreviewModal';

const SLATE_INPUT_CLASS =
  'w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-3 py-1.5 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white';

const COMPACT_SLATE_INPUT_CLASS =
  'w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-8 px-2.5 py-1 rounded-xl text-base sm:text-xs bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white tabular-nums';

const FALLBACK_SERVICE_CATEGORIES = [
  'Haircuts & Styling',
  'Hair Color & Balayage',
  'Keratin & Hair Spa',
  'Facial & Skin Aesthetics',
  'Bridal & Makeup',
  'Nail Studio & Lashes',
  'Spa & Body',
];

const SalonStaffCommissionRuleBuilder: React.FC<{
  commissionRate: string;
  commissionRules: SalonStaffCommissionRule[];
  servicesCatalog: SalonService[];
  onAddOrUpdateRule: (rule: SalonStaffCommissionRule) => void;
  onRemoveRule: (index: number) => void;
}> = ({
  commissionRate,
  commissionRules,
  servicesCatalog,
  onAddOrUpdateRule,
  onRemoveRule,
}) => {
  const categoryOptions = useMemo(() => {
    const cats = new Set<string>(FALLBACK_SERVICE_CATEGORIES);
    servicesCatalog.forEach((s) => {
      if (s.category?.trim()) cats.add(s.category.trim());
    });
    return Array.from(cats).sort();
  }, [servicesCatalog]);

  const serviceOptions = useMemo(
    () =>
      [...servicesCatalog].sort((a, b) =>
        `${a.category} ${a.name}`.localeCompare(`${b.category} ${b.name}`)
      ),
    [servicesCatalog]
  );

  const [selectedValue, setSelectedValue] = useState<string>('');
  const [draftRate, setDraftRate] = useState<string>('');

  const handleAddRule = () => {
    const picked = selectedValue.trim();
    const numeric = Number(draftRate);
    if (!picked || draftRate.trim() === '' || !Number.isFinite(numeric)) return;
    const clampedRate = Math.min(100, Math.max(0, Math.round(numeric * 100) / 100));

    if (picked.startsWith('cat::')) {
      const catName = picked.slice(5);
      onAddOrUpdateRule({
        targetType: 'category',
        targetName: catName,
        rate: clampedRate,
      });
    } else if (picked.startsWith('srv::')) {
      const srvKey = picked.slice(5);
      const matched = serviceOptions.find(
        (s) => s._id === srvKey || s.name === srvKey
      );
      if (!matched) return;
      onAddOrUpdateRule({
        targetType: 'service',
        targetId: matched._id,
        targetName: matched.name,
        rate: clampedRate,
      });
    }
    setSelectedValue('');
    setDraftRate('');
  };

  const hasBase = commissionRate.trim() !== '';

  return (
    <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
          Specific Service / Category Overrides
        </span>
        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
          {hasBase ? 'Overrides Base % (Non-stacking)' : 'Specific Only (Others 0%)'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_68px_auto] gap-1.5 items-stretch sm:items-center">
        <SalonSelect
          value={selectedValue}
          onChange={(e) => setSelectedValue(e.target.value)}
          className={COMPACT_SLATE_INPUT_CLASS}
        >
          <option value="">Select service or category</option>
          <optgroup label="Service Categories">
            {categoryOptions.map((cat) => (
              <option key={`cat::${cat}`} value={`cat::${cat}`}>
                Category: {cat}
              </option>
            ))}
          </optgroup>
          {serviceOptions.length > 0 && (
            <optgroup label="Specific Services">
              {serviceOptions.map((srv) => (
                <option key={`srv::${srv._id}`} value={`srv::${srv._id}`}>
                  {srv.name} (₹{srv.price})
                </option>
              ))}
            </optgroup>
          )}
        </SalonSelect>

        <input
          type="number"
          min="0"
          max="100"
          step="0.5"
          placeholder="%"
          value={draftRate}
          onChange={(e) => setDraftRate(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddRule();
            }
          }}
          aria-label="Specific override commission percentage"
          className={COMPACT_SLATE_INPUT_CLASS}
        />

        <button
          type="button"
          onClick={handleAddRule}
          disabled={!selectedValue || draftRate.trim() === ''}
          className="tahoe-touch-target min-h-[40px] sm:min-h-0 h-auto py-1.5 sm:py-0 sm:h-8 px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 disabled:opacity-45 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer shrink-0"
        >
          <Plus className="w-3 h-3" />
          <span>Add</span>
        </button>
      </div>

      {commissionRules.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {commissionRules.map((rule, idx) => (
            <span
              key={`${rule.targetType}-${rule.targetId || rule.targetName}-${idx}`}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/90 dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-[10.5px] font-medium text-slate-800 dark:text-slate-200"
            >
              <span className="text-[9.5px] font-bold uppercase text-teal-700 dark:text-teal-400">
                {rule.targetType === 'category' ? 'Cat' : 'Svc'}
              </span>
              <span className="whitespace-normal break-words">{rule.targetName}</span>
              <span className="font-bold tabular-nums text-teal-700 dark:text-teal-300">
                {rule.rate}%
              </span>
              <button
                type="button"
                onClick={() => onRemoveRule(idx)}
                aria-label={`Remove ${rule.targetName} rule`}
                className="tahoe-touch-target w-6 h-6 sm:w-auto sm:h-auto inline-flex items-center justify-center p-0.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 transition cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-snug">
          Optional: leave All Services blank above to pay commission only on listed items.
        </p>
      )}
    </div>
  );
};

export function buildSalonStaffFormBlocks(params: {
  formData: StaffFormState;
  setFormData: React.Dispatch<React.SetStateAction<StaffFormState>>;
  servicesCatalog?: SalonService[];
  onSectionNotice?: (msg: string) => void;
  onPreviewDocument?: (target: StaffDocumentPreviewTarget) => void;
}): SalonPagedFormBlock[] {
  const {
    formData,
    setFormData,
    servicesCatalog = [],
    onSectionNotice,
    onPreviewDocument,
  } = params;
  const age = calculateAgeFromDob(formData.dateOfBirth);
  const netHrs = computeNetShiftHours(
    formData.shiftStart,
    formData.shiftEnd,
    Number(formData.breakMinutesDefault || 60)
  );
  const weeklyProjected = Math.round(netHrs * 6 * 10) / 10;

  const grossAmount = Math.max(0, Number(formData.salaryBase || 0));
  const minBasicFloor = Math.round(grossAmount * 0.5);
  const basicPct = grossAmount > 0 ? Math.round((formData.basicWage / grossAmount) * 100) : 50;
  const isBasicBelowFloor = grossAmount > 0 && formData.basicWage < minBasicFloor;

  const updateSalaryBase = (nextBase: number) => {
    const safe = Math.max(0, Math.round(Number(nextBase) || 0));
    const basicWage = Math.round(safe * 0.5);
    const hraAllowance = Math.round(safe * 0.3);
    const otherAllowance = Math.max(0, safe - basicWage - hraAllowance);
    const professionalTax =
      formData.employmentType === 'Consultant' ? 0 : safe >= 15000 ? 200 : safe >= 10000 ? 150 : 0;
    const esicEnabled = formData.employmentType === 'Full-Time' && safe > 0 && safe <= 21000;
    setFormData((prev) => ({
      ...prev,
      salaryBase: safe,
      basicWage,
      hraAllowance,
      otherAllowance,
      professionalTax,
      esicEnabled,
    }));
  };

  const updateSalaryComponent = (
    field: 'basicWage' | 'hraAllowance' | 'otherAllowance',
    rawValue: string
  ) => {
    const parsed = Math.max(0, Math.round(Number(rawValue) || 0));
    setFormData((prev) => {
      const nextBasic = field === 'basicWage' ? parsed : prev.basicWage;
      const nextHra = field === 'hraAllowance' ? parsed : prev.hraAllowance;
      const nextOther = field === 'otherAllowance' ? parsed : prev.otherAllowance;
      const nextGross = nextBasic + nextHra + nextOther;
      return {
        ...prev,
        basicWage: nextBasic,
        hraAllowance: nextHra,
        otherAllowance: nextOther,
        salaryBase: nextGross,
      };
    });
  };

  const applyStandardSplit = () => {
    updateSalaryBase(formData.salaryBase);
  };

  const handleSlotUpload = async (
    slotKey: keyof NonNullable<SalonStaff['documents']>,
    slotLabel: string,
    accept: string,
    file?: File | null
  ) => {
    if (!file) return;
    try {
      const attachment = await readFileAsAttachment(file);
      setFormData((prev) => ({
        ...prev,
        documents: {
          ...prev.documents,
          [slotKey]: attachment,
        },
      }));
      onPreviewDocument?.({
        slotKey,
        slotLabel,
        doc: attachment,
        accept,
      });
    } catch (err) {
      onSectionNotice?.(err instanceof Error ? err.message : 'Could not read selected file');
    }
  };

  return [
    // =========================================================================
    // PAGE 1 — Personal Details (All personal & emergency details cleanly grouped)
    // =========================================================================
    {
      id: 'staff-p1-identity',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Full Name (As Per Aadhaar) *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Meera Thomas"
              value={formData.name}
              onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Mobile Phone *
            </label>
            <input
              type="tel"
              required
              data-salon-phone="true"
              placeholder="+91 98200 09001"
              value={formData.phone}
              onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p1-guardian-dob',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Father&apos;s / Spouse&apos;s Name
            </label>
            <input
              type="text"
              placeholder="Legal guardian name"
              value={formData.fatherOrSpouseName}
              onChange={(e) => setFormData((p) => ({ ...p, fatherOrSpouseName: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
          <div className="flex flex-col justify-end">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                Date of Birth
              </label>
              {age !== null && (
                <span className="text-[10.5px] font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                  {age} yrs
                </span>
              )}
            </div>
            <SalonDatePicker
              value={formData.dateOfBirth}
              onValueChange={(val) => {
                if (val) setFormData((p) => ({ ...p, dateOfBirth: val }));
              }}
              aria-label="Staff date of birth"
              className={`${SLATE_INPUT_CLASS} cursor-pointer`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p1-gender-blood',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Gender
            </label>
            <SalonSelect
              value={formData.gender}
              onChange={(e) =>
                setFormData((p) => ({ ...p, gender: e.target.value as StaffFormState['gender'] }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 cursor-pointer`}
            >
              {GENDER_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </SalonSelect>
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Blood Group
            </label>
            <SalonSelect
              value={formData.bloodGroup}
              onChange={(e) => setFormData((p) => ({ ...p, bloodGroup: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5 cursor-pointer`}
            >
              {BLOOD_GROUP_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </SalonSelect>
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p1-address',
      content: (
        <div>
          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
            Residential Address
          </label>
          <input
            type="text"
            placeholder="House / Flat No, Street, City, PIN"
            value={formData.currentAddress}
            onChange={(e) => setFormData((p) => ({ ...p, currentAddress: e.target.value }))}
            className={SLATE_INPUT_CLASS}
          />
        </div>
      ),
    },
    {
      id: 'staff-p1-emergency',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Emergency Contact
            </label>
            <input
              type="text"
              placeholder="Contact Name"
              value={formData.emergencyName}
              onChange={(e) => setFormData((p) => ({ ...p, emergencyName: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Relation
            </label>
            <input
              type="text"
              placeholder="Parent / Spouse"
              value={formData.emergencyRelation}
              onChange={(e) => setFormData((p) => ({ ...p, emergencyRelation: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              SOS Phone
            </label>
            <input
              type="tel"
              data-salon-phone="true"
              placeholder="+91 98450 12345"
              value={formData.emergencyPhone}
              onChange={(e) => setFormData((p) => ({ ...p, emergencyPhone: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
        </div>
      ),
    },

    // =========================================================================
    // PAGE 2 — Role, Shift Window & Floor Work Details
    // =========================================================================
    {
      id: 'staff-p2-role-station',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Role &amp; Designation *
            </label>
            <SalonSelect
              required
              data-field-label="Role & Designation"
              value={formData.role}
              onChange={(e) => setFormData((p) => ({ ...p, role: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} cursor-pointer`}
            >
              {STAFF_ROLE_OPTIONS.filter((r) => r !== 'All').map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </SalonSelect>
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Assigned Chair / Suite *
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Station 1, Spa Suite 1"
              value={formData.chairNumber}
              onChange={(e) => setFormData((p) => ({ ...p, chairNumber: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p2-employment-join',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Employment Type
            </label>
            <SalonSelect
              value={formData.employmentType}
              onChange={(e) =>
                setFormData((p) => ({
                  ...p,
                  employmentType: e.target.value as StaffFormState['employmentType'],
                }))
              }
              className={`${SLATE_INPUT_CLASS} cursor-pointer`}
            >
              {EMPLOYMENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SalonSelect>
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Joining Date
            </label>
            <SalonDatePicker
              value={formData.joiningDate}
              onValueChange={(val) => {
                if (val) setFormData((p) => ({ ...p, joiningDate: val }));
              }}
              aria-label="Joining date"
              className={`${SLATE_INPUT_CLASS} cursor-pointer`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p2-shift-window',
      content: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              Shift Window &amp; Weekly Off
            </span>
            <span
              className={`font-semibold tabular-nums ${
                netHrs <= 9 && weeklyProjected <= 48
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {netHrs}h/day · {weeklyProjected}h/wk
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <div className="min-w-0">
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Start Time
              </label>
              <SalonTimePicker
                value={formData.shiftStart}
                onValueChange={(val) => setFormData((p) => ({ ...p, shiftStart: val }))}
                step={900}
                aria-label="Shift start time"
                className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-slate-200 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                End Time
              </label>
              <SalonTimePicker
                value={formData.shiftEnd}
                onValueChange={(val) => setFormData((p) => ({ ...p, shiftEnd: val }))}
                step={900}
                aria-label="Shift end time"
                className="w-full min-h-[44px] sm:min-h-[34px] h-9 px-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-slate-200 cursor-pointer"
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Weekly Off
              </label>
              <SalonSelect
                value={formData.weeklyOffDay}
                onChange={(e) =>
                  setFormData((p) => ({
                    ...p,
                    weeklyOffDay: e.target.value as StaffFormState['weeklyOffDay'],
                  }))
                }
                className="w-full min-h-[44px] sm:min-h-[34px] h-9 px-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                {WEEKDAY_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </SalonSelect>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p2-email-empcode',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="sm:col-span-2 flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Work Email
            </label>
            <input
              type="email"
              placeholder="meera.t@tharosalon.com"
              value={formData.email}
              onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Emp Code
            </label>
            <input
              type="text"
              placeholder="EMP-SLN-101"
              value={formData.employeeCode}
              onChange={(e) => setFormData((p) => ({ ...p, employeeCode: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2 tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p2-specialties-break',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="sm:col-span-2 flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Specialties (Comma Separated)
            </label>
            <input
              type="text"
              placeholder="Keratin, Balayage, Bridal"
              value={formData.specialties}
              onChange={(e) => setFormData((p) => ({ ...p, specialties: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Break (m)
            </label>
            <input
              type="number"
              min="0"
              max="180"
              step="15"
              value={formData.breakMinutesDefault}
              onChange={(e) =>
                setFormData((p) => ({ ...p, breakMinutesDefault: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2 tabular-nums`}
            />
          </div>
        </div>
      ),
    },

    // =========================================================================
    // PAGE 3 — Salary Split (Editable), Optional Service Commissions, Bank & KYC
    // =========================================================================
    {
      id: 'staff-p3-salary-comm',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Monthly Gross (₹)
            </label>
            <input
              type="number"
              min="0"
              step="500"
              value={formData.salaryBase}
              onChange={(e) => updateSalaryBase(Number(e.target.value))}
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              All Services Comm (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.5"
              placeholder="Optional e.g. 10"
              value={formData.commissionRate}
              onChange={(e) =>
                setFormData((p) => ({ ...p, commissionRate: e.target.value }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p3-commission-rules',
      content: (
        <SalonStaffCommissionRuleBuilder
          commissionRate={formData.commissionRate}
          commissionRules={formData.commissionRules}
          servicesCatalog={servicesCatalog}
          onAddOrUpdateRule={(rule) =>
            setFormData((p) => {
              const filtered = p.commissionRules.filter(
                (r) =>
                  !(
                    r.targetType === rule.targetType &&
                    ((r.targetId && rule.targetId && r.targetId === rule.targetId) ||
                      r.targetName.trim().toLowerCase() === rule.targetName.trim().toLowerCase())
                  )
              );
              return { ...p, commissionRules: [...filtered, rule] };
            })
          }
          onRemoveRule={(idx) =>
            setFormData((p) => ({
              ...p,
              commissionRules: p.commissionRules.filter((_, i) => i !== idx),
            }))
          }
        />
      ),
    },
    {
      id: 'staff-p3-editable-breakdown',
      content: (
        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10.5px]">
            <span
              className={`font-semibold tabular-nums ${
                isBasicBelowFloor
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {isBasicBelowFloor
                ? `Basic ${basicPct}% (50% min ₹${minBasicFloor.toLocaleString('en-IN')} applies on save)`
                : `Salary Split · Basic ${basicPct}% of Gross`}
            </span>
            <button
              type="button"
              onClick={applyStandardSplit}
              className="tahoe-touch-target text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline shrink-0 cursor-pointer"
            >
              {isBasicBelowFloor ? 'Apply 50%' : '50/30/20'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Basic Wage (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={formData.basicWage}
                onChange={(e) => updateSalaryComponent('basicWage', e.target.value)}
                className={COMPACT_SLATE_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                HRA (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={formData.hraAllowance}
                onChange={(e) => updateSalaryComponent('hraAllowance', e.target.value)}
                className={COMPACT_SLATE_INPUT_CLASS}
              />
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                Allowances (₹)
              </label>
              <input
                type="number"
                min="0"
                step="100"
                value={formData.otherAllowance}
                onChange={(e) => updateSalaryComponent('otherAllowance', e.target.value)}
                className={COMPACT_SLATE_INPUT_CLASS}
              />
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p3-bank-ifsc',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Bank Name
            </label>
            <input
              type="text"
              placeholder="e.g. HDFC Bank"
              value={formData.bankName}
              onChange={(e) => setFormData((p) => ({ ...p, bankName: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              IFSC Code
            </label>
            <input
              type="text"
              placeholder="HDFC0001234"
              value={formData.ifscCode}
              onChange={(e) =>
                setFormData((p) => ({ ...p, ifscCode: e.target.value.toUpperCase() }))
              }
              className={`${SLATE_INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p3-account-upi',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Account Number
            </label>
            <input
              type="text"
              placeholder="50100XXXXXXXX"
              value={formData.accountNumber}
              onChange={(e) => setFormData((p) => ({ ...p, accountNumber: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              UPI ID
            </label>
            <input
              type="text"
              placeholder="name@okhdfcbank"
              value={formData.upiId}
              onChange={(e) => setFormData((p) => ({ ...p, upiId: e.target.value }))}
              className={SLATE_INPUT_CLASS}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p3-aadhaar-pan',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Aadhaar Number *
            </label>
            <input
              type="text"
              required
              placeholder="4821 9034 7122"
              value={formData.aadhaarNumber}
              onChange={(e) => setFormData((p) => ({ ...p, aadhaarNumber: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} tabular-nums`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              PAN Number *
            </label>
            <input
              type="text"
              required
              placeholder="AZKPV4821M"
              value={formData.panNumber}
              onChange={(e) =>
                setFormData((p) => ({ ...p, panNumber: e.target.value.toUpperCase() }))
              }
              className={`${SLATE_INPUT_CLASS} tabular-nums`}
            />
          </div>
        </div>
      ),
    },

    // =========================================================================
    // PAGE 4 — Statutory Deductions, Salon Leave Quotas, Background & Documents
    // =========================================================================
    {
      id: 'staff-p4-statutory-tax',
      content: (
        <div className="grid grid-cols-1 min-[340px]:grid-cols-2 sm:grid-cols-4 gap-2 items-end">
          <div>
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Prof. Tax (₹)
            </label>
            <input
              type="number"
              min="0"
              value={formData.professionalTax}
              onChange={(e) =>
                setFormData((p) => ({ ...p, professionalTax: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2 tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              TDS Rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="30"
              value={formData.tdsRate}
              onChange={(e) =>
                setFormData((p) => ({ ...p, tdsRate: Math.max(0, Math.min(30, Number(e.target.value))) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2 tabular-nums`}
            />
          </div>
          <div
            data-tahoe-tooltip="Mandatory for salons with 20+ staff"
            onClick={() => setFormData((p) => ({ ...p, epfEnabled: !p.epfEnabled }))}
            className="h-9 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none"
          >
            <span>EPF</span>
            <TahoeSwitch
              checked={formData.epfEnabled}
              onChange={(next) => setFormData((p) => ({ ...p, epfEnabled: next }))}
              label="Enable EPF statutory deduction"
              size="mini"
            />
          </div>
          <div
            data-tahoe-tooltip="Applicable if Gross ≤ ₹21,000 (10+ staff)"
            onClick={() => setFormData((p) => ({ ...p, esicEnabled: !p.esicEnabled }))}
            className="h-9 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none"
          >
            <span>ESIC</span>
            <TahoeSwitch
              checked={formData.esicEnabled}
              onChange={(next) => setFormData((p) => ({ ...p, esicEnabled: next }))}
              label="Enable ESIC statutory deduction"
              size="mini"
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p4-leaves',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="min-w-0">
            <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Earned Leave / Yr
            </label>
            <input
              type="number"
              min="0"
              value={formData.earnedTotal}
              onChange={(e) =>
                setFormData((p) => ({ ...p, earnedTotal: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Sick Leave / Yr
            </label>
            <input
              type="number"
              min="0"
              value={formData.sickTotal}
              onChange={(e) =>
                setFormData((p) => ({ ...p, sickTotal: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Casual Leave / Yr
            </label>
            <input
              type="number"
              min="0"
              value={formData.casualTotal}
              onChange={(e) =>
                setFormData((p) => ({ ...p, casualTotal: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'staff-p4-salon-background',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Academy / Cert
            </label>
            <input
              type="text"
              placeholder="Lakmé Academy"
              value={formData.academyName}
              onChange={(e) => setFormData((p) => ({ ...p, academyName: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Prev Salon
            </label>
            <input
              type="text"
              placeholder="Toni&Guy"
              value={formData.previousSalonName}
              onChange={(e) => setFormData((p) => ({ ...p, previousSalonName: e.target.value }))}
              className={`${SLATE_INPUT_CLASS} px-2.5`}
            />
          </div>
          <div className="flex flex-col justify-end">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Exp (Yrs)
            </label>
            <input
              type="number"
              min="0"
              step="0.5"
              value={formData.totalYears}
              onChange={(e) =>
                setFormData((p) => ({ ...p, totalYears: Math.max(0, Number(e.target.value)) }))
              }
              className={`${SLATE_INPUT_CLASS} px-2.5 tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    ...Array.from({ length: Math.ceil(DOC_SLOT_DEFINITIONS.length / 2) }, (_, chunkIdx): SalonPagedFormBlock => {
      const slotPair = DOC_SLOT_DEFINITIONS.slice(chunkIdx * 2, chunkIdx * 2 + 2);
      return {
        id: `staff-p4-document-uploads-${chunkIdx}`,
        content: (
          <div className="space-y-1.5">
            {chunkIdx === 0 && (
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>KYC &amp; HR Documents</span>
                </span>
                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Upload &amp; preview inline
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {slotPair.map((slot) => {
                const doc = formData.documents?.[slot.key];
                const hasDoc = Boolean(doc?.fileName);
                return (
                  <div
                    key={slot.key}
                    className="p-2 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 flex items-center justify-between gap-1.5"
                  >
                    <div className="min-w-0">
                      <div className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                        <span className="whitespace-normal break-words leading-tight">{slot.label}</span>
                        {hasDoc && (
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-tight mt-0.5">
                        {doc?.fileName ? doc.fileName : slot.hint}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {hasDoc && doc && onPreviewDocument && (
                        <button
                          type="button"
                          onClick={() =>
                            onPreviewDocument({
                              slotKey: slot.key,
                              slotLabel: slot.label,
                              doc,
                              accept: slot.accept,
                            })
                          }
                          aria-label={`Preview ${slot.label}`}
                          data-tahoe-tooltip="Preview Document"
                          className="tahoe-touch-target w-8 h-8 sm:w-7 sm:h-7 rounded-lg inline-flex items-center justify-center text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition cursor-pointer"
                        >
                          <FileSearch className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <label
                        aria-label={hasDoc ? `Replace ${slot.label}` : `Upload ${slot.label}`}
                        data-tahoe-tooltip={hasDoc ? 'Replace File' : 'Upload File'}
                        className="tahoe-touch-target w-8 h-8 sm:w-7 sm:h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-teal-700 dark:text-slate-400 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-white/[0.1] transition cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept={slot.accept}
                          className="hidden"
                          onChange={(e) => {
                            void handleSlotUpload(slot.key, slot.label, slot.accept, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ),
      };
    }),
  ];
}
