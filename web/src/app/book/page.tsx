import { headers } from 'next/headers';
import type { Metadata } from 'next';
import PublicBookingPage from '@/components/dental/public/PublicBookingPage';
import SalonPublicBookingPage from '@/components/salon/public/SalonPublicBookingPage';
import { normalizeFrontendVertical, resolveVerticalFromHostname } from '@/lib/verticalHostConfig';

interface BookDefaultPageProps {
  searchParams: Promise<{ slug?: string; vertical?: string }>;
}

async function resolveDefaultBookingTarget(searchParams?: { slug?: string; vertical?: string }) {
  const hdrs = await headers();
  const host = hdrs.get('x-vertical-host') || hdrs.get('x-forwarded-host') || hdrs.get('host');
  const queryVertical = normalizeFrontendVertical(searchParams?.vertical);
  const headerVertical = normalizeFrontendVertical(hdrs.get('x-resolved-vertical'));
  const hostVertical = resolveVerticalFromHostname(host);
  const slugHint = searchParams?.slug?.toLowerCase().includes('salon') ? 'salon' : null;
  const vertical = queryVertical || headerVertical || hostVertical || slugHint || 'dental';
  const slug =
    searchParams?.slug?.trim() || (vertical === 'salon' ? 'tharo-salon' : 'calicut-dental');
  return { vertical, slug };
}

export async function generateMetadata({ searchParams }: BookDefaultPageProps): Promise<Metadata> {
  const resolved = await resolveDefaultBookingTarget(await searchParams);
  if (resolved.vertical === 'salon') {
    return {
      title: 'Book Salon Appointment | Salon & Spa Booking',
      description: 'Select your preferred date, stylist, and service for your salon visit.'
    };
  }
  return {
    title: 'Book Dental Appointment | Calicut Dental Clinic',
    description: 'Select your preferred date, timing window, and treatment for your dental visit.'
  };
}

export default async function BookDefaultPage({ searchParams }: BookDefaultPageProps) {
  const resolved = await resolveDefaultBookingTarget(await searchParams);
  if (resolved.vertical === 'salon') {
    return <SalonPublicBookingPage salonSlug={resolved.slug} />;
  }
  return <PublicBookingPage clinicSlug={resolved.slug} />;
}

