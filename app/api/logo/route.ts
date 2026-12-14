import { q } from '@/lib/db';
import { LOGO } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  const [s] = await q<{ logo: string }>('SELECT logo FROM settings');
  const m = s?.logo.match(LOGO);
  if (!m) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(m[2], 'base64')), {
    headers: { 'content-type': m[1], 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff' },
  });
}
