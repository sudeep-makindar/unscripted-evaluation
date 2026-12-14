// The slide deck on the projector. Shared by the server, the projector and the admin page.
//
// Stored as one flat JSON document, so separate parts can be saved without touching each other:
//   order: [slide ids]   live: { id, at }   "s:<id>": a slide   "r:<id>": whether its timer is running

export const MAX_LINKS = 60, MAX_SLIDES = 60, PER_PAGE = 4;
/** name, file, width / height, size beside the others */
export const LOGOS = {
  vit: ['VIT Chennai', 'vit.png', 1778 / 580, 1.15], mic: ['Microsoft Innovations Club', 'mic.png', 238 / 167, 1.05],
  tedx: ['TEDxVITChennai', 'tedx.png', 317 / 52, 0.62], mlh: ['Major League Hacking', 'mlh.svg', 310.59 / 130.78, 0.88],
  healthpilot: ['HealthPilot.ai', 'healthpilot.png', 876 / 361, 0.78], elevenlabs: ['ElevenLabs', 'elevenlabs.svg', 694 / 90, 0.37],
  codecrafters: ['CodeCrafters', 'codecrafters.svg', 994 / 355, 0.8], adaption: ['Adaption', 'adaption.png', 618 / 144, 0.57], unstop: ['Unstop', 'unstop.png', 2000 / 796, 0.75],
} as const;
export type Logo = keyof typeof LOGOS;
export const ORGANISERS: Logo[] = ['vit', 'mic', 'tedx', 'mlh'];
export const SPONSORS: Logo[] = ['healthpilot', 'elevenlabs', 'codecrafters', 'adaption', 'unstop'];

/** The logos on a slide. mark: the Unscripted wordmark. */
export type Branding = { logos: Logo[]; mark: boolean };
export type Link = { id: string; title: string; url: string };
export type Timer = {
  mode: 'down' | 'until' | 'up';
  title: string; note: string;
  seconds: number;      // length, for 'down'
  until: number;        // instant in ms, for 'until'
  format: 'auto' | 'hms' | 'ms';
  font: 'solid' | 'led';
  size: number;         // percent of the largest size that fits
  color: string; warnColor: string;
  warnAt: number;       // seconds left; 0 = never
  endText: string; overtime: boolean; sound: boolean; bar: boolean; endClock: boolean;
};
/** startedAt: null while paused. elapsed: ms already counted before startedAt; goes negative when time is added. */
export type Run = { startedAt: number | null; elapsed: number };

export type TemplateSlide = Branding & { id: string; kind: 'template'; layout: 'logos' | 'photo'; heading: string; line: string; photo: string; name: string; role: string; fill: boolean };
export type TimerSlide = Branding & { id: string; kind: 'timer'; timer: Timer };
export type QrSlide = Branding & { id: string; kind: 'qr'; links: Link[] };
export type Slide = TemplateSlide | TimerSlide | QrSlide;
export type Kind = Slide['kind'];
export type Stage = { slides: Slide[]; runs: Record<string, Run>; live: { id: string; at: number } };
/** Parts to save. null deletes a part. */
export type Patch = Record<string, unknown>;

const str = (v: unknown, max: number, d = '') => (typeof v === 'string' ? v.trim().slice(0, max) : d);
const num = (v: unknown, min: number, max: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const pick = <T extends string>(v: unknown, all: readonly T[]) => (all.includes(v as T) ? (v as T) : all[0]);
const hex = (v: unknown, d: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
const obj = (v: unknown) => (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
const list = (v: unknown) => (Array.isArray(v) ? v : []) as unknown[];

const ID = /^[a-z0-9]{1,16}$/, PART = /^[sr]:[a-z0-9]{1,16}$/;
export const newId = () => Math.random().toString(36).slice(2, 12) || 'x';

/** A web address fit for a QR code, or null. "forms.gle/x" becomes "https://forms.gle/x". */
export function webUrl(v: string): string | null {
  const s = v.trim();
  if (!s || /\s/.test(s)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 1000 ? u.href : null;
  } catch { return null; }
}

/** Fills gaps with defaults and drops anything unusable, so a bad value can never blank the projector. */
export function cleanSlide(raw: unknown, id: string): Slide {
  const r = obj(raw), all = [...ORGANISERS, ...SPONSORS];
  const brand: Branding = { logos: Array.isArray(r.logos) ? all.filter((l) => list(r.logos).includes(l)) : ORGANISERS, mark: bool(r.mark, true) };
  if (r.kind === 'qr') {
    return { ...brand, id, kind: 'qr', links: list(r.links).slice(0, MAX_LINKS).flatMap((v, i) => {
      const l = obj(v), url = webUrl(str(l.url, 1000));
      return url ? [{ id: str(l.id, 16) || `l${i}`, title: str(l.title, 80) || (i ? '' : str(r.heading, 40)), url }] : [];
    }) };
  }
  if (r.kind === 'timer') {
    const t = obj(r.timer);
    return { ...brand, id, kind: 'timer', timer: {
      mode: pick(t.mode, ['down', 'until', 'up']), title: str(t.title, 60, 'Hacking ends in'), note: str(t.note, 90),
      seconds: num(t.seconds, 1, 359999, 8 * 3600), until: num(t.until, 0, 1e14, 0),
      format: pick(t.format, ['auto', 'hms', 'ms']), font: pick(t.font, ['solid', 'led']), size: num(t.size, 40, 100, 100),
      color: hex(t.color, '#FBEBDA'), warnColor: hex(t.warnColor, '#FF4D1F'), warnAt: num(t.warnAt, 0, 359999, 600),
      endText: str(t.endText, 26, "Time's up"), overtime: bool(t.overtime, false), sound: bool(t.sound, false), bar: bool(t.bar, true), endClock: bool(t.endClock, true),
    } };
  }
  return {
    ...brand, id, kind: 'template', layout: pick(r.layout, ['logos', 'photo']),
    heading: str(r.heading, 26), line: str(r.line, 44),
    photo: ID.test(String(r.photo ?? '')) ? String(r.photo) : '', name: str(r.name, 50), role: str(r.role, 120), fill: bool(r.fill, false),
  };
}
const cleanRun = (raw: unknown): Run => {
  const r = obj(raw);
  return { startedAt: typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) ? Math.round(r.startedAt) : null, elapsed: num(r.elapsed, -1e10, 1e10, 0) };
};

/** The deck a new event starts with. */
export const STARTER: Patch = {
  order: ['logos', 'speaker', 'qr', 'timer'], live: { id: 'logos', at: 0 },
  's:logos': cleanSlide({ kind: 'template', heading: '8 HOUR HACKATHON', line: '15 DECEMBER 2026' }, 'logos'),
  's:speaker': cleanSlide({ kind: 'template', layout: 'photo' }, 'speaker'),
  's:qr': cleanSlide({ kind: 'qr' }, 'qr'),
  's:timer': cleanSlide({ kind: 'timer' }, 'timer'),
};

/** Only known parts, each one cleaned. */
export function cleanPatch(raw: unknown): Patch {
  const out: Patch = {};
  for (const [k, v] of Object.entries(obj(raw))) {
    if (k === 'order') out.order = list(v).filter((x) => typeof x === 'string' && ID.test(x)).slice(0, MAX_SLIDES);
    else if (k === 'live') out.live = { id: str(obj(v).id, 16), at: num(obj(v).at, 0, 1e14, 0) };
    else if (PART.test(k)) out[k] = v === null ? null : k[0] === 's' ? cleanSlide(v, k.slice(2)) : cleanRun(v);
  }
  return out;
}

export function readStage(doc: Patch): Stage {
  const slides = [...new Set(list(doc.order) as string[])].filter((id) => doc[`s:${id}`]).map((id) => cleanSlide(doc[`s:${id}`], id));
  const live = obj(doc.live), id = slides.some((s) => s.id === live.id) ? String(live.id) : slides[0]?.id ?? '';
  return { slides, live: { id, at: num(live.at, 0, 1e14, 0) }, runs: Object.fromEntries(slides.map((s) => [s.id, cleanRun(doc[`r:${s.id}`])])) };
}

export function label(s: Slide): string {
  if (s.kind === 'timer') return s.timer.title || 'Timer';
  if (s.kind === 'qr') return s.links[0]?.title || 'QR code';
  return s.layout === 'photo' ? s.name || 'Speaker photo' : s.heading || 'Logos';
}

export const spent = (r: Run, now: number) => r.elapsed + (r.startedAt === null ? 0 : now - r.startedAt);

/** The timer at one instant. `ms` is what the digits show: time left, or time gone in 'up' mode. */
export function read(t: Timer, run: Run, now: number) {
  const running = t.mode === 'until' || run.startedAt !== null;
  const gone = spent(run, now);
  if (t.mode === 'up') return { ms: Math.max(0, gone), running, done: false, over: false, warn: false, progress: 0, endsAt: null };
  const left = t.mode === 'until' ? t.until - now : t.seconds * 1000 - gone;
  const whole = t.mode === 'until' ? t.until - (run.startedAt ?? now) : t.seconds * 1000;
  return {
    ms: left, running, done: left <= 0, over: left <= 0 && !t.overtime, warn: left <= t.warnAt * 1000,
    progress: whole > 0 ? Math.min(1, Math.max(0, 1 - left / whole)) : 1,
    endsAt: t.mode === 'until' ? t.until : running ? now + left : null,
  };
}

/** Start or pause. A countdown that is over begins again from the top instead of sitting at zero. */
export function toggle(t: Timer, run: Run, now: number): Run {
  if (read(t, run, now).over) return { startedAt: now, elapsed: 0 };
  return run.startedAt === null ? { ...run, startedAt: now } : { startedAt: null, elapsed: spent(run, now) };
}

/** Moves a timer by some seconds, running or paused. Time added after the end counts from now. */
export function add(s: TimerSlide, run: Run, now: number, secs: number): Patch {
  const by = secs * 1000, t = s.timer, { over } = read(t, run, now);
  if (t.mode === 'until') return { [`s:${s.id}`]: { ...s, timer: { ...t, until: (over ? now : t.until) + by } } };
  const next = { startedAt: run.startedAt === null ? null : now, elapsed: spent(run, now) };
  next.elapsed = t.mode === 'up' ? Math.max(0, next.elapsed + by) : (over ? t.seconds * 1000 : next.elapsed) - by;
  return { [`r:${s.id}`]: next };
}

/** "07:59:12" or "09:58". A countdown rounds up, so it reads 00:00 exactly when time is over. */
export function digits(ms: number, format: Timer['format'], up: boolean) {
  const s = Math.abs(up ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), p = (n: number) => String(n).padStart(2, '0');
  if (format === 'ms') return `${p(Math.floor(s / 60))}:${p(s % 60)}`;
  return format === 'hms' || h ? `${p(h)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${p(Math.floor(s / 60))}:${p(s % 60)}`;
}
/** What the timer reads right now, as text. */
export function face(t: Timer, run: Run, now: number) {
  const r = read(t, run, now);
  if (r.over) return t.endText || '00:00';
  return (r.done && r.ms <= -1000 ? '+' : '') + digits(r.done ? -r.ms : r.ms, t.format, t.mode === 'up' || r.done);
}
