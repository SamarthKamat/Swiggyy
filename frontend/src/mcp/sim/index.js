// Simulated transport: routes MCP HTTP POSTs to in-browser virtual servers with realistic latency.
import { food } from './food.js';
import { im } from './im.js';
import { dineout } from './dineout.js';
import { scenes } from './scenes.js';
import { campusrun } from './campusrun.js';
import { rng } from '../../lib/rng.js';
export { world, resetWorld } from './world.js';
export const VIRTUAL = { food, im, dineout, scenes, campusrun };
const LAT = { initialize: [90, 160], 'notifications/initialized': [40, 70], 'tools/list': [100, 180] };
const TOOL_LAT = { search_restaurants: [380, 560], search_menu: [260, 420], get_restaurant_menu: [240, 380], update_food_cart: [220, 340], get_food_cart: [160, 240], place_food_order: [420, 600], check_payment_status: [520, 700], search_products: [220, 340], get_available_slots: [300, 460], book_table: [380, 520] };
const toHeaders = (h) => { const m = new Map(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v])); return { get: (k) => m.get(k.toLowerCase()) ?? null }; };
export function simTransport({ speed = () => 1 } = {}) {
  return {
    async post(url, body) {
      const name = url.replace(/\/+$/, '').split('/').pop();
      const srv = VIRTUAL[name];
      let m = {}; try { m = JSON.parse(body); } catch {}
      const range = (m.method === 'tools/call' && TOOL_LAT[m.params && m.params.name]) || LAT[m.method] || [140, 300];
      await new Promise((r) => setTimeout(r, rng.range(range[0], range[1]) * speed()));
      if (!srv) return { status: 404, headers: toHeaders({ 'content-type': 'text/plain' }), text: async () => 'Not found' };
      const res = srv.handle(body);
      return { status: res.status, headers: toHeaders(res.headers), text: async () => res.body };
    },
  };
}
