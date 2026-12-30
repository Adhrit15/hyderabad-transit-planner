// Meet-up finder: n friends, a few things to do → the best zones to meet.
//
// 1. One ONE-TO-ALL RAPTOR run per friend gives their earliest arrival at every stop in the city.
// 2. Each hangout zone's travel time for a friend = best of
//      transit: arrival at a stop within 800 m of the zone + the walk from that stop,
//      walking (if within 2.5 km), and auto (if the friend allows autos/cabs).
// 3. Score = 45% activity match + 20% hangout-ness (from the pipeline) + 35% travel fairness, where fairness
//    looks mostly at the SLOWEST friend, so one person is never stuck with a 90-minute trip.
import { haversineKm } from '../engine/graph';
import { stopsNear, walkSec, type Network } from './network';
import { INF, raptor } from './raptor';
import { autoFare, roadEstimate } from './fares';
import type { Point } from './plan';
import type { IconName } from '../ui/Icon';

export type Activity = 'movie' | 'food' | 'cafe' | 'dessert' | 'mall' | 'games' | 'nightlife' | 'outdoors' | 'culture';
export type Venue = [string, number, number, Activity[], string[], number];   // name, lat, lon, acts, cuisines, flags
export interface Zone { name: string; anchor: string | null; lat: number; lon: number; hangout: number; venues: number[] }
export interface Hangouts { generatedAt: string; activities: Activity[]; cuisines: string[]; venues: Venue[]; zones: Zone[] }

export const ACTIVITY_INFO: Record<Activity, { label: string; icon: IconName; need: number }> = {
  movie: { label: 'Movie', icon: 'movie', need: 1 },
  food: { label: 'Food', icon: 'food', need: 3 },
  cafe: { label: 'Café', icon: 'cafe', need: 2 },
  dessert: { label: 'Dessert', icon: 'dessert', need: 1 },
  mall: { label: 'Mall & shopping', icon: 'mall', need: 1 },
  games: { label: 'Bowling, gaming & arcades', icon: 'games', need: 1 },
  nightlife: { label: 'Drinks & nightlife', icon: 'nightlife', need: 2 },
  outdoors: { label: 'Parks & outdoors', icon: 'outdoors', need: 1 },
  culture: { label: 'Museums & culture', icon: 'culture', need: 1 },
};
export const CUISINE_LABEL: Record<string, string> = {
  biryani: 'Biryani & Hyderabadi', south_indian: 'South Indian', north_indian: 'North Indian', chinese: 'Chinese & Asian',
  pizza_italian: 'Pizza & Italian', burgers_fast_food: 'Burgers & fast food', arabian_kebab: 'Mandi, kebab & grills',
  continental: 'Continental & Mexican', seafood: 'Seafood', street_food: 'Chaat, chai & street food',
};

export const FRIEND_COLORS = ['#5cb8ff', '#ff7ab8', '#3fe0a0', '#ffb547', '#b99bff', '#4fe3e8', '#ff7f6b', '#b6e04f', '#e592ff', '#f5e06a'];

export interface Friend { name: string; place: Point; allowRoad: boolean }
export interface FriendTrip { minutes: number; mode: 'walk' | 'transit' | 'auto'; cost?: { min: number; max: number } }
export interface ActivityHit { activity: Activity; count: number; exact: number; satisfied: number; venues: Venue[]; viaMall?: boolean; cuisineUnknown?: number }
export interface ZoneResult {
  zone: Zone; score: number; match: number; travel: number; trips: FriendTrip[];
  maxMin: number; meanMin: number; hits: ActivityHit[]; missing: Activity[]; tags: string[];
}

export async function loadHangouts(base = './data/'): Promise<Hangouts | null> {
  try { const r = await fetch(`${base}hangouts.json`); return r.ok ? await r.json() : null; } catch { return null; }
}

const WALK_MAX_KM = 2.5, ZONE_STOP_KM = 0.8, AUTO_WAIT_SEC = 180;

/** Earliest arrival (seconds after midnight) at every stop for one friend, using walk access + transit. */
export function arrivalField(net: Network, origin: Point, departSec: number, dayBit: number): Int32Array {
  let near = stopsNear(net, origin.lat, origin.lon, 1.2);
  if (near.length < 3) near = stopsNear(net, origin.lat, origin.lon, 3).slice(0, 5);
  const sources = near.map((x) => ({ stop: x.stop, sec: walkSec(net, x.km), tag: 0 }));
  return raptor(net, { departSec, dayBit, sources, targets: [], maxRounds: 4 }).best;
}

export function tripTo(net: Network, friend: Friend, field: Int32Array, zone: Zone, zoneStops: { stop: number; km: number }[], departSec: number): FriendTrip {
  const options: FriendTrip[] = [];
  const straight = haversineKm({ lat: friend.place.lat, lng: friend.place.lon }, { lat: zone.lat, lng: zone.lon });
  if (straight <= WALK_MAX_KM) options.push({ minutes: walkSec(net, straight) / 60, mode: 'walk' });
  let bestArr = INF;
  for (const { stop, km } of zoneStops) {
    if (field[stop] === INF) continue;
    bestArr = Math.min(bestArr, field[stop] + walkSec(net, km));
  }
  if (bestArr < INF) options.push({ minutes: (bestArr - departSec) / 60, mode: 'transit' });
  if (friend.allowRoad || !options.length) {
    const road = roadEstimate(straight, departSec, net.traffic);
    const f = autoFare(road.km, departSec, net.fares.auto);
    options.push({ minutes: (AUTO_WAIT_SEC + road.sec) / 60, mode: 'auto', cost: { min: f.meter, max: f.max } });
  }
  return options.reduce((a, b) => (b.minutes < a.minutes ? b : a));
}

/** How well a zone covers the chosen activities, with the venues that match. */
export function activityHits(h: Hangouts, zone: Zone, acts: Activity[], cuisines: string[]): ActivityHit[] {
  const members = zone.venues.map((i) => h.venues[i]);
  return acts.map((a) => {
    const info = ACTIVITY_INFO[a];
    let list = members.filter((v) => v[3].includes(a));
    let count = list.length, cuisineUnknown = 0, exactCount = list.length;
    const isExact = (v: Venue) => a !== 'food' || !cuisines.length || v[4].some((c) => cuisines.includes(c));
    if (a === 'food' && cuisines.length) {
      const exact = list.filter(isExact);
      exactCount = exact.length;
      cuisineUnknown = list.filter((v) => !v[4].length).length;
      list = [...exact, ...list.filter((v) => !v[4].length)];
      count = exact.length + 0.3 * cuisineUnknown;            // untagged restaurants might serve it
    }
    let satisfied = Math.min(1, count / info.need), viaMall = false;
    // Restaurants that don't list a cuisine can't fully satisfy "I want biryani": without one confirmed match, cap at 60%.
    if (a === 'food' && cuisines.length && exactCount === 0) satisfied = Math.min(0.6, satisfied);
    // Bowling and gaming venues are rarely mapped; most Hyderabad malls have a gaming zone, so a mall is a partial match.
    if (a === 'games' && count === 0) {
      const malls = members.filter((v) => v[3].includes('mall'));
      if (malls.length) { satisfied = 0.5; viaMall = true; list = malls; }
    }
    // Confirmed matches first, then notable venues, then the closest to the zone centre.
    const rank = (v: Venue) => (isExact(v) ? 0 : 100) + (v[5] & 2 ? 0 : 1) + haversineKm({ lat: v[1], lng: v[2] }, { lat: zone.lat, lng: zone.lon });
    return { activity: a, count: Math.round(count * 10) / 10, exact: exactCount, satisfied, venues: uniqueByName([...list].sort((x, y) => rank(x) - rank(y))).slice(0, 5), viaMall, cuisineUnknown };
  });
}

/** Chains have many outlets; list each name once (the best-ranked one). */
function uniqueByName(vs: Venue[]) {
  const seen = new Set<string>();
  return vs.filter((v) => { const k = v[0].toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Travel fairness in 0..1: weighted towards the slowest friend. 10 min or less is perfect; 80+ min is zero. */
export function travelScore(minutes: number[]) {
  const max = Math.max(...minutes), mean = minutes.reduce((a, b) => a + b, 0) / minutes.length;
  return Math.max(0, Math.min(1, 1 - (0.6 * max + 0.4 * mean - 10) / 70));
}

export function scoreZone(match: number, hangout: number, travel: number, missing: number) {
  return (0.45 * match + 0.2 * hangout + 0.35 * travel) * 0.7 ** missing;
}

export interface MeetupRequest { friends: Friend[]; activities: Activity[]; cuisines: string[]; departSec: number; dayBit: number }

/**
 * Ranks every zone. `onProgress` is called after each friend's RAPTOR run, and the function yields to the
 * browser between runs so the page stays responsive.
 */
export async function findMeetups(net: Network, h: Hangouts, req: MeetupRequest, onProgress?: (done: number, total: number) => void, top = 6): Promise<ZoneResult[]> {
  const fields: Int32Array[] = [];
  for (const f of req.friends) {
    fields.push(arrivalField(net, f.place, req.departSec, req.dayBit));
    onProgress?.(fields.length, req.friends.length);
    await new Promise((r) => setTimeout(r, 0));
  }
  const results: ZoneResult[] = h.zones.map((zone) => {
    const zoneStops = stopsNear(net, zone.lat, zone.lon, ZONE_STOP_KM);
    const trips = req.friends.map((f, i) => tripTo(net, f, fields[i], zone, zoneStops, req.departSec));
    const minutes = trips.map((t) => t.minutes);
    const hits = req.activities.length ? activityHits(h, zone, req.activities, req.cuisines) : [];
    const match = hits.length ? hits.reduce((a, x) => a + x.satisfied, 0) / hits.length : zone.hangout;
    const missing = hits.filter((x) => x.satisfied === 0).map((x) => x.activity);
    const travel = travelScore(minutes);
    return {
      zone, trips, hits, missing, match, travel,
      maxMin: Math.max(...minutes), meanMin: minutes.reduce((a, b) => a + b, 0) / minutes.length,
      score: scoreZone(match, zone.hangout, travel, missing.length), tags: [],
    };
  });
  results.sort((a, b) => b.score - a.score);
  const shown = results.slice(0, top);
  if (shown[0]) shown[0].tags.push('Best overall');
  const fairest = shown.filter((r) => !r.missing.length).sort((a, b) => a.maxMin - b.maxMin)[0];
  if (fairest && fairest !== shown[0]) fairest.tags.push('Shortest longest trip');
  const most = [...shown].sort((a, b) => b.match + b.zone.hangout - (a.match + a.zone.hangout))[0];
  if (most && most !== shown[0]) most.tags.push('Most to do');
  return shown;
}

// ---- shareable links: #meet&f=Name~lat~lon~r|…&a=food,movie&c=biryani ------------------------
export function encodeMeetup(friends: (Friend & { label?: string })[], acts: Activity[], cuisines: string[]) {
  const f = friends.map((x) => [x.name, x.place.lat.toFixed(5), x.place.lon.toFixed(5), x.allowRoad ? 'r' : 't', x.place.name]
    .map((s) => encodeURIComponent(String(s)).replace(/~/g, '%7E')).join('~')).join('|');
  // activities and cuisines are plain ids, so they need no escaping
  return `#meet&f=${f}&a=${acts.join(',')}&c=${cuisines.join(',')}`;
}

export function decodeMeetup(hash: string): { friends: Friend[]; activities: Activity[]; cuisines: string[] } | null {
  // Parse by hand: URLSearchParams would decode %7C/%7E before we split on | and ~, breaking names that contain them.
  const raw = new Map(hash.replace(/^#meet[&?]?/, '').split('&').map((kv) => [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)]));
  const p = { get: (k: string) => raw.get(k) ?? null };
  const f = p.get('f');
  if (!f) return null;
  const friends = f.split('|').map((s) => s.split('~').map(decodeURIComponent)).filter((x) => x.length >= 4 && Number.isFinite(+x[1]) && Number.isFinite(+x[2]))
    .map(([name, lat, lon, r, place]) => ({ name, allowRoad: r === 'r', place: { lat: +lat, lon: +lon, name: place || name } }));
  const activities = (p.get('a') ?? '').split(',').filter((a): a is Activity => a in ACTIVITY_INFO);
  const cuisines = (p.get('c') ?? '').split(',').filter((c) => c in CUISINE_LABEL);
  return { friends, activities, cuisines };
}
