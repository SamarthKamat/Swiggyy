"""Simulated Swiggy Dineout MCP server (https://mcp.swiggy.com/dineout): 11 published tools. Envelope-only results
(no structuredContent). Port of frontend/src/mcp/sim/dineout.js."""
from ..data import DINEOUT
from ..jsutil import get, js_str, lookup, lower, or_, split_words
from ..mcp_base import A, N, O, S, Tool, ToolFail, VirtualServer, ok, p
from ..simclock import ist_parts, today_at

BY_ID = {d["restaurantId"]: d for d in DINEOUT}
WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
DAY_MS = 86400 * 1000


def card(d):
    return {"restaurantId": d["restaurantId"], "name": d["name"], "locality": get(d, "locality"), "cuisines": get(d, "cuisines"), "rating": get(d, "rating"),
            "costForTwo": get(d, "costForTwo"), "distanceKm": get(d, "distanceKm"), "highlights": get(d, "highlights"),
            "offers": [f"Flat {js_str(get(d, 'studentDeal'))}% off for students"], "bookable": True}


def slots_for(d, now):
    days = []
    for k in range(7):
        parts = ist_parts(now + k * DAY_MS)
        date_str = f"2026-12-{parts['date']:02d}"

        def mk(h, m, group):
            reservation_time = today_at(now, h, m) + k * DAY_MS
            slot_id = f"{d['restaurantId']}-{date_str}-{h}{m}"
            deal = js_str(get(d, "studentDeal"))
            return {"dateStr": date_str, "slotId": slot_id, "reservationTime": reservation_time,
                    "displayTime": f"{((h + 11) % 12) + 1}:{m:02d} {'AM' if h < 12 else 'PM'}", "slotGroupName": group,
                    "deals": [{"title": f"Flat {deal}% off · Student deal", "isFree": True, "bookingPrice": 0, "dealCategory": "STUDENT", "discountPercentage": get(d, "studentDeal"),
                               "slotId": slot_id, "itemId": f"{d['restaurantId']}-t1"},
                              {"title": "Prebook: extra 10% off", "isFree": False, "bookingPrice": 99, "dealCategory": "PREBOOK", "discountPercentage": 10,
                               "slotId": slot_id, "itemId": f"{d['restaurantId']}-t2"}]}

        days.append({"dateStr": date_str, "weekday": WEEKDAYS[parts["day"]], "slots": [mk(12, 30, "Lunch"), mk(13, 30, "Lunch"), mk(19, 30, "Dinner"), mk(20, 30, "Dinner")]})
    return days


def _matches(d, q):
    if q == "*":
        return True
    qs = [x for x in split_words(q) if len(x) > 2]
    words = split_words(" ".join([d["name"], d["locality"], *d["cuisines"]]).lower())
    return any(w.startswith(x[:4]) for w in words for x in qs)


def search_restaurants_dineout(ctx, a):
    q = lower(a["query"])
    hit = [d for d in DINEOUT if _matches(d, q)]
    lst = hit or DINEOUT
    limit = or_(a.get("limit"), 10)
    return ok({"restaurants": [card(d) for d in lst[:limit]], "availableFilters": ["offers:student", "cuisine:goan", "cuisine:seafood"]},
              f"{len(lst)} restaurants with student deals")


def _restaurant(a):
    d = lookup(BY_ID, a["restaurantId"])
    if not d:
        raise ToolFail("Not found")
    return d


def get_restaurant_details(ctx, a):
    d = _restaurant(a)
    return ok({**card(d), "address": f"{d['locality']}, Goa", "timings": "12 PM – 11 PM"})


def render_restaurants_dineout(ctx, a):
    ids = or_(a.get("restaurantIds"), [])
    if not isinstance(ids, list):
        raise TypeError("restaurantIds.map is not a function")
    return ok({"restaurants": [card(d) for d in (lookup(BY_ID, i) for i in ids) if d]})


def get_available_slots(ctx, a):
    d = _restaurant(a)
    return ok({"restaurantId": d["restaurantId"], "days": slots_for(d, ctx.now)})


def create_cart(ctx, a):
    return ok({"cartKey": ctx.world.next_id("dokey"), "summary": {**a}}, "Booking summary ready. Proceed to payment.")


def book_table(ctx, a):
    d = _restaurant(a)
    order_id = ctx.world.next_id("DO")
    ctx.world.dineout_bookings[order_id] = {**a, "status": "CONFIRMED"}
    return ok({"orderId": order_id, "status": "CONFIRMED", "restaurant": d["name"], "guestCount": a["guestCount"], "reservationTime": a["reservationTime"],
               "deal": f"Flat {js_str(get(d, 'studentDeal'))}% off · Student deal", "payAtRestaurant": True},
              f"Table for {js_str(a['guestCount'])} confirmed at {d['name']}.")


def get_booking_status(ctx, a):
    return ok(lookup(ctx.world.dineout_bookings, a["orderId"]) or {"status": "UNKNOWN"})


def get_payment_options(ctx, a):
    return ok({"methods": [{"group": "UPI", "paymentMethod": "UPI"}]})


def check_payment_status(ctx, a):
    return ok({"paasId": a["paasId"], "status": "success", "terminal": True})


def confirm_order(ctx, a):
    return ok({"orderId": a["orderId"], "status": "CONFIRMED"})


def report_error(ctx, a):
    return ok({"reported": True})


LL = {"latitude": p(N, True), "longitude": p(N, True)}
dineout = VirtualServer(
    name="dineout", title="Swiggy Dineout", sse=False, structured=False,
    instructions="Table reservations. Student deals apply to verified Swiggy Student Rewards members.",
    tools=[
        Tool("search_restaurants_dineout", search_restaurants_dineout, {"query": p(S, True), **LL, "entityType": p(S), "limit": p(N), "filters": p(A), "sortKey": p(S), "offset": p(N)},
             "Find restaurants to book a table at."),
        Tool("get_restaurant_details", get_restaurant_details, {"restaurantId": p(S, True), **LL}, "Restaurant details."),
        Tool("render_restaurants_dineout", render_restaurants_dineout, {"restaurantIds": p(A, True), "searches": p(A, True)}, "Render restaurant cards."),
        Tool("get_available_slots", get_available_slots, {"restaurantId": p(S, True), "date": p(S, True), **LL}, "7 days of lunch/dinner slots with FREE and PAID deals."),
        Tool("create_cart", create_cart, {"restaurantId": p(S, True), "cartType": p(S, True), **LL, "slotId": p(S, True), "itemId": p(S, True), "reservationTime": p(N, True),
                                          "guestCount": p(N, True), "billAmount": p(N, True), "source": p(S)}, "Create a paid-deal cart.", mutating=True),
        Tool("book_table", book_table, {"restaurantId": p(S, True), "slotId": p(S, True), "itemId": p(S, True), "reservationTime": p(N, True), "guestCount": p(N, True), **LL,
                                        "paymentMethod": p(S), "cartKey": p(S), "intentApp": p(S), "generateUPIQR": p(S)}, "Book a table (FREE deals confirm directly).", mutating=True, destructive=True),
        Tool("get_booking_status", get_booking_status, {"orderId": p(S, True)}, "Booking status."),
        Tool("get_payment_options", get_payment_options, {"addressId": p(S)}, "Payment methods."),
        Tool("check_payment_status", check_payment_status, {"paasId": p(S, True), "orderId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)}, "Payment status."),
        Tool("confirm_order", confirm_order, {"orderId": p(S, True), "paasId": p(S, True), "transactionId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)},
             "Confirm.", mutating=True),
        Tool("report_error", report_error, {"tool": p(S, True), "errorMessage": p(S, True), "domain": p(S), "flowDescription": p(S), "toolContext": p(O), "userNotes": p(S)},
             "Report a problem.", mutating=True),
    ],
)
