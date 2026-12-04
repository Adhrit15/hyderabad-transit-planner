import { useEffect, useMemo, useState } from 'react';
import { sharedNetwork, type Landmark, type Network } from './network';
import { buildPlaceIndex, type Place } from './places';
import { PlaceInput } from './PlaceInput';
import { MeetupMap } from './MeetupMap';
import {
  ACTIVITY_INFO, CUISINE_LABEL, FRIEND_COLORS, decodeMeetup, encodeMeetup, findMeetups, loadHangouts,
  type Activity, type Friend, type Hangouts, type ZoneResult,
} from './meetup';
import { istNow } from './plan';
import { fmtDur } from './format';

interface Row { id: number; name: string; place: Place | null; allowRoad: boolean }
let nextId = 1;
const newRow = (n: number, place: Place | null = null, allowRoad = true): Row => ({ id: nextId++, name: `Friend ${n}`, place, allowRoad });
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_FRIENDS = 10;

export default function MeetupApp() {
  const [net, setNet] = useState<Network | null>(null);
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [h, setH] = useState<Hangouts | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([newRow(1), newRow(2)]);
  const [acts, setActs] = useState<Activity[]>(['food', 'movie']);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const now = istNow();
  const [leaveNow, setLeaveNow] = useState(true);
  const [time, setTime] = useState('18:00');
  const [day, setDay] = useState(Math.log2(now.dayBit));
  const [results, setResults] = useState<ZoneResult[] | null>(null);
  const [searched, setSearched] = useState<Friend[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [sel, setSel] = useState(0);
  const [picking, setPicking] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([sharedNetwork(), loadHangouts()]).then(([{ net, landmarks }, hg]) => {
      setNet(net); setLandmarks(landmarks); setH(hg);
      if (!hg?.zones?.length) setLoadErr('Hangout spots are not available right now: the map data source was down at the last daily update. Trip planning still works; please try Meet up again tomorrow.');
    }).catch((e) => setLoadErr(`Could not load the data (${e.message}).`));
    // A shared link (#meet&f=…) restores the group.
    const shared = decodeMeetup(window.location.hash);
    if (shared?.friends.length) {
      setRows(shared.friends.map((f, i) => ({ ...newRow(i + 1, { ...f.place, kind: 'map' }, f.allowRoad), name: f.name })));
      if (shared.activities.length) setActs(shared.activities);
      setCuisines(shared.cuisines);
    }
  }, []);
  const index = useMemo(() => (net ? buildPlaceIndex(net, landmarks) : []), [net, landmarks]);

  const ready = rows.filter((r) => r.place);
  const canSearch = !!net && !!h && ready.length >= 2 && !busy;
  const update = (id: number, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

  const search = async () => {
    if (!net || !h || ready.length < 2) return;
    const friends: Friend[] = ready.map((r) => ({ name: r.name.trim() || 'Friend', place: r.place!, allowRoad: r.allowRoad }));
    const t = leaveNow ? istNow() : { sec: +time.slice(0, 2) * 3600 + +time.slice(3, 5) * 60, dayBit: 1 << day };
    setBusy(`Working out everyone's travel times… 0 of ${friends.length}`);
    try {
      const r = await findMeetups(net, h, { friends, activities: acts, cuisines: acts.includes('food') ? cuisines : [], departSec: t.sec, dayBit: t.dayBit },
        (done, total) => setBusy(`Working out everyone's travel times… ${done} of ${total}`));
      setResults(r); setSearched(friends); setSel(0);
      window.history.replaceState(null, '', encodeMeetup(friends, acts, cuisines));
    } finally { setBusy(null); }
  };

  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { window.prompt?.('Copy this link', window.location.href); }
  };

  const onMapPick = picking !== null ? (lat: number, lon: number) => {
    update(picking, { place: { lat, lon, name: `Pinned ${lat.toFixed(4)}, ${lon.toFixed(4)}`, kind: 'map' } });
    setPicking(null);
  } : null;

  const gamesScarce = acts.includes('games');
  const mapFriends: (Friend | null)[] = results ? searched : rows.map((r) => (r.place ? { name: r.name, place: r.place, allowRoad: r.allowRoad } : null));

  return (
    <div className="app planner">
      <aside className="panel">
        <header className="brand">
          <div className="logo" aria-hidden><span style={{ background: '#2563eb' }} /><span style={{ background: '#db2777' }} /><span style={{ background: '#f59e0b' }} /></div>
          <div>
            <h1>Where should we meet?</h1>
            <p>Add everyone's starting point and what you feel like doing. We find areas that are fair for everyone to reach and have the most to do.</p>
          </div>
        </header>

        {loadErr && <div className="card error" role="alert">⚠️ {loadErr}</div>}
        {!net && !loadErr && <div className="card loading">Loading stops, timetables and 2,700 hangout spots…</div>}

        {net && (
          <form className="card query" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <div className="section-title">Who's coming</div>
            <ol className="friends">
              {rows.map((r, i) => (
                <li key={r.id} className="friend">
                  <div className="friend-head">
                    <span className="friend-dot" style={{ background: FRIEND_COLORS[i % FRIEND_COLORS.length] }} aria-hidden />
                    <input id={`fname-${r.id}`} className="friend-name" aria-label={`Name of person ${i + 1}`} value={r.name} maxLength={24}
                      onChange={(e) => update(r.id, { name: e.target.value })} />
                    <label className="mini-toggle" title="Allow autos and cabs for this person">
                      <input type="checkbox" checked={r.allowRoad} onChange={(e) => update(r.id, { allowRoad: e.target.checked })} />
                      <span>🛺 autos OK</span>
                    </label>
                    {rows.length > 2 && <button type="button" className="icon-btn small" aria-label={`Remove ${r.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}>✕</button>}
                  </div>
                  <PlaceInput id={`fplace-${r.id}`} label={`${r.name || 'Friend'} starts from`} accent={FRIEND_COLORS[i % FRIEND_COLORS.length]}
                    value={r.place} index={index} onChange={(p) => update(r.id, { place: p })}
                    onPickOnMap={() => setPicking(picking === r.id ? null : r.id)} picking={picking === r.id} allowLocation={i === 0} />
                </li>
              ))}
            </ol>
            {rows.length < MAX_FRIENDS && (
              <button type="button" className="ghost add-friend" onClick={() => setRows((rs) => [...rs, newRow(rs.length + 1)])}>+ Add a friend</button>
            )}
            {picking !== null && <div className="pick-hint">Click the map to set where {rows.find((r) => r.id === picking)?.name} starts.</div>}

            <div className="section-title">What do you want to do?</div>
            <div className="chips-row" role="group" aria-label="Activities">
              {(Object.keys(ACTIVITY_INFO) as Activity[]).map((a) => (
                <button type="button" key={a} className={`chip-btn ${acts.includes(a) ? 'on' : ''}`} aria-pressed={acts.includes(a)} onClick={() => setActs(toggle(acts, a))}>
                  <span aria-hidden>{ACTIVITY_INFO[a].icon}</span> {ACTIVITY_INFO[a].label}
                </button>
              ))}
            </div>
            {acts.includes('food') && (
              <>
                <div className="section-title">Food: any preference? <span className="muted">(optional)</span></div>
                <div className="chips-row" role="group" aria-label="Cuisines">
                  {Object.entries(CUISINE_LABEL).map(([c, label]) => (
                    <button type="button" key={c} className={`chip-btn small ${cuisines.includes(c) ? 'on' : ''}`} aria-pressed={cuisines.includes(c)} onClick={() => setCuisines(toggle(cuisines, c))}>{label}</button>
                  ))}
                </div>
              </>
            )}
            {gamesScarce && <div className="pick-hint">Few bowling and gaming venues are mapped in OpenStreetMap (about 10 in the city), so malls count as a likely match. Check the mall's gaming zone before you go.</div>}

            <div className="when">
              <label className="toggle">
                <input type="checkbox" checked={leaveNow} onChange={(e) => setLeaveNow(e.target.checked)} />
                <span className="track"><span className="thumb" /></span>
                Leaving now
              </label>
              {!leaveNow && (
                <div className="when-pick">
                  <select id="meet-day" aria-label="Day" value={day} onChange={(e) => setDay(+e.target.value)}>
                    {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
                  </select>
                  <input id="meet-time" type="time" aria-label="Departure time" value={time} onChange={(e) => setTime(e.target.value)} />
                </div>
              )}
              <button type="submit" className="primary" disabled={!canSearch}>{busy ? 'Searching…' : 'Find spots'}</button>
            </div>
            {ready.length < 2 && <p className="muted small">Add at least two starting points.</p>}
            {busy && <p className="muted small" aria-live="polite">{busy}</p>}
          </form>
        )}

        {results && (
          <section className="results" aria-live="polite">
            <div className="results-head">
              <span className="section-title">Best places to meet</span>
              <button className="link-btn" onClick={share}>{copied ? 'Link copied ✓' : 'Copy link for the group'}</button>
            </div>
            {results.map((r, i) => (
              <ZoneCard key={i} r={r} rank={i + 1} friends={searched} selected={i === sel} onSelect={() => setSel(i)} />
            ))}
          </section>
        )}

        <footer className="foot">
          <span>Venues and areas come from OpenStreetMap and refresh daily. Ratings and reviews are not available from open sources, so "hangout-ness" is based on how many different things there are to do nearby.</span>
          <span>Travel times use the same bus, metro and MMTS timetables as the trip planner. Many bus times are estimates.</span>
        </footer>
      </aside>

      <main className="map-wrap">
        <MeetupMap friends={mapFriends} results={results} selected={sel} onSelect={setSel} onMapPick={onMapPick} picking={picking !== null} />
      </main>
    </div>
  );
}

const MODE_TEXT = { walk: '🚶 walk', transit: '🚇 bus/metro', auto: '🛺 auto' } as const;

function ZoneCard({ r, rank, friends, selected, onSelect }: { r: ZoneResult; rank: number; friends: Friend[]; selected: boolean; onSelect: () => void }) {
  const spread = Math.round(r.maxMin - Math.min(...r.trips.map((t) => t.minutes)));
  return (
    <article className={`journey ${selected ? 'on' : ''}`}>
      <button className="journey-head" onClick={onSelect} aria-expanded={selected}>
        <div className="j-top">
          <div className="j-times"><strong>{rank}. {r.zone.name}</strong>{r.zone.anchor && <span>around {r.zone.anchor}</span>}</div>
          <div className="j-cost" title="Overall score out of 100">{Math.round(r.score * 100)}</div>
        </div>
        <div className="j-meta">
          {r.tags.map((t) => <span key={t} className="tag">{t}</span>)}
          <span>longest trip {fmtDur(r.maxMin * 60)}</span>
          <span>avg {fmtDur(r.meanMin * 60)}</span>
        </div>
        <div className="act-chips">
          {r.hits.map((x) => (
            <span key={x.activity} className={`act ${x.satisfied >= 1 ? 'ok' : x.satisfied > 0 ? 'part' : 'no'}`}>
              {ACTIVITY_INFO[x.activity].icon} {ACTIVITY_INFO[x.activity].label}{x.viaMall ? ' (likely, at a mall)' : x.satisfied === 0 ? ': none mapped' : x.activity === 'food' && x.exact === 0 && (x.cuisineUnknown ?? 0) > 0 ? ' (cuisine not confirmed)' : ''}
            </span>
          ))}
        </div>
      </button>
      {selected && (
        <div className="zone-detail">
          <div className="section-title">Getting there</div>
          <ul className="trips">
            {r.trips.map((t, i) => (
              <li key={i}>
                <span className="friend-dot" style={{ background: FRIEND_COLORS[i % FRIEND_COLORS.length] }} aria-hidden />
                <b>{friends[i]?.name}</b>
                <span>{fmtDur(t.minutes * 60)} · {MODE_TEXT[t.mode]}{t.cost ? ` · ₹${t.cost.min}–${t.cost.max}` : ''}</span>
                <a className="small" href={`#plan&f=${friends[i].place.lat.toFixed(5)},${friends[i].place.lon.toFixed(5)},${encodeURIComponent(friends[i].place.name)}&t=${r.zone.lat.toFixed(5)},${r.zone.lon.toFixed(5)},${encodeURIComponent(r.zone.name)}`}>Route →</a>
              </li>
            ))}
          </ul>
          <p className="muted small">
            Why here: {Math.round(r.match * 100)}% match for what you picked, hangout score {Math.round(r.zone.hangout * 100)}/100,
            and trips take {Math.round(Math.min(...r.trips.map((t) => t.minutes)))}–{Math.round(r.maxMin)} min{spread <= 10 ? ' (nicely even)' : ''}.
          </p>
          {r.hits.map((x) => x.venues.length > 0 && (
            <div key={x.activity} className="venue-group">
              <div className="section-title">{ACTIVITY_INFO[x.activity].icon} {x.viaMall ? 'Malls (check for a gaming zone)' : ACTIVITY_INFO[x.activity].label}</div>
              <ul className="venues">
                {x.venues.map((v, k) => <li key={k}>{v[0]}{v[4].length > 0 ? <span className="muted"> · {v[4].map((c) => CUISINE_LABEL[c] ?? c).join(', ')}</span> : x.activity === 'food' ? <span className="muted"> · cuisine not listed</span> : null}{v[5] & 1 ? <span className="muted"> · matched by name</span> : null}</li>)}
              </ul>
              {x.activity === 'food' && (x.cuisineUnknown ?? 0) > 0 && <p className="muted small">{x.cuisineUnknown} more restaurants nearby don't list their cuisine.</p>}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
