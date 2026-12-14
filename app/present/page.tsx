import type { Metadata } from 'next';
import LoginPage from '@/components/LoginPage';
import Stage from '@/components/Stage';
import { getEvent } from '@/lib/settings';
import { isAdmin } from '@/lib/session';
import { led } from '../fonts/led';
import '../slides.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Presentation' };

export default async function Page() {
  if (!(await isAdmin())) return <LoginPage event={await getEvent()} admin />;
  return <div className={led.variable}><Stage /></div>;
}
