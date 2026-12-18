// Simulated Swiggy Food MCP server (https://mcp.swiggy.com/food): the 20 published tool names, camelCase params.
import { VirtualServer, ToolFail, ok } from './base.js';
import { world, nextId, foodCartView, addressById, RUN_FEE } from './world.js';
import { RESTAURANTS, RESTAURANT_BY_ID, ITEM_BY_ID, ADDRESSES, PLACES, RUN_STAGE_P as SP } from '../../data/goa.js';

const S = 'string', N = 'number', B = 'boolean', O = 'object', A = 'array';
const restCard = (r, open) => ({
  id: r.id, name: r.name, areaName: r.area, cuisines: r.cuisines, avgRating: r.rating, totalRatingsString: r.ratings, costForTwo: `₹${r.costForTwo} for two`,
  distanceKm: r.distanceKm, availabilityStatus: open ? 'OPEN' : 'UNAVAILABLE', unavailableReason: open ? undefined : 'Outside delivery radius',
  badges: [r.runReady && 'Run-Ready', r.protein && 'EatRight', r.celebration && 'Celebration', r.pureVeg && 'Pure veg'].filter(Boolean),
  deliveryTime: open ? 'CampusRun · next run 8:30 PM' : undefined, tagline: r.tagline,
});
const matches = (r, q) => {
  q = (q || '').toLowerCase().trim();
  if (!q || ['run-ready', 'runready', 'campusrun', 'run menu', 'all', 'dinner', 'food', 'popular'].includes(q)) return true;
  return [r.name, r.area, r.tagline, ...r.cuisines].join(' ').toLowerCase().includes(q) || r.menu.some((c) => c.items.some((i) => i.name.toLowerCase().includes(q)));
};
const isServiceable = (args) => {
  if (args.addressId) return args.addressId !== 'addr_gim_shelf';
  if (args.latitude && args.longitude) return Math.abs(args.longitude - PLACES.gim.lng) > 0.05; // campus coordinates fall outside every radius
  return true;
};

export const food = new VirtualServer({
  name: 'food', title: 'Swiggy Food', sse: true, structured: true,
  instructions: 'Swiggy Food delivery. Restaurants serviceable at the CampusRun Hub address are deliverable to campus via scheduled runs.',
  tools: [
    { name: 'get_addresses', params: { page: [N], pageSize: [N], explicitAddressId: [S], selectedAddressId: [S], latitude: [N], longitude: [N] }, description: 'Saved addresses with serviceability.',
      run: () => ok({ addresses: ADDRESSES.map((a) => ({ id: a.id, tag: a.tag, label: a.label, fullAddress: `${a.addressLine}, ${a.addressLine2}, ${a.city} ${a.postalCode}`, latitude: a.lat, longitude: a.lng, serviceability: a.serviceability })), defaultAddressId: 'addr_hub_mapusa', resolutionSource: 'ranked_saved_address', pagination: { page: 1, pageSize: 10, total: ADDRESSES.length, totalPages: 1, hasMore: false } }) },
    { name: 'search_restaurants', params: { query: [S, true], addressId: [S], latitude: [N], longitude: [N], offset: [N], collection: [S] }, description: 'Search restaurants for delivery at an address.',
      run: (a) => {
        const open = isServiceable(a);
        let list = RESTAURANTS.filter((r) => matches(r, a.query));
        if (a.collection === 'EATRIGHT') list = list.filter((r) => r.protein);
        const off = a.offset || 0; const page = list.slice(off, off + 20);
        return ok({ restaurants: page.map((r) => restCard(r, open)), total: list.length, nextOffset: off + 20 < list.length ? off + 20 : null },
          open ? `${list.length} restaurants open for the next run` : `0 of ${list.length} restaurants deliver here on demand (outside delivery radius)`);
      } },
    { name: 'get_restaurant_menu', params: { restaurantId: [S, true], addressId: [S], latitude: [N], longitude: [N], page: [N], pageSize: [N] }, description: 'Paginated menu categories and dishes.',
      run: (a) => {
        const r = RESTAURANT_BY_ID[a.restaurantId]; if (!r) throw new ToolFail('Restaurant not found');
        const size = Math.min(a.pageSize || 5, 8); const page = a.page || 1;
        const cats = r.menu.slice((page - 1) * size, page * size).map((c) => ({ name: c.cat, totalItems: c.items.length, hasMoreItems: false, items: c.items.slice(0, 10).map((i) => ({ id: i.id, name: i.name, price: i.price, isVeg: i.veg, isBestseller: !!i.best, description: i.desc || '', proteinG: i.protein })) }));
        return ok({ restaurant: restCard(r, true), categories: cats, pagination: { page, pageSize: size, totalPages: Math.ceil(r.menu.length / size), hasMore: page * size < r.menu.length } });
      } },
    { name: 'search_menu', params: { query: [S, true], addressId: [S], latitude: [N], longitude: [N], restaurantIdOfAddedItem: [S], vegFilter: [N], offset: [N] }, description: 'Search dishes; vegFilter 1 = veg only.',
      run: (a) => {
        if (a.vegFilter !== undefined && a.vegFilter !== 0 && a.vegFilter !== 1) throw new ToolFail('vegFilter must be 0 or 1 (1 = veg only)');
        const q = a.query.toLowerCase();
        const pool = a.restaurantIdOfAddedItem ? [RESTAURANT_BY_ID[a.restaurantIdOfAddedItem]].filter(Boolean) : RESTAURANTS;
        const items = [];
        for (const r of pool) for (const c of r.menu) for (const i of c.items) {
          if (a.vegFilter === 1 && !i.veg) continue;
          const hay = `${i.name} ${c.cat} ${i.role} ${i.veg ? 'veg' : 'non-veg nonveg'} ${r.cuisines.join(' ')}`.toLowerCase();
          if (q === '*' || q.split(/\s+/).some((w) => w.length > 2 && hay.includes(w))) items.push({ id: i.id, name: i.name, price: i.price, isVeg: i.veg, category: c.cat, role: i.role, isBestseller: !!i.best, restaurantId: r.id, restaurantName: r.name, variants: null, variantsV2: null });
        }
        const off = a.offset || 0;
        return ok({ items: items.slice(off, off + 30), total: items.length, nextOffset: off + 30 < items.length ? off + 30 : null, vegFilterApplied: a.vegFilter === 1 });
      } },
    { name: 'update_food_cart', mutating: true, params: { restaurantId: [S, true], cartItems: [A, true], addressId: [S], latitude: [N], longitude: [N], restaurantName: [S], cutleryOptIn: [B] }, description: 'Add or update items in the food cart (single restaurant).',
      run: (a) => {
        const r = RESTAURANT_BY_ID[a.restaurantId]; if (!r) throw new ToolFail('Restaurant not found');
        for (const ci of a.cartItems) { const it = ITEM_BY_ID[ci.menu_item_id]; if (!it || it.restaurantId !== r.id) throw new ToolFail(`Item ${ci.menu_item_id} is not on ${r.name}'s menu`); }
        const items = a.cartItems.filter((ci) => ci.quantity > 0).map((ci) => ({ menu_item_id: ci.menu_item_id, quantity: ci.quantity }));
        world.foodCart = { cartId: world.foodCart && world.foodCart.restaurantId === r.id ? world.foodCart.cartId : nextId('cart'), restaurantId: r.id, restaurantName: r.name, items, coupon: world.foodCart && world.foodCart.restaurantId === r.id ? world.foodCart.coupon : null };
        const n = items.reduce((s, i) => s + i.quantity, 0);
        return ok({ cartId: world.foodCart.cartId, restaurantId: r.id, itemCount: n }, `Cart updated: ${n} item${n === 1 ? '' : 's'} from ${r.name}. Call get_food_cart to show it.`);
      } },
    { name: 'get_food_cart', params: { addressId: [S, true], restaurantName: [S] }, description: 'Current food cart with bill details.', run: () => ok(foodCartView()) },
    { name: 'flush_food_cart', mutating: true, destructive: true, params: {}, description: 'Empty the food cart.', run: () => { world.foodCart = null; return ok({ cleared: true }, 'Cart cleared.'); } },
    { name: 'fetch_food_coupons', params: { restaurantId: [S, true], addressId: [S, true], couponCode: [S] }, description: 'Coupons and offers for the cart.',
      run: () => ok({ bestCoupons: [
        { code: 'RUNFIRST', title: '₹50 off your first CampusRun order', discount: 50, minOrder: 299, applicable: true, paymentRestriction: null },
        { code: 'PODPARTY', title: '10% off Wing Pod carts above ₹800 (max ₹80)', discount: 80, minOrder: 800, applicable: true, paymentRestriction: null },
      ], paymentOffers: [{ code: 'UPIRUN', title: 'Extra ₹20 cashback on UPI', applicable: true }] }) },
    { name: 'apply_food_coupon', mutating: true, params: { couponCode: [S, true], addressId: [S, true], cartId: [S] }, description: 'Apply a coupon to the cart.',
      run: (a) => {
        if (!world.foodCart) throw new ToolFail('Cart is empty');
        const map = { RUNFIRST: 50, PODPARTY: 80 }; if (!map[a.couponCode]) throw new ToolFail(`Coupon ${a.couponCode} is not valid for this cart`);
        world.foodCart.coupon = { code: a.couponCode, discount: map[a.couponCode] };
        return ok({ couponCode: a.couponCode, coupon_discount: map[a.couponCode] }, `${a.couponCode} applied`);
      } },
    { name: 'get_payment_options', params: { addressId: [S] }, description: 'Payment methods for this cart.',
      run: () => ok({ methods: [
        { group: 'UPI', paymentMethod: 'UPI', apps: [{ intentApp: 'gpay://upi/', name: 'Google Pay' }, { intentApp: 'phonepe://pay', name: 'PhonePe' }, { intentApp: 'paytmmp://pay', name: 'Paytm' }, { intentApp: 'upi://pay', name: 'Other UPI app' }], generateUPIQR: true },
        { group: 'SwiggyPay', paymentMethod: 'SwiggyPay', swiggyMoney: { available: true, balance: 250 } },
        { group: 'Cash', paymentMethod: 'Cash', available: false, reason: 'Cash is not offered for shelf delivery' },
      ] }) },
    { name: 'place_food_order', mutating: true, destructive: true, params: { addressId: [S, true], paymentMethod: [S], intentApp: [S], generateUPIQR: [B], noteToRestaurant: [S] }, description: 'Place the order (confirm with the user first).',
      run: (a) => {
        const cart = foodCartView(); if (cart.isEmpty) throw new ToolFail('Cart is empty');
        const orderId = nextId('CR'); const paasId = nextId('paas');
        world.orders[orderId] = { orderId, kind: 'food', status: a.paymentMethod === 'UPI' ? 'PENDING_PAYMENT' : 'PLACED', cart, slotId: 'run_dinner', addressId: a.addressId, placedAt: Date.now() };
        if (a.paymentMethod === 'UPI') {
          world.payments[paasId] = { polls: 0, status: 'pending', orderId };
          return ok({ status: 'PENDING_PAYMENT', orderId, paasId, cartId: cart.cartId, amount: cart.bill.toPay, bridgeUrl: `https://pay.campusrun.example/upi/${paasId}`, upiIntentUrl: `${a.intentApp || 'upi://pay'}?tr=${orderId}`, pollingIntervalInMs: 1000, maxTimeToPollForInMs: 60000 }, 'Payment pending: approve the UPI request to place the order.');
        }
        return ok({ status: 'PLACED', orderId, amount: cart.bill.toPay }, 'Order placed.');
      } },
    { name: 'check_payment_status', params: { paasId: [S, true], orderId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Long-poll UPI payment status.',
      run: (a) => {
        const p = world.payments[a.paasId]; if (!p) throw new ToolFail('Unknown payment');
        p.polls += 1; if (p.polls >= 2) p.status = 'success';
        return ok({ paasId: a.paasId, orderId: p.orderId, status: p.status, terminal: p.status !== 'pending', isTerminalSuccess: p.status === 'success', isTerminalFailure: false, confirmed: false });
      } },
    { name: 'confirm_order', mutating: true, params: { orderId: [S, true], addressId: [S, true], lat: [N, true], lng: [N, true], cartId: [S], transactionId: [S] }, description: 'Confirm a paid order (Food takes orderId, addressId, lat, lng and cartId; no paasId).',
      run: (a) => {
        const o = world.orders[a.orderId]; if (!o) throw new ToolFail('Unknown order');
        const pay = Object.values(world.payments).find((x) => x.orderId === o.orderId);
        if (o.status === 'PENDING_PAYMENT' && (!pay || pay.status !== 'success')) throw new ToolFail('Payment is not complete for this order: poll check_payment_status until it succeeds');
        if (o.status === 'PLACED') return ok({ orderId: o.orderId, status: 'PLACED', run: 'Dinner Run · 8:30 PM', dropAt: 'GIM Gate Shelf', etaText: 'Arrives 8:30 PM', alreadyConfirmed: true }, 'Order already placed.');
        o.status = 'PLACED'; world.fill.run_dinner += 1;
        return ok({ orderId: o.orderId, status: 'PLACED', run: 'Dinner Run · 8:30 PM', dropAt: 'GIM Gate Shelf', etaText: 'Arrives 8:30 PM' }, 'Order placed in the Dinner Run.');
      } },
    { name: 'track_food_order', params: { orderId: [S] }, description: 'Status, ETA and progress of active orders.',
      run: (a) => {
        const p = world.run.progress;
        const steps = [['CUTOFF', 'Run locked at 7:45 PM', SP.CUTOFF], ['PREPARING', 'Kitchens packing your pod order', SP.PREPARING], ['AT_HUB', 'Sealed bags at the Mapusa Run Hub', SP.AT_HUB], ['ON_THE_WAY', 'EV van left the hub at 7:52 PM', SP.ON_THE_WAY], ['AT_SHELF', 'In the GIM Gate Shelf', SP.AT_SHELF]];
        const cur = steps.filter((s) => p >= s[2]).pop();
        const orders = Object.values(world.orders).filter((o) => o.kind === 'food' && (!a.orderId || o.orderId === a.orderId));
        return ok({ orders: orders.map((o) => ({ orderId: o.orderId, status: cur[0], statusText: cur[1], progress: p, etaText: p >= 0.98 ? 'Delivered to shelf' : 'Arrives 8:30 PM', temperatureC: world.run.tempC, run: { slotId: 'run_dinner', vehicle: 'EV cargo 3W · GA-03-EV-1182', bagsOnboard: world.run.bags } })) });
      } },
    { name: 'get_food_delivery_status', params: { orderId: [S, true] }, description: 'Delivery status for an order.', run: (a) => ok({ orderId: a.orderId, progress: world.run.progress, status: world.run.progress >= 0.98 ? 'DELIVERED' : 'IN_TRANSIT' }) },
    { name: 'get_food_orders', params: { addressId: [S, true], activeOnly: [B], orderCount: [N] }, description: 'Recent food orders.', run: () => ok({ orders: Object.values(world.orders).filter((o) => o.kind === 'food').map((o) => ({ orderId: o.orderId, status: o.status, restaurant: o.cart.restaurant && o.cart.restaurant.name, amount: o.cart.bill.toPay })) }) },
    { name: 'get_food_order_details', params: { orderId: [S, true] }, description: 'Order details.', run: (a) => { const o = world.orders[a.orderId]; if (!o) throw new ToolFail('Unknown order'); return ok(o); } },
    { name: 'create_address', mutating: true, params: { fullAddress: [S, true], addressLine: [S, true], addressLine2: [S, true], city: [S, true], postalCode: [S, true], addressCategory: [S, true], userName: [S, true], userPhone: [S, true] }, description: 'Save an address.', run: (a) => ok({ addressId: nextId('addr'), ...a }) },
    { name: 'delete_address', mutating: true, destructive: true, params: { addressId: [S, true] }, description: 'Delete an address.', run: (a) => ok({ deleted: a.addressId }) },
    { name: 'report_error', mutating: true, params: { tool: [S, true], errorMessage: [S, true], domain: [S], flowDescription: [S], toolContext: [O], userNotes: [S] }, description: 'Report a tool problem to Swiggy.', run: () => ok({ reported: true }) },
  ],
});
export { RUN_FEE, addressById };
