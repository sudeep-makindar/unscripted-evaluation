import AdminConsole from '@/components/AdminConsole';
import LoginPage from '@/components/LoginPage';
import { getEvent } from '@/lib/settings';
import { isAdmin } from '@/lib/session';
import { led } from '../fonts/led';
import '../slides.css';

// Event details can change at any time, so never bake them in at build.
export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const e = await getEvent();
  return { title: `${e.name} ${e.portal}` };
}

export default async function Page() {
  const event = await getEvent();
  return (await isAdmin()) ? <div className={led.variable}><AdminConsole initialEvent={event} /></div> : <LoginPage event={event} admin />;
}
