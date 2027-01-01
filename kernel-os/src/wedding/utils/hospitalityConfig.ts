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

export interface IHospitalitySheetConfig {
  columns: HospitalityColumnsConfig;
  defaultRowScope: HospitalityRowScope;
  includeUnassignedIdsInAllZip: boolean;
  allowDeskHamperEdit: boolean;
  allowDeskKeyHandover: boolean;
}

export const VALID_HOSPITALITY_ROW_SCOPES: readonly HospitalityRowScope[] = [
  'all',
  'assigned',
  'early_checkin',
  'hampers_pending',
  'keys_pending',
  'missing_id',
];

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

export const DEFAULT_HOSPITALITY_CONFIG: IHospitalitySheetConfig = {
  columns: { ...DEFAULT_HOSPITALITY_COLUMNS },
  defaultRowScope: 'all',
  includeUnassignedIdsInAllZip: true,
  allowDeskHamperEdit: true,
  allowDeskKeyHandover: true,
};

export function sanitizeHospitalityConfig(
  raw: unknown,
  fallback: IHospitalitySheetConfig = DEFAULT_HOSPITALITY_CONFIG
): IHospitalitySheetConfig {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
  const rawCols =
    src.columns && typeof src.columns === 'object' ? (src.columns as Record<string, any>) : {};
  const baseCols = fallback.columns || DEFAULT_HOSPITALITY_COLUMNS;

  const pickBool = (val: unknown, dflt: boolean) =>
    typeof val === 'boolean' ? val : dflt;

  const rawScope = String(src.defaultRowScope || '').trim() as HospitalityRowScope;
  const defaultRowScope = VALID_HOSPITALITY_ROW_SCOPES.includes(rawScope)
    ? rawScope
    : fallback.defaultRowScope;

  return {
    columns: {
      roomDetails: pickBool(rawCols.roomDetails, baseCols.roomDetails),
      guestDetails: pickBool(rawCols.guestDetails, baseCols.guestDetails),
      stayAndArrival: pickBool(rawCols.stayAndArrival, baseCols.stayAndArrival),
      welcomeHamper: pickBool(rawCols.welcomeHamper, baseCols.welcomeHamper),
      hamperDetails: pickBool(rawCols.hamperDetails, baseCols.hamperDetails),
      keyHandover: pickBool(rawCols.keyHandover, baseCols.keyHandover),
      idProofKyc: pickBool(rawCols.idProofKyc, baseCols.idProofKyc),
      accessibility: pickBool(rawCols.accessibility, baseCols.accessibility),
      dietaryAndAllergy: pickBool(rawCols.dietaryAndAllergy, baseCols.dietaryAndAllergy),
      departureFlight: pickBool(rawCols.departureFlight, baseCols.departureFlight),
    },
    defaultRowScope,
    includeUnassignedIdsInAllZip: pickBool(
      src.includeUnassignedIdsInAllZip,
      fallback.includeUnassignedIdsInAllZip
    ),
    allowDeskHamperEdit: pickBool(src.allowDeskHamperEdit, fallback.allowDeskHamperEdit),
    allowDeskKeyHandover: pickBool(src.allowDeskKeyHandover, fallback.allowDeskKeyHandover),
  };
}

export function resolveEffectiveHospitalityConfig(
  wedding?: { hospitalityConfig?: Partial<IHospitalitySheetConfig> | null } | null,
  link?: {
    useWeddingDefault?: boolean;
    customConfig?: Partial<IHospitalitySheetConfig> | null;
  } | null,
  override?: Partial<IHospitalitySheetConfig> | null
): IHospitalitySheetConfig {
  const weddingCfg = sanitizeHospitalityConfig(wedding?.hospitalityConfig, DEFAULT_HOSPITALITY_CONFIG);
  const linkCfg =
    link && link.useWeddingDefault === false && link.customConfig
      ? sanitizeHospitalityConfig(link.customConfig, weddingCfg)
      : weddingCfg;
  if (!override) return linkCfg;
  return sanitizeHospitalityConfig(override, linkCfg);
}
