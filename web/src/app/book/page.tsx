import PublicBookingPage from '@/components/dental/public/PublicBookingPage';

export const metadata = {
  title: 'Book Dental Appointment | Calicut Dental Clinic',
  description: 'Select your preferred date, timing window, and treatment for your dental visit.'
};

export default function BookDefaultPage() {
  return <PublicBookingPage clinicSlug="calicut-dental" />;
}

