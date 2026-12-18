"""The Flask app: static files, API, the simulated MCP endpoints and their per-visitor sessions."""
import gzip
import json

import pytest

from campusrun.app import create_app


@pytest.fixture()
def dist(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text('<!doctype html><title>CampusRun</title><script src="./assets/app-ABCD2345.js"></script>')
    js = "console.log('campusrun');" * 50
    (tmp_path / "assets" / "app-ABCD2345.js").write_text(js)
    (tmp_path / "assets" / "app-ABCD2345.js.gz").write_bytes(gzip.compress(js.encode()))
    (tmp_path / "assets" / "app-ABCD2345.js.br").write_bytes(b"fake-brotli")
    (tmp_path / "assets" / "photo-ZZZZ2345.webp").write_bytes(b"RIFF....WEBP")
    (tmp_path / "app-QWER2345.css").write_text("body{color:red}" * 100)
    (tmp_path / "notes.txt").write_text("not hashed")
    (tmp_path.parent / "outside.txt").write_text("not served")
    return tmp_path


@pytest.fixture()
def client(dist):
    return create_app(dist=dist, latency=False).test_client()


def rpc(client, server, method, params=None, sid="visitor-aaaaaaaa", headers=None, msg_id=1):
    body = {"jsonrpc": "2.0", "id": msg_id, "method": method}
    if params is not None:
        body["params"] = params
    h = {"X-Sim-Session": sid, "Accept": "application/json, text/event-stream", **(headers or {})}
    return client.post(f"/mcp/{server}", data=json.dumps(body), headers=h, content_type="application/json")


def payload(resp):
    text = resp.get_data(as_text=True)
    if resp.content_type.startswith("text/event-stream"):
        text = text.split("data: ", 1)[1].strip()
    return json.loads(text)


def tool(client, server, name, args=None, **kw):
    msg = payload(rpc(client, server, "tools/call", {"name": name, "arguments": args or {}}, **kw))
    return json.loads(msg["result"]["content"][0]["text"])


# ---------- static ----------
def test_index_is_revalidated_and_marked_noindex(client):
    r = client.get("/")
    assert r.status_code == 200 and b"CampusRun" in r.data
    assert r.headers["Cache-Control"] == "no-cache"
    assert r.headers["X-Robots-Tag"] == "noindex, nofollow"
    assert r.headers["X-Content-Type-Options"] == "nosniff"
    assert r.content_type.startswith("text/html")


def test_hashed_assets_are_immutable_and_precompressed(client):
    r = client.get("/assets/app-ABCD2345.js", headers={"Accept-Encoding": "gzip, deflate, br"})
    assert r.status_code == 200 and r.headers["Content-Encoding"] == "br" and r.data == b"fake-brotli"
    assert r.headers["Cache-Control"] == "public, max-age=31536000, immutable"
    assert r.headers["Vary"] == "Accept-Encoding" and r.content_type.startswith("text/javascript")
    r = client.get("/assets/app-ABCD2345.js", headers={"Accept-Encoding": "gzip"})
    assert r.headers["Content-Encoding"] == "gzip" and gzip.decompress(r.data).startswith(b"console.log")
    r = client.get("/assets/app-ABCD2345.js", headers={"Accept-Encoding": "br;q=0, identity"})
    assert "Content-Encoding" not in r.headers and r.data.startswith(b"console.log")
    r = client.get("/assets/photo-ZZZZ2345.webp", headers={"Accept-Encoding": "br"})
    assert r.content_type == "image/webp" and "Content-Encoding" not in r.headers


def test_hashed_bundles_next_to_index_are_immutable(client):
    assert client.get("/app-QWER2345.css").headers["Cache-Control"] == "public, max-age=31536000, immutable"
    assert client.get("/notes.txt").headers["Cache-Control"] == "public, max-age=3600"


def test_conditional_requests_get_304(client):
    first = client.get("/assets/app-ABCD2345.js")
    again = client.get("/assets/app-ABCD2345.js", headers={"If-None-Match": first.headers["ETag"]})
    assert again.status_code == 304


def test_path_traversal_and_unknown_files_are_404(client):
    for path in ("/../outside.txt", "/assets/../../outside.txt", "/assets/%2e%2e/%2e%2e/outside.txt", "/nope.js", "/assets/nope.js"):
        assert client.get(path).status_code == 404, path


def test_robots_and_friendly_routes(client):
    r = client.get("/robots.txt")
    assert r.data == b"User-agent: *\nDisallow: /\n"
    r = client.get("/ops")
    assert r.status_code == 302 and r.headers["Location"] == "/#/ops"


# ---------- API ----------
def test_health_and_config(client):
    h = client.get("/api/health").get_json()
    assert h["ok"] is True and h["app"] is True
    c = client.get("/api/config")
    assert c.headers["Cache-Control"] == "no-store"
    cfg = c.get_json()
    assert cfg["backend"] == "flask" and cfg["live"] == {"available": False}
    assert cfg["servers"] == {"food": 20, "im": 16, "dineout": 11, "scenes": 15, "campusrun": 7}


def test_live_routes_are_absent_by_default(client):
    assert client.get("/auth/login").status_code == 404
    assert client.post("/mcp/live/food", data="{}").status_code == 404


# ---------- simulated MCP over HTTP ----------
def test_handshake_tools_list_and_sse(client):
    r = rpc(client, "food", "initialize", {"protocolVersion": "2025-06-18"})
    assert r.status_code == 200 and r.headers["Mcp-Session-Id"].startswith("sim-food-")
    assert payload(r)["result"]["serverInfo"]["name"] == "swiggy-food"
    n = client.post("/mcp/food", data=json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}), headers={"X-Sim-Session": "visitor-aaaaaaaa"})
    assert n.status_code == 202 and n.data == b""
    tools = payload(rpc(client, "food", "tools/list"))["result"]["tools"]
    assert len(tools) == 20 and all(t["inputSchema"]["type"] == "object" for t in tools)
    r = rpc(client, "food", "tools/call", {"name": "get_addresses", "arguments": {}})
    assert r.content_type == "text/event-stream" and r.headers["Cache-Control"] == "no-store"
    r = rpc(client, "im", "tools/call", {"name": "get_cart", "arguments": {}})
    assert r.content_type == "application/json"


def test_protocol_errors(client):
    assert client.post("/mcp/food", data="{bad", headers={"X-Sim-Session": "visitor-aaaaaaaa"}).status_code == 400
    assert payload(rpc(client, "food", "nope/method"))["error"]["code"] == -32601
    assert payload(rpc(client, "food", "tools/call", {"name": "nope", "arguments": {}}))["error"]["code"] == -32602
    r = client.post("/mcp/zomato", data="{}")
    assert r.status_code == 404 and r.get_json()["error"]["code"] == -32601
    assert client.get("/mcp/food").status_code == 405
    assert client.post("/mcp/food", data="x" * (300 * 1024)).status_code == 413


def test_each_visitor_has_their_own_world(client):
    cart = {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 2}]}
    assert tool(client, "food", "update_food_cart", cart, sid="visitor-aaaaaaaa")["success"] is True
    mine = tool(client, "food", "get_food_cart", {"addressId": "addr_hub_mapusa"}, sid="visitor-aaaaaaaa")["data"]
    theirs = tool(client, "food", "get_food_cart", {"addressId": "addr_hub_mapusa"}, sid="visitor-bbbbbbbb")["data"]
    assert mine["items"][0]["quantity"] == 2 and theirs["isEmpty"] is True


def test_one_world_across_the_five_servers(client):
    tool(client, "campusrun", "create_wing_pod", {"slotId": "run_dinner", "wing": "C2", "captainName": "Ananya"})
    tool(client, "campusrun", "join_wing_pod", {"podId": "POD-C2-2030", "memberName": "Rohan"})
    tool(client, "food", "update_food_cart", {"restaurantId": "rr_102", "cartItems": [{"menu_item_id": "rr_102_1", "quantity": 1}]})
    bill = tool(client, "food", "get_food_cart", {"addressId": "addr_hub_mapusa"})["data"]["bill"]
    assert bill["runFee"] == 30   # ₹15 × 2 pod members


def test_fresh_header_fill_and_seq(client):
    r = rpc(client, "campusrun", "tools/call", {"name": "get_run_slots", "arguments": {"campusId": "gim"}}, sid="visitor-cccccccc")
    assert r.headers["X-Sim-Fresh"] == "1" and r.headers["X-Sim-Seq"] == "4100"
    assert json.loads(r.headers["X-Sim-Fill"]) == {"run_snack": 38, "run_dinner": 31, "run_mid": 7}
    r = rpc(client, "campusrun", "tools/call", {"name": "get_run_slots", "arguments": {"campusId": "gim"}}, sid="visitor-cccccccc")
    assert "X-Sim-Fresh" not in r.headers


def test_virtual_time_and_run_progress_come_from_the_app(client):
    at_1600 = 1797589800000   # 2026-12-18 16:00 IST
    slots = tool(client, "campusrun", "get_run_slots", {"campusId": "gim"}, headers={"X-Sim-Now": str(at_1600)})["data"]["slots"]
    assert [s["status"] for s in slots] == ["OPEN", "OPEN", "OPEN"]
    slots = tool(client, "campusrun", "get_run_slots", {"campusId": "gim"}, headers={"X-Sim-Now": str(at_1600 + 5 * 3600 * 1000)})["data"]["slots"]
    assert [s["status"] for s in slots] == ["DELIVERED", "DELIVERED", "OPEN"]
    status = tool(client, "campusrun", "get_run_status", {"slotId": "run_dinner"}, headers={"X-Sim-Run-Progress": "0.5"})["data"]
    assert status["progress"] == 0.5 and status["stage"] == "ON_THE_WAY"
    status = tool(client, "campusrun", "get_run_status", {"slotId": "run_dinner"}, headers={"X-Sim-Run-Progress": "7"})["data"]
    assert status["progress"] == 1 and status["stage"] == "AT_SHELF"
    status = tool(client, "campusrun", "get_run_status", {"slotId": "run_dinner"}, headers={"X-Sim-Run-Progress": "nan"})["data"]
    assert status["progress"] == 1


def test_clients_without_the_header_use_a_cookie(client):
    first = client.post("/mcp/im", data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                                    "params": {"name": "update_cart", "arguments": {"items": [{"spinId": "sp_chips_52", "quantity": 3}]}}}))
    cookie = first.headers["Set-Cookie"]
    assert "cr_sim=" in cookie and "HttpOnly" in cookie and "SameSite=Lax" in cookie
    again = client.post("/mcp/im", data=json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "get_cart", "arguments": {}}}))
    assert json.loads(payload(again)["result"]["content"][0]["text"])["data"]["items"][0]["quantity"] == 3


def test_mcp_session_id_keys_external_clients(client):
    h = {"Mcp-Session-Id": "sim-im-0123456789ab"}
    client.post("/mcp/im", data=json.dumps({"jsonrpc": "2.0", "id": 1, "method": "tools/call",
                                            "params": {"name": "update_cart", "arguments": {"items": [{"spinId": "sp_cc_200", "quantity": 1}]}}}), headers=h)
    other = create_app(latency=False).test_client()   # a fresh client without the cookie jar of the first
    r = other.post("/mcp/im", data=json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/call", "params": {"name": "get_cart", "arguments": {}}}), headers=h)
    assert json.loads(payload(r)["result"]["content"][0]["text"])["data"]["items"] == []   # different process memory
    r = client.post("/mcp/im", data=json.dumps({"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "get_cart", "arguments": {}}}), headers=h)
    assert json.loads(payload(r)["result"]["content"][0]["text"])["data"]["items"][0]["spinId"] == "sp_cc_200"


def test_invalid_session_ids_are_replaced(client):
    r = rpc(client, "food", "ping", sid="bad id with spaces and way too long " * 3)
    assert r.status_code == 200 and "cr_sim=" in r.headers.get("Set-Cookie", "")


def test_rate_limit_returns_429_with_retry_after(dist):
    app = create_app(dist=dist, latency=False)
    c = app.test_client()
    codes = [rpc(c, "food", "ping", msg_id=i).status_code for i in range(260)]
    assert codes[0] == 200 and codes[-1] == 429
    r = rpc(c, "food", "ping")
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1
    assert c.get("/").status_code == 200   # static files are not limited


def test_latency_follows_the_tool_table(dist, monkeypatch):
    slept = []
    monkeypatch.setattr("campusrun.app.time.sleep", slept.append)
    c = create_app(dist=dist, latency=True).test_client()
    rpc(c, "food", "tools/call", {"name": "check_payment_status", "arguments": {"paasId": "x"}})
    rpc(c, "food", "tools/call", {"name": "get_addresses", "arguments": {}}, headers={"X-Sim-Speed": "0.5"})
    rpc(c, "food", "initialize", {}, headers={"X-Sim-Speed": "100"})
    assert 0.52 <= slept[0] <= 0.70 and 0.07 <= slept[1] <= 0.15 and slept[2] <= 0.64
