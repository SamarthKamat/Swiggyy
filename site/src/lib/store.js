import { useState, useEffect, useRef } from 'preact/hooks';
export function createStore(initial) {
  let state = initial; const subs = new Set();
  return {
    get: () => state,
    set(patch) { state = typeof patch === 'function' ? patch(state) : { ...state, ...patch }; subs.forEach((f) => f(state)); },
    sub(f) { subs.add(f); return () => subs.delete(f); },
  };
}
export function useStore(store, selector = (s) => s) {
  const sel = useRef(selector); sel.current = selector;
  const [v, setV] = useState(() => selector(store.get()));
  useEffect(() => store.sub((s) => setV(sel.current(s))), [store]);
  return v;
}
/** re-render on every animation frame tick, throttled to `ms` (rAF-driven: virtual-time friendly) */
export function useTicker(ms = 250) {
  const [, setT] = useState(0);
  useEffect(() => {
    let raf, last = 0, alive = true;
    const loop = (t) => { if (!alive) return; if (t - last >= ms) { last = t; setT(t); } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => { alive = false; cancelAnimationFrame(raf); };
  }, [ms]);
}
