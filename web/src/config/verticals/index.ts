import { IndustryVerticalId, VerticalConfig } from './types';
import { dentalConfig } from './dentalConfig';
import { salonConfig } from './salonConfig';
import { developerConfig } from './developerConfig';
import { brokerConfig } from './brokerConfig';
import { realEstateConfig } from './realEstateConfig';

export * from './types';
export { dentalConfig } from './dentalConfig';
export { salonConfig } from './salonConfig';
export { developerConfig } from './developerConfig';
export { brokerConfig } from './brokerConfig';
export { realEstateConfig } from './realEstateConfig';

export const VERTICAL_REGISTRY: Record<IndustryVerticalId, VerticalConfig> = {
  dental: dentalConfig,
  salon: salonConfig,
  developer_os: developerConfig,
  broker_os: brokerConfig,
  real_estate: developerConfig
};

export const AVAILABLE_VERTICALS: IndustryVerticalId[] = [
  'dental',
  'salon',
  'developer_os',
  'broker_os'
];

export function getVerticalConfig(verticalId?: string | null): VerticalConfig {
  if (verticalId && verticalId in VERTICAL_REGISTRY) {
    return VERTICAL_REGISTRY[verticalId as IndustryVerticalId];
  }
  return dentalConfig;
}
