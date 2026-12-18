"""Simulated Swiggy Instamart MCP server (https://mcp.swiggy.com/im): 16 published tools. Port of frontend/src/mcp/sim/im.js."""
from ..data import ADDRESSES, PRODUCT_BY_SPIN, PRODUCTS
from ..jsutil import get, js_str, lookup, lower, num, or_, split_words
from ..mcp_base import A, B, N, O, S, Tool, ToolFail, VirtualServer, ok, p


def card(x):
    return {"productId": x["productId"], "displayName": x["name"], "tag": or_(x.get("tag"), None),
            "variations": [{"spinId": x["spinId"], "skuId": x["skuId"], "quantityDescription": x["qty"], "price": {"offerPrice": x["price"], "mrp": x["mrp"]}, "inStock": True}]}


def _prefix_match(text, q):
    """Any word of `text` starts with the first 4 letters of a query word longer than 2 letters."""
    qs = [x for x in split_words(q) if len(x) > 2]
    return any(w.startswith(x[:4]) for w in split_words(text.lower()) for x in qs)


def get_addresses(ctx, a):
    return ok({"addresses": [{"id": x["id"], "label": x["label"], "latitude": x["lat"], "longitude": x["lng"]} for x in ADDRESSES], "defaultAddressId": "addr_hub_mapusa"})


def search_products(ctx, a):
    q = lower(a["query"])
    lst = [x for x in PRODUCTS if q == "*" or _prefix_match(f"{x['name']} {or_(x.get('tag'), '')}", q)]
    return ok({"products": [card(x) for x in lst], "store": "Instamart · Mapusa", "nextOffset": None})


def your_go_to_items(ctx, a):
    return ok({"items": [card(x) for x in PRODUCTS if x.get("tag") in ("Go-to", "EatRight", "Exam week")]})


def update_cart(ctx, a):
    items = a["items"]
    if not isinstance(items, list):
        raise TypeError("items is not iterable")
    for i in items:
        if not lookup(PRODUCT_BY_SPIN, get(i, "spinId")):
            raise ToolFail(f"Unknown spinId {js_str(get(i, 'spinId'))}")
    ctx.world.im_cart = [{"spinId": i["spinId"], "skuId": get(i, "skuId"), "quantity": i.get("quantity")} for i in items if num(i.get("quantity")) > 0]
    return ok(ctx.world.im_cart_view(), "Cart updated")


def get_cart(ctx, a):
    return ok(ctx.world.im_cart_view(), "Cart loaded")


def clear_cart(ctx, a):
    ctx.world.im_cart = []
    return ok(None, "Cart cleared.")


def checkout(ctx, a):
    w = ctx.world
    v = w.im_cart_view()
    if not v["items"]:
        raise ToolFail("Cart is empty")
    order_id = w.next_id("IM")
    w.orders[order_id] = {"orderId": order_id, "kind": "im", "status": "PLACED", "cart": v}
    return ok({"orders": [{"orderId": order_id, "store": "Instamart · Mapusa", "status": "PLACED", "amount": v["bill"]["toPay"],
                           "paidWith": or_(a.get("paymentMethod"), "SwiggyPay"), "rideAlong": "Dinner Run · 8:30 PM"}]},
              "Paid from Swiggy Money. Order placed." if a.get("paymentMethod") == "SwiggyPay" else "Order placed.")


def get_payment_options(ctx, a):
    return ok({"methods": [{"group": "SwiggyPay", "paymentMethod": "SwiggyPay", "swiggyMoney": {"available": True, "balance": 250}},
                           {"group": "UPI", "paymentMethod": "UPI", "generateUPIQR": True}]})


def check_payment_status(ctx, a):
    return ok({"paasId": a["paasId"], "status": "success", "terminal": True, "isTerminalSuccess": True})


def confirm_order(ctx, a):
    return ok({"orderId": a["orderId"], "status": "PLACED"})


def get_orders(ctx, a):
    return ok({"orders": [{"orderId": o["orderId"], "status": o["status"]} for o in ctx.world.orders.values() if o["kind"] == "im"]})


def track_order(ctx, a):
    return ok({"orderId": a["orderId"], "status": "DELIVERED" if ctx.world.run["progress"] >= 0.98 else "IN_TRANSIT", "rideAlong": "Dinner Run · 8:30 PM"})


def get_delivery_status(ctx, a):
    return ok({"orderId": a["orderId"], "progress": ctx.world.run["progress"]})


def create_address(ctx, a):
    return ok({"addressId": ctx.world.next_id("addr"), **a})


def delete_address(ctx, a):
    return ok({"deleted": a["addressId"]})


def report_error(ctx, a):
    return ok({"reported": True})


ADDRESS_FIELDS = {k: p(S, True) for k in ("fullAddress", "addressLine", "addressLine2", "city", "postalCode", "addressCategory", "userName", "userPhone")}
im = VirtualServer(
    name="im", title="Swiggy Instamart", sse=False, structured=True,
    instructions="Instamart grocery. CampusRun add-ons ride in the same scheduled run from the Mapusa store.",
    tools=[
        Tool("get_addresses", get_addresses, {"page": p(N), "pageSize": p(N), "explicitAddressId": p(S), "selectedAddressId": p(S), "latitude": p(N), "longitude": p(N)}, "Saved addresses."),
        Tool("search_products", search_products, {"query": p(S, True), "addressId": p(S), "latitude": p(N), "longitude": p(N), "offset": p(N)}, "Search products with variants."),
        Tool("your_go_to_items", your_go_to_items, {"addressId": p(S, True), "offset": p(N)}, "Frequently bought items."),
        Tool("update_cart", update_cart, {"items": p(A, True), "selectedAddressId": p(S), "latitude": p(N), "longitude": p(N)}, "Replace the Instamart cart.", mutating=True),
        Tool("get_cart", get_cart, {}, "Current Instamart cart."),
        Tool("clear_cart", clear_cart, {}, "Empty the cart.", mutating=True, destructive=True),
        Tool("checkout", checkout, {"addressId": p(S, True), "paymentMethod": p(S), "intentApp": p(S), "generateUPIQR": p(B), "confirmDuplicate": p(B)},
             "Place and confirm the Instamart order.", mutating=True, destructive=True),
        Tool("get_payment_options", get_payment_options, {"addressId": p(S)}, "Payment methods."),
        Tool("check_payment_status", check_payment_status, {"paasId": p(S, True), "orderId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)}, "Payment status."),
        Tool("confirm_order", confirm_order, {"orderId": p(S, True), "paasId": p(S, True), "transactionId": p(S), "addressId": p(S), "cartId": p(S), "lat": p(N), "lng": p(N)},
             "Confirm a paid order.", mutating=True),
        Tool("get_orders", get_orders, {"count": p(N), "orderType": p(S), "activeOnly": p(B)}, "Recent orders."),
        Tool("track_order", track_order, {"orderId": p(S, True), "lat": p(N, True), "lng": p(N, True)}, "Track an order."),
        Tool("get_delivery_status", get_delivery_status, {"orderId": p(S, True), "addressId": p(S, True)}, "Delivery status."),
        Tool("create_address", create_address, ADDRESS_FIELDS, "Save an address.", mutating=True),
        Tool("delete_address", delete_address, {"addressId": p(S, True)}, "Delete an address.", mutating=True, destructive=True),
        Tool("report_error", report_error, {"tool": p(S, True), "errorMessage": p(S, True), "domain": p(S), "flowDescription": p(S), "toolContext": p(O), "userNotes": p(S)},
             "Report a problem.", mutating=True),
    ],
)
