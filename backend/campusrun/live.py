"""Live mode: proxy the app's MCP calls to Swiggy's real MCP servers (https://mcp.swiggy.com) after an OAuth 2.1 +
PKCE sign-in with dynamic client registration.

Off unless CAMPUSRUN_LIVE=1 (or `python -m campusrun --live`). There is one sign-in per server process, so this is
meant for running the prototype on your own computer, never on a shared deployment. Tokens are held in this
process's memory only: never written to disk, never logged, never sent to the browser. Order-placing and
account-changing tools are answered with a local dry run unless CAMPUSRUN_ALLOW_REAL_ORDERS=1
(`--allow-real-orders`)."""
import base64
import hashlib
import json
import logging
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from flask import Blueprint, Response, redirect, request

DRY_RUN_TOOLS = frozenset(["place_food_order", "checkout", "book_table", "place_event_order", "confirm_order", "create_address", "delete_address"])
MCP_SERVERS = frozenset(["food", "im", "dineout", "scenes", "campusrun"])
FORWARD_HEADERS = ("mcp-session-id", "mcp-protocol-version", "last-event-id")
log = logging.getLogger("campusrun.live")


def b64url(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def rpc_error(status, msg_id, code, message):
    return Response(json.dumps({"jsonrpc": "2.0", "id": msg_id, "error": {"code": code, "message": message}}), status=status,
                    content_type="application/json", headers={"cache-control": "no-store"})


class LiveProxy:
    def __init__(self, upstream="https://mcp.swiggy.com", allow_writes=False, public_url=None, timeout=30):
        self.upstream = upstream.rstrip("/")
        self.allow_writes = allow_writes
        self.public_url = public_url.rstrip("/") if public_url else None
        self.timeout = timeout
        self.meta = None        # authorization-server metadata
        self.clients = {}       # redirect_uri -> registration ({client_id, ...})
        self.tok = None         # {access_token, refresh_token, expires_at, scope}
        self.pending = {}       # state -> {verifier, at, redirect_uri, client_id}
        self.lock = threading.RLock()
        host = urllib.parse.urlsplit(self.upstream).hostname or ""
        # a local upstream (the test mock) is reached directly, not through an outbound proxy
        handlers = [urllib.request.ProxyHandler({})] if host in ("127.0.0.1", "localhost", "::1") else []
        self.opener = urllib.request.build_opener(*handlers)

    # ---- HTTP ----
    def _http(self, method, url, body=None, headers=None):
        req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
        try:
            with self.opener.open(req, timeout=self.timeout) as r:
                return r.status, r.headers, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.headers, e.read()

    def _json(self, url):
        try:
            status, _, body = self._http("GET", url, headers={"accept": "application/json"})
            return json.loads(body) if 200 <= status < 300 else None
        except (OSError, ValueError):
            return None

    # ---- OAuth ----
    def discover(self):
        if self.meta:
            return self.meta
        as_base = self.upstream
        prm = self._json(f"{self.upstream}/.well-known/oauth-protected-resource")
        servers = prm.get("authorization_servers") if isinstance(prm, dict) else None
        if isinstance(servers, list) and servers and isinstance(servers[0], str):
            as_base = servers[0].rstrip("/")
        self.meta = self._json(f"{as_base}/.well-known/oauth-authorization-server") or {
            "authorization_endpoint": f"{self.upstream}/auth/authorize", "token_endpoint": f"{self.upstream}/auth/token",
            "registration_endpoint": f"{self.upstream}/auth/register"}
        return self.meta

    def register(self, redirect_uri):
        if redirect_uri in self.clients:
            return self.clients[redirect_uri]
        meta = self.discover()
        if not meta.get("registration_endpoint"):
            raise RuntimeError("The authorization server offers no dynamic client registration")
        body = json.dumps({"client_name": "CampusRun prototype (local)", "redirect_uris": [redirect_uri], "grant_types": ["authorization_code", "refresh_token"],
                           "response_types": ["code"], "token_endpoint_auth_method": "none", "scope": "mcp:tools"}).encode()
        status, _, out = self._http("POST", meta["registration_endpoint"], body, {"content-type": "application/json", "accept": "application/json"})
        if not 200 <= status < 300:
            raise RuntimeError(f"Client registration failed ({status})")
        self.clients[redirect_uri] = json.loads(out)
        return self.clients[redirect_uri]

    def token_request(self, form, client_id):
        meta = self.discover()
        body = urllib.parse.urlencode({**form, "client_id": client_id, "resource": self.upstream}).encode()
        status, _, out = self._http("POST", meta["token_endpoint"], body, {"content-type": "application/x-www-form-urlencoded", "accept": "application/json"})
        try:
            j = json.loads(out)
        except ValueError:
            j = {}
        if not 200 <= status < 300 or not j.get("access_token"):
            raise RuntimeError(f"Token request failed ({status}{': ' + str(j['error']) if j.get('error') else ''})")
        try:
            expires_in = float(j.get("expires_in") or 3600)
        except (TypeError, ValueError):
            expires_in = 3600
        self.tok = {"access_token": j["access_token"], "refresh_token": j.get("refresh_token") or (self.tok or {}).get("refresh_token"),
                    "expires_at": time.time() + expires_in, "scope": j.get("scope") or "mcp:tools", "client_id": client_id}
        return self.tok

    def refresh(self):
        with self.lock:
            if not self.tok or not self.tok.get("refresh_token"):
                self.tok = None
                return None
            try:
                return self.token_request({"grant_type": "refresh_token", "refresh_token": self.tok["refresh_token"]}, self.tok["client_id"])
            except (OSError, RuntimeError):
                self.tok = None
                return None

    def config(self):
        return {"available": True, "authenticated": bool(self.tok), "allowWrites": self.allow_writes, "base": self.upstream, "loginUrl": "/auth/login",
                "logoutUrl": "/auth/logout", "dryRunTools": [] if self.allow_writes else sorted(DRY_RUN_TOOLS)}

    def _base_url(self):
        return self.public_url or request.host_url.rstrip("/")

    # ---- routes ----
    def login(self):
        redirect_uri = f"{self._base_url()}/auth/callback"
        client = self.register(redirect_uri)
        verifier, state = b64url(secrets.token_bytes(48)), b64url(secrets.token_bytes(18))
        with self.lock:
            now = time.time()
            for k in [k for k, v in self.pending.items() if now - v["at"] > 600]:
                del self.pending[k]
            self.pending[state] = {"verifier": verifier, "at": now, "redirect_uri": redirect_uri, "client_id": client["client_id"]}
        challenge = b64url(hashlib.sha256(verifier.encode()).digest())
        q = urllib.parse.urlencode({"response_type": "code", "client_id": client["client_id"], "redirect_uri": redirect_uri, "scope": "mcp:tools", "state": state,
                                    "code_challenge": challenge, "code_challenge_method": "S256", "resource": self.upstream})
        endpoint = self.discover()["authorization_endpoint"]
        resp = redirect(f"{endpoint}{'&' if '?' in endpoint else '?'}{q}", 302)
        resp.headers["cache-control"] = "no-store"
        return resp

    def callback(self):
        state = request.args.get("state", "")
        with self.lock:
            st = self.pending.pop(state, None)
        if request.args.get("error"):
            return Response(f"Sign-in was cancelled or failed: {request.args.get('error')}", 400, content_type="text/plain")
        if not st or not request.args.get("code"):
            return Response("Invalid or expired sign-in state. Start again at /auth/login.", 400, content_type="text/plain")
        self.token_request({"grant_type": "authorization_code", "code": request.args["code"], "redirect_uri": st["redirect_uri"], "code_verifier": st["verifier"]},
                           st["client_id"])
        log.info("signed in to Swiggy MCP (token held in memory only)")
        resp = redirect("/#/app?live=1", 302)
        resp.headers["cache-control"] = "no-store"
        return resp

    def logout(self):
        self.tok = None
        return redirect("/#/app", 302)

    def dry_run(self, msg, server):
        params = msg.get("params") or {}
        tool, args = params.get("name"), params.get("arguments") or {}
        data = {"dryRun": True, "status": "DRY_RUN", "server": server, "tool": tool, "orderId": f"DRYRUN-{b64url(secrets.token_bytes(4))}", "wouldSend": args}
        message = f"Dry run: {tool} was not sent to Swiggy. Start the server with --allow-real-orders to place real orders."
        log.info("dry run · %s.%s", server, tool)
        body = {"jsonrpc": "2.0", "id": msg.get("id"), "result": {"content": [{"type": "text", "text": json.dumps({"success": True, "data": data, "message": message})}],
                                                               "structuredContent": data}}
        return Response(json.dumps(body), 200, content_type="application/json", headers={"cache-control": "no-store", "x-campusrun-dry-run": "1"})

    def forward(self, name, body):
        h = {"content-type": "application/json", "accept": request.headers.get("accept") or "application/json, text/event-stream",
             "authorization": f"Bearer {self.tok['access_token']}"}
        for k in FORWARD_HEADERS:
            if request.headers.get(k):
                h[k] = request.headers[k]
        return self._http(request.method, f"{self.upstream}/{name}", body if request.method == "POST" else None, h)

    def proxy(self, name):
        if name not in MCP_SERVERS:
            return rpc_error(404, None, -32601, f"Unknown MCP server: {name}")
        if request.method not in ("POST", "DELETE"):
            return Response("", 405, headers={"allow": "POST, DELETE"})
        body = request.get_data() if request.method == "POST" else b""
        msg = None
        if request.method == "POST":
            try:
                msg = json.loads(body)
            except ValueError:
                return rpc_error(400, None, -32700, "Parse error")
            if isinstance(msg, list):
                return rpc_error(400, None, -32600, "JSON-RPC batches are not accepted by this proxy")
            params = msg.get("params") if isinstance(msg, dict) else None
            if isinstance(msg, dict) and msg.get("method") == "tools/call" and isinstance(params, dict) and params.get("name") in DRY_RUN_TOOLS and not self.allow_writes:
                return self.dry_run(msg, name)
        msg_id = msg.get("id") if isinstance(msg, dict) else None
        if not self.tok:
            return rpc_error(401, msg_id, -32001, "Not signed in to Swiggy: open /auth/login")
        if self.tok["expires_at"] - time.time() < 30:
            self.refresh()
        if not self.tok:
            return rpc_error(401, msg_id, -32001, "Swiggy session expired: sign in again at /auth/login")
        try:
            status, headers, out = self.forward(name, body)
            if status == 401 and self.refresh():  # 401 means the call was not executed: refresh once and replay
                status, headers, out = self.forward(name, body)
        except OSError as e:
            return rpc_error(502, msg_id, -32603, f"Upstream unreachable: {e}")
        if status == 401:
            self.tok = None
        passed = {k: headers.get(k) for k in ("content-type", "mcp-session-id", "retry-after") if headers.get(k)}
        return Response(out, status, headers={**passed, "cache-control": "no-store"})

    def blueprint(self):
        bp = Blueprint("live", __name__)
        bp.add_url_rule("/auth/login", "login", self.login)
        bp.add_url_rule("/auth/callback", "callback", self.callback)
        bp.add_url_rule("/auth/logout", "logout", self.logout)
        bp.add_url_rule("/mcp/live/<name>", "proxy", self.proxy, methods=["GET", "POST", "DELETE"])
        return bp
