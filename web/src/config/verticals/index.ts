import { IndustryVerticalId, VerticalConfig } from './types';
import { dentalConfig } from './dentalConfig';
import { salonConfig } from './salonConfig';
import { developerConfig } from './developerConfig';
import { brokerConfig } from './brokerConfig';
import { weddingConfig } from './weddingConfig';
import { normalizeFrontendVertical, resolveVerticalFromHostname } from '@/lib/verticalHostConfig';

export * from './types';
export { dentalConfig } from './dentalConfig';
export { salonConfig } from './salonConfig';
export { developerConfig } from './developerConfig';
export { brokerConfig } from './brokerConfig';
export { realEstateConfig } from './realEstateConfig';
export { weddingConfig } from './weddingConfig';

export const VERTICAL_REGISTRY: Record<IndustryVerticalId, VerticalConfig> = {
  dental: dentalConfig,
  salon: salonConfig,
  developer_os: developerConfig,
  broker_os: brokerConfig,
  real_estate: developerConfig,
  wedding_os: weddingConfig
};

export const AVAILABLE_VERTICALS: IndustryVerticalId[] = [
  'developer_os',
  'broker_os',
  'dental',
  'salon',
  'wedding_os'
];

export function getVerticalConfig(verticalId?: string | null): VerticalConfig {
  if (verticalId && verticalId in VERTICAL_REGISTRY) {
    return VERTICAL_REGISTRY[verticalId as IndustryVerticalId];
  }
  const normalized = normalizeFrontendVertical(verticalId);
  if (normalized && normalized in VERTICAL_REGISTRY) {
    return VERTICAL_REGISTRY[normalized as IndustryVerticalId];
  }
  if (!verticalId && typeof window !== 'undefined') {
    const hostVertical = resolveVerticalFromHostname(window.location.hostname);
    if (hostVertical && hostVertical in VERTICAL_REGISTRY) {
      return VERTICAL_REGISTRY[hostVertical as IndustryVerticalId];
    }
  }
  return dentalConfig;
}
