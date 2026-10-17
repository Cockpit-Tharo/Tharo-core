import { IVerticalAdapter } from './IVerticalAdapter';
import { DentalAdapter } from './dental/DentalAdapter';
import { RealEstateAdapter } from './real-estate/RealEstateAdapter';
import { SalonAdapter } from './salon/SalonAdapter';

export * from './IVerticalAdapter';
export { DentalAdapter } from './dental/DentalAdapter';
export { RealEstateAdapter } from './real-estate/RealEstateAdapter';
export { SalonAdapter } from './salon/SalonAdapter';

export const adaptersRegistry = new Map<string, IVerticalAdapter>([
  ['dental', new DentalAdapter()],
  ['clinic', new DentalAdapter()],
  ['real_estate', new RealEstateAdapter()],
  ['salon', new SalonAdapter()]
]);

export function getAdapterForVertical(vertical?: string): IVerticalAdapter {
  if (!vertical) return adaptersRegistry.get('dental')!;
  return adaptersRegistry.get(vertical) || adaptersRegistry.get('dental')!;
}
