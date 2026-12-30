import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { Home, type Section } from './home/Home';
import { Icon, type IconName } from './ui/Icon';
import { transition } from './ui/motion';
import { sharedNetwork } from './planner/network';

// Each section is its own chunk, fetched when a visitor shows interest in it (hover, focus or click). Loaded sections
// are kept here instead of using React.lazy, which always shows its fallback once, even for a chunk that has arrived.
// That one frame is what the page transition would morph into.
const load = {
  plan: () => import('./planner/PlannerApp'),
  meet: () => import('./planner/MeetupApp'),
  lab: () => import('./MetroLab'),
};
const ready: Partial<Record<Section, ComponentType>> = {};
const ensure = async (s: Section) => { ready[s] ??= (await load[s]()).default; };

type View = 'home' | Section;
const SECTIONS: { id: Section; label: string; short: string; icon: IconName; line: string }[] = [
  { id: 'plan', label: 'Plan a trip', short: 'Trip', icon: 'route', line: 'RED' },
  { id: 'meet', label: 'Meet up', short: 'Meet', icon: 'people', line: 'BLUE' },
  { id: 'lab', label: 'Algorithm lab', short: 'Lab', icon: 'graph', line: 'GREEN' },
];
const viewFromHash = (): View => SECTIONS.find((s) => window.location.hash.startsWith(`#${s.id}`))?.id ?? 'home';

function preload(s: Section) {
  ensure(s).catch(() => undefined);
  if (s !== 'lab') sharedNetwork().catch(() => undefined);   // the section reports a failure itself when opened
}

export default function App() {
  const [view, setView] = useState<View>(viewFromHash);
  const [last, setLast] = useState<Section | null>(null);    // which home card morphs into (or out of) the panel
  const current = useRef(view);
  const [failed, setFailed] = useState(false);
  const [, arrived] = useState(0);

  // Opened from a shared link: there is no transition, so show placeholders until the section's code arrives.
  useEffect(() => {
    if (view === 'home' || ready[view]) return;
    ensure(view).then(() => arrived((n) => n + 1)).catch(() => setFailed(true));
  }, [view]);

  const show = useCallback(async (next: View) => {
    if (next === current.current) return;
    const from = current.current;
    current.current = next;
    const card = next !== 'home' ? next : from !== 'home' ? from : null;
    if (next !== 'home') await ensure(next).catch(() => undefined); // have the chunk ready so the morph has a target
    if (current.current !== next) return;                            // the visitor already went somewhere else
    flushSync(() => setLast(card));
    transition(() => setView(next));
  }, []);

  useEffect(() => {
    const on = () => { void show(viewFromHash()); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, [show]);

  const open = (s: Section) => { window.location.hash = s; };
  const home = () => {
    if (current.current === 'home') return;
    window.history.pushState(null, '', window.location.pathname + window.location.search);
    void show('home');
  };
  const line = SECTIONS.find((s) => s.id === view)?.line;
  const Page = view === 'home' ? null : ready[view];

  return (
    <div className="shell" data-view={view} data-line={line}>
      <header className="topbar">
        <button className="wordmark" onClick={home} aria-label="Hyderabad Transit Planner, home">
          <span className="mark" aria-hidden><i /><i /><i /></span><span className="wm-text">Hyderabad Transit</span>
        </button>
        {view !== 'home' && (
          <nav className="topnav" aria-label="Sections">
            {SECTIONS.map((s) => (
              <button key={s.id} className={view === s.id ? 'on' : ''} data-line={s.line} aria-current={view === s.id ? 'page' : undefined}
                onPointerEnter={() => preload(s.id)} onClick={() => open(s.id)}>
                {view === s.id && <span className="nav-pill" aria-hidden />}
                <Icon name={s.icon} /><span className="nav-long">{s.label}</span><span className="nav-short">{s.short}</span>
              </button>
            ))}
          </nav>
        )}
      </header>
      {view === 'home' ? <Home onOpen={open} onPreload={preload} last={last} /> : (
        Page ? <Page /> : (
          <div className="app"><aside className="panel">
            {failed
              ? <div className="card error" role="alert"><Icon name="warn" />This section could not be loaded. Check your connection and refresh the page.</div>
              : [0, 1, 2].map((i) => <div key={i} className="skeleton" />)}
          </aside></div>
        )
      )}
    </div>
  );
}
