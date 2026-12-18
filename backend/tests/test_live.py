"""Live mode (campusrun/live.py) against a mock Swiggy MCP upstream that requires OAuth (frontend/server/mock-mcp.mjs):
sign-in with dynamic client registration and PKCE S256, the bearer token kept out of the browser and the logs,
refresh and replay, and the dry-run guard on order-placing tools unless real orders are allowed."""
import json
import logging
import shutil
import subprocess
import urllib.parse
import urllib.request
from pathlib import Path

import pytest

from campusrun.app import create_app

HERE = Path(__file__).parent
pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js runs the mock Swiggy MCP upstream")
DIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


NO_REDIRECT = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect)


@pytest.fixture(scope="module")
def upstream():
    proc = subprocess.Popen(["node", str(HERE / "mock_upstream.mjs")], stdout=subprocess.PIPE, text=True)
    try:
        info = json.loads(proc.stdout.readline())
        yield info
    finally:
        proc.terminate()
        proc.wait(timeout=10)


def control(upstream, path):
    with DIRECT.open(upstream["control"] + path, timeout=10) as r:
        return json.loads(r.read())


def make(upstream, **kw):
    return create_app(latency=False, live=True, upstream=upstream["url"], **kw).test_client()


def sign_in(client):
    login = client.get("/auth/login")
    assert login.status_code == 302
    auth_url = login.headers["Location"]
    q = urllib.parse.parse_qs(urllib.parse.urlsplit(auth_url).query)
    assert q["code_challenge_method"] == ["S256"] and q["response_type"] == ["code"] and q["state"][0] and q["redirect_uri"] == ["http://localhost/auth/callback"]
    try:
        NO_REDIRECT.open(auth_url, timeout=10)
        raise AssertionError("the mock authorization server should redirect")
    except urllib.error.HTTPError as e:   # 302 back to our callback with the code (the mock approves at once)
        back = urllib.parse.urlsplit(e.headers["Location"])
    done = client.get(f"{back.path}?{back.query}")
    assert done.status_code == 302 and done.headers["Location"] == "/#/app?live=1"
    return done


def mcp(client, server, method, params=None, msg_id=1, session=None):
    body = {"jsonrpc": "2.0", "method": method}
    if msg_id is not None:
        body["id"] = msg_id
    if params is not None:
        body["params"] = params
    h = {"Accept": "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18"}
    if session:
        h["Mcp-Session-Id"] = session
    return client.post(f"/mcp/live/{server}", data=json.dumps(body), headers=h, content_type="application/json")


def body_json(resp):
    text = resp.get_data(as_text=True)
    return json.loads(text.split("data: ", 1)[1]) if text.startswith("event:") else json.loads(text)


def test_sign_in_proxy_dry_run_refresh_and_logout(upstream, caplog):
    caplog.set_level(logging.INFO)
    control(upstream, "/reset")
    c = make(upstream)
    cfg = c.get("/api/config").get_json()["live"]
    assert cfg["available"] and not cfg["authenticated"] and not cfg["allowWrites"]
    assert set(cfg["dryRunTools"]) == {"place_food_order", "checkout", "book_table", "place_event_order", "confirm_order", "create_address", "delete_address"}

    r = mcp(c, "food", "initialize", {"protocolVersion": "2025-06-18"})
    assert r.status_code == 401 and r.get_json()["error"]["code"] == -32001
    assert c.get("/auth/callback?state=forged&code=x").status_code == 400

    sign_in(c)
    assert c.get("/api/config").get_json()["live"]["authenticated"] is True

    init = mcp(c, "food", "initialize", {"protocolVersion": "2025-06-18"})
    assert init.status_code == 200
    sid = init.headers["Mcp-Session-Id"]
    assert mcp(c, "food", "notifications/initialized", msg_id=None, session=sid).status_code == 202
    tools = body_json(mcp(c, "food", "tools/list", msg_id=2, session=sid))["result"]["tools"]
    assert len(tools) == 20
    found = body_json(mcp(c, "food", "tools/call", {"name": "search_restaurants", "arguments": {"query": "biryani", "addressId": "addr_hub_mapusa"}}, 3, sid))
    assert "restaurants" in found["result"]["structuredContent"]

    for server, name in (("food", "place_food_order"), ("food", "confirm_order"), ("im", "checkout"), ("dineout", "book_table"),
                         ("scenes", "place_event_order"), ("food", "create_address"), ("im", "delete_address")):
        r = mcp(c, server, "tools/call", {"name": name, "arguments": {"addressId": "addr_hub_mapusa"}}, 4)
        assert r.headers["x-campusrun-dry-run"] == "1"
        assert body_json(r)["result"]["structuredContent"]["status"] == "DRY_RUN"
    reached = {call["tool"] for call in control(upstream, "/calls")}
    assert "search_restaurants" in reached and not reached & {"place_food_order", "confirm_order", "checkout", "book_table", "place_event_order"}

    control(upstream, "/expire")   # the access token is now rejected: the proxy refreshes once and replays
    again = mcp(c, "food", "tools/call", {"name": "get_addresses", "arguments": {}}, 5, sid)
    assert again.status_code == 200 and "addresses" in body_json(again)["result"]["structuredContent"]

    issued = control(upstream, "/issued")
    seen = c.get("/api/config").get_data(as_text=True) + found.__repr__() + caplog.text
    assert issued and not any(t in seen for t in issued)
    assert "signed in to Swiggy MCP" in caplog.text and "dry run · food.place_food_order" in caplog.text

    assert c.get("/auth/logout").status_code == 302
    assert mcp(c, "food", "tools/list", msg_id=6, session=sid).status_code == 401


def test_real_orders_reach_swiggy_only_when_allowed(upstream):
    control(upstream, "/reset")
    c = make(upstream, allow_real_orders=True)
    assert c.get("/api/config").get_json()["live"]["dryRunTools"] == []
    sign_in(c)
    sid = mcp(c, "food", "initialize", {"protocolVersion": "2025-06-18"}).headers["Mcp-Session-Id"]
    r = mcp(c, "food", "tools/call", {"name": "place_food_order", "arguments": {"addressId": "addr_hub_mapusa"}}, 2, sid)
    assert "x-campusrun-dry-run" not in r.headers
    assert "place_food_order" in {call["tool"] for call in control(upstream, "/calls")}


def test_proxy_refuses_batches_and_unknown_servers(upstream):
    c = make(upstream)
    assert c.post("/mcp/live/food", data="[]").status_code == 400
    assert c.post("/mcp/live/food", data="{oops").status_code == 400
    assert c.post("/mcp/live/zomato", data="{}").status_code == 404
    assert c.get("/mcp/live/food").status_code == 405
