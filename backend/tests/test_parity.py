"""The Python MCP servers must answer exactly like the in-browser simulation they replace (frontend/src/mcp/sim).

One long scenario (every one of the 69 tools, the payment flow, Wing Pods, bill split, failures and protocol errors)
runs through both implementations: the JavaScript one in Node (tests/sim_runner.mjs) and the Python one here.
Status, content type and the response body must be identical, byte for byte."""
import json
import shutil
import subprocess
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from campusrun.mcp_base import Ctx
from campusrun.servers import SERVERS
from campusrun.world import World

HERE = Path(__file__).parent
IST = timezone(timedelta(hours=5, minutes=30))


def ist(h, m, s=0, day=18):
    return int(datetime(2026, 12, day, h, m, s, tzinfo=IST).timestamp() * 1000)


class Scenario:
    def __init__(self):
        self.steps, self.id, self.now, self.progress = [], 0, ist(19, 31, 40), 0

    def raw(self, server, body):
        self.steps.append({"server": server, "body": body, "now": self.now, "progress": self.progress})

    def rpc(self, server, method, params=None, notify=False):
        msg = {"jsonrpc": "2.0", "method": method}
        if not notify:
            self.id += 1
            msg["id"] = self.id
        if params is not None:
            msg["params"] = params
        self.raw(server, json.dumps(msg, ensure_ascii=False))

    def call(self, server, tool, args=None):
        self.rpc(server, "tools/call", {"name": tool, "arguments": args or {}})

    def reset(self):
        self.steps.append({"reset": True})


def build():
    s = Scenario()
    # ---- protocol ----
    for name in SERVERS:
        s.rpc(name, "initialize", {"protocolVersion": "2025-06-18", "capabilities": {}, "clientInfo": {"name": "parity", "version": "1"}})
        s.rpc(name, "notifications/initialized", notify=True)
        s.rpc(name, "tools/list")
    s.rpc("food", "initialize", {})
    s.rpc("im", "ping")
    s.rpc("im", "resources/list")
    s.raw("food", "{not json")
    s.call("food", "no_such_tool")
    s.call("food", "search_restaurants", {})
    s.call("food", "search_restaurants", {"query": None})
    s.call("food", "search_restaurants", {"query": ""})
    s.rpc("food", "tools/call", {"name": "get_addresses"})

    # ---- food: discovery ----
    s.call("food", "get_addresses", {})
    for q in ("biryani", "all", "Run-Ready", "pizza", "zzz", "Mapusa", "  Dinner  "):
        s.call("food", "search_restaurants", {"query": q, "addressId": "addr_hub_mapusa"})
    s.call("food", "search_restaurants", {"query": "all", "addressId": "addr_gim_shelf"})
    s.call("food", "search_restaurants", {"query": "all", "latitude": 15.5698, "longitude": 74.0271})
    s.call("food", "search_restaurants", {"query": "all", "latitude": 15.59, "longitude": 73.81})
    s.call("food", "search_restaurants", {"query": "all", "offset": 10})
    s.call("food", "search_restaurants", {"query": "all", "collection": "EATRIGHT"})
    s.call("food", "get_restaurant_menu", {"restaurantId": "rr_102"})
    s.call("food", "get_restaurant_menu", {"restaurantId": "rr_101", "page": 2, "pageSize": 2})
    s.call("food", "get_restaurant_menu", {"restaurantId": "rr_103", "pageSize": 20})
    s.call("food", "get_restaurant_menu", {"restaurantId": "nope"})
    for args in ({"query": "paneer"}, {"query": "*"}, {"query": "chicken biryani roll"}, {"query": "a b"}, {"query": "veg", "vegFilter": 1},
                 {"query": "chicken", "vegFilter": 0}, {"query": "rice", "restaurantIdOfAddedItem": "rr_101"}, {"query": "rice", "restaurantIdOfAddedItem": "nope"},
                 {"query": "*", "offset": 30}, {"query": "x", "vegFilter": 2}, {"query": "x", "vegFilter": "1"}, {"query": "x", "vegFilter": True},
                 {"query": "x", "vegFilter": None}, {"query": "Protein Bowl", "vegFilter": 1.0}):
        s.call("food", "search_menu", args)

    # ---- food: cart, coupons, UPI payment ----
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})
    s.call("food", "apply_food_coupon", {"couponCode": "RUNFIRST", "addressId": "addr_hub_mapusa"})
    s.call("food", "place_food_order", {"addressId": "addr_hub_mapusa"})
    s.call("food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 2}, {"menu_item_id": "rr_102_2", "quantity": 1},
                                                                             {"menu_item_id": "rr_102_3", "quantity": 0}]})
    s.call("food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_101_1", "quantity": 1}]})
    s.call("food", "update_food_cart", {"restaurantId": "nope", "cartItems": []})
    s.call("food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 3}]})
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})
    s.call("food", "fetch_food_coupons", {"restaurantId": "rr_102", "addressId": "addr_hub_mapusa"})
    s.call("food", "apply_food_coupon", {"couponCode": "BOGUS", "addressId": "addr_hub_mapusa"})
    s.call("food", "apply_food_coupon", {"couponCode": "PODPARTY", "addressId": "addr_hub_mapusa"})
    s.call("food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 4}, {"menu_item_id": "rr_102_2", "quantity": 2}]})
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})
    s.call("food", "update_food_cart", {"restaurantId": "rr_101", "cartItems": [{"menu_item_id": "rr_101_1", "quantity": 1}]})
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})
    s.call("food", "get_payment_options", {"addressId": "addr_hub_mapusa"})
    s.call("food", "place_food_order", {"addressId": "addr_hub_mapusa", "paymentMethod": "UPI", "intentApp": "gpay://upi/"})
    s.call("food", "check_payment_status", {"paasId": "paas-nope"})
    s.call("food", "confirm_order", {"orderId": "CR-4103", "addressId": "addr_hub_mapusa", "lat": 15.59, "lng": 73.81})
    s.call("food", "check_payment_status", {"paasId": "paas-4104"})
    s.call("food", "check_payment_status", {"paasId": "paas-4104"})
    s.call("food", "check_payment_status", {"paasId": "paas-4104"})
    s.call("food", "confirm_order", {"orderId": "CR-4103", "addressId": "addr_hub_mapusa", "lat": 15.59, "lng": 73.81})
    s.call("food", "confirm_order", {"orderId": "CR-4103", "addressId": "addr_hub_mapusa", "lat": 15.59, "lng": 73.81})
    s.call("food", "confirm_order", {"orderId": "CR-0000", "addressId": "addr_hub_mapusa", "lat": 15.59, "lng": 73.81})
    s.call("food", "place_food_order", {"addressId": "addr_hub_mapusa", "paymentMethod": "SwiggyPay"})
    for p in (0, 0.019, 0.05, 0.12, 0.5, 0.97, 0.99, 1):
        s.progress = p
        s.call("food", "track_food_order", {})
        s.call("food", "get_food_delivery_status", {"orderId": "CR-4103"})
    s.call("food", "track_food_order", {"orderId": "CR-4105"})
    s.call("food", "get_food_orders", {"addressId": "addr_hub_mapusa"})
    s.call("food", "get_food_order_details", {"orderId": "CR-4103"})
    s.call("food", "get_food_order_details", {"orderId": "nope"})
    s.call("food", "create_address", {"fullAddress": "Hostel C2, GIM", "addressLine": "Hostel C2", "addressLine2": "GIM campus", "city": "Sanquelim", "postalCode": "403505",
                                      "addressCategory": "Hostel", "userName": "Ananya", "userPhone": "9000000000"})
    s.call("food", "delete_address", {"addressId": "addr-4106"})
    s.call("food", "report_error", {"tool": "search_menu", "errorMessage": "₹ shown twice", "toolContext": {"q": "veg"}})
    s.call("food", "flush_food_cart", {})
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})

    # ---- campusrun: slots across the evening, pods, split, cubby, status ----
    for t in (ist(16, 0), ist(17, 15), ist(19, 31, 40), ist(19, 45), ist(20, 50), ist(23, 10), ist(23, 59, 59)):
        s.now = t
        s.call("campusrun", "get_run_slots", {"campusId": "gim"})
    s.now = ist(19, 31, 40)
    s.call("campusrun", "get_run_menu", {"campusId": "gim", "slotId": "run_dinner"})
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": []})
    s.call("campusrun", "join_wing_pod", {"podId": "POD-C2-2030", "memberName": "Rohan"})
    s.call("campusrun", "create_wing_pod", {"slotId": "run_mid", "wing": "C2", "captainName": "Ananya"})
    s.call("campusrun", "create_wing_pod", {"slotId": "run_dinner", "wing": "C2", "captainName": "Ananya"})
    for who in ("Rohan", "Kabir", "Meera", "Rohan", "Nobody"):
        s.call("campusrun", "join_wing_pod", {"podId": "POD-C2-2030", "memberName": who})
    s.call("campusrun", "join_wing_pod", {"podId": "POD-C2-9999", "memberName": "Rohan"})
    s.call("food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 2}, {"menu_item_id": "rr_102_2", "quantity": 3}]})
    s.call("food", "apply_food_coupon", {"couponCode": "PODPARTY", "addressId": "addr_hub_mapusa"})
    s.call("food", "get_food_cart", {"addressId": "addr_hub_mapusa"})
    shares = [{"memberId": "m_ananya", "amount": 189.5}, {"memberId": "m_rohan", "amount": 210.25}, {"memberId": "m_kabir", "amount": 99}, {"memberId": "m_meera", "amount": 150.5}]
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": shares, "sharedAmount": 133, "billTotal": 783})
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": shares, "sharedAmount": 100})
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": [{"memberId": "m_rohan", "amount": 10.5}, {"memberId": "m_x", "amount": 20}], "billTotal": 33.5})
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": []})
    s.call("campusrun", "assign_shelf_cubby", {"orderId": "CR-4103", "podId": "POD-C2-2030"})
    for p in (0, 0.02, 0.1, 0.16, 0.6, 0.98):
        s.progress = p
        s.call("campusrun", "get_run_status", {"slotId": "run_dinner"})
    s.progress = 0.3

    # ---- im ----
    s.call("im", "get_addresses", {})
    for q in ("chips", "*", "cold coffee", "xyz", "protein", "EatRight", "paneer cubes"):
        s.call("im", "search_products", {"query": q})
    s.call("im", "your_go_to_items", {"addressId": "addr_hub_mapusa"})
    s.call("im", "checkout", {"addressId": "addr_hub_mapusa"})
    s.call("im", "update_cart", {"items": [{"spinId": "sp_nope", "quantity": 1}]})
    s.call("im", "update_cart", {"items": [{"spinId": "sp_chips_52", "skuId": "sku_chips_52", "quantity": 2}, {"spinId": "sp_cc_200", "quantity": 1},
                                           {"spinId": "sp_nd_4", "quantity": 0}]})
    s.call("im", "get_cart", {})
    s.call("im", "get_payment_options", {"addressId": "addr_hub_mapusa"})
    s.call("im", "checkout", {"addressId": "addr_hub_mapusa", "paymentMethod": "SwiggyPay"})
    s.call("im", "checkout", {"addressId": "addr_hub_mapusa", "paymentMethod": "UPI"})
    s.call("im", "check_payment_status", {"paasId": "paas-1"})
    s.call("im", "confirm_order", {"orderId": "IM-4108", "paasId": "paas-1"})
    s.call("im", "get_orders", {})
    s.call("im", "track_order", {"orderId": "IM-4108", "lat": 15.59, "lng": 73.81})
    s.call("im", "get_delivery_status", {"orderId": "IM-4108", "addressId": "addr_hub_mapusa"})
    s.call("im", "clear_cart", {})
    s.call("im", "get_cart", {})
    s.call("im", "create_address", {"fullAddress": "a", "addressLine": "b", "addressLine2": "c", "city": "d", "postalCode": "e", "addressCategory": "f",
                                    "userName": "g", "userPhone": "h"})
    s.call("im", "delete_address", {"addressId": "x"})
    s.call("im", "report_error", {"tool": "checkout", "errorMessage": "e"})

    # ---- dineout ----
    for args in ({"query": "goan", "latitude": 15.57, "longitude": 74.02}, {"query": "*", "latitude": 15.57, "longitude": 74.02},
                 {"query": "zzz", "latitude": 15.57, "longitude": 74.02, "limit": 2}, {"query": "seafood shack", "latitude": 1, "longitude": 2}):
        s.call("dineout", "search_restaurants_dineout", args)
    s.call("dineout", "get_restaurant_details", {"restaurantId": "do_201", "latitude": 1, "longitude": 2})
    s.call("dineout", "get_restaurant_details", {"restaurantId": "nope", "latitude": 1, "longitude": 2})
    s.call("dineout", "render_restaurants_dineout", {"restaurantIds": ["do_202", "nope", "do_205"], "searches": ["x"]})
    s.call("dineout", "get_available_slots", {"restaurantId": "do_201", "date": "2026-12-19", "latitude": 1, "longitude": 2})
    s.now = ist(23, 50, day=21)
    s.call("dineout", "get_available_slots", {"restaurantId": "do_203", "date": "2026-12-22", "latitude": 1, "longitude": 2})
    s.now = ist(19, 31, 40)
    s.call("dineout", "get_available_slots", {"restaurantId": "nope", "date": "2026-12-19", "latitude": 1, "longitude": 2})
    s.call("dineout", "create_cart", {"restaurantId": "do_201", "cartType": "DEAL", "latitude": 1, "longitude": 2, "slotId": "do_201-2026-12-19-1930",
                                      "itemId": "do_201-t2", "reservationTime": 1797694200000, "guestCount": 4.0, "billAmount": 99})
    s.call("dineout", "book_table", {"restaurantId": "do_201", "slotId": "do_201-2026-12-19-1930", "itemId": "do_201-t1", "reservationTime": 1797694200000,
                                     "guestCount": 4, "latitude": 1, "longitude": 2})
    s.call("dineout", "book_table", {"restaurantId": "nope", "slotId": "s", "itemId": "i", "reservationTime": 1, "guestCount": 2, "latitude": 1, "longitude": 2})
    s.call("dineout", "get_booking_status", {"orderId": "DO-4111"})
    s.call("dineout", "get_booking_status", {"orderId": "DO-0"})
    s.call("dineout", "get_payment_options", {})
    s.call("dineout", "check_payment_status", {"paasId": "p"})
    s.call("dineout", "confirm_order", {"orderId": "DO-4111", "paasId": "p"})
    s.call("dineout", "report_error", {"tool": "t", "errorMessage": "e"})

    # ---- scenes ----
    s.call("scenes", "discover_events", {"latitude": 15.57, "longitude": 74.02})
    for q in ("sunset", "SUNSET", "Comedy", "zzz"):
        s.call("scenes", "search_events", {"query": q})
    for c in ("101", 102, "999", 104.0):
        s.call("scenes", "get_events_collection", {"collectionIdentifier": c})
    s.call("scenes", "get_event_details", {"eventId": "ev_301"})
    s.call("scenes", "get_event_details", {"eventId": "nope"})
    s.call("scenes", "get_event_venue_info", {"eventId": "ev_302"})
    s.call("scenes", "get_event_venue_info", {"eventId": "nope"})
    s.call("scenes", "list_event_shows", {"eventId": "ev_303"})
    s.call("scenes", "list_event_shows", {"eventId": "nope"})
    s.call("scenes", "create_event_cart", {"venueId": "ven_ev_303", "showId": "show_ev_303_1", "ticketId": "t_ev_303_ga", "showTime": "Sat 7 PM", "guestCount": 4,
                                           "latitude": 1, "longitude": 2})
    s.call("scenes", "get_event_cart", {"cartKey": "evkey-4112", "latitude": 1, "longitude": 2})
    s.call("scenes", "place_event_order", {"cartKey": "evkey-4112", "paymentMethod": "UPI"})
    s.call("scenes", "get_event_booking_status", {"orderId": "EV-4113"})
    s.call("scenes", "get_event_booking_status", {"orderId": "EV-0"})
    s.call("scenes", "get_saved_locations", {})
    s.call("scenes", "get_payment_options", {"cartKey": "evkey-4112"})
    s.call("scenes", "check_payment_status", {"paasId": "paas-4114"})
    s.call("scenes", "confirm_order", {"orderId": "EV-4113", "paasId": "paas-4114"})
    s.call("scenes", "report_error", {"tool": "t", "errorMessage": "e"})

    # ---- a fresh world: the empty-pod and empty-cart paths again ----
    s.reset()
    s.call("campusrun", "split_bill", {"podId": "POD-C2-2030", "shares": [{"memberId": "m_rohan", "amount": 1}]})
    s.call("food", "track_food_order", {})
    s.call("food", "get_food_orders", {"addressId": "addr_hub_mapusa"})
    s.call("im", "get_orders", {})
    return s.steps


def run_python(steps, monkeypatch):
    monkeypatch.setattr("campusrun.servers.food.wall_ms", lambda: 0)
    world, out = World(), []
    for st in steps:
        if st.get("reset"):
            world.reset()
            out.append(None)
            continue
        world.run["progress"] = st["progress"]
        status, headers, body = SERVERS[st["server"]].handle(st["body"], Ctx(world, st["now"]))
        out.append({"status": status, "contentType": headers.get("content-type"), "body": body})
    return out


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is needed to run the JavaScript simulation")
def test_python_servers_match_the_browser_simulation(monkeypatch):
    steps = build()
    js = json.loads(subprocess.run(["node", str(HERE / "sim_runner.mjs")], input=json.dumps(steps), capture_output=True, text=True, check=True,
                                   timeout=60).stdout)
    py = run_python(steps, monkeypatch)
    assert len(js) == len(py) == len(steps)
    called = set()
    for i, (st, a, b) in enumerate(zip(steps, js, py)):
        if st.get("reset"):
            continue
        assert b == a, f"step {i}: {st['server']} {st['body'][:160]}\n  js: {a}\n  py: {b}"
        msg = json.loads(st["body"]) if st["body"].startswith("{\"") else {}
        if msg.get("method") == "tools/call" and '"isError":true' not in a["body"] and '"error":' not in a["body"][:60]:
            called.add((st["server"], msg["params"]["name"]))
    every = {(name, t) for name, srv in SERVERS.items() for t in srv.tools}
    assert len(every) == 69
    assert every <= called, f"tools never called successfully: {sorted(every - called)}"
