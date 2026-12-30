// Shared map pieces: night tiles, camera, click-to-pick, and routes that draw themselves and then flow.
import { useEffect } from 'react';
import { Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { LatLngBoundsExpression, LatLngExpression, LeafletEvent, Path } from 'leaflet';

// VITE_TILES=off builds a map with no external tile requests (for sandboxed hosts).
export const TILES = import.meta.env.VITE_TILES !== 'off';

/** OpenStreetMap tiles; index.css turns them into a night map with a filter on the tile pane. */
export function NightTiles() {
  if (!TILES) return null;
  return (
    <TileLayer maxZoom={19} url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
  );
}

/** Flies to `bounds`, keeping them clear of the glass panel that floats over the map's left side. */
export function MapFit({ bounds, maxZoom = 15 }: { bounds: LatLngBoundsExpression | null; maxZoom?: number }) {
  const map = useMap();
  const key = JSON.stringify(bounds);
  useEffect(() => {
    if (!bounds) return;
    const panel = document.querySelector('.panel');
    const wide = window.matchMedia('(min-width: 861px)').matches;
    const left = wide && panel ? panel.getBoundingClientRect().right + 48 : 36;
    map.flyToBounds(bounds, { paddingTopLeft: [left, wide ? 104 : 52], paddingBottomRight: [wide ? 64 : 36, wide ? 64 : 36], duration: 0.9, easeLinearity: 0.2, maxZoom });
    // `key` stands in for `bounds`, which is a new array on every render
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map, maxZoom]);
  return null;
}

export function ClickToPick({ onPick }: { onPick: ((lat: number, lon: number) => void) | null }) {
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

/**
 * A lit route: a wide soft glow, the line itself, and small lights travelling along it in the direction of travel.
 * pathLength=1 makes the draw-in animation independent of zoom level. Give it a `key` per route so it redraws.
 */
export function LitLine({ positions, color, delay = 0, weight = 6 }: { positions: LatLngExpression[]; color: string; delay?: number; weight?: number }) {
  const prepare = (e: LeafletEvent) => {
    const el = (e.target as Path).getElement() as SVGElement | undefined;
    el?.setAttribute('pathLength', '1');
    if (el) el.style.animationDelay = `${delay}ms`;
  };
  const wait = (e: LeafletEvent) => {
    const el = (e.target as Path).getElement() as SVGElement | undefined;
    if (el) el.style.animationDelay = `${delay + 700}ms, 0ms`;
  };
  return (
    <>
      <Polyline positions={positions} className="lit-draw" eventHandlers={{ add: prepare }} noClip smoothFactor={0.5} interactive={false}
        pathOptions={{ color, weight: weight * 3, opacity: 0.2, lineCap: 'round', lineJoin: 'round' }} />
      <Polyline positions={positions} className="lit-draw" eventHandlers={{ add: prepare }} noClip smoothFactor={0.5} interactive={false}
        pathOptions={{ color, weight, opacity: 1, lineCap: 'round', lineJoin: 'round' }} />
      <Polyline positions={positions} className="lit-flow" eventHandlers={{ add: wait }} noClip smoothFactor={0.5} interactive={false}
        pathOptions={{ color: '#ffffff', weight: 2.5, opacity: 0.85, lineCap: 'round', dashArray: '1 22' }} />
    </>
  );
}

/** Walking and road legs: a dashed line that drifts towards the destination. */
export function DriftLine({ positions, color, dash = '2 10', weight = 4 }: { positions: LatLngExpression[]; color: string; dash?: string; weight?: number }) {
  return <Polyline positions={positions} className="drift" interactive={false} pathOptions={{ color, weight, opacity: 0.95, dashArray: dash, lineCap: 'round' }} />;
}
