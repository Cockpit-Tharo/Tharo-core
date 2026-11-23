import type {
  DirectoryCategory,
  IndianStateTaxPreset,
  RealEstateProject,
  RealEstateUnit
} from '@/types/realEstate';

export const FALLBACK_HERO_IMAGE =
  'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1400&q=80';

export const BUILTIN_INDIAN_TAX_PRESETS: IndianStateTaxPreset[] = [
  {
    code: 'MH',
    name: 'Maharashtra (Mumbai, Pune, Thane)',
    stampDutyPct: 6,
    femaleBuyerRebatePct: 1,
    registrationPct: 1,
    registrationCap: 30000,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '1% Registration capped at ₹30,000 above ₹30L; 1% women rebate under Maharashtra Stamp Act.'
  },
  {
    code: 'KA',
    name: 'Karnataka (Bengaluru, Mysuru)',
    stampDutyPct: 5,
    femaleBuyerRebatePct: 0,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '5% Stamp Duty above ₹45L; 1% uncapped Registration on guidance or agreement value.'
  },
  {
    code: 'DL',
    name: 'Delhi NCR',
    stampDutyPct: 6,
    femaleBuyerRebatePct: 2,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '6% base / 4% female Stamp Duty plus 1% uncapped Registration against Circle Rate floor.'
  },
  {
    code: 'HR',
    name: 'Haryana (Gurugram, Faridabad)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 2,
    registrationPct: 1,
    registrationCap: 50000,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: 'Urban municipal Stamp Duty with tiered Registration cap up to ₹50,000.'
  },
  {
    code: 'UP',
    name: 'Uttar Pradesh (Noida, Lucknow)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 1,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '7% Stamp Duty (1% female rebate) plus 1% Registration on Circle Rate floor.'
  },
  {
    code: 'GJ',
    name: 'Gujarat (Ahmedabad, Surat)',
    stampDutyPct: 4.9,
    femaleBuyerRebatePct: 0,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '4.9% Stamp Duty with female exemption on Registration fee.'
  },
  {
    code: 'TN',
    name: 'Tamil Nadu (Chennai, Coimbatore)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 0,
    registrationPct: 2,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '7% Stamp Duty plus 2% Registration fee on guideline value.'
  },
  {
    code: 'KL',
    name: 'Kerala (Kochi, Thiruvananthapuram)',
    stampDutyPct: 8,
    femaleBuyerRebatePct: 0,
    registrationPct: 2,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '8% Stamp Duty plus 2% Registration fee on fair value.'
  }
];

export function formatMoneyCompact(amount: number, currency?: string): string {
  if (!amount || amount <= 0) return 'Price on Request';
  if (currency === 'AED') {
    return amount >= 1000000
      ? `AED ${(amount / 1000000).toFixed(2)}M`
      : `AED ${amount.toLocaleString('en-US')}`;
  }
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(2)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(2)} L`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatMoneyFull(amount: number, currency?: string): string {
  if (!amount || amount <= 0) return 'Price on Request';
  if (currency === 'AED') return `AED ${Math.round(amount).toLocaleString('en-US')}`;
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function inferListingCategory(
  unit: RealEstateUnit & { category?: DirectoryCategory },
  project?: RealEstateProject | null
): DirectoryCategory {
  if (
    unit.category === 'Agricultural' ||
    unit.category === 'Corporate' ||
    unit.category === 'Residential'
  ) {
    return unit.category;
  }
  if (project?.projectType === 'Agricultural' || project?.projectType === 'Plotted') {
    return 'Agricultural';
  }
  if (project?.projectType === 'Corporate' || project?.projectType === 'Commercial') {
    return 'Corporate';
  }
  if (unit.areaUnit && unit.areaUnit !== 'Sq.Ft') return 'Agricultural';
  const ut = (unit.unitType || '').toLowerCase();
  if (
    ut.includes('agricultural') ||
    ut.includes('farm') ||
    ut.includes('orchard') ||
    ut.includes('plot')
  ) {
    return 'Agricultural';
  }
  if (
    ut.includes('office') ||
    ut.includes('retail') ||
    ut.includes('showroom') ||
    ut.includes('warehouse') ||
    ut.includes('industrial') ||
    Boolean(unit.camPerSqFt) ||
    Boolean(unit.monthlyLeaseRent)
  ) {
    return 'Corporate';
  }
  return 'Residential';
}

export function isSafeMediaUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isPdfUrl(url?: string): boolean {
  return Boolean(url && /\.pdf(\?|$)/i.test(url.trim()));
}

export function normalizeVideoEmbedUrl(
  rawUrl?: string
): { kind: 'iframe' | 'video'; src: string } | null {
  if (!isSafeMediaUrl(rawUrl)) return null;
  const url = String(rawUrl).trim();
  if (/\.(mp4|webm|mov)(\?|$)/i.test(url)) {
    return { kind: 'video', src: url };
  }
  try {
    const parsed = new URL(url, 'https://example.com');
    const host = parsed.hostname.toLowerCase();
    if (host.includes('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v) return { kind: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(v)}` };
      if (parsed.pathname.startsWith('/embed/')) return { kind: 'iframe', src: url };
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id) return { kind: 'iframe', src: `https://www.youtube.com/embed/${encodeURIComponent(id)}` };
    }
    if (host.includes('vimeo.com')) {
      const id = parsed.pathname.replace(/^\//, '').split('/')[0];
      if (id && /^\d+$/.test(id)) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` };
      }
    }
  } catch {
    return null;
  }
  return { kind: 'iframe', src: url };
}

export function buildGoogleMapsQuery(
  coords?: { lat: number; lng: number } | null,
  addressParts?: Array<string | undefined | null>
): string {
  if (
    coords &&
    typeof coords.lat === 'number' &&
    typeof coords.lng === 'number' &&
    Number.isFinite(coords.lat) &&
    Number.isFinite(coords.lng) &&
    (coords.lat !== 0 || coords.lng !== 0)
  ) {
    return `${coords.lat},${coords.lng}`;
  }
  const clean = (addressParts || [])
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(', ');
  return clean || 'India';
}

export function buildGoogleMapsEmbedUrl(
  coords?: { lat: number; lng: number } | null,
  addressParts?: Array<string | undefined | null>
): string {
  const q = buildGoogleMapsQuery(coords, addressParts);
  return `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed`;
}

export function buildGoogleMapsDirectionsUrl(
  coords?: { lat: number; lng: number } | null,
  addressParts?: Array<string | undefined | null>
): string {
  const q = buildGoogleMapsQuery(coords, addressParts);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}
