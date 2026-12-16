export interface WeddingCountryTimezoneOption {
  code: string;
  label: string;
  timezone: string;
}

export const WEDDING_COUNTRY_TIMEZONES: WeddingCountryTimezoneOption[] = [
  { code: 'IN', label: 'India (IST)', timezone: 'Asia/Kolkata' },
  { code: 'AE', label: 'UAE / Dubai (GST)', timezone: 'Asia/Dubai' },
  { code: 'TH', label: 'Thailand (ICT)', timezone: 'Asia/Bangkok' },
  { code: 'ID', label: 'Indonesia / Bali (WITA)', timezone: 'Asia/Makassar' },
  { code: 'IT', label: 'Italy (CET/CEST)', timezone: 'Europe/Rome' },
  { code: 'GB', label: 'United Kingdom (GMT/BST)', timezone: 'Europe/London' },
  { code: 'US', label: 'United States (EST/EDT)', timezone: 'America/New_York' },
  { code: 'CA', label: 'Canada (EST/EDT)', timezone: 'America/Toronto' },
  { code: 'SG', label: 'Singapore (SGT)', timezone: 'Asia/Singapore' },
  { code: 'TR', label: 'Turkey (TRT)', timezone: 'Europe/Istanbul' },
  { code: 'OM', label: 'Oman (GST)', timezone: 'Asia/Muscat' },
  { code: 'MU', label: 'Mauritius (MUT)', timezone: 'Indian/Mauritius' },
  { code: 'CUSTOM', label: 'Other Country (Custom Timezone)', timezone: '' },
];

export type WeddingDietaryPresetKey = 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom';

export interface WeddingDietaryPresetConfig {
  key: Exclude<WeddingDietaryPresetKey, 'custom'>;
  label: string;
  subtitle: string;
  beverageEnabled: boolean;
  dietaryOptions: Array<{
    key: string;
    label: string;
    enabled: boolean;
    isChauviharEarlyMeal?: boolean;
    sortOrder: number;
  }>;
}

export const WEDDING_DIETARY_PRESETS: WeddingDietaryPresetConfig[] = [
  {
    key: 'pure_veg',
    label: 'Pure Veg',
    subtitle: 'Veg, Jain & Kids Meal · Dry / Mocktails default',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'veg', label: 'Pure Veg', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, isChauviharEarlyMeal: true, sortOrder: 2 },
      { key: 'kids_meal', label: 'Kids Meal', enabled: true, sortOrder: 3 },
    ],
  },
  {
    key: 'jain',
    label: 'Jain (No Onion / Garlic)',
    subtitle: 'Jain + Early Sunset Chauvihar & Veg · Dry default',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 1 },
      { key: 'chauvihar', label: 'Chauvihar (Early Sunset Meal)', enabled: true, isChauviharEarlyMeal: true, sortOrder: 2 },
      { key: 'veg', label: 'Regular Veg', enabled: true, sortOrder: 3 },
      { key: 'kids_meal', label: 'Kids Meal', enabled: true, sortOrder: 4 },
    ],
  },
  {
    key: 'non_veg_bar',
    label: 'Non-Veg + Bar',
    subtitle: 'Veg, Non-Veg, Jain, Kids Meal & Bar/Drinks RSVP',
    beverageEnabled: true,
    dietaryOptions: [
      { key: 'veg', label: 'Veg', enabled: true, sortOrder: 1 },
      { key: 'non_veg', label: 'Non-Veg', enabled: true, sortOrder: 2 },
      { key: 'jain', label: 'Jain', enabled: true, isChauviharEarlyMeal: true, sortOrder: 3 },
      { key: 'kids_meal', label: 'Kids Meal', enabled: true, sortOrder: 4 },
    ],
  },
];

export function getTimezoneForCountry(countryCode: string, fallback = 'Asia/Kolkata'): string {
  const hit = WEDDING_COUNTRY_TIMEZONES.find((c) => c.code === countryCode);
  return hit?.timezone || fallback;
}

export function detectCountryFromTimezone(timezone?: string, savedCountry?: string): string {
  if (savedCountry && WEDDING_COUNTRY_TIMEZONES.some((c) => c.code === savedCountry)) {
    return savedCountry;
  }
  const clean = String(timezone || '').trim();
  if (!clean) return 'IN';
  const hit = WEDDING_COUNTRY_TIMEZONES.find((c) => c.timezone === clean);
  return hit ? hit.code : 'CUSTOM';
}
