import { fail, handle } from '@/lib/http';
import { chooseOffline } from '@/lib/rounds';
import { getTeam } from '@/lib/session';

export async function POST(req: Request) {
  const t = await getTeam();
  if (!t) return fail('Log in again.', 401);
  const { roundId } = await req.json().catch(() => ({}));
  return handle(() => chooseOffline(t.id, Number(roundId)));
}
