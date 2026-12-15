import crypto from 'node:crypto';

// 31 characters: no 0/o, 1/l/i, so a password can be read out over a call.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Passwords are derived from CREDENTIAL_SECRET, never stored, so the credentials CSV can be
 * downloaded again at any time. Raising pw_version gives the team a new password.
 * Changing CREDENTIAL_SECRET changes every password.
 */
export function teamPassword(unstopId: string, version: number) {
  const secret = process.env.CREDENTIAL_SECRET;
  if (!secret) throw new Error('CREDENTIAL_SECRET is not set');
  const bytes = crypto.createHmac('sha512', secret).update(`${unstopId}:${version}`).digest();
  // Skip bytes that would make some characters more likely than others.
  const chars = [...bytes].filter((b) => b < 248).slice(0, 10).map((b) => ALPHABET[b % 31]);
  return `${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}

/** The password a team logs in with: one set by hand, else the derived one. */
export const loginPassword = (t: { unstop_id: string; pw_version: number; custom_password?: string | null }) =>
  t.custom_password || teamPassword(t.unstop_id, t.pw_version);

export const username = (prefix: string, n: number) => `${prefix}-${String(n).padStart(3, '0')}`;

export function safeEqual(a: string, b: string) {
  const h = (s: string) => crypto.createHash('sha256').update(s).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}
