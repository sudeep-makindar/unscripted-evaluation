import { pgCode, q, tx } from './db';
import { addMin, fromInputs, slotStarts } from './time';

export type Slot = { at: string; free: number; past: boolean };
export type Offline = { startsAt: string; endsAt: string; venue: string };
export type RoundView = {
  id: number; name: string; startsAt: string; endsAt: string; minutes: number; open: boolean; panels: number; slots: Slot[];
  offline: Offline | null; attendingOffline: boolean;
  /** The organisers' message, sent only once the team has registered. */
  message: string;
  /** meetUrl is empty outside the slot start to closesAt, so the link never reaches the browser early or late. */
  booking: { at: string; panel: string; link: 'waiting' | 'open' | 'closed'; closesAt: string; meetUrl: string } | null;
};
export type AdminRound = {
  id: number; name: string; startsAt: string; endsAt: string; minutes: number; open: boolean; autoMax: number | null; message: string; linkExtra: number;
  offline: Offline | null; offlineTeams: { teamId: number; team: string; username: string }[];
  panels: { id: number; name: string; meetUrl: string }[];
  bookings: { teamId: number; team: string; username: string; panelId: number; at: string }[];
};
type RoundRow = { id: number; name: string; starts_at: string | Date; ends_at: string | Date; slot_minutes: number; is_open: boolean; auto_max: number | null; after_message: string; link_extra_minutes: number; offline_starts_at: string | Date | null; offline_ends_at: string | Date | null; venue: string };
type PanelRow = { id: number; round_id: number; name: string; meet_url: string };
type BookingRow = { round_id: number; team_id: number; panel_id: number | null; slot_at: string | Date | null; team: string; username: string };

export class UserError extends Error {}
const iso = (d: string | Date) => new Date(d).toISOString();

async function load(): Promise<AdminRound[]> {
  const [rounds, panels, bookings] = await Promise.all([
    q<RoundRow>('SELECT * FROM rounds ORDER BY starts_at, id'),
    q<PanelRow>('SELECT * FROM panels ORDER BY sort, id'),
    q<BookingRow>('SELECT b.*, t.name AS team, t.username FROM bookings b JOIN teams t ON t.id = b.team_id ORDER BY b.slot_at'),
  ]);
  return rounds.map((r) => ({
    id: r.id, name: r.name, startsAt: iso(r.starts_at), endsAt: iso(r.ends_at), minutes: r.slot_minutes, open: r.is_open, autoMax: r.auto_max, message: r.after_message, linkExtra: r.link_extra_minutes,
    offline: r.offline_starts_at && r.offline_ends_at ? { startsAt: iso(r.offline_starts_at), endsAt: iso(r.offline_ends_at), venue: r.venue } : null,
    offlineTeams: bookings.filter((b) => b.round_id === r.id && !b.slot_at).map((b) => ({ teamId: b.team_id, team: b.team, username: b.username })),
    panels: panels.filter((p) => p.round_id === r.id).map((p) => ({ id: p.id, name: p.name, meetUrl: p.meet_url })),
    bookings: bookings.flatMap((b) => (b.round_id === r.id && b.slot_at && b.panel_id ? [{ teamId: b.team_id, team: b.team, username: b.username, panelId: b.panel_id, at: iso(b.slot_at) }] : [])),
  }));
}

/** Opens the next panel of any open round whose remaining slots are all taken. */
async function loadAndGrow(): Promise<AdminRound[]> {
  const rounds = await load();
  const full = rounds.filter((r) => {
    if (!r.open || !r.autoMax || r.panels.length >= r.autoMax) return false;
    const left = slotStarts(r.startsAt, r.endsAt, r.minutes).filter((at) => Date.parse(at) > Date.now());
    return left.length > 0 && left.every((at) => r.bookings.filter((b) => b.at === at).length >= r.panels.length);
  });
  if (!full.length) return rounds;
  for (const r of full) {
    await q('INSERT INTO panels (round_id, name, sort) VALUES ($1, $2, $3) ON CONFLICT (round_id, sort) DO NOTHING', [r.id, `Panel ${r.panels.length + 1}`, r.panels.length]);
  }
  return load();
}
export const adminRounds = loadAndGrow;

/** What one team may see: how many places are free, never who took the others. */
export async function teamView(teamId: number): Promise<RoundView[]> {
  const now = Date.now();
  return (await loadAndGrow()).map((r): RoundView => {
    const mine = r.bookings.find((b) => b.teamId === teamId);
    const panel = mine && r.panels.find((p) => p.id === mine.panelId);
    const attendingOffline = r.offlineTeams.some((t) => t.teamId === teamId);
    const closesAt = mine ? addMin(mine.at, r.minutes + r.linkExtra) : '';
    const link = !mine || now < Date.parse(mine.at) ? 'waiting' : now < Date.parse(closesAt) ? 'open' : 'closed';
    return {
      id: r.id, name: r.name, startsAt: r.startsAt, endsAt: r.endsAt, minutes: r.minutes, open: r.open, panels: r.panels.length,
      slots: slotStarts(r.startsAt, r.endsAt, r.minutes).map((at) => ({
        at, past: Date.parse(at) <= now, free: r.panels.length - r.bookings.filter((b) => b.at === at).length,
      })),
      offline: r.offline, attendingOffline, message: mine || attendingOffline ? r.message : '',
      booking: mine && panel ? { at: mine.at, panel: panel.name, link, closesAt, meetUrl: link === 'open' ? panel.meetUrl : '' } : null,
    };
  });
}

const TAKEN = 'Your team has already registered for this round. It cannot be changed.';

/** Final, like a slot: in each round a team attends either offline or online. Only an admin can undo it. */
export async function chooseOffline(teamId: number, roundId: number) {
  const r = (await load()).find((x) => x.id === roundId);
  if (!r?.offline) throw new UserError('This round has no offline evaluation.');
  if (!r.open) throw new UserError('Registration for this round is closed.');
  if (Date.parse(r.offline.endsAt) <= Date.now()) throw new UserError('The offline evaluation is over.');
  const done = await q('INSERT INTO bookings (round_id, team_id) VALUES ($1, $2) ON CONFLICT (round_id, team_id) DO NOTHING RETURNING team_id', [roundId, teamId]);
  if (!done.length) throw new UserError(TAKEN);
}

/** Books a slot. This is final: a team that already has one is refused. */
export async function book(teamId: number, roundId: number, slotAt: string) {
  const r = (await loadAndGrow()).find((x) => x.id === roundId);
  if (!r) throw new UserError('This round no longer exists.');
  if (!r.open) throw new UserError('Booking for this round is closed.');
  if ([...r.bookings, ...r.offlineTeams].some((b) => b.teamId === teamId)) throw new UserError(TAKEN);
  const at = slotStarts(r.startsAt, r.endsAt, r.minutes).find((s) => s === slotAt);
  if (!at) throw new UserError('That slot is no longer part of this round. Pick another one.');
  if (Date.parse(at) <= Date.now()) throw new UserError('That slot has already started. Pick a later one.');

  // The table's UNIQUE (panel_id, slot_at) and one-booking-per-team keys decide races.
  // A team that loses a panel retries on the next free one.
  for (let i = 0; i <= r.panels.length; i++) {
    try {
      const done = await q(
        `INSERT INTO bookings (round_id, team_id, panel_id, slot_at)
         SELECT $1::int, $2::int, p.id, $3::timestamptz FROM panels p
         WHERE p.round_id = $1::int AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.panel_id = p.id AND b.slot_at = $3::timestamptz)
         ORDER BY p.sort, p.id LIMIT 1
         RETURNING team_id`,
        [roundId, teamId, at],
      );
      if (done.length) return void (await loadAndGrow());
      break;
    } catch (e) {
      if (pgCode(e) !== '23505') throw e;
      const [mine] = await q('SELECT 1 FROM bookings WHERE round_id = $1 AND team_id = $2', [roundId, teamId]);
      if (mine) throw new UserError(TAKEN);
    }
  }
  throw new UserError('That slot just filled up. Pick another one.');
}

export type RoundInput = {
  id?: number; name: string; date: string; start: string; end: string; minutes: number; open: boolean;
  panels: { id?: number; name: string; meetUrl: string }[];
  /** Panels taken out in the form. Any other panel missing from `panels` was auto-added meanwhile and is kept. */
  removed?: number[]; autoMax: number | null; message?: string; linkExtra?: number;
  offline?: { start: string; end: string; venue: string } | null;
};

export async function saveRound(input: RoundInput) {
  const name = String(input.name ?? '').trim();
  const start = fromInputs(input.date, input.start), end = fromInputs(input.date, input.end);
  const minutes = Number(input.minutes);
  if (!name) throw new UserError('Give the round a name.');
  if (isNaN(+start) || isNaN(+end)) throw new UserError('Set the date, start time and end time.');
  if (end <= start) throw new UserError('The end time must be after the start time.');
  if (!Number.isInteger(minutes) || minutes < 1) throw new UserError('Slot length must be a whole number of minutes.');
  const slots = slotStarts(start.toISOString(), end.toISOString(), minutes);
  if (!slots.length) throw new UserError('The round is shorter than one slot.');
  const panels = Array.isArray(input.panels) ? input.panels : [];
  if (!panels.length || panels.length > 50) throw new UserError('A round needs between 1 and 50 panels.');
  const message = String(input.message ?? '').trim();
  if (message.length > 1000) throw new UserError('Keep the message after booking under 1000 characters.');
  const o = input.offline;
  const offStart = o ? fromInputs(input.date, o.start) : null, offEnd = o ? fromInputs(input.date, o.end) : null;
  if (offStart && offEnd && (isNaN(+offStart) || isNaN(+offEnd) || offEnd <= offStart)) throw new UserError('Set an offline start time and a later end time.');
  const venue = String(o?.venue ?? '').trim().slice(0, 120);
  const linkExtra = Number(input.linkExtra ?? 30);
  if (!Number.isInteger(linkExtra) || linkExtra < 0 || linkExtra > 600) throw new UserError('Minutes the link stays open must be between 0 and 600.');
  const autoMax = input.autoMax ? Number(input.autoMax) : null;
  if (autoMax !== null && (!Number.isInteger(autoMax) || autoMax > 50)) throw new UserError('The most panels a round can grow to is 50.');
  if (autoMax !== null && autoMax <= panels.length) throw new UserError(`To add panels automatically, set a maximum above ${panels.length}.`);
  for (const p of panels) {
    if (!p.name?.trim()) throw new UserError('Every panel needs a name.');
    if (p.meetUrl?.trim() && !/^https:\/\/\S+$/.test(p.meetUrl.trim())) throw new UserError(`The meeting link for ${p.name} must start with https://`);
  }

  let id = input.id;
  const old = id ? (await load()).find((r) => r.id === id) : undefined;
  if (id && !old) throw new UserError('This round no longer exists.');
  if (old) {
    const lost = old.bookings.filter((b) => !slots.includes(b.at)).length;
    if (lost) throw new UserError(`${lost} booked team(s) would lose their slot with these times. Clear those bookings first.`);
    if (!o && old.offlineTeams.length) throw new UserError(`${old.offlineTeams.length} team(s) chose offline. Clear them in Bookings before turning offline off.`);
    const gone = old.panels.filter((p) => input.removed?.includes(p.id));
    const busy = gone.filter((p) => old.bookings.some((b) => b.panelId === p.id));
    if (busy.length) throw new UserError(`${busy.map((p) => p.name).join(', ')} already has bookings. Clear them before removing the panel.`);
  }

  if (!id) {
    const [r] = await q<{ id: number }>('INSERT INTO rounds (name, starts_at, ends_at, slot_minutes) VALUES ($1, $2, $3, $4) RETURNING id', [name, start.toISOString(), end.toISOString(), minutes]);
    id = r.id;
  }
  // Existing panels first, new ones after, so positions never collide while they are rewritten.
  const gone = new Set(input.removed ?? []);
  const kept = (old?.panels ?? []).filter((p) => !gone.has(p.id)).map((p) => panels.find((n) => n.id === p.id) ?? p);
  const all = [...kept, ...panels.filter((p) => !p.id)];
  await tx([
    { text: 'UPDATE rounds SET name = $2, starts_at = $3, ends_at = $4, slot_minutes = $5, is_open = $6, auto_max = $7, after_message = $8, link_extra_minutes = $9, offline_starts_at = $10, offline_ends_at = $11, venue = $12 WHERE id = $1', params: [id, name, start.toISOString(), end.toISOString(), minutes, !!input.open, autoMax, message, linkExtra, offStart?.toISOString() ?? null, offEnd?.toISOString() ?? null, venue] },
    ...(old?.panels ?? []).filter((p) => gone.has(p.id)).map((p) => ({ text: 'DELETE FROM panels WHERE id = $1', params: [p.id] })),
    ...all.map((p, i) => (p.id
      ? { text: 'UPDATE panels SET name = $3, meet_url = $4, sort = $5 WHERE id = $1 AND round_id = $2', params: [p.id, id, p.name.trim(), p.meetUrl?.trim() ?? '', i] }
      : { text: 'INSERT INTO panels (round_id, name, meet_url, sort) VALUES ($1, $2, $3, $4)', params: [id, p.name.trim(), p.meetUrl?.trim() ?? '', i] })),
  ]);
}
