// npm test
//  1. Every simulated Swiggy MCP tool (food 20 · im 16 · dineout 11 · scenes 15 · campusrun 7 = 69) over real
//     Streamable HTTP (server/mock-mcp.mjs) with the prototype's own McpClient.
//  2. The Food UPI payment flow and its guard rails (single-restaurant cart, vegFilter 0/1, confirm_order arguments).
//  3. Protocol behaviour: notifications, JSON-RPC errors, headers, lost sessions, retries (never for orders).
//  4. The live-mode proxy (server/server.mjs): OAuth 2.1 + PKCE sign-in, token refresh, tokens kept out of the
//     browser, logs and disk, and the dry-run guard on order-placing tools unless --allow-real-orders.
//  5. qa/flow.mjs: every prototype flow on the simulation.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startMock } from './mock-mcp.mjs';
import { startServer, DRY_RUN_TOOLS } from './server.mjs';
import { McpClient, McpError, fetchTransport, PROTOCOL_VERSION } from '../src/mcp/client.js';
import { POD_MEMBERS, PLACES, RESTAURANT_BY_ID, ITEM_BY_ID, RUN_TIMING } from '../src/data/goa.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVERS = ['food', 'im', 'dineout', 'scenes', 'campusrun'];
const EXPECTED_TOOLS = { food: 20, im: 16, dineout: 11, scenes: 15, campusrun: 7 };
const HUB = 'addr_hub_mapusa';
const LAT = PLACES.hub.lat, LNG = PLACES.hub.lng;
const results = []; let section = '';
async function test(name, fn) {
  const t0 = performance.now();
  try { await fn(); results.push({ section, name, ok: true }); console.log(`  ✓ ${name} \x1b[2m(${Math.round(performance.now() - t0)} ms)\x1b[0m`); }
  catch (e) { results.push({ section, name, ok: false, err: e }); console.log(`  ✗ ${name}\n      ${String(e && e.stack || e).split('\n').slice(0, 4).join('\n      ')}`); }
}
const group = (name) => { section = name; console.log(`\n${name}`); };
const rejects = async (p, check) => { try { await p; } catch (e) { if (check) check(e); return e; } throw new assert.AssertionError({ message: 'expected the call to fail' }); };
const client = (base, server, extra = {}) => new McpClient({ url: `${base}/${server}`, server, transport: fetchTransport(), retries: 2, ...extra });
const rawPost = (url, body, headers = {}) => fetch(url, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': PROTOCOL_VERSION, ...headers } });
const getManual = (url) => fetch(url.replace('//localhost:', '//127.0.0.1:'), { redirect: 'manual' });
const sinceFiles = (dir, t0, skip = new Set(['node_modules', '.git', 'dist', 'shots'])) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...sinceFiles(p, t0, skip)); else if (fs.statSync(p).mtimeMs >= t0) out.push(path.relative(ROOT, p));
  }
  return out;
};
/** browser-side OAuth dance against server.mjs → mock authorization server (auto-approves) */
async function signIn(srv) {
  const login = await getManual(`${srv.url}/auth/login`);
  assert.equal(login.status, 302, 'login redirects to the authorization server');
  const authz = new URL(login.headers.get('location'));
  assert.equal(authz.searchParams.get('code_challenge_method'), 'S256');
  assert.match(authz.searchParams.get('code_challenge') || '', /^[A-Za-z0-9_-]{43}$/);
  assert.ok(authz.searchParams.get('state') && authz.searchParams.get('client_id'));
  assert.equal(authz.searchParams.get('redirect_uri'), `${srv.url}/auth/callback`);
  const approve = await getManual(authz.toString());
  assert.equal(approve.status, 302);
  const cb = approve.headers.get('location');
  assert.ok(cb.startsWith(`${srv.url}/auth/callback?`), `callback ${cb}`);
  const done = await getManual(cb);
  assert.equal(done.status, 302); assert.equal(done.headers.get('location'), '/#/app?live=1');
  return { authz, cb };
}

const tStart = Date.now();
console.log(`CampusRun · npm test (Node ${process.version})`);
const mock = await startMock();
const C = Object.fromEntries(SERVERS.map((s) => [s, client(mock.url, s)]));

// ───────────────────────────────── 1 · tools ─────────────────────────────────
group('1 · Every simulated Swiggy MCP tool over Streamable HTTP');
const listed = {};
await test('initialize + notifications/initialized on all five servers (Mcp-Session-Id issued)', async () => {
  for (const s of SERVERS) {
    const r = await C[s].ensureInitialized();
    assert.equal(r.protocolVersion, PROTOCOL_VERSION); assert.equal(r.serverInfo.name, `swiggy-${s}`);
    assert.ok(C[s].sessionId, `${s} session id`);
  }
});
await test('tools/list: food 20 · im 16 · dineout 11 · scenes 15 · campusrun 7 = 69, each with a JSON Schema', async () => {
  for (const s of SERVERS) {
    const tools = await C[s].listTools(); listed[s] = tools.map((t) => t.name);
    assert.equal(tools.length, EXPECTED_TOOLS[s], `${s} tool count`);
    for (const t of tools) { assert.equal(t.inputSchema.type, 'object', `${s}.${t.name} schema`); assert.ok(Array.isArray(t.inputSchema.required)); assert.equal(typeof t.annotations.readOnlyHint, 'boolean'); }
  }
  assert.equal(Object.values(listed).flat().length, 69);
});
const called = new Map(); // "server.tool" -> data
const call = async (s, tool, args = {}) => { const r = await C[s].callTool(tool, args); called.set(`${s}.${tool}`, r.data); return r.data; };
const ctx = {};
await test('food: all 20 tools (search → single-restaurant cart → coupon → UPI pay → confirm → track → addresses)', async () => {
  const ad = await call('food', 'get_addresses', {}); assert.ok(ad.addresses.some((a) => a.id === HUB));
  const sr = await call('food', 'search_restaurants', { query: 'thali', addressId: HUB }); assert.ok(sr.restaurants.length > 0);
  const menu = await call('food', 'get_restaurant_menu', { restaurantId: 'rr_102', addressId: HUB }); assert.ok(menu);
  const sm = await call('food', 'search_menu', { query: 'paneer', addressId: HUB, vegFilter: 1 }); assert.ok(sm);
  await call('food', 'update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: 'rr_102_1', quantity: 2, variants: [], addons: [] }], addressId: HUB, restaurantName: 'Mapusa Masala House' });
  const cart = await call('food', 'get_food_cart', { addressId: HUB }); assert.equal(cart.items[0].quantity, 2); assert.ok(cart.bill.toPay > 0);
  const cps = await call('food', 'fetch_food_coupons', { restaurantId: 'rr_102', addressId: HUB }); assert.ok(cps.bestCoupons.some((c) => c.code === 'RUNFIRST'));
  await call('food', 'apply_food_coupon', { couponCode: 'RUNFIRST', addressId: HUB, cartId: cart.cartId });
  const po = await call('food', 'get_payment_options', { addressId: HUB }); assert.ok(JSON.stringify(po).includes('gpay://upi/'));
  const o = await call('food', 'place_food_order', { addressId: HUB, paymentMethod: 'UPI', intentApp: 'gpay://upi/' });
  assert.equal(o.status, 'PENDING_PAYMENT'); assert.ok(o.orderId && o.paasId); ctx.foodOrder = o;
  let ps; for (let i = 0; i < 3; i++) { ps = await call('food', 'check_payment_status', { paasId: o.paasId, orderId: o.orderId, addressId: HUB, cartId: o.cartId, lat: LAT, lng: LNG }); if (ps.status === 'success') break; }
  assert.equal(ps.status, 'success');
  const conf = await call('food', 'confirm_order', { orderId: o.orderId, addressId: HUB, lat: LAT, lng: LNG, cartId: o.cartId }); assert.equal(conf.status, 'PLACED');
  const tr = await call('food', 'track_food_order', { orderId: o.orderId }); assert.equal(tr.orders[0].orderId, o.orderId);
  await call('food', 'get_food_delivery_status', { orderId: o.orderId });
  const ords = await call('food', 'get_food_orders', { addressId: HUB }); assert.ok(ords.orders.some((x) => x.orderId === o.orderId));
  await call('food', 'get_food_order_details', { orderId: o.orderId });
  const na = await call('food', 'create_address', { fullAddress: 'Block C, GIM, Poriem, Sattari, Goa 403505', addressLine: 'Block C, Wing 2', addressLine2: 'GIM campus', city: 'Sanquelim', postalCode: '403505', addressCategory: 'Other', userName: 'Test Student', userPhone: '9000000000' });
  assert.ok(na.addressId);
  await call('food', 'delete_address', { addressId: na.addressId });
  await call('food', 'flush_food_cart', {});
  await call('food', 'report_error', { tool: 'search_menu', errorMessage: 'test report', domain: 'food' });
});
await test('im: all 16 tools (search variants → cart → checkout → confirm → track → addresses)', async () => {
  await call('im', 'get_addresses', {});
  const sp = await call('im', 'search_products', { query: 'cold coffee', addressId: HUB });
  const v = sp.products[0].variations[0]; assert.ok(v.spinId && v.price.offerPrice > 0);
  await call('im', 'your_go_to_items', { addressId: HUB });
  await call('im', 'update_cart', { items: [{ spinId: v.spinId, skuId: v.skuId, quantity: 2 }], selectedAddressId: HUB });
  const cart = await call('im', 'get_cart', {}); assert.equal(cart.items[0].quantity, 2);
  await call('im', 'get_payment_options', { addressId: HUB });
  const co = await call('im', 'checkout', { addressId: HUB, paymentMethod: 'SwiggyPay' }); const id = co.orders[0].orderId; assert.match(id, /^IM-/);
  await call('im', 'check_payment_status', { paasId: 'paas-im-test', orderId: id });
  await call('im', 'confirm_order', { orderId: id, paasId: 'paas-im-test' });
  const go = await call('im', 'get_orders', {}); assert.ok(go.orders.some((x) => x.orderId === id));
  await call('im', 'track_order', { orderId: id, lat: LAT, lng: LNG });
  await call('im', 'get_delivery_status', { orderId: id, addressId: HUB });
  const na = await call('im', 'create_address', { fullAddress: 'Block C, GIM', addressLine: 'Block C', addressLine2: 'GIM', city: 'Sanquelim', postalCode: '403505', addressCategory: 'Other', userName: 'Test Student', userPhone: '9000000000' });
  await call('im', 'delete_address', { addressId: na.addressId });
  await call('im', 'clear_cart', {});
  await call('im', 'report_error', { tool: 'checkout', errorMessage: 'test report' });
});
await test('dineout: all 11 tools (search → slots with FREE/PAID deals → cart → book → status → pay)', async () => {
  const geo = { latitude: PLACES.gim.lat, longitude: PLACES.gim.lng };
  const sr = await call('dineout', 'search_restaurants_dineout', { query: 'Goan', ...geo }); assert.ok(sr.restaurants.length);
  await call('dineout', 'get_restaurant_details', { restaurantId: 'do_201', ...geo });
  await call('dineout', 'render_restaurants_dineout', { restaurantIds: ['do_201'], searches: [] });
  const sl = await call('dineout', 'get_available_slots', { restaurantId: 'do_201', date: '2026-12-19', ...geo });
  const slot = sl.days[1].slots.find((x) => x.slotGroupName === 'Dinner');
  const free = slot.deals.find((d) => d.isFree), paid = slot.deals.find((d) => !d.isFree); assert.ok(free && paid);
  await call('dineout', 'create_cart', { restaurantId: 'do_201', cartType: 'DEAL', ...geo, slotId: slot.slotId, itemId: paid.itemId, reservationTime: slot.reservationTime, guestCount: 4, billAmount: paid.bookingPrice });
  const b = await call('dineout', 'book_table', { restaurantId: 'do_201', slotId: slot.slotId, itemId: free.itemId, reservationTime: slot.reservationTime, guestCount: 4, ...geo });
  assert.equal(b.status, 'CONFIRMED');
  const bs = await call('dineout', 'get_booking_status', { orderId: b.orderId }); assert.equal(bs.status, 'CONFIRMED');
  await call('dineout', 'get_payment_options', {});
  await call('dineout', 'check_payment_status', { paasId: 'paas-do-test', orderId: b.orderId });
  await call('dineout', 'confirm_order', { orderId: b.orderId, paasId: 'paas-do-test' });
  await call('dineout', 'report_error', { tool: 'book_table', errorMessage: 'test report' });
});
await test('scenes: all 15 tools (discover → venue → shows → ticket cart → UPI → confirm → booking status)', async () => {
  const geo = { latitude: PLACES.gim.lat, longitude: PLACES.gim.lng };
  const ev = await call('scenes', 'discover_events', geo); const e = ev.events[0]; assert.ok(e.eventId);
  await call('scenes', 'search_events', { query: e.title.split(' ')[0], ...geo });
  await call('scenes', 'get_events_collection', { collectionIdentifier: '103', ...geo });
  const d = await call('scenes', 'get_event_details', { eventId: e.eventId, ...geo }); assert.ok(d.venueId);
  await call('scenes', 'get_event_venue_info', { eventId: e.eventId, venueId: d.venueId, ...geo });
  const sh = await call('scenes', 'list_event_shows', { eventId: e.eventId, venueId: d.venueId, ...geo }); const show = sh.shows[0];
  const cart = await call('scenes', 'create_event_cart', { venueId: d.venueId, showId: show.showId, ticketId: show.tickets[0].ticketId, showTime: show.showTime, guestCount: 4, ...geo });
  await call('scenes', 'get_event_cart', { cartKey: cart.cartKey, ...geo });
  await call('scenes', 'get_payment_options', { cartKey: cart.cartKey });
  const o = await call('scenes', 'place_event_order', { cartKey: cart.cartKey, paymentMethod: 'UPI', intentApp: 'phonepe://pay' }); assert.equal(o.status, 'PENDING_PAYMENT');
  await call('scenes', 'check_payment_status', { paasId: o.paasId, orderId: o.orderId });
  await call('scenes', 'confirm_order', { orderId: o.orderId, paasId: o.paasId });
  await call('scenes', 'get_event_booking_status', { orderId: o.orderId });
  await call('scenes', 'get_saved_locations', geo);
  await call('scenes', 'report_error', { tool: 'place_event_order', errorMessage: 'test report' });
});
await test('campusrun (proposed): all 7 tools; every run departs 7 min after cut-off and reaches the gate 3 min early', async () => {
  const sl = await call('campusrun', 'get_run_slots', { campusId: 'gim' }); assert.equal(sl.slots.length, 3);
  for (const s of sl.slots) {
    assert.equal(s.departsAt - s.cutoffAt, RUN_TIMING.departAfterCutoffMin * 60000, `${s.name} departs cut-off + 7 min`);
    assert.equal(s.arrivesAt - s.atGateAt, RUN_TIMING.gateBeforeSlotMin * 60000, `${s.name} at the gate 3 min before the slot`);
    assert.equal(s.atGateAt - s.departsAt, RUN_TIMING.lineHaulMin * 60000, `${s.name} 35-min line-haul`);
  }
  const fmt = (t) => new Date(t + 5.5 * 3600e3).toISOString().slice(11, 16);
  const dn = sl.slots.find((s) => s.slotId === 'run_dinner');
  assert.deepEqual([fmt(dn.cutoffAt), fmt(dn.departsAt), fmt(dn.atGateAt), fmt(dn.arrivesAt)], ['19:45', '19:52', '20:27', '20:30']);
  await call('campusrun', 'get_run_menu', { campusId: 'gim', slotId: 'run_dinner' });
  const pod = await call('campusrun', 'create_wing_pod', { slotId: 'run_dinner', wing: 'Block C · Wing 2', captainName: 'Ananya' });
  for (const m of POD_MEMBERS.slice(1)) await call('campusrun', 'join_wing_pod', { podId: pod.podId, memberName: m.name });
  const split = await call('campusrun', 'split_bill', { podId: pod.podId, shares: POD_MEMBERS.map((m, i) => ({ memberId: m.id, amount: 150 + i * 10 })), sharedAmount: 120, billTotal: 803 });
  assert.equal(split.lines.reduce((a, b) => a + b.amount, 0), 803); assert.ok(split.lines.filter((l) => l.upiLink).length === 3);
  const cub = await call('campusrun', 'assign_shelf_cubby', { orderId: ctx.foodOrder.orderId, podId: pod.podId }); assert.deepEqual([cub.cubby, cub.otp], ['C-14', '4821']);
  const st = await call('campusrun', 'get_run_status', { slotId: 'run_dinner' }); assert.equal(st.departsText, '7:52 PM'); assert.equal(st.lineHaulKm, 30);
});
await test('coverage: every one of the 69 listed tools was called successfully', () => {
  const missing = SERVERS.flatMap((s) => listed[s].filter((t) => !called.has(`${s}.${t}`)).map((t) => `${s}.${t}`));
  assert.deepEqual(missing, []); assert.equal(called.size, 69);
});

// ───────────────────────────── 2 · payment flow ─────────────────────────────
group('2 · Food UPI payment flow and guard rails');
await test('reset world', () => { mock.reset(); });
await test('get_payment_options → place_food_order → PENDING_PAYMENT → check_payment_status (2 polls) → confirm_order', async () => {
  await C.food.callTool('update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: 'rr_102_1', quantity: 4 }], addressId: HUB });
  const po = (await C.food.callTool('get_payment_options', { addressId: HUB })).data;
  const upi = JSON.stringify(po); for (const app of ['gpay://upi/', 'phonepe://pay', 'paytmmp://pay']) assert.ok(upi.includes(app), app);
  const o = (await C.food.callTool('place_food_order', { addressId: HUB, paymentMethod: 'UPI', intentApp: 'phonepe://pay' })).data;
  assert.equal(o.status, 'PENDING_PAYMENT'); assert.ok(o.pollingIntervalInMs > 0);
  await rejects(C.food.callTool('confirm_order', { orderId: o.orderId, addressId: HUB, lat: LAT, lng: LNG }), (e) => { assert.equal(e.kind, 'tool'); assert.match(e.message, /pay/i); });
  await rejects(C.food.callTool('confirm_order', { orderId: o.orderId, addressId: HUB, lng: LNG }), (e) => { assert.equal(e.kind, 'tool'); assert.match(e.message, /Missing required parameter: lat/); });
  const p1 = (await C.food.callTool('check_payment_status', { paasId: o.paasId, orderId: o.orderId })).data;
  const p2 = (await C.food.callTool('check_payment_status', { paasId: o.paasId, orderId: o.orderId })).data;
  assert.notEqual(p1.status, 'success'); assert.equal(p2.status, 'success');
  const c1 = (await C.food.callTool('confirm_order', { orderId: o.orderId, addressId: HUB, lat: LAT, lng: LNG, cartId: o.cartId })).data;
  assert.equal(c1.status, 'PLACED'); assert.equal(c1.dropAt, 'GIM Gate Shelf');
  const c2 = (await C.food.callTool('confirm_order', { orderId: o.orderId, addressId: HUB, lat: LAT, lng: LNG })).data;
  assert.equal(c2.alreadyConfirmed, true, 'a repeated confirm does not place a second order');
});
await test('search_menu: vegFilter must be 0 or 1', async () => {
  await rejects(C.food.callTool('search_menu', { query: 'chicken', addressId: HUB, vegFilter: 2 }), (e) => assert.match(e.message, /vegFilter must be 0 or 1/));
  await C.food.callTool('search_menu', { query: 'chicken', addressId: HUB, vegFilter: 0 });
});
await test('update_food_cart: a dish from another restaurant is refused (single-restaurant cart)', async () => {
  const other = Object.values(ITEM_BY_ID).find((i) => i.restaurantId !== 'rr_102');
  await rejects(C.food.callTool('update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: other.id, quantity: 1 }], addressId: HUB }), (e) => assert.match(e.message, new RegExp(`not on ${RESTAURANT_BY_ID.rr_102.name}`)));
});
await test('apply_food_coupon: an unknown code is refused; place_food_order on an empty cart is refused', async () => {
  await rejects(C.food.callTool('apply_food_coupon', { couponCode: 'CAMPUS40', addressId: HUB }), (e) => assert.match(e.message, /not valid/));
  await C.food.callTool('flush_food_cart', {});
  await rejects(C.food.callTool('place_food_order', { addressId: HUB, paymentMethod: 'UPI' }), (e) => assert.match(e.message, /empty/i));
});

// ──────────────────────────────── 3 · protocol ───────────────────────────────
group('3 · Streamable HTTP protocol behaviour');
const sid = () => C.campusrun.sessionId;
await test('a notification is accepted with 202 and no body', async () => {
  const r = await rawPost(`${mock.url}/campusrun`, { jsonrpc: '2.0', method: 'notifications/initialized' }, { 'mcp-session-id': sid() });
  assert.equal(r.status, 202); assert.equal(await r.text(), '');
});
await test('unknown method → -32601; unknown tool → -32602 (McpError "invalid")', async () => {
  const j = await (await rawPost(`${mock.url}/campusrun`, { jsonrpc: '2.0', id: 9, method: 'resources/teleport' }, { 'mcp-session-id': sid() })).json();
  assert.equal(j.error.code, -32601);
  await rejects(C.campusrun.callTool('summon_dinner', {}), (e) => { assert.ok(e instanceof McpError); assert.equal(e.kind, 'invalid'); assert.equal(e.code, -32602); });
});
await test('malformed JSON → HTTP 400 with -32700', async () => {
  const r = await rawPost(`${mock.url}/campusrun`, '{"jsonrpc": "2.0", "id": 1, "method": ', { 'mcp-session-id': sid() });
  assert.equal(r.status, 400); assert.equal((await r.json()).error.code, -32700);
});
await test('header checks: Accept without text/event-stream → 406; unknown MCP-Protocol-Version → 400; no session → 400', async () => {
  assert.equal((await rawPost(`${mock.url}/campusrun`, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { accept: 'application/json', 'mcp-session-id': sid() })).status, 406);
  assert.equal((await rawPost(`${mock.url}/campusrun`, { jsonrpc: '2.0', id: 1, method: 'tools/list' }, { 'mcp-protocol-version': '1999-01-01', 'mcp-session-id': sid() })).status, 400);
  assert.equal((await rawPost(`${mock.url}/campusrun`, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 400);
});
await test('a session the server forgot (404) → the client re-initialises once and replays the call', async () => {
  const before = sid(); mock.dropSessions();
  const r = await C.campusrun.callTool('get_run_slots', { campusId: 'gim' });
  assert.equal(r.data.slots.length, 3); assert.notEqual(sid(), before);
  for (const s of SERVERS) if (s !== 'campusrun') await C[s].callTool(s === 'food' ? 'get_food_cart' : s === 'im' ? 'get_cart' : s === 'dineout' ? 'get_payment_options' : 'get_saved_locations', s === 'food' ? { addressId: HUB } : {});
});
await test('HTTP 500 on a read-only tool is retried (exponential back-off)', async () => {
  const n0 = mock.calls.filter((c) => c.tool === 'get_run_status').length;
  mock.fault({ status: 500, tool: 'get_run_status' });
  const r = await C.campusrun.callTool('get_run_status', { slotId: 'run_dinner' });
  assert.ok(r.data.stage); assert.equal(mock.calls.filter((c) => c.tool === 'get_run_status').length - n0, 2);
});
await test('HTTP 500 on place_food_order is NOT retried (non-idempotent: may have placed an order)', async () => {
  await C.food.callTool('update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: 'rr_102_1', quantity: 1 }], addressId: HUB });
  const n0 = mock.calls.filter((c) => c.tool === 'place_food_order').length;
  mock.fault({ status: 500, tool: 'place_food_order' });
  await rejects(C.food.callTool('place_food_order', { addressId: HUB, paymentMethod: 'UPI' }), (e) => assert.equal(e.kind, 'transient'));
  assert.equal(mock.calls.filter((c) => c.tool === 'place_food_order').length - n0, 1);
});
await test('HTTP 429 surfaces as rate_limited with Retry-After', async () => {
  mock.fault({ status: 429, tool: 'get_run_menu' });
  await rejects(C.campusrun.callTool('get_run_menu', { campusId: 'gim', slotId: 'run_dinner' }), (e) => { assert.equal(e.kind, 'rate_limited'); assert.equal(e.retryAfter, 1); });
});

// ─────────────────────────────── 4 · live proxy ───────────────────────────────
group('4 · Live-mode proxy (server/server.mjs): OAuth 2.1 + PKCE, refresh, dry-run guard');
const upstream = await startMock({ requireAuth: true });
const logs = []; const origLog = console.log; const origErr = console.error;
const srv = await startServer({ port: 0, upstream: upstream.url, quiet: false, dist: path.join(ROOT, 'dist') });
console.log = (...a) => { const line = a.join(' '); if (/^ {2}(signed in|dry run)/.test(line)) logs.push(line); else origLog(...a); };
console.error = (...a) => { logs.push(a.join(' ')); origErr(...a); };
const P = Object.fromEntries(SERVERS.map((s) => [s, new McpClient({ url: `${srv.url.replace('//localhost:', '//127.0.0.1:')}/mcp/${s}`, server: s, transport: fetchTransport() })]));
const tProxy = Date.now();
await test('the upstream itself rejects unauthenticated calls with 401 / -32001 (McpError "auth")', async () => {
  await rejects(client(upstream.url, 'food').ensureInitialized(), (e) => assert.equal(e.kind, 'auth'));
});
await test('/api/config before sign-in: not authenticated, writes off, the seven order and address tools are dry runs', async () => {
  const c = await (await getManual(`${srv.url}/api/config`)).json();
  assert.equal(c.authenticated, false); assert.equal(c.allowWrites, false); assert.equal(c.base, upstream.url);
  assert.deepEqual(new Set(c.dryRunTools), DRY_RUN_TOOLS);
});
await test('MCP through the proxy before sign-in → 401 / -32001', async () => {
  await rejects(P.food.ensureInitialized(), (e) => { assert.equal(e.kind, 'auth'); assert.equal(e.status, 401); });
});
await test('sign-in: dynamic client registration → authorize with PKCE S256 + state → callback → token (server memory only)', async () => {
  await signIn(srv);
  const c = await (await getManual(`${srv.url}/api/config`)).json(); assert.equal(c.authenticated, true);
});
await test('callback with an unknown state is refused', async () => {
  const r = await getManual(`${srv.url}/auth/callback?code=abc&state=forged`); assert.equal(r.status, 400);
});
await test('MCP through the proxy: sessions, tools/list and tool calls reach Swiggy with the bearer token', async () => {
  for (const s of SERVERS) { await P[s].ensureInitialized(); assert.equal((await P[s].listTools()).length, EXPECTED_TOOLS[s]); }
  await P.food.callTool('update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: 'rr_102_1', quantity: 2 }], addressId: HUB });
  const cart = (await P.food.callTool('get_food_cart', { addressId: HUB })).data; assert.equal(cart.items[0].quantity, 2);
  assert.ok(upstream.calls.some((c) => c.tool === 'get_food_cart'));
});
await test('dry run: place_food_order, confirm_order, checkout, book_table, place_event_order, create/delete_address never reach Swiggy', async () => {
  const n0 = upstream.calls.length;
  const o = (await P.food.callTool('place_food_order', { addressId: HUB, paymentMethod: 'UPI', intentApp: 'gpay://upi/' })).data;
  assert.equal(o.dryRun, true); assert.equal(o.status, 'DRY_RUN'); assert.equal(o.wouldSend.intentApp, 'gpay://upi/');
  await P.food.callTool('confirm_order', { orderId: o.orderId, addressId: HUB, lat: LAT, lng: LNG });
  await P.food.callTool('create_address', { fullAddress: 'x', addressLine: 'x', addressLine2: 'x', city: 'x', postalCode: '403505', addressCategory: 'Other', userName: 'x', userPhone: '9000000000' });
  await P.food.callTool('delete_address', { addressId: 'addr_x' });
  await P.im.callTool('checkout', { addressId: HUB, paymentMethod: 'SwiggyPay' });
  await P.dineout.callTool('book_table', { restaurantId: 'do_201', slotId: 's', itemId: 'i', reservationTime: 1, guestCount: 4, latitude: 1, longitude: 1 });
  await P.scenes.callTool('place_event_order', { cartKey: 'k', paymentMethod: 'UPI' });
  assert.equal(upstream.calls.length, n0, 'no tools/call reached the upstream');
  const raw = await rawPost(`${srv.url.replace('//localhost:', '//127.0.0.1:')}/mcp/food`, { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'place_food_order', arguments: { addressId: HUB } } }, { 'mcp-session-id': P.food.sessionId });
  assert.equal(raw.headers.get('x-campusrun-dry-run'), '1');
});
await test('expired access token: the proxy refreshes once (refresh-token rotation) and replays the call', async () => {
  upstream.expireTokens();
  const r = await P.campusrun.callTool('get_run_slots', { campusId: 'gim' }); assert.equal(r.data.slots.length, 3);
  const c = await (await getManual(`${srv.url}/api/config`)).json(); assert.equal(c.authenticated, true);
});
await test('--allow-real-orders: place_food_order reaches Swiggy (after its own sign-in)', async () => {
  const srv2 = await startServer({ port: 0, upstream: upstream.url, allowWrites: true, quiet: true });
  try {
    assert.equal((await (await getManual(`${srv2.url}/api/config`)).json()).allowWrites, true);
    await signIn(srv2);
    const c2 = new McpClient({ url: `${srv2.url.replace('//localhost:', '//127.0.0.1:')}/mcp/food`, server: 'food', transport: fetchTransport() });
    await c2.callTool('update_food_cart', { restaurantId: 'rr_102', cartItems: [{ menu_item_id: 'rr_102_1', quantity: 1 }], addressId: HUB });
    const n0 = upstream.calls.filter((c) => c.tool === 'place_food_order').length;
    const o = (await c2.callTool('place_food_order', { addressId: HUB, paymentMethod: 'UPI', intentApp: 'gpay://upi/' })).data;
    assert.equal(o.status, 'PENDING_PAYMENT'); assert.equal(upstream.calls.filter((c) => c.tool === 'place_food_order').length - n0, 1);
  } finally { await srv2.close(); }
});
await test('tokens never reach the browser or the logs; nothing is written to disk', async () => {
  const toks = upstream.issuedTokens(); assert.ok(toks.length >= 4, 'tokens were issued');
  const seen = [await (await getManual(`${srv.url}/api/config`)).text(), (await getManual(`${srv.url}/auth/login`)).headers.get('location'), logs.join('\n')].join('\n');
  for (const t of toks) assert.ok(!seen.includes(t), 'token leaked');
  assert.deepEqual(sinceFiles(ROOT, tProxy), []);
});
await test('static: serves dist/index.html, blocks path traversal', async () => {
  if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.log('    (dist/ not built: skipped)'); return; }
  const r = await getManual(`${srv.url}/`); assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/html/);
  const port = new URL(srv.url).port;
  const status = await new Promise((res) => http.get({ host: '127.0.0.1', port, path: '/..%2fpackage.json' }, (x) => { x.resume(); res(x.statusCode); }));
  assert.equal(status, 403);
});
await test('logout forgets the token', async () => {
  await getManual(`${srv.url}/auth/logout`);
  assert.equal((await (await getManual(`${srv.url}/api/config`)).json()).authenticated, false);
  await rejects(P.food.callTool('get_food_cart', { addressId: HUB }), (e) => assert.equal(e.kind, 'auth'));
});
console.log = origLog; console.error = origErr;
await srv.close(); await upstream.close(); await mock.close();

// ─────────────────────────────── 5 · app flows ───────────────────────────────
group('5 · Prototype flows on the simulation (qa/flow.mjs)');
await test('node qa/flow.mjs exits 0', async () => {
  const out = await new Promise((res) => { const p = spawn(process.execPath, [path.join(ROOT, 'qa/flow.mjs')], { cwd: ROOT }); let s = ''; p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; }); p.on('close', (code) => res({ code, s })); });
  const oks = out.s.split('\n').filter((l) => l.includes('ok ·'));
  for (const l of oks) console.log(`      ${l.trim()}`);
  assert.equal(out.code, 0, out.s.slice(-800));
});

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed in ${((Date.now() - tStart) / 1000).toFixed(1)} s${failed.length ? ` · ${failed.length} FAILED` : ''}`);
for (const f of failed) console.log(`  ✗ [${f.section}] ${f.name}: ${f.err && f.err.message}`);
process.exit(failed.length ? 1 : 0);
