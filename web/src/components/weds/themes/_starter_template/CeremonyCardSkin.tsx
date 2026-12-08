'use client';

import React from 'react';
import type { CeremonyCardSkinProps } from '../contract';
import { BaseLuxuryCeremonyCard } from '../sharedPrimitives';

/**
 * Starter CeremonyCardSkin:
 * Automatically includes Ceremony Attire Color Swatches, ritual badge, and live delay tag.
 */
export function StarterCeremonyCardSkin(props: CeremonyCardSkinProps) {
  return <BaseLuxuryCeremonyCard {...props} />;
}
