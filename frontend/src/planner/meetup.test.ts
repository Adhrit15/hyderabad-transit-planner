import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { decodeNetwork, type Network } from './network';
import { raptor } from './raptor';
import {
  activityHits, decodeMeetup, encodeMeetup, findMeetups, scoreZone, travelScore,
  type Hangouts, type Venue, type Zone,
} from './meetup';

describe('meet-up scoring', () => {
  it('travel score favours the slowest friend being quick', () => {
    expect(travelScore([10, 10, 10])).toBe(1);
    expect(travelScore([80, 80])).toBe(0);
    // same average (40 min), but one friend stuck with 70 min scores lower
    expect(travelScore([40, 40, 40])).toBeGreaterThan(travelScore([10, 40, 70]));
  });

  it('a zone missing a requested activity is penalised', () => {
    expect(scoreZone(0.8, 0.5, 0.8, 0)).toBeGreaterThan(scoreZone(0.8, 0.5, 0.8, 1));
  });

  const v = (name: string, acts: Venue[3], cuisines: string[] = [], flags = 0): Venue => [name, 17.4, 78.4, acts, cuisines, flags];
  const h: Hangouts = {
    generatedAt: '', activities: [], cuisines: [], zones: [],
    venues: [v('PVR', ['movie']), v('Biryani Place', ['food'], ['biryani']), v('Unknown Diner', ['food']),
      v('Pizza Hut', ['food'], ['pizza_italian']), v('Big Mall', ['mall'], [], 2)],
  };
  const zone: Zone = { name: 'Z', anchor: null, lat: 17.4, lon: 78.4, hangout: 0.5, venues: [0, 1, 2, 3, 4] };

  it('counts cuisine matches, gives partial credit to restaurants with unknown cuisine', () => {
    const [food] = activityHits(h, zone, ['food'], ['biryani']);
    expect(food.count).toBe(1.3);                 // 1 exact + 0.3 × 1 unknown
    expect(food.venues[0][0]).toBe('Biryani Place');
    expect(food.cuisineUnknown).toBe(1);
    expect(food.exact).toBe(1);
  });

  it('without one confirmed cuisine match, untagged restaurants cap the match at 60%', () => {
    const many: Hangouts = { ...h, venues: Array.from({ length: 20 }, (_, i) => v('Diner ' + i, ['food'])) };
    const z: Zone = { ...zone, venues: many.venues.map((_, i) => i) };
    const [food] = activityHits(many, z, ['food'], ['biryani']);
    expect(food.exact).toBe(0);
    expect(food.satisfied).toBe(0.6);
  });

  it('treats a mall as a partial match for gaming, and says so', () => {
    const [games] = activityHits(h, zone, ['games'], []);
    expect(games.satisfied).toBe(0.5);
    expect(games.viaMall).toBe(true);
    expect(games.venues[0][0]).toBe('Big Mall');
  });

  it('shareable link round-trips friends, activities and cuisines', () => {
    const friends = [
      { name: 'Asha', allowRoad: true, place: { lat: 17.49655, lon: 78.37303, name: 'Miyapur' } },
      { name: 'Ravi | Teja ~x', allowRoad: false, place: { lat: 17.3616, lon: 78.4747, name: 'Charminar, Old City' } },
    ];
    const back = decodeMeetup(encodeMeetup(friends, ['movie', 'food'], ['biryani']))!;
    expect(back.friends).toEqual(friends.map((f) => ({ ...f, place: { ...f.place, lat: +f.place.lat.toFixed(5), lon: +f.place.lon.toFixed(5) } })));
    expect(back.activities).toEqual(['movie', 'food']);
    expect(back.cuisines).toEqual(['biryani']);
  });
});

const dataDir = new URL('../../public/data/', import.meta.url);
// Needs both files AND at least one zone: a run where every venue source was down produces an empty hangouts.json.
const ready = existsSync(new URL('network.json', dataDir)) && existsSync(new URL('hangouts.json', dataDir))
  && JSON.parse(readFileSync(new URL('hangouts.json', dataDir), 'utf8')).zones?.length > 0;
describe.runIf(ready)('meet-up on the real network', () => {
  const net = ready ? decodeNetwork(JSON.parse(readFileSync(new URL('network.json', dataDir), 'utf8'))) : (null as unknown as Network);
  const h: Hangouts = ready ? JSON.parse(readFileSync(new URL('hangouts.json', dataDir), 'utf8')) : (null as unknown as Hangouts);

  it('one-to-all RAPTOR gives the same arrival as a targeted query', () => {
    const src = [{ stop: 0, sec: 0, tag: 0 }];
    const all = raptor(net, { departSec: 9 * 3600, dayBit: 4, sources: src, targets: [], maxRounds: 4 }).best;
    for (const target of [100, 1000, 3000, 5000]) {
      const one = raptor(net, { departSec: 9 * 3600, dayBit: 4, sources: src, targets: [{ stop: target, sec: 0, tag: 0 }], maxRounds: 4 });
      const best = one.journeys.length ? Math.min(...one.journeys.map((j) => j.arrival)) : 2 ** 31 - 1;
      expect(all[target]).toBe(best);
    }
  });

  it('three friends from Miyapur, Secunderabad and Dilsukhnagar who want a movie and biryani', async () => {
    const friends = [
      { name: 'A', allowRoad: true, place: { lat: 17.4968, lon: 78.3727, name: 'Miyapur' } },
      { name: 'B', allowRoad: false, place: { lat: 17.4337, lon: 78.5016, name: 'Secunderabad' } },
      { name: 'C', allowRoad: true, place: { lat: 17.3689, lon: 78.526, name: 'Dilsukhnagar' } },
    ];
    const t0 = performance.now();
    const res = await findMeetups(net, h, { friends, activities: ['movie', 'food'], cuisines: ['biryani'], departSec: 17 * 3600, dayBit: 1 << 5 });
    const ms = performance.now() - t0;
    console.log(`meet-up search: ${Math.round(ms)} ms`);
    for (const r of res) {
      console.log(`${r.score.toFixed(3)} ${r.zone.name} (around ${r.zone.anchor}) [${r.tags.join(', ')}] max ${Math.round(r.maxMin)} mean ${Math.round(r.meanMin)} | `
        + r.trips.map((t, i) => `${friends[i].place.name}: ${Math.round(t.minutes)}m ${t.mode}`).join(', ')
        + ' | ' + r.hits.map((x) => `${x.activity}:${x.count}${x.viaMall ? '(mall)' : ''} → ${x.venues.slice(0, 2).map((v) => v[0]).join(', ')}`).join(' ; '));
    }
    expect(res.length).toBeGreaterThan(0);
    expect(res[0].missing).toEqual([]);
    expect(res[0].maxMin).toBeLessThan(90);
    expect(ms).toBeLessThan(8000);
  });
});
