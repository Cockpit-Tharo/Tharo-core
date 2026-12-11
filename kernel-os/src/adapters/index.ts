import { IVerticalAdapter } from './IVerticalAdapter';
import { DentalAdapter } from './dental/DentalAdapter';
import { RealEstateAdapter } from './real-estate/RealEstateAdapter';
import { SalonAdapter } from './salon/SalonAdapter';
import { GeneralAdapter } from './general/GeneralAdapter';

export * from './IVerticalAdapter';
export { DentalAdapter } from './dental/DentalAdapter';
export { RealEstateAdapter } from './real-estate/RealEstateAdapter';
export { SalonAdapter } from './salon/SalonAdapter';
export { GeneralAdapter } from './general/GeneralAdapter';

const dentalAdapter = new DentalAdapter();
const realEstateAdapter = new RealEstateAdapter();
const salonAdapter = new SalonAdapter();
const generalAdapter = new GeneralAdapter();

export const adaptersRegistry = new Map<string, IVerticalAdapter>([
  ['dental', dentalAdapter],
  ['clinic', dentalAdapter],
  ['real_estate', realEstateAdapter],
  ['developer_os', realEstateAdapter],
  ['broker_os', realEstateAdapter],
  ['salon', salonAdapter],
  ['wedding', generalAdapter],
  ['retail', generalAdapter],
  ['general', generalAdapter],
]);

/**
 * Resolves the vertical adapter for a tenant.
 * Unknown or unset verticals resolve to neutral GeneralAdapter — never silently to DentalAdapter.
 */
export function getAdapterForVertical(vertical?: string): IVerticalAdapter {
  const normalized = String(vertical || '').trim().toLowerCase();
  if (!normalized) return generalAdapter;
  return adaptersRegistry.get(normalized) || generalAdapter;
}
