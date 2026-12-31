'use client';

export interface HospitalityDirectoryEntry {
  id: string;
  category: 'planner' | 'hotel' | 'transport' | 'medical' | 'other';
  label: string;
  subtitle: string;
  phoneE164: string;
  telHref: string;
  whatsappHref: string;
}

export function cleanDigits(phone?: string | null): string {
  return String(phone || '').replace(/[^0-9]/g, '');
}

export function buildWhatsAppHref(phone?: string | null, message = ''): string {
  const digits = cleanDigits(phone);
  if (!digits) return '';
  return `https://wa.me/${digits}${message ? `?text=${encodeURIComponent(message)}` : ''}`;
}

export function buildHospitalityEntries(
  wedding: any,
  contextLabel = ''
): HospitalityDirectoryEntry[] {
  if (!wedding) return [];
  const entries: HospitalityDirectoryEntry[] = [];
  const seen = new Set<string>();
  const dir = wedding.hospitalityDirectory || {};
  const weddingTitle = wedding.title || `${wedding.coupleNames?.partner1 || ''} & ${wedding.coupleNames?.partner2 || ''}`.trim();

  const pushEntry = (
    id: string,
    category: HospitalityDirectoryEntry['category'],
    label: string,
    subtitle: string,
    rawPhone?: string | null
  ) => {
    const phone = String(rawPhone || '').trim();
    const digits = cleanDigits(phone);
    if (!digits) return;
    const dedupeKey = `${category}:${digits}`;
    if (seen.has(dedupeKey)) return;
    seen.add(dedupeKey);
    const intro = contextLabel
      ? `Namaste! Regarding ${contextLabel} (${weddingTitle}): `
      : `Namaste! Regarding ${weddingTitle}: `;
    entries.push({
      id,
      category,
      label,
      subtitle,
      phoneE164: phone,
      telHref: `tel:${phone}`,
      whatsappHref: buildWhatsAppHref(phone, intro),
    });
  };

  const hostSupportDir: any[] = Array.isArray(wedding.hostSupportDirectory)
    ? wedding.hostSupportDirectory
    : [];
  for (const item of hostSupportDir) {
    if (!item?.phoneE164) continue;
    const tagLower = String(item.responsibilityTag || '').toLowerCase();
    const cat: HospitalityDirectoryEntry['category'] =
      tagLower.includes('hotel') || tagLower.includes('room') || tagLower.includes('desk')
        ? 'hotel'
        : tagLower.includes('transport') || tagLower.includes('pickup') || tagLower.includes('airport')
        ? 'transport'
        : tagLower.includes('medical') || tagLower.includes('doctor') || tagLower.includes('elder')
        ? 'medical'
        : tagLower.includes('planner') || tagLower.includes('concierge') || tagLower.includes('lead')
        ? 'planner'
        : 'other';
    pushEntry(
      String(item.id || `${cat}-${item.phoneE164}`),
      cat,
      item.name || item.responsibilityTag || 'Hospitality Desk',
      [item.responsibilityTag, item.propertyScope].filter(Boolean).join(' · ') || 'Celebration support desk',
      item.phoneE164
    );
  }

  pushEntry(
    'planner_concierge',
    'planner',
    'Wedding Concierge',
    wedding.leadPartnerName ? `Lead Planner · ${wedding.leadPartnerName}` : 'Direct event & celebration helpdesk',
    dir.plannerConciergePhone || wedding.leadPartnerPhoneE164 || wedding.hospitalityDeskPhoneE164
  );
  pushEntry(
    'hotel_desk',
    'hotel',
    'Hotel Front Desk',
    wedding.venueName ? `${wedding.venueName} · Rooms & Check-in` : 'Rooms, keys & early check-in support',
    dir.hotelDeskPhone
  );
  pushEntry(
    'transport_desk',
    'transport',
    'Transport & Pickups',
    'Airport transfers, cars & shuttles',
    dir.transportDeskPhone
  );
  pushEntry(
    'medical_desk',
    'medical',
    'Medical & Mobility',
    'On-call doctor, wheelchair & elder care',
    dir.medicalDeskPhone
  );

  const extraContacts: any[] = Array.isArray(wedding.helpdeskContacts) ? wedding.helpdeskContacts : [];
  for (const c of extraContacts) {
    if (!c?.phoneE164 || c?.enabled === false) continue;
    const cat: HospitalityDirectoryEntry['category'] =
      c.category === 'hotel_desk'
        ? 'hotel'
        : c.category === 'transport'
        ? 'transport'
        : c.category === 'medical_wheelchair' || c.category === 'emergency'
        ? 'medical'
        : c.category === 'planner_desk'
        ? 'planner'
        : 'other';
    pushEntry(
      String(c.contactId || `${cat}-${c.phoneE164}`),
      cat,
      c.label || 'Hospitality Desk',
      [c.contactName, c.deskLocation].filter(Boolean).join(' · ') || 'Celebration support desk',
      c.phoneE164
    );
  }

  return entries;
}

export function formatWeddingSideParentsLine(
  father?: string | null,
  mother?: string | null,
  legacyLine?: string | null
): string {
  const f = String(father || '').trim();
  const m = String(mother || '').trim();
  if (m && f) return `${m} & ${f}`;
  if (m) return m;
  if (f) return f;
  return String(legacyLine || '').trim();
}

export function getWeddingParentSides(wedding: any) {
  const p = wedding?.parentsNames || {};
  const brideFather = String(p.brideFather || '').trim();
  const brideMother = String(p.brideMother || '').trim();
  const groomFather = String(p.groomFather || '').trim();
  const groomMother = String(p.groomMother || '').trim();
  const brideLegacy = String(p.brideParents || '').trim();
  const groomLegacy = String(p.groomParents || '').trim();
  return {
    brideFather,
    brideMother,
    groomFather,
    groomMother,
    brideDisplay: formatWeddingSideParentsLine(brideFather, brideMother, brideLegacy),
    groomDisplay: formatWeddingSideParentsLine(groomFather, groomMother, groomLegacy),
  };
}

export function getWeddingParentsLine(wedding: any): string {
  const { brideDisplay, groomDisplay } = getWeddingParentSides(wedding);
  if (brideDisplay && groomDisplay) return `${brideDisplay} & ${groomDisplay}`;
  return brideDisplay || groomDisplay || '';
}

export function getCountdownBadgeLabel(
  startDate?: string | Date | null,
  endDate?: string | Date | null,
  status?: string,
  timeZone = 'Asia/Kolkata'
): string {
  if (status === 'post_wedding' || status === 'archived') return 'Celebration Memories';
  if (!startDate) return 'Upcoming Celebration';
  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : start;
  if (Number.isNaN(start.getTime())) return 'Upcoming Celebration';

  const toDayNumber = (dt: Date) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const y = Number(parts.find((p) => p.type === 'year')?.value || 0);
    const m = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const d = Number(parts.find((p) => p.type === 'day')?.value || 1);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };

  const todayNum = toDayNumber(new Date());
  const startNum = toDayNumber(start);
  const endNum = toDayNumber(end);

  if (todayNum < startNum) {
    const diff = startNum - todayNum;
    return diff === 1 ? 'Tomorrow' : `${diff} Days to Go`;
  }
  if (todayNum <= endNum) {
    const dayIdx = todayNum - startNum + 1;
    return `Day ${dayIdx} · Live`;
  }
  return 'Celebration Complete';
}

export function getDateKeyInTz(dateInput: Date | string | undefined | null, timeZone = 'Asia/Kolkata'): string {
  if (!dateInput) return '';
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

export function formatCeremonyTimeRange(
  startIso?: string | Date | null,
  endIso?: string | Date | null,
  delayMinutes = 0,
  timeZone = 'Asia/Kolkata'
): { dayLabel: string; shortDate: string; startLabel: string; rangeLabel: string } {
  if (!startIso) {
    return { dayLabel: 'Schedule TBD', shortDate: 'TBD', startLabel: 'TBD', rangeLabel: 'Timing TBD' };
  }
  const shiftMs = (Number(delayMinutes) || 0) * 60 * 1000;
  const s = new Date(new Date(startIso).getTime() + shiftMs);
  const e = endIso ? new Date(new Date(endIso).getTime() + shiftMs) : null;
  if (Number.isNaN(s.getTime())) {
    return { dayLabel: 'Schedule TBD', shortDate: 'TBD', startLabel: 'TBD', rangeLabel: 'Timing TBD' };
  }
  const dayLabel = s.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone,
  });
  const shortDate = s.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    timeZone,
  });
  const tf = (dt: Date) =>
    dt.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    });
  const startLabel = tf(s);
  const rangeLabel = e && !Number.isNaN(e.getTime()) ? `${startLabel} – ${tf(e)}` : startLabel;
  return { dayLabel, shortDate, startLabel, rangeLabel };
}

export function formatShortVenueTime(iso?: string | Date | null, timeZone = 'Asia/Kolkata'): string {
  if (!iso) return 'Timing TBD';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Timing TBD';
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    }).format(dt);
  } catch {
    return dt.toLocaleString('en-IN');
  }
}

export function formatHour12(hour?: number, minute?: number): string {
  const h = Number.isFinite(Number(hour)) ? Math.max(0, Math.min(23, Math.floor(Number(hour)))) : 14;
  const m = Number.isFinite(Number(minute)) ? Math.max(0, Math.min(59, Math.floor(Number(minute)))) : 0;
  const mm = String(m).padStart(2, '0');
  if (h === 0) return `12:${mm} AM`;
  if (h < 12) return `${h}:${mm} AM`;
  if (h === 12) return `12:${mm} PM`;
  return `${h - 12}:${mm} PM`;
}

export function groupCeremoniesByDay(ceremonies: any[], timeZone = 'Asia/Kolkata') {
  const groups: Array<{
    dateKey: string;
    dayIndex: number;
    pillLabel: string;
    fullDateLabel: string;
    ceremonies: any[];
  }> = [];
  const map = new Map<string, number>();

  for (const c of ceremonies || []) {
    const key = getDateKeyInTz(c.startTime, timeZone) || 'tbd';
    const existingIdx = map.get(key);
    if (existingIdx !== undefined) {
      groups[existingIdx].ceremonies.push(c);
    } else {
      const idx = groups.length;
      map.set(key, idx);
      const dt = c.startTime ? new Date(c.startTime) : null;
      const shortDate =
        dt && !Number.isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone })
          : 'TBD';
      const fullDateLabel =
        dt && !Number.isNaN(dt.getTime())
          ? dt.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone })
          : 'Date to be announced';
      groups.push({
        dateKey: key,
        dayIndex: idx + 1,
        pillLabel: `Day ${idx + 1} · ${shortDate}`,
        fullDateLabel,
        ceremonies: [c],
      });
    }
  }
  return groups;
}

export interface DressSwatchItem {
  hex: string;
  label: string;
}

const PHASE_FALLBACK_SWATCHES: Record<string, DressSwatchItem[]> = {
  haldi: [
    { hex: '#FACC15', label: 'Yellow' },
    { hex: '#F97316', label: 'Orange' },
    { hex: '#F6EFE2', label: 'Cream' },
  ],
  mehendi: [
    { hex: '#15803D', label: 'Green' },
    { hex: '#86EFAC', label: 'Mint' },
    { hex: '#D4AF37', label: 'Gold' },
  ],
  sangeet: [
    { hex: '#1E3A8A', label: 'Navy Blue' },
    { hex: '#D4AF37', label: 'Gold' },
    { hex: '#7F1D1D', label: 'Maroon' },
  ],
  pheras: [
    { hex: '#BE123C', label: 'Crimson' },
    { hex: '#D4AF37', label: 'Gold' },
    { hex: '#F6EFE2', label: 'Cream' },
  ],
  reception: [
    { hex: '#171717', label: 'Black' },
    { hex: '#D4AF37', label: 'Gold' },
    { hex: '#FFFFFF', label: 'White' },
  ],
};

export function resolveCeremonyDressSwatches(ceremony: any): DressSwatchItem[] {
  const raw = ceremony?.dressColorSwatches;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .map((s: any, idx: number) => {
        if (typeof s === 'string' && s.trim()) {
          return { hex: s.trim(), label: `Color ${idx + 1}` };
        }
        if (s && typeof s === 'object' && s.hex) {
          return { hex: String(s.hex).trim(), label: String(s.label || s.name || `Color ${idx + 1}`) };
        }
        return null;
      })
      .filter(Boolean) as DressSwatchItem[];
  }
  const phase = String(ceremony?.phaseKey || '').toLowerCase();
  if (PHASE_FALLBACK_SWATCHES[phase]) {
    return PHASE_FALLBACK_SWATCHES[phase];
  }
  return [
    { hex: '#7F1D1D', label: 'Maroon' },
    { hex: '#D4AF37', label: 'Gold' },
    { hex: '#F6EFE2', label: 'Cream' },
  ];
}

export function formatOriginLabel(origin?: string | null): string {
  const v = String(origin || '').trim().toLowerCase();
  if (v === 'local' || v === 'native' || v === 'local city') return 'Native';
  if (v === 'nri') return 'NRI';
  return 'Domestic';
}

export function isLocalGuestOrigin(household: any): boolean {
  return String(household?.guestOrigin || '').toLowerCase() === 'local';
}

export function formatUnitLabel(room: any): string {
  const rawType = String(room?.unitType || 'room').toLowerCase();
  const typeLabel =
    rawType === 'villa'
      ? 'Villa'
      : rawType === 'cottage'
      ? 'Cottage'
      : rawType === 'suite'
      ? 'Suite'
      : rawType === 'tent'
      ? 'Tent'
      : 'Room';
  return `${typeLabel} ${room?.roomNumber || ''}`.trim();
}
