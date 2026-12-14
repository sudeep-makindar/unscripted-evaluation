import { safeEqual } from '@/lib/credentials';
import { fail, handle } from '@/lib/http';
import { setAdmin } from '@/lib/session';

export async function POST(req: Request) {
  const { password } = await req.json().catch(() => ({}));
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) return fail('ADMIN_PASSWORD is not set on the server.', 500);
  if (!safeEqual(String(password ?? '').trim(), expected)) return fail('Wrong admin password.', 401);
  return handle(setAdmin);
}
