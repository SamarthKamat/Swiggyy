"""Simulated Swiggy Food MCP server (https://mcp.swiggy.com/food): the 20 published tool names, camelCase params.
Port of frontend/src/mcp/sim/food.js. Answers as Server-Sent Events, like the real Food server."""
import time

from ..data import ADDRESSES, ITEM_BY_ID, PLACES, RESTAURANT_BY_ID, RESTAURANTS, RUN_STAGE_P as SP
from ..jsutil import UNDEF, get, js_str, lookup, lower, num, or_, split_spaces, truthy
from ..mcp_base import A, B, N, O, S, Tool, ToolFail, VirtualServer, ok, p


def wall_ms():
    """Date.now() (placedAt is real time, like the browser simulation)."""
    return int(time.time() * 1000)


def rest_card(r, is_open):
    badges = [b for b in [r.get("runReady") and "Run-Ready", r.get("protein") and "EatRight", r.get("celebration") and "Celebration", r.get("pureVeg") and "Pure veg"] if b]
    return {
        "id": r["id"], "name": r["name"], "areaName": r["area"], "cuisines": r["cuisines"], "avgRating": r["rating"], "totalRatingsString": r["ratings"],
        "costForTwo": f"₹{js_str(r['costForTwo'])} for two", "distanceKm": get(r, "distanceKm"), "availabilityStatus": "OPEN" if is_open else "UNAVAILABLE",
        "unavailableReason": UNDEF if is_open else "Outside delivery radius", "badges": badges,
        "deliveryTime": "CampusRun · next run 8:30 PM" if is_open else UNDEF, "tagline": get(r, "tagline"),
    }


def matches(r, q):
    q = lower(q).strip() if truthy(q) else ""
    if not q or q in ("run-ready", "runready", "campusrun", "run menu", "all", "dinner", "food", "popular"):
        return True
    hay = " ".join(["" if v is None else str(v) for v in [r["name"], r["area"], r.get("tagline"), *r["cuisines"]]]).lower()
    return q in hay or any(q in i["name"].lower() for c in r["menu"] for i in c["items"])


def is_serviceable(a):
    if truthy(a.get("addressId")):
        return a["addressId"] != "addr_gim_shelf"
    if truthy(a.get("latitude")) and truthy(a.get("longitude")):
        return abs(a["longitude"] - PLACES["gim"]["lng"]) > 0.05  # campus coordinates fall outside every radius
    return True


def get_addresses(ctx, a):
    return ok({"addresses": [{"id": x["id"], "tag": x["tag"], "label": x["label"], "fullAddress": f"{x['addressLine']}, {x['addressLine2']}, {x['city']} {x['postalCode']}",
                              "latitude": x["lat"], "longitude": x["lng"], "serviceability": x["serviceability"]} for x in ADDRESSES],
               "defaultAddressId": "addr_hub_mapusa", "resolutionSource": "ranked_saved_address",
               "pagination": {"page": 1, "pageSize": 10, "total": len(ADDRESSES), "totalPages": 1, "hasMore": False}})


def search_restaurants(ctx, a):
    is_open = is_serviceable(a)
    lst = [r for r in RESTAURANTS if matches(r, a.get("query"))]
    if a.get("collection") == "EATRIGHT":
        lst = [r for r in lst if truthy(r.get("protein"))]
    off = or_(a.get("offset"), 0)
    page = lst[off:off + 20]
    msg = f"{len(lst)} restaurants open for the next run" if is_open else f"0 of {len(lst)} restaurants deliver here on demand (outside delivery radius)"
    return ok({"restaurants": [rest_card(r, is_open) for r in page], "total": len(lst), "nextOffset": off + 20 if off + 20 < len(lst) else None}, msg)


def get_restaurant_menu(ctx, a):
    r = lookup(RESTAURANT_BY_ID, a["restaurantId"])
    if not r:
        raise ToolFail("Restaurant not found")
    size = min(or_(a.get("pageSize"), 5), 8)
    page = or_(a.get("page"), 1)
    cats = [{"name": c["cat"], "totalItems": len(c["items"]), "hasMoreItems": False,
             "items": [{"id": i["id"], "name": i["name"], "price": i["price"], "isVeg": i["veg"], "isBestseller": truthy(i.get("best")),
                        "description": or_(i.get("desc"), ""), "proteinG": get(i, "protein")} for i in c["items"][:10]]}
            for c in r["menu"][(page - 1) * size:page * size]]
    total_pages = -(-len(r["menu"]) // size)
    return ok({"restaurant": rest_card(r, True), "categories": cats, "pagination": {"page": page, "pageSize": size, "totalPages": total_pages, "hasMore": page * size < len(r["menu"])}})


def search_menu(ctx, a):
    veg = a.get("vegFilter", UNDEF)
    is_num = isinstance(veg, (int, float)) and not isinstance(veg, bool)
    if veg is not UNDEF and not (is_num and veg in (0, 1)):
        raise ToolFail("vegFilter must be 0 or 1 (1 = veg only)")
    q = lower(a["query"])
    added = a.get("restaurantIdOfAddedItem")
    pool = [r for r in [lookup(RESTAURANT_BY_ID, added)] if r] if truthy(added) else RESTAURANTS
    veg_only = is_num and veg == 1
    words = [w for w in split_spaces(q) if len(w) > 2]
    items = []
    for r in pool:
        for c in r["menu"]:
            for i in c["items"]:
                if veg_only and not i["veg"]:
                    continue
                hay = f"{i['name']} {c['cat']} {js_str(get(i, 'role'))} {'veg' if i['veg'] else 'non-veg nonveg'} {' '.join(r['cuisines'])}".lower()
                if q == "*" or any(w in hay for w in words):
                    items.append({"id": i["id"], "name": i["name"], "price": i["price"], "isVeg": i["veg"], "category": c["cat"], "role": get(i, "role"),
                                  "isBestseller": truthy(i.get("best")), "restaurantId": r["id"], "restaurantName": r["name"], "variants": None, "variantsV2": None})
    off = or_(a.get("offset"), 0)
    return ok({"items": items[off:off + 30], "total": len(items), "nextOffset": off + 30 if off + 30 < len(items) else None, "vegFilterApplied": veg_only})


def update_food_cart(ctx, a):
    w = ctx.world
    r = lookup(RESTAURANT_BY_ID, a["restaurantId"])
    if not r:
        raise ToolFail("Restaurant not found")
    cart_items = a["cartItems"]
    if not isinstance(cart_items, list):
        raise TypeError("cartItems is not iterable")
    for ci in cart_items:
        item_id = get(ci, "menu_item_id")
        it = lookup(ITEM_BY_ID, item_id)
        if not it or it["restaurantId"] != r["id"]:
            raise ToolFail(f"Item {js_str(item_id)} is not on {r['name']}'s menu")
    items = [{"menu_item_id": ci["menu_item_id"], "quantity": ci.get("quantity")} for ci in cart_items if num(ci.get("quantity")) > 0]
    same = w.food_cart is not None and w.food_cart["restaurantId"] == r["id"]
    w.food_cart = {"cartId": w.food_cart["cartId"] if same else w.next_id("cart"), "restaurantId": r["id"], "restaurantName": r["name"], "items": items,
                   "coupon": w.food_cart["coupon"] if same else None}
    n = sum(i["quantity"] for i in items)
    return ok({"cartId": w.food_cart["cartId"], "restaurantId": r["id"], "itemCount": n},
              f"Cart updated: {n} item{'' if n == 1 else 's'} from {r['name']}. Call get_food_cart to show it.")


def get_food_cart(ctx, a):
    return ok(ctx.world.food_cart_view())


def flush_food_cart(ctx, a):
    ctx.world.food_cart = None
    return ok({"cleared": True}, "Cart cleared.")


def fetch_food_coupons(ctx, a):
    return ok({"bestCoupons": [
        {"code": "RUNFIRST", "title": "₹50 off your first CampusRun order", "discount": 50, "minOrder": 299, "applicable": True, "paymentRestriction": None},
        {"code": "PODPARTY", "title": "10% off Wing Pod carts above ₹800 (max ₹80)", "discount": 80, "minOrder": 800, "applicable": True, "paymentRestriction": None},
    ], "paymentOffers": [{"code": "UPIRUN", "title": "Extra ₹20 cashback on UPI", "applicable": True}]})


def apply_food_coupon(ctx, a):
    w = ctx.world
    if not w.food_cart:
        raise ToolFail("Cart is empty")
    values = {"RUNFIRST": 50, "PODPARTY": 80}
    code = a["couponCode"]
    if not lookup(values, code):
        raise ToolFail(f"Coupon {js_str(code)} is not valid for this cart")
    w.food_cart["coupon"] = {"code": code, "discount": values[code]}
    return ok({"couponCode": code, "coupon_discount": values[code]}, f"{code} applied")


def get_payment_options(ctx, a):
    return ok({"methods": [
        {"group": "UPI", "paymentMethod": "UPI", "apps": [{"intentApp": "gpay://upi/", "name": "Google Pay"}, {"intentApp": "phonepe://pay", "name": "PhonePe"},
                                                        {"intentApp": "paytmmp://pay", "name": "Paytm"}, {"intentApp": "upi://pay", "name": "Other UPI app"}], "generateUPIQR": True},
        {"group": "SwiggyPay", "paymentMethod": "SwiggyPay", "swiggyMoney": {"available": True, "balance": 250}},
        {"group": "Cash", "paymentMethod": "Cash", "available": False, "reason": "Cash is not offered for shelf delivery"},
    ]})


def place_food_order(ctx, a):
    w = ctx.world
    cart = w.food_cart_view()
    if cart.get("isEmpty"):
        raise ToolFail("Cart is empty")
    order_id = w.next_id("CR")
    paas_id = w.next_id("paas")
    upi = a.get("paymentMethod") == "UPI"
    w.orders[order_id] = {"orderId": order_id, "kind": "food", "status": "PENDING_PAYMENT" if upi else "PLACED", "cart": cart, "slotId": "run_dinner",
                          "addressId": a["addressId"], "placedAt": wall_ms()}
    if upi:
        w.payments[paas_id] = {"polls": 0, "status": "pending", "orderId": order_id}
        return ok({"status": "PENDING_PAYMENT", "orderId": order_id, "paasId": paas_id, "cartId": cart["cartId"], "amount": cart["bill"]["toPay"],
                   "bridgeUrl": f"https://pay.campusrun.example/upi/{paas_id}", "upiIntentUrl": f"{or_(a.get('intentApp'), 'upi://pay')}?tr={order_id}",
                   "pollingIntervalInMs": 1000, "maxTimeToPollForInMs": 60000}, "Payment pending: approve the UPI request to place the order.")
    return ok({"status": "PLACED", "orderId": order_id, "amount": cart["bill"]["toPay"]}, "Order placed.")


def check_payment_status(ctx, a):
    pay = lookup(ctx.world.payments, a["paasId"])
    if not pay:
        raise ToolFail("Unknown payment")
    pay["polls"] += 1
    if pay["polls"] >= 2:
        pay["status"] = "success"
    return ok({"paasId": a["paasId"], "orderId": pay["orderId"], "status": pay["status"], "terminal": pay["status"] != "pending",
               "isTerminalSuccess": pay["status"] == "success", "isTerminalFailure": False, "confirmed": False})


def confirm_order(ctx, a):
    w = ctx.world
    o = lookup(w.orders, a["orderId"])
    if not o:
        raise ToolFail("Unknown order")
    pay = next((x for x in w.payments.values() if x["orderId"] == o["orderId"]), None)
    if o["status"] == "PENDING_PAYMENT" and (not pay or pay["status"] != "success"):
        raise ToolFail("Payment is not complete for this order: poll check_payment_status until it succeeds")
    if o["status"] == "PLACED":
        return ok({"orderId": o["orderId"], "status": "PLACED", "run": "Dinner Run · 8:30 PM", "dropAt": "GIM Gate Shelf", "etaText": "Arrives 8:30 PM", "alreadyConfirmed": True}, "Order already placed.")
    o["status"] = "PLACED"
    w.fill["run_dinner"] += 1
    return ok({"orderId": o["orderId"], "status": "PLACED", "run": "Dinner Run · 8:30 PM", "dropAt": "GIM Gate Shelf", "etaText": "Arrives 8:30 PM"}, "Order placed in the Dinner Run.")


def track_food_order(ctx, a):
    w = ctx.world
    prog = w.run["progress"]
    steps = [("CUTOFF", "Run locked at 7:45 PM", SP["CUTOFF"]), ("PREPARING", "Kitchens packing your pod order", SP["PREPARING"]), ("AT_HUB", "Sealed bags at the Mapusa Run Hub", SP["AT_HUB"]),
             ("ON_THE_WAY", "EV van left the hub at 7:52 PM", SP["ON_THE_WAY"]), ("AT_SHELF", "In the GIM Gate Shelf", SP["AT_SHELF"])]
    reached = [s for s in steps if prog >= s[2]]
    cur = reached[-1] if reached else steps[0]
    oid = a.get("orderId")
    orders = [o for o in w.orders.values() if o["kind"] == "food" and (not truthy(oid) or o["orderId"] == oid)]
    return ok({"orders": [{"orderId": o["orderId"], "status": cur[0], "statusText": cur[1], "progress": prog, "etaText": "Delivered to shelf" if prog >= 0.98 else "Arrives 8:30 PM",
                           "temperatureC": w.run["tempC"], "run": {"slotId": "run_dinner", "vehicle": "EV cargo 3W · GA-03-EV-1182", "bagsOnboard": w.run["bags"]}} for o in orders]})


def get_food_delivery_status(ctx, a):
    prog = ctx.world.run["progress"]
    return ok({"orderId": a["orderId"], "progress": prog, "status": "DELIVERED" if prog >= 0.98 else "IN_TRANSIT"})


def get_food_orders(ctx, a):
    out = []
    for o in ctx.world.orders.values():
        if o["kind"] != "food":
            continue
        rest = o["cart"]["restaurant"]
        out.append({"orderId": o["orderId"], "status": o["status"], "restaurant": rest["name"] if rest else rest, "amount": o["cart"]["bill"]["toPay"]})
    return ok({"orders": out})


def get_food_order_details(ctx, a):
    o = lookup(ctx.world.orders, a["orderId"])
    if not o:
        raise ToolFail("Unknown order")
    return ok(o)


def create_address(ctx, a):
    return ok({"addressId": ctx.world.next_id("addr"), **a})


def delete_address(ctx, a):
    return ok({"deleted": a["addressId"]})


def report_error(ctx, a):
    return ok({"reported": True})


LATLNG = {"latitude": p(N), "longitude": p(N)}
food = VirtualServer(
    name="food", title="Swiggy Food", sse=True, structured=True,
    instructions="Swiggy Food delivery. Restaurants serviceable at the CampusRun Hub address are deliverable to campus via scheduled runs.",
    tools=[
        Tool("get_addresses", get_addresses, {"page": p(N), "pageSize": p(N), "explicitAddressId": p(S), "selectedAddressId": p(S), **LATLNG}, "Saved addresses with serviceability."),
        Tool("search_restaurants", search_restaurants, {"query": p(S, True), "addressId": p(S), **LATLNG, "offset": p(N), "collection": p(S)}, "Search restaurants for delivery at an address."),
        Tool("get_restaurant_menu", get_restaurant_menu, {"restaurantId": p(S, True), "addressId": p(S), **LATLNG, "page": p(N), "pageSize": p(N)}, "Paginated menu categories and dishes."),
        Tool("search_menu", search_menu, {"query": p(S, True), "addressId": p(S), **LATLNG, "restaurantIdOfAddedItem": p(S), "vegFilter": p(N), "offset": p(N)}, "Search dishes; vegFilter 1 = veg only."),
        Tool("update_food_cart", update_food_cart, {"restaurantId": p(S, True), "cartItems": p(A, True), "addressId": p(S), **LATLNG, "restaurantName": p(S), "cutleryOptIn": p(B)},
             "Add or update items in the food cart (single restaurant).", mutating=True),
        Tool("get_food_cart", get_food_cart, {"addressId": p(S, True), "restaurantName": p(S)}, "Current food cart with bill details."),
        Tool("flush_food_cart", flush_food_cart, {}, "Empty the food cart.", mutating=True, destructive=True),
        Tool("fetch_food_coupons", fetch_food_coupons, {"restaurantId": p(S, True), "addressId": p(S, True), "couponCode": p(S)}, "Coupons and offers for the cart."),
        Tool("apply_food_coupon", apply_food_coupon, {"couponCode": p(S, True), "addressId": p(S, True), "cartId": p(S)}, "Apply a coupon to the cart.", mutating=True),
        Tool("get_payment_options", get_payment_options, {"addressId": p(S)}, "Payment methods for this cart."),
        Tool("place_food_order", place_food_order, {"addressId": p(S, True), "paymentMethod": p(S), "intentApp": p(S), "generateUPIQR": p(B), "noteToRestaurant": p(S)},
             "Place the order (confirm with the user first).", mutating=True, destructive=True),
        Tool("check_payment_status", check_payment_status, {"paasId": p(S, True), "orderId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)}, "Long-poll UPI payment status."),
        Tool("confirm_order", confirm_order, {"orderId": p(S, True), "addressId": p(S, True), "lat": p(N, True), "lng": p(N, True), "cartId": p(S), "transactionId": p(S)},
             "Confirm a paid order (Food takes orderId, addressId, lat, lng and cartId; no paasId).", mutating=True),
        Tool("track_food_order", track_food_order, {"orderId": p(S)}, "Status, ETA and progress of active orders."),
        Tool("get_food_delivery_status", get_food_delivery_status, {"orderId": p(S, True)}, "Delivery status for an order."),
        Tool("get_food_orders", get_food_orders, {"addressId": p(S, True), "activeOnly": p(B), "orderCount": p(N)}, "Recent food orders."),
        Tool("get_food_order_details", get_food_order_details, {"orderId": p(S, True)}, "Order details."),
        Tool("create_address", create_address, {"fullAddress": p(S, True), "addressLine": p(S, True), "addressLine2": p(S, True), "city": p(S, True), "postalCode": p(S, True),
                                                "addressCategory": p(S, True), "userName": p(S, True), "userPhone": p(S, True)}, "Save an address.", mutating=True),
        Tool("delete_address", delete_address, {"addressId": p(S, True)}, "Delete an address.", mutating=True, destructive=True),
        Tool("report_error", report_error, {"tool": p(S, True), "errorMessage": p(S, True), "domain": p(S), "flowDescription": p(S), "toolContext": p(O), "userNotes": p(S)},
             "Report a tool problem to Swiggy.", mutating=True),
    ],
)
