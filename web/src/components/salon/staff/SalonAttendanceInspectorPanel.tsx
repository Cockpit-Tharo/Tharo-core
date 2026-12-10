'use client';

import React, { useMemo, useState } from 'react';
import {
  SalonAttendance,
  SalonAttendanceStatus,
  SalonLeaveType,
  SalonStaff,
} from '@/types/salon';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonTimePicker } from '../shared/SalonTimePicker';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
} from '../shared/SalonInspectorPrimitives';
import {
  ArrowLeft,
  CheckCircle2,
  Edit2,
  LogIn,
  LogOut,
  ShieldAlert,
  X,
} from 'lucide-react';
import { formatIsoToDisplay, getAttendanceStatusDisplay } from './salonStaffHelpers';

interface SalonAttendanceInspectorPanelProps {
  record: SalonAttendance | null;
  staffMember?: SalonStaff | null;
  weeklyLoggedHours?: number;
  defaultDate: string;
  isBusy?: boolean;
  onClose: () => void;
  onClockIn?: (staffId: string, staffName: string, targetDate?: string) => void;
  onClockOut?: (staffId: string, staffName: string, targetDate?: string) => void;
  onSaveTimecard: (payload: {
    id: string;
    staffId: string;
    staffName: string;
    date: string;
    status: SalonAttendanceStatus;
    leaveType: SalonLeaveType;
    checkInTime: string;
    checkOutTime: string;
    breakMinutes: number;
    notes: string;
  }) => Promise<void>;
}

function toHHMM(raw?: string, fallback = '09:30'): string {
  if (!raw) return fallback;
  if (/^\d{1,2}:\d{2}$/.test(raw.trim())) return raw.trim().padStart(5, '0');
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return fallback;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const SalonAttendanceInspectorPanel: React.FC<SalonAttendanceInspectorPanelProps> = ({
  record,
  staffMember,
  weeklyLoggedHours = 0,
  defaultDate,
  isBusy = false,
  onClose,
  onClockIn,
  onClockOut,
  onSaveTimecard,
}) => {
  const [panelView, setPanelView] = useState<'view' | 'edit'>('view');
  const [date, setDate] = useState<string>(record?.date || defaultDate);
  const [status, setStatus] = useState<SalonAttendanceStatus>(record?.status || 'Present');
  const [leaveType, setLeaveType] = useState<SalonLeaveType>(record?.leaveType || 'CL');
  const [checkInTime, setCheckInTime] = useState<string>(
    toHHMM(record?.checkInTime, staffMember?.shiftHours?.start || '09:30')
  );
  const [checkOutTime, setCheckOutTime] = useState<string>(
    toHHMM(record?.checkOutTime, staffMember?.shiftHours?.end || '19:30')
  );
  const [breakMinutes, setBreakMinutes] = useState<number>(
    record?.breakMinutes ?? staffMember?.breakMinutesDefault ?? 60
  );
  const [notes, setNotes] = useState<string>(record?.notes || '');

  const isOffDay = status === 'Absent' || status === 'On_Leave' || status === 'Weekly_Off';

  const previewHours = useMemo(() => {
    if (isOffDay) return { netHours: 0, overtimeHours: 0 };
    if (status === 'Half_Day') return { netHours: 4.5, overtimeHours: 0 };
    const [sh, sm] = checkInTime.split(':').map(Number);
    const [eh, em] = checkOutTime.split(':').map(Number);
    if (Number.isNaN(sh) || Number.isNaN(eh)) return { netHours: 8.5, overtimeHours: 0 };
    const diffMins = eh * 60 + em - (sh * 60 + sm);
    if (diffMins <= 0) return { netHours: 8.5, overtimeHours: 0 };
    const effectiveBreak = diffMins > 300 ? Math.max(0, breakMinutes) : 0;
    const netHours = Math.max(0.5, Math.round(((diffMins - effectiveBreak) / 60) * 10) / 10);
    const overtimeHours = Math.max(0, Math.round((netHours - 9) * 10) / 10);
    return { netHours, overtimeHours };
  }, [isOffDay, status, checkInTime, checkOutTime, breakMinutes]);

  const statusMeta = getAttendanceStatusDisplay(status, status === 'On_Leave' ? leaveType : '');
  const earnedLeft = Math.max(
    0,
    (staffMember?.leaveLedger?.earnedTotal ?? 15) - (staffMember?.leaveLedger?.earnedUsed ?? 0)
  );
  const sickLeft = Math.max(
    0,
    (staffMember?.leaveLedger?.sickTotal ?? 12) - (staffMember?.leaveLedger?.sickUsed ?? 0)
  );
  const casualLeft = Math.max(
    0,
    (staffMember?.leaveLedger?.casualTotal ?? 12) - (staffMember?.leaveLedger?.casualUsed ?? 0)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!record) return;
    await onSaveTimecard({
      id: record._id,
      staffId: record.staffId,
      staffName: record.staffName,
      date,
      status,
      leaveType: status === 'On_Leave' ? leaveType : '',
      checkInTime: isOffDay ? '' : checkInTime,
      checkOutTime: isOffDay ? '' : checkOutTime,
      breakMinutes,
      notes,
    });
  };

  if (!record) return null;

  const isClockActive =
    !isOffDay && Boolean(record.checkInTime) && !Boolean(record.checkOutTime);

  const checkInDisplay = isOffDay
    ? 'Off Day'
    : record.checkInTime
    ? /^\d{1,2}:\d{2}$/.test(record.checkInTime.trim())
      ? record.checkInTime
      : new Date(record.checkInTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
    : 'Not Punched';

  const checkOutDisplay = isOffDay
    ? 'Off Day'
    : record.checkOutTime
    ? /^\d{1,2}:\d{2}$/.test(record.checkOutTime.trim())
      ? record.checkOutTime
      : new Date(record.checkOutTime).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })
    : record.checkInTime
    ? 'In Progress'
    : 'Not Punched';

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'att-compliance',
      content: (
        <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
          <div className="flex items-center flex-wrap justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
              Shift &amp; Statutory Compliance
            </span>
            <span className={statusMeta.badgeClass}>
              {statusMeta.label}
            </span>
          </div>
          <div className="grid grid-cols-1 min-[340px]:grid-cols-3 gap-2 text-[11px] tabular-nums">
            <div>
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Daily Net</span>
              <span className="font-bold text-slate-900 dark:text-white">{previewHours.netHours} hrs</span>
            </div>
            <div>
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">Daily OT (&gt;9h)</span>
              <span
                className={`font-bold ${
                  previewHours.overtimeHours > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {previewHours.overtimeHours > 0 ? `+${previewHours.overtimeHours} hrs` : 'Compliant'}
              </span>
            </div>
            <div>
              <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 block">48h Weekly Cap</span>
              <span
                className={`font-bold ${
                  weeklyLoggedHours > 48
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-800 dark:text-slate-200'
                }`}
              >
                {weeklyLoggedHours}h / 48h
              </span>
            </div>
          </div>
          {previewHours.overtimeHours > 0 && (
            <div className="text-[10.5px] text-amber-800 dark:text-amber-300 flex items-center gap-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Exceeds 9 hrs/day statutory cap — 2x Overtime auto-feeds Payroll</span>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'att-date-status',
      content: (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Shift Date *
            </label>
            <SalonDatePicker
              required
              value={date}
              onValueChange={(val) => {
                if (val) setDate(val);
              }}
              aria-label="Attendance shift date"
              className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2.5 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
            />
          </div>
          <div className="flex flex-col justify-end min-w-0">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Attendance Status *
            </label>
            <SalonSelect
              required
              data-field-label="Attendance Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as SalonAttendanceStatus)}
              className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2.5 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
            >
              <option value="Present">Present</option>
              <option value="Late">Late</option>
              <option value="Half_Day">Half Day</option>
              <option value="On_Leave">On Leave</option>
              <option value="Weekly_Off">Weekly Off</option>
              <option value="Absent">Absent (LOP)</option>
            </SalonSelect>
          </div>
        </div>
      ),
    },
    ...(status === 'On_Leave'
      ? [
          {
            id: 'att-leave-ledger',
            content: (
              <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                  Deduct From Staff Leave Ledger
                </label>
                <div className="grid grid-cols-1 min-[340px]:grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'CL', label: `Casual (${casualLeft} left)` },
                      { id: 'SL', label: `Sick (${sickLeft} left)` },
                      { id: 'EL', label: `Earned (${earnedLeft} left)` },
                      { id: 'LOP', label: `Unpaid (LOP)` },
                    ] as const
                  ).map((opt) => {
                    const active = leaveType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLeaveType(opt.id)}
                        className={`tahoe-touch-target min-h-[44px] sm:min-h-0 h-auto py-2 sm:py-0 sm:h-8 px-2.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white dark:bg-teal-600 shadow-2xs'
                            : 'bg-white/85 dark:bg-white/[0.06] text-slate-700 dark:text-slate-300 hover:bg-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
          } satisfies SalonPagedFormBlock,
        ]
      : []),
    {
      id: 'att-punches-or-off',
      content: isOffDay ? (
        <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300">
          Off-day, leave, and absent records lock to <span className="font-semibold tabular-nums">0.0 hrs</span> (0h OT) and automatically sync to the annual Leave Ledger / LOP count.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
          <div className="min-w-0">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Check-In
            </label>
            <SalonTimePicker
              value={checkInTime}
              onValueChange={setCheckInTime}
              step={300}
              aria-label="Check-in time"
              className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Check-Out
            </label>
            <SalonTimePicker
              value={checkOutTime}
              onValueChange={setCheckOutTime}
              step={300}
              aria-label="Check-out time"
              className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white cursor-pointer"
            />
          </div>
          <div className="min-w-0">
            <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Break (m)
            </label>
            <input
              type="number"
              min="0"
              max="180"
              step="15"
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(Number(e.target.value))}
              className="w-full min-w-0 min-h-[44px] sm:min-h-[34px] h-9 px-2.5 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 tabular-nums text-slate-900 dark:text-white"
            />
          </div>
        </div>
      ),
    },
    {
      id: 'att-notes',
      content: (
        <div>
          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
            Manager / Shift Notes
          </label>
          <textarea
            rows={2}
            placeholder="Late arrival reason, approved leave note, or overtime remark"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full min-w-0 px-3 py-2 rounded-xl text-base sm:text-xs bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-slate-400 text-slate-900 dark:text-white resize-none"
          />
        </div>
      ),
    },
  ];

  if (panelView === 'view') {
    return (
      <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
        {/* Header: Staff Name + Status Pill + Close X */}
        <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
          <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
            <h2 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white whitespace-normal break-words">
              {record.staffName}
            </h2>
            <span className={statusMeta.badgeClass}>{statusMeta.label}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close timecard inspector"
            className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Sectioned Overview Cards (Image 1 Pattern) */}
        <div
          data-testid="attendance-overview-body"
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1 space-y-2.5"
        >
          <SalonInspectorOverviewCard title="Attendance & Shift Overview">
            <SalonInspectorKvRow label="Role" value={record.staffRole || 'Stylist'} />
            <SalonInspectorKvRow label="Shift Date" value={formatIsoToDisplay(date)} tabular />
            {staffMember?.shiftHours && (
              <SalonInspectorKvRow
                label="Roster Window"
                value={`${staffMember.shiftHours.start} – ${staffMember.shiftHours.end}`}
                tabular
              />
            )}
            <SalonInspectorKvRow
              label="Status"
              value={
                status === 'On_Leave' && leaveType
                  ? `On Leave (${leaveType})`
                  : statusMeta.label
              }
            />
            <SalonInspectorKvRow label="Check-In" value={checkInDisplay} tabular />
            <SalonInspectorKvRow label="Check-Out" value={checkOutDisplay} tabular />
            <SalonInspectorKvRow
              label="Break Duration"
              value={isOffDay ? '0 mins' : `${breakMinutes} mins`}
              tabular
            />
            <SalonInspectorKvRow
              label="Logged Hours"
              value={`${previewHours.netHours} hrs`}
              emphasis
              tabular
            />
            <SalonInspectorKvRow label="Shift Notes" value={notes?.trim() || null} />
          </SalonInspectorOverviewCard>

          <SalonInspectorOverviewCard title="Compliance & Leave Ledger">
            <SalonInspectorKvRow
              label="Daily OT (>9h)"
              value={
                <span
                  className={`font-semibold ${
                    previewHours.overtimeHours > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {previewHours.overtimeHours > 0
                    ? `+${previewHours.overtimeHours} hrs (2x OT)`
                    : 'Compliant'}
                </span>
              }
              tabular
            />
            <SalonInspectorKvRow
              label="48h Weekly Cap"
              value={`${weeklyLoggedHours}h / 48h`}
              tabular
            />
            <SalonInspectorKvRow
              label="Leave Quotas"
              value={`CL ${casualLeft} · SL ${sickLeft} · EL ${earnedLeft} left`}
              tabular
            />
          </SalonInspectorOverviewCard>
        </div>

        {/* Borderless Directly Visible Actions Footer */}
        <div className="shrink-0 px-4 pt-2 pb-3 space-y-2 bg-transparent">
          {((isClockActive && onClockOut) || (!isClockActive && onClockIn)) && (
            <button
              type="button"
              onClick={() => {
                if (isClockActive) {
                  onClockOut?.(record.staffId, record.staffName, record.date);
                } else {
                  onClockIn?.(record.staffId, record.staffName, record.date);
                }
              }}
              className="w-full min-h-[40px] md:min-h-0 h-auto md:h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
            >
              {isClockActive ? (
                <>
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Clock Out Now</span>
                </>
              ) : (
                <>
                  <LogIn className="w-3.5 h-3.5 shrink-0" />
                  <span>{record.checkOutTime ? 'Re-Clock In' : 'Clock In Now'}</span>
                </>
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPanelView('edit')}
            className="w-full min-h-[38px] md:min-h-0 md:h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 hover:bg-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5 shrink-0" />
            <span>Edit Timecard</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Seamless Borderless Slate Header */}
      <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setPanelView('view')}
            aria-label="Back to attendance overview"
            className="tahoe-touch-target w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-300 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              Edit Timecard — {record.staffName}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug">
              {record.staffRole || 'Stylist'} · {formatIsoToDisplay(date)}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close timecard inspector"
          className="tahoe-touch-target w-8 h-8 sm:w-auto sm:h-auto flex items-center justify-center p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        resetKey={`${record._id}-${panelView}`}
        onSubmit={(e) => {
          void handleSubmit(e);
        }}
        onCancel={() => setPanelView('view')}
        cancelLabel="Back"
        submitLabel="Save Timecard"
        submittingLabel="Saving"
        isSubmitting={isBusy}
        submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
        footerClassName="!bg-transparent !border-t-0"
        blocks={blocks}
      />
    </div>
  );
};
