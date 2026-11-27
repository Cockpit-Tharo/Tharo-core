'use client';

import React, { useRef, useState } from 'react';
import Image from 'next/image';
import { SalonStaff, SalonStaffDocumentAttachment } from '@/types/salon';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import {
  Award,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  FileSearch,
  FileText,
  GraduationCap,
  HeartPulse,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  Wallet,
  X,
} from 'lucide-react';
import {
  DOC_SLOT_DEFINITIONS,
  calculateAgeFromDob,
  computeNetShiftHours,
  formatIsoToDisplay,
  formatStaffCommissionSummary,
  getFloorStatusDisplay,
  getStaffAvatarBg,
  isStaffKycVerified,
  readFileAsAttachment,
} from './salonStaffHelpers';
import { StaffDocumentPreviewTarget } from './SalonDocumentPreviewModal';

interface SalonStaffDossierPanelProps {
  staff: SalonStaff;
  isBusy?: boolean;
  onClose: () => void;
  onEdit: (staff: SalonStaff) => void;
  onRequestDelete: (staff: SalonStaff, anchorEl: HTMLElement | null) => void;
  onFloorStatusChange: (staff: SalonStaff, nextStatus: SalonStaff['status']) => Promise<void>;
  onUploadDocument: (
    staff: SalonStaff,
    docKey: keyof NonNullable<SalonStaff['documents']>,
    attachment: SalonStaffDocumentAttachment
  ) => Promise<void>;
  onPreviewDocument?: (target: StaffDocumentPreviewTarget) => void;
  onNavigateToPayroll?: () => void;
}

export const SalonStaffDossierPanel: React.FC<SalonStaffDossierPanelProps> = ({
  staff,
  isBusy = false,
  onClose,
  onEdit,
  onRequestDelete,
  onFloorStatusChange,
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

      {/* Seamless Borderless Slate Header */}
      <div className="px-4 pt-4 pb-2.5 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2.5 min-w-0">
          {staff.documents?.profilePhoto?.dataUrl || staff.photoUrl ? (
            <Image
              src={staff.documents?.profilePhoto?.dataUrl || staff.photoUrl || ''}
              alt={staff.name}
              width={40}
              height={40}
              unoptimized
              className="w-10 h-10 rounded-xl object-cover shrink-0 border border-slate-200/80 dark:border-white/10"
            />
          ) : (
            <div
              className={`w-10 h-10 rounded-xl ${getStaffAvatarBg(staff.avatarColor)} text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-2xs`}
            >
              {staff.name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              {staff.name}
            </h3>
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-400 whitespace-normal break-words leading-snug">
              {staff.role}
            </p>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              {staff.employeeCode && (
                <span className="text-[10.5px] font-semibold tabular-nums text-slate-500 dark:text-slate-400">
                  {staff.employeeCode}
                </span>
              )}
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${floorDisplay.badgeClass}`}
              >
                {floorDisplay.label}
              </span>
              <span
                className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${
                  kycVerified
                    ? 'bg-emerald-50/90 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/80'
                    : 'bg-amber-50/90 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/80'
                }`}
              >
                {kycVerified ? 'KYC Verified' : 'KYC Pending'}
              </span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close staff dossier"
          className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Live Floor Status Switcher */}
      <div className="px-4 pb-2.5 shrink-0 space-y-2">
        <div className="p-2 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10">
          <div className="flex items-center justify-between text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
            <span>Live Floor Status</span>
            <span className="tabular-nums text-slate-700 dark:text-slate-300">{staff.chairNumber}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'available', label: 'Available' },
                { id: 'in_chair', label: 'On Chair' },
                { id: 'break', label: 'Break' },
                { id: 'off_duty', label: 'Off Duty' },
              ] as const
            ).map((opt) => {
              const active = staff.status === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onFloorStatusChange(staff, opt.id)}
                  className={`h-7 px-1 rounded-lg text-[10.5px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white shadow-2xs dark:bg-teal-600'
                      : 'bg-white/80 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4-Tab Segmented Dossier Switcher */}
        <SalonSegmentedControl
          layoutId={`staff-dossier-tabs-${staff._id}`}
          ariaLabel="Staff dossier sections"
          compact={false}
          equalWidth={true}
          className="w-full"
          buttonClassName="px-1.5 text-[11px]"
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
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-3 space-y-2.5">
        {tab === 'overview' && (
          <>
            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Shift &amp; Roster Schedule</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Shift Window</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {staff.shiftHours?.start || '09:30'} – {staff.shiftHours?.end || '19:30'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Net Hours &amp; Break</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {netShiftHrs}h ({staff.breakMinutesDefault ?? 60}m break)
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Weekly Off Day</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {staff.weeklyOffDay || 'Wednesday'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Employment Type</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {staff.employmentType || 'Full-Time'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Joining Date</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {formatIsoToDisplay(staff.joiningDate || staff.hireDate)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">9h / 48h Weekly Check</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      netShiftHrs <= 9 && weeklyHoursProjected <= 48
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {weeklyHoursProjected}h/wk {netShiftHrs <= 9 && weeklyHoursProjected <= 48 ? '(Compliant)' : '(OT Applicable)'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Direct Contact &amp; Specialties</span>
              </div>
              <div className="space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 flex items-center gap-1.5">
                    <Phone className="w-3 h-3 text-slate-400" />
                    <span className="tabular-nums font-medium text-slate-800 dark:text-slate-200">{staff.phone}</span>
                  </span>
                  <a
                    href={`tel:${staff.phone.replace(/\s+/g, '')}`}
                    className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                  >
                    Call
                  </a>
                </div>
                {staff.email && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 flex items-center gap-1.5 min-w-0">
                      <Mail className="w-3 h-3 text-slate-400 shrink-0" />
                      <span className="whitespace-normal break-words font-medium text-slate-700 dark:text-slate-300">
                        {staff.email}
                      </span>
                    </span>
                  </div>
                )}
              </div>
              {staff.specialties && staff.specialties.length > 0 && (
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap gap-1">
                  {staff.specialties.map((sp, i) => (
                    <span
                      key={i}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-white/[0.08] text-slate-700 dark:text-slate-300"
                    >
                      {sp}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'statutory' && (
          <>
            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Personal &amp; Statutory Register</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Father&apos;s / Spouse&apos;s Name</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                    {staff.fatherOrSpouseName || 'Not recorded'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Date of Birth &amp; Age</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {staff.dateOfBirth ? `${formatIsoToDisplay(staff.dateOfBirth)}${age ? ` (${age} yrs)` : ''}` : 'Not set'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Gender</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {staff.gender || 'Female'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Blood Group</span>
                  <span className="font-semibold text-rose-700 dark:text-rose-400">
                    {staff.bloodGroup || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">PAN Card</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {staff.panNumber || 'Pending'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Aadhaar Number</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                    {staff.aadhaarNumber || 'Pending'}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2 text-[11px]">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Addresses &amp; Emergency Contact</span>
              </div>
              <div>
                <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Residential Address</span>
                <p className="text-slate-700 dark:text-slate-300 whitespace-normal break-words leading-snug max-h-14 overflow-y-auto overscroll-contain scrollbar-none">
                  {staff.currentAddress || 'Not provided'}
                </p>
              </div>
              {staff.permanentAddress &&
                staff.permanentAddress.trim() !== (staff.currentAddress || '').trim() && (
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Permanent Address</span>
                    <p className="text-slate-700 dark:text-slate-300 whitespace-normal break-words leading-snug max-h-14 overflow-y-auto overscroll-contain scrollbar-none">
                      {staff.permanentAddress}
                    </p>
                  </div>
                )}
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Emergency Contact</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                    {staff.emergencyContact?.name || 'Not added'}
                    {staff.emergencyContact?.relation ? ` (${staff.emergencyContact.relation})` : ''}
                  </span>
                </div>
                {staff.emergencyContact?.phone && (
                  <span className="text-[11px] font-semibold tabular-nums text-rose-700 dark:text-rose-400 shrink-0 flex items-center gap-1">
                    <HeartPulse className="w-3 h-3" />
                    {staff.emergencyContact.phone}
                  </span>
                )}
              </div>
            </div>
          </>
        )}

        {tab === 'docs' && (
          <>
            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2 text-[11px]">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Education &amp; Beauty Academy</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Degree / Qualification</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                    {staff.education?.highestDegree || 'Not specified'}
                    {staff.education?.passingYear ? ` (${staff.education.passingYear})` : ''}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">Cosmetology Academy &amp; Certs</span>
                  <span className="font-medium text-slate-700 dark:text-slate-300 whitespace-normal break-words">
                    {staff.education?.academyName || 'Not specified'}
                    {staff.education?.certifications ? ` · ${staff.education.certifications}` : ''}
                  </span>
                </div>
                {staff.education?.licenseNumber && (
                  <div className="col-span-2">
                    <span className="text-slate-500 dark:text-slate-400 block text-[10.5px] font-semibold">License Number</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {staff.education.licenseNumber}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1.5 text-[11px]">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Prior Salon Experience</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800 dark:text-slate-200 block whitespace-normal break-words">
                    {staff.experience?.previousSalonName || 'Fresh / First Studio'}
                  </span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    {staff.experience?.lastRole || 'Stylist'}
                  </span>
                </div>
                <span className="text-[11px] font-bold tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                  {staff.experience?.totalYears ?? 0} yrs exp
                </span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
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
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08]"
                    >
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                          <span>{slot.label}</span>
                          {existingDoc?.fileName && (
                            <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 whitespace-normal break-words">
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
                            className="p-1.5 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition cursor-pointer"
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
                            className="p-1.5 rounded-lg text-slate-500 hover:text-teal-700 hover:bg-slate-100 dark:hover:bg-white/[0.08] transition"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          type="button"
                          disabled={isSlotBusy || isBusy}
                          onClick={() => triggerUploadSlot(slot.key, slot.accept)}
                          className="h-7 px-2 rounded-lg text-[10.5px] font-semibold bg-slate-100 hover:bg-slate-200/80 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 transition cursor-pointer"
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
            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Annual Leave Ledger</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <div className="p-2 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Earned Leave (EL)</span>
                  <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                    {earnedLeft} / {staff.leaveLedger?.earnedTotal ?? 15} left
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Sick Leave (SL)</span>
                  <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                    {sickLeft} / {staff.leaveLedger?.sickTotal ?? 12} left
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Casual Leave (CL)</span>
                  <span className="font-bold tabular-nums text-slate-800 dark:text-slate-200">
                    {casualLeft} / {staff.leaveLedger?.casualTotal ?? 12} left
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Loss of Pay (LOP)</span>
                  <span className="font-bold tabular-nums text-rose-700 dark:text-rose-400">
                    {staff.leaveLedger?.lopDays ?? 0} days
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2 text-[11px]">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Indian Salary &amp; Commission Terms</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Fixed Monthly Gross</span>
                  <span className="font-bold tabular-nums text-slate-900 dark:text-white">
                    ₹{salBase.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-slate-500">Basic Wage (50% Statutory Rule)</span>
                  <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    ₹{basicWage.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-slate-500">HRA + Other Allowances</span>
                  <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    ₹{(hraAllowance + otherAllowance).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                  <span className="text-slate-500">Service Commission</span>
                  <span className="font-bold tabular-nums text-teal-700 dark:text-teal-400 text-right">
                    {formatStaffCommissionSummary(staff)}
                  </span>
                </div>
                {Array.isArray(staff.commissionRules) && staff.commissionRules.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {staff.commissionRules.map((rule, idx) => (
                      <span
                        key={`${rule.targetType}-${rule.targetName}-${idx}`}
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-teal-50/90 dark:bg-teal-950/50 text-teal-800 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70 tabular-nums"
                      >
                        {rule.targetType === 'category' ? 'Cat: ' : ''}
                        {rule.targetName} · {rule.rate}%
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex justify-between text-[10.5px]">
                  <span className="text-slate-500">Statutory Deductions</span>
                  <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-300">
                    PT ₹{staff.salaryStructure?.professionalTax ?? 0} · TDS {staff.salaryStructure?.tdsRate ?? 0}%
                    {staff.salaryStructure?.epfEnabled ? ' · EPF' : ''}
                    {staff.salaryStructure?.esicEnabled ? ' · ESIC' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1.5 text-[11px]">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Building2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Bank &amp; UPI Disbursement Details</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Bank Name</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {staff.bankDetails?.bankName || 'Not set'}
                  </span>
                </div>
                <div>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">IFSC Code</span>
                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {staff.bankDetails?.ifscCode || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Account No.</span>
                  <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                    {staff.bankDetails?.accountNumber || '-'}
                  </span>
                </div>
                <div>
                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">UPI ID</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 whitespace-normal break-words">
                    {staff.bankDetails?.upiId || '-'}
                  </span>
                </div>
              </div>
              {onNavigateToPayroll && (
                <button
                  type="button"
                  onClick={onNavigateToPayroll}
                  className="mt-2 w-full h-8 rounded-xl bg-white/90 hover:bg-white dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/85 dark:border-white/10 text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>Open Monthly Payroll &amp; Payslips</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Seamless Borderless Footer */}
      <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0 !bg-transparent !border-t-0">
        <button
          type="button"
          onClick={(e) => onRequestDelete(staff, e.currentTarget)}
          className="h-8 px-3 rounded-xl bg-white/80 hover:bg-rose-50 dark:bg-white/[0.06] dark:hover:bg-rose-950/50 border border-slate-200/85 dark:border-white/10 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Archive</span>
        </button>
        <button
          type="button"
          onClick={() => onEdit(staff)}
          className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
        >
          <Edit2 className="w-3.5 h-3.5" />
          <span>Edit Full Profile</span>
        </button>
      </div>
    </div>
  );
};
