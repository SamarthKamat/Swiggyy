"""Simulated Swiggy Scenes MCP server (https://mcp.swiggy.com/scenes): 15 published tools. Envelope-only results.
Port of frontend/src/mcp/sim/scenes.js."""
from ..data import EVENTS, PLACES
from ..jsutil import get, js_str, lookup, lower
from ..mcp_base import N, O, S, Tool, ToolFail, VirtualServer, ok, p

BY_ID = {e["eventId"]: e for e in EVENTS}
CHIPS = [{"id": 101, "label": "Music"}, {"id": 102, "label": "Comedy"}, {"id": 103, "label": "Food"}, {"id": 104, "label": "Outdoors"}]


def card(e):
    return {"eventId": e["eventId"], "title": e["title"], "venueName": get(e, "venue"), "upcomingDate": get(e, "when"), "price": get(e, "price"), "genre": get(e, "genre")}


def _event(a):
    e = lookup(BY_ID, a["eventId"])
    if not e:
        raise ToolFail("Event not found")
    return e


def discover_events(ctx, a):
    return ok({"events": [card(e) for e in EVENTS], "chips": CHIPS, "latitude": PLACES["gim"]["lat"], "longitude": PLACES["gim"]["lng"]},
              f"{len(EVENTS)} events this weekend near North Goa")


def search_events(ctx, a):
    q = lower(a["query"])
    return ok({"events": [card(e) for e in EVENTS if q in e["title"].lower()][:4]})


def get_events_collection(ctx, a):
    want = js_str(a["collectionIdentifier"])
    c = next((x for x in CHIPS if str(x["id"]) == want), None)
    return ok({"events": [card(e) for e in EVENTS if not c or e.get("genre") == c["label"]]})


def get_event_details(ctx, a):
    e = _event(a)
    return ok({**card(e), "venueId": f"ven_{e['eventId']}", "formattedAddress": f"{js_str(get(e, 'venue'))}, Goa"})


def get_event_venue_info(ctx, a):
    return ok({"eventId": a["eventId"], "venueName": get(lookup(BY_ID, a["eventId"]) or {}, "venue")})


def list_event_shows(ctx, a):
    e = _event(a)
    eid = e["eventId"]
    return ok({"shows": [{"showId": f"show_{eid}_1", "showTime": get(e, "when"), "tickets": [{"ticketId": f"t_{eid}_ga", "name": "General", "price": get(e, "price"), "available": 64}]}]})


def create_event_cart(ctx, a):
    return ok({"cartKey": ctx.world.next_id("evkey"), "checkoutMode": "UPI", "guestCount": a["guestCount"]})


def get_event_cart(ctx, a):
    return ok({"cartKey": a["cartKey"]})


def place_event_order(ctx, a):
    order_id = ctx.world.next_id("EV")
    ctx.world.event_orders[order_id] = {"status": "PENDING_PAYMENT"}
    return ok({"orderId": order_id, "status": "PENDING_PAYMENT", "paasId": ctx.world.next_id("paas")})


def get_event_booking_status(ctx, a):
    return ok({"booking": lookup(ctx.world.event_orders, a["orderId"]) or {"status": "UNKNOWN"}})


def get_saved_locations(ctx, a):
    return ok({"locations": [{"label": "GIM campus", "latitude": PLACES["gim"]["lat"], "longitude": PLACES["gim"]["lng"]}]})


def get_payment_options(ctx, a):
    return ok({"methods": [{"group": "UPI", "paymentMethod": "UPI"}]})


def check_payment_status(ctx, a):
    return ok({"paasId": a["paasId"], "status": "success", "terminal": True})


def confirm_order(ctx, a):
    return ok({"orderId": a["orderId"], "status": "CONFIRMED"})


def report_error(ctx, a):
    return ok({"reported": True})


LOC = {"latitude": p(N), "longitude": p(N), "addressId": p(S)}
SHOW = {"venueId": p(S), "latitude": p(N), "longitude": p(N), "dateSummaryStartTime": p(S), "dateSummaryEndTime": p(S), "showStartTime": p(S), "showEndTime": p(S)}
scenes = VirtualServer(
    name="scenes", title="Swiggy Scenes", sse=False, structured=False,
    instructions="Events and shows. Weekend Out bundles a pod outing: event tickets plus a Dineout table.",
    tools=[
        Tool("discover_events", discover_events, LOC, "Discover events near a location."),
        Tool("search_events", search_events, {"query": p(S, True), **LOC}, "Search events by name."),
        Tool("get_events_collection", get_events_collection, {"collectionIdentifier": p(S, True), **LOC}, "Events in a genre chip."),
        Tool("get_event_details", get_event_details, {"eventId": p(S, True), "latitude": p(N), "longitude": p(N)}, "Event details incl. venueId."),
        Tool("get_event_venue_info", get_event_venue_info, {"eventId": p(S, True), **SHOW}, "Venue metadata."),
        Tool("list_event_shows", list_event_shows, {"eventId": p(S, True), **SHOW}, "Shows and ticket types."),
        Tool("create_event_cart", create_event_cart, {"venueId": p(S, True), "showId": p(S, True), "ticketId": p(S, True), "showTime": p(S, True), "guestCount": p(N, True),
                                                      "latitude": p(N, True), "longitude": p(N, True)}, "Create a ticket cart.", mutating=True),
        Tool("get_event_cart", get_event_cart, {"cartKey": p(S, True), "latitude": p(N, True), "longitude": p(N, True)}, "Ticket cart."),
        Tool("place_event_order", place_event_order, {"cartKey": p(S, True), "paymentMethod": p(S, True), "intentApp": p(S)}, "Book tickets.", mutating=True, destructive=True),
        Tool("get_event_booking_status", get_event_booking_status, {"orderId": p(S, True)}, "Booking status."),
        Tool("get_saved_locations", get_saved_locations, {"latitude": p(N), "longitude": p(N)}, "Saved locations."),
        Tool("get_payment_options", get_payment_options, {"cartKey": p(S, True), "addressId": p(S)}, "Payment methods (no cash)."),
        Tool("check_payment_status", check_payment_status, {"paasId": p(S, True), "orderId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)}, "Payment status."),
        Tool("confirm_order", confirm_order, {"orderId": p(S, True), "paasId": p(S, True), "transactionId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)},
             "Confirm.", mutating=True),
        Tool("report_error", report_error, {"tool": p(S, True), "errorMessage": p(S, True), "domain": p(S), "flowDescription": p(S), "toolContext": p(O), "userNotes": p(S)},
             "Report a problem.", mutating=True),
    ],
)
