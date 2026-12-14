'use client';
import { useEffect, useRef } from 'react';
import { read, type Run, type Timer } from '@/lib/stage';
import SlideView from './SlideView';
import { useStage, useTick } from './useStage';

/** The projector: the slide picked in admin, and nothing else. */
export default function Stage() {
  const { stage, now, problem } = useStage(1000);

  useEffect(() => {
    // Browsers only allow full screen after a click, so when this page is opened on its own, any click or key does it.
    const full = () => { audio(); if (window === window.top && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {}); };
    const key = (e: KeyboardEvent) => { if (e.key !== 'Escape') full(); };
    const lock = () => { if (!document.hidden) navigator.wakeLock?.request('screen').catch(() => {}); };
    lock();
    document.addEventListener('visibilitychange', lock);
    window.addEventListener('click', full);
    window.addEventListener('keydown', key);
    return () => { document.removeEventListener('visibilitychange', lock); window.removeEventListener('click', full); window.removeEventListener('keydown', key); };
  }, []);

  const live = stage?.slides.find((s) => s.id === stage.live.id);
  return (
    <div className="stage">
      {live && stage ? <SlideView key={live.id} slide={live} run={stage.runs[live.id]} now={now} /> : !stage && problem && <p className="none">{problem}</p>}
      {live?.kind === 'timer' && live.timer.sound && <Beeper key={live.id} t={live.timer} run={stage!.runs[live.id]} now={now} />}
    </div>
  );
}

/** Three beeps when the countdown runs out while it is on screen. */
function Beeper({ t, run, now }: { t: Timer; run: Run; now: () => number }) {
  useTick();
  const { done } = read(t, run, now());
  const before = useRef(done);
  useEffect(() => { if (done && !before.current) beep(); before.current = done; }, [done]);
  return null;
}

let ctx: AudioContext | null = null;
function audio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
function beep() {
  const a = audio();
  for (let i = 0; i < 3; i++) {
    const o = a.createOscillator(), g = a.createGain(), at = a.currentTime + i * 0.45;
    o.type = 'square'; o.frequency.value = 880;
    g.gain.setValueAtTime(0.2, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.35);
    o.connect(g).connect(a.destination); o.start(at); o.stop(at + 0.36);
  }
}
