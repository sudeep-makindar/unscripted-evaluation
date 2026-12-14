// npm run db:setup            creates the tables (safe to repeat)
// npm run db:setup -- --mock  also adds five made-up teams and two rounds for testing
import fs from 'node:fs';
import { q } from '../lib/db.ts';
import { importTeams } from '../lib/teams.ts';
import { teamPassword } from '../lib/credentials.ts';

for (const s of fs.readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '').split(';').map((x) => x.trim()).filter(Boolean)) await q(s);
console.log('Tables ready.');

if (process.argv.includes('--mock')) {
  const names = ['Null Pointers', 'Plot Twist', 'Cold Open', 'Final Cut', 'Off Script'];
  await importTeams(names.map((name, i) => ({
    unstopId: `MOCK000${i + 1}`, name, vit: true,
    leader: { name: `Test Leader ${i + 1}`, email: `leader${i + 1}@example.com` },
    members: [{ name: `Test Member ${i + 1}`, email: `member${i + 1}@example.com` }],
  })));
  const [{ n }] = await q<{ n: number }>('SELECT count(*)::int AS n FROM rounds');
  if (!n) {
    for (const [name, start, end, open] of [['Evaluation Round 1', '15:00', '16:30', true], ['Evaluation Round 2', '17:30', '18:30', false]] as const) {
      const [r] = await q<{ id: number }>('INSERT INTO rounds (name, starts_at, ends_at, slot_minutes, is_open) VALUES ($1, $2, $3, 10, $4) RETURNING id', [name, `2026-12-15T${start}:00+05:30`, `2026-12-15T${end}:00+05:30`, open]);
      for (let i = 0; i < 3; i++) await q('INSERT INTO panels (round_id, name, sort) VALUES ($1, $2, $3)', [r.id, `Panel ${i + 1}`, i]);
    }
  }
  const teams = await q<{ unstop_id: string; username: string; name: string; pw_version: number }>("SELECT * FROM teams WHERE unstop_id LIKE 'MOCK%' ORDER BY username");
  console.table(teams.map((t) => ({ team: t.name, username: t.username, password: teamPassword(t.unstop_id, t.pw_version) })));
}
process.exit(0);
