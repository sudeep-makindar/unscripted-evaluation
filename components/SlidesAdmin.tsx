'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { api } from '@/lib/client';
import { add, cleanSlide, face, label, LOGOS, MAX_LINKS, MAX_SLIDES, newId, ORGANISERS, PER_PAGE, read, SPONSORS, toggle, webUrl, type Branding, type Kind, type Link, type Logo, type Patch, type QrSlide, type Run, type Slide, type Stage, type TemplateSlide, type Timer, type TimerSlide } from '@/lib/stage';
import { fromInputs, toInputs } from '@/lib/time';
import SlideView from './SlideView';
import { useStage, useTick } from './useStage';

type Send = (p: Patch) => void;
type Now = () => number;
const KINDS: [Kind, string][] = [['template', 'Template slide'], ['timer', 'Timer slide'], ['qr', 'QR slide']];

export default function SlidesAdmin() {
  const { stage, send, now, problem } = useStage(1500);
  const [edit, setEdit] = useState<Slide | null>(null);
  if (!stage) return <p className={problem ? 'msg bad' : 'muted'}>{problem || 'Loading…'}</p>;
  const isNew = !!edit && !stage.slides.some((s) => s.id === edit.id);
  return (
    <div className="stack" style={{ gap: 28 }}>
      {problem && <p className="msg bad" role="alert">{problem}</p>}
      {edit
        ? <Editor key={edit.id} value={edit} isNew={isNew} stage={stage} send={send} now={now} onClose={() => setEdit(null)} />
        : <><OnScreen stage={stage} send={send} now={now} /><Deck stage={stage} send={send} now={now} onEdit={setEdit} /></>}
    </div>
  );
}

/** Full screen in one click: the presentation fills the display until Esc. */
function Present() {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const change = () => { if (!document.fullscreenElement) setOn(false); };
    document.addEventListener('fullscreenchange', change);
    return () => document.removeEventListener('fullscreenchange', change);
  }, []);
  function go() {
    if (!document.fullscreenEnabled) return window.location.assign('/present');
    flushSync(() => setOn(true));
    box.current!.requestFullscreen().catch(() => window.location.assign('/present'));
  }
  return (
    <>
      <button className="btn primary big" onClick={go}>Present</button>
      {on && <div className="showing" ref={box}><iframe src="/present" title="Presentation" allow="autoplay; screen-wake-lock" /></div>}
    </>
  );
}

const show = (id: string, now: Now): Patch => ({ live: { id, at: Math.round(now()) } });

function OnScreen({ stage, send, now }: { stage: Stage; send: Send; now: Now }) {
  const i = stage.slides.findIndex((s) => s.id === stage.live.id), live = stage.slides[i];
  if (!live) return null;
  return (
    <section className="onscreen">
      <div className="frame live"><SlideView key={live.id} slide={live} run={stage.runs[live.id]} now={now} still /></div>
      <div className="stack" style={{ gap: 20 }}>
        <div><p className="nowtag">Currently presenting</p><h2 className="nowname">{i + 1}. {label(live)}</h2></div>
        <div className="row">
          <button className="btn" disabled={i === 0} onClick={() => send(show(stage.slides[i - 1].id, now))}>Previous</button>
          <button className="btn" disabled={i === stage.slides.length - 1} onClick={() => send(show(stage.slides[i + 1].id, now))}>Next</button>
        </div>
        {live.kind === 'timer' && <TimerControls s={live} run={stage.runs[live.id]} send={send} now={now} />}
        <div className="stack" style={{ gap: 8, justifyItems: 'start' }}>
          <Present />
          <p className="muted small">Fills this screen. Press Esc to leave. To present on another display, <a href="/present" target="_blank" rel="noreferrer">open it in its own window</a> and click once for full screen.</p>
        </div>
      </div>
    </section>
  );
}

function TimerControls({ s, run, send, now }: { s: TimerSlide; run: Run; send: Send; now: Now }) {
  useTick();
  const r = read(s.timer, run, now()), fixed = s.timer.mode === 'until';
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="clock">{face(s.timer, run, now())}</div>
      <div className="row" style={{ gap: 8 }}>
        {!fixed && <button className="btn cream" onClick={() => send({ [`r:${s.id}`]: toggle(s.timer, run, now()) })}>{r.over ? 'Start again' : r.running ? 'Pause' : run.elapsed ? 'Resume' : 'Start'}</button>}
        <button className="btn" onClick={() => send(add(s, run, now(), -60))}>−1 min</button>
        <button className="btn" onClick={() => send(add(s, run, now(), 60))}>+1 min</button>
        {!fixed && (r.running || run.elapsed !== 0) && <Sure label="Reset" sure="Reset timer" onYes={() => send({ [`r:${s.id}`]: { startedAt: null, elapsed: 0 } })} />}
      </div>
    </div>
  );
}

function Sure({ label: text, sure, onYes }: { label: string; sure: string; onYes: () => void }) {
  const [asked, setAsked] = useState(false);
  return asked
    ? <><button type="button" className="btn danger" onClick={() => { setAsked(false); onYes(); }}>{sure}</button><button type="button" className="btn" onClick={() => setAsked(false)}>Keep</button></>
    : <button type="button" className="btn" onClick={() => setAsked(true)}>{text}</button>;
}

function Deck({ stage, send, now, onEdit }: { stage: Stage; send: Send; now: Now; onEdit: (s: Slide) => void }) {
  const { slides, live, runs } = stage;
  const move = (i: number, by: number) => {
    const order = slides.map((s) => s.id);
    [order[i], order[i + by]] = [order[i + by], order[i]];
    send({ order });
  };
  return (
    <section className="stack">
      <div className="row between">
        <h2>Slides</h2>
        <div className="row" style={{ gap: 8 }}>{KINDS.map(([kind, name]) => (
          <button key={kind} className="btn" disabled={slides.length >= MAX_SLIDES} onClick={() => onEdit(cleanSlide({ kind }, newId()))}>+ {name}</button>
        ))}</div>
      </div>
      {!slides.length && <p className="msg">No slides yet. Create one with the buttons above.</p>}
      <ol className="deck">{slides.map((s, i) => {
        const on = s.id === live.id, name = `slide ${i + 1}, ${label(s)}`;
        return (
          <li key={s.id}>
            <div className={`frame${on ? ' live' : ''}`}><SlideView slide={s} run={runs[s.id]} now={now} still /></div>
            <div className="row between" style={{ flexWrap: 'nowrap', gap: 8 }}>
              <strong className="cut">{i + 1}. {label(s)}</strong>
              <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <button className="icon" disabled={!i} aria-label={`Move ${name} earlier`} onClick={() => move(i, -1)}>←</button>
                <button className="icon" disabled={i === slides.length - 1} aria-label={`Move ${name} later`} onClick={() => move(i, 1)}>→</button>
              </span>
            </div>
            <div className="pair">
              {on ? <span className="onair">Presenting</span> : <button className="btn compact cream" aria-label={`Present ${name}`} onClick={() => send(show(s.id, now))}>Present this</button>}
              <button className="btn compact" aria-label={`Edit ${name}`} onClick={() => onEdit(s)}>Edit</button>
            </div>
          </li>
        );
      })}</ol>
    </section>
  );
}

/* ---------- editor ---------- */

function Editor({ value, isNew, stage, send, now, onClose }: { value: Slide; isNew: boolean; stage: Stage; send: Send; now: Now; onClose: () => void }) {
  const [s, setS] = useState<Slide>(value.kind === 'qr' && !value.links.length ? { ...value, links: [{ id: newId(), title: '', url: '' }] } : value);
  const [end, setEnd] = useState<{ date: string; time: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const run = stage.runs[s.id] ?? { startedAt: null, elapsed: 0 };
  const change = (next: Slide) => { setS(next); setError(''); };
  const kind = KINDS.find(([k]) => k === s.kind)![1];

  function save(e: React.FormEvent) {
    e.preventDefault();
    const patch: Patch = {};
    let next = s;
    if (s.kind === 'qr') {
      const bad = s.links.findIndex((l) => !webUrl(l.url));
      if (bad >= 0) return setError(`Link ${bad + 1} is not a web address. It should look like https://example.com/page.`);
    }
    if (s.kind === 'timer') {
      const saved = stage.slides.find((x) => x.id === s.id), was = saved?.kind === 'timer' ? saved.timer : null, t = s.timer;
      // The +1 min buttons also move the end time, so keep the live one unless it was edited here.
      const until = end ? +fromInputs(end.date, end.time) : was?.until || t.until;
      if (t.mode === 'down' && t.seconds < 1) return setError('Give the timer a length.');
      if (t.mode === 'until' && !(until > now())) return setError('Pick an end time that has not passed.');
      next = { ...s, timer: { ...t, until } };
      // A new kind of timer, a new end time, or a new length after the last one ran out all start fresh.
      if (!was || (t.mode === 'until' ? was.mode !== 'until' || was.until !== until : was.mode !== t.mode || (was.seconds !== t.seconds && read(was, run, now()).done))) {
        patch[`r:${s.id}`] = { startedAt: t.mode === 'until' ? Math.round(now()) : null, elapsed: 0 };
      }
    }
    patch[`s:${s.id}`] = cleanSlide(next, s.id);
    if (isNew) patch.order = [...stage.slides.map((x) => x.id), s.id];
    send(patch);
    onClose();
  }
  function remove() {
    const i = stage.slides.findIndex((x) => x.id === s.id), rest = stage.slides.filter((x) => x.id !== s.id);
    const patch: Patch = { order: rest.map((x) => x.id), [`s:${s.id}`]: null, [`r:${s.id}`]: null };
    if (stage.live.id === s.id && rest.length) Object.assign(patch, show(rest[Math.min(i, rest.length - 1)].id, now));
    send(patch);
    onClose();
  }

  const shown = s.kind === 'timer' && s.timer.mode === 'until' ? { ...s, timer: { ...s.timer, until: end ? +fromInputs(end.date, end.time) || 0 : s.timer.until || now() + 3600e3 } } : s;
  return (
    <form className="editor" onSubmit={save}>
      <div className="stack" style={{ gap: 20 }}>
        <h2>{isNew ? `New ${kind.replace('Template', 'template').replace('Timer', 'timer')}` : `Edit ${kind.replace('Template', 'template').replace('Timer', 'timer')}`}</h2>
        {s.kind === 'template' ? <TemplateFields s={s} set={change} say={setError} busy={setBusy} />
          : s.kind === 'qr' ? <QrFields s={s} set={change} />
          : <><TimerFields t={s.timer} set={(p) => change({ ...s, timer: { ...s.timer, ...p } })} end={end ?? toInputs(new Date(s.timer.until || now() + 3600e3).toISOString())} setEnd={(v) => { setEnd(v); setError(''); }} /><LogoPicker s={s} set={(p) => change({ ...s, ...p })} /></>}
        {error && <p className="msg bad" role="alert">{error}</p>}
        <div className="row">
          <button className="btn primary" disabled={busy}>{busy ? 'Uploading photo…' : isNew ? 'Create slide' : 'Save slide'}</button>
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          {!isNew && <span className="row" style={{ marginLeft: 'auto' }}><Sure label="Delete" sure="Delete slide" onYes={remove} /></span>}
        </div>
      </div>
      <div className="frame preview"><SlideView slide={shown} run={run} now={now} still /></div>
    </form>
  );
}

/** Shrinks a photo to projector size in the browser, so any phone picture uploads quickly. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1920 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext('2d')!;
    g.drawImage(img, 0, 0, c.width, c.height);
    const webp = c.toDataURL('image/webp', 0.88);
    if (webp.startsWith('data:image/webp')) return webp;
    // No WebP in this browser: JPEG, with the slide colour behind any see-through parts.
    g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#111110'; g.fillRect(0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  } finally { URL.revokeObjectURL(url); }
}

/** Tap a logo to add or remove it. The same on every kind of slide. */
function LogoPicker({ s, set }: { s: Branding; set: (p: Partial<Branding>) => void }) {
  const tile = (key: string, name: string, file: string, on: boolean, flip: () => void) => (
    <button type="button" key={key} aria-pressed={on} aria-label={name} title={name} onClick={flip}><img src={`/brand/stage/${file}`} alt="" /></button>
  );
  const tiles = (all: Logo[]) => all.map((l) => tile(l, LOGOS[l][0], LOGOS[l][1], s.logos.includes(l), () => set({ logos: s.logos.includes(l) ? s.logos.filter((x) => x !== l) : [...ORGANISERS, ...SPONSORS].filter((x) => x === l || s.logos.includes(x)) })));
  return (
    <div className="stack" style={{ gap: 8 }} role="group" aria-label="Logos">
      <strong className="small">Logos <span className="muted" style={{ fontWeight: 500 }}>(tap to add or remove)</span></strong>
      <div className="logopick">{tile('mark', 'Unscripted', 'wordmark.png', s.mark, () => set({ mark: !s.mark }))}{tiles(ORGANISERS)}{tiles(SPONSORS)}</div>
    </div>
  );
}

function TemplateFields({ s, set, say, busy }: { s: TemplateSlide; set: (s: TemplateSlide) => void; say: (e: string) => void; busy: (b: boolean) => void }) {
  const latest = useRef(s);
  latest.current = s;
  async function upload(file?: File) {
    if (!file) return;
    busy(true);
    const image = await shrink(file).catch(() => null);
    const r = image ? await api<{ id: string }>('/api/photo', 'POST', { image }) : { error: 'That file could not be opened as a photo. Try a JPG or PNG.' };
    busy(false);
    if ('data' in r && r.data) set({ ...latest.current, photo: r.data.id });
    else say(r.error ?? 'The photo did not upload. Try again.');
  }
  return (
    <>
      <div className="switch" role="group" aria-label="What the slide shows">
        <button type="button" aria-pressed={s.layout === 'logos'} onClick={() => set({ ...s, layout: 'logos' })}>Logos</button>
        <button type="button" aria-pressed={s.layout === 'photo'} onClick={() => set({ ...s, layout: 'photo' })}>Speaker photo</button>
      </div>
      {s.layout === 'logos' ? <>
        <LogoPicker s={s} set={(p) => set({ ...s, ...p })} />
        <label>Heading<input value={s.heading} maxLength={26} placeholder="8 HOUR HACKATHON" onChange={(e) => set({ ...s, heading: e.target.value })} /></label>
        <label>Small line<input value={s.line} maxLength={44} placeholder="15 DECEMBER 2026" onChange={(e) => set({ ...s, line: e.target.value })} /></label>
      </> : <>
        <label>Photo<input type="file" accept="image/*" onChange={(e) => { void upload(e.target.files?.[0]); }} /></label>
        <label>Name (optional)<input value={s.name} maxLength={50} onChange={(e) => set({ ...s, name: e.target.value })} /></label>
        <label>About (optional)<input value={s.role} maxLength={120} placeholder="Role, company or talk title" onChange={(e) => set({ ...s, role: e.target.value })} /></label>
        {s.name || s.role ? null : <label className="check"><input type="checkbox" checked={s.fill} onChange={(e) => set({ ...s, fill: e.target.checked })} />Fill the whole screen (may crop the edges)</label>}
      </>}
    </>
  );
}

function QrFields({ s, set }: { s: QrSlide; set: (s: QrSlide) => void }) {
  const upd = (i: number, p: Partial<Link>) => set({ ...s, links: s.links.map((l, j) => (j === i ? { ...l, ...p } : l)) });
  return (
    <>
      {s.links.map((l, i) => (
        <fieldset key={l.id} className="stack" style={{ gap: 12 }}>
          <div className="row between"><strong>QR code {i + 1}</strong><button type="button" className="btn compact" aria-label={`Remove QR code ${i + 1}`} onClick={() => set({ ...s, links: s.links.filter((_, j) => j !== i) })}>Remove</button></div>
          <label>Link<input value={l.url} inputMode="url" autoCapitalize="none" spellCheck={false} placeholder="https://…" onChange={(e) => upd(i, { url: e.target.value })} required /></label>
          <label>Line below the QR<input value={l.title} maxLength={80} placeholder="Join the WhatsApp group for all announcements" onChange={(e) => upd(i, { title: e.target.value })} /></label>
        </fieldset>
      ))}
      <div><button type="button" className="btn" disabled={s.links.length >= MAX_LINKS} onClick={() => set({ ...s, links: [...s.links, { id: newId(), title: '', url: '' }] })}>+ Add a link</button></div>
      <LogoPicker s={s} set={(p) => set({ ...s, ...p })} />
      {s.links.length > PER_PAGE && <p className="muted small">{PER_PAGE} codes show at a time. The slide moves to the next ones every 15 seconds.</p>}
    </>
  );
}

function TimerFields({ t, set, end, setEnd }: { t: Timer; set: (p: Partial<Timer>) => void; end: { date: string; time: string }; setEnd: (v: { date: string; time: string }) => void }) {
  const h = Math.floor(t.seconds / 3600), m = Math.floor(t.seconds / 60) % 60, sec = t.seconds % 60;
  const whole = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
  const length = (hh: number, mm: number, ss: number) => set({ seconds: hh * 3600 + mm * 60 + ss });
  const check = (key: 'overtime' | 'sound' | 'endClock' | 'bar', text: string) => <label className="check"><input type="checkbox" checked={t[key]} onChange={(e) => set({ [key]: e.target.checked })} />{text}</label>;
  return (
    <>
      <div className="switch" role="group" aria-label="Type of timer">
        {([['down', 'Countdown'], ['until', 'Until a time'], ['up', 'Count up']] as const).map(([mode, name]) => <button key={mode} type="button" aria-pressed={t.mode === mode} onClick={() => set({ mode })}>{name}</button>)}
      </div>
      {t.mode === 'down' && <div className="three">
        <label>Hours<input type="number" min={0} max={99} value={h} onChange={(e) => length(whole(e.target.value, 99), m, sec)} /></label>
        <label>Minutes<input type="number" min={0} max={59} value={m} onChange={(e) => length(h, whole(e.target.value, 59), sec)} /></label>
        <label>Seconds<input type="number" min={0} max={59} value={sec} onChange={(e) => length(h, m, whole(e.target.value, 59))} /></label>
      </div>}
      {t.mode === 'until' && <div className="three two">
        <label>End date<input type="date" value={end.date} onChange={(e) => setEnd({ ...end, date: e.target.value })} required /></label>
        <label>End time (IST)<input type="time" value={end.time} onChange={(e) => setEnd({ ...end, time: e.target.value })} required /></label>
      </div>}
      <label>Title<input value={t.title} maxLength={60} onChange={(e) => set({ title: e.target.value })} /></label>
      <label>Note below (optional)<input value={t.note} maxLength={90} onChange={(e) => set({ note: e.target.value })} /></label>
      <details>
        <summary>More options</summary>
        <div className="stack" style={{ paddingTop: 16 }}>
          <div className="three two">
            <label>Digits<select value={t.font} onChange={(e) => set({ font: e.target.value as Timer['font'] })}><option value="solid">Solid</option><option value="led">LED dots</option></select></label>
            <label>Format<select value={t.format} onChange={(e) => set({ format: e.target.value as Timer['format'] })}><option value="auto">Automatic</option><option value="hms">HH:MM:SS</option><option value="ms">MM:SS</option></select></label>
            <label>Colour<input type="color" value={t.color} onChange={(e) => set({ color: e.target.value })} /></label>
            <label>Warning colour<input type="color" value={t.warnColor} onChange={(e) => set({ warnColor: e.target.value })} /></label>
          </div>
          <label>Size: {t.size}%<input type="range" min={40} max={100} step={5} value={t.size} onChange={(e) => set({ size: Number(e.target.value) })} /></label>
          {t.mode !== 'up' && <>
            <div className="three two">
              <label>Warn at (minutes left)<input type="number" min={0} max={5999} step="any" value={t.warnAt / 60} onChange={(e) => set({ warnAt: Math.max(0, Math.round((Number(e.target.value) || 0) * 60)) })} /></label>
              <label>Message at zero<input value={t.endText} maxLength={26} disabled={t.overtime} onChange={(e) => set({ endText: e.target.value })} /></label>
            </div>
            <div>{check('bar', 'Progress bar')}{check('endClock', 'Show the end time')}{check('overtime', 'Keep counting past zero')}{check('sound', 'Beep at zero')}</div>
          </>}
        </div>
      </details>
    </>
  );
}
