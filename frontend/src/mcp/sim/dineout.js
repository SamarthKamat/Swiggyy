// Simulated Swiggy Dineout MCP server (https://mcp.swiggy.com/dineout): 11 published tools. Envelope-only results (no structuredContent).
import { VirtualServer, ToolFail, ok } from './base.js';
import { world, nextId } from './world.js';
import { DINEOUT } from '../../data/goa.js';
import { clock } from '../../lib/clock.js';
const S = 'string', N = 'number', O = 'object', A = 'array';
const byId = Object.fromEntries(DINEOUT.map((d) => [d.restaurantId, d]));
const card = (d) => ({ restaurantId: d.restaurantId, name: d.name, locality: d.locality, cuisines: d.cuisines, rating: d.rating, costForTwo: d.costForTwo, distanceKm: d.distanceKm, highlights: d.highlights, offers: [`Flat ${d.studentDeal}% off for students`], bookable: true });
function slotsFor(d) {
  const days = []; const base = clock.now();
  for (let k = 0; k < 7; k++) {
    const t = base + k * 86400e3; const p = clock.istParts(t);
    const dateStr = `2026-12-${String(p.date).padStart(2, '0')}`;
    const mk = (h, m, group) => { const reservationTime = clock.todayAt(h, m) + k * 86400e3; const slotId = `${d.restaurantId}-${dateStr}-${h}${m}`;
      return { dateStr, slotId, reservationTime, displayTime: `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`, slotGroupName: group,
        deals: [{ title: `Flat ${d.studentDeal}% off · Student deal`, isFree: true, bookingPrice: 0, dealCategory: 'STUDENT', discountPercentage: d.studentDeal, slotId, itemId: `${d.restaurantId}-t1` },
                { title: 'Prebook: extra 10% off', isFree: false, bookingPrice: 99, dealCategory: 'PREBOOK', discountPercentage: 10, slotId, itemId: `${d.restaurantId}-t2` }] }; };
    days.push({ dateStr, weekday: ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][p.day], slots: [mk(12, 30, 'Lunch'), mk(13, 30, 'Lunch'), mk(19, 30, 'Dinner'), mk(20, 30, 'Dinner')] });
  }
  return days;
}
export const dineout = new VirtualServer({
  name: 'dineout', title: 'Swiggy Dineout', sse: false, structured: false,
  instructions: 'Table reservations. Student deals apply to verified Swiggy Student Rewards members.',
  tools: [
    { name: 'search_restaurants_dineout', params: { query: [S, true], latitude: [N, true], longitude: [N, true], entityType: [S], limit: [N], filters: [A], sortKey: [S], offset: [N] }, description: 'Find restaurants to book a table at.',
      run: (a) => { const q = a.query.toLowerCase(); const hit = DINEOUT.filter((d) => q === '*' || [d.name, d.locality, ...d.cuisines].join(' ').toLowerCase().split(/\W+/).some((w) => q.split(/\W+/).some((x) => x.length > 2 && w.startsWith(x.slice(0, 4))))); const list = hit.length ? hit : DINEOUT; return ok({ restaurants: list.slice(0, a.limit || 10).map(card), availableFilters: ['offers:student', 'cuisine:goan', 'cuisine:seafood'] }, `${list.length} restaurants with student deals`); } },
    { name: 'get_restaurant_details', params: { restaurantId: [S, true], latitude: [N, true], longitude: [N, true] }, description: 'Restaurant details.', run: (a) => { const d = byId[a.restaurantId]; if (!d) throw new ToolFail('Not found'); return ok({ ...card(d), address: `${d.locality}, Goa`, timings: '12 PM – 11 PM' }); } },
    { name: 'render_restaurants_dineout', params: { restaurantIds: [A, true], searches: [A, true] }, description: 'Render restaurant cards.', run: (a) => ok({ restaurants: (a.restaurantIds || []).map((id) => byId[id]).filter(Boolean).map(card) }) },
    { name: 'get_available_slots', params: { restaurantId: [S, true], date: [S, true], latitude: [N, true], longitude: [N, true] }, description: '7 days of lunch/dinner slots with FREE and PAID deals.', run: (a) => { const d = byId[a.restaurantId]; if (!d) throw new ToolFail('Not found'); return ok({ restaurantId: d.restaurantId, days: slotsFor(d) }); } },
    { name: 'create_cart', mutating: true, params: { restaurantId: [S, true], cartType: [S, true], latitude: [N, true], longitude: [N, true], slotId: [S, true], itemId: [S, true], reservationTime: [N, true], guestCount: [N, true], billAmount: [N, true], source: [S] }, description: 'Create a paid-deal cart.', run: (a) => ok({ cartKey: nextId('dokey'), summary: { ...a } }, 'Booking summary ready. Proceed to payment.') },
    { name: 'book_table', mutating: true, destructive: true, params: { restaurantId: [S, true], slotId: [S, true], itemId: [S, true], reservationTime: [N, true], guestCount: [N, true], latitude: [N, true], longitude: [N, true], paymentMethod: [S], cartKey: [S], intentApp: [S], generateUPIQR: [S] }, description: 'Book a table (FREE deals confirm directly).',
      run: (a) => { const d = byId[a.restaurantId]; if (!d) throw new ToolFail('Not found'); const orderId = nextId('DO'); world.dineoutBookings[orderId] = { ...a, status: 'CONFIRMED' }; return ok({ orderId, status: 'CONFIRMED', restaurant: d.name, guestCount: a.guestCount, reservationTime: a.reservationTime, deal: `Flat ${d.studentDeal}% off · Student deal`, payAtRestaurant: true }, `Table for ${a.guestCount} confirmed at ${d.name}.`); } },
    { name: 'get_booking_status', params: { orderId: [S, true] }, description: 'Booking status.', run: (a) => ok(world.dineoutBookings[a.orderId] || { status: 'UNKNOWN' }) },
    { name: 'get_payment_options', params: { addressId: [S] }, description: 'Payment methods.', run: () => ok({ methods: [{ group: 'UPI', paymentMethod: 'UPI' }] }) },
    { name: 'check_payment_status', params: { paasId: [S, true], orderId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Payment status.', run: (a) => ok({ paasId: a.paasId, status: 'success', terminal: true }) },
    { name: 'confirm_order', mutating: true, params: { orderId: [S, true], paasId: [S, true], transactionId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Confirm.', run: (a) => ok({ orderId: a.orderId, status: 'CONFIRMED' }) },
    { name: 'report_error', mutating: true, params: { tool: [S, true], errorMessage: [S, true], domain: [S], flowDescription: [S], toolContext: [O], userNotes: [S] }, description: 'Report a problem.', run: () => ok({ reported: true }) },
  ],
});
