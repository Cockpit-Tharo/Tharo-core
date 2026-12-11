import { IVerticalAdapter } from './IVerticalAdapter';
import { DentalAdapter } from './dental/DentalAdapter';
import { RealEstateAdapter } from './real-estate/RealEstateAdapter';
import { SalonAdapter } from './salon/SalonAdapter';
import { GeneralAdapter } from './general/GeneralAdapter';
import { CanonicalVerticalKey, resolveVerticalAppUrl } from '../core/tenant/verticalConfig';

export interface VerticalManifest {
  id: CanonicalVerticalKey;
  label: string;
  category: string;
  subEntityType: 'branch' | 'project' | 'wedding' | 'workspace';
  defaultRoles: Array<'owner' | 'super_admin' | 'manager' | 'sales_rep' | 'event_host' | 'agent' | 'viewer'>;
  defaultModules: string[];
  adapter: IVerticalAdapter;
  resolveAppUrl: (path?: string) => string;
}

const dentalAdapter = new DentalAdapter();
const realEstateAdapter = new RealEstateAdapter();
const salonAdapter = new SalonAdapter();
const generalAdapter = new GeneralAdapter();

export const VERTICAL_MANIFESTS: Record<CanonicalVerticalKey, VerticalManifest> = {
  salon: {
    id: 'salon',
    label: 'Salons & Spas',
    category: 'wellness',
    subEntityType: 'branch',
    defaultRoles: ['owner', 'super_admin', 'manager', 'agent', 'viewer'],
    defaultModules: ['schedule', 'waitlist', 'pos', 'invoices', 'inventory', 'loyalty', 'forms', 'staff', 'payroll'],
    adapter: salonAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('salon', path),
  },
  dental: {
    id: 'dental',
    label: 'Dental Clinics',
    category: 'healthcare',
    subEntityType: 'branch',
    defaultRoles: ['owner', 'super_admin', 'manager', 'agent', 'viewer'],
    defaultModules: ['appointments', 'patients', 'billing', 'forms', 'staff'],
    adapter: dentalAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('dental', path),
  },
  clinic: {
    id: 'clinic',
    label: 'Clinics',
    category: 'healthcare',
    subEntityType: 'branch',
    defaultRoles: ['owner', 'super_admin', 'manager', 'agent', 'viewer'],
    defaultModules: ['appointments', 'patients', 'billing', 'forms', 'staff'],
    adapter: dentalAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('clinic', path),
  },
  broker_os: {
    id: 'broker_os',
    label: 'Real Estate Channel Partners',
    category: 'real_estate',
    subEntityType: 'project',
    defaultRoles: ['owner', 'super_admin', 'manager', 'sales_rep', 'agent', 'viewer'],
    defaultModules: ['listings', 'site_visits', 'commissions', 'coex_inbox'],
    adapter: realEstateAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('broker_os', path),
  },
  developer_os: {
    id: 'developer_os',
    label: 'Real Estate Developers',
    category: 'real_estate',
    subEntityType: 'project',
    defaultRoles: ['owner', 'super_admin', 'manager', 'sales_rep', 'agent', 'viewer'],
    defaultModules: ['projects', 'units', 'milestones', 'site_visits'],
    adapter: realEstateAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('developer_os', path),
  },
  real_estate: {
    id: 'real_estate',
    label: 'Real Estate',
    category: 'real_estate',
    subEntityType: 'project',
    defaultRoles: ['owner', 'super_admin', 'manager', 'sales_rep', 'agent', 'viewer'],
    defaultModules: ['listings', 'site_visits', 'crm'],
    adapter: realEstateAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('real_estate', path),
  },
  wedding: {
    id: 'wedding',
    label: 'Event & Wedding Planners',
    category: 'hospitality',
    subEntityType: 'wedding',
    defaultRoles: ['owner', 'super_admin', 'manager', 'event_host', 'viewer'],
    defaultModules: ['weddings', 'ceremonies', 'households', 'logistics', 'moments', 'crew_pwa'],
    adapter: generalAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('wedding', path),
  },
  retail: {
    id: 'retail',
    label: 'Retail & Commerce',
    category: 'commerce',
    subEntityType: 'branch',
    defaultRoles: ['owner', 'super_admin', 'manager', 'agent', 'viewer'],
    defaultModules: ['catalog', 'orders', 'whatsapp_inbox'],
    adapter: generalAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('retail', path),
  },
  general: {
    id: 'general',
    label: 'Business Workspace',
    category: 'general',
    subEntityType: 'workspace',
    defaultRoles: ['owner', 'super_admin', 'manager', 'agent', 'viewer'],
    defaultModules: ['whatsapp_inbox', 'broadcasts', 'workflows'],
    adapter: generalAdapter,
    resolveAppUrl: (path = '/') => resolveVerticalAppUrl('general', path),
  },
};

export function getVerticalManifest(vertical?: string): VerticalManifest {
  const key = String(vertical || '').trim().toLowerCase() as CanonicalVerticalKey;
  if (key && key in VERTICAL_MANIFESTS) {
    return VERTICAL_MANIFESTS[key];
  }
  if (key === ('weds' as any) || key === ('events' as any) || key === ('wedding_os' as any)) {
    return VERTICAL_MANIFESTS.wedding;
  }
  return VERTICAL_MANIFESTS.general;
}

export function listSupportedVerticalManifests(): VerticalManifest[] {
  return Object.values(VERTICAL_MANIFESTS);
}
