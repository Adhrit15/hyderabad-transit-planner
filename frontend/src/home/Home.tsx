import { useEffect, useState } from 'react';
import { NetworkHero } from './NetworkHero';
import { Icon, type IconName } from '../ui/Icon';
import { reducedMotion, trackPointer, useCountUp } from '../ui/motion';
import type { DataStatus } from '../planner/network';

export type Section = 'plan' | 'meet' | 'lab';

const CARDS: { id: Section; line: 'RED' | 'BLUE' | 'GREEN'; icon: IconName; title: string; line1: string; brief: string; points: string[] }[] = [
  {
    id: 'plan', line: 'RED', icon: 'route', title: 'Plan a trip', line1: 'Any point to any point, every way of getting there.',
    brief: 'Combines city buses, metro, MMTS, autos and cabs, and shows the time and cost of each option side by side.',
    points: ['Fastest, cheapest, least walking', 'Leave now or pick a time'],
  },
  {
    id: 'meet', line: 'BLUE', icon: 'people', title: 'Meet up', line1: 'A fair spot for everyone, with things to do.',
    brief: 'Add where your friends are and what you feel like doing. Get the areas everyone can reach quickly.',
    points: ['Up to 10 friends', 'Movies, food, malls, games and more'],
  },
  {
    id: 'lab', line: 'GREEN', icon: 'graph', title: 'Algorithm lab', line1: 'Watch a route being found, station by station.',
    brief: 'Replay Dijkstra, A* and three more searches on the metro map, and compare how much work each one does.',
    points: ['Play, pause and step through', 'Five algorithms compared'],
  },
];

/** A small drawing per card that comes alive on hover. */
function Glyph({ id }: { id: Section }) {
  if (id === 'plan') return (
    <svg viewBox="0 0 120 40" className="glyph glyph-plan" aria-hidden>
      <path d="M6 30 H36 C48 30 46 10 58 10 H84 C94 10 92 24 102 24 H114" pathLength={1} /><circle cx="6" cy="30" r="4" /><circle cx="58" cy="10" r="4" /><circle cx="114" cy="24" r="4" />
    </svg>
  );
  if (id === 'meet') return (
    <svg viewBox="0 0 120 40" className="glyph glyph-meet" aria-hidden>
      <circle cx="60" cy="20" r="15" className="ring" /><circle cx="14" cy="10" r="4" /><circle cx="24" cy="34" r="4" /><circle cx="106" cy="14" r="4" />
    </svg>
  );
  return (
    <svg viewBox="0 0 120 40" className="glyph glyph-lab" aria-hidden>
      {[[8, 20], [34, 8], [34, 32], [62, 20], [88, 8], [88, 32], [112, 20]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4" style={{ transitionDelay: `${i * 60}ms` }} />)}
      <path d="M8 20 L34 8 L62 20 L88 8 L112 20 M8 20 L34 32 L62 20 L88 32 L112 20" pathLength={1} />
    </svg>
  );
}

export function Home({ onOpen, onPreload, last }: { onOpen: (s: Section) => void; onPreload: (s: Section) => void; last: Section | null }) {
  const [lit, setLit] = useState<Section | null>(null);
  const [status, setStatus] = useState<DataStatus | null>(null);
  useEffect(() => { fetch('./data/status.json').then((r) => (r.ok ? r.json() : null)).then(setStatus).catch(() => undefined); }, []);
  const litLine = CARDS.find((c) => c.id === lit)?.line ?? null;

  return (
    <main className="home" data-line={litLine ?? undefined} onPointerMove={(e) => { if (e.pointerType === 'mouse' && !reducedMotion()) trackPointer(e); }}>
      <div className="home-map"><NetworkHero lit={litLine} /></div>
      <div className="home-copy">
        <h1>Hyderabad, <br />one route at a time.</h1>
        <p>Buses, metro, MMTS, autos and cabs in one place, with data that refreshes every morning.</p>
        {status && <Live status={status} />}
      </div>
      <nav className="home-cards" aria-label="Choose where to start">
        {CARDS.map((c, i) => (
          <button key={c.id} className="home-card" data-line={c.line} data-morph={last === c.id || undefined} style={{ ['--i' as string]: i }}
            onPointerMove={(e) => { if (e.pointerType === 'mouse' && !reducedMotion()) trackPointer(e); }}
            onPointerEnter={() => { setLit(c.id); onPreload(c.id); }} onPointerLeave={() => setLit(null)}
            onFocus={() => { setLit(c.id); onPreload(c.id); }} onBlur={() => setLit(null)}
            onClick={() => onOpen(c.id)}>
            <span className="hc-top"><span className="hc-icon"><Icon name={c.icon} size={20} /></span><Glyph id={c.id} /></span>
            <span className="hc-title">{c.title}<Icon name="arrow" size={20} /></span>
            <span className="hc-line">{c.line1}</span>
            <span className="hc-more"><span>
              <span className="hc-brief">{c.brief}</span>
              <span className="hc-points">{c.points.map((p) => <span key={p}>{p}</span>)}</span>
            </span></span>
          </button>
        ))}
      </nav>
    </main>
  );
}

function Live({ status }: { status: DataStatus }) {
  const stops = useCountUp(status.network.stops), trips = useCountUp(status.network.trips);
  const day = new Date(status.generatedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'Asia/Kolkata' });
  return (
    <p className="home-live"><i className="pulse" aria-hidden /><span><b>{stops.toLocaleString('en-IN')}</b> stops and <b>{trips.toLocaleString('en-IN')}</b> trips, updated {day}</span></p>
  );
}
