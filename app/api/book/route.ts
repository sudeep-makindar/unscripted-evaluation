import { fail, handle } from '@/lib/http';
import { book } from '@/lib/rounds';
import { getTeam } from '@/lib/session';

export async function POST(req: Request) {
  const t = await getTeam();
  if (!t) return fail('Log in again.', 401);
  const { roundId, slotAt } = await req.json().catch(() => ({}));
  return handle(() => book(t.id, Number(roundId), String(slotAt)));
}
