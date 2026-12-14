import { redirect } from 'next/navigation';
import TeamDashboard from '@/components/TeamDashboard';
import { teamView } from '@/lib/rounds';
import { getEvent } from '@/lib/settings';
import { getTeam } from '@/lib/session';

// Event details can change at any time, so never bake them in at build.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const e = await getEvent();
  return { title: `${e.name} ${e.portal}` };
}

export default async function Page() {
  const t = await getTeam();
  if (!t) redirect('/');
  return <TeamDashboard team={{ name: t.name, username: t.username }} event={await getEvent()} initial={await teamView(t.id)} />;
}
