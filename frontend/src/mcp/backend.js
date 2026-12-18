// Flask transport: MCP calls go to the Flask backend's simulated Swiggy servers (POST /mcp/<server>), which keep one
// simulated Swiggy account per visitor (the X-Sim-Session header). The app owns the demo timeline, so every request
// also carries the visitor's virtual time, the run's progress and the demo speed.
//
// Each answered call is replayed on the in-browser simulation too (a "shadow"). Both implementations are the same
// code (backend/tests/test_parity.py checks them byte for byte), so the browser always holds an identical copy of the
// state: if the server cannot be reached, or restarted and forgot this visitor, the prototype carries on in the
// browser with the cart, pod and orders intact.
import { VIRTUAL } from './sim/index.js';
import { world } from './sim/world.js';
import { clock } from '../lib/clock.js';

const toHeaders = (h) => { const m = new Map(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v])); return { get: (k) => m.get(k.toLowerCase()) ?? null }; };
const newSession = () => {
  const a = new Uint8Array(16);
  (globalThis.crypto && crypto.getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 256); }));
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};
/** nothing has happened in this visit yet: a freshly made server World is expected, not a sign of a restart */
const pristine = () => world.seq === 4100 && !world.foodCart && !world.imCart.length && !world.pod;

// ---- parity check (development and QA): window.__CR_PARITY__ = true before the app loads ----
const parityOn = () => typeof window !== 'undefined' && !!window.__CR_PARITY__;
function normalise(body, ctype) {
  let msg;
  try { msg = String(ctype || '').includes('event-stream') ? JSON.parse(body.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('')) : JSON.parse(body); }
  catch { return body; }
  const walk = (v) => {
    if (Array.isArray(v)) return v.map(walk);
    if (!v || typeof v !== 'object') return v;
    const o = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === 'placedAt') continue;   // wall-clock time
      if (k === 'text' && typeof x === 'string' && x.startsWith('{')) { try { o[k] = walk(JSON.parse(x)); continue; } catch { /* plain text */ } }
      o[k] = walk(x);
    }
    return o;
  };
  return JSON.stringify(walk(msg));
}

export function flaskTransport({ speed = () => 1, onFallback = () => {}, base = '' } = {}) {
  let session = newSession();
  let down = false;
  const parity = [];
  /** replay a call on the browser copy, seeing the same virtual time and run progress the server saw */
  const shadow = (name, body, now, progress) => {
    const keepNow = clock.now; const keepProgress = world.run.progress;
    clock.now = () => now; world.run.progress = progress;
    try { const r = VIRTUAL[name].handle(body); return { status: r.status, headers: toHeaders(r.headers), text: async () => r.body, body: r.body }; }
    finally { clock.now = keepNow; world.run.progress = keepProgress; }
  };
  return {
    parity,
    get session() { return session; },
    get down() { return down; },
    /** a new visit (Reset demo): the server starts a fresh simulated account */
    rotate() { session = newSession(); },
    async post(url, body, headers = {}) {
      const name = url.replace(/\/+$/, '').split('/').pop();
      if (!VIRTUAL[name]) return { status: 404, headers: toHeaders({ 'content-type': 'text/plain' }), text: async () => 'Not found' };
      const now = Math.round(clock.now()); const progress = world.run.progress;
      if (down) return shadow(name, body, now, progress);
      const wasPristine = pristine();
      let res = null; let text = ''; let failure = null;
      try {
        res = await fetch(`${base}/mcp/${name}`, {
          method: 'POST', body, cache: 'no-store', credentials: 'same-origin',
          headers: { ...headers, 'x-sim-session': session, 'x-sim-now': String(now), 'x-sim-run-progress': String(progress), 'x-sim-speed': String(speed()) },
        });
        text = await res.text();
      } catch (e) { failure = (e && e.message) || 'network error'; }
      if (!failure && res.status >= 500) failure = `HTTP ${res.status}`;
      if (!failure && res.headers.get('x-sim-fresh') === '1' && !wasPristine) failure = 'the server restarted and no longer knows this visit';
      if (failure) {
        down = true;
        onFallback(failure);
        return shadow(name, body, now, progress);   // the browser copy answers instead: same state, same answer
      }
      if (res.status === 429) return { status: 429, headers: res.headers, text: async () => text };   // not run on the server: keep the copy as it is
      const mine = shadow(name, body, now, progress);
      if (parityOn()) {
        const a = normalise(text, res.headers.get('content-type')); const b = normalise(mine.body, mine.headers.get('content-type'));
        if (a !== b || res.status !== mine.status) {
          parity.push({ server: name, request: body, flask: text, browser: mine.body });
          console.warn(`[parity] ${name}: the Flask and browser simulations answered differently`, { request: body });
        }
      }
      return { status: res.status, headers: res.headers, text: async () => text };
    },
  };
}
