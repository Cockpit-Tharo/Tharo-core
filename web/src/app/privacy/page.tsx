import { permanentRedirect } from 'next/navigation';

const HUB_BASE_URL = (process.env.NEXT_PUBLIC_HUB_URL || 'https://tharo.tech').replace(/\/+$/, '');

export default function PrivacyRedirectPage() {
  permanentRedirect(`${HUB_BASE_URL}/privacy`);
}
