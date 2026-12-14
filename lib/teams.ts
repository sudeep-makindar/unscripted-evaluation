import { q, tx } from './db.ts';
import { username } from './credentials.ts';
import { getEvent } from './settings.ts';
import type { TeamInput } from './csv.ts';

/** Adds new teams and refreshes existing ones. Usernames, passwords and bookings are kept. */
export async function importTeams(teams: TeamInput[]) {
  const existing = await q<{ unstop_id: string; username: string }>('SELECT unstop_id, username FROM teams');
  const { prefix } = await getEvent();
  const known = new Set(existing.map((t) => t.unstop_id));
  let next = Math.max(0, ...existing.map((t) => Number(t.username.split('-').pop()))) + 1;
  await tx(teams.map((t) => {
    const detail = [t.unstopId, t.name, t.leader.name, t.leader.email, JSON.stringify(t.members)];
    return known.has(t.unstopId)
      ? { text: 'UPDATE teams SET name = $2, leader_name = $3, leader_email = $4, members = $5::jsonb WHERE unstop_id = $1', params: detail }
      : { text: 'INSERT INTO teams (unstop_id, name, leader_name, leader_email, members, username) VALUES ($1, $2, $3, $4, $5::jsonb, $6)', params: [...detail, username(prefix, next++)] };
  }));
  const added = teams.filter((t) => !known.has(t.unstopId)).length;
  return { added, updated: teams.length - added };
}
