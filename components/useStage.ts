'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StageReply } from '@/app/api/stage/route';
import { api } from '@/lib/client';
import { readStage, type Patch } from '@/lib/stage';

/**
 * The shared stage, kept in step with the server. Changes show at once here; if the internet drops
 * they are kept and sent again, and the timer carries on from what this screen already knows.
 */
export function useStage(every: number) {
  const [doc, setDoc] = useState<Patch | null>(null);
  const [problem, setProblem] = useState('');
  const pending = useRef<Patch>({});
  const changes = useRef(0);
  const sending = useRef(false);
  const clock = useRef({ offset: 0, trip: Infinity });

  /** Server time, so every screen shows the same second even if a laptop clock is wrong. */
  const now = useCallback(() => Date.now() + clock.current.offset, []);

  const sync = useCallback(async () => {
    if (sending.current) return;
    sending.current = true;
    const patch = pending.current, change = changes.current, sent = Date.now();
    const saving = Object.keys(patch).length > 0;
    const r = await api<StageReply>('/api/stage', saving ? 'POST' : 'GET', saving ? patch : undefined);
    sending.current = false;
    if (r.data) {
      const trip = Date.now() - sent;
      if (trip < clock.current.trip * 1.5) clock.current = { offset: r.data.now - (sent + trip / 2), trip };
      if (changes.current === change) pending.current = {};
      setDoc({ ...r.data.doc, ...pending.current });
      setProblem('');
    } else setProblem(r.status === 401 ? 'You are logged out. Reload this page and log in again.' : r.error!);
    if (changes.current !== change) void sync();
  }, []);

  useEffect(() => {
    void sync();
    const t = setInterval(() => void sync(), every);
    return () => clearInterval(t);
  }, [sync, every]);

  const send = useCallback((patch: Patch) => {
    pending.current = { ...pending.current, ...patch };
    changes.current++;
    setDoc((d) => d && { ...d, ...patch });
    void sync();
  }, [sync]);

  const stage = useMemo(() => doc && readStage(doc), [doc]);
  return { stage, send, now, problem };
}

/** Re-renders often enough for a seconds display. */
export function useTick(on = true) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => set((n) => n + 1), 200);
    return () => clearInterval(t);
  }, [on]);
}
