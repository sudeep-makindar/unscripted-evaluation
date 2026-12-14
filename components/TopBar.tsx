'use client';
import { api } from '@/lib/client';
import type { EventInfo } from '@/lib/settings';
import { Mark } from './Brand';

export default function TopBar({ event, title, sub, home }: { event: EventInfo; title: string; sub: string; home: string }) {
  return (
    <header className="top">
      <Mark event={event} />
      <div className="row" style={{ flexWrap: 'nowrap' }}>
        <div className="who"><strong>{title}</strong><div className="muted small">{sub}</div></div>
        <button className="btn compact" onClick={async () => { await api('/api/logout', 'POST'); window.location.assign(home); }}>Log out</button>
      </div>
    </header>
  );
}
