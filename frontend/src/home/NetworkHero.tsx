// The home page's backdrop: the real metro network, drawn from the same station data the lab uses, with trains
// shuttling end to end. Speeds are to scale with the timetable (1 second on screen = 2 minutes on the line).
import { useMemo } from 'react';
import { localEngine } from '../engine/service';
import { lineColor } from '../ui/theme';
import { reducedMotion } from '../ui/motion';

const W = 1000, H = 800, PAD = 60;
const LABELS: Record<string, { text: string; dx: number; dy: number; end?: boolean }> = {
  miyapur: { text: 'Miyapur', dx: 0, dy: -20 },
  'lb-nagar': { text: 'LB Nagar', dx: -18, dy: 14, end: true },
  nagole: { text: 'Nagole', dx: 0, dy: 32 },
  raidurg: { text: 'Raidurg', dx: 0, dy: 32 },
  ameerpet: { text: 'Ameerpet', dx: -18, dy: 32, end: true },
  'parade-ground': { text: 'Parade Ground', dx: 0, dy: -22 },
  'mg-bus-station': { text: 'MGBS', dx: -20, dy: 14, end: true },
};
const MINUTES: Record<string, number> = { RED: 52, BLUE: 47, GREEN: 19 };

/** Catmull-Rom through the stations, as cubic Béziers, so the lines bend like track instead of zig-zagging. */
function smooth(p: [number, number][]) {
  let d = `M${p[0][0].toFixed(1)},${p[0][1].toFixed(1)}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    const n = (v: number) => v.toFixed(1);
    d += `C${n(b[0] + (c[0] - a[0]) / 6)},${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)},${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])},${n(c[1])}`;
  }
  return d;
}

export function NetworkHero({ lit }: { lit: string | null }) {
  const { lines, dots } = useMemo(() => {
    const { lines, stations } = localEngine.stations();
    const lats = stations.map((s) => s.lat), lngs = stations.map((s) => s.lng);
    const [n, s, w, e] = [Math.max(...lats), Math.min(...lats), Math.min(...lngs), Math.max(...lngs)];
    const kx = Math.cos((17.42 * Math.PI) / 180);
    const scale = Math.min((W - 2 * PAD) / ((e - w) * kx), (H - 2 * PAD) / (n - s));
    const xy = (lat: number, lng: number): [number, number] => [
      W / 2 + (lng - (w + e) / 2) * kx * scale, H / 2 - (lat - (n + s) / 2) * scale];
    return {
      lines: lines.map((l) => ({
        id: l.id,
        d: smooth(stations.filter((x) => x.order[l.id]).sort((a, b) => a.order[l.id] - b.order[l.id]).map((x) => xy(x.lat, x.lng))),
      })),
      dots: stations.map((x) => ({ id: x.id, p: xy(x.lat, x.lng), line: x.lines[0], hub: x.interchange })),
    };
  }, []);
  const still = reducedMotion();

  return (
    <svg className={`network ${lit ? 'has-lit' : ''}`} viewBox={`0 0 ${W} ${H}`} aria-hidden>
      {lines.map((l, k) => (
        <g key={l.id} className={`net-line ${lit === l.id ? 'lit' : ''}`} style={{ ['--c' as string]: lineColor(l.id) }}>
          <path d={l.d} className="net-glow" pathLength={1} style={{ animationDelay: `${k * 180}ms` }} />
          <path d={l.d} className="net-track" pathLength={1} style={{ animationDelay: `${k * 180}ms` }} />
          {dots.filter((s) => s.line === l.id && !s.hub).map((s) => <circle key={s.id} cx={s.p[0]} cy={s.p[1]} r={3} className="net-stop" />)}
          {!still && [0, 1, 2].map((t) => {
            const dur = MINUTES[l.id];              // there and back: 2 × minutes ÷ 2 minutes per second
            const move = { path: l.d, dur: `${dur}s`, begin: `${-(t * dur) / 3}s`, repeatCount: 'indefinite', calcMode: 'linear' as const, keyPoints: '0;1;0', keyTimes: '0;0.5;1' };
            return (
              <g key={t} className="net-train">
                <circle r={13} className="net-halo" /><circle r={5} className="net-head" />
                <animateMotion {...move} />
              </g>
            );
          })}
        </g>
      ))}
      {dots.filter((s) => s.hub).map((s) => <circle key={s.id} cx={s.p[0]} cy={s.p[1]} r={8} className="net-hub" />)}
      {dots.filter((s) => LABELS[s.id]).map((s) => {
        const l = LABELS[s.id];
        return <text key={s.id} x={s.p[0] + l.dx} y={s.p[1] + l.dy} textAnchor={l.end ? 'end' : l.dx > 0 ? 'start' : 'middle'} className="net-label">{l.text}</text>;
      })}
    </svg>
  );
}
