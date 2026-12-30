// Page transitions. The View Transitions API snapshots the page, swaps the view, and morphs elements that share a
// view-transition-name (a home card and the section's panel). Browsers without it simply switch instantly.
import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

let settled: Promise<unknown> = Promise.resolve();
/** Resolves when the running page transition is over. Heavy work (route search) waits for it, so it never drops frames. */
export const whenSettled = () => settled;

export function transition(update: () => void) {
  if (!document.startViewTransition || reducedMotion()) { update(); return; }
  const vt = document.startViewTransition(() => flushSync(update));
  settled = vt.finished.catch(() => undefined);
}

/** Feeds the cursor position to CSS as --x / --y (px) and --rx / --ry (-0.5…0.5), for spotlights and tilt. */
export function trackPointer(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget, r = el.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  el.style.setProperty('--x', `${x}px`);
  el.style.setProperty('--y', `${y}px`);
  el.style.setProperty('--rx', (x / r.width - 0.5).toFixed(3));
  el.style.setProperty('--ry', (y / r.height - 0.5).toFixed(3));
}

/** Counts up to `target` once, easing out. Jumps straight there when motion is reduced. */
export function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const instant = reducedMotion();
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const p = instant ? 1 : Math.min(1, (t - t0) / ms);
      setV(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}
