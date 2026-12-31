import { redirect } from 'next/navigation';
import { DashboardShell } from '@/components/DashboardShell';
import { PushRegistrar } from '@/components/PushRegistrar';
import { getCurrentUser } from '@/server/auth/session';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return (
    <DashboardShell user={user}>
      <PushRegistrar />
      {children}
    </DashboardShell>
  );
}
