'use client';

import React, { useRef, useState } from 'react';
import { SalonStaff, SalonStaffDocumentAttachment } from '@/types/salon';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
} from '../shared/SalonInspectorPrimitives';
import {
  Award,
  CheckCircle2,
  Download,
  Edit2,
  FileSearch,
  FileText,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DOC_SLOT_DEFINITIONS,
  calculateAgeFromDob,
  computeNetShiftHours,
  formatIsoToDisplay,
  formatStaffCommissionSummary,
  getFloorStatusDisplay,
  isStaffKycVerified,
  readFileAsAttachment,
} from './salonStaffHelpers';
import { SALON_BENTO_STATUS_SURFACES, SALON_STATUS_BADGE_BASE } from '../shared/SalonStatusTheme';
import { StaffDocumentPreviewTarget } from './SalonDocumentPreviewModal';

interface SalonStaffDossierPanelProps {
  staff: SalonStaff;
  isBusy?: boolean;
  onClose: () => void;
  onEdit: (staff: SalonStaff) => void;
  onRequestDelete: (staff: SalonStaff, anchorRect: DOMRect | null) => void;
  onUploadDocument: (
    staff: SalonStaff,
    docKey: keyof NonNullable<SalonStaff['documents']>,
    attachment: SalonStaffDocumentAttachment
  ) => Promise<void>;
  onPreviewDocument?: (target: StaffDocumentPreviewTarget) => void;
  onNavigateToPayroll?: (staff: SalonStaff) => void;
}

const DOSSIER_CARD_CLS =
  'p-3 rounded-xl bg-white/75 dark:bg-white/[0.045] border border-slate-200/80 dark:border-white/[0.09] space-y-2';

export const SalonStaffDossierPanel: React.FC<SalonStaffDossierPanelProps> = ({
  staff,
  isBusy = false,
  onClose,
  onEdit,
  onRequestDelete,
  onUploadDocument,
  onPreviewDocument,
  onNavigateToPayroll,
}) => {
  const [tab, setTab] = useState<'overview' | 'statutory' | 'docs' | 'payroll'>('overview');
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSlotRef = useRef<keyof NonNullable<SalonStaff['documents']> | null>(null);

  const floorDisplay = getFloorStatusDisplay(staff.status);
  const age = calculateAgeFromDob(staff.dateOfBirth);
  const netShiftHrs = computeNetShiftHours(
    staff.shiftHours?.start || '09:30',
    staff.shiftHours?.end || '19:30',
    staff.breakMinutesDefault ?? 60
  );
  const weeklyHoursProjected = Math.round(netShiftHrs * 6 * 10) / 10;
  const kycVerified = isStaffKycVerified(staff);
  const salBase = Number(staff.salaryBase || 22000);
  const basicWage = staff.salaryStructure?.basicWage ?? Math.round(salBase * 0.5);
  const hraAllowance = staff.salaryStructure?.hraAllowance ?? Math.round(salBase * 0.3);
  const otherAllowance = Math.max(0, salBase - basicWage - hraAllowance);
  const earnedLeft = Math.max(0, (staff.leaveLedger?.earnedTotal ?? 15) - (staff.leaveLedger?.earnedUsed ?? 0));
  const sickLeft = Math.max(0, (staff.leaveLedger?.sickTotal ?? 12) - (staff.leaveLedger?.sickUsed ?? 0));
  const casualLeft = Math.max(0, (staff.leaveLedger?.casualTotal ?? 12) - (staff.leaveLedger?.casualUsed ?? 0));

  const triggerUploadSlot = (
    slotKey: keyof NonNullable<SalonStaff['documents']>,
    accept: string
  ) => {
    pendingSlotRef.current = slotKey;
    if (fileInputRef.current) {
      fileInputRef.current.accept = accept;
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const slotKey = pendingSlotRef.current;
    if (!file || !slotKey) return;
    setUploadingSlot(slotKey);
    try {
      const attachment = await readFileAsAttachment(file);
      await onUploadDocument(staff, slotKey, attachment);
      const slotMeta = DOC_SLOT_DEFINITIONS.find((s) => s.key === slotKey);
      if (slotMeta && onPreviewDocument) {
        onPreviewDocument({
          slotKey,
          slotLabel: slotMeta.label,
          doc: attachment,
          accept: slotMeta.accept,
        });
      }
    } finally {
      setUploadingSlot(null);
      pendingSlotRef.current = null;
    }
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={handleFileChange}
      />

      {/* Seamless Borderless Tahoe Header */}
      <div className="px-4 pt-3 pb-1.5 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <h3 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
              {staff.name}
            </h3>
            <span className={floorDisplay.badgeClass}>
              {floorDisplay.label}
            </span>
            <span
              className={`${SALON_STATUS_BADGE_BASE} ${
                kycVerified ? SALON_BENTO_STATUS_SURFACES.sage : SALON_BENTO_STATUS_SURFACES.pastelYellow
              }`}
            >
              {kycVerified ? 'KYC Verified' : 'KYC Pending'}
            </span>
          </div>
          <p className="text-[11.5px] font-medium text-teal-700 dark:text-teal-400 whitespace-normal break-words leading-snug mt-0.5 tabular-nums">
            {staff.role}
            {staff.employeeCode ? ` | ${staff.employeeCode}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close staff dossier"
          className="tahoe-touch-target w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 4-Tab Segmented Pill Bar */}
      <div className="px-4 pb-2 shrink-0">
        <SalonSegmentedControl<'overview' | 'statutory' | 'docs' | 'payroll'>
          layoutId={`staff-dossier-tabs-${staff._id}`}
          ariaLabel="Staff dossier sections"
          compact={false}
          shape="rect"
          equalWidth={false}
          className="w-full overflow-x-auto overscroll-x-contain scrollbar-none"
          buttonClassName="flex-1 min-w-fit px-2 text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'statutory', label: 'Statutory' },
            { value: 'docs', label: 'Docs & Exp' },
            { value: 'payroll', label: 'Pay & Leave' },
          ]}
        />
      </div>

      {/* Scrollable Dossier Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-2.5">
        {tab === 'overview' && (
          <>
            <SalonInspectorOverviewCard title="Shift & Roster Schedule">
              <SalonInspectorKvRow
                label="Shift Window"
                value={`${staff.shiftHours?.start || '09:30'} – ${staff.shiftHours?.end || '19:30'}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Net Hours & Break"
                value={`${netShiftHrs}h (${staff.breakMinutesDefault ?? 60}m break)`}
                tabular
              />
              <SalonInspectorKvRow label="Weekly Off" value={staff.weeklyOffDay || 'Wednesday'} />
              <SalonInspectorKvRow label="Employment" value={staff.employmentType || 'Full-Time'} />
              <SalonInspectorKvRow
                label="Joining Date"
                value={formatIsoToDisplay(staff.joiningDate || staff.hireDate)}
                tabular
              />
              <SalonInspectorKvRow
                label="9h / 48h Check"
                value={
                  <span
                    className={`font-semibold tabular-nums ${
                      netShiftHrs <= 9 && weeklyHoursProjected <= 48
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {weeklyHoursProjected}h/wk{' '}
                    {netShiftHrs <= 9 && weeklyHoursProjected <= 48 ? '(Compliant)' : '(OT Applicable)'}
                  </span>
                }
              />
              <SalonInspectorKvRow label="Station / Chair" value={staff.chairNumber || 'Not assigned'} />
            </SalonInspectorOverviewCard>

            <SalonInspectorOverviewCard title="Direct Contact & Specialties">
              <SalonInspectorKvRow
                label="Phone"
                tabular
                value={
                  staff.phone ? (
                    <a
                      href={`tel:${staff.phone.replace(/\s+/g, '')}`}
                      className="font-medium text-slate-800 dark:text-zinc-200 hover:text-teal-700 dark:hover:text-teal-400 tabular-nums transition"
                    >
                      {staff.phone}
                    </a>
                  ) : null
                }
              />
              <SalonInspectorKvRow
                label="Work Email"
                value={
                  staff.email ? (
                    <a
                      href={`mailto:${staff.email}`}
                      className="font-medium text-slate-800 dark:text-zinc-200 hover:text-teal-700 dark:hover:text-teal-400 break-all transition"
                    >
                      {staff.email}
                    </a>
                  ) : null
                }
              />
              <SalonInspectorKvRow
                label="Specialties"
                value={
                  staff.specialties && staff.specialties.length > 0 ? (
                    <div className="flex flex-wrap justify-end gap-1">
                      {staff.specialties.map((sp) => (
                        <span
                          key={sp}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-white/[0.08] text-slate-700 dark:text-slate-300 border border-slate-200/70 dark:border-white/[0.08]"
                        >
                          {sp}
                        </span>
                      ))}
                    </div>
                  ) : null
                }
              />
            </SalonInspectorOverviewCard>
          </>
        )}

        {tab === 'statutory' && (
          <>
            <SalonInspectorOverviewCard title="Personal & Statutory Register">
              <SalonInspectorKvRow
                label="Father / Spouse"
                value={staff.fatherOrSpouseName || null}
              />
              <SalonInspectorKvRow
                label="DOB & Age"
                value={
                  staff.dateOfBirth
                    ? `${formatIsoToDisplay(staff.dateOfBirth)}${age ? ` (${age} yrs)` : ''}`
                    : null
                }
                tabular
              />
              <SalonInspectorKvRow label="Gender" value={staff.gender || 'Female'} />
              <SalonInspectorKvRow
                label="Blood Group"
                value={
                  staff.bloodGroup ? (
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      {staff.bloodGroup}
                    </span>
                  ) : null
                }
              />
              <SalonInspectorKvRow
                label="PAN Card"
                value={staff.panNumber || 'Pending'}
                tabular
              />
              <SalonInspectorKvRow
                label="Aadhaar No."
                value={staff.aadhaarNumber || 'Pending'}
                tabular
              />
            </SalonInspectorOverviewCard>

            <SalonInspectorOverviewCard title="Addresses & Emergency Contact">
              <SalonInspectorKvRow
                label="Residential Address"
                value={staff.currentAddress || null}
              />
              {staff.permanentAddress && (
                <SalonInspectorKvRow label="Permanent Address" value={staff.permanentAddress} />
              )}
              <SalonInspectorKvRow
                label="Emergency Contact"
                value={
                  staff.emergencyContact?.name
                    ? `${staff.emergencyContact.name}${
                        staff.emergencyContact.relation ? ` (${staff.emergencyContact.relation})` : ''
                      }`
                    : null
                }
              />
              <SalonInspectorKvRow
                label="SOS Phone"
                tabular
                value={
                  staff.emergencyContact?.phone ? (
                    <a
                      href={`tel:${staff.emergencyContact.phone.replace(/\s+/g, '')}`}
                      className="font-semibold text-rose-700 dark:text-rose-400 hover:underline tabular-nums"
                    >
                      {staff.emergencyContact.phone}
                    </a>
                  ) : null
                }
              />
            </SalonInspectorOverviewCard>
          </>
        )}

        {tab === 'docs' && (
          <>
            <SalonInspectorOverviewCard title="Education & Prior Experience">
              <SalonInspectorKvRow
                label="Qualification"
                value={
                  staff.education?.highestDegree
                    ? `${staff.education.highestDegree}${
                        staff.education.passingYear ? ` (${staff.education.passingYear})` : ''
                      }`
                    : null
                }
              />
              <SalonInspectorKvRow
                label="Academy & Certs"
                value={
                  staff.education?.academyName
                    ? `${staff.education.academyName}${
                        staff.education.certifications ? ` | ${staff.education.certifications}` : ''
                      }`
                    : staff.education?.certifications || null
                }
              />
              {staff.education?.licenseNumber && (
                <SalonInspectorKvRow
                  label="License Number"
                  value={staff.education.licenseNumber}
                  tabular
                />
              )}
              <SalonInspectorKvRow
                label="Previous Salon"
                value={staff.experience?.previousSalonName || 'Fresh / First Studio'}
              />
              <SalonInspectorKvRow
                label="Last Role & Exp"
                value={`${staff.experience?.lastRole || 'Stylist'} | ${staff.experience?.totalYears ?? 0} yrs`}
                tabular
              />
            </SalonInspectorOverviewCard>

            <div className={DOSSIER_CARD_CLS}>
              <div className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400 pb-1.5 border-b border-slate-200/70 dark:border-white/10 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>KYC &amp; HR Document Vault</span>
              </div>
              <div className="space-y-1.5">
                {DOC_SLOT_DEFINITIONS.map((slot) => {
                  const existingDoc = staff.documents?.[slot.key];
                  const isSlotBusy = uploadingSlot === slot.key;
                  return (
                    <div
                      key={slot.key}
                      className="flex items-center flex-wrap justify-between gap-2 p-2 rounded-xl bg-white/85 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <span>{slot.label}</span>
                          {existingDoc?.fileName && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words">
                          {existingDoc?.fileName ? existingDoc.fileName : slot.hint}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {existingDoc?.fileName && onPreviewDocument && (
                          <button
                            type="button"
                            onClick={() =>
                              onPreviewDocument({
                                slotKey: slot.key,
                                slotLabel: slot.label,
                                doc: existingDoc,
                                accept: slot.accept,
                              })
                            }
                            aria-label={`Preview ${slot.label}`}
                            data-tahoe-tooltip="Preview Document"
                            className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition cursor-pointer"
                          >
                            <FileSearch className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {existingDoc?.dataUrl && (
                          <a
                            href={existingDoc.dataUrl}
                            download={existingDoc.fileName || `${slot.key}.pdf`}
                            aria-label={`Download ${slot.label}`}
                            data-tahoe-tooltip="Download Document"
                            className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={isSlotBusy || isBusy}
                          onClick={() => triggerUploadSlot(slot.key, slot.accept)}
                          className="tahoe-touch-target min-h-[36px] sm:min-h-0 h-auto py-1 sm:py-0 sm:h-7 px-2.5 sm:px-2 rounded-lg text-[11px] font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{isSlotBusy ? 'Uploading' : existingDoc?.fileName ? 'Replace' : 'Upload'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {tab === 'payroll' && (
          <>
            <SalonInspectorOverviewCard title="Annual Leave Ledger">
              <SalonInspectorKvRow
                label="Earned Leave (EL)"
                value={`${earnedLeft} / ${staff.leaveLedger?.earnedTotal ?? 15} left`}
                tabular
              />
              <SalonInspectorKvRow
                label="Sick Leave (SL)"
                value={`${sickLeft} / ${staff.leaveLedger?.sickTotal ?? 12} left`}
                tabular
              />
              <SalonInspectorKvRow
                label="Casual Leave (CL)"
                value={`${casualLeft} / ${staff.leaveLedger?.casualTotal ?? 12} left`}
                tabular
              />
              <SalonInspectorKvRow
                label="Loss of Pay (LOP)"
                value={
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    {staff.leaveLedger?.lopDays ?? 0} days
                  </span>
                }
                tabular
              />
            </SalonInspectorOverviewCard>

            <SalonInspectorOverviewCard title="Indian Salary & Commission Terms">
              <SalonInspectorKvRow
                label="Monthly Gross"
                value={`₹${salBase.toLocaleString('en-IN')}`}
                emphasis
                tabular
              />
              <SalonInspectorKvRow
                label="Basic Wage (50%)"
                value={`₹${basicWage.toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="HRA + Allowances"
                value={`₹${(hraAllowance + otherAllowance).toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Service Commission"
                value={
                  <span className="font-semibold text-teal-700 dark:text-teal-400">
                    {formatStaffCommissionSummary(staff)}
                  </span>
                }
                tabular
              />
              {Array.isArray(staff.commissionRules) && staff.commissionRules.length > 0 && (
                <SalonInspectorKvRow
                  label="Custom Overrides"
                  value={
                    <div className="flex flex-wrap justify-end gap-1">
                      {staff.commissionRules.map((rule, idx) => (
                        <span
                          key={`${rule.targetType}-${rule.targetName}-${idx}`}
                          className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-teal-50/90 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 tabular-nums"
                        >
                          {rule.targetType === 'category' ? 'Cat: ' : ''}
                          {rule.targetName} | {rule.rate}%
                        </span>
                      ))}
                    </div>
                  }
                />
              )}
              <SalonInspectorKvRow
                label="Statutory Deductions"
                value={`PT ₹${staff.salaryStructure?.professionalTax ?? 0} | TDS ${staff.salaryStructure?.tdsRate ?? 0}%${
                  staff.salaryStructure?.epfEnabled ? ' | EPF' : ''
                }${staff.salaryStructure?.esicEnabled ? ' | ESIC' : ''}`}
                tabular
              />
            </SalonInspectorOverviewCard>

            <SalonInspectorOverviewCard
              title="Bank & UPI Disbursement"
              footerRows={
                onNavigateToPayroll ? (
                  <button
                    type="button"
                    onClick={() => onNavigateToPayroll(staff)}
                    className="tahoe-touch-target w-full min-h-[38px] sm:min-h-0 sm:h-8 rounded-xl bg-white/90 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/85 dark:border-white/10 text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>Open Monthly Payroll &amp; Payslips</span>
                  </button>
                ) : undefined
              }
            >
              <SalonInspectorKvRow label="Bank Name" value={staff.bankDetails?.bankName || null} />
              <SalonInspectorKvRow label="IFSC Code" value={staff.bankDetails?.ifscCode || null} tabular />
              <SalonInspectorKvRow label="Account No." value={staff.bankDetails?.accountNumber || null} tabular />
              <SalonInspectorKvRow label="UPI ID" value={staff.bankDetails?.upiId || null} />
            </SalonInspectorOverviewCard>
          </>
        )}
      </div>

      {/* Seamless Borderless Footer with Visible Archive & Edit Profile */}
      <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-2 shrink-0 !bg-transparent !border-t-0">
        <button
          type="button"
          onClick={(e) => onRequestDelete(staff, e.currentTarget.getBoundingClientRect())}
          className="tahoe-touch-target min-h-[40px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3 rounded-xl bg-white/80 hover:bg-rose-50 dark:bg-white/[0.06] dark:hover:bg-rose-950/50 border border-slate-200/85 dark:border-white/10 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Archive</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(staff)}
          className="tahoe-touch-target min-h-[40px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
        >
          <Edit2 className="w-3.5 h-3.5 shrink-0" />
          <span>Edit Full Profile</span>
        </button>
      </div>
    </div>
  );
};
