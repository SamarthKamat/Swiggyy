// Mounts the single shared 3D world (one WebGL canvas) into this element and sets its camera mode.
import { h } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { getTerrain as getWorld } from '../three/geo/terrain.js';
import { worldAPI } from '../three/api.js';

let initP = null;
export function ensureWorld() {
  const w = getWorld();
  if (!initP) { initP = w.init(); worldAPI.attach(w); if (typeof window !== 'undefined') window.__world = w; }
  return w;
}
/** resolves after the world's first rendered frame (or at once if it was never started) */
export const worldReady = () => initP || Promise.resolve();
export const worldStarted = () => !!initP;
export function WorldHost({ mode = 'overview', story, progress, shift = 0, class: cls = '', children, snap = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const w = ensureWorld(); const el = ref.current;
    w.attach(el); w.setActive(true); w.setMode(mode); if (snap) w.snap();
    return () => { if (w.root.parentNode === el) { w.detach(); } };
  }, []);
  useEffect(() => { const w = ensureWorld(); w.setMode(mode); }, [mode]);
  useEffect(() => { if (story !== undefined) ensureWorld().setStory(story); }, [story]);
  useEffect(() => { if (progress !== undefined) ensureWorld().setRunProgress(progress); }, [progress]);
  useEffect(() => { ensureWorld().setViewShift(shift); }, [shift]);
  return <div class={`world-host ${cls}`} ref={ref}>{children}</div>;
}
