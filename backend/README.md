# CampusRun backend (Flask)

The backend of the CampusRun prototype. One small Flask app that:

- **Serves the React app** built in [`../frontend`](../frontend) (`frontend/dist`):
  - hashed bundles and assets are cached for a year, and `index.html` is revalidated on every visit;
  - browsers that accept Brotli or gzip get the copies compressed at build time, so the 2.6 MB bundle travels as about 0.9 MB.
- **Runs five simulated Swiggy MCP servers** at `POST /mcp/<server>`: `food` (20 tools), `im` (16), `dineout` (11), `scenes` (15) and the proposed `campusrun` (7).
  - They speak MCP Streamable HTTP: JSON-RPC 2.0, protocol `2025-06-18`, with `Mcp-Session-Id` sessions.
  - Food answers as Server-Sent Events and the others as JSON, as Swiggy's servers do.
  - Calls take the latency of the real thing.
  - The data is fictional North Goa data, shared with the frontend.
- **Keeps one simulated Swiggy account per visitor.** Carts, orders, payments, the Wing Pod and the shelf cubby live in memory, keyed by the `X-Sim-Session` header the app sends. They expire after 6 idle hours.
- **Optional live mode** (`CAMPUSRUN_LIVE=1`): a local OAuth 2.1 + PKCE proxy to Swiggy's real MCP servers at `mcp.swiggy.com`.

```
browser (React app)                         Flask (this folder)
  McpClient ──POST /mcp/food──────────────▶ campusrun/servers/food.py ─┐
            ──POST /mcp/im, /dineout, …───▶ im, dineout, scenes,      ├─ the visitor's World (sessions.py)
            ◀── JSON or SSE ──────────────  campusrun                 ─┘
            ──GET /api/config─────────────▶ {"backend": "flask", "live": {...}}
            ──POST /mcp/live/food─────────▶ live.py ──OAuth bearer──▶ mcp.swiggy.com   (live mode only)
```

## Run it

You need Python 3.11 or later. Build the frontend first (`cd ../frontend && npm install && npm run build`).

```bash
pip install -r requirements-dev.txt
python -m campusrun                 # http://127.0.0.1:5173/
python -m campusrun --no-latency    # answer MCP calls at once
python -m pytest                    # 23 tests: routes, sessions, the live proxy and the JS-vs-Python parity check
```

In production, Gunicorn runs it with one process and 32 threads, as the [`Dockerfile`](../Dockerfile) does. One process matters, because every visitor's simulated account lives in its memory:

```bash
gunicorn "campusrun.app:create_app()" --worker-class gthread --workers 1 --threads 32 --bind 0.0.0.0:10000
```

## Endpoints

| Route | What it does |
| --- | --- |
| `GET /` | The React app (`index.html`, `Cache-Control: no-cache`) |
| `GET /app-<hash>.js`, `/assets/…` | Hashed files, `immutable`, Brotli or gzip when accepted |
| `GET /app`, `/partner`, `/ops`, `/insights` | Redirect to the app's hash routes (`/#/app` …) |
| `POST /mcp/<server>` | A simulated Swiggy MCP server (`food`, `im`, `dineout`, `scenes`, `campusrun`) |
| `GET /api/config` | `{"backend": "flask", "servers": {...}, "live": {...}}`: the app reads this to find the backend |
| `GET /api/health` | Health check (Render uses it) |
| `GET /robots.txt` | `Disallow: /`; every response also carries `X-Robots-Tag: noindex` |
| `/auth/login`, `/auth/callback`, `/auth/logout`, `POST /mcp/live/<server>` | Live mode only |

**Request headers the app sends with each MCP call:**

| Header | Meaning |
| --- | --- |
| `X-Sim-Session` | The visitor's simulated account: a random id that changes on *Reset demo* |
| `X-Sim-Now` | The app's virtual clock (epoch ms). The guided demo fast-forwards the evening, so run slots and Dineout slots follow it. |
| `X-Sim-Run-Progress` | How far tonight's run is (0 to 1), for tracking |
| `X-Sim-Speed` | Latency multiplier (1 = realistic) |

Clients without `X-Sim-Session`, such as an MCP client or `curl`, are keyed by their `Mcp-Session-Id` or a `cr_sim` cookie. They get the demo clock from 7:31:40 PM IST.

**Response headers:**

- `X-Sim-Seq`: the World's id counter.
- `X-Sim-Fill`: carts booked per run.
- `X-Sim-Fresh: 1`: the World was created by this call.

Try a tool from the command line:

```bash
curl -s -X POST http://127.0.0.1:5173/mcp/food -H 'X-Sim-Session: try-it-123' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search_restaurants","arguments":{"query":"biryani"}}}'
```

## Parity with the in-browser simulation

The same five servers also exist in JavaScript ([`frontend/src/mcp/sim`](../frontend/src/mcp/sim)). The app uses them when there is no backend: opened from disk, on static hosting, or when the backend stops answering. Two checks keep the two implementations identical:

- **`tests/test_parity.py`** runs one long scenario through both, the JavaScript one in Node. It covers every one of the 69 tools, the UPI payment flow, Wing Pods, the bill split, failures and protocol errors. Status, content type and body must match byte for byte. `campusrun/jsutil.py` holds the JavaScript rules that make this possible:
  - `undefined` keys are dropped;
  - `Math.round` rounds halves up;
  - ASCII `\W` is used when splitting words;
  - JavaScript truthiness;
  - `JSON.stringify` number formatting.
- **In the browser,** every answer from Flask is replayed on the browser's own copy of the state. `npm run qa:tour -- --url …` then fails if the two answers differ anywhere in the guided demo. The replay also lets the app carry on in the browser, with nothing lost, if the server restarts or becomes unreachable mid-visit.

## Live mode

Use live mode on your own computer only, never on a shared deployment: the server holds a single Swiggy sign-in.

```bash
python -m campusrun --live                       # sign in at http://127.0.0.1:5173/auth/login
python -m campusrun --live --allow-real-orders   # let order-placing tools reach Swiggy
```

- **Sign-in:** OAuth 2.1 with PKCE (S256) and dynamic client registration. You return to `/#/app?live=1`.
- **Tokens:** held in the server's memory only. They are never written to disk, logged or sent to the browser.
- **Order safety:** without `--allow-real-orders` (or `CAMPUSRUN_ALLOW_REAL_ORDERS=1`), these tools return a local dry run: `place_food_order`, `checkout`, `book_table`, `place_event_order`, `confirm_order`, `create_address` and `delete_address`.
- **Tests:** `tests/test_live.py` runs the whole flow against the mock Swiggy MCP upstream in `frontend/server/mock-mcp.mjs`. It covers registration, PKCE, refresh and replay, the dry-run guard and token leaks.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | 10000 in Docker, 5173 for `python -m campusrun` | Port to listen on |
| `CAMPUSRUN_DIST` | `../frontend/dist` | The built React app |
| `CAMPUSRUN_LATENCY` | on | `0` answers MCP calls at once |
| `CAMPUSRUN_LIVE` | off | `1` enables live mode (own computer only) |
| `CAMPUSRUN_ALLOW_REAL_ORDERS` | off | `1` lets order-placing tools through in live mode |
| `SWIGGY_MCP_URL` | `https://mcp.swiggy.com` | Live-mode upstream |
| `CAMPUSRUN_PUBLIC_URL` | from the request | Base URL for the OAuth redirect |
| `CAMPUSRUN_KEEP_AWAKE_UTC` | `1-19` | UTC hours in which the server pings its own `/api/health` every 10 minutes so Render's free plan doesn't put it to sleep (6:30 AM to 1:30 AM India time; `0-23` = always). Runs only where `RENDER_EXTERNAL_URL` or `CAMPUSRUN_KEEP_AWAKE_URL` is set |
| `CAMPUSRUN_KEEP_AWAKE_UNTIL` | none | `YYYY-MM-DD`: after this day (UTC) the keep-awake hours go back to `1-19`. The live site uses `0-23` until `2027-01-15` |
| `CAMPUSRUN_KEEP_AWAKE` | on | `0` turns the keep-awake pings off |

**Protections:**

- a per-IP rate limit on `/mcp`, `/api` and `/auth`: 40 requests a second, bursts of 240;
- a 256 KB request limit;
- at most 2,000 sessions, oldest first out;
- `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP` and HSTS headers.

## Layout

| Path | Contents |
| --- | --- |
| `campusrun/app.py` | The Flask app: static files, API, MCP endpoints, rate limit, headers |
| `campusrun/servers/` | `food.py`, `im.py`, `dineout.py`, `scenes.py`, `campusrun.py`: the 69 tools |
| `campusrun/mcp_base.py` | JSON-RPC 2.0 / Streamable HTTP server: initialize, tools/list, tools/call, ping, SSE or JSON |
| `campusrun/world.py`, `sessions.py` | One visitor's simulated account, and the store that keeps one per visitor |
| `campusrun/simclock.py` | IST clock maths shared with the app's virtual clock |
| `campusrun/live.py` | Live mode: OAuth 2.1 + PKCE proxy with the dry-run guard |
| `campusrun/data/goa.json` | The fictional demo data, exported from `frontend/src/data/goa.js` by the frontend build |
| `tests/` | pytest suites, plus two Node helpers: one runs the JS simulation, one starts the mock upstream |
