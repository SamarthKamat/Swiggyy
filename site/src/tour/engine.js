// The guided demo engine. It replays the walkthrough-video script live on this page: one clock drives both the
// narration (29 Kokoro TTS lines baked into one Opus file, decoded once with Web Audio) and the scripted UI actions,
// so Pause freezes the voice and the next step together. Without Web Audio (or with sound blocked) it runs on a
// plain timer with captions only. Skip finishes the current part quickly (state stays consistent); Stop ends it.
import { createStore } from '../lib/store.js';
import { sleep } from '../lib/sleep.js';
import { ui } from '../state.js';
import NARR from './narration.json';
import narrationUrl from '../assets/tour/narration.webm';
import { BEATS } from './beats.js';

export const CHAPTERS = NARR.beats.map((b) => ({ id: b.id, title: (BEATS[b.id] || {}).title || b.id }));
export const TOTAL_S = Math.round(NARR.beats.reduce((a, b) => a + b.lead + b.tail + b.lines.reduce((x, l) => x + l.dur + l.pause, 0), 0) + 20);
export const tour = createStore({
  state: 'idle',          // idle | loading | playing | paused | done
  beat: -1, line: -1, cap: '', k: 0, skipping: false, muted: false, voice: false,
  cursor: { x: -60, y: -60, on: false }, ripple: null, nudge: 0,
});

const CANCEL = Symbol('tour-cancel');
let run = null;
let bufP = null;

function decodeNarration(ctx) {
  if (!bufP) {
    bufP = (async () => {
      let bytes;
      try { bytes = await (await fetch(narrationUrl)).arrayBuffer(); }
      catch (e) { const b64 = narrationUrl.slice(narrationUrl.indexOf(',') + 1); const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); bytes = u.buffer; }
      return ctx.decodeAudioData(bytes);
    })();
    bufP.catch(() => { bufP = null; });
  }
  return bufP;
}

function makeClock(ctx, rate) {
  let acc = 0, t0 = performance.now(), paused = false;
  const useCtx = !!ctx && rate === 1;
  const clock = {
    now: () => (useCtx ? ctx.currentTime : acc + (paused ? 0 : ((performance.now() - t0) / 1000) * rate)),
    pause() { if (useCtx) { ctx.suspend(); return; } if (!paused) { acc = clock.now(); paused = true; } },
    resume() { if (useCtx) { ctx.resume(); return; } if (paused) { t0 = performance.now(); paused = false; } },
  };
  return clock;
}

// ---------------------------------------------------------------- waits (all of them stop on Stop and fly on Skip)
async function gate(R) {
  while (R.paused && !R.cancelled) await sleep(80);
  if (R.cancelled) throw CANCEL;
}
async function until(R, T) {
  for (;;) {
    if (R.cancelled) throw CANCEL;
    if (R.skipping) return;
    if (!R.paused && R.clock.now() >= T) return;
    await sleep(30);
  }
}
const hold = (R, s) => { if (R.cancelled) throw CANCEL; return until(R, R.clock.now() + s); };

// ---------------------------------------------------------------- the demo cursor
function setCursor(x, y, on = true) { tour.set({ cursor: { x, y, on } }); }
function ensureVisible(R, el) {
  const r = el.getBoundingClientRect();
  let p = el.parentElement, clipped = r.top < 0 || r.bottom > window.innerHeight;
  while (p && !clipped && p !== document.body) {
    const cs = getComputedStyle(p);
    if (/(auto|scroll|hidden)/.test(cs.overflowY)) { const pr = p.getBoundingClientRect(); if (r.top < pr.top - 1 || r.bottom > pr.bottom + 1) clipped = true; }
    p = p.parentElement;
  }
  if (clipped) el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: R.skipping ? 'auto' : 'smooth' });
  return clipped;
}
async function tap(R, sel, { click = false } = {}) {
  await gate(R);
  const el = document.querySelector(sel);
  if (!el || !el.getClientRects().length) return false;
  if (ensureVisible(R, el)) await hold(R, 0.55);
  const r = el.getBoundingClientRect();
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  if (!r.width || x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return false;
  if (!R.skipping) {
    setCursor(x + 10, y + 12); await hold(R, 0.62);
    tour.set({ ripple: { x, y, n: Date.now() } }); await hold(R, 0.28);
  }
  if (click) el.click();
  return true;
}
/** drag a calculator slider out by `frac` of its range and back, the way a person would */
async function slide(R, sel, idx, frac) {
  await gate(R);
  const el = document.querySelectorAll(sel)[idx]; if (!el) return false;
  if (ensureVisible(R, el)) await hold(R, 0.5);
  const mn = +el.min, mx = +el.max, st = +el.step || 1, v0 = +el.value;
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  const thumb = (v) => { const r = el.getBoundingClientRect(); return [r.left + 8 + (r.width - 16) * ((v - mn) / ((mx - mn) || 1)), r.top + r.height / 2]; };
  const setV = (v) => { setter.call(el, String(Math.round(v / st) * st)); el.dispatchEvent(new Event('input', { bubbles: true })); };
  const [x0, y0] = thumb(v0); setCursor(x0 + 6, y0 + 10); await hold(R, 0.62);
  const v1 = Math.min(mx, v0 + (mx - mn) * frac);
  const sweep = async (a, b, secs) => {
    const t0 = R.clock.now();
    for (;;) {
      await gate(R); const k = R.skipping ? 1 : Math.min(1, (R.clock.now() - t0) / secs); const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const v = a + (b - a) * e; setV(v); const [x, y] = thumb(v); setCursor(x + 6, y + 10);
      if (k >= 1) break; await sleep(16);
    }
  };
  await sweep(v0, v1, 1.6);
  await hold(R, 0.9);
  return true;
}

// ---------------------------------------------------------------- narration + captions
function play(R, line, when) {
  if (!R.voice || !R.buf) return;
  const src = R.ctx.createBufferSource(); src.buffer = R.buf; src.connect(R.gain);
  src.start(Math.max(R.ctx.currentTime, when), line.at, line.dur);
  R.sources.add(src); src.onended = () => R.sources.delete(src);
}
function stopVoice(R) { if (!R) return; for (const s of R.sources) { try { s.stop(); } catch (e) { /* already stopped */ } } R.sources.clear(); }
function captionLoop(R) {
  if (R.cancelled) return;
  const c = R.cur;
  if (c && !R.skipping) {
    const now = R.clock.now();
    let li = -1; c.starts.forEach((t, i) => { if (now >= t - 0.05) li = i; });
    const k = Math.max(0, Math.min(1, (now - c.t0) / Math.max(0.1, c.end - c.t0)));
    const s = tour.get();
    if (li !== s.line || Math.abs(k - s.k) > 0.01) tour.set({ line: li, cap: li >= 0 ? c.lines[li].cap : s.cap, k });
  }
  R.raf = requestAnimationFrame(() => captionLoop(R));
}

async function runBeat(R, i) {
  const B = NARR.beats[i], def = BEATS[B.id];
  const t0 = R.clock.now() + 0.08;
  let t = t0 + B.lead; const starts = [];
  for (const L of B.lines) { starts.push(t); t += L.dur + L.pause; }
  R.cur = { i, t0, starts, end: t + B.tail, lines: B.lines };
  tour.set({ beat: i, line: -1, k: 0, skipping: false, cap: B.lines[0].cap });
  B.lines.forEach((L, k) => play(R, L, starts[k]));
  const h = {
    at: (k, off = 0) => until(R, starts[Math.min(k, starts.length - 1)] + off),
    hold: (s) => hold(R, s),
    tap: (sel, o) => tap(R, sel, o),
    slide: (sel, idx, frac) => slide(R, sel, idx, frac),
    act: async (fn) => { await gate(R); try { return await fn(); } catch (e) { if (e === CANCEL) throw e; console.warn('[tour] step failed', e); return undefined; } },
  };
  await def.run(h);
  await until(R, R.cur.end);
  if (R.skipping) { stopVoice(R); R.skipping = false; window.CR.speed(1); }
}

// ---------------------------------------------------------------- public API
function onKey(e) {
  if (!run || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
  const tag = (e.target && e.target.tagName) || '';
  if (/INPUT|TEXTAREA|SELECT/.test(tag)) return;
  if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); skip(); }
  else if (e.key === 'Escape') { e.preventDefault(); stop(); }
  else if (e.key === 'm') { e.preventDefault(); mute(); }
}
function onVis() { if (document.hidden && run && !run.paused) pause(); }

/** Start the guided demo from the top. Call it from a click (browsers only allow sound after a user gesture).
 *  opts.rate > 1 runs the narration clock faster with captions only (QA); opts.muted starts without sound. */
export async function startTour(opts = {}) {
  if (run) stop();
  const rate = opts.rate || 1;
  let ctx = null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (AC && rate === 1) { try { ctx = new AC({ latencyHint: 'playback' }); ctx.resume(); } catch (e) { ctx = null; } }
  run = { ctx, rate, paused: false, cancelled: false, skipping: false, sources: new Set(), voice: false, buf: null, gain: null, cur: null, raf: 0 };
  const me = run;
  tour.set({ state: 'loading', beat: -1, line: -1, cap: '', k: 0, skipping: false, muted: !!opts.muted, cursor: { x: -60, y: -60, on: false }, ripple: null });
  window.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVis);
  if (window.__lenis) window.__lenis.stop();
  try {
    if (ctx) {
      try {
        const [buf] = await Promise.all([decodeNarration(ctx), Promise.race([ctx.resume(), sleep(600)])]);
        if (ctx.state === 'running') { me.buf = buf; me.voice = true; me.gain = ctx.createGain(); me.gain.gain.value = opts.muted ? 0 : 1; me.gain.connect(ctx.destination); }
      } catch (e) { console.warn('[tour] narration unavailable, captions only', e); }
    }
    if (me.cancelled) return;
    me.clock = makeClock(me.voice ? ctx : null, rate);
    tour.set({ voice: me.voice });
    const CR = window.CR;
    CR.speed(1);
    await CR.ready();
    if (CR.route !== '/') await CR.go('/');
    await CR.scrollTo('hero', 500);
    await CR.reset();
    if (me.cancelled) return;
    tour.set({ state: 'playing' });
    me.raf = requestAnimationFrame(() => captionLoop(me));
    for (let i = opts.from || 0; i < NARR.beats.length; i++) await runBeat(me, i);
    if (run === me) finish('done');
  } catch (e) {
    if (e !== CANCEL) { console.warn('[tour] stopped on an error', e); if (run === me) finish('idle'); }
  }
}
function finish(state) {
  const r = run; if (!r) return;
  r.cancelled = true; stopVoice(r); cancelAnimationFrame(r.raf);
  if (r.ctx && r.ctx.state !== 'closed') r.ctx.close().catch(() => {});
  run = null;
  window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis);
  if (window.__lenis) window.__lenis.start();
  if (window.CR) window.CR.speed(1);
  ui.set({ autoPanel: true });
  tour.set({ state, skipping: false, cursor: { ...tour.get().cursor, on: false }, ripple: null });
}
export function pause() { if (!run || run.paused) return; run.paused = true; run.clock && run.clock.pause(); tour.set({ state: 'paused' }); }
export function resume() { if (!run || !run.paused) return; run.paused = false; run.clock && run.clock.resume(); tour.set({ state: 'playing' }); }
export function toggle() { if (!run) return; if (run.paused) resume(); else pause(); }
/** finish the current part fast (its actions still run, so the next part starts from the right state) */
export function skip() {
  if (!run || !run.cur || run.skipping) return;
  if (run.paused) resume();
  run.skipping = true; stopVoice(run); window.CR.speed(0.25);
  tour.set({ skipping: true, cap: 'Skipping ahead…' });
}
export function mute() {
  if (!run) return; const m = !tour.get().muted;
  if (run.gain) run.gain.gain.setTargetAtTime(m ? 0 : 1, run.ctx.currentTime, 0.03);
  tour.set({ muted: m });
}
export function stop() { if (run) finish('idle'); }
export function closeTour() { if (run) finish('idle'); else tour.set({ state: 'idle' }); }
export const tourActive = () => !!run;
