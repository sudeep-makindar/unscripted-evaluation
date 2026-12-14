import { fail, handle } from '@/lib/http';
import { teamView } from '@/lib/rounds';
import { getTeam } from '@/lib/session';

export async function GET() {
  const t = await getTeam();
  return t ? handle(() => teamView(t.id)) : fail('Log in again.', 401);
}
