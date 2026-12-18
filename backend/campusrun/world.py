"""State of the simulated Swiggy backend for one visitor: carts, orders, payments, Wing Pod, shelf cubbies, run
progress. Port of frontend/src/mcp/sim/world.js; every visitor gets their own World (see sessions.py)."""
from .data import ADDRESSES, ITEM_BY_ID, PRODUCT_BY_SPIN, RESTAURANT_BY_ID, RUN_SLOTS, RUN_TIMING
from .jsutil import js_round
from .simclock import today_at

FEE_STACK_PER_MEAL = 60  # typical delivery + platform + small-cart stack (model assumption)
RUN_FEE = 15


class World:
    def __init__(self):
        self.reset()

    def reset(self):
        self.food_cart = None        # {cartId, restaurantId, restaurantName, items:[{menu_item_id, quantity}], coupon}
        self.im_cart = []            # [{spinId, skuId, quantity}]
        self.orders = {}             # orderId -> order
        self.payments = {}           # paasId -> {polls, status, orderId}
        self.pod = None              # {podId, slotId, wing, members:[...]}
        self.cubbies = {}            # orderId -> {cubby, otp, ...}
        self.dineout_bookings = {}
        self.event_orders = {}
        self.run = {"slotId": "run_dinner", "progress": 0, "status": "OPEN", "tempC": 68, "bags": 31}
        self.fill = {"run_snack": 38, "run_dinner": 31, "run_mid": 7}
        self.seq = 4100

    def next_id(self, prefix):
        self.seq += 1
        return f"{prefix}-{self.seq}"

    # ---- views ----
    def slot_state(self, slot, now):
        at = today_at(now, *slot["time"])
        cut = today_at(now, *slot["cutoff"])
        status = "OPEN"
        if now >= at + 20 * 60000:
            status = "DELIVERED"
        elif now >= cut:
            status = "CLOSED"
        return {**slot, "departsAt": cut + RUN_TIMING["departAfterCutoffMin"] * 60000, "atGateAt": at - RUN_TIMING["gateBeforeSlotMin"] * 60000,
                "arrivesAt": at, "cutoffAt": cut, "status": status, "msToCutoff": cut - now, "fill": self.fill.get(slot["slotId"]) or 0}

    def all_slots(self, now):
        return [self.slot_state(s, now) for s in RUN_SLOTS]

    def food_cart_view(self):
        c = self.food_cart
        if not c or not c["items"]:
            return {"cartId": c["cartId"] if c else None, "restaurant": None, "items": [], "bill": {"itemTotal": 0, "toPay": 0}, "isEmpty": True}
        r = RESTAURANT_BY_ID[c["restaurantId"]]
        items = []
        for ci in c["items"]:
            it = ITEM_BY_ID[ci["menu_item_id"]]
            items.append({"menu_item_id": it["id"], "name": it["name"], "quantity": ci["quantity"], "price": it["price"],
                          "total": it["price"] * ci["quantity"], "isVeg": it["veg"]})
        item_total = sum(i["total"] for i in items)
        meals = len(self.pod["members"]) if self.pod else 1
        run_fee = RUN_FEE * meals
        coupon_discount = min(c["coupon"]["discount"], item_total) if c.get("coupon") else 0
        gst = js_round((item_total - coupon_discount) * 0.05)
        return {
            "cartId": c["cartId"], "restaurant": {"id": r["id"], "name": r["name"], "areaName": r["area"]}, "items": items,
            "bill": {
                "itemTotal": item_total, "gstAndCharges": gst, "runFee": run_fee,
                "runFeeNote": f"₹{RUN_FEE} × {meals} meal{'s' if meals > 1 else ''} · replaces delivery, platform & small-cart fees",
                "typicalFeeStack": FEE_STACK_PER_MEAL * meals, "deliveryFee": 0, "platformFee": 0, "smallCartFee": 0,
                "couponDiscount": coupon_discount, "toPay": item_total + gst + run_fee - coupon_discount,
            },
            "offers": {"coupon_applied": {"code": c["coupon"]["code"], "coupon_discount": coupon_discount} if c.get("coupon") else {"code": "RUNFIRST", "coupon_discount": 0}},
            "delivery": {"mode": "CAMPUSRUN", "slot": "Dinner Run · 8:30 PM", "via": "Mapusa Run Hub", "dropAt": "GIM Gate Shelf"},
            "valid_addons": {},
        }

    def im_cart_view(self):
        items = []
        for ci in self.im_cart:
            p = PRODUCT_BY_SPIN[ci["spinId"]]
            items.append({"spinId": p["spinId"], "skuId": p["skuId"], "name": p["name"], "quantityDescription": p["qty"], "quantity": ci["quantity"],
                          "price": p["price"], "mrp": p["mrp"], "total": p["price"] * ci["quantity"]})
        item_total = sum(i["total"] for i in items)
        return {"items": items, "cartTotalAmount": str(item_total),
                "bill": {"itemTotal": item_total, "handlingFee": 0, "deliveryFee": 0, "note": "Rides in the same CampusRun van: no extra delivery fee", "toPay": item_total},
                "store": "Instamart · Mapusa"}


def address_by_id(address_id):
    return next((a for a in ADDRESSES if a["id"] == address_id), None)
