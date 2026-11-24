'use client';

import React from 'react';
import { SalonDatePicker, SalonDatePickerProps } from '@/components/salon/shared/SalonDatePicker';

export type DentalDatePickerProps = SalonDatePickerProps;

const DEFAULT_DENTAL_DATE_TRIGGER_CLASS =
  'w-full h-9 px-3 rounded-xl bg-white dark:bg-[#141419] border border-slate-200/90 dark:border-white/12 text-xs text-slate-900 dark:text-zinc-100 hover:border-slate-300 dark:hover:border-white/20 transition';

/**
 * Unified macOS 26 Tahoe & Golden Gate Liquid Glass date picker for Dental OS.
 * Supports both native `onChange={(e) => e.target.value}` and `onValueChange` signatures.
 */
export const DentalDatePicker: React.FC<DentalDatePickerProps> = ({
  className = '',
  ...props
}) => {
  return (
    <SalonDatePicker
      className={className || DEFAULT_DENTAL_DATE_TRIGGER_CLASS}
      {...props}
    />
  );
};

export default DentalDatePicker;
