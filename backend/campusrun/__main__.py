"""Development server: python -m campusrun [--port 5173] [--live] ...  (production uses gunicorn, see the Dockerfile)."""
import argparse
import os

from .app import create_app


def main():
    ap = argparse.ArgumentParser(prog="python -m campusrun", description="CampusRun prototype: React app + simulated Swiggy MCP servers")
    ap.add_argument("--host", default=os.environ.get("HOST", "127.0.0.1"))
    ap.add_argument("--port", type=int, default=int(os.environ.get("PORT", "5173")))
    ap.add_argument("--dist", help="the built React app (default: ../frontend/dist)")
    ap.add_argument("--no-latency", action="store_true", help="answer MCP calls at once instead of with realistic latency")
    ap.add_argument("--live", action="store_true", help="enable live mode: sign in to the real Swiggy MCP at /auth/login (your own computer only)")
    ap.add_argument("--upstream", help="live-mode MCP base URL (default https://mcp.swiggy.com)")
    ap.add_argument("--allow-real-orders", action="store_true", help="live mode: let order-placing tools reach Swiggy (otherwise they are dry runs)")
    a = ap.parse_args()
    app = create_app(dist=a.dist, latency=not a.no_latency, live=a.live or None, upstream=a.upstream, allow_real_orders=a.allow_real_orders or None)
    print(f"CampusRun on http://{a.host}:{a.port}/  (routes: /#/  /#/app  /#/partner  /#/ops  /#/insights)")
    if app.extensions["campusrun"]["live"]:
        print(f"  live Swiggy MCP: sign in at http://{a.host}:{a.port}/auth/login; order tools {'ENABLED (real orders!)' if a.allow_real_orders else 'are dry runs'}")
    app.run(host=a.host, port=a.port, threaded=True, use_reloader=False)


if __name__ == "__main__":
    main()
