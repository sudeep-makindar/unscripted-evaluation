import { q } from '@/lib/db';
import { loginPassword } from '@/lib/credentials';
import { toCsv, type Member } from '@/lib/csv';
import { fail } from '@/lib/http';
import { isAdmin } from '@/lib/session';

type Row = { unstop_id: string; username: string; name: string; leader_name: string; leader_email: string; members: Member[]; pw_version: number; custom_password: string | null };

/** The mailing sheet: one row per team. */
export async function GET(req: Request) {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  const teams = await q<Row>('SELECT * FROM teams ORDER BY username');
  const url = new URL(req.url).origin;
  const csv = toCsv([
    ['Unstop Team ID', 'Team Name', 'Team Leader', 'Leader Email', 'Members', 'Member Emails', 'Username', 'Password', 'Login Link'],
    ...teams.map((t) => [
      t.unstop_id, t.name, t.leader_name, t.leader_email, t.members.map((m) => m.name).join('; '),
      t.members.map((m) => m.email).filter(Boolean).join('; '), t.username, loginPassword(t), url,
    ]),
  ]);
  return new Response(csv, { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="team-credentials.csv"' } });
}
