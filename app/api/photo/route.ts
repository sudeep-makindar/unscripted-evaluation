import { q } from '@/lib/db';
import { fail, handle } from '@/lib/http';
import { UserError } from '@/lib/rounds';
import { isAdmin } from '@/lib/session';
import { LOGO } from '@/lib/settings';
import { newId } from '@/lib/stage';

/** Speaker photos, already shrunk by the browser. A new photo always gets a new id, so it can be cached for good. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  const { image } = await req.json().catch(() => ({}));
  return handle(async () => {
    if (typeof image !== 'string' || !LOGO.test(image)) throw new UserError('Use a JPG, PNG or WebP photo.');
    if (image.length > 4_000_000) throw new UserError('That photo is too large. Use one under 3 MB.');
    const id = newId();
    await q('INSERT INTO photos (id, image) VALUES ($1, $2)', [id, image]);
    return { id };
  });
}

export async function GET(req: Request) {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  const [p] = await q<{ image: string }>('SELECT image FROM photos WHERE id = $1', [new URL(req.url).searchParams.get('id') ?? '']);
  const m = p?.image.match(LOGO);
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(m[2], 'base64')), {
    headers: { 'content-type': m[1], 'cache-control': 'private, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' },
  });
}
