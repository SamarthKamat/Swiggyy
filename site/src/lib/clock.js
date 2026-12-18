// App wall clock: CR.clock.now() = startEpoch + performance.now() (+ smooth warp offset for time-lapses).
// Displayed times are always IST, independent of the viewer's timezone.
import { tween, easeInOut } from './sleep.js';
const DEFAULT = '2026-12-18T19:31:40+05:30';
let startEpoch = Date.parse(DEFAULT);
let base = performance.now();
let extra = 0;
const IST = 5.5 * 3600e3;
export const clock = {
  now() { return startEpoch + (performance.now() - base) + extra; },
  set(iso) { startEpoch = typeof iso === 'number' ? iso : Date.parse(iso); base = performance.now(); extra = 0; },
  reset() { clock.set(DEFAULT); },
  /** Smoothly fast-forward the clock to `iso` over `ms` real (virtual) milliseconds. */
  warp(iso, ms = 4000) {
    const target = Date.parse(iso);
    const from = extra; const delta = target - clock.now();
    if (delta <= 0) return Promise.resolve();
    return tween(ms, (k) => { extra = from + delta * k; }, easeInOut);
  },
  istParts(t = clock.now()) {
    const d = new Date(t + IST);
    return { h: d.getUTCHours(), m: d.getUTCMinutes(), s: d.getUTCSeconds(), day: d.getUTCDay(), date: d.getUTCDate(), month: d.getUTCMonth() };
  },
  /** epoch ms for today's IST time hh:mm */
  todayAt(h, m) {
    const p = clock.istParts();
    const nowMs = clock.now();
    return nowMs - ((p.h * 60 + p.m) * 60 + p.s) * 1000 - (nowMs % 1000) + (h * 60 + m) * 60000;
  },
  fmt(t = clock.now(), { seconds = false } = {}) {
    const p = clock.istParts(t); const h12 = ((p.h + 11) % 12) + 1;
    return `${h12}:${String(p.m).padStart(2, '0')}${seconds ? ':' + String(p.s).padStart(2, '0') : ''} ${p.h < 12 ? 'AM' : 'PM'}`;
  },
  fmtShort(t = clock.now()) { const p = clock.istParts(t); const h12 = ((p.h + 11) % 12) + 1; return `${h12}:${String(p.m).padStart(2, '0')}`; },
};
export function fmtCountdown(ms) {
  if (ms <= 0) return '00:00';
  const s = Math.floor(ms / 1000); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const ss = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
