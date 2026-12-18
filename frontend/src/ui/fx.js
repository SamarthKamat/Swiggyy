// Interaction layer for the site: smooth scroll (Lenis), one rAF scroll bus, custom cursor, magnetic buttons,
// pointer-tilt cards and word-by-word reveals. Everything is off for reduced-motion users and under automation
// (navigator.webdriver) so recordings and QA stay deterministic.
import Lenis from 'lenis';

export const REDUCED = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const AUTOMATED = typeof navigator !== 'undefined' && !!navigator.webdriver;
export const FINE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: fine)').matches;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

// ---- scroll bus: every subscriber gets the same scrollY once per frame ----
const subs = new Set(); let lastY = -1, running = false, lenis = null;
function tick(now) {
  requestAnimationFrame(tick);
  if (lenis) lenis.raf(now);
  const y = window.scrollY; if (y === lastY && !forceNext) return; lastY = y; forceNext = false;
  for (const f of subs) f(y);
}
let forceNext = true;
export function onScroll(fn) {
  subs.add(fn); forceNext = true;
  if (!running) { running = true; requestAnimationFrame(tick); window.addEventListener('resize', () => { forceNext = true; }); }
  return () => subs.delete(fn);
}
export const refreshScroll = () => { forceNext = true; };

/** progress 0..1 of a tall pinned section (0 when its top reaches the viewport top, 1 when its bottom reaches the bottom) */
export function trackProgress(el) {
  const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - window.innerHeight));
}

export function enableSmoothScroll(on) {
  if (on && !lenis && !REDUCED && !AUTOMATED) {
    lenis = new Lenis({ lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.9 });
    window.__lenis = lenis;
    if (!running) onScroll(() => {});
  } else if (!on && lenis) { lenis.destroy(); lenis = null; window.__lenis = null; }
}
export function scrollToEl(el, offset = 0) {
  if (!el) return;
  const y = el.getBoundingClientRect().top + window.scrollY - offset;
  if (lenis) lenis.scrollTo(y, { duration: 1.4 }); else window.scrollTo({ top: y, behavior: AUTOMATED || REDUCED ? 'auto' : 'smooth' });
}

// ---- cursor + magnetic + tilt (one delegated pointer handler) ----
let cursorOn = false;
export function installPointerFX() {
  if (cursorOn || !FINE || REDUCED) return; cursorOn = true;
  const showCursor = !AUTOMATED || /[?&]cursor=1/.test(location.search + location.hash);
  const dot = document.createElement('div'); dot.className = 'cx-dot';
  const ring = document.createElement('div'); ring.className = 'cx-ring'; ring.innerHTML = '<span></span>';
  if (showCursor) { document.body.append(dot, ring); document.documentElement.classList.add('has-cx'); }
  const label = ring.firstChild;
  let mx = -100, my = -100, rx = -100, ry = -100, mag = null, tilt = null;
  window.addEventListener('pointermove', (e) => {
    mx = e.clientX; my = e.clientY;
    const t = e.target instanceof Element ? e.target : null;
    const hot = t && t.closest('a,button,[data-cursor],input[type=range],.tilt,label');
    const txt = t && t.closest('[data-cursor]');
    ring.classList.toggle('hot', !!hot); ring.classList.toggle('lbl', !!txt);
    label.textContent = txt ? txt.getAttribute('data-cursor') : '';
    // magnetic buttons
    const m = t && t.closest('.magnetic');
    if (mag && mag !== m) { mag.style.transform = ''; mag = null; }
    if (m) { mag = m; const r = m.getBoundingClientRect(); const dx = mx - (r.left + r.width / 2), dy = my - (r.top + r.height / 2); m.style.transform = `translate(${dx * 0.22}px, ${dy * 0.3}px)`; }
    // tilt cards
    const c = t && t.closest('.tilt');
    if (tilt && tilt !== c) { tilt.style.transform = ''; tilt.style.removeProperty('--gx'); tilt = null; }
    if (c) { tilt = c; const r = c.getBoundingClientRect(); const px = (mx - r.left) / r.width - 0.5, py = (my - r.top) / r.height - 0.5; c.style.transform = `perspective(900px) rotateY(${px * 9}deg) rotateX(${-py * 9}deg) translateZ(0)`; c.style.setProperty('--gx', `${(px + 0.5) * 100}%`); c.style.setProperty('--gy', `${(py + 0.5) * 100}%`); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { mx = my = -100; });
  window.addEventListener('pointerdown', () => ring.classList.add('down')); window.addEventListener('pointerup', () => ring.classList.remove('down'));
  const loop = () => { requestAnimationFrame(loop); rx += (mx - rx) * 0.2; ry += (my - ry) * 0.2; dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`; ring.style.transform = `translate3d(${rx}px, ${ry}px, 0)`; };
  if (showCursor) loop();
}

// ---- reveal on view (adds .in once) ----
let io = null;
export function observeReveal(root = document) {
  if (!io) io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
  root.querySelectorAll('.rv:not(.in), .rv-words:not(.in)').forEach((el) => io.observe(el));
}
