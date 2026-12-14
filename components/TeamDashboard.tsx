'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/client';
import type { RoundView } from '@/lib/rounds';
import type { EventInfo } from '@/lib/settings';
import { addMin, clock, clockShort, day } from '@/lib/time';
import TopBar from './TopBar';

/** Makes https links in the organisers' message clickable. */
const withLinks = (text: string) => text.split(/(https:\/\/\S+)/).map((part, i) => (i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : part));
const past = (iso: string) => Date.parse(iso) <= Date.now();
const isOver = (r: RoundView) => r.slots.every((s) => s.past) && (!r.offline || past(r.offline.endsAt));
const usable = (r: RoundView) => !!r.booking || r.attendingOffline || (r.open && !isOver(r));

export default function TeamDashboard({ team, event, initial }: { team: { name: string; username: string }; event: EventInfo; initial: RoundView[] }) {
  const [rounds, setRounds] = useState(initial);
  const [chosen, setChosen] = useState<number | null>(null);
  const [pick, setPick] = useState<string | null>(null); // a slot time, or 'offline'
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);

  const refresh = useCallback(async () => {
    const r = await api<RoundView[]>('/api/rounds');
    if (r.status === 401) window.location.assign('/');
    else if (r.data) setRounds(r.data);
  }, []);
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) refresh(); }, 6000);
    return () => clearInterval(t);
  }, [refresh]);

  // With a single usable round there is nothing to choose, so it opens straight away.
  const ready = rounds.filter(usable);
  const round = rounds.find((r) => r.id === chosen) ?? (ready.length === 1 ? ready[0] : undefined);
  const booking = round?.booking;
  const off = round?.offline;
  const choosing = !!round?.open && !booking && !round.attendingOffline;
  const offlineOpen = choosing && !!off && !past(off.endsAt);
  const asking = pick === 'offline' && offlineOpen;
  const picked = choosing ? round.slots.find((s) => s.at === pick && s.free > 0 && !s.past) : undefined;
  const offTime = off && `${day(off.startsAt)}, ${clock(off.startsAt)} to ${clock(off.endsAt)}`;

  function ask(what: string) { setPick(what); setError(''); dialog.current?.showModal(); }

  async function confirm() {
    if (!round || !(asking || picked)) return;
    setBusy(true);
    const r = asking
      ? await api('/api/offline', 'POST', { roundId: round.id })
      : await api('/api/book', 'POST', { roundId: round.id, slotAt: picked!.at });
    setError(r.error ?? '');
    await refresh();
    dialog.current?.close();
    setBusy(false);
  }

  const status = (r: RoundView) => r.attendingOffline ? 'Attending offline' : r.booking ? `Online slot at ${clock(r.booking.at)}`
    : isOver(r) ? 'Finished' : r.open ? 'Open for registration' : 'Registration is closed';

  return (
    <div className="wrap">
      <TopBar event={event} title={team.name} sub={team.username} home="/" />
      <main>
        <h1>EVALUATION MODE SELECTION</h1>
        {!rounds.length && <p className="msg" style={{ marginTop: 24 }}>No rounds yet. They will appear here once the organisers add them.</p>}
        {rounds.length === 1 && round ? <h2 style={{ marginTop: 12 }}>{round.name}</h2> : (
          <div className="rounds">
            {rounds.map((r) => (
              <button key={r.id} className="round" aria-pressed={r.id === round?.id} disabled={!usable(r)} onClick={() => { setChosen(r.id); setPick(null); setError(''); }}>
                <h2>{r.name}</h2>
                <span>{day(r.startsAt)}</span>
                <span className="small" style={{ color: usable(r) ? 'var(--orange)' : undefined }}>{status(r)}</span>
              </button>
            ))}
          </div>
        )}

        {round && <>
          {round.attendingOffline && off && (
            <div className="ticket" style={{ marginTop: 24 }}>
              <div className="time">{clockShort(off.startsAt)}</div>
              <div>
                <h2>You are attending the offline evaluation</h2>
                <p>{offTime}{off.venue && `, ${off.venue}`}</p>
                <p className="muted small">Your choice is confirmed and cannot be changed. You do not need a panel, a slot or a meeting link.</p>
              </div>
            </div>
          )}
          {offlineOpen && off && (
            <section className="offline">
              <div>
                <strong className="tag">Recommended</strong>
                <h2>We will attend the offline evaluation</h2>
                <p className="when">{offTime}</p>
                <p>{off.venue ? `Come to ${off.venue} with your team.` : 'Come to the venue with your team.'} There is no panel or slot to pick.</p>
              </div>
              <button className="btn" onClick={() => ask('offline')}>Attend offline</button>
            </section>
          )}
          {error && <p className="msg bad" role="alert" style={{ marginTop: 20 }}>{error}</p>}

          {booking && (
            <section className="stack" style={{ marginTop: 24 }}>
              <div className="ticket">
                <div className="time">{clockShort(booking.at)}</div>
                <div>
                  <h2>{booking.panel}, online evaluation</h2>
                  <p>{day(booking.at)}, {clock(booking.at)} to {clock(addMin(booking.at, round.minutes))}</p>
                  <p className="muted small">Your slot is confirmed and cannot be changed.</p>
                </div>
                {booking.meetUrl
                  ? <a className="btn primary" href={booking.meetUrl} target="_blank" rel="noreferrer">Join meeting</a>
                  : <div className="link-wait">{booking.link === 'waiting'
                      ? <><strong>Meeting link is yet to be released</strong><p className="muted small">It will appear here by itself on {day(booking.at)} at {clock(booking.at)}, and stay until {clock(booking.closesAt)}.</p></>
                      : booking.link === 'open'
                        ? <><strong>Meeting link coming soon</strong><p className="muted small">The organisers are adding the link for {booking.panel}. It will appear here.</p></>
                        : <><strong>Meeting link has closed</strong><p className="muted small">It was open until {clock(booking.closesAt)}.</p></>}
                    </div>}
              </div>
            </section>
          )}
          {round.message && <section className="card" style={{ marginTop: 16 }}><h2>Message from the organisers</h2><p className="after">{withLinks(round.message)}</p></section>}

          {choosing && (
            <section style={{ marginTop: offlineOpen ? 48 : 28 }}>
              <h2>{off ? <>Can’t come to the venue? Book an online slot</> : 'Book your online slot'}</h2>
              <p className="muted">{day(round.startsAt)}, {clock(round.startsAt)} to {clock(round.endsAt)}. Each slot is {round.minutes} minutes, and you get a panel when you confirm. Times are in IST.</p>
              <p className="muted">After your team registers, your meeting link will open on your dashboard when your slot starts.</p>
              <div className="slots">
                {round.slots.map((s) => (
                  <button key={s.at} className="slot" disabled={s.past || s.free < 1 || busy} onClick={() => ask(s.at)}>
                    <b>{clockShort(s.at)}</b>
                    <span>{s.past ? 'Started' : s.free < 1 ? 'Full' : `${s.free} of ${round.panels} free`}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {!choosing && !booking && !round.attendingOffline && <p className="msg" style={{ marginTop: 24 }}>Registration for this round is closed.</p>}
        </>}

        <dialog ref={dialog} aria-labelledby="confirm-title" onCancel={(e) => { if (busy) e.preventDefault(); }}>
          <h2 id="confirm-title">{pick === 'offline' ? 'Confirm offline evaluation' : 'Confirm your online slot'}</h2>
          {round && (asking || picked) ? <>
            <dl>
              <dt>Team</dt><dd>{team.name}</dd>
              <dt>Round</dt><dd>{round.name}</dd>
              <dt>Mode</dt><dd>{asking ? 'Offline' : 'Online'}</dd>
              <dt>Date</dt><dd>{day(asking ? off!.startsAt : picked!.at)}</dd>
              <dt>Time</dt><dd>{asking ? `${clock(off!.startsAt)} to ${clock(off!.endsAt)}` : `${clock(picked!.at)} to ${clock(addMin(picked!.at, round.minutes))}`}</dd>
              {asking && off!.venue && <><dt>Venue</dt><dd>{off!.venue}</dd></>}
            </dl>
            <p className="msg bad"><strong>This cannot be changed later.</strong> {asking ? 'Your team will not be able to book an online slot in this round.' : 'Check with your team before you confirm.'}</p>
          </> : <p>This is no longer available. Go back and choose again.</p>}
          <div className="row">
            {(asking || picked) && <button className="btn primary" disabled={busy} onClick={confirm}>{busy ? 'Confirming…' : asking ? 'Confirm offline' : 'Confirm slot'}</button>}
            <button className="btn" disabled={busy} onClick={() => dialog.current?.close()}>Go back</button>
          </div>
        </dialog>
      </main>
    </div>
  );
}
