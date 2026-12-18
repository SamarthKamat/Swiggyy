// Simulated Swiggy Scenes MCP server (https://mcp.swiggy.com/scenes): 15 published tools. Envelope-only results.
import { VirtualServer, ToolFail, ok } from './base.js';
import { world, nextId } from './world.js';
import { EVENTS, PLACES } from '../../data/goa.js';
const S = 'string', N = 'number', O = 'object';
const byId = Object.fromEntries(EVENTS.map((e) => [e.eventId, e]));
const chips = [{ id: 101, label: 'Music' }, { id: 102, label: 'Comedy' }, { id: 103, label: 'Food' }, { id: 104, label: 'Outdoors' }];
const card = (e) => ({ eventId: e.eventId, title: e.title, venueName: e.venue, upcomingDate: e.when, price: e.price, genre: e.genre });
const P = { latitude: [N], longitude: [N], addressId: [S] };
export const scenes = new VirtualServer({
  name: 'scenes', title: 'Swiggy Scenes', sse: false, structured: false,
  instructions: 'Events and shows. Weekend Out bundles a pod outing: event tickets plus a Dineout table.',
  tools: [
    { name: 'discover_events', params: P, description: 'Discover events near a location.', run: () => ({ data: { events: EVENTS.map(card), chips, latitude: PLACES.gim.lat, longitude: PLACES.gim.lng }, message: `${EVENTS.length} events this weekend near North Goa` }) },
    { name: 'search_events', params: { query: [S, true], ...P }, description: 'Search events by name.', run: (a) => ok({ events: EVENTS.filter((e) => e.title.toLowerCase().includes(a.query.toLowerCase())).slice(0, 4).map(card) }) },
    { name: 'get_events_collection', params: { collectionIdentifier: [S, true], ...P }, description: 'Events in a genre chip.', run: (a) => { const c = chips.find((x) => String(x.id) === String(a.collectionIdentifier)); return ok({ events: EVENTS.filter((e) => !c || e.genre === c.label).map(card) }); } },
    { name: 'get_event_details', params: { eventId: [S, true], latitude: [N], longitude: [N] }, description: 'Event details incl. venueId.', run: (a) => { const e = byId[a.eventId]; if (!e) throw new ToolFail('Event not found'); return ok({ ...card(e), venueId: `ven_${e.eventId}`, formattedAddress: `${e.venue}, Goa` }); } },
    { name: 'get_event_venue_info', params: { eventId: [S, true], venueId: [S], latitude: [N], longitude: [N], dateSummaryStartTime: [S], dateSummaryEndTime: [S], showStartTime: [S], showEndTime: [S] }, description: 'Venue metadata.', run: (a) => ok({ eventId: a.eventId, venueName: (byId[a.eventId] || {}).venue }) },
    { name: 'list_event_shows', params: { eventId: [S, true], venueId: [S], latitude: [N], longitude: [N], dateSummaryStartTime: [S], dateSummaryEndTime: [S], showStartTime: [S], showEndTime: [S] }, description: 'Shows and ticket types.', run: (a) => { const e = byId[a.eventId]; if (!e) throw new ToolFail('Event not found'); return ok({ shows: [{ showId: `show_${e.eventId}_1`, showTime: e.when, tickets: [{ ticketId: `t_${e.eventId}_ga`, name: 'General', price: e.price, available: 64 }] }] }); } },
    { name: 'create_event_cart', mutating: true, params: { venueId: [S, true], showId: [S, true], ticketId: [S, true], showTime: [S, true], guestCount: [N, true], latitude: [N, true], longitude: [N, true] }, description: 'Create a ticket cart.', run: (a) => ok({ cartKey: nextId('evkey'), checkoutMode: 'UPI', guestCount: a.guestCount }) },
    { name: 'get_event_cart', params: { cartKey: [S, true], latitude: [N, true], longitude: [N, true] }, description: 'Ticket cart.', run: (a) => ok({ cartKey: a.cartKey }) },
    { name: 'place_event_order', mutating: true, destructive: true, params: { cartKey: [S, true], paymentMethod: [S, true], intentApp: [S] }, description: 'Book tickets.', run: () => { const orderId = nextId('EV'); world.eventOrders[orderId] = { status: 'PENDING_PAYMENT' }; return ok({ orderId, status: 'PENDING_PAYMENT', paasId: nextId('paas') }); } },
    { name: 'get_event_booking_status', params: { orderId: [S, true] }, description: 'Booking status.', run: (a) => ok({ booking: world.eventOrders[a.orderId] || { status: 'UNKNOWN' } }) },
    { name: 'get_saved_locations', params: { latitude: [N], longitude: [N] }, description: 'Saved locations.', run: () => ok({ locations: [{ label: 'GIM campus', latitude: PLACES.gim.lat, longitude: PLACES.gim.lng }] }) },
    { name: 'get_payment_options', params: { cartKey: [S, true], addressId: [S] }, description: 'Payment methods (no cash).', run: () => ok({ methods: [{ group: 'UPI', paymentMethod: 'UPI' }] }) },
    { name: 'check_payment_status', params: { paasId: [S, true], orderId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Payment status.', run: (a) => ok({ paasId: a.paasId, status: 'success', terminal: true }) },
    { name: 'confirm_order', mutating: true, params: { orderId: [S, true], paasId: [S, true], transactionId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Confirm.', run: (a) => ok({ orderId: a.orderId, status: 'CONFIRMED' }) },
    { name: 'report_error', mutating: true, params: { tool: [S, true], errorMessage: [S, true], domain: [S], flowDescription: [S], toolContext: [O], userNotes: [S] }, description: 'Report a problem.', run: () => ok({ reported: true }) },
  ],
});
