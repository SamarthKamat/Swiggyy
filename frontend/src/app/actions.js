// App flows. Every data change goes through the Swiggy MCP layer (simulated or live) so the Inspector
// shows the real tool sequence an agent or app would use.
import { mcp } from '../mcp/index.js';
import { world, resetWorld } from '../mcp/sim/index.js';
import { appStore, patchApp, setScreen, toast, ui, initialApp, runStore } from '../state.js';
import { sleep, tween, easeInOut } from '../lib/sleep.js';
import { clock } from '../lib/clock.js';
import { rng } from '../lib/rng.js';
import { PLACES, POD_MEMBERS, RESTAURANT_BY_ID, DINEOUT, EVENTS, RUN_STAGE_P as SP } from '../data/goa.js';
import { parsePrompt, bestCartFor, describeLines, RUN_FEE } from './planner.js';
import { worldAPI } from '../three/api.js';

export const HUB = 'addr_hub_mapusa';
export const SHELF = 'addr_gim_shelf';
export const DEFAULT_PROMPT = 'Dinner for 4 under ₹900, 1 non-veg';
const get = () => appStore.get();
const busy = new Set();
/** run a flow at most once at a time (double taps and overlapping demo calls are ignored) */
const once = (key, fn) => async (...a) => { if (busy.has(key)) return undefined; busy.add(key); try { return await fn(...a); } finally { busy.delete(key); } };

export function resetAll() {
  resetWorld(); mcp.clearLog(); mcp.resetSessions(); mcp.resetSimulation(); rng.reseed(20261218); clock.reset(); busy.clear();
  appStore.set(initialApp()); runStore.set({ progress: 0, stage: 'CUTOFF' });
  ui.set({ panel: '3d', autoPanel: true });
  worldAPI.reset();
}

// ---------- 1 · onboarding ----------
export const onboardVerify = once('verify', async () => {
  if (get().onboard.verified) return;
  patchApp((s) => ({ onboard: { ...s.onboard, step: 1, verifying: true } }));
  await sleep(1100);
  patchApp((s) => ({ onboard: { ...s.onboard, verified: true, verifying: false } }));
  toast('Student Rewards verified · GIM, PGDM 2026–28');
});
export const onboardLocate = once('locate', async () => {
  if (get().onboard.inRange) return;
  patchApp((s) => ({ onboard: { ...s.onboard, step: 2, locating: true } }));
  const a = await mcp.call('food', 'get_addresses', {});
  patchApp(() => ({ addresses: a.data.addresses }));
  const r = await mcp.call('food', 'search_restaurants', { query: 'dinner', addressId: SHELF });
  patchApp((s) => ({ onboard: { ...s.onboard, located: true, unserviceable: r.data.total, unserviceableMsg: r.message } }));
  await sleep(1300);
  const m = await mcp.call('campusrun', 'get_run_menu', { campusId: 'gim', slotId: 'run_dinner' });
  patchApp((s) => ({ onboard: { ...s.onboard, inRange: true, locating: false, runMenuCount: m.data.restaurants.length } }));
});
export async function finishOnboarding() {
  setScreen('home');
  await loadHome();
}
/** demo helper: the whole onboarding, ending on Home with data loaded */
export async function onboard() {
  if (get().screen !== 'onboarding') setScreen('onboarding');
  await sleep(500); await onboardVerify();
  await sleep(600); await onboardLocate();
  await sleep(1400); await finishOnboarding();
  await sleep(700);
}

// ---------- 2 · home ----------
export const loadHome = once('home', async () => {
  if (get().restaurants.length && get().slots.length) return;
  patchApp(() => ({ restaurantsLoading: true }));
  const [slots, rest] = await Promise.all([
    mcp.call('campusrun', 'get_run_slots', { campusId: 'gim' }),
    mcp.call('food', 'search_restaurants', { query: 'Run-Ready', addressId: HUB }),
  ]);
  patchApp(() => ({ slots: slots.data.slots, runInfo: { runFee: slots.data.runFeePerMeal, feeStack: slots.data.typicalFeeStackPerMeal }, restaurants: rest.data.restaurants, restaurantsLoading: false }));
});
export function selectSlot(slotId) { patchApp(() => ({ slotId })); }

// ---------- 3 · restaurant & cart ----------
export async function openRestaurant(id = 'rr_102') {
  patchApp(() => ({ restaurantId: id, menu: null, menuLoading: true }));
  setScreen('restaurant');
  const r = await mcp.call('food', 'get_restaurant_menu', { restaurantId: id, addressId: HUB, page: 1, pageSize: 8 });
  if (get().restaurantId === id) patchApp(() => ({ menu: r.data, menuLoading: false }));
}
let cartSeq = 0;
export async function setQty(itemId, qty) {
  const s = get();
  const rid = s.restaurantId;
  const sameRest = s.cart && s.cart.restaurant && s.cart.restaurant.id === rid;
  if (s.cart && s.cart.restaurant && !sameRest && s.cart.items.length) toast(`One restaurant per cart: switched to ${RESTAURANT_BY_ID[rid].name}`, 'info');
  let items = (sameRest ? s.cart.items : []).map((i) => ({ menu_item_id: i.menu_item_id, quantity: i.quantity }));
  const ex = items.find((i) => i.menu_item_id === itemId);
  if (ex) ex.quantity = qty; else items.push({ menu_item_id: itemId, quantity: qty });
  items = items.filter((i) => i.quantity > 0);
  const my = ++cartSeq;
  patchApp(() => ({ cartBusy: true, cart: optimistic(s.cart, rid, items) }));
  await mcp.call('food', 'update_food_cart', { restaurantId: rid, cartItems: items.map((i) => ({ ...i, variants: [], addons: [] })), addressId: HUB, restaurantName: RESTAURANT_BY_ID[rid].name });
  const c = await mcp.call('food', 'get_food_cart', { addressId: HUB });
  if (my === cartSeq) patchApp(() => ({ cart: c.data, cartBusy: false }));
}
function optimistic(cart, rid, items) {
  const r = RESTAURANT_BY_ID[rid];
  const all = r.menu.flatMap((c) => c.items);
  const its = items.map((i) => { const it = all.find((x) => x.id === i.menu_item_id); return { menu_item_id: it.id, name: it.name, quantity: i.quantity, price: it.price, total: it.price * i.quantity, isVeg: it.veg }; });
  const itemTotal = its.reduce((a, b) => a + b.total, 0);
  return { ...(cart || {}), restaurant: { id: r.id, name: r.name }, items: its, isEmpty: !its.length, bill: { ...((cart && cart.bill) || {}), itemTotal } };
}
/** demo helper: add an item on its restaurant page (opens the restaurant first if needed) */
export async function addItem(itemId = 'rr_102_1', qty = 1) {
  const rid = itemId.split('_').slice(0, 2).join('_');
  if (get().screen !== 'restaurant' || get().restaurantId !== rid) { await openRestaurant(rid); await sleep(500); }
  const cur = ((get().cart && get().cart.items) || []).find((i) => i.menu_item_id === itemId);
  const start = cur ? cur.quantity : 0;
  for (let q = start + 1; q <= start + qty; q++) { await setQty(itemId, q); await sleep(260); }
}

// ---------- 4 · Run Captain (AI planner on MCP) ----------
const FAMILY = (r) => (/(Goan|Seafood|Grill)/.test(r.cuisines.join(' ')) ? 'goan' : r.cuisines[0]);
/** assign each pod member a main dish and split shared dishes + GST + run fees equally; remainder to the captain */
export function allocate(plan, members = POD_MEMBERS) {
  const ppl = [];
  for (let i = 0; i < plan.people; i++) ppl.push(members[i] || { id: `g${i + 1}`, name: `Friend ${i + 1}`, initials: `F${i + 1}`, color: '#A39890', diet: 'veg' });
  const nv = []; const vg = [];
  for (const l of plan.lines) if (l.role === 'main') for (let k = 0; k < l.qty; k++) (l.isVeg ? vg : nv).push(l);
  const want = (p) => (p.diet === 'nonveg' && nv.length ? nv.shift() : vg.shift() || nv.shift() || null);
  const order = [...ppl.filter((p) => p.diet === 'nonveg'), ...ppl.filter((p) => p.diet !== 'nonveg')];
  const pick = new Map(order.map((p) => [p.id, want(p)]));
  const shared = plan.lines.filter((l) => l.role !== 'main').reduce((a, l) => a + l.price * l.qty, 0) + plan.gst + plan.runFee;
  const lines = ppl.map((p) => { const it = pick.get(p.id); return { member: p, item: it, own: it ? it.price : 0, amount: Math.round((it ? it.price : 0) + shared / plan.people) }; });
  const cap = lines.find((l) => l.member.you) || lines[0];
  cap.amount += plan.total - lines.reduce((a, b) => a + b.amount, 0);
  return { lines, shared };
}

export const runCaptain = once('captain', async (prompt = DEFAULT_PROMPT, { typing = true } = {}) => {
  if (get().screen !== 'captain') setScreen('captain');
  patchApp((s) => ({ captain: { ...s.captain, status: 'typing', plan: null, steps: [], input: typing ? '' : s.captain.input } }));
  if (typing) {
    await sleep(400);
    for (let i = 1; i <= prompt.length; i++) { patchApp((s) => ({ captain: { ...s.captain, input: prompt.slice(0, i) } })); await sleep(prompt[i - 1] === ' ' ? 70 : 42); }
    await sleep(450);
  }
  patchApp((s) => ({ captain: { ...s.captain, input: '', messages: [...s.captain.messages, { role: 'user', text: prompt }], status: 'thinking' } }));
  const c = parsePrompt(prompt);
  const slotName = c.slotKind === 'mid' ? 'Midnight Run · 11:45 PM' : c.slotKind === 'snack' ? 'Snack Run · 6:00 PM' : 'Dinner Run · 8:30 PM';
  const say = (text, extra = {}) => patchApp((s) => ({ captain: { ...s.captain, messages: [...s.captain.messages, { role: 'ai', text, ...extra }] } }));
  const step = (text, tool, server = 'food') => {
    const st = { id: `${tool}-${get().captain.steps.length}`, text, tool, server, state: 'run' };
    patchApp((s) => ({ captain: { ...s.captain, steps: [...s.captain.steps, st] } }));
    return (note) => patchApp((s) => ({ captain: { ...s.captain, steps: s.captain.steps.map((x) => (x.id === st.id ? { ...x, state: 'done', note } : x)) } }));
  };
  await sleep(500);
  say(`On it. ${c.people} ${c.people === 1 ? 'person' : 'people'}, ₹${c.budget} all-in, ${c.nonVeg} non-veg + ${c.veg} veg, in tonight's ${slotName}. A Swiggy cart holds one restaurant, so I'll find one kitchen that can feed the whole pod.`);
  await sleep(500);
  let done = step('Run-Ready kitchens at the Mapusa Run Hub', 'search_restaurants');
  const query = c.healthy ? 'healthy' : c.cuisines[0] || (c.slotKind === 'mid' ? 'late night' : 'dinner');
  let sr = await mcp.call('food', 'search_restaurants', { query, addressId: HUB, ...(c.healthy ? { collection: 'EATRIGHT' } : {}) });
  if (!sr.data.restaurants.length) sr = await mcp.call('food', 'search_restaurants', { query: 'Run-Ready', addressId: HUB });
  const open = sr.data.restaurants.filter((r) => r.availabilityStatus === 'OPEN');
  done(`${open.length} open for the next run`);
  const mealish = open.filter((r) => c.healthy || c.cuisines.length || !/(Bakery|Desserts|Cakes|Healthy|Salads|Snacks|Chai|Café|Beverages)/.test(r.cuisines.join(' ')));
  const ranked = [...(mealish.length ? mealish : open)].sort((a, b) => b.avgRating - a.avgRating);
  const picks = []; const fams = new Set();
  for (const r of ranked) { const f = FAMILY(r); if (fams.has(f) && ranked.length > 3) continue; fams.add(f); picks.push(r); if (picks.length === 3) break; }
  const results = [];
  for (const r of picks) {
    done = step(`Reading ${r.name}'s menu`, 'search_menu');
    // vegFilter is 0|1 only (1 = veg-only); a mixed pod needs 0
    const m = await mcp.call('food', 'search_menu', { query: 'main dessert side drink', restaurantIdOfAddedItem: r.id, addressId: HUB, vegFilter: c.nonVeg > 0 ? 0 : 1 });
    const best = bestCartFor(m.data.items, c, r.avgRating);
    results.push({ r, best });
    done(best.feasible ? `fits at ₹${best.total}` : best.reason);
  }
  const ok = results.filter((x) => x.best.feasible).sort((a, b) => b.best.score - a.best.score);
  if (!ok.length) {
    say(`I checked ${results.length} kitchens but none can feed ${c.people} within ₹${c.budget}. Try a higher budget or fewer non-veg meals.`);
    patchApp((s) => ({ captain: { ...s.captain, status: 'idle' } }));
    return null;
  }
  const win = ok[0];
  done = step(`One cart at ${win.r.name}`, 'update_food_cart');
  const cartItems = win.best.lines.map(([i, q]) => ({ menu_item_id: i.id, quantity: q, variants: [], addons: [] }));
  await mcp.call('food', 'update_food_cart', { restaurantId: win.r.id, cartItems, addressId: HUB, restaurantName: win.r.name });
  done(`${cartItems.reduce((a, b) => a + b.quantity, 0)} items`);
  done = step('Reading the bill back', 'get_food_cart');
  const cart = await mcp.call('food', 'get_food_cart', { addressId: HUB });
  done(`₹${cart.data.bill.itemTotal} food`);
  done = step('Same-van Instamart add-on', 'search_products', 'im');
  const ims = await mcp.call('im', 'search_products', { query: 'cold coffee', addressId: HUB });
  const p0 = ims.data.products[0];
  done(p0 ? `${p0.displayName} ₹${p0.variations[0].price.offerPrice}` : 'none');
  const lines = win.best.lines.map(([i, q]) => ({ id: i.id, name: i.name, price: i.price, qty: q, isVeg: i.isVeg, role: i.role }));
  const plan = {
    restaurant: { id: win.r.id, name: win.r.name, rating: win.r.avgRating, area: win.r.areaName, cuisines: win.r.cuisines },
    lines, food: win.best.food, gst: win.best.gst, runFee: win.best.runFee, total: win.best.total, perPerson: Math.round(win.best.total / c.people),
    feesSaved: (60 - RUN_FEE) * c.people, typicalFees: 60 * c.people, people: c.people, nonVeg: c.nonVeg, veg: c.veg, budget: c.budget, slotName,
    compared: results.map((x) => ({ id: x.r.id, name: x.r.name, rating: x.r.avgRating, feasible: x.best.feasible, total: x.best.total, reason: x.best.reason, chosen: x === win })),
    addOn: p0 ? { name: p0.displayName, price: p0.variations[0].price.offerPrice, spinId: p0.variations[0].spinId, skuId: p0.variations[0].skuId, qty: 2, include: true } : null,
  };
  plan.split = allocate(plan).lines.map((l) => ({ memberId: l.member.id, name: l.member.name, initials: l.member.initials, color: l.member.color, diet: l.member.diet, item: l.item && l.item.name, amount: l.amount }));
  patchApp(() => ({ cart: cart.data, restaurantId: win.r.id }));
  say(`Checked ${results.length} kitchens. ${win.r.name} fits best at ₹${win.best.total} all-in, about ₹${plan.perPerson} each.`, { plan: true });
  patchApp((s) => ({ captain: { ...s.captain, status: 'done', plan } }));
  return plan;
});
export function toggleAddOn() { patchApp((s) => (s.captain.plan && s.captain.plan.addOn ? { captain: { ...s.captain, plan: { ...s.captain.plan, addOn: { ...s.captain.plan.addOn, include: !s.captain.plan.addOn.include } } } } : {})); }

export const acceptPlan = once('accept', async () => {
  const s = get();
  const plan = s.captain.plan;
  if (plan && plan.addOn && plan.addOn.include) {
    const r = await mcp.call('im', 'update_cart', { items: [{ spinId: plan.addOn.spinId, skuId: plan.addOn.skuId, quantity: plan.addOn.qty }], selectedAddressId: HUB });
    patchApp((st) => ({ im: { ...st.im, cart: r.data } }));
  }
  const r = await mcp.call('campusrun', 'create_wing_pod', { slotId: s.slotId, wing: 'Block C · Wing 2', captainName: 'Ananya' });
  patchApp(() => ({ pod: { ...r.data, joined: r.data.members.map((m) => m.id), ready: false } }));
  setScreen('pod');
  toast('Wing Pod created · invite link ready');
});

// ---------- 5 · Wing Pod ----------
export const podInviteAndJoin = once('pod', async () => {
  if (!get().pod) { if (!get().captain.plan) await runCaptain(DEFAULT_PROMPT, { typing: false }); await acceptPlan(); await sleep(600); }
  if (get().pod.ready) return;
  patchApp((st) => ({ pod: { ...st.pod, inviting: true, shared: true } }));
  toast('Invite sent to the Block C · Wing 2 group', 'info');
  await sleep(900);
  for (const m of POD_MEMBERS.slice(1)) {
    const r = await mcp.call('campusrun', 'join_wing_pod', { podId: get().pod.podId, memberName: m.name });
    patchApp((st) => ({ pod: { ...st.pod, members: r.data.members, joined: r.data.members.map((x) => x.id), lastJoined: m.id } }));
    await sleep(700);
  }
  await splitPod();
  patchApp((st) => ({ pod: { ...st.pod, inviting: false } }));
  // pay links get paid back one by one (client-side simulation of UPI confirmations)
  for (const id of ['m_rohan', 'm_kabir', 'm_meera']) {
    await sleep(650);
    patchApp((st) => ({ podLines: (st.podLines || []).map((l) => (l.memberId === id ? { ...l, status: 'PAID' } : l)) }));
  }
  patchApp((st) => ({ pod: { ...st.pod, ready: true } }));
});

export async function splitPod() {
  const s = get();
  const plan = s.captain.plan;
  const members = s.pod.members;
  let shares; let sharedAmount; let billTotal;
  if (plan) {
    const a = allocate(plan, members);
    shares = a.lines.map((l) => ({ memberId: l.member.id, amount: l.own, item: l.item && l.item.name }));
    sharedAmount = a.shared; billTotal = plan.total;
  } else {
    const toPay = (s.cart && s.cart.bill && s.cart.bill.toPay) || 0;
    shares = members.map((m) => ({ memberId: m.id, amount: 0 })); sharedAmount = toPay; billTotal = toPay;
  }
  const r = await mcp.call('campusrun', 'split_bill', { podId: s.pod.podId, shares: shares.map(({ memberId, amount }) => ({ memberId, amount })), sharedAmount, billTotal });
  const items = Object.fromEntries(shares.map((x) => [x.memberId, x.item]));
  patchApp(() => ({ podLines: r.data.lines.map((l) => ({ ...l, item: items[l.memberId] || 'Shared cart' })) }));
}

// ---------- 6 · Instamart in the run ----------
export const loadInstamart = once('imload', async () => {
  if (get().screen !== 'instamart') setScreen('instamart');
  const [g, c] = await Promise.all([
    mcp.call('im', 'your_go_to_items', { addressId: HUB }),
    mcp.call('im', 'get_cart', {}),
  ]);
  patchApp((s) => ({ im: { ...s.im, goTo: g.data.items, cart: c.data } }));
});
export async function searchInstamart(query) {
  patchApp((s) => ({ im: { ...s.im, query, searching: true } }));
  const r = await mcp.call('im', 'search_products', { query, addressId: HUB });
  patchApp((s) => ({ im: { ...s.im, results: r.data.products, searching: false } }));
}
export async function setImQty(spinId, skuId, qty) {
  const s = get();
  let items = ((s.im.cart && s.im.cart.items) || []).map((i) => ({ spinId: i.spinId, skuId: i.skuId, quantity: i.quantity }));
  const ex = items.find((i) => i.spinId === spinId);
  if (ex) ex.quantity = qty; else items.push({ spinId, skuId, quantity: qty });
  items = items.filter((i) => i.quantity > 0);
  const r = await mcp.call('im', 'update_cart', { items, selectedAddressId: HUB }); // update_cart replaces the whole cart
  patchApp((st) => ({ im: { ...st.im, cart: r.data } }));
}
export const addInstamart = once('imadd', async () => {
  if (get().screen !== 'instamart' || !get().im.goTo.length) { await loadInstamart(); await sleep(700); }
  const q = 'chips';
  for (let i = 1; i <= q.length; i++) { patchApp((s) => ({ im: { ...s.im, query: q.slice(0, i) } })); await sleep(90); }
  await searchInstamart(q);
  await sleep(600);
  const p = get().im.results[0];
  if (p) {
    const v = p.variations[0];
    const cur = ((get().im.cart && get().im.cart.items) || []).find((i) => i.spinId === v.spinId);
    const start = cur ? cur.quantity : 0;
    await setImQty(v.spinId, v.skuId, start + 1); await sleep(350);
    await setImQty(v.spinId, v.skuId, start + 2); await sleep(300);
    toast(`2 × ${p.displayName} ride along in the Dinner Run`);
  }
});

// ---------- 7 · checkout & UPI payment ----------
export const goCheckout = once('checkout', async () => {
  if (get().screen !== 'checkout') setScreen('checkout');
  const s = get();
  const [c, i, cp] = await Promise.all([
    mcp.call('food', 'get_food_cart', { addressId: HUB }),
    mcp.call('im', 'get_cart', {}),
    s.cart && s.cart.restaurant ? mcp.call('food', 'fetch_food_coupons', { restaurantId: s.cart.restaurant.id, addressId: HUB }) : Promise.resolve({ data: { bestCoupons: [] } }),
  ]);
  patchApp((st) => ({ cart: c.data, im: { ...st.im, cart: i.data }, checkout: { ...st.checkout, coupons: cp.data.bestCoupons, paymentOffers: cp.data.paymentOffers || [] } }));
});
export const openPaySheet = once('paysheet', async () => {
  patchApp((s) => ({ checkout: { ...s.checkout, sheet: true, payState: 'loading' } }));
  const po = await mcp.call('food', 'get_payment_options', { addressId: HUB });
  patchApp((s) => ({ checkout: { ...s.checkout, paymentOptions: po.data.methods, payState: 'choose' } }));
});
export function closePaySheet() { if (['choose', 'loading', 'placed', 'failed'].includes(get().checkout.payState)) patchApp((s) => ({ checkout: { ...s.checkout, sheet: false, payState: s.checkout.payState === 'placed' ? 'placed' : 'idle' } })); }
export const payWith = once('paywith', async (intentApp = 'gpay://upi/') => {
  const s = get();
  patchApp((st) => ({ checkout: { ...st.checkout, payState: 'placing', intentApp } }));
  // place_food_order is non-idempotent: never retried automatically
  const placed = await mcp.call('food', 'place_food_order', { addressId: HUB, paymentMethod: 'UPI', intentApp, noteToRestaurant: 'CampusRun Dinner Run · pack for a 35-min line-haul' });
  const o = placed.data;
  patchApp((st) => ({ checkout: { ...st.checkout, payState: 'pending', order: o, polls: 0 } }));
  if (o.status === 'PENDING_PAYMENT') {
    let status = 'pending'; let polls = 0; const t0 = performance.now();
    while (status === 'pending' && performance.now() - t0 < (o.maxTimeToPollForInMs || 60000)) {
      await sleep(Math.min(o.pollingIntervalInMs || 1000, 700));
      const ps = await mcp.call('food', 'check_payment_status', { paasId: o.paasId, orderId: o.orderId, addressId: HUB, cartId: o.cartId, lat: PLACES.hub.lat, lng: PLACES.hub.lng });
      status = ps.data.status; polls++;
      patchApp((st) => ({ checkout: { ...st.checkout, polls } }));
    }
    if (status !== 'success') { patchApp((st) => ({ checkout: { ...st.checkout, payState: 'failed' } })); toast('UPI payment was not completed', 'error'); return; }
    patchApp((st) => ({ checkout: { ...st.checkout, payState: 'confirming' } }));
    // Food's confirm_order: orderId, addressId, lat, lng and cartId (no paasId)
    const conf = await mcp.call('food', 'confirm_order', { orderId: o.orderId, addressId: HUB, lat: PLACES.hub.lat, lng: PLACES.hub.lng, cartId: o.cartId });
    patchApp((st) => ({ checkout: { ...st.checkout, confirmed: conf.data } }));
  }
  let imOrder = null;
  if (s.im.cart && s.im.cart.items && s.im.cart.items.length) {
    patchApp((st) => ({ checkout: { ...st.checkout, payState: 'instamart' } }));
    const r = await mcp.call('im', 'checkout', { addressId: HUB, paymentMethod: 'SwiggyPay' }); // Swiggy Money debits at once: no polling, no confirm
    imOrder = r.data.orders[0];
  }
  const cub = await mcp.call('campusrun', 'assign_shelf_cubby', { orderId: o.orderId, ...(s.pod ? { podId: s.pod.podId } : {}) });
  patchApp((st) => ({ checkout: { ...st.checkout, payState: 'placed', imOrder }, shelf: { ...st.shelf, cubby: cub.data } }));
  toast(o.dryRun ? `Dry run: ${o.orderId} was not sent to Swiggy · cubby ${cub.data.cubby}` : `Order ${o.orderId} is in the Dinner Run · cubby ${cub.data.cubby}`);
});
/** demo helper: checkout → payment sheet → Google Pay → placed */
export async function pay() {
  if (get().screen !== 'checkout') { await goCheckout(); await sleep(900); }
  if (get().checkout.payState === 'placed') return;
  await openPaySheet();
  await sleep(1000);
  await payWith('gpay://upi/');
  await sleep(1400);
  patchApp((st) => ({ checkout: { ...st.checkout, sheet: false } }));
  await sleep(500);
}
export async function checkout() { await goCheckout(); await sleep(600); }

// ---------- 8 · live run tracking ----------
// Dinner Run: 7:45 cut-off → kitchens pack, first-mile riders hand sealed bags to the hub → 7:52 the EV van departs
// → ≈30 km, 35-min line-haul → ≈8:27 at the GIM gate → 8:30 in the OTP shelf.
export const STAGES = [
  { key: 'CUTOFF', at: SP.CUTOFF, title: 'Run locked at cut-off', sub: 'Manifest sent to the Run-Ready kitchens', time: '7:45 PM' },
  { key: 'PREPARING', at: SP.PREPARING, title: 'Kitchens packing', sub: 'Run-Ready dishes, batch-cooked to the live forecast', time: '7:46 PM' },
  { key: 'AT_HUB', at: SP.AT_HUB, title: 'At Mapusa Run Hub', sub: 'Riders hand over sealed bags · QR-scanned into hot-boxes', time: '7:50 PM' },
  { key: 'ON_THE_WAY', at: SP.ON_THE_WAY, title: 'On the way to GIM', sub: 'EV cargo 3W · ≈30 km line-haul · 35 min', time: '7:52 PM' },
  { key: 'AT_SHELF', at: SP.AT_SHELF, title: 'At the GIM Gate Shelf', sub: 'At the gate 8:27 · OTP sent · cubby C-14', time: '8:30 PM' },
];
export const stageFor = (p) => STAGES.filter((s) => p >= s.at).pop();
// run progress → Dinner Run clock: [progress, minutes after the 7:45 PM cut-off]
const CUTOFF_AT = Date.parse('2026-12-18T19:45:00+05:30');
const RUN_CLOCK = [[0, 0], [SP.PREPARING, 1], [SP.AT_HUB, 5], [SP.ON_THE_WAY, 7], [SP.AT_GATE, 42], [SP.AT_SHELF, 45], [1, 45 + 5 / 60]];
export function runTimeAt(p) {
  let i = 0; while (i < RUN_CLOCK.length - 2 && p > RUN_CLOCK[i + 1][0]) i++;
  const [p0, m0] = RUN_CLOCK[i]; const [p1, m1] = RUN_CLOCK[i + 1];
  return CUTOFF_AT + (m0 + (m1 - m0) * Math.max(0, Math.min(1, (p - p0) / (p1 - p0)))) * 60000;
}
/** where the van is on the Hub → GIM road (0 at the hub until it departs, 1 at the gate) */
export const routeAt = (p) => Math.max(0, Math.min(1, (p - SP.ON_THE_WAY) / (SP.AT_GATE - SP.ON_THE_WAY)));
export function setRunProgress(p) {
  world.run.progress = p;
  const st = stageFor(p);
  const prev = runStore.get();
  runStore.set({ progress: p, stage: st.key });
  if (prev.stage !== st.key) patchApp((x) => ({ run: { ...x.run, stage: st.key } }));
  worldAPI.setRunProgress(routeAt(p));
}
export async function startTracking() {
  if (get().screen !== 'tracking') setScreen('tracking');
  if (!get().run.started) {
    setRunProgress(0.025);
    clock.set(runTimeAt(0.025));
    patchApp((s) => ({ run: { ...s.run, started: true } }));
  }
  const t = await mcp.call('food', 'track_food_order', {});
  patchApp((s) => ({ run: { ...s.run, tracking: t.data.orders[0] || null } }));
}
let trackToken = 0;
/** demo helper: track(0..1) jumps the run; track('animate') time-lapses the run to the shelf (≈10 s) */
export async function track(target = 'animate') {
  if (get().screen !== 'tracking' || !get().run.started) { await startTracking(); await sleep(900); }
  const my = ++trackToken;
  if (typeof target === 'number') { const p = Math.max(0, Math.min(1, target)); setRunProgress(p); clock.set(runTimeAt(p)); return; }
  const from = runStore.get().progress; if (from >= 1) return;
  patchApp((s) => ({ run: { ...s.run, timelapse: true } }));
  let lastStage = stageFor(from).key;
  const polls = [];
  const step = (p) => {
    if (my !== trackToken) return;
    setRunProgress(p); clock.set(runTimeAt(p));
    const st = stageFor(p).key;
    if (st !== lastStage) { lastStage = st; polls.push(mcp.call('food', 'track_food_order', {}).then((t) => patchApp((s) => ({ run: { ...s.run, tracking: t.data.orders[0] || s.run.tracking } })))); }
  };
  // ≈1.6 s: kitchens pack and riders hand over at the hub (van waits), then ≈8.4 s: the 7:52 PM departure to the shelf
  const dep = SP.ON_THE_WAY;
  if (from < dep) await tween(1600 * (dep - from) / dep, (k) => step(from + (dep - from) * k), (k) => k);
  const f2 = Math.max(from, dep);
  if (my === trackToken) await tween(8400 * (1 - f2) / (1 - dep), (k) => step(f2 + (1 - f2) * k), easeInOut);
  await Promise.all(polls);
  if (my !== trackToken) return;
  setRunProgress(1);
  patchApp((s) => ({ run: { ...s.run, timelapse: false, arrived: true } }));
  toast('Your pod order is at the GIM Gate Shelf · OTP 4821');
  await sleep(600);
}

// ---------- 9 · OTP Drop Shelf ----------
export async function goShelf() {
  if (get().screen !== 'shelf') setScreen('shelf');
  if (runStore.get().progress < 1) { setRunProgress(1); clock.set(runTimeAt(1)); }
  if (!get().shelf.cubby) { const cub = await mcp.call('campusrun', 'assign_shelf_cubby', { orderId: (get().checkout.order && get().checkout.order.orderId) || 'CR-4101' }); patchApp((st) => ({ shelf: { ...st.shelf, cubby: cub.data } })); }
}
export async function enterOtpDigit(d) {
  const s = get().shelf; if (!s.cubby || s.state !== 'locked' || s.entered.length >= 4) return;
  const entered = s.entered + d;
  patchApp((st) => ({ shelf: { ...st.shelf, entered, error: false } }));
  if (entered.length === 4) { await sleep(250); await unlockShelf(); }
}
export function clearOtp() { patchApp((st) => ({ shelf: { ...st.shelf, entered: st.shelf.entered.slice(0, -1), error: false } })); }
export async function unlockShelf() {
  const s = get().shelf;
  if (!s.cubby) return;
  if (s.entered !== s.cubby.otp) { patchApp((st) => ({ shelf: { ...st.shelf, error: true, entered: '' } })); return; }
  patchApp((st) => ({ shelf: { ...st.shelf, state: 'unlocking' } }));
  await sleep(650);
  worldAPI.openCubby();
  patchApp((st) => ({ shelf: { ...st.shelf, state: 'open', collectedIn: '2 min 40 s' } }));
}
export const openShelf = once('shelf', async () => {
  if (get().screen !== 'shelf') { await goShelf(); await sleep(1600); } else await goShelf();
  if (get().shelf.state === 'open') return;
  const otp = get().shelf.cubby.otp;
  patchApp((st) => ({ shelf: { ...st.shelf, entered: '' } }));
  for (const d of otp) { await sleep(320); patchApp((st) => ({ shelf: { ...st.shelf, entered: st.shelf.entered + d } })); }
  await sleep(350);
  await unlockShelf();
  await sleep(2000);
});

// ---------- 10 · Weekend Out (Scenes + Dineout) ----------
export const loadWeekend = once('weekendload', async () => {
  if (get().screen !== 'weekend') setScreen('weekend');
  const [ev, d] = await Promise.all([
    mcp.call('scenes', 'discover_events', { latitude: PLACES.gim.lat, longitude: PLACES.gim.lng }),
    mcp.call('dineout', 'search_restaurants_dineout', { query: 'Goan seafood', latitude: PLACES.gim.lat, longitude: PLACES.gim.lng, limit: 5 }),
  ]);
  patchApp((s) => ({ weekend: { ...s.weekend, events: ev.data.events, results: d.data.restaurants, step: 'search' } }));
});
export async function pickDineout(restaurantId) {
  patchApp((s) => ({ weekend: { ...s.weekend, selected: restaurantId, step: 'slots', days: [], slot: null } }));
  const r = await mcp.call('dineout', 'get_available_slots', { restaurantId, date: '2026-12-19', latitude: PLACES.gim.lat, longitude: PLACES.gim.lng });
  patchApp((s) => ({ weekend: { ...s.weekend, days: r.data.days, day: 1 } }));
}
export function pickDay(day) { patchApp((s) => ({ weekend: { ...s.weekend, day, slot: null } })); }
export function pickSlot(slot) { patchApp((s) => ({ weekend: { ...s.weekend, slot } })); }
export function backToResults() { patchApp((s) => ({ weekend: { ...s.weekend, step: 'search', selected: null, slot: null } })); }
export async function bookSlot(slot = get().weekend.slot) {
  if (!slot) return;
  const s = get(); const d = DINEOUT.find((x) => x.restaurantId === s.weekend.selected);
  patchApp((st) => ({ weekend: { ...st.weekend, slot, step: 'booking' } }));
  const deal = slot.deals.find((x) => x.isFree);
  // FREE student deal: book_table confirms directly (no payment step)
  const r = await mcp.call('dineout', 'book_table', { restaurantId: d.restaurantId, slotId: deal.slotId, itemId: deal.itemId, reservationTime: slot.reservationTime, guestCount: 4, latitude: PLACES.gim.lat, longitude: PLACES.gim.lng });
  // live mode without --allow-real-orders: the local server answers book_table with a dry run (nothing sent to Swiggy)
  const booking = r.data && r.data.dryRun ? { ...r.data.wouldSend, restaurant: d.name, deal: 'Dry run · not sent to Swiggy', orderId: r.data.orderId, dryRun: true } : r.data;
  patchApp((st) => ({ weekend: { ...st.weekend, booking, step: 'done' } }));
  toast(booking.dryRun ? `Dry run: the ${d.name} booking was not sent to Swiggy` : `Table for 4 confirmed · ${d.name}`);
}
export const weekendBook = once('weekend', async () => {
  if (get().screen !== 'weekend' || !get().weekend.results.length) { await loadWeekend(); await sleep(1300); }
  if (get().weekend.step === 'done') return;
  await pickDineout(get().weekend.results[0].restaurantId);
  await sleep(1200);
  const day = get().weekend.days[1] || get().weekend.days[0];
  const slot = day.slots.find((x) => x.slotGroupName === 'Dinner' && x.displayTime.startsWith('8:30')) || day.slots[day.slots.length - 1];
  pickSlot(slot);
  await sleep(900);
  await bookSlot(slot);
  await sleep(1000);
});
export const EVENT_FOR_WEEKEND = EVENTS[0];
