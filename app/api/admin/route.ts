import { q } from '@/lib/db';
import { readTeams } from '@/lib/csv';
import { fail, handle } from '@/lib/http';
import { adminRounds, saveRound, UserError } from '@/lib/rounds';
import { isAdmin } from '@/lib/session';
import { clearEvent, getEvent, saveEvent } from '@/lib/settings';
import { importTeams } from '@/lib/teams';

export type AdminTeam = { id: number; unstop_id: string; username: string; name: string; leader_name: string; leader_email: string };

export async function GET() {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  return handle(async () => ({
    event: await getEvent(),
    rounds: await adminRounds(),
    teams: await q<AdminTeam>('SELECT id, unstop_id, username, name, leader_name, leader_email FROM teams ORDER BY username'),
  }));
}

export async function POST(req: Request) {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  const b = await req.json().catch(() => ({}));
  return handle(async () => {
    switch (b.action) {
      case 'saveRound': return saveRound(b.round);
      case 'setOpen': return void (await q('UPDATE rounds SET is_open = $2 WHERE id = $1', [Number(b.id), b.open === true]));
      case 'deleteRound': return void (await q('DELETE FROM rounds WHERE id = $1', [Number(b.id)]));
      case 'clearBooking': return void (await q('DELETE FROM bookings WHERE round_id = $1 AND team_id = $2', [Number(b.roundId), Number(b.teamId)]));
      case 'movePanel': {
        const [p] = await q('SELECT 1 FROM panels WHERE id = $1 AND round_id = $2', [Number(b.panelId), Number(b.roundId)]);
        if (!p) throw new UserError('That panel is not in this round.');
        const [taken] = await q('SELECT 1 FROM bookings x JOIN bookings y ON y.slot_at = x.slot_at WHERE x.round_id = $1 AND x.team_id = $2 AND y.panel_id = $3', [Number(b.roundId), Number(b.teamId), Number(b.panelId)]);
        if (taken) throw new UserError('That panel already has a team at this time.');
        return void (await q('UPDATE bookings SET panel_id = $3 WHERE round_id = $1 AND team_id = $2 AND panel_id IS NOT NULL', [Number(b.roundId), Number(b.teamId), Number(b.panelId)]));
      }
      case 'resetPassword': return void (await q('UPDATE teams SET pw_version = pw_version + 1, custom_password = NULL WHERE id = $1', [Number(b.id)]));
      case 'deleteTeam': return void (await q('DELETE FROM teams WHERE id = $1', [Number(b.id)]));
      case 'saveEvent': {
        const problem = await saveEvent(b.event ?? {});
        if (problem) throw new UserError(problem);
        return;
      }
      case 'clearEvent': {
        if (b.confirm !== 'DELETE') throw new UserError('Type DELETE to confirm.');
        return clearEvent();
      }
      case 'importTeams': {
        const { teams, error } = readTeams(String(b.csv ?? ''));
        if (error) throw new UserError(error);
        const chosen = b.vitOnly ? teams.filter((t) => t.vit) : teams;
        if (!chosen.length) throw new UserError('No teams found in that file.');
        return { ...(await importTeams(chosen)), skipped: teams.length - chosen.length };
      }
      default: throw new UserError('Unknown action.');
    }
  });
}
