'use client';
import { useCallback, useEffect, useState } from 'react';
import type { AdminTeam } from '@/app/api/admin/route';
import { api } from '@/lib/client';
import type { AdminRound, RoundInput } from '@/lib/rounds';
import type { EventInfo } from '@/lib/settings';
import { clock, day, fromInputs, slotStarts, toInputs } from '@/lib/time';
import SlidesAdmin from './SlidesAdmin';
import TopBar from './TopBar';

type State = { event: EventInfo; rounds: AdminRound[]; teams: AdminTeam[] };
type Act = (body: object, done?: string) => Promise<Record<string, number> | null>;
const TABS = ['Rounds', 'Bookings', 'Teams', 'Slides', 'Settings'] as const;

export default function AdminConsole({ initialEvent }: { initialEvent: EventInfo }) {
  const [state, setState] = useState<State | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Rounds');
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null);

  const refresh = useCallback(async () => {
    const r = await api<State>('/api/admin');
    if (r.status === 401) window.location.reload();
    else if (r.data) setState(r.data);
    else setNote({ text: r.error!, bad: true });
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(() => { if (!document.hidden) refresh(); }, 6000);
    return () => clearInterval(t);
  }, [refresh]);

  const act: Act = async (body, done) => {
    const r = await api<Record<string, number>>('/api/admin', 'POST', body);
    setNote(r.error ? { text: r.error, bad: true } : done ? { text: done, bad: false } : null);
    await refresh();
    return r.data ?? null;
  };

  return (
    <div className="wrap">
      <TopBar event={state?.event ?? initialEvent} title="Evaluation admin" sub={state ? `${state.teams.length} teams, ${state.rounds.length} rounds` : 'Loading'} home="/admin" />
      <main>
        <h1>{tab.toUpperCase()}</h1>
        <nav className="tabs">{TABS.map((t) => <button key={t} className="btn" aria-pressed={t === tab} onClick={() => { setTab(t); setNote(null); }}>{t}</button>)}</nav>
        {note && <p className={`msg${note.bad ? ' bad' : ''}`} role="status" style={{ marginBottom: 16 }}>{note.text}</p>}
        {!state ? <p className="muted">Loading…</p>
          : tab === 'Rounds' ? <Rounds state={state} act={act} />
          : tab === 'Bookings' ? <Bookings state={state} act={act} />
          : tab === 'Slides' ? <SlidesAdmin />
          : tab === 'Settings' ? <Settings event={state.event} act={act} />
          : <Teams state={state} act={act} say={(text, bad) => setNote({ text, bad })} />}
      </main>
    </div>
  );
}

/** Needs a second click, so nothing is removed by accident. */
function Sure({ label, sure, onYes }: { label: string; sure: string; onYes: () => void }) {
  const [asked, setAsked] = useState(false);
  return asked
    ? <span className="row" style={{ gap: 6 }}><button className="btn compact danger" onClick={() => { setAsked(false); onYes(); }}>{sure}</button><button className="btn compact" onClick={() => setAsked(false)}>Keep</button></span>
    : <button className="btn compact" onClick={() => setAsked(true)}>{label}</button>;
}

function asInput(r: AdminRound): RoundInput {
  const s = toInputs(r.startsAt), e = toInputs(r.endsAt);
  return { id: r.id, name: r.name, date: s.date, start: s.time, end: e.time, minutes: r.minutes, open: r.open, panels: r.panels, autoMax: r.autoMax, message: r.message, linkExtra: r.linkExtra,
    offline: r.offline && { start: toInputs(r.offline.startsAt).time, end: toInputs(r.offline.endsAt).time, venue: r.offline.venue } };
}

function Rounds({ state, act }: { state: State; act: Act }) {
  const [edit, setEdit] = useState<RoundInput | null>(null);
  const blank = (): RoundInput => ({
    name: `Evaluation Round ${state.rounds.length + 1}`, date: toInputs(new Date().toISOString()).date, start: '15:00', end: '16:30', minutes: 10, open: false, autoMax: null, message: '', linkExtra: 30, offline: null,
    panels: [1, 2, 3].map((n) => ({ name: `Panel ${n}`, meetUrl: '' })),
  });
  if (edit) return <RoundForm value={edit} teams={state.teams.length - (state.rounds.find((x) => x.id === edit.id)?.offlineTeams.length ?? 0)} onClose={() => setEdit(null)} onSave={async (round) => { if (await act({ action: 'saveRound', round }, `${round.name} saved.`)) setEdit(null); }} />;
  return (
    <div className="stack">
      <div><button className="btn primary" onClick={() => setEdit(blank())}>Add a round</button></div>
      {state.rounds.map((r) => {
        const cap = slotStarts(r.startsAt, r.endsAt, r.minutes).length * r.panels.length;
        return (
          <section key={r.id} className="card row between">
            <div>
              <h2>{r.name}</h2>
              <p>{day(r.startsAt)}, {clock(r.startsAt)} to {clock(r.endsAt)}, {r.minutes}-minute slots</p>
              <p className="muted small">{r.panels.length} panels, {r.bookings.length} of {cap} places booked, {r.open ? 'open for booking' : 'booking closed'}{r.autoMax ? `, adds panels automatically up to ${r.autoMax}` : ''}</p>
              <p className="muted small">{r.offline ? `Offline ${clock(r.offline.startsAt)} to ${clock(r.offline.endsAt)}${r.offline.venue && `, ${r.offline.venue}`}: ${r.offlineTeams.length} teams` : 'No offline evaluation'}</p>
              {r.panels.some((p) => !p.meetUrl) && <p className="small" style={{ color: 'var(--orange)' }}>No meeting link yet: {r.panels.filter((p) => !p.meetUrl).map((p) => p.name).join(', ')}</p>}
            </div>
            <div className="row">
              <button className={`btn compact${r.open ? '' : ' primary'}`} onClick={() => act({ action: 'setOpen', id: r.id, open: !r.open }, `${r.name} is now ${r.open ? 'closed' : 'open for booking'}.`)}>{r.open ? 'Close booking' : 'Open booking'}</button>
              <button className="btn compact" onClick={() => setEdit(asInput(r))}>Edit</button>
              <Sure label="Delete" sure={r.bookings.length ? `Delete with ${r.bookings.length} bookings` : 'Delete round'} onYes={() => act({ action: 'deleteRound', id: r.id }, `${r.name} deleted.`)} />
            </div>
          </section>
        );
      })}
    </div>
  );
}

function RoundForm({ value, teams, onSave, onClose }: { value: RoundInput; teams: number; onSave: (r: RoundInput) => void; onClose: () => void }) {
  const [r, setR] = useState(value);
  const set = (p: Partial<RoundInput>) => setR({ ...r, ...p });
  const setCount = (n: number) => {
    if (!(n >= 1 && n <= 50)) return;
    set({
      panels: Array.from({ length: n }, (_, i) => r.panels[i] ?? { name: `Panel ${i + 1}`, meetUrl: '' }),
      removed: [...(r.removed ?? []), ...r.panels.slice(n).flatMap((p) => p.id ?? [])],
      autoMax: r.autoMax && Math.max(r.autoMax, n + 1),
    });
  };
  const from = fromInputs(r.date, r.start), to = fromInputs(r.date, r.end);
  const slots = !isNaN(+from) && !isNaN(+to) && r.minutes >= 1 ? slotStarts(from.toISOString(), to.toISOString(), r.minutes).length : 0;
  const cap = slots * r.panels.length;
  const most = slots * (r.autoMax ?? r.panels.length);
  return (
    <form className="card stack" onSubmit={(e) => { e.preventDefault(); onSave(r); }}>
      <label>Round name<input value={r.name} onChange={(e) => set({ name: e.target.value })} required /></label>
      <div className="fields">
        <label>Date<input type="date" value={r.date} onChange={(e) => set({ date: e.target.value })} required /></label>
        <label>Online starts (IST)<input type="time" value={r.start} onChange={(e) => set({ start: e.target.value })} required /></label>
        <label>Online ends (IST)<input type="time" value={r.end} onChange={(e) => set({ end: e.target.value })} required /></label>
        <label>Minutes per slot<input type="number" min={1} max={240} value={r.minutes || ''} onChange={(e) => set({ minutes: Number(e.target.value) })} required /></label>
        <div className="stack" style={{ gap: 6 }}>
          <strong className="small">Panels</strong>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <button type="button" className="btn" aria-label="Remove last panel" onClick={() => setCount(r.panels.length - 1)}>−</button>
            <strong className="num">{r.panels.length}</strong>
            <button type="button" className="btn" aria-label="Add a panel" onClick={() => setCount(r.panels.length + 1)}>+</button>
          </div>
        </div>
      </div>
      <fieldset className="stack">
        <label className="check"><input type="checkbox" checked={!!r.offline} onChange={(e) => set({ offline: e.target.checked ? { start: r.start, end: r.end, venue: '' } : null })} />Offer offline evaluation (shown first, as recommended)</label>
        {r.offline && (() => {
          const o = r.offline;
          return (
            <div className="fields">
              <label>Offline starts (IST)<input type="time" value={o.start} onChange={(e) => set({ offline: { ...o, start: e.target.value } })} required /></label>
              <label>Offline ends (IST)<input type="time" value={o.end} onChange={(e) => set({ offline: { ...o, end: e.target.value } })} required /></label>
              <label>Venue (optional)<input value={o.venue} maxLength={120} placeholder="Netaji Auditorium" onChange={(e) => set({ offline: { ...o, venue: e.target.value } })} /></label>
            </div>
          );
        })()}
      </fieldset>
      <p className={`msg${most < teams ? ' bad' : ''}`}>{slots} slots × {r.panels.length} panels = room for {cap} teams. {r.autoMax ? `With automatic panels it can grow to ${most}. ` : ''}{teams} teams are not attending offline{most < teams ? ', so add panels, extend the time or shorten the slots.' : '.'}</p>
      <div className="row">
        <label className="check"><input type="checkbox" checked={!!r.autoMax} onChange={(e) => set({ autoMax: e.target.checked ? r.panels.length + 1 : null })} />Open another panel automatically when every slot is full</label>
        {!!r.autoMax && <label className="check">Up to<input type="number" style={{ width: 80 }} min={r.panels.length + 1} max={50} value={r.autoMax} onChange={(e) => set({ autoMax: Number(e.target.value) || r.panels.length + 1 })} />panels in total</label>}
      </div>
      <div className="stack" style={{ gap: 10 }}>
        <div><h2>Panels and meeting links</h2><p className="muted small">A team sees its panel’s link only from the start of its own slot.</p></div>
        <label className="check">Hide the link<input type="number" style={{ width: 80 }} min={0} max={600} value={r.linkExtra ?? 30} onChange={(e) => set({ linkExtra: Number(e.target.value) })} />minutes after the slot ends</label>
        {r.panels.map((p, i) => {
          const upd = (x: object) => set({ panels: r.panels.map((o, j) => (j === i ? { ...o, ...x } : o)) });
          return (
            <div className="panelrow" key={p.id ?? `new${i}`}>
              <input aria-label={`Name of panel ${i + 1}`} value={p.name} onChange={(e) => upd({ name: e.target.value })} required />
              <input aria-label={`Meeting link for ${p.name}`} type="url" placeholder="https://meet.google.com/…" value={p.meetUrl} onChange={(e) => upd({ meetUrl: e.target.value })} />
            </div>
          );
        })}
      </div>
      <label>Message after registering (optional)
        <textarea rows={4} maxLength={1000} value={r.message ?? ''} onChange={(e) => set({ message: e.target.value })} placeholder="Example: Join 5 minutes early and keep your demo ready." />
        <span className="muted" style={{ fontWeight: 500 }}>Teams see this on their dashboard once they choose offline or confirm a slot in this round. Links starting with https:// become clickable.</span>
      </label>
      <label className="check"><input type="checkbox" checked={r.open} onChange={(e) => set({ open: e.target.checked })} />Open for booking</label>
      <div className="row"><button className="btn primary">Save round</button><button type="button" className="btn" onClick={onClose}>Discard changes</button></div>
    </form>
  );
}

function Bookings({ state, act }: { state: State; act: Act }) {
  const [id, setId] = useState<number | null>(null);
  const r = state.rounds.find((x) => x.id === id) ?? state.rounds[0];
  if (!r) return <p className="msg">Add a round first.</p>;
  const missing = state.teams.filter((t) => ![...r.bookings, ...r.offlineTeams].some((b) => b.teamId === t.id));
  const offline = r.offlineTeams;
  return (
    <div className="stack">
      <div className="row">{state.rounds.map((x) => <button key={x.id} className="btn compact" aria-pressed={x.id === r.id} style={x.id === r.id ? { borderColor: 'var(--orange)' } : undefined} onClick={() => setId(x.id)}>{x.name}</button>)}</div>
      <div className="scroll">
        <table>
          <thead><tr><th>Time</th>{r.panels.map((p) => <th key={p.id}>{p.name}</th>)}</tr></thead>
          <tbody>{slotStarts(r.startsAt, r.endsAt, r.minutes).map((at) => (
            <tr key={at}>
              <th className="num">{clock(at)}</th>
              {r.panels.map((p) => {
                const b = r.bookings.find((x) => x.panelId === p.id && x.at === at);
                return <td key={p.id} className="cell">{b ? <div className="stack" style={{ gap: 6 }}><span><strong>{b.team}</strong><br /><span className="muted">{b.username}</span></span>{(() => { const free = r.panels.filter((o) => o.id !== p.id && !r.bookings.some((x) => x.panelId === o.id && x.at === at)); return free.length ? <select className="compact" value="" aria-label={`Move ${b.team} to another panel`} onChange={(e) => { const to = r.panels.find((o) => o.id === Number(e.target.value)); if (to) act({ action: 'movePanel', roundId: r.id, teamId: b.teamId, panelId: to.id }, `${b.team} moved to ${to.name} at ${clock(at)}.`); }}><option value="">Move to panel…</option>{free.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select> : null; })()}<Sure label="Clear" sure="Clear slot" onYes={() => act({ action: 'clearBooking', roundId: r.id, teamId: b.teamId }, `${b.team} no longer has a slot in ${r.name}.`)} /></div> : <span className="muted">Free</span>}</td>;
              })}
            </tr>
          ))}</tbody>
        </table>
      </div>
      {r.offline && <section className="card stack">
        <h2>{offline.length === 1 ? "1 team" : `${offline.length} teams`} attending offline</h2>
        {offline.map((t) => (
          <div key={t.teamId} className="row between">
            <span><strong>{t.team}</strong> <span className="muted">{t.username}</span></span>
            <Sure label="Clear" sure="Clear offline choice" onYes={() => act({ action: 'clearBooking', roundId: r.id, teamId: t.teamId }, `${t.team} can choose offline or online again.`)} />
          </div>
        ))}
      </section>}
      <section className="card">
        <h2>{missing.length ? `${missing.length} teams have not chosen offline or booked this round` : 'Every team has chosen'}</h2>
        <p className="muted">{missing.map((t) => t.name).join(', ')}</p>
      </section>
    </div>
  );
}

function Teams({ state, act, say }: { state: State; act: Act; say: (text: string, bad: boolean) => void }) {
  const [vitOnly, setVitOnly] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  async function upload() {
    if (!file) return;
    setBusy(true);
    const r = await act({ action: 'importTeams', csv: await file.text(), vitOnly });
    if (r) say(`${r.added} teams added, ${r.updated} updated, ${r.skipped} non-VIT teams skipped. Download the credentials CSV to mail them.`, false);
    setBusy(false);
  }
  return (
    <div className="stack">
      <section className="card stack">
        <div>
          <h2>Add teams from a CSV</h2>
          <p className="muted small">Fill in the template, one row per team, and save it as CSV. Only Team ID and Team Name are required; separate members with semicolons. The example row is ignored. Uploading again updates details and keeps every username and password.</p>
        </div>
        <input type="file" accept=".csv,text/csv" aria-label="Team CSV" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <label className="check"><input type="checkbox" checked={vitOnly} onChange={(e) => setVitOnly(e.target.checked)} />Only teams with a VIT member (uses the “VIT?” column, if there is one)</label>
        <div className="row">
          <button className="btn primary" disabled={!file || busy} onClick={upload}>{busy ? 'Uploading…' : 'Upload teams'}</button>
          <a className="btn" href="/team-upload-template.csv" download>Download template</a>
          <a className="btn" href="/api/admin/credentials" download>Download credentials CSV</a>
        </div>
      </section>
      <div className="scroll">
        <table>
          <thead><tr><th>Username</th><th>Team</th><th>Unstop ID</th><th>Leader</th><th></th></tr></thead>
          <tbody>{state.teams.map((t) => (
            <tr key={t.id}>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{t.username}</td><td><strong>{t.name}</strong></td><td>{t.unstop_id}</td>
              <td>{t.leader_name}<br /><span className="muted">{t.leader_email}</span></td>
              <td><div className="row" style={{ justifyContent: 'flex-end' }}>
                <Sure label="New password" sure="Replace password" onYes={() => act({ action: 'resetPassword', id: t.id }, `${t.name} has a new password. Download the credentials CSV again to get it.`)} />
                <Sure label="Delete" sure="Delete team" onYes={() => act({ action: 'deleteTeam', id: t.id }, `${t.name} deleted.`)} />
              </div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

function Settings({ event, act }: { event: EventInfo; act: Act }) {
  const [e, setE] = useState(event);
  const [logo, setLogo] = useState<string | undefined>(undefined);
  const [confirm, setConfirm] = useState('');
  const set = (p: Partial<EventInfo>) => setE({ ...e, ...p });
  const preview = logo ?? event.logoUrl;
  function read(file?: File) {
    if (!file) return;
    const fr = new FileReader();
    fr.onload = () => setLogo(String(fr.result));
    fr.readAsDataURL(file);
  }
  return (
    <div className="stack">
      <form className="card stack" onSubmit={async (ev) => { ev.preventDefault(); if (await act({ action: 'saveEvent', event: { ...e, logo } }, 'Event details saved.')) setLogo(undefined); }}>
        <h2>Event details</h2>
        <label>Event name<input value={e.name} maxLength={60} onChange={(x) => set({ name: x.target.value })} required /></label>
        <label>Login page title<input value={e.portal} maxLength={40} onChange={(x) => set({ portal: x.target.value })} required /></label>
        <label>Username prefix<input value={e.prefix} maxLength={10} onChange={(x) => set({ prefix: x.target.value.toUpperCase() })} required />
          <span className="muted" style={{ fontWeight: 500 }}>New teams get {e.prefix || 'PREFIX'}-001 and so on. Teams already added keep their username.</span>
        </label>
        <div className="stack" style={{ gap: 10 }}>
          <strong className="small">Event logo</strong>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt="Current logo" style={{ maxHeight: 72, maxWidth: 260, justifySelf: 'start' }} /> : <p className="muted small">No logo. The event name is shown instead.</p>}
          <div className="row">
            <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Upload event logo" onChange={(x) => read(x.target.files?.[0])} />
            {preview && <button type="button" className="btn compact" onClick={() => setLogo('')}>Remove logo</button>}
          </div>
          <p className="muted small">PNG, JPG or WebP under 1 MB. Light logos on a transparent background look best.</p>
        </div>
        <label className="check"><input type="checkbox" checked={e.partners} onChange={(x) => set({ partners: x.target.checked })} />Show the MIC, TEDxVITChennai and MLH logos on the login page</label>
        <div><button className="btn primary">Save event details</button></div>
      </form>
      <form className="card stack" onSubmit={async (ev) => { ev.preventDefault(); if (await act({ action: 'clearEvent', confirm }, 'All teams, rounds and bookings were deleted.')) setConfirm(''); }}>
        <div><h2>Start a new event</h2><p className="muted">Deletes every team, round and booking for good. Event details above are kept, so update them for the new event.</p></div>
        <label>Type DELETE to confirm<input value={confirm} autoComplete="off" onChange={(x) => setConfirm(x.target.value)} /></label>
        <div><button className="btn danger" disabled={confirm !== 'DELETE'}>Delete all teams and rounds</button></div>
      </form>
    </div>
  );
}
