import { IVerticalAdapter } from './IVerticalAdapter';
import {
  VERTICAL_MANIFESTS,
  getVerticalManifest,
  listSupportedVerticalManifests,
} from './verticalRegistry';

export * from './IVerticalAdapter';
export * from './verticalRegistry';
export { DentalAdapter } from './dental/DentalAdapter';
export { RealEstateAdapter } from './real-estate/RealEstateAdapter';
export { SalonAdapter } from './salon/SalonAdapter';
export { GeneralAdapter } from './general/GeneralAdapter';

export const adaptersRegistry = new Map<string, IVerticalAdapter>(
  Object.entries(VERTICAL_MANIFESTS).map(([k, manifest]) => [k, manifest.adapter])
);

/**
 * Resolves the vertical adapter via the centralized `verticalRegistry`.
 * Unknown or unset verticals resolve to neutral GeneralAdapter — never silently to DentalAdapter.
 */
export function getAdapterForVertical(vertical?: string): IVerticalAdapter {
  return getVerticalManifest(vertical).adapter;
}

export { listSupportedVerticalManifests };
