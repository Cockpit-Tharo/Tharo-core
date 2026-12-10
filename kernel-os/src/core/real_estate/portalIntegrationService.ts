import crypto from 'crypto';
import axios from 'axios';
import { assertSafeOutboundUrlSyntax, safeAxiosRequest } from '../security/safeHttpClient';
import mongoose from 'mongoose';
import { stringify as csvStringify } from 'csv-stringify/sync';
import RealEstateLead, { IRealEstateLead } from '../../models/real_estate/RealEstateLead';
import RealEstateProperty from '../../models/real_estate/RealEstateProperty';
import RealEstateSettings, {
  IPortalChannelConfig,
  IPortalIntegrationsConfig,
  PortalChannelKey,
  createDefaultPortalChannelConfig,
  getOrCreateRealEstateSettings
} from '../../models/real_estate/RealEstateSettings';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import { emitTenantEvent } from '../events/realtimeEventHub';
import {
  allocateRoundRobinStaff,
  normalizeClientPhone,
  syncDeveloperLeadToCustomer
} from './developerClientSyncService';
import { clampNumber, escapeRegex, sanitizeInput } from './realEstateSecurity';

export interface PortalChannelMetadata {
  key: PortalChannelKey;
  slug: '99acres' | 'magicbricks' | 'housing';
  displayName: '99acres' | 'MagicBricks' | 'Housing.com';
  leadSource: '99acres' | 'MagicBricks' | 'Housing.com';
  propertyFlagKey?: 'ninetyNineAcres' | 'magicBricks';
}

export const PORTAL_METADATA_MAP: Record<PortalChannelKey, PortalChannelMetadata> = {
  ninetyNineAcres: {
    key: 'ninetyNineAcres',
    slug: '99acres',
    displayName: '99acres',
    leadSource: '99acres',
    propertyFlagKey: 'ninetyNineAcres'
  },
  magicBricks: {
    key: 'magicBricks',
    slug: 'magicbricks',
    displayName: 'MagicBricks',
    leadSource: 'MagicBricks',
    propertyFlagKey: 'magicBricks'
  },
  housing: {
    key: 'housing',
    slug: 'housing',
    displayName: 'Housing.com',
    leadSource: 'Housing.com'
  }
};

export const PORTAL_KEYS: PortalChannelKey[] = ['ninetyNineAcres', 'magicBricks', 'housing'];

export function resolvePortalKey(raw?: string | null): PortalChannelKey | null {
  const normalized = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  if (normalized === '99acres' || normalized === 'ninetynineacres') return 'ninetyNineAcres';
  if (normalized === 'magicbricks') return 'magicBricks';
  if (normalized === 'housing' || normalized === 'housingcom') return 'housing';
  return null;
}

// ── CRYPTOGRAPHIC SECRET ENCRYPTION & MASKING ────────────────────────────────

function getPortalEncryptionKey(): Buffer {
  const dedicated =
    (process.env.PORTAL_ENCRYPTION_KEY || '').trim() ||
    (process.env.PORTAL_CREDENTIALS_KEY || '').trim() ||
    (process.env.CONNECTOR_ENCRYPTION_KEY || '').trim();
  if (dedicated) {
    if (
      process.env.NODE_ENV === 'production' &&
      (dedicated === 'tharo-real-estate-portal-secret' || dedicated.length < 16)
    ) {
      throw new Error('PORTAL_ENCRYPTION_KEY must be a strong secret (>=16 chars) in production.');
    }
    return crypto.createHash('sha256').update(dedicated).digest();
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('PORTAL_ENCRYPTION_KEY (or CONNECTOR_ENCRYPTION_KEY) must be configured in production.');
  }
  const seed =
    process.env.JWT_SECRET ||
    'tharo-real-estate-portal-secret';
  return crypto.createHash('sha256').update(seed).digest();
}

export function encryptPortalSecret(raw?: string | null): string {
  const value = String(raw || '').trim();
  if (!value) return '';
  if (value.startsWith('enc:v1:')) return value;

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getPortalEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptPortalSecret(stored?: string | null): string {
  const value = String(stored || '').trim();
  if (!value) return '';
  if (!value.startsWith('enc:v1:')) return value;

  const parts = value.split(':');
  if (parts.length !== 5) return '';

  try {
    const iv = Buffer.from(parts[2], 'hex');
    const authTag = Buffer.from(parts[3], 'hex');
    const ciphertext = Buffer.from(parts[4], 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getPortalEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  } catch {
    return '';
  }
}

export function maskPortalSecret(storedOrPlain?: string | null): string {
  const plain = decryptPortalSecret(storedOrPlain);
  if (!plain) return '';
  if (plain.length <= 4) return '••••';
  return `••••${plain.slice(-4)}`;
}

export function safeTokenMatch(expected?: string | null, provided?: string | null): boolean {
  const a = String(expected || '').trim();
  const b = String(provided || '').trim();
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

// ── SSRF-GUARDED PULL ENDPOINT VALIDATION ────────────────────────────────────

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }

  // IPv4 literal check
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [a, b] = [Number(ipv4Match[1]), Number(ipv4Match[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }

  if (host.startsWith('fe80:') || host.startsWith('fc00:') || host.startsWith('fd')) {
    return true;
  }

  return false;
}

export function validatePublicPullEndpointUrl(
  rawUrl?: string | null,
  options: { allowPrivateForTest?: boolean } = {}
): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Pull endpoint URL must be a valid https:// or http:// URL.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Pull endpoint URL must start with https:// or http://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Pull endpoint URL must not contain inline credentials.');
  }

  const allowPrivate =
    process.env.NODE_ENV !== 'production' &&
    (Boolean(options.allowPrivateForTest) || process.env.ALLOW_PRIVATE_PORTAL_URLS === 'true');
  if (!allowPrivate) {
    assertSafeOutboundUrlSyntax(trimmed, { allowHttp: process.env.NODE_ENV !== 'production' });
  }

  return parsed.toString();
}

// ── LEAD PAYLOAD NORMALIZATION & IDEMPOTENT INGESTION ────────────────────────

function pickFirstString(obj: Record<string, any>, keys: string[], maxLen = 200): string {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) return val.trim().slice(0, maxLen);
    if (typeof val === 'number' && Number.isFinite(val)) return String(val).slice(0, maxLen);
  }
  return '';
}

function parsePortalNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.max(0, raw);
  const str = String(raw || '').trim().toLowerCase();
  if (!str) return 0;
  const num = parseFloat(str.replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(num)) return 0;
  if (/\b(cr|crore|crores)\b/.test(str)) return Math.round(num * 10_000_000);
  if (/\b(l|lac|lacs|lakh|lakhs)\b/.test(str)) return Math.round(num * 100_000);
  if (/\b(k)\b/.test(str)) return Math.round(num * 1_000);
  return Math.round(num);
}

function mapPortalPropertyType(rawType: string): IRealEstateLead['preferredType'] {
  const text = rawType.toLowerCase();
  if (text.includes('villa') || text.includes('bungalow')) return 'Villa';
  if (text.includes('penthouse')) return 'Penthouse';
  if (text.includes('office') || text.includes('commercial')) return 'Commercial Office';
  if (text.includes('shop') || text.includes('retail') || text.includes('showroom')) {
    return 'Retail Shop';
  }
  if (text.includes('plot') || text.includes('land')) return 'Plot';
  return 'Apartment';
}

export async function ingestPortalLead(params: {
  tenantId: string;
  portalKey: PortalChannelKey;
  payload: Record<string, any>;
  vertical?: 'broker_os' | 'developer_os';
  actorLabel?: string;
}): Promise<{ deduplicated: boolean; lead: IRealEstateLead }> {
  const meta = PORTAL_METADATA_MAP[params.portalKey];
  const raw = sanitizeInput(params.payload || {});
  const nested =
    raw.lead && typeof raw.lead === 'object'
      ? raw.lead
      : raw.enquiry && typeof raw.enquiry === 'object'
      ? raw.enquiry
      : raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)
      ? raw.data
      : raw;

  const merged: Record<string, any> = { ...raw, ...nested };

  const rawPhone = pickFirstString(
    merged,
    [
      'phone',
      'mobile',
      'senderMobile',
      'buyerMobile',
      'buyer_phone',
      'contact',
      'contactNo',
      'phoneNumber',
      'whatsapp'
    ],
    40
  );
  const cleanPhone = normalizeClientPhone(rawPhone);
  const digits = cleanPhone.replace(/[^0-9]/g, '');
  if (!cleanPhone || digits.length < 7) {
    throw new Error('A valid buyer mobile number is required in the portal lead payload.');
  }

  const name =
    pickFirstString(
      merged,
      ['name', 'fullName', 'leadName', 'buyerName', 'senderName', 'customerName', 'customer_name'],
      120
    ) || `${meta.displayName} Buyer`;
  const email = pickFirstString(merged, ['email', 'emailId', 'buyerEmail', 'mail'], 120);
  const externalLeadId = pickFirstString(
    merged,
    ['externalLeadId', 'leadId', 'enquiryId', 'queryId', 'refId', 'referenceId', 'id'],
    120
  );
  const project = pickFirstString(
    merged,
    ['project', 'projectName', 'interestedProject', 'propertyTitle', 'propertyName', 'subject'],
    160
  );
  const city = pickFirstString(merged, ['city', 'preferredCity', 'region'], 80);
  const locality = pickFirstString(
    merged,
    ['locality', 'preferredCommunity', 'area', 'location', 'subLocality'],
    120
  );
  const bedrooms = pickFirstString(merged, ['bedrooms', 'bhk', 'configuration', 'config'], 40);
  const propertyTypeRaw = pickFirstString(
    merged,
    ['propertyType', 'preferredType', 'unitType', 'category'],
    80
  );
  const messageNotes = pickFirstString(
    merged,
    ['notes', 'message', 'comments', 'query', 'remarks', 'description'],
    600
  );

  const budgetMin = clampNumber(
    parsePortalNumber(merged.budgetMin ?? merged.minBudget),
    0,
    100_000_000_000,
    0
  );
  const budgetMax = clampNumber(
    parsePortalNumber(merged.budgetMax ?? merged.maxBudget ?? merged.budget ?? merged.price),
    0,
    100_000_000_000,
    0
  );

  const settings = await getOrCreateRealEstateSettings(params.tenantId);
  const channelCfg = settings.portalIntegrations?.[params.portalKey];
  const vertical =
    params.vertical || settings.portalIntegrations?.defaultVertical || 'broker_os';

  // 1. Idempotency check by (externalPortal, externalLeadId) OR recent 7-day phone match
  let existingLead: IRealEstateLead | null = null;
  if (externalLeadId) {
    existingLead = await RealEstateLead.findOne({
      tenantId: params.tenantId,
      externalPortal: meta.leadSource,
      externalLeadId
    });
  }

  if (!existingLead) {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
    existingLead = await RealEstateLead.findOne({
      tenantId: params.tenantId,
      source: meta.leadSource,
      updatedAt: { $gte: sevenDaysAgo },
      $or: [
        { phone: cleanPhone },
        { phone: digits },
        ...(tail10.length >= 7 ? [{ phone: { $regex: `${escapeRegex(tail10)}$` } }] : [])
      ]
    });
  }

  const actor = params.actorLabel || `${meta.displayName} Portal Sync`;
  const summaryBits = [
    project ? `Property: ${project}` : '',
    locality || city ? `Location: ${[locality, city].filter(Boolean).join(', ')}` : '',
    messageNotes ? `Note: ${messageNotes}` : ''
  ].filter(Boolean);

  if (existingLead) {
    existingLead.activities = existingLead.activities || [];
    existingLead.activities.push({
      type: 'Note',
      summary: `${meta.displayName} repeat enquiry${
        summaryBits.length ? ` — ${summaryBits.join(' · ')}` : ''
      }`,
      actor,
      createdAt: new Date()
    });
    if (!existingLead.email && email) existingLead.email = email;
    if (!existingLead.interestedProject && project) existingLead.interestedProject = project;
    if (!existingLead.preferredCity && city) existingLead.preferredCity = city;
    if (!existingLead.externalLeadId && externalLeadId) {
      existingLead.externalPortal = meta.leadSource;
      existingLead.externalLeadId = externalLeadId;
    }
    await existingLead.save();
    return { deduplicated: true, lead: existingLead };
  }

  // 2. Optional Atomic Round-Robin Staff Assignment
  let assignedAgentId: string | undefined;
  let assignedAgentName: string | undefined;
  if (channelCfg?.autoAssignRoundRobin !== false && mongoose.Types.ObjectId.isValid(params.tenantId)) {
    const users = await User.find({
      tenantId: new mongoose.Types.ObjectId(params.tenantId),
      isActive: true,
      role: { $in: ['TENANT_ADMIN', 'AGENT'] }
    })
      .select('name email isOnline')
      .sort({ name: 1 })
      .lean();

    if (users.length > 0) {
      const roster = users.map((u: any) => ({
        id: String(u._id),
        name: String(u.name || u.email || 'Sales Advisor').trim(),
        isOnline: Boolean(u.isOnline)
      }));
      const [picked] = await allocateRoundRobinStaff(params.tenantId, roster, 1, {
        onlineOnly: true
      });
      if (picked) {
        assignedAgentId = picked.id;
        assignedAgentName = picked.name;
      }
    }
  }

  const preferredLocations = [locality, city].filter(Boolean);
  const newLead = await RealEstateLead.create({
    tenantId: params.tenantId,
    vertical,
    recordType: 'lead',
    name,
    fullName: name,
    phone: cleanPhone,
    email: email || undefined,
    country: 'IN',
    source: meta.leadSource,
    externalPortal: meta.leadSource,
    externalLeadId: externalLeadId || undefined,
    stage: 'New',
    score: budgetMax > 0 || project ? 68 : 55,
    budgetMin,
    budgetMax,
    currency: 'INR',
    preferredType: mapPortalPropertyType(propertyTypeRaw),
    preferredLocations,
    preferredCommunity: locality || undefined,
    preferredCity: city || undefined,
    bedroomPreference: bedrooms || undefined,
    propertyTypeInterest: propertyTypeRaw || undefined,
    rating: budgetMax > 0 ? 'Hot' : 'Warm',
    interestedProject: project || undefined,
    assignedAgent: assignedAgentId,
    assignedAgentId,
    assignedAgentName,
    slaStatus: 'healthy',
    slaDueAt: new Date(Date.now() + 15 * 60 * 1000),
    notes: messageNotes || undefined,
    activities: [
      {
        type: 'Note',
        summary: `Lead captured from ${meta.displayName}${
          summaryBits.length ? ` — ${summaryBits.join(' · ')}` : ''
        }`,
        actor,
        createdAt: new Date()
      }
    ]
  });

  await syncDeveloperLeadToCustomer(newLead, { createIfMissing: true }).catch(() => null);

  await RealEstateSettings.updateOne(
    { tenantId: params.tenantId },
    {
      $inc: { [`portalIntegrations.${params.portalKey}.leadsImportedCount`]: 1 },
      $set: { [`portalIntegrations.${params.portalKey}.lastSyncedAt`]: new Date() }
    }
  ).catch(() => null);

  emitTenantEvent(params.tenantId, 'lead:created', {
    leadId: String(newLead._id),
    source: meta.leadSource,
    name: newLead.name,
    vertical
  });

  return { deduplicated: false, lead: newLead };
}

// ── XML SYNDICATION FEED GENERATOR ───────────────────────────────────────────

function escapeXml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function generatePortalXmlFeed(params: {
  tenantId: string;
  portalParam: string;
  baseUrl?: string;
}): Promise<string> {
  const normalized = String(params.portalParam || 'all').trim().toLowerCase();
  const query: Record<string, any> = {
    tenantId: params.tenantId,
    isPublicHidden: { $ne: true },
    status: { $in: ['Active', 'Under Offer'] }
  };

  let feedLabel = 'All Active Portals';
  if (normalized === '99acres' || normalized === 'ninetynineacres') {
    query['portalSyndication.ninetyNineAcres'] = true;
    feedLabel = '99acres';
  } else if (normalized === 'magicbricks') {
    query['portalSyndication.magicBricks'] = true;
    feedLabel = 'MagicBricks';
  }

  const [tenantDoc, properties] = await Promise.all([
    mongoose.Types.ObjectId.isValid(params.tenantId)
      ? Tenant.findById(params.tenantId).select('name slug').lean()
      : null,
    RealEstateProperty.find(query).sort({ updatedAt: -1 }).limit(500).lean()
  ]);

  const tenantName = String((tenantDoc as any)?.name || 'Tharo Partner Agency');
  const origin = String(params.baseUrl || '').replace(/\/+$/, '');
  const generatedAt = new Date().toISOString();

  const propertyNodes = properties
    .map((prop: any) => {
      const refCode = prop.propertyCode || String(prop._id);
      const listingPath = `/p/property/${encodeURIComponent(refCode)}`;
      const microUrl = origin ? `${origin}${listingPath}` : listingPath;
      const imagesXml = Array.isArray(prop.images)
        ? prop.images
            .filter((img: unknown) => typeof img === 'string' && img.trim())
            .slice(0, 12)
            .map((img: string) => `      <imageUrl>${escapeXml(img)}</imageUrl>`)
            .join('\n')
        : '';

      return [
        `    <property id="${escapeXml(String(prop._id))}" code="${escapeXml(refCode)}">`,
        `      <title>${escapeXml(prop.title)}</title>`,
        `      <listingType>${escapeXml(prop.listingType || 'Sale')}</listingType>`,
        `      <category>${escapeXml(prop.category || 'Residential')}</category>`,
        `      <propertyType>${escapeXml(prop.propertyType || 'Apartment')}</propertyType>`,
        `      <inventoryCategory>${escapeXml(prop.inventoryCategory || 'Resale Direct')}</inventoryCategory>`,
        `      <status>${escapeXml(prop.status || 'Active')}</status>`,
        `      <city>${escapeXml(prop.city || '')}</city>`,
        `      <locality>${escapeXml(prop.community || '')}</locality>`,
        `      <address>${escapeXml(prop.address || '')}</address>`,
        `      <bedrooms>${Number(prop.bedrooms || 0)}</bedrooms>`,
        `      <bathrooms>${Number(prop.bathrooms || 0)}</bathrooms>`,
        `      <builtUpAreaSqFt>${Number(prop.builtUpAreaSqFt || 0)}</builtUpAreaSqFt>`,
        `      <carpetAreaSqFt>${Number(prop.carpetAreaSqFt || 0)}</carpetAreaSqFt>`,
        `      <price currency="${escapeXml(prop.currency || 'INR')}">${Number(prop.price || 0)}</price>`,
        `      <furnishingStatus>${escapeXml(prop.furnishingStatus || 'Semi-Furnished')}</furnishingStatus>`,
        `      <reraId>${escapeXml(prop.permitNumber || prop.developerDetails?.projectReraId || '')}</reraId>`,
        `      <listingUrl>${escapeXml(microUrl)}</listingUrl>`,
        `      <portals ninetyNineAcres="${Boolean(prop.portalSyndication?.ninetyNineAcres)}" magicBricks="${Boolean(
          prop.portalSyndication?.magicBricks
        )}" />`,
        imagesXml ? `      <images>\n${imagesXml}\n      </images>` : `      <images />`,
        `      <updatedAt>${escapeXml(
          prop.updatedAt ? new Date(prop.updatedAt).toISOString() : generatedAt
        )}</updatedAt>`,
        `    </property>`
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<realEstateFeed portal="${escapeXml(feedLabel)}" tenant="${escapeXml(
      tenantName
    )}" generatedAt="${escapeXml(generatedAt)}" total="${properties.length}">`,
    '  <properties>',
    propertyNodes,
    '  </properties>',
    '</realEstateFeed>',
    ''
  ].join('\n');
}

// ── CSV BULK EXPORT (FOR MANUAL PORTAL EXCEL/CSV UPLOADERS) ──────────────────

function sanitizeCsvCell(val: unknown): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) return `'${str}`;
  return str;
}

export async function generatePortalPropertiesCsv(params: {
  tenantId: string;
  portalParam?: string;
}): Promise<{ csv: string; count: number }> {
  const normalized = String(params.portalParam || 'all').trim().toLowerCase();
  const query: Record<string, any> = {
    tenantId: params.tenantId,
    isPublicHidden: { $ne: true }
  };
  if (normalized === '99acres') query['portalSyndication.ninetyNineAcres'] = true;
  if (normalized === 'magicbricks') query['portalSyndication.magicBricks'] = true;

  const properties = await RealEstateProperty.find(query).sort({ updatedAt: -1 }).limit(1000).lean();

  const headers = [
    'Property Code',
    'Title',
    'Listing Intent',
    'Category',
    'Property Type',
    'City',
    'Locality',
    'Address',
    'Bedrooms',
    'Bathrooms',
    'Super Built-up Area (Sq.Ft)',
    'Carpet Area (Sq.Ft)',
    'Price',
    'Currency',
    'Furnishing',
    'RERA / Permit No',
    'Status',
    '99acres Live',
    'MagicBricks Live',
    'Primary Image URL'
  ];

  const rows = properties.map((p: any) => [
    sanitizeCsvCell(p.propertyCode),
    sanitizeCsvCell(p.title),
    sanitizeCsvCell(p.listingType || 'Sale'),
    sanitizeCsvCell(p.category || 'Residential'),
    sanitizeCsvCell(p.propertyType || 'Apartment'),
    sanitizeCsvCell(p.city),
    sanitizeCsvCell(p.community),
    sanitizeCsvCell(p.address),
    Number(p.bedrooms || 0),
    Number(p.bathrooms || 0),
    Number(p.builtUpAreaSqFt || 0),
    Number(p.carpetAreaSqFt || 0),
    Number(p.price || 0),
    sanitizeCsvCell(p.currency || 'INR'),
    sanitizeCsvCell(p.furnishingStatus || 'Semi-Furnished'),
    sanitizeCsvCell(p.permitNumber || p.developerDetails?.projectReraId || ''),
    sanitizeCsvCell(p.status || 'Active'),
    p.portalSyndication?.ninetyNineAcres ? 'Yes' : 'No',
    p.portalSyndication?.magicBricks ? 'Yes' : 'No',
    sanitizeCsvCell(Array.isArray(p.images) && p.images[0] ? p.images[0] : '')
  ]);

  const csvBody = csvStringify([headers, ...rows]);
  return { csv: `\uFEFF${csvBody}`, count: properties.length };
}

// ── PULL SYNC ADAPTER (RUNS IMMEDIATELY ONCE PORTAL API KEYS ARE ADDED) ──────

export interface PortalPullSyncResult {
  portal: PortalChannelKey;
  displayName: string;
  status: 'ok' | 'pending_credentials' | 'disabled' | 'error';
  createdCount: number;
  deduplicatedCount: number;
  message: string;
}

export async function syncConfiguredPortals(params: {
  tenantId: string;
  targetPortal?: PortalChannelKey | 'all';
  allowPrivateUrlsForTest?: boolean;
}): Promise<PortalPullSyncResult[]> {
  const settings = await getOrCreateRealEstateSettings(params.tenantId);
  const integrations = settings.portalIntegrations;
  const keys =
    params.targetPortal && params.targetPortal !== 'all'
      ? [params.targetPortal]
      : PORTAL_KEYS;

  const results: PortalPullSyncResult[] = [];

  for (const key of keys) {
    const meta = PORTAL_METADATA_MAP[key];
    const cfg: IPortalChannelConfig =
      (integrations?.[key] as IPortalChannelConfig) || createDefaultPortalChannelConfig();

    if (!cfg.enabled) {
      results.push({
        portal: key,
        displayName: meta.displayName,
        status: 'disabled',
        createdCount: 0,
        deduplicatedCount: 0,
        message: `${meta.displayName} sync is paused. Enable it to activate lead pulls.`
      });
      continue;
    }

    const plainApiKey = decryptPortalSecret(cfg.apiKey);
    const plainApiSecret = decryptPortalSecret(cfg.apiSecret);
    const hasCredentials = Boolean(plainApiKey || cfg.username || cfg.accountId);

    if (!hasCredentials) {
      const msg = `Waiting for ${meta.displayName} API key / credentials. Webhook Push & XML Feed are already active.`;
      await RealEstateSettings.updateOne(
        { tenantId: params.tenantId },
        {
          $set: {
            [`portalIntegrations.${key}.lastSyncStatus`]: 'pending_credentials',
            [`portalIntegrations.${key}.lastSyncMessage`]: msg
          }
        }
      );
      results.push({
        portal: key,
        displayName: meta.displayName,
        status: 'pending_credentials',
        createdCount: 0,
        deduplicatedCount: 0,
        message: msg
      });
      continue;
    }

    if (!cfg.pullEndpointUrl) {
      const msg = `API key saved cleanly. Paste your ${meta.displayName} Lead Pull Endpoint URL when ready, or use instant Webhook Push.`;
      await RealEstateSettings.updateOne(
        { tenantId: params.tenantId },
        {
          $set: {
            [`portalIntegrations.${key}.lastSyncStatus`]: 'pending_credentials',
            [`portalIntegrations.${key}.lastSyncMessage`]: msg
          }
        }
      );
      results.push({
        portal: key,
        displayName: meta.displayName,
        status: 'pending_credentials',
        createdCount: 0,
        deduplicatedCount: 0,
        message: msg
      });
      continue;
    }

    try {
      const safeEndpoint = validatePublicPullEndpointUrl(cfg.pullEndpointUrl, {
        allowPrivateForTest: params.allowPrivateUrlsForTest
      });

      const pullHeaders = {
        Accept: 'application/json',
        ...(plainApiKey ? { 'x-api-key': plainApiKey, Authorization: `Bearer ${plainApiKey}` } : {}),
        ...(plainApiSecret ? { 'x-api-secret': plainApiSecret } : {}),
        ...(cfg.username ? { 'x-portal-username': cfg.username } : {}),
        ...(cfg.accountId ? { 'x-portal-account-id': cfg.accountId } : {})
      };
      const allowPrivateInDev =
        process.env.NODE_ENV !== 'production' &&
        (Boolean(params.allowPrivateUrlsForTest) || process.env.ALLOW_PRIVATE_PORTAL_URLS === 'true');
      const response = allowPrivateInDev
        ? await axios.get(safeEndpoint, { timeout: 10000, maxRedirects: 0, headers: pullHeaders })
        : await safeAxiosRequest(safeEndpoint, {
            method: 'GET',
            timeout: 10000,
            headers: pullHeaders,
            allowHttp: process.env.NODE_ENV !== 'production'
          });

      const body = response.data;
      const items: Record<string, any>[] = Array.isArray(body)
        ? body
        : Array.isArray(body?.leads)
        ? body.leads
        : Array.isArray(body?.enquiries)
        ? body.enquiries
        : Array.isArray(body?.data)
        ? body.data
        : [];

      let createdCount = 0;
      let deduplicatedCount = 0;

      for (const item of items.slice(0, 200)) {
        try {
          const outcome = await ingestPortalLead({
            tenantId: params.tenantId,
            portalKey: key,
            payload: item,
            actorLabel: `${meta.displayName} API Pull`
          });
          if (outcome.deduplicated) deduplicatedCount++;
          else createdCount++;
        } catch {
          // Skip malformed individual row while continuing valid batch rows
        }
      }

      const msg =
        items.length === 0
          ? `Connected cleanly — no new ${meta.displayName} enquiries returned.`
          : `Synced ${createdCount} new lead${createdCount === 1 ? '' : 's'} (${deduplicatedCount} merged).`;

      await RealEstateSettings.updateOne(
        { tenantId: params.tenantId },
        {
          $set: {
            [`portalIntegrations.${key}.lastSyncedAt`]: new Date(),
            [`portalIntegrations.${key}.lastSyncStatus`]: 'ok',
            [`portalIntegrations.${key}.lastSyncMessage`]: msg
          }
        }
      );

      results.push({
        portal: key,
        displayName: meta.displayName,
        status: 'ok',
        createdCount,
        deduplicatedCount,
        message: msg
      });
    } catch (err: any) {
      const msg = String(err?.response?.data?.message || err?.message || 'Portal pull sync failed').slice(0, 240);
      await RealEstateSettings.updateOne(
        { tenantId: params.tenantId },
        {
          $set: {
            [`portalIntegrations.${key}.lastSyncStatus`]: 'error',
            [`portalIntegrations.${key}.lastSyncMessage`]: msg
          }
        }
      );
      results.push({
        portal: key,
        displayName: meta.displayName,
        status: 'error',
        createdCount: 0,
        deduplicatedCount: 0,
        message: msg
      });
    }
  }

  return results;
}

// ── SAFE SANITIZED DTO FOR AUTHENTICATED CONFIG RESPONSES ────────────────────

export function serializePortalConfigDto(
  settingsIntegrations: IPortalIntegrationsConfig | undefined,
  options: {
    origin?: string;
    syndicatedCounts?: { ninetyNineAcres: number; magicBricks: number; totalActive: number };
    revealSecrets?: boolean;
  } = {}
) {
  const baseOrigin = String(options.origin || '').replace(/\/+$/, '');
  const makeUrl = (relPath: string) => (baseOrigin ? `${baseOrigin}${relPath}` : relPath);

  const rawWebhookSecret = settingsIntegrations?.webhookSecret || '';
  const rawFeedToken = settingsIntegrations?.feedToken || '';
  const shouldExposeRaw =
    Boolean(options.revealSecrets) || process.env.NODE_ENV !== 'production';
  const webhookSecret = shouldExposeRaw ? rawWebhookSecret : maskPortalSecret(rawWebhookSecret);
  const feedToken = shouldExposeRaw ? rawFeedToken : maskPortalSecret(rawFeedToken);
  const urlSecretParam = shouldExposeRaw ? rawWebhookSecret : '<REDACTED>';
  const urlFeedParam = shouldExposeRaw ? rawFeedToken : '<REDACTED>';

  const serializeChannel = (key: PortalChannelKey) => {
    const raw =
      (settingsIntegrations?.[key] as IPortalChannelConfig | undefined) ||
      createDefaultPortalChannelConfig();
    return {
      enabled: Boolean(raw.enabled),
      accountId: raw.accountId || '',
      username: raw.username || '',
      hasApiKey: Boolean(decryptPortalSecret(raw.apiKey)),
      apiKeyMasked: maskPortalSecret(raw.apiKey),
      hasApiSecret: Boolean(decryptPortalSecret(raw.apiSecret)),
      apiSecretMasked: maskPortalSecret(raw.apiSecret),
      pullEndpointUrl: raw.pullEndpointUrl || '',
      autoAssignRoundRobin: raw.autoAssignRoundRobin !== false,
      lastSyncedAt: raw.lastSyncedAt || null,
      lastSyncStatus: raw.lastSyncStatus || 'never',
      lastSyncMessage: raw.lastSyncMessage || '',
      leadsImportedCount: Number(raw.leadsImportedCount || 0)
    };
  };

  return {
    webhookSecret,
    webhookSecretMasked: maskPortalSecret(rawWebhookSecret),
    hasWebhookSecret: Boolean(rawWebhookSecret),
    feedToken,
    feedTokenMasked: maskPortalSecret(rawFeedToken),
    hasFeedToken: Boolean(rawFeedToken),
    defaultVertical: settingsIntegrations?.defaultVertical || 'broker_os',
    ninetyNineAcres: serializeChannel('ninetyNineAcres'),
    magicBricks: serializeChannel('magicBricks'),
    housing: serializeChannel('housing'),
    webhookUrls: {
      ninetyNineAcres: makeUrl(`/api/real-estate/portals/webhook/99acres?secret=${urlSecretParam}`),
      magicBricks: makeUrl(`/api/real-estate/portals/webhook/magicbricks?secret=${urlSecretParam}`),
      housing: makeUrl(`/api/real-estate/portals/webhook/housing?secret=${urlSecretParam}`)
    },
    xmlFeedUrls: {
      ninetyNineAcres: makeUrl(`/api/real-estate/portals/feed/99acres.xml?token=${urlFeedParam}`),
      magicBricks: makeUrl(`/api/real-estate/portals/feed/magicbricks.xml?token=${urlFeedParam}`),
      all: makeUrl(`/api/real-estate/portals/feed/all.xml?token=${urlFeedParam}`)
    },
    syndicatedCounts: options.syndicatedCounts || {
      ninetyNineAcres: 0,
      magicBricks: 0,
      totalActive: 0
    }
  };
}
