<div align="center">

<img src="docs/images/website/hero.jpg" alt="The CampusRun website: Three runs a day. Every campus in range." width="100%">

# Swiggy CampusRun

### Three runs a day. Every campus in range.

**Team Syntara** (Samarth & Yogendra) · Goa Institute of Management<br>
Swiggy Food for Thought Challenge 2.0: *What should Swiggy build next for India's college students?*

[**▶ Open the live prototype**](https://swiggy-campusrun.onrender.com) (then press **▶ Guided demo** for a 3-minute narrated tour) &nbsp;·&nbsp; [**▶ Prototype walkthrough**](https://drive.google.com/drive/folders/1wWFq0YB3bimg1VDdOKsUFi5mwz7V2CEk) &nbsp;·&nbsp; [**▶ Presentation video**](https://drive.google.com/drive/folders/11K8BgfDeIePPdamaX5I6qB3JBPViNXNB) &nbsp;·&nbsp; [**Full strategy deck**](https://drive.google.com/drive/folders/15tnh7estFloKhxtIPgc-VBCaIqAJ7jZW)

</div>

> **Concept prototype.** CampusRun is a student proposal for a case competition. It is not a Swiggy product and is not affiliated with or endorsed by Swiggy. Every restaurant, dish, person, order and event in the prototype is fictional. "Swiggy" appears only as plain text beside our own CampusRun mark; no Swiggy logo artwork is used.

## Contents

1. [Everything in one place](#everything-in-one-place)
2. [The idea in 30 seconds](#the-idea-in-30-seconds)
3. [Business case](#business-case): [insight](#1-campus-insight) · [solution](#2-proposed-solution) · [journey](#3-user-journey-and-experience) · [impact](#4-business-impact) · [execution](#5-execution-plan)
4. [The prototype](#the-prototype): [guided demo](#guided-demo) · [works on any device](#works-on-any-device) · [how it is built](#how-it-is-built)
5. [Run it](#run-it)
6. [Run Captain on Swiggy MCP](#run-captain-on-swiggy-mcp)
7. [Primary research](#primary-research)
8. [Repository layout](#repository-layout)
9. [Credits](#credits)

## Everything in one place

| What | Where |
| --- | --- |
| **Live prototype**: a React app on a Flask backend, with a built-in 3-minute narrated guided demo | [swiggy-campusrun.onrender.com](https://swiggy-campusrun.onrender.com). It opens in any modern browser, on laptops and phones. |
| **Source code** | [`frontend/`](frontend): React 19, three.js and esbuild · [`backend/`](backend): Flask, with the simulated Swiggy MCP servers and the live-mode OAuth proxy |
| **Prototype walkthrough video** | [Google Drive, folder 2](https://drive.google.com/drive/folders/1wWFq0YB3bimg1VDdOKsUFi5mwz7V2CEk) |
| **Presentation video** | [Google Drive, folder 1](https://drive.google.com/drive/folders/11K8BgfDeIePPdamaX5I6qB3JBPViNXNB) |
| **Full strategy deck** (24 slides, PDF) | [Google Drive, folder 3](https://drive.google.com/drive/folders/15tnh7estFloKhxtIPgc-VBCaIqAJ7jZW) |
| **5-slide business case** | [Below](#business-case) |
| **All submission files** | [Google Drive folder](https://drive.google.com/drive/folders/1MyJ-r0YvTJRuGTE78_rQdl0LeKuahM-U) |
| **Business model and survey results** | [`model/`](model): `model.json`, `survey.json` and `model.md` |

## The idea in 30 seconds

Residential campuses like GIM in Sanquelim, Goa, sit about 30 km from the nearest restaurant cluster in Mapusa, outside every on-demand delivery radius. In our survey of 173 GIM students, **80.3%** had tried to order food to campus and failed or abandoned the cart. Yet their demand is predictable: **86.1%** order at dinner and **74.0%** at midnight.

**Swiggy CampusRun** batches that demand into three scheduled runs a day:

| Run | Arrives | Order cut-off |
| --- | --- | --- |
| Snack | 6:00 PM | 5:15 PM |
| Dinner | 8:30 PM | 7:45 PM |
| Midnight | 11:45 PM | 11:00 PM |

Run-Ready restaurants in Mapusa and Panaji batch-cook to the forecast. One EV van carries every order from a Mapusa Run Hub to an **OTP Drop Shelf** at the campus gate, and each student pays a flat **₹15 run fee**. Batching turns a **−₹402** loss per on-demand order into **+₹36.7** per cart, and a run breaks even at **9.9 carts**.

## Business case

The five slides we submitted, with the key points of each.

### 1. Campus insight

**4 in 5 GIM students tried to order food to campus and failed. The campus isn't short of demand: it's short of range.**

- GIM sits about 30 km from Mapusa and 40 km from Panaji, beyond every on-demand delivery radius.
- **80.3%** of the 173 students we surveyed have had a campus order fail, or abandoned the cart.
- Demand clusters into predictable windows: **86.1%** order at dinner and **74.0%** at midnight.
- The last stretch hurts most: students lose **16.2 minutes** on average walking to the gate and waiting.
- **78.6%** would order from fixed slots at a flat ₹15 (only 5.8% insist on instant delivery), and **79.8%** would use it weekly.

<img src="docs/images/business-case/1-campus-insight.jpg" alt="Slide 1: Campus insight" width="100%">

### 2. Proposed solution

**Swiggy CampusRun batches campus demand into three scheduled runs a day, bringing city restaurants to remote campuses for a flat ₹15.**

- **Three runs a day:** Snack (6:00 PM), Dinner (8:30 PM) and Midnight (11:45 PM), each with an order cut-off 45 minutes before.
- **Wing Pods:** hostel-wing group carts with automatic UPI splits, the most-requested feature (77.5%).
- **Instamart in the run:** snacks and essentials ride in the same van.
- **OTP Drop Shelf:** insulated, numbered cubbies at the gate, opened with an OTP, so nobody waits for a rider.
- **Run Captain AI:** "Dinner for 4 under ₹900, 1 non-veg" becomes a budget cart through Swiggy's own MCP tools.
- **Weekend Out:** Dineout student deals and Scenes events, booked for the whole pod.

<img src="docs/images/business-case/2-proposed-solution.jpg" alt="Slide 2: Proposed solution" width="100%">

### 3. User journey and experience

**One Dinner Run, five stakeholders: from the 7:45 PM cut-off to an OTP cubby at 8:30, every step runs on Swiggy's existing rails.**

| Time | Step |
| --- | --- |
| 7:00 PM | Students and Wing Pods build carts, in the app or through Run Captain AI |
| 7:45 PM | Cut-off: the manifest locks. Run-Ready dishes are batch-cooked to the live forecast, so kitchens only pack |
| 7:45–7:52 PM | First-mile riders hand the sealed bags to the Mapusa Run Hub |
| 7:52 PM | The EV cargo three-wheeler departs: about 30 km, a 35-minute line-haul |
| ≈8:27 PM | The van reaches the GIM gate |
| 8:30 PM | The bags are in the OTP shelf, ready to collect |

<img src="docs/images/business-case/3-user-journey.jpg" alt="Slide 3: User journey and experience" width="100%">

### 4. Business impact

**Batching flips a −₹402 loss per order into +₹36.7 per cart: ₹90 L a year at GIM and ₹508 Cr GMV across 500 campuses by 2029.**

| Metric | Value |
| --- | --- |
| Contribution per cart | +₹36.7 (₹89.4 revenue − ₹52.7 cost), against −₹402 for an on-demand order today |
| Run break-even | 9.9 carts (base case: 29.4 carts per run) |
| GIM per week | 882 meals, 617 carts |
| GIM per year | ₹90 L GMV, ₹9.1 L contribution |
| Student value | ₹45 and 13 minutes saved per meal |
| 2029 | 500 campuses, 7.5 L students, ≈₹508 Cr GMV, ≈₹58 Cr contribution a year |

<img src="docs/images/business-case/4-business-impact.jpg" alt="Slide 4: Business impact" width="100%">

### 5. Execution plan

**An 11-week, ₹2.71 L pilot at GIM turns contribution-positive in week 2, then scales through stage gates to 500 campuses by 2029.**

- **Pilot:** 18 Jan – 4 Apr 2027 at GIM, with 3 setup weeks and then 8 live weeks.
- **Budget:** ₹2.71 L in cash. ₹1.24 L is earned back in 8 weeks, so ₹1.47 L is at risk.
- **Scale path:** 1 campus (pilot, Feb–Mar 2027) → 25 campuses in 5 regional clusters (Jul–Dec 2027) → 150 (2028) → 500 (2029).
- **Stage-gate KPIs:** at least 20 carts per run, 92% on time (±10 min), 40% weekly repeat, 30% pod share, 20% Instamart attach, ₹20 contribution per cart and an NPS of 50, with under 2% cold-food complaints. The week-11 review decides go, fix or stop for 25 campuses.

<img src="docs/images/business-case/5-execution-plan.jpg" alt="Slide 5: Execution plan" width="100%">

The last slide carries two QR codes: one opens the live website, and the other opens the Drive folder with the videos and the full deck.

## The prototype

The prototype is live at **[swiggy-campusrun.onrender.com](https://swiggy-campusrun.onrender.com)**. It is a React app served by a Flask backend. The backend runs simulated Swiggy MCP servers that use the real tool names and parameters, with fictional Goa data and realistic latency, and every visitor gets their own simulated account.

| Route | What it shows |
| --- | --- |
| `#/` Story | Scroll-driven 3D tiffin studio, the Dinner Run on a real 3D map of North Goa, Run Captain over Swiggy MCP, unit economics and the pilot plan |
| `#/app` Student app | Phone prototype with 10 screens of the core journey, a Live 3D map, an MCP Inspector and a "why this screen" panel |
| `#/partner` Restaurant partner | Kitchen console for Run-Ready batching |
| `#/ops` Ops and economics | Control tower and unit-economics calculator |
| `#/insights` Survey insights | Primary research with 173 GIM students |

### Guided demo

Press **▶ Guided demo** on the first screen or in the top bar. A 3-minute narrated tour then drives the real prototype from start to finish:

1. The 3D tiffin opens into three runs.
2. The Dinner Run plays out on the real map of North Goa.
3. All 10 app screens run with live MCP calls: Run Captain, Wing Pod, Instamart, checkout, the live run, the OTP shelf and Weekend Out.
4. Then the restaurant partner console, the ops calculator and the survey.

On the prototype page, the demo docks beside the phone as a presenter panel with chapters and captions.

| Key | Action |
| --- | --- |
| Space | Pause or resume |
| → | Skip to the next part |
| Esc | Stop and explore yourself |
| M | Mute |

<img src="docs/images/website/guided-demo.jpg" alt="The guided demo docked beside the phone: chapters, captions and controls" width="100%">

The voice is the same as in the walkthrough video, about 0.5 MB of Opus audio, played through Web Audio. One audio clock drives both the voice and the on-screen steps, so Pause freezes them together. Without sound, the demo runs with captions only.

### Works on any device

- **No WebGL.** Some locked-down college laptops have WebGL turned off. On those, the 3D tiffin and the 3D map switch to still renders of the same scenes, and everything else works as normal. Add `?nogl` to the address (for example `#/app?nogl`) to see this.
- **Phones.** The app fills the screen like a real app. The 10-step journey becomes a swipeable strip, and the Live 3D, Inspector and Why panels sit below it.
- **Tested** with `npm run qa:devices` on:
  - laptops at 1366×768 and 1280×720;
  - a 1024×768 tablet;
  - a Pixel 7;
  - a browser with WebGL blocked;
  - a CPU slowed down 4×.

### How it is built

```
Browser: React 19 app (three.js 3D, guided demo, MCP Inspector)
   │  MCP over Streamable HTTP: JSON-RPC 2.0, protocol 2025-06-18, JSON or SSE
   ▼
Flask backend on Render (Gunicorn)
   ├─ /mcp/food · /mcp/im · /mcp/dineout · /mcp/scenes · /mcp/campusrun
   │    69 simulated tools with Swiggy's names and parameters, one simulated account per visitor
   ├─ /api/config · /api/health
   └─ /mcp/live/<server>: OAuth 2.1 + PKCE proxy to mcp.swiggy.com (local live mode only)
```

- **Frontend** ([`frontend/`](frontend)): React 19 with hooks and small stores, three.js for the tiffin studio and the real-terrain map of North Goa, and Lenis smooth scroll. esbuild produces a content-hashed bundle with Brotli copies: 2.6 MB of JavaScript travels as about 0.9 MB.
- **Backend** ([`backend/`](backend)): Flask on Gunicorn. It serves the app with long-lived caching and runs the five MCP servers. Each request carries the visitor's session, so carts, Wing Pods, orders and shelf cubbies never mix between visitors.
- **Two copies of the state, one result.** The same servers also exist in the browser, and every answer from Flask is replayed there. If the server restarts or the network drops mid-demo, the prototype continues in the browser without losing the cart. A pytest suite checks that the Python and JavaScript servers answer every one of the 69 tools byte for byte the same.
- **Tested:** 23 backend tests (pytest), 22 frontend tests (`npm test`), the full guided demo against Flask with zero differences, and six device profiles.
- **Deployed** from this repository's [`Dockerfile`](Dockerfile) with the [`render.yaml`](render.yaml) Blueprint. Search engines are asked not to index it (`noindex`).

**One Dinner Run in the student app**

<table>
<tr>
<td align="center" width="20%"><img src="docs/images/app/1-home.jpg" alt="Home: tonight's runs"><br><sub>Tonight's runs</sub></td>
<td align="center" width="20%"><img src="docs/images/app/2-run-captain.jpg" alt="Run Captain AI builds a cart within budget"><br><sub>Run Captain AI</sub></td>
<td align="center" width="20%"><img src="docs/images/app/3-wing-pod.jpg" alt="A Wing Pod with an automatic UPI split"><br><sub>Wing Pod and UPI split</sub></td>
<td align="center" width="20%"><img src="docs/images/app/4-tracking.jpg" alt="Live tracking on the way to GIM"><br><sub>On the way to GIM</sub></td>
<td align="center" width="20%"><img src="docs/images/app/5-otp-shelf.jpg" alt="Collected from the OTP Drop Shelf"><br><sub>Collected at the shelf</sub></td>
</tr>
</table>

**The website**

<table>
<tr>
<td width="50%"><img src="docs/images/website/dinner-run-map.jpg" alt="The Dinner Run on a real 3D map of North Goa"><br><sub>The Dinner Run on a real 3D map of North Goa</sub></td>
<td width="50%"><img src="docs/images/website/run-captain-mcp.jpg" alt="Run Captain plans with Swiggy's MCP tools"><br><sub>Run Captain plans with Swiggy's own MCP tools</sub></td>
</tr>
<tr>
<td><img src="docs/images/website/mcp-inspector.jpg" alt="The student app with the MCP Inspector"><br><sub>The student app with the MCP Inspector</sub></td>
<td><img src="docs/images/website/ops-console.jpg" alt="Ops control tower and unit economics"><br><sub>Ops control tower and unit economics</sub></td>
</tr>
<tr>
<td><img src="docs/images/website/partner-console.jpg" alt="Restaurant partner console"><br><sub>Restaurant partner console</sub></td>
<td><img src="docs/images/website/survey-insights.jpg" alt="Survey insights from 173 GIM students"><br><sub>Survey insights from 173 GIM students</sub></td>
</tr>
</table>

## Run it

**Use it online:** [swiggy-campusrun.onrender.com](https://swiggy-campusrun.onrender.com). It runs on Render's free plan, which puts a server to sleep when nobody has used it for a while. Through judging (until 15 January 2027) the server keeps itself awake around the clock; after that, from 6:30 AM to 1:30 AM India time (`backend/campusrun/keepawake.py`). If it has been asleep, the first visit can take up to a minute to load.

**Run it on your computer** (Node 18+ and Python 3.11+):

```bash
cd frontend && npm install && npm run build && cd ..
cd backend && pip install -r requirements-dev.txt
python -m campusrun          # http://127.0.0.1:5173/
```

**Or with Docker:**

```bash
docker build -t campusrun . && docker run -p 10000:10000 campusrun   # http://localhost:10000/
```

**Tests:**

```bash
cd backend && python -m pytest              # routes, sessions, live proxy, Python vs JavaScript parity of all 69 tools
cd frontend && npm test                     # every MCP tool over Streamable HTTP, protocol behaviour, every app flow
npm run qa:tour -- --url http://127.0.0.1:5173/      # the whole guided demo on Flask; fails on any error or parity difference
npm run qa:devices -- --url http://127.0.0.1:5173/   # laptops, tablet, phone, WebGL blocked, slow CPU
```

**Deploy:** on Render, choose *New → Blueprint* and pick this repository. [`render.yaml`](render.yaml) builds the Dockerfile on the free plan in Singapore and health-checks `/api/health`.

**Live mode** against Swiggy's MCP servers, on your own computer:

```bash
cd backend && python -m campusrun --live    # then sign in at http://127.0.0.1:5173/auth/login
```

- **Sign-in:** OAuth 2.1 with PKCE.
- **Tokens:** they stay in the server's memory and never reach the browser or the disk.
- **Order safety:** order-placing tools (`place_food_order`, `checkout`, `book_table`, `place_event_order` and others) return a local dry run unless the server is started with `--allow-real-orders`.
- **Not online:** live mode is off on the online deployment.

See [`backend/README.md`](backend/README.md) for the endpoints, sessions and configuration. See [`frontend/README.md`](frontend/README.md) for the home-page design, the real-world map (including how to add your own Google Maps key, which is never committed), the `window.CR` demo API and the data credits.

## Run Captain on Swiggy MCP

Run Captain is a conversational planner built on Swiggy's MCP servers for Food, Instamart, Dineout and Scenes. It also works from any MCP client, such as ChatGPT or Claude, with no app install.

For "Dinner for 4 under ₹900, 1 non-veg", it calls `search_restaurants` → `search_menu` (with `vegFilter`) → `update_food_cart` → `get_food_cart` → `search_products` → `update_cart`, then proposes a cart within budget with a per-person split. Weekend Out books through Dineout (`search_restaurants_dineout` → `get_available_slots` → `book_table`) and finds events through Scenes (`discover_events`). CampusRun itself is proposed as its own MCP server.

The recorded walkthrough made **41 MCP tool calls with 0 errors**: Food 20, Instamart 9, Dineout 3, Scenes 1 and CampusRun 8. On the live site these calls travel over real HTTP to the Flask backend; open the MCP Inspector on the prototype page to watch each request and response. Live mode follows Swiggy's published MCP contract and is tested against a local mock server. It has not been run against Swiggy's production servers.

## Primary research

- Online survey of GIM students, **n = 173**, 26–27 Nov 2026, covering all four PGDM programmes (Core 82, BDA 48, BIFS 22, HCM 21). 92.5% live on campus.
- Most-wanted features: Wing Pods 77.5%, Instamart in the run 70.5%, OTP shelf 61.3%, AI planner 56.1% and Dineout deals 45.7%.
- **How the research changed the design:**
  - Evening snacks (44.5%) beat lunch (34.1%), so the lunch slot we tested became the 6 PM Snack Run.
  - The gate walk and wait (44.5%) frustrated students far more than slow or cold food (6.9%), so the OTP Drop Shelf ships before any ETA work.
- The raw responses are private and are not in this repository. Only aggregated results are included, in [`model/survey.json`](model/survey.json).

## Repository layout

| Path | Contents |
| --- | --- |
| [`frontend/`](frontend) | React app (three.js, esbuild): the website, the student app, the in-browser simulation, tests and the map and photo scripts |
| [`backend/`](backend) | Flask app: serves the frontend, runs the simulated Swiggy MCP servers per visitor, live-mode OAuth proxy, pytest suites |
| [`Dockerfile`](Dockerfile), [`render.yaml`](render.yaml) | One image (React build + Flask on Gunicorn) and the Render Blueprint that deploys it |
| [`model/`](model) | `build_model.py` writes `model.json` and `survey.json`, the single source of every number in the deck, site and videos |
| [`brand/`](brand) | Design tokens and fonts |
| [`docs/images/`](docs/images) | The slides and screenshots used in this README |

## Credits

- **Map data:** imagery from Sentinel-2 cloudless 2023 by EOX (Copernicus data, CC BY-NC-SA 4.0); elevation from AWS Terrain Tiles; roads © OpenStreetMap contributors, routed with OSRM. The optional Google Maps and Google Photorealistic 3D Tiles modes are subject to Google's terms.
- **Dish photos:** Wikimedia Commons, each under its own CC licence (authors in `frontend/src/assets/photos/photos.json`). Studio lighting: a Poly Haven HDRI (CC0).
- **Libraries:** React, three.js, Lenis and esbuild (MIT), 3d-tiles-renderer (Apache-2.0), Lucide icons (ISC), Flask (BSD-3-Clause) and Gunicorn (MIT).
- **Fonts:** Bricolage Grotesque, Plus Jakarta Sans and JetBrains Mono (OFL).
- **Narration:** Kokoro-82M text-to-speech (Apache-2.0), voice `af_heart`, for the videos and the guided demo.
- **Sources:** [Swiggy Builders MCP docs](https://mcp.swiggy.com/builders/docs/) and Swiggy's press release on [ordering inside ChatGPT and Claude](https://www.swiggy.com/corporate/press-release/swiggy-now-lets-you-order-food-dineout-and-shop-on-instamart-directly-inside-chatgpt-and-claude/).

---

<div align="center"><sub>Team Syntara · Samarth & Yogendra · Goa Institute of Management · Swiggy Food for Thought Challenge 2.0</sub></div>
