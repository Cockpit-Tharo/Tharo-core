export type HospitalityRowScope =
  | 'all'
  | 'assigned'
  | 'early_checkin'
  | 'hampers_pending'
  | 'keys_pending'
  | 'missing_id';

export interface HospitalityColumnsConfig {
  roomDetails: boolean;
  guestDetails: boolean;
  stayAndArrival: boolean;
  welcomeHamper: boolean;
  hamperDetails: boolean;
  keyHandover: boolean;
  idProofKyc: boolean;
  accessibility: boolean;
  dietaryAndAllergy: boolean;
  departureFlight: boolean;
}

export interface HospitalitySheetConfig {
  columns: HospitalityColumnsConfig;
  defaultRowScope: HospitalityRowScope;
  includeUnassignedIdsInAllZip: boolean;
  allowDeskHamperEdit: boolean;
  allowDeskKeyHandover: boolean;
}

export const DEFAULT_HOSPITALITY_COLUMNS: HospitalityColumnsConfig = {
  roomDetails: true,
  guestDetails: true,
  stayAndArrival: true,
  welcomeHamper: true,
  hamperDetails: true,
  keyHandover: true,
  idProofKyc: true,
  accessibility: true,
  dietaryAndAllergy: false,
  departureFlight: false,
};

export const DEFAULT_HOSPITALITY_CONFIG: HospitalitySheetConfig = {
  columns: { ...DEFAULT_HOSPITALITY_COLUMNS },
  defaultRowScope: 'all',
  includeUnassignedIdsInAllZip: true,
  allowDeskHamperEdit: true,
  allowDeskKeyHandover: true,
};

export const HOSPITALITY_COLUMN_DESCRIPTIONS: Array<{
  key: keyof HospitalityColumnsConfig;
  label: string;
  hint: string;
  defaultOn: boolean;
}> = [
  {
    key: 'roomDetails',
    label: 'Room Details',
    hint: 'Room #, wing/tower, floor, room type & bed capacity',
    defaultOn: true,
  },
  {
    key: 'guestDetails',
    label: 'Family & Guest Details',
    hint: 'Household name, guest names, age, gender & DOB',
    defaultOn: true,
  },
  {
    key: 'stayAndArrival',
    label: 'Check-In/Out & Arrival',
    hint: 'Check-in/out dates, arrival flight/train & early check-in flags',
    defaultOn: true,
  },
  {
    key: 'welcomeHamper',
    label: 'Welcome Hamper Status',
    hint: 'Pending, packed, placed in room, or handed over state',
    defaultOn: true,
  },
  {
    key: 'hamperDetails',
    label: 'Hamper Tier & Notes',
    hint: 'Custom welcome hamper category and placement instructions',
    defaultOn: true,
  },
  {
    key: 'keyHandover',
    label: 'Key Handover Status',
    hint: 'Tracks whether room keys were issued at check-in',
    defaultOn: true,
  },
  {
    key: 'idProofKyc',
    label: 'ID Proof & KYC Verification',
    hint: 'ID type, masked/unmasked ID #, and watermarked ID preview / PDFs',
    defaultOn: true,
  },
  {
    key: 'accessibility',
    label: 'Elder-Friendly & Accessibility',
    hint: 'Senior-friendly or wheelchair accessible room indicators',
    defaultOn: true,
  },
  {
    key: 'dietaryAndAllergy',
    label: 'Dietary & Allergy Tags',
    hint: 'Useful when placing welcome fruit, sweet, or snack baskets',
    defaultOn: false,
  },
  {
    key: 'departureFlight',
    label: 'Departure Flight & Time',
    hint: 'Return flight/train and checkout pickup schedule',
    defaultOn: false,
  },
];

export const HOSPITALITY_ROW_SCOPE_OPTIONS: Array<{
  value: HospitalityRowScope;
  label: string;
  hint: string;
}> = [
  { value: 'all', label: 'All Active Rooms', hint: 'Assigned + vacant rooms (excludes maintenance)' },
  { value: 'assigned', label: 'Assigned Rooms Only', hint: 'Only rooms allotted to families' },
  { value: 'early_checkin', label: 'Early Check-Ins Only', hint: 'Priority morning arrivals & reserved early rooms' },
  { value: 'hampers_pending', label: 'Hampers Pending', hint: 'Assigned rooms whose welcome hamper is pending/packed' },
  { value: 'keys_pending', label: 'Keys Pending', hint: 'Assigned rooms awaiting key handover' },
  { value: 'missing_id', label: 'Missing Guest IDs', hint: 'Rooms where one or more guests still lack KYC ID proof' },
];

export function mergeHospitalityConfig(
  base?: Partial<HospitalitySheetConfig> | null,
  override?: Partial<HospitalitySheetConfig> | null
): HospitalitySheetConfig {
  const bCols: HospitalityColumnsConfig = { ...DEFAULT_HOSPITALITY_COLUMNS, ...(base?.columns || {}) };
  const oCols: Partial<HospitalityColumnsConfig> = override?.columns || {};
  return {
    columns: {
      roomDetails: typeof oCols.roomDetails === 'boolean' ? oCols.roomDetails : bCols.roomDetails,
      guestDetails: typeof oCols.guestDetails === 'boolean' ? oCols.guestDetails : bCols.guestDetails,
      stayAndArrival: typeof oCols.stayAndArrival === 'boolean' ? oCols.stayAndArrival : bCols.stayAndArrival,
      welcomeHamper: typeof oCols.welcomeHamper === 'boolean' ? oCols.welcomeHamper : bCols.welcomeHamper,
      hamperDetails: typeof oCols.hamperDetails === 'boolean' ? oCols.hamperDetails : bCols.hamperDetails,
      keyHandover: typeof oCols.keyHandover === 'boolean' ? oCols.keyHandover : bCols.keyHandover,
      idProofKyc: typeof oCols.idProofKyc === 'boolean' ? oCols.idProofKyc : bCols.idProofKyc,
      accessibility: typeof oCols.accessibility === 'boolean' ? oCols.accessibility : bCols.accessibility,
      dietaryAndAllergy:
        typeof oCols.dietaryAndAllergy === 'boolean' ? oCols.dietaryAndAllergy : bCols.dietaryAndAllergy,
      departureFlight:
        typeof oCols.departureFlight === 'boolean' ? oCols.departureFlight : bCols.departureFlight,
    },
    defaultRowScope: override?.defaultRowScope || base?.defaultRowScope || 'all',
    includeUnassignedIdsInAllZip:
      typeof override?.includeUnassignedIdsInAllZip === 'boolean'
        ? override.includeUnassignedIdsInAllZip
        : typeof base?.includeUnassignedIdsInAllZip === 'boolean'
        ? base.includeUnassignedIdsInAllZip
        : true,
    allowDeskHamperEdit:
      typeof override?.allowDeskHamperEdit === 'boolean'
        ? override.allowDeskHamperEdit
        : typeof base?.allowDeskHamperEdit === 'boolean'
        ? base.allowDeskHamperEdit
        : true,
    allowDeskKeyHandover:
      typeof override?.allowDeskKeyHandover === 'boolean'
        ? override.allowDeskKeyHandover
        : typeof base?.allowDeskKeyHandover === 'boolean'
        ? base.allowDeskKeyHandover
        : true,
  };
}
