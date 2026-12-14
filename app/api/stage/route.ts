import { q } from '@/lib/db';
import { fail, handle } from '@/lib/http';
import { isAdmin } from '@/lib/session';
import { cleanPatch, STARTER, type Patch } from '@/lib/stage';

export type StageReply = { now: number; doc: Patch };

async function query(text: string, params?: unknown[]) {
  return (await q<{ data: Patch }>(text, params))[0]?.data;
}

/** The saved deck, or the starter deck the first time. */
async function load(): Promise<Patch> {
  const doc = await query('SELECT data FROM stage');
  if (doc?.order) return doc;
  await q("INSERT INTO stage (id, data) VALUES (1, $1::jsonb) ON CONFLICT (id) DO UPDATE SET data = EXCLUDED.data WHERE stage.data->'order' IS NULL", [JSON.stringify(STARTER)]);
  return (await query('SELECT data FROM stage'))!;
}

export async function GET() {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  return handle(async (): Promise<StageReply> => ({ now: Date.now(), doc: await load() }));
}

/** Replaces only the parts sent, so two people can change different things at once. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return fail('Log in again.', 401);
  const patch = cleanPatch(await req.json().catch(() => null));
  return handle(async (): Promise<StageReply> => {
    await load();
    const gone = Object.keys(patch).filter((k) => patch[k] === null);
    const doc = await query('UPDATE stage SET data = (data || $1::jsonb) - $2::text[] RETURNING data', [JSON.stringify(patch), gone]);
    return { now: Date.now(), doc: doc! };
  });
}
