import type { EventInfo } from '@/lib/settings';
import { Ecg, Logos, Mark } from './Brand';
import LoginForm from './LoginForm';

export default function LoginPage({ event, admin = false }: { event: EventInfo; admin?: boolean }) {
  return (
    <main className="login">
      {event.partners && <Logos />}
      <Mark event={event} className="mark" />
      <div className="beat"><Ecg /><h1>{admin ? 'EVALUATION ADMIN' : event.portal.toUpperCase()}</h1><Ecg flip /></div>
      <LoginForm admin={admin} prefix={event.prefix} />
    </main>
  );
}
