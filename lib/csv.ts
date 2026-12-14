export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const s = text.replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some(Boolean));
}

/** Team names come from participants, so cells that a spreadsheet would run as a formula are defused. */
const cellOut = (v: string) => `"${(/^[=+\-@\t]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`;
export const toCsv = (rows: string[][]) => '﻿' + rows.map((r) => r.map(cellOut).join(',')).join('\r\n') + '\r\n';

export type Member = { name: string; email: string };
export type TeamInput = { unstopId: string; name: string; leader: Member; members: Member[]; vit: boolean };

/**
 * Reads either layout:
 *   one row per person: Unstop Team ID, Team, Role, Name, Email, VIT?   (final70_verified.csv)
 *   one row per team:   Team ID, Team Name, Team Leader, Leader Email, Members, Member Emails  (the upload template)
 */
export function readTeams(text: string): { teams: TeamInput[]; error?: string } {
  const [head, ...rows] = parseCsv(text);
  if (!head) return { teams: [], error: 'The file is empty.' };
  const keys = head.map((h) => h.toLowerCase().replace(/[^a-z]/g, ''));
  const col = (...names: string[]) => keys.findIndex((k) => names.includes(k));
  const id = col('unstopteamid', 'teamid', 'uniqueid', 'id');
  const team = col('team', 'teamname');
  if (id < 0 || team < 0) return { teams: [], error: 'The CSV needs a "Team ID" column and a "Team Name" column.' };
  const role = col('role'), name = col('name', 'membername'), vit = col('vit');
  const leader = col('teamleader', 'leader', 'leadername', 'teamleadername');
  const email = col('email', 'leaderemail', 'teamleaderemail', 'emailid');
  const members = col('members', 'teammembers'), memberEmails = col('memberemails');

  const out = new Map<string, TeamInput>();
  for (const [i, r] of rows.entries()) {
    const key = r[id], title = r[team];
    if (key === 'EXAMPLE') continue; // the sample row in the template
    if (!key || !title) return { teams: [], error: `Row ${i + 2} has no team ID or team name.` };
    const seen = out.get(key);
    if (seen && seen.name !== title) return { teams: [], error: `Team ID ${key} is used by both "${seen.name}" and "${title}".` };
    const t = seen ?? { unstopId: key, name: title, leader: { name: '', email: '' }, members: [], vit: vit < 0 };
    out.set(key, t);
    if (vit >= 0 && /^(vit|yes|true|y)$/i.test(r[vit] ?? '')) t.vit = true;
    if (role >= 0) {
      const p = { name: r[name] ?? '', email: r[email] ?? '' };
      if (/lead/i.test(r[role])) t.leader = p;
      else t.members.push(p);
    } else {
      if (leader >= 0) t.leader = { name: r[leader] ?? '', email: r[email] ?? '' };
      if (members >= 0) {
        const list = (i: number) => (r[i] ?? '').split(/[;,|]/).map((v) => v.trim());
        const emails = list(memberEmails);
        t.members = list(members).map((name, j) => ({ name, email: emails[j] ?? '' })).filter((m) => m.name);
      }
    }
  }
  return { teams: [...out.values()] };
}
