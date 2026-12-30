import { Circle, CircleMarker, MapContainer, Pane, Tooltip } from 'react-leaflet';
import { ClickToPick, DriftLine, MapFit, NightTiles, TILES } from '../ui/MapBits';
import { Icon } from '../ui/Icon';
import { NIGHT } from '../ui/theme';
import type { LatLngBoundsExpression } from 'leaflet';
import type { Friend, Venue, ZoneResult } from './meetup';
import { ACTIVITY_INFO, FRIEND_COLORS } from './meetup';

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
      <NightTiles />
      <MapFit bounds={bounds} maxZoom={14} />
      <ClickToPick onPick={onMapPick} />
      <Pane name="zones" style={{ zIndex: 420 }}>
        {results?.map((r, i) => (
          <Circle key={`${i}-${i === selected}`} center={[r.zone.lat, r.zone.lon]} radius={800}
            eventHandlers={{ click: () => onSelect(i) }}
            className={i === selected ? 'zone on' : 'zone'}
            pathOptions={{ color: i === selected ? '#ffb547' : '#7fa3ad', weight: i === selected ? 2.5 : 1.25, fillColor: i === selected ? '#ffb547' : '#7fa3ad', fillOpacity: i === selected ? 0.22 : 0.1 }}>
            <Tooltip direction="top" permanent={i === selected} className="tip-end">{i + 1}. {r.zone.name}</Tooltip>
          </Circle>
        ))}
      </Pane>
      <Pane name="links" style={{ zIndex: 430 }}>
        {sel && friends.map((f, i) => f && (
          <DriftLine key={`${selected}-${i}`} positions={[[f.place.lat, f.place.lon], [sel.zone.lat, sel.zone.lon]]}
            color={FRIEND_COLORS[i % FRIEND_COLORS.length]} dash="6 9" weight={3} />
        ))}
      </Pane>
      <Pane name="venues" style={{ zIndex: 435 }}>
        {venues.map((v, i) => (
          <CircleMarker key={i} center={[v[1], v[2]]} radius={5} pathOptions={{ color: NIGHT, weight: 2, fillColor: '#ffe0ad', fillOpacity: 1 }}>
            <Tooltip direction="top"><span className="with-icon">{v[3].map((a) => <Icon key={a} name={ACTIVITY_INFO[a].icon} size={13} />)}{v[0]}</span></Tooltip>
          </CircleMarker>
        ))}
      </Pane>
      <Pane name="friends" style={{ zIndex: 440 }}>
        {friends.map((f, i) => f && (
          <CircleMarker key={i} center={[f.place.lat, f.place.lon]} radius={10}
            pathOptions={{ color: NIGHT, weight: 3, fillColor: FRIEND_COLORS[i % FRIEND_COLORS.length], fillOpacity: 1 }}>
            <Tooltip permanent direction="top" className="tip-end">{f.name}</Tooltip>
          </CircleMarker>
        ))}
      </Pane>
    </MapContainer>
  );
}
