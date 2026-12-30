import { CircleMarker, MapContainer, Pane, Tooltip } from 'react-leaflet';
import { ClickToPick, DriftLine, LitLine, MapFit, NightTiles, TILES } from '../ui/MapBits';
import { END, NIGHT, START } from '../ui/theme';
import type { LatLngBoundsExpression, LatLngExpression } from 'leaflet';
import type { Journey } from './plan';
import type { Place } from './places';

export function PlannerMap({ from, to, journey, onMapPick, picking }: {
  from: Place | null; to: Place | null; journey: Journey | null;
  onMapPick: ((lat: number, lon: number) => void) | null; picking: boolean;
}) {
  const pts: [number, number][] = [];
  if (journey) for (const l of journey.legs) { pts.push([l.from.lat, l.from.lon]); for (const s of l.stops ?? []) pts.push([s.lat, s.lon]); pts.push([l.to.lat, l.to.lon]); }
  else { if (from) pts.push([from.lat, from.lon]); if (to) pts.push([to.lat, to.lon]); }
  const bounds = pts.length >= 2 ? (pts as LatLngBoundsExpression) : null;

  return (
    <MapContainer center={[17.405, 78.47]} zoom={12} className={`map ${TILES ? '' : 'schematic'} ${picking ? 'picking' : ''}`} zoomControl={false}>
      <NightTiles />
      <MapFit bounds={bounds} />
      <ClickToPick onPick={onMapPick} />
      <Pane name="journey" style={{ zIndex: 430 }}>
        {journey?.legs.map((l, i) => {
          const line: LatLngExpression[] = l.stops?.length ? l.stops.map((s) => [s.lat, s.lon]) : [[l.from.lat, l.from.lon], [l.to.lat, l.to.lon]];
          const transit = l.kind === 'bus' || l.kind === 'metro' || l.kind === 'mmts';
          return (
            <span key={`${journey.id}-${journey.departSec}-${i}`}>
              {transit
                ? <LitLine positions={line} color={l.color ?? '#fff'} delay={i * 320} />
                : <DriftLine positions={line} color={l.color ?? '#a9bcc0'} dash={l.kind === 'walk' ? '1 9' : '10 9'} />}
              {transit && l.stops?.map((s, k) => (
                <CircleMarker key={k} center={[s.lat, s.lon]} radius={k === 0 || k === l.stops!.length - 1 ? 5 : 2.5}
                  pathOptions={{ color: l.color, fillColor: NIGHT, fillOpacity: 1, weight: 2 }}>
                  <Tooltip direction="top">{s.name}</Tooltip>
                </CircleMarker>
              ))}
            </span>
          );
        })}
      </Pane>
      <Pane name="ends" style={{ zIndex: 440 }}>
        {from && <CircleMarker center={[from.lat, from.lon]} radius={10} className="beacon" pathOptions={{ color: NIGHT, weight: 3, fillColor: START, fillOpacity: 1 }}><Tooltip permanent direction="top" className="tip-end">{from.name}</Tooltip></CircleMarker>}
        {to && <CircleMarker center={[to.lat, to.lon]} radius={10} className="beacon" pathOptions={{ color: NIGHT, weight: 3, fillColor: END, fillOpacity: 1 }}><Tooltip permanent direction="top" className="tip-end">{to.name}</Tooltip></CircleMarker>}
      </Pane>
    </MapContainer>
  );
}
