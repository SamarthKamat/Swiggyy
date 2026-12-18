// MCP hub: one McpClient per Swiggy server. Three transports:
//   flask  the Flask backend's simulated Swiggy servers (POST /mcp/<server>), when the app is served by it
//   sim    the same simulated servers running in the browser (file://, static hosting, or the backend unreachable)
//   live   the real Swiggy MCP servers through the backend's local OAuth proxy (POST /mcp/live/<server>)
import { McpClient, fetchTransport } from './client.js';
import { simTransport } from './sim/index.js';
import { flaskTransport } from './backend.js';
import { createStore } from '../lib/store.js';
import { clock } from '../lib/clock.js';

export const SERVERS = {
  food: { label: 'Food', url: 'https://mcp.swiggy.com/food', color: '#FF5200' },
  im: { label: 'Instamart', url: 'https://mcp.swiggy.com/im', color: '#B4179A' },
  dineout: { label: 'Dineout', url: 'https://mcp.swiggy.com/dineout', color: '#E89B0C' },
  scenes: { label: 'Scenes', url: 'https://mcp.swiggy.com/scenes', color: '#5B4BF5' },
  campusrun: { label: 'CampusRun', url: 'https://mcp.swiggy.com/campusrun', color: '#7C5CFF', proposed: true },
};

export const inspector = createStore({ entries: [], counts: { food: 0, im: 0, dineout: 0, scenes: 0, campusrun: 0 }, lastAt: 0 });
export const mcpState = createStore({ mode: 'sim', backend: 'browser', live: { available: false, authenticated: false, allowWrites: false }, speed: 1 });

let seq = 0;
function onTraffic(ev) {
  const s = inspector.get();
  if (ev.phase === 'request') {
    const entry = { key: ++seq, ...ev, t: clock.now(), status: 'pending', transport: transportName(ev.server) };
    inspector.set({ entries: [...s.entries.slice(-149), entry], lastAt: performance.now() });
    return;
  }
  const entries = s.entries.slice();
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i];
    if (e.server === ev.server && e.id === ev.id && e.method === ev.method && e.status === 'pending') {
      entries[i] = { ...e, status: ev.phase === 'error' ? 'error' : 'ok', ms: ev.ms, sse: ev.sse, httpStatus: ev.httpStatus, response: ev.response, error: ev.error };
      break;
    }
  }
  const counts = { ...s.counts };
  if (ev.method === 'tools/call') counts[ev.server] = (counts[ev.server] || 0) + 1;
  inspector.set({ entries, counts, lastAt: performance.now() });
}
const transportName = (server) => {
  const s = mcpState.get();
  if (s.mode === 'live' && server !== 'campusrun') return 'live';
  return s.backend === 'flask' ? 'flask' : 'sim';
};

const sim = simTransport({ speed: () => mcpState.get().speed });
const flask = flaskTransport({
  speed: () => mcpState.get().speed,
  onFallback: (why) => {
    console.warn(`CampusRun: the Flask backend is unavailable (${why}); the simulation continues in the browser.`);
    mcpState.set({ backend: 'browser' });
  },
});
const live = fetchTransport();
const clients = {};
function client(server) {
  const mode = transportName(server);
  const key = `${server}:${mode}`;
  if (!clients[key]) {
    clients[key] = new McpClient({
      server, transport: mode === 'live' ? live : mode === 'flask' ? flask : sim,
      url: mode === 'live' ? `/mcp/live/${server}` : SERVERS[server].url,
      onTraffic, now: () => performance.now(),
    });
  }
  return clients[key];
}
export const mcp = {
  call: async (server, tool, args = {}, opts) => { await detectBackend(); return client(server).callTool(tool, args, opts); },
  list: async (server) => { await detectBackend(); return client(server).listTools(); },
  init: async (server) => { await detectBackend(); return client(server).ensureInitialized(); },
  clearLog: () => inspector.set({ entries: [], counts: { food: 0, im: 0, dineout: 0, scenes: 0, campusrun: 0 } }),
  resetSessions: () => { for (const k of Object.keys(clients)) delete clients[k]; },
  /** Reset demo: the Flask backend starts a fresh simulated account for this visitor */
  resetSimulation: () => { flask.rotate(); },
  /** differences between the Flask and in-browser answers (filled when window.__CR_PARITY__ is set) */
  parity: flask.parity,
};

let detected = null;
/** Find the Flask backend (and whether live Swiggy MCP is enabled) from /api/config. MCP calls wait for this, so a
 *  visit never splits its state between the two simulations. Without a backend the simulation runs in the browser. */
export function detectBackend() {
  if (!detected) {
    detected = (async () => {
      if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol) || typeof fetch !== 'function') return;
      const ctl = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), 6000) : 0;
      try {
        const r = await fetch('/api/config', { cache: 'no-store', signal: ctl ? ctl.signal : undefined });
        if (!r.ok) return;
        const c = await r.json();
        if (c && c.backend === 'flask') mcpState.set({ backend: 'flask' });
        const lv = c && c.live;
        if (lv && lv.available) {
          mcpState.set({ live: { available: true, authenticated: !!lv.authenticated, allowWrites: !!lv.allowWrites, base: lv.base } });
          if (lv.authenticated && /[?&]live=1/.test(location.hash + location.search)) mcpState.set({ mode: 'live' });
        }
      } catch { /* static hosting or offline: the simulation runs in the browser */ } finally { clearTimeout(timer); }
    })();
  }
  return detected;
}
export const detectLive = detectBackend;
export function setMode(mode) { mcpState.set({ mode }); mcp.resetSessions(); }
