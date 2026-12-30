import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { CircleMarker, MapContainer, Pane, Polyline, Popup, Tooltip } from 'react-leaflet';
import { LitLine, MapFit, NightTiles, TILES } from '../ui/MapBits';
import { END, NIGHT, SEARCH_COLOR, START, lineColor } from '../ui/theme';
import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet';
import type { LegDto, LineDto, StationDto } from '../engine/types';
import type { TraceState } from './useTracePlayer';

interface Props {
  lines: LineDto[];
  stations: StationDto[];
  from: string;
  to: string;
  legs: LegDto[] | null;
  trace: TraceState | null;
  showRoute: boolean;
  onPick: (role: 'from' | 'to', id: string) => void;
}

const LINE_STYLE = (id: string, color: string, dim: boolean) => ({ color: lineColor(id, color), weight: 5, opacity: dim ? 0.3 : 0.9, lineCap: 'round' as const, lineJoin: 'round' as const });

/** Memoised: the search replay re-renders the map many times a second, but only a few stations change each time. */
const LinePath = memo(function LinePath({ id, color, points, dim }: { id: string; color: string; points: [number, number][]; dim: boolean }) {
  return <Polyline positions={points} pathOptions={LINE_STYLE(id, color, dim)} />;
});
const TreeEdge = memo(function TreeEdge({ a, b, c, d }: { a: number; b: number; c: number; d: number }) {
  return <Polyline positions={[[a, b], [c, d]]} className="grow" interactive={false} pathOptions={{ color: SEARCH_COLOR.settled, weight: 4, opacity: 0.9, lineCap: 'round' }} />;
});
const StationMarker = memo(function StationMarker({ s, lines, isEnd, fill, stroke, radius, weight, opacity, onPick }: {
  s: StationDto; lines: LineDto[]; isEnd: boolean; fill: string; stroke: string; radius: number; weight: number; opacity: number; onPick: Props['onPick'];
}) {
  return (
    <CircleMarker center={[s.lat, s.lng]} radius={radius} pathOptions={{ color: stroke, fillColor: fill, fillOpacity: 1, weight, opacity }}>
      <Tooltip direction="top" offset={[0, -6]} permanent={isEnd} className={isEnd ? 'tip-end' : ''}>
        {s.name}{s.interchange ? ' (interchange)' : ''}
      </Tooltip>
      <Popup>
        <div className="popup">
          <strong>{s.name}</strong>
          <div className="popup-lines">
            {s.lines.map((l) => { const ln = lines.find((x) => x.id === l)!; return <span key={l} style={{ background: lineColor(ln.id, ln.color) }}>{ln.name}</span>; })}
          </div>
          <div className="popup-actions">
            <button onClick={() => onPick('from', s.id)}>Start here</button>
            <button onClick={() => onPick('to', s.id)}>Go here</button>
          </div>
        </div>
      </Popup>
    </CircleMarker>
  );
});

export function MetroMap({ lines, stations, from, to, legs, trace, showRoute, onPick }: Props) {
  const byId = useMemo(() => new Map(stations.map((s) => [s.id, s])), [stations]);
  const pos = (id: string): LatLngExpression => { const s = byId.get(id)!; return [s.lat, s.lng]; };

  // Each line's polyline: its stations sorted by their position on that line.
  const linePaths = useMemo(() => lines.map((l) => ({
    line: l,
    points: stations.filter((s) => s.order[l.id] != null)
      .sort((a, b) => a.order[l.id] - b.order[l.id])
      .map((s) => [s.lat, s.lng] as [number, number]),
  })), [lines, stations]);

  const routeIds = useMemo(() => new Set(legs?.flatMap((l) => l.stations.map((s) => s.id)) ?? []), [legs]);
  const allBounds = useMemo<LatLngBoundsExpression | null>(
    () => (stations.length ? stations.map((s) => [s.lat, s.lng] as [number, number]) : null), [stations]);
  const routeBounds = useMemo<LatLngBoundsExpression | null>(
    () => (legs && legs.length ? legs.flatMap((l) => l.stations.map((s) => pos(s.id) as [number, number])) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [legs]);

  // A stable handler, so memoised markers don't re-render when the parent passes a new function.
  const latest = useRef(onPick);
  useEffect(() => { latest.current = onPick; });
  const pick = useCallback<Props['onPick']>((role, id) => latest.current(role, id), []);

  const dimLines = (showRoute && !!legs?.length) || !!trace;

  return (
    <MapContainer center={[17.42, 78.47]} zoom={12} className={TILES ? 'map' : 'map schematic'} zoomControl={false} preferCanvas={false}>
      <NightTiles />
      <MapFit bounds={routeBounds ?? allBounds} maxZoom={14} />

      <Pane name="lines" style={{ zIndex: 410 }}>
        {linePaths.map(({ line, points }) => (
          <LinePath key={line.id} id={line.id} color={line.color} points={points} dim={dimLines} />
        ))}
      </Pane>

      {trace && (
        <Pane name="search" style={{ zIndex: 420 }}>
          {trace.treeEdges.map(([a, b], i) => { const p = byId.get(a)!, q = byId.get(b)!; return <TreeEdge key={i} a={p.lat} b={p.lng} c={q.lat} d={q.lng} />; })}
        </Pane>
      )}

      {showRoute && legs && (
        <Pane name="route" style={{ zIndex: 430 }}>
          {legs.map((leg, i) => (
            <LitLine key={`${from}-${to}-${i}-${leg.line}-${leg.stations.length}`} positions={leg.stations.map((s) => pos(s.id))} color={lineColor(leg.line, leg.color)} delay={i * 320} />
          ))}
        </Pane>
      )}

      <Pane name="stations" style={{ zIndex: 440 }}>
        {stations.map((s) => {
          const isEnd = s.id === from || s.id === to;
          const settled = trace?.settledStations.has(s.id);
          const frontier = trace?.frontierStations.has(s.id);
          const current = trace?.current === s.id;
          const onRoute = showRoute && routeIds.has(s.id);
          const own = lineColor(s.lines[0]);
          let fill: string = NIGHT, stroke = s.interchange ? '#ffffff' : own, radius = s.interchange ? 6.5 : 4.5, weight = 2.5;
          if (onRoute) { radius += 1; }
          if (frontier) { fill = SEARCH_COLOR.frontier; stroke = NIGHT; radius = 7; weight = 3; }
          if (settled) { fill = SEARCH_COLOR.settled; stroke = NIGHT; radius = 6.5; }
          if (current) { fill = SEARCH_COLOR.current; stroke = SEARCH_COLOR.settled; radius = 9; weight = 4; }
          if (isEnd) { fill = s.id === from ? START : END; stroke = NIGHT; radius = 10; weight = 3.5; }
          return (
            <StationMarker key={s.id} s={s} lines={lines} isEnd={isEnd} fill={fill} stroke={stroke} radius={radius} weight={weight} onPick={pick}
              opacity={!dimLines || onRoute || isEnd || settled || frontier || s.interchange ? 1 : 0.55} />
          );
        })}
      </Pane>
    </MapContainer>
  );
}
