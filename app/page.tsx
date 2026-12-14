import { redirect } from 'next/navigation';
import LoginPage from '@/components/LoginPage';
import { getEvent } from '@/lib/settings';
import { getTeam } from '@/lib/session';

// Event details can change at any time, so never bake them in at build.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const e = await getEvent();
  return { title: `${e.name} ${e.portal}` };
}

export default async function Page() {
  if (await getTeam()) redirect('/dashboard');
  return <LoginPage event={await getEvent()} />;
}
