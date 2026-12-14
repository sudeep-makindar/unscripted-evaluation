import { UserError } from './rounds';

export const fail = (error: string, status = 400) => Response.json({ error }, { status });

/** Turns a UserError into a message for the screen; anything else is logged and stays private. */
export async function handle(fn: () => Promise<unknown>) {
  try {
    return Response.json((await fn()) ?? { ok: true });
  } catch (e) {
    if (e instanceof UserError) return fail(e.message, 409);
    console.error(e);
    return fail('Something went wrong on our side. Try again.', 500);
  }
}
