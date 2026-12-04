import { useEffect } from 'react';
import { Circle, CircleMarker, MapContainer, Pane, Polyline, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { LatLngBoundsExpression } from 'leaflet';
import type { Friend, Venue, ZoneResult } from './meetup';
import { ACTIVITY_INFO, FRIEND_COLORS } from './meetup';

const TILES = import.meta.env.VITE_TILES !== 'off';

function Fit({ bounds }: { bounds: LatLngBoundsExpression | null }) {
  const map = useMap();
  useEffect(() => { if (bounds) map.flyToBounds(bounds, { padding: [56, 56], duration: 0.6, maxZoom: 15 }); }, [bounds, map]);
  return null;
}

function ClickToPick({ onPick }: { onPick: ((lat: number, lon: number) => void) | null }) {
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

export function MeetupMap({ friends, results, selected, onSelect, onMapPick, picking }: {
  friends: (Friend | null)[]; results: ZoneResult[] | null; selected: number;
  onSelect: (i: number) => void; onMapPick: ((lat: number, lon: number) => void) | null; picking: boolean;
}) {
  const pts: [number, number][] = friends.filter((f): f is Friend => !!f).map((f) => [f.place.lat, f.place.lon]);
  for (const r of results ?? []) pts.push([r.zone.lat, r.zone.lon]);
  const bounds = pts.length >= 2 ? (pts as LatLngBoundsExpression) : null;
  const sel = results?.[selected];
  const venues: Venue[] = sel ? sel.hits.flatMap((h) => h.venues) : [];

  return (
    <MapContainer center={[17.405, 78.47]} zoom={11} className={`map ${TILES ? '' : 'schematic'} ${picking ? 'picking' : ''}`} zoomControl={false}>
      {TILES && <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maxZoom={19} />}
      <Fit bounds={bounds} />
      <ClickToPick onPick={onMapPick} />
      <Pane name="zones" style={{ zIndex: 420 }}>
        {results?.map((r, i) => (
          <Circle key={i} center={[r.zone.lat, r.zone.lon]} radius={800}
            eventHandlers={{ click: () => onSelect(i) }}
            pathOptions={{ color: i === selected ? '#0f172a' : '#64748b', weight: i === selected ? 3 : 1.5, fillColor: i === selected ? '#f59e0b' : '#94a3b8', fillOpacity: i === selected ? 0.25 : 0.12 }}>
            <Tooltip direction="top" permanent={i === selected} className="tip-end">{i + 1}. {r.zone.name}</Tooltip>
          </Circle>
        ))}
      </Pane>
      <Pane name="links" style={{ zIndex: 430 }}>
        {sel && friends.map((f, i) => f && (
          <Polyline key={i} positions={[[f.place.lat, f.place.lon], [sel.zone.lat, sel.zone.lon]]}
            pathOptions={{ color: FRIEND_COLORS[i % FRIEND_COLORS.length], weight: 3, dashArray: '6 8', opacity: 0.9 }} />
        ))}
      </Pane>
      <Pane name="venues" style={{ zIndex: 435 }}>
        {venues.map((v, i) => (
          <CircleMarker key={i} center={[v[1], v[2]]} radius={5} pathOptions={{ color: '#fff', weight: 2, fillColor: '#0f172a', fillOpacity: 1 }}>
            <Tooltip direction="top">{v[3].map((a) => ACTIVITY_INFO[a].icon).join('')} {v[0]}</Tooltip>
          </CircleMarker>
        ))}
      </Pane>
      <Pane name="friends" style={{ zIndex: 440 }}>
        {friends.map((f, i) => f && (
          <CircleMarker key={i} center={[f.place.lat, f.place.lon]} radius={10}
            pathOptions={{ color: '#fff', weight: 3, fillColor: FRIEND_COLORS[i % FRIEND_COLORS.length], fillOpacity: 1 }}>
            <Tooltip permanent direction="top" className="tip-end">{f.name}</Tooltip>
          </CircleMarker>
        ))}
      </Pane>
    </MapContainer>
  );
}
