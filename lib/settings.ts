import { q, tx } from './db.ts';

/** What every page may know about the event. logoUrl is empty when the name is shown instead. */
export type EventInfo = { name: string; portal: string; prefix: string; logoUrl: string; partners: boolean };
type Row = { event_name: string; portal_name: string; user_prefix: string; logo: string; show_partners: boolean; logo_version: number };

export async function getEvent(): Promise<EventInfo> {
  const [s] = await q<Row>("SELECT event_name, portal_name, user_prefix, show_partners, logo_version, CASE WHEN logo LIKE 'data:%' THEN 'custom' ELSE logo END AS logo FROM settings");
  return {
    name: s.event_name, portal: s.portal_name, prefix: s.user_prefix, partners: s.show_partners,
    logoUrl: s.logo === 'builtin' ? '/brand/logo_dark.png' : s.logo === 'custom' ? `/api/logo?v=${s.logo_version}` : '',
  };
}

export const LOGO = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/;

/** logo: undefined keeps the current one, '' removes it, a data URL replaces it. Returns a message if the input is not usable. */
export async function saveEvent(e: Partial<EventInfo> & { logo?: string }): Promise<string | null> {
  const name = String(e.name ?? '').trim(), portal = String(e.portal ?? '').trim(), prefix = String(e.prefix ?? '').trim().toUpperCase();
  if (!name || name.length > 60) return 'Give the event a name of up to 60 characters.';
  if (!portal || portal.length > 40) return 'Give the portal a title of up to 40 characters.';
  if (!/^[A-Z0-9]{2,10}$/.test(prefix)) return 'The username prefix must be 2 to 10 letters or numbers.';
  if (e.logo && !LOGO.test(e.logo)) return 'The logo must be a PNG, JPG or WebP image.';
  if (e.logo && e.logo.length > 1_400_000) return 'The logo must be smaller than 1 MB.';
  await q('UPDATE settings SET event_name = $1, portal_name = $2, user_prefix = $3, show_partners = $4', [name, portal, prefix, !!e.partners]);
  if (e.logo !== undefined) await q('UPDATE settings SET logo = $1, logo_version = logo_version + 1', [e.logo]);
  return null;
}

/** Empties the site for the next hackathon. Event details are kept. */
export const clearEvent = () => tx([{ text: 'DELETE FROM rounds' }, { text: 'DELETE FROM teams' }]);
