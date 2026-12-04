// Hangout venues and zones for the meet-up finder.
//
// classifyVenue(tags) → which activities a venue offers (movie, food, cafe, dessert, mall, games, nightlife,
//   outdoors, culture), which cuisines it serves, and how sure we are ("tag" = OSM says so, "name" = inferred
//   from the name, e.g. "… Biryani House" → biryani).
// buildZones(venues, areas) → walkable clusters (≈800 m radius) with a static "hangout-ness" score.

import { haversineKm } from './geo.mjs';

export const ACTIVITIES = ['movie', 'food', 'cafe', 'dessert', 'mall', 'games', 'nightlife', 'outdoors', 'culture'];

/** Cuisine groups offered in the UI, with the OSM cuisine values and name keywords that map to each. */
export const CUISINES = {
  biryani: { tags: ['biryani', 'hyderabadi', 'mughlai'], names: /biryani|biriyani|bawarchi|paradise|shah ghouse|pista house|mehfil|haleem/i },
  south_indian: { tags: ['south_indian', 'regional', 'andhra', 'telugu', 'kerala', 'chettinad', 'udupi'], names: /tiffin|idli|dosa|udupi|andhra|chutneys|meals|minerva|kamat|vantillu|ruchulu/i },
  north_indian: { tags: ['north_indian', 'indian', 'punjabi', 'curry', 'rajasthani', 'thali'], names: /dhaba|punjab|thali|tandoor|rasoi|biryani zone/i },
  chinese: { tags: ['chinese', 'asian', 'thai', 'japanese', 'korean', 'sushi', 'noodle', 'vietnamese', 'indo_chinese'], names: /chinese|china|wok|noodle|dragon|momo|mainland|sushi|thai|korean|asian|pan.?asian/i },
  pizza_italian: { tags: ['pizza', 'italian', 'pasta'], names: /pizza|domino|italian|pasta|trattoria|pizzeria/i },
  burgers_fast_food: { tags: ['burger', 'chicken', 'sandwich', 'american', 'fried_chicken', 'hot_dog'], names: /burger|kfc|mcdonald|subway|wendy|chicken|wings|popeyes/i },
  arabian_kebab: { tags: ['kebab', 'arab', 'arabic', 'lebanese', 'shawarma', 'mandi', 'middle_eastern', 'turkish', 'barbecue', 'grill'], names: /mandi|shawarma|kebab|kabab|arabian|grill|bbq|barbeque/i },
  continental: { tags: ['international', 'european', 'mexican', 'steak_house', 'french', 'mediterranean', 'continental', 'salad'], names: /continental|bistro|grill house|mexican|taco|burrito|european/i },
  seafood: { tags: ['seafood', 'fish', 'fish_and_chips'], names: /sea ?food|fish|prawn/i },
  street_food: { tags: ['chaat', 'street_food', 'juice', 'tea', 'snack'], names: /chaat|pani ?puri|chai|tea|juice|bhandar|sweets|tiffins/i },
};

const ENTERTAINMENT_NAME = /bowling|smaaash|timezone|game ?zone|gaming (cent(er|re)|zone|garage|hub|arena|lounge)|gaming garage|escape (room|game)|mystery rooms|trampoline park|go ?-?karting|gokarting|paintball|laser ?tag|snow ?world|fun ?city|funcity|wonderla|vr (park|zone|arena)|amoeba/i;
const CINEMA_NAME = /\b(pvr|inox|cinepolis|asian cinemas|amb cinemas|prasads|imax|cinemas?|multiplex|theatre)\b/i;
const DESSERT_NAME = /ice ?cream|gelato|dessert|bakery|bakers|cake|sweets|kulfi|waffle|creamstone|naturals|baskin|brownie/i;
// Things whose names match the patterns above but are not venues (Hyderabad "Arcade" = commercial building, etc.)
const NOT_A_VENUE = { building: /apartments|residential|house|commercial/, amenity: /parking|fuel|bank|atm|clinic|hospital|school|college|place_of_worship/ };

export function classifyVenue(t) {
  const name = t.name ?? '';
  const acts = new Set();
  const cuisines = new Set();
  let conf = 'tag';
  const am = t.amenity, le = t.leisure, sh = t.shop, to = t.tourism;

  if (am === 'cinema' || (am === 'theatre' && CINEMA_NAME.test(name))) acts.add('movie');
  if (['restaurant', 'fast_food', 'food_court'].includes(am)) acts.add('food');
  if (am === 'cafe') acts.add('cafe');
  if (am === 'ice_cream') acts.add('dessert');
  if (sh === 'mall' || sh === 'department_store') acts.add('mall');
  if (['bowling_alley', 'amusement_arcade', 'escape_game', 'trampoline_park', 'miniature_golf', 'ice_rink'].includes(le) || sh === 'video_games' && ENTERTAINMENT_NAME.test(name)) acts.add('games');
  if (['bar', 'pub', 'biergarten', 'nightclub'].includes(am)) acts.add('nightlife');
  if (le === 'park' || le === 'water_park' || ['theme_park', 'zoo', 'aquarium'].includes(to)) acts.add('outdoors');
  if (['museum', 'gallery'].includes(to) || am === 'arts_centre' || (am === 'theatre' && !acts.has('movie')) || to === 'attraction') acts.add('culture');

  // Name-based inference (marked as lower confidence). Roads, ordinary shops and buildings that merely carry
  // such a name ("Wonderla Road", a stationery shop called "… Gaming Zone") are not venues.
  const plausibleVenue = !t.highway && !NOT_A_VENUE.building.test(t.building ?? '') && !NOT_A_VENUE.amenity.test(am ?? '')
    && (!sh || ['video_games', 'mall', 'toys', 'games'].includes(sh));
  if (!acts.has('games') && ENTERTAINMENT_NAME.test(name) && plausibleVenue) { acts.add('games'); conf = 'name'; }
  if ((acts.has('food') || acts.has('cafe')) && DESSERT_NAME.test(name)) acts.add('dessert');
  if (acts.has('cafe') || acts.has('food')) {
    const tagged = (t.cuisine ?? '').toLowerCase().split(/[;,]/).map((s) => s.trim()).filter(Boolean);
    for (const [k, c] of Object.entries(CUISINES)) {
      if (tagged.some((x) => c.tags.includes(x))) cuisines.add(k);
      else if (c.names.test(name)) { cuisines.add(k); if (!tagged.length) conf = conf === 'tag' && cuisines.size === 1 ? 'name' : conf; }
    }
    if (tagged.includes('coffee_shop') || tagged.includes('cafe')) acts.add('cafe');
    if (tagged.some((x) => ['ice_cream', 'dessert', 'cake', 'pastry', 'bakery', 'waffle', 'frozen_yogurt'].includes(x))) acts.add('dessert');
  }
  return { acts: [...acts], cuisines: [...cuisines], conf };
}

/** Overpass JSON → [name, lat, lon, acts[], cuisines[], flags] (flags: 1 = name-inferred, 2 = notable (wikidata/brand)) */
export function extractVenues(...overpassResponses) {
  const out = [];
  const seen = new Map();
  for (const resp of overpassResponses) {
    for (const e of resp?.elements ?? []) {
      const t = e.tags ?? {};
      const name = (t['name:en'] || t.name || '').trim();
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      const c = classifyVenue({ ...t, name });
      if (!c.acts.length) continue;
      const key = name.toLowerCase();
      const dup = (seen.get(key) ?? []).find((v) => haversineKm(v[1], v[2], lat, lon) < 0.15);
      if (dup) { for (const a of c.acts) if (!dup[3].includes(a)) dup[3].push(a); continue; }
      const row = [name, Math.round(lat * 1e5) / 1e5, Math.round(lon * 1e5) / 1e5, c.acts, c.cuisines,
        (c.conf === 'name' ? 1 : 0) | (t.wikidata || t.brand || t['brand:wikidata'] ? 2 : 0)];
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push(row);
      out.push(row);
    }
  }
  return out;
}

/** Community-added venues (manual/venues.csv): name,lat,lon,activities (a;b),cuisines (a;b) */
export function venuesFromCsv(rows) {
  return rows.filter((r) => Number.isFinite(+r.lat) && Number.isFinite(+r.lon) && r.name)
    .map((r) => [r.name, +r.lat, +r.lon, (r.activities || '').split(';').map((s) => s.trim()).filter((a) => ACTIVITIES.includes(a)),
      (r.cuisines || '').split(';').map((s) => s.trim()).filter((c) => c in CUISINES), 0])
    .filter((r) => r[3].length);
}

const WEIGHT = { movie: 3, mall: 3, games: 3, culture: 2, outdoors: 1.5, nightlife: 1.5, food: 1, cafe: 1, dessert: 0.7 };
export const ZONE_RADIUS_KM = 0.8;

/**
 * Walkable hangout zones. Every venue proposes itself as a centre; each centre's score is the weighted venue count
 * within 800 m, its activity diversity and the number of notable venues. Then greedy non-maximum suppression keeps
 * the best centres that are at least 1.2 km apart, so zones are distinct places to meet.
 * @param areas [name, lat, lon, placeType] named areas (suburb / neighbourhood / …), used to label zones
 */
export function buildZones(venues, areas, { maxZones = 400, minSpacingKm = 1.2 } = {}) {
  const CELL = 0.008;
  const grid = new Map();
  venues.forEach((v, i) => {
    const k = `${Math.floor(v[1] / CELL)}:${Math.floor(v[2] / CELL)}`;
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(i);
  });
  const near = (lat, lon, r) => {
    const out = [];
    const cy = Math.floor(lat / CELL), cx = Math.floor(lon / CELL), s = Math.ceil(r / 0.85);
    for (let dy = -s; dy <= s; dy++) for (let dx = -s; dx <= s; dx++) {
      for (const i of grid.get(`${cy + dy}:${cx + dx}`) ?? []) if (haversineKm(lat, lon, venues[i][1], venues[i][2]) <= r) out.push(i);
    }
    return out;
  };

  const candidates = venues.map((v) => {
    const members = near(v[1], v[2], ZONE_RADIUS_KM);
    const acts = new Set();
    let weight = 0, notable = 0;
    for (const i of members) { for (const a of venues[i][3]) { acts.add(a); weight += WEIGHT[a] ?? 1; } if (venues[i][5] & 2) notable++; }
    // Centre of mass of the members, so the zone sits where the venues are, not on one venue.
    const lat = members.reduce((s, i) => s + venues[i][1], 0) / members.length;
    const lon = members.reduce((s, i) => s + venues[i][2], 0) / members.length;
    return { lat, lon, weight, diversity: acts.size, notable, n: members.length };
  }).filter((c) => c.n >= 3);

  const maxW = Math.max(1, ...candidates.map((c) => Math.log1p(c.weight)));
  const maxN = Math.max(1, ...candidates.map((c) => Math.log1p(c.notable)));
  for (const c of candidates) {
    c.hangout = 0.5 * (Math.log1p(c.weight) / maxW) + 0.35 * (c.diversity / ACTIVITIES.length) + 0.15 * (Math.log1p(c.notable) / maxN);
  }
  candidates.sort((a, b) => b.hangout - a.hangout);
  const kept = [];
  for (const c of candidates) {
    if (kept.length >= maxZones) break;
    if (kept.some((k) => haversineKm(k.lat, k.lon, c.lat, c.lon) < minSpacingKm)) continue;
    kept.push(c);
  }
  return kept.map((c) => {
    const members = near(c.lat, c.lon, ZONE_RADIUS_KM);
    return {
      ...zoneLabel(c, members, venues, areas),
      lat: Math.round(c.lat * 1e5) / 1e5, lon: Math.round(c.lon * 1e5) / 1e5,
      hangout: Math.round(c.hangout * 1000) / 1000, venues: members,
    };
  });
}

const ANCHOR_ORDER = ['mall', 'movie', 'games', 'culture', 'outdoors'];
/** Label = the nearest well-known area (suburb first), plus the most recognisable venue as an anchor. */
export function zoneLabel(c, members, venues, areas) {
  const nearest = (types, maxKm) => {
    let best = null, d0 = maxKm;
    for (const [name, lat, lon, type] of areas) {
      if (types && !types.includes(type)) continue;
      const d = haversineKm(c.lat, c.lon, lat, lon);
      if (d < d0) { d0 = d; best = name; }
    }
    return best;
  };
  const name = nearest(['suburb', 'town'], 2.5) ?? nearest(null, 2) ?? 'Hangout spot';
  let anchor = null;
  for (const a of ANCHOR_ORDER) {
    const hit = members.map((i) => venues[i]).filter((v) => v[3].includes(a)).sort((x, y) => (y[5] & 2) - (x[5] & 2))[0];
    if (hit) { anchor = hit[0]; break; }
  }
  return { name, anchor };
}
