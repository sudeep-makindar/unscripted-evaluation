'use client';
/* eslint-disable @next/next/no-img-element */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { face, LOGOS, ORGANISERS, PER_PAGE, read, SPONSORS, type Logo, type QrSlide, type Run, type Slide, type TemplateSlide, type TimerSlide } from '@/lib/stage';
import { clock } from '@/lib/time';
import Qr from './Qr';
import { useTick } from './useStage';

const W = 1600, H = 900, MID = W / 2;
const IDLE: Run = { startedAt: null, elapsed: 0 };
type Props = { slide: Slide; run?: Run; now: () => number; still?: boolean };

/** One slide, drawn on a 1600 x 900 canvas and scaled to fit its box. `still` is for small previews. */
export default function SlideView({ slide: s, run = IDLE, now, still = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useLayoutEffect(() => {
    const el = box.current!;
    const fit = () => setScale(Math.min(el.clientWidth / W, el.clientHeight / H));
    fit();
    const o = new ResizeObserver(fit);
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <div className={`slide${still ? ' still' : ''}`} ref={box}>
      <div className="canvas" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
        <div className="paper" />
        {s.kind === 'timer' ? <Clock s={s} run={run} now={now} />
          : s.kind === 'qr' ? <Codes s={s} still={still} />
          : s.layout === 'photo' ? <Photo s={s} /> : <Logos s={s} />}
      </div>
      {s.kind === 'template' && s.layout === 'photo' && s.photo && s.fill && !s.name && !s.role && <div className="photo fill"><img src={`/api/photo?id=${s.photo}`} alt="Speaker" /></div>}
    </div>
  );
}

const Wordmark = ({ width }: { width: number }) => <img className="wm" src="/brand/stage/wordmark.png" alt="Unscripted" style={{ width }} />;

/** A line of logos, made smaller when there are too many to fit. */
function Row({ logos, unit, gap, y }: { logos: Logo[]; unit: number; gap: number; y: number }) {
  const wide = logos.reduce((w, l) => w + unit * LOGOS[l][2] * LOGOS[l][3] + gap, -gap), k = Math.min(1, 1440 / wide);
  return (
    <div className="logorow" style={{ top: y, gap: gap * k }}>
      {logos.map((l) => <img key={l} src={`/brand/stage/${LOGOS[l][1]}`} alt={LOGOS[l][0]} style={{ height: unit * k * LOGOS[l][3] }} />)}
    </div>
  );
}

const BEAT = 'q11,-16 22,0 h14 l8,14 l13,-106 l13,142 l10,-50 h52 q10,-24 26,0 h52 ';
const LEFT = `M-1702,0 ${BEAT.repeat(8)}h22`, RIGHT = `M0,0 h40 ${BEAT.repeat(8)}`;

/** The WhatsApp banner. With sponsors picked, everything moves up to make room for them. */
function Logos({ s }: { s: TemplateSlide }) {
  const top = ORGANISERS.filter((l) => s.logos.includes(l)), sponsors = SPONSORS.filter((l) => s.logos.includes(l));
  const many = sponsors.length > 3, tight = sponsors.length > 0;
  const beat = !tight ? 680 : many ? 490 : 540;
  const gap = s.heading ? (s.heading.length * 60 * 0.62) / 2 + 52 : 0;
  return (
    <>
      <Row logos={top} unit={(tight ? 72 : 84) * (s.mark ? 1 : 1.5)} gap={tight ? 72 : 84} y={(tight ? 80 : 108) + (s.mark ? 0 : tight ? 130 : 210)} />
      {s.mark && <div className="mark" style={{ top: tight ? (many ? 160 : 180) : 208, width: tight ? 720 : 1000 }}><Wordmark width={tight ? 720 : 1000} /><p style={{ fontSize: tight ? 25 : 35 }}>NOTHING IS SCRIPTED.</p></div>}
      <div className="pulse" style={{ top: beat }}>
        <svg width={W} height={1} aria-hidden="true">{[LEFT, RIGHT].map((d, i) => (
          <g key={i} transform={`translate(${MID + (i ? gap : -gap)} 0)`}><path pathLength={1} d={d} />{s.heading && <circle r={6} />}</g>
        ))}</svg>
        <h2>{s.heading}</h2>
      </div>
      {many ? <><Row logos={sponsors.slice(0, 3)} unit={92} gap={110} y={650} /><Row logos={sponsors.slice(3)} unit={92} gap={110} y={765} /></>
        : tight ? <Row logos={sponsors} unit={104} gap={120} y={725} /> : null}
      {s.line && <p className="line" style={{ top: many ? 852 : tight ? 826 : 796, fontSize: many ? 22 : 26 }}>{s.line}</p>}
    </>
  );
}

function Photo({ s }: { s: TemplateSlide }) {
  const img = s.photo && <img src={`/api/photo?id=${s.photo}`} alt={s.name || 'Speaker'} />;
  if (!img) return <p className="none">Add the speaker’s photo</p>;
  if (!s.name && !s.role) return s.fill ? null : <div className="photo alone">{img}</div>;
  return (
    <div className="speaker">
      <div className="photo">{img}</div>
      <div><h2>{s.name}</h2>{s.role && <p>{s.role}</p>}{s.mark && <Wordmark width={300} />}</div>
    </div>
  );
}

function Codes({ s, still }: { s: QrSlide; still: boolean }) {
  const pages = Math.max(1, Math.ceil(s.links.length / PER_PAGE));
  const [page, setPage] = useState(0);
  useEffect(() => {
    if (still || pages < 2) return;
    const t = setInterval(() => setPage((p) => p + 1), 15000);
    return () => clearInterval(t);
  }, [still, pages]);
  const at = page % pages, shown = s.links.slice(at * PER_PAGE, (at + 1) * PER_PAGE), n = shown.length;
  // The codes take all the height the logos leave free.
  const top = 52 + (s.logos.length ? 112 : 0) + (s.mark ? 92 : 0);
  const size = Math.min(H - top - 140, [0, 640, 500, 420, 330][n]);
  return (
    <>
      <Row logos={s.logos} unit={72} gap={72} y={86} />
      {s.mark && <div className="mark" style={{ top: s.logos.length ? 158 : 52 }}><Wordmark width={300} /></div>}
      {n ? <section className="codes" key={at} style={{ top, gap: n === 2 ? 180 : n === 3 ? 100 : 46 }}>{shown.map((l) => {
        const line = l.title && <p style={n === 1 ? { fontSize: Math.min(52, 1440 / (l.title.length * 0.6)), whiteSpace: 'nowrap' } : { WebkitLineClamp: n > 2 ? 4 : 2 }}>{l.title}</p>;
        return <article key={l.id} style={{ width: n === 1 ? 1440 : size }}><div style={{ width: size }}><Qr value={l.url} label={l.title || l.url} /></div>{line}</article>;
      })}</section> : <p className="none">Add a link to make a QR code</p>}
      {pages > 1 && <div className="dots" aria-hidden="true">{Array.from({ length: pages }, (_, i) => <i key={i} className={i === at ? 'on' : ''} />)}</div>}
    </>
  );
}

function Clock({ s, run, now }: { s: TimerSlide; run: Run; now: () => number }) {
  const t = s.timer;
  useTick();
  const r = read(t, run, now()), text = face(t, run, now());
  const [wide, thin] = t.font === 'led' ? [0.62, 0.4] : [0.67, 0.32];
  const chars = [...text], ems = r.over ? chars.length * 0.66 : chars.reduce((a, c) => a + (c === ':' ? thin : wide), 0);
  const px = Math.min(r.over ? 240 : 340, 1400 / ems) * (t.size / 100), color = r.warn || r.done ? t.warnColor : t.color;
  const paused = !r.running && run.elapsed !== 0;
  const foot = [t.note, paused ? 'Paused' : t.endClock && r.endsAt && !r.done ? `Ends at ${clock(r.endsAt)}` : ''].filter(Boolean).join(' · ');
  return (
    <>
      <div className="head">{s.mark && <Wordmark width={250} />}<h2>{t.title}</h2></div>
      <div className={`digits ${t.font}${paused ? ' paused' : ''}`} role="timer" style={{ fontSize: px, color }}>
        {r.over ? text : chars.map((c, i) => <span key={chars.length - i} style={{ width: `${c === ':' ? thin : wide}em` }}>{c}</span>)}
      </div>
      {t.bar && t.mode !== 'up' && <div className="bar" style={{ color: r.warn || r.done ? t.warnColor : t.color }}><i style={{ transform: `scaleX(${1 - r.progress})` }} /></div>}
      <p className="foot">{foot}</p>
      <Row logos={s.logos} unit={62} gap={64} y={836} />
    </>
  );
}
