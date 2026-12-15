import { q } from '@/lib/db';
import { loginPassword, safeEqual } from '@/lib/credentials';
import { fail, handle } from '@/lib/http';
import { setTeam, type Team } from '@/lib/session';

export async function POST(req: Request) {
  const { username, password } = await req.json().catch(() => ({}));
  if (!username || !password) return fail('Enter your username and password.');
  const [t] = await q<Team & { unstop_id: string; custom_password: string | null }>('SELECT * FROM teams WHERE username = $1', [String(username).trim().toUpperCase()]);
  if (!t || !safeEqual(String(password).trim().toLowerCase(), loginPassword(t))) {
    return fail('Wrong username or password. Check the mail sent to your team leader.', 401);
  }
  return handle(() => setTeam(t));
}
