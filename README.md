<div align="center">

<img src="docs/images/website/hero.jpg" alt="The CampusRun website: Three runs a day. Every campus in range." width="100%">

# Swiggy CampusRun

### Three runs a day. Every campus in range.

**Team Syntara** (Samarth & Yogendra) · Goa Institute of Management<br>
Swiggy Food for Thought Challenge 2.0: *What should Swiggy build next for India's college students?*

[**⬇ Download the website**](https://drive.google.com/uc?export=download&id=16ToQ1E6mJXe8NFF3y5mPLc3avFcOZndw) (then press **▶ Guided demo** for a 3-minute narrated tour) &nbsp;·&nbsp; [**▶ Prototype walkthrough**](https://drive.google.com/drive/folders/1wWFq0YB3bimg1VDdOKsUFi5mwz7V2CEk) &nbsp;·&nbsp; [**▶ Presentation video**](https://drive.google.com/drive/folders/11K8BgfDeIePPdamaX5I6qB3JBPViNXNB) &nbsp;·&nbsp; [**Full strategy deck**](https://drive.google.com/drive/folders/15tnh7estFloKhxtIPgc-VBCaIqAJ7jZW)

</div>

> **Concept prototype.** CampusRun is a student proposal for a case competition. It is not a Swiggy product and is not affiliated with or endorsed by Swiggy. Every restaurant, dish, person, order and event in the prototype is fictional. "Swiggy" appears only as plain text beside our own CampusRun mark; no Swiggy logo artwork is used.

## Contents

1. [Everything in one place](#everything-in-one-place)
2. [The idea in 30 seconds](#the-idea-in-30-seconds)
3. [Business case](#business-case): [insight](#1-campus-insight) · [solution](#2-proposed-solution) · [journey](#3-user-journey-and-experience) · [impact](#4-business-impact) · [execution](#5-execution-plan)
4. [The prototype](#the-prototype): [guided demo](#guided-demo) · [works on any device](#works-on-any-device)
5. [Run it](#run-it)
6. [Run Captain on Swiggy MCP](#run-captain-on-swiggy-mcp)
7. [Primary research](#primary-research)
8. [Repository layout](#repository-layout)
9. [Credits](#credits)

## Everything in one place

| What | Where |
| --- | --- |
| **Working website**: the whole site in one file, works offline, with a built-in 3-minute narrated guided demo | [`CampusRun_Website.html`](CampusRun_Website.html) in this repo, or a [one-click download](https://drive.google.com/uc?export=download&id=16ToQ1E6mJXe8NFF3y5mPLc3avFcOZndw). Open it in Chrome or Edge. |
| **Website source code** | [`site/`](site): Preact, three.js and esbuild, plus a mock and live Swiggy MCP server |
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

The last slide carries two QR codes: one downloads this website, and the other opens the Drive folder with the videos and the full deck.

## The prototype

[`CampusRun_Website.html`](CampusRun_Website.html) is the complete website in a single self-contained file. It runs on simulated Swiggy MCP servers that use the real tool names and parameters, with fictional Goa data and realistic latency.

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

The voice is the same as in the walkthrough video, about 0.5 MB of Opus audio inside the file, played through Web Audio. One audio clock drives both the voice and the on-screen steps, so Pause freezes them together. Without sound, the demo runs with captions only.

### Works on any device

- **No WebGL.** Some locked-down college laptops have WebGL turned off. On those, the 3D tiffin and the 3D map switch to still renders of the same scenes, and everything else works as normal. Add `?nogl` to the address (for example `#/app?nogl`) to see this.
- **Phones.** The app fills the screen like a real app. The 10-step journey becomes a swipeable strip, and the Live 3D, Inspector and Why panels sit below it.
- **Tested** with `npm run qa:devices` on:
  - laptops at 1366×768 and 1280×720;
  - a 1024×768 tablet;
  - a Pixel 7;
  - a browser with WebGL blocked;
  - a CPU slowed down 4×.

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

**Open the website, no install needed.** Download [`CampusRun_Website.html`](CampusRun_Website.html) (on its GitHub page, choose *Download raw file*) or use the [one-click download](https://drive.google.com/uc?export=download&id=16ToQ1E6mJXe8NFF3y5mPLc3avFcOZndw), then open the file in Chrome or Edge. It works offline. Only the optional Google map modes need internet, and Google Photorealistic 3D Tiles need your own API key.

**Build from source** (Node 18+):

```bash
cd site
npm install
npm run build     # site/dist: opens straight from file://
npm test          # mock Swiggy MCP server, live-mode proxy and every app flow
npm run qa        # Playwright screenshots of every route and app screen (fails on any console error)
npm run qa:tour   # plays the whole guided demo; fails unless all 15 parts finish with 0 errors
npm run qa:devices  # laptops, tablet, phone, WebGL blocked, slow CPU
npm run single    # site/CampusRun_Website.html: the single-file build
```

**Live mode** against Swiggy's MCP servers, through the local server:

```bash
cd site
npm run serve              # http://localhost:5173 with the live-mode proxy to mcp.swiggy.com
npm run serve -- --mock    # the same, against the local mock server (offline demo)
```

Sign-in uses OAuth 2.1 with PKCE. Tokens stay in the server's memory and never reach the browser or the disk. Order-placing tools (`place_food_order`, `checkout`, `book_table`, `place_event_order` and others) return a local dry run unless the server is started with `--allow-real-orders`.

See [`site/README.md`](site/README.md) for the home-page design, the real-world map (including how to add your own Google Maps key, which is never committed), the `window.CR` demo API and the data credits.

## Run Captain on Swiggy MCP

Run Captain is a conversational planner built on Swiggy's MCP servers for Food, Instamart, Dineout and Scenes. It also works from any MCP client, such as ChatGPT or Claude, with no app install.

For "Dinner for 4 under ₹900, 1 non-veg", it calls `search_restaurants` → `search_menu` (with `vegFilter`) → `update_food_cart` → `get_food_cart` → `search_products` → `update_cart`, then proposes a cart within budget with a per-person split. Weekend Out books through Dineout (`search_restaurants_dineout` → `get_available_slots` → `book_table`) and finds events through Scenes (`discover_events`). CampusRun itself is proposed as its own MCP server.

The recorded walkthrough made **41 MCP tool calls with 0 errors**: Food 20, Instamart 9, Dineout 3, Scenes 1 and CampusRun 8. Live mode follows Swiggy's published MCP contract and is tested against a local mock server. It has not been run against Swiggy's production servers.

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
| [`CampusRun_Website.html`](CampusRun_Website.html) | The ready-to-open single-file website |
| [`site/`](site) | Website source (Preact, three.js, esbuild), the mock and live Swiggy MCP server, tests, and the map and photo scripts |
| [`model/`](model) | `build_model.py` writes `model.json` and `survey.json`, the single source of every number in the deck, site and videos |
| [`brand/`](brand) | Design tokens and fonts |
| [`docs/images/`](docs/images) | The slides and screenshots used in this README |

## Credits

- **Map data:** imagery from Sentinel-2 cloudless 2023 by EOX (Copernicus data, CC BY-NC-SA 4.0); elevation from AWS Terrain Tiles; roads © OpenStreetMap contributors, routed with OSRM. The optional Google Maps and Google Photorealistic 3D Tiles modes are subject to Google's terms.
- **Dish photos:** Wikimedia Commons, each under its own CC licence (authors in `site/src/assets/photos/photos.json`). Studio lighting: a Poly Haven HDRI (CC0).
- **Libraries:** three.js, Preact, Lenis and esbuild (MIT), 3d-tiles-renderer (Apache-2.0) and Lucide icons (ISC).
- **Fonts:** Bricolage Grotesque, Plus Jakarta Sans and JetBrains Mono (OFL).
- **Narration:** Kokoro-82M text-to-speech (Apache-2.0), voice `af_heart`, for the videos and the guided demo.
- **Sources:** [Swiggy Builders MCP docs](https://mcp.swiggy.com/builders/docs/) and Swiggy's press release on [ordering inside ChatGPT and Claude](https://www.swiggy.com/corporate/press-release/swiggy-now-lets-you-order-food-dineout-and-shop-on-instamart-directly-inside-chatgpt-and-claude/).

---

<div align="center"><sub>Team Syntara · Samarth & Yogendra · Goa Institute of Management · Swiggy Food for Thought Challenge 2.0</sub></div>
