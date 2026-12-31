import { cookies } from 'next/headers';
import { APPEARANCE_COOKIE } from '@/lib/appearance';
import { AppearanceForm } from './AppearanceForm';

export default async function AppearancePage() {
  return <AppearanceForm initialValue={(await cookies()).get(APPEARANCE_COOKIE)?.value ?? null} />;
}
