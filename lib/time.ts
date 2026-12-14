// Everything is shown and entered in India time, wherever the browser or server is.
const TZ = 'Asia/Kolkata';
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { timeZone: TZ, ...o });
const clockF = fmt({ hour: 'numeric', minute: '2-digit', hour12: true });
const dayF = fmt({ weekday: 'short', day: 'numeric', month: 'short' });

/** "3:10 PM" */
export const clock = (iso: string | number) => clockF.format(new Date(iso)).toUpperCase();
/** "3:10" */
export const clockShort = (iso: string | number) => clock(iso).replace(/\s?[AP]M$/, '');
export const day = (iso: string) => dayF.format(new Date(iso));
export const addMin = (iso: string, m: number) => new Date(Date.parse(iso) + m * 60000).toISOString();

/** Date and time inputs ("2026-12-15", "15:00") to an instant, and back. */
export const fromInputs = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);
export function toInputs(iso: string) {
  const s = new Date(Date.parse(iso) + 330 * 60000).toISOString();
  return { date: s.slice(0, 10), time: s.slice(11, 16) };
}

/** Start of every slot that finishes by the end of the round. */
export function slotStarts(startsAt: string, endsAt: string, minutes: number) {
  const out: string[] = [];
  for (let t = Date.parse(startsAt); t + minutes * 60000 <= Date.parse(endsAt); t += minutes * 60000) out.push(new Date(t).toISOString());
  return out;
}
