import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { q } from './db';
import { safeEqual } from './credentials';

const MAX_AGE = 60 * 60 * 48;
const TEAM = 'uns_team';
const ADMIN = 'uns_admin';

export type Team = { id: number; username: string; name: string; leader_name: string; pw_version: number };

function sign(data: string) {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error('SESSION_SECRET is not set');
  return crypto.createHmac('sha256', s).update(data).digest('base64url');
}

// The cookie name is part of the signature, so a team cookie can never pass as an admin one.
async function write(name: string, value: object) {
  const data = Buffer.from(JSON.stringify({ ...value, exp: Date.now() + MAX_AGE * 1000 })).toString('base64url');
  (await cookies()).set(name, `${data}.${sign(`${name}:${data}`)}`, {
    httpOnly: true, sameSite: 'lax', secure: !!process.env.VERCEL, path: '/', maxAge: MAX_AGE,
  });
}

async function read<T>(name: string): Promise<T | null> {
  const [data, sig] = ((await cookies()).get(name)?.value ?? '').split('.');
  if (!data || !sig || !safeEqual(sig, sign(`${name}:${data}`))) return null;
  const v = JSON.parse(Buffer.from(data, 'base64url').toString());
  return v.exp > Date.now() ? v : null;
}

export const setTeam = (t: Team) => write(TEAM, { id: t.id, v: t.pw_version });
export const setAdmin = () => write(ADMIN, { admin: true });
export const isAdmin = async () => !!(await read(ADMIN));

/** The logged-in team. A password reset or a deleted team ends the session. */
export async function getTeam(): Promise<Team | null> {
  const s = await read<{ id: number; v: number }>(TEAM);
  if (!s) return null;
  const [t] = await q<Team>('SELECT id, username, name, leader_name, pw_version FROM teams WHERE id = $1 AND pw_version = $2', [s.id, s.v]);
  return t ?? null;
}

export async function clearSessions() {
  const c = await cookies();
  c.delete(TEAM);
  c.delete(ADMIN);
}
