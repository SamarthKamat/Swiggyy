"""CampusRun backend (Flask).

  * Serves the React app (frontend/dist): hashed assets are cached for a year, index.html is revalidated, and the
    Brotli or gzip copy made at build time is sent when the browser accepts it.
  * Runs the five simulated Swiggy MCP servers at POST /mcp/<server> (food, im, dineout, scenes and the proposed
    campusrun) over Streamable HTTP: JSON-RPC 2.0, JSON or Server-Sent Events, with the latency of the real thing.
    Every visitor gets their own simulated Swiggy account (sessions.py).
  * GET /api/health and GET /api/config (the app reads it to find this backend).
  * Optional live mode (live.py, CAMPUSRUN_LIVE=1): a local OAuth proxy to the real Swiggy MCP servers.

Run it with `python -m campusrun` (development) or `gunicorn "campusrun.app:create_app()"` (production)."""
import json
import logging
import mimetypes
import os
import random
import re
import secrets
import threading
import time
from pathlib import Path

from flask import Flask, Response, abort, jsonify, redirect, request, send_file
from werkzeug.middleware.proxy_fix import ProxyFix
from werkzeug.security import safe_join

from . import __version__, keepawake
from .live import LiveProxy
from .mcp_base import Ctx
from .servers import SERVERS
from .sessions import SESSION_ID, SessionStore

DEFAULT_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
# Latency of the simulated servers (ms), the same table the in-browser simulation uses (frontend/src/mcp/sim/index.js).
LAT = {"initialize": (90, 160), "notifications/initialized": (40, 70), "tools/list": (100, 180)}
TOOL_LAT = {"search_restaurants": (380, 560), "search_menu": (260, 420), "get_restaurant_menu": (240, 380), "update_food_cart": (220, 340),
            "get_food_cart": (160, 240), "place_food_order": (420, 600), "check_payment_status": (520, 700), "search_products": (220, 340),
            "get_available_slots": (300, 460), "book_table": (380, 520)}
DEFAULT_LAT = (140, 300)
MAX_SLEEP_S = 3.0
COMPRESSIBLE = {".html", ".js", ".css", ".json", ".svg", ".txt", ".map"}
MIME = {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp",
        ".woff2": "font/woff2", ".webm": "audio/webm", ".jpg": "image/jpeg", ".png": "image/png", ".txt": "text/plain", ".ico": "image/x-icon",
        ".bin": "application/octet-stream"}   # Werkzeug adds "; charset=utf-8" to the text types
APP_ROUTES = ("app", "partner", "ops", "insights")
HASHED = re.compile(r"-[A-Z0-9]{8}\.(js|css)$")   # esbuild's [name]-[hash] bundles next to index.html
ROBOTS = "User-agent: *\nDisallow: /\n"   # a competition prototype: keep it out of search engines


class RateLimiter:
    """Token bucket per client IP for the API (not for static files)."""

    def __init__(self, rate=40.0, burst=240, max_keys=20000):
        self.rate, self.burst, self.max_keys = rate, burst, max_keys
        self._buckets = {}
        self._lock = threading.Lock()

    def allow(self, key):
        now = time.monotonic()
        with self._lock:
            tokens, last = self._buckets.get(key, (self.burst, now))
            tokens = min(self.burst, tokens + (now - last) * self.rate)
            if tokens < 1:
                self._buckets[key] = (tokens, now)
                return False, (1 - tokens) / self.rate
            self._buckets[key] = (tokens - 1, now)
            if len(self._buckets) > self.max_keys:   # forget clients whose bucket has refilled
                full = [k for k, (t, at) in self._buckets.items() if t + (now - at) * self.rate >= self.burst]
                for k in full:
                    del self._buckets[k]
            return True, 0.0


def _env_flag(name):
    return os.environ.get(name, "").strip().lower() in ("1", "true", "yes", "on")


def _accepts(encoding):
    for part in request.headers.get("Accept-Encoding", "").split(","):
        name, _, params = part.strip().partition(";")
        if name.strip().lower() == encoding:
            q = params.strip()
            return not (q.startswith("q=") and q[2:].strip() in ("0", "0.0", "0.00", "0.000"))
    return False


def _number(raw, default=None, lo=None, hi=None):
    """A header value as a JavaScript-style number (ints stay ints, so JSON prints them the same way)."""
    if raw is None:
        return default
    try:
        v = float(raw)
    except (TypeError, ValueError):
        return default
    if v != v or v in (float("inf"), float("-inf")):
        return default
    if lo is not None:
        v = max(lo, v)
    if hi is not None:
        v = min(hi, v)
    return int(v) if v.is_integer() else v


def create_app(dist=None, latency=True, live=None, upstream=None, allow_real_orders=None, public_url=None, rate_limit=True):
    """Build the Flask app. Every argument falls back to an environment variable:
    CAMPUSRUN_DIST, CAMPUSRUN_LATENCY (0 = answer at once), CAMPUSRUN_LIVE, SWIGGY_MCP_URL, CAMPUSRUN_ALLOW_REAL_ORDERS,
    CAMPUSRUN_PUBLIC_URL."""
    app = Flask(__name__, static_folder=None)
    app.config["MAX_CONTENT_LENGTH"] = 256 * 1024
    app.json.ensure_ascii = False
    # Render (and most hosts) terminate TLS in a proxy that adds one X-Forwarded-* hop.
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
    dist = Path(dist or os.environ.get("CAMPUSRUN_DIST") or DEFAULT_DIST).resolve()
    if os.environ.get("CAMPUSRUN_LATENCY") == "0":
        latency = False
    live = _env_flag("CAMPUSRUN_LIVE") if live is None else live
    allow_real_orders = _env_flag("CAMPUSRUN_ALLOW_REAL_ORDERS") if allow_real_orders is None else allow_real_orders
    store = SessionStore()
    limiter = RateLimiter() if rate_limit else None
    started = time.time()
    proxy = LiveProxy(upstream or os.environ.get("SWIGGY_MCP_URL") or "https://mcp.swiggy.com", allow_writes=allow_real_orders,
                      public_url=public_url or os.environ.get("CAMPUSRUN_PUBLIC_URL")) if live else None
    if proxy:
        app.register_blueprint(proxy.blueprint())
    app.extensions["campusrun"] = {"sessions": store, "dist": dist, "live": proxy}
    logging.getLogger("campusrun").setLevel(logging.INFO)

    def rate_limited():
        if not limiter:
            return None
        allowed, retry = limiter.allow(request.remote_addr or "?")
        if allowed:
            return None
        resp = jsonify({"jsonrpc": "2.0", "id": None, "error": {"code": -32029, "message": "Too many requests: slow down and retry shortly"}})
        resp.status_code = 429
        resp.headers["Retry-After"] = str(max(1, round(retry)))
        return resp

    @app.before_request
    def guard():
        if request.path.startswith(("/mcp/", "/api/", "/auth/")):
            return rate_limited()
        return None

    @app.after_request
    def headers(resp):
        h = resp.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        h.setdefault("X-Robots-Tag", "noindex, nofollow")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()")
        h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        if request.is_secure:
            h.setdefault("Strict-Transport-Security", "max-age=31536000")
        return resp

    # ---------- simulated Swiggy MCP ----------
    @app.route("/mcp/<name>", methods=["GET", "POST", "DELETE"])
    def mcp(name):
        srv = SERVERS.get(name)
        if srv is None:
            return Response(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32601, "message": f"Unknown MCP server: {name}"}}), 404,
                            content_type="application/json")
        if request.method != "POST":
            return Response("", 405, headers={"Allow": "POST"})   # no standalone SSE stream and no session DELETE here
        body = request.get_data(as_text=True)

        sid, set_cookie = request.headers.get("X-Sim-Session"), False
        if not sid or not SESSION_ID.match(sid):
            sid = request.headers.get("Mcp-Session-Id")
        if not sid or not SESSION_ID.match(sid):
            sid = request.cookies.get("cr_sim")
        if not sid or not SESSION_ID.match(sid):
            sid, set_cookie = secrets.token_urlsafe(18), True
        session, fresh = store.get(sid)

        if latency:
            try:
                msg = json.loads(body)
            except ValueError:
                msg = None
            method = msg.get("method") if isinstance(msg, dict) else None
            tool = (msg.get("params") or {}).get("name") if isinstance(msg, dict) and method == "tools/call" and isinstance(msg.get("params"), dict) else None
            lo, hi = TOOL_LAT.get(tool) if isinstance(tool, str) and tool in TOOL_LAT else LAT.get(method, DEFAULT_LAT) if isinstance(method, str) else DEFAULT_LAT
            speed = _number(request.headers.get("X-Sim-Speed"), 1, 0, 4)
            time.sleep(min(MAX_SLEEP_S, random.uniform(lo, hi) * speed / 1000))

        with session.lock:
            progress = _number(request.headers.get("X-Sim-Run-Progress"), None, 0, 1)
            if progress is not None:   # the app owns the run timeline (the demo fast-forwards it)
                session.world.run["progress"] = progress
            now = _number(request.headers.get("X-Sim-Now"), None, 0, 8.64e15)
            status, out_headers, out = srv.handle(body, Ctx(session.world, int(now) if now is not None else session.virtual_now()))
            fill = json.dumps(session.world.fill, separators=(",", ":"))
            seq = session.world.seq
        resp = Response(out, status, headers=out_headers)
        resp.headers["Cache-Control"] = "no-store"
        resp.headers["X-Sim-Fill"] = fill
        resp.headers["X-Sim-Seq"] = str(seq)
        if fresh:
            resp.headers["X-Sim-Fresh"] = "1"
        if set_cookie:
            resp.set_cookie("cr_sim", sid, max_age=6 * 3600, httponly=True, samesite="Lax", secure=request.is_secure)
        return resp

    # ---------- API ----------
    @app.get("/api/health")
    def health():
        return jsonify({"ok": True, "version": __version__, "sessions": len(store), "uptimeS": int(time.time() - started),
                        "app": (dist / "index.html").is_file()})

    @app.get("/api/config")
    def config():
        return Response(json.dumps({"backend": "flask", "version": __version__, "servers": {k: len(v.tools) for k, v in SERVERS.items()},
                                    "live": proxy.config() if proxy else {"available": False}}), 200,
                        content_type="application/json", headers={"Cache-Control": "no-store"})

    # ---------- the React app ----------
    def serve_file(rel, cache):
        path = safe_join(str(dist), rel)
        if path is None or not os.path.isfile(path):
            abort(404)
        ext = os.path.splitext(path)[1].lower()
        mimetype = MIME.get(ext) or mimetypes.guess_type(path)[0] or "application/octet-stream"
        chosen, encoding = path, None
        if ext in COMPRESSIBLE:
            for enc, suffix in (("br", ".br"), ("gzip", ".gz")):
                if os.path.isfile(path + suffix) and _accepts(enc):
                    chosen, encoding = path + suffix, enc
                    break
        resp = send_file(chosen, mimetype=mimetype, conditional=True, etag=True, max_age=None)
        resp.headers.pop("Content-Disposition", None)
        if encoding:
            resp.headers["Content-Encoding"] = encoding
        if ext in COMPRESSIBLE:
            resp.headers["Vary"] = "Accept-Encoding"
        resp.headers["Cache-Control"] = cache
        return resp

    @app.get("/")
    def index():
        return serve_file("index.html", "no-cache")

    @app.get("/robots.txt")
    def robots():
        return Response(ROBOTS, content_type="text/plain; charset=utf-8", headers={"Cache-Control": "public, max-age=86400"})

    @app.get("/<route>")
    def app_route(route):
        if route in APP_ROUTES:   # friendly links (/app, /ops …) open the hash route
            return redirect(f"/#/{route}", 302)
        return serve_file(route, "public, max-age=31536000, immutable" if HASHED.search(route) else "public, max-age=3600")

    @app.get("/assets/<path:rel>")
    def assets(rel):
        return serve_file(f"assets/{rel}", "public, max-age=31536000, immutable")

    @app.errorhandler(404)
    def not_found(_e):
        return Response("Not found", 404, content_type="text/plain; charset=utf-8")

    @app.errorhandler(413)
    def too_large(_e):
        return Response(json.dumps({"jsonrpc": "2.0", "id": None, "error": {"code": -32600, "message": "Request body too large"}}), 413,
                        content_type="application/json")

    keepawake.start()   # on Render's free plan only: see keepawake.py
    return app
