// Shared state of the simulated Swiggy backend (carts, orders, payments, pods, run progress).
import { RESTAURANT_BY_ID, ITEM_BY_ID, PRODUCT_BY_SPIN, RUN_SLOTS, ADDRESSES, RUN_TIMING } from '../../data/goa.js';
import { clock } from '../../lib/clock.js';

export const FEE_STACK_PER_MEAL = 60; // typical delivery + platform + small-cart stack (model assumption)
export const RUN_FEE = 15;

function fresh() {
  return {
    foodCart: null,          // { cartId, restaurantId, restaurantName, items:[{menu_item_id, quantity}] , coupon }
    imCart: [],              // [{ spinId, skuId, quantity }]
    orders: {},              // orderId → order
    payments: {},            // paasId → { polls, status, orderId }
    pod: null,               // { podId, slotId, wing, members:[{memberId,name,initials,color}], createdAt }
    cubbies: {},             // orderId → { cubby, otp }
    dineoutBookings: {},
    eventOrders: {},
    run: { slotId: 'run_dinner', progress: 0, status: 'OPEN', tempC: 68, bags: 31 },
    fill: { run_snack: 38, run_dinner: 31, run_mid: 7 },
    seq: 4100,
  };
}
export const world = fresh();
export function resetWorld() { Object.assign(world, fresh()); }
export const nextId = (p) => `${p}-${++world.seq}`;

export function slotState(slot, now = clock.now()) {
  const at = clock.todayAt(...slot.time); const cut = clock.todayAt(...slot.cutoff);
  let status = 'OPEN';
  if (now >= at + 20 * 60000) status = 'DELIVERED'; else if (now >= cut) status = 'CLOSED';
  return { ...slot, departsAt: cut + RUN_TIMING.departAfterCutoffMin * 60000, atGateAt: at - RUN_TIMING.gateBeforeSlotMin * 60000, arrivesAt: at, cutoffAt: cut, status, msToCutoff: cut - now, fill: world.fill[slot.slotId] || 0 };
}
export const allSlots = () => RUN_SLOTS.map((s) => slotState(s));

export function foodCartView() {
  const c = world.foodCart;
  if (!c || !c.items.length) return { cartId: c ? c.cartId : null, restaurant: null, items: [], bill: { itemTotal: 0, toPay: 0 }, isEmpty: true };
  const r = RESTAURANT_BY_ID[c.restaurantId];
  const items = c.items.map((ci) => { const it = ITEM_BY_ID[ci.menu_item_id]; return { menu_item_id: it.id, name: it.name, quantity: ci.quantity, price: it.price, total: it.price * ci.quantity, isVeg: it.veg }; });
  const itemTotal = items.reduce((a, b) => a + b.total, 0);
  const meals = world.pod ? world.pod.members.length : 1;
  const runFee = RUN_FEE * meals;
  const couponDiscount = c.coupon ? Math.min(c.coupon.discount, itemTotal) : 0;
  const gst = Math.round((itemTotal - couponDiscount) * 0.05);
  return {
    cartId: c.cartId, restaurant: { id: r.id, name: r.name, areaName: r.area }, items,
    bill: {
      itemTotal, gstAndCharges: gst, runFee, runFeeNote: `₹${RUN_FEE} × ${meals} meal${meals > 1 ? 's' : ''} · replaces delivery, platform & small-cart fees`,
      typicalFeeStack: FEE_STACK_PER_MEAL * meals, deliveryFee: 0, platformFee: 0, smallCartFee: 0,
      couponDiscount, toPay: itemTotal + gst + runFee - couponDiscount,
    },
    offers: { coupon_applied: c.coupon ? { code: c.coupon.code, coupon_discount: couponDiscount } : { code: 'RUNFIRST', coupon_discount: 0 } },
    delivery: { mode: 'CAMPUSRUN', slot: 'Dinner Run · 8:30 PM', via: 'Mapusa Run Hub', dropAt: 'GIM Gate Shelf' },
    valid_addons: {},
  };
}

export function imCartView() {
  const items = world.imCart.map((ci) => { const p = PRODUCT_BY_SPIN[ci.spinId]; return { spinId: p.spinId, skuId: p.skuId, name: p.name, quantityDescription: p.qty, quantity: ci.quantity, price: p.price, mrp: p.mrp, total: p.price * ci.quantity }; });
  const itemTotal = items.reduce((a, b) => a + b.total, 0);
  return { items, cartTotalAmount: String(itemTotal), bill: { itemTotal, handlingFee: 0, deliveryFee: 0, note: 'Rides in the same CampusRun van: no extra delivery fee', toPay: itemTotal }, store: 'Instamart · Mapusa' };
}

export const addressById = (id) => ADDRESSES.find((a) => a.id === id);
