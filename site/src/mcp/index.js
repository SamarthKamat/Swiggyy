// MCP hub: one McpClient per Swiggy server, switchable between the simulated and live transports.
import { McpClient, fetchTransport } from './client.js';
import { simTransport } from './sim/index.js';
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
export const mcpState = createStore({ mode: 'sim', live: { available: false, authenticated: false, allowWrites: false }, speed: 1 });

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
const transportName = (server) => (mcpState.get().mode === 'live' && server !== 'campusrun' ? 'live' : 'sim');

const sim = simTransport({ speed: () => mcpState.get().speed });
const live = fetchTransport();
const clients = {};
function client(server) {
  const mode = transportName(server);
  const key = `${server}:${mode}`;
  if (!clients[key]) {
    clients[key] = new McpClient({
      server, transport: mode === 'live' ? live : sim,
      url: mode === 'live' ? `/mcp/${server}` : SERVERS[server].url,
      onTraffic, now: () => performance.now(),
    });
  }
  return clients[key];
}
export const mcp = {
  call: (server, tool, args = {}, opts) => client(server).callTool(tool, args, opts),
  list: (server) => client(server).listTools(),
  init: (server) => client(server).ensureInitialized(),
  clearLog: () => inspector.set({ entries: [], counts: { food: 0, im: 0, dineout: 0, scenes: 0, campusrun: 0 } }),
  resetSessions: () => { for (const k of Object.keys(clients)) delete clients[k]; },
};

/** When served by server/server.mjs, discover whether live Swiggy MCP is available. */
export async function detectLive() {
  if (typeof location === 'undefined' || location.protocol === 'file:') return;
  try {
    const r = await fetch('/api/config', { cache: 'no-store' });
    if (!r.ok) return;
    const c = await r.json();
    mcpState.set({ live: { available: true, authenticated: !!c.authenticated, allowWrites: !!c.allowWrites, base: c.base } });
    if (c.authenticated && /[?&]live=1/.test(location.hash + location.search)) mcpState.set({ mode: 'live' });
  } catch { /* static hosting: simulated mode only */ }
}
export function setMode(mode) { mcpState.set({ mode }); mcp.resetSessions(); }
