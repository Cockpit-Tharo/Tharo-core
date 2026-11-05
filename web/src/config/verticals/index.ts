import { IndustryVerticalId, VerticalConfig } from './types';
import { dentalConfig } from './dentalConfig';
import { salonConfig } from './salonConfig';
import { realEstateConfig } from './realEstateConfig';

export * from './types';
export { dentalConfig } from './dentalConfig';
export { salonConfig } from './salonConfig';
export { realEstateConfig } from './realEstateConfig';

export const VERTICAL_REGISTRY: Record<IndustryVerticalId, VerticalConfig> = {
  dental: dentalConfig,
  salon: salonConfig,
  real_estate: realEstateConfig
};

export const AVAILABLE_VERTICALS: IndustryVerticalId[] = ['dental', 'salon', 'real_estate'];

export function getVerticalConfig(verticalId?: string | null): VerticalConfig {
  if (verticalId && verticalId in VERTICAL_REGISTRY) {
    return VERTICAL_REGISTRY[verticalId as IndustryVerticalId];
  }
  return dentalConfig;
}

