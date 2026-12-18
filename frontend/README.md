# Swiggy CampusRun · concept prototype (Team Syntara, GIM)

This prototype is for Swiggy Food for Thought 2.0. It shows three scheduled runs a day (6:00 PM Snack, 8:30 PM Dinner, 11:45 PM Midnight) to a campus outside every on-demand radius.

Every restaurant, product, person and event in it is fictional. "Swiggy" appears only as plain text beside our own CampusRun mark.

Do not publish, showcase or share it without Swiggy's prior approval.

## Run it

This folder is the React frontend. The Flask backend in [`../backend`](../backend) serves it and runs the simulated Swiggy MCP servers.

```bash
npm install
npm run build        # dist/: index.html, app-[hash].js and .css, and assets/, with Brotli and gzip copies
npm run dev          # rebuild on every change
npm run serve        # the Flask backend on http://localhost:5173 (Python 3.11+, see ../backend/README.md)
npm test             # every simulated MCP tool over Streamable HTTP, protocol behaviour and every app flow
npm run qa           # Playwright screenshots → qa/shots/
npm run qa:tour -- --url http://localhost:5173/      # the guided demo on Flask, with the Flask/browser parity check
npm run qa:devices -- --url http://localhost:5173/   # laptops, tablet, phone, WebGL blocked, slow CPU
```

`dist/index.html` also opens straight from disk. With no backend, the same simulated servers run in the page.

**How the app talks to Flask.** `src/mcp/index.js` reads `/api/config`. When it says `backend: "flask"`, every MCP call goes to `POST /mcp/<server>` (`src/mcp/backend.js`). Each call carries the visitor's session id, the virtual clock and the run's progress. The MCP Inspector shows *SIMULATED ON FLASK*.

Every answer is replayed on the in-browser simulation, which keeps an identical copy of the state. If the backend becomes unreachable or restarts, the visit carries on in the browser with its cart and orders intact.

**Live mode.** Live mode (the OAuth proxy to `mcp.swiggy.com`) is part of the backend: see [`../backend/README.md`](../backend/README.md#live-mode).

## Routes

| Route | What it shows |
| --- | --- |
| `#/` | Home: scroll-driven 3D tiffin studio, features, survey, the real-map Dinner Run, Run Captain trace, economics, pilot |
| `#/app` | Phone prototype: 10 screens, Live 3D, MCP Inspector and "why this screen" panels |
| `#/partner` | Restaurant partner console |
| `#/ops` | Ops control tower and unit-economics calculator (model.json) |
| `#/insights` | Survey insights from 173 GIM students |

## Guided demo

**▶ Guided demo** (in the nav and the hero) plays a 3-minute narrated tour that drives the real prototype: the 3D tiffin and the real-map Dinner Run, all 10 app screens with live MCP calls, the partner console, the ops calculator and the survey. It is the walkthrough video's script (`src/tour/beats.js`), run live on the page through `window.CR`.

- **Controls.** Pause or resume with Space, skip ahead with →, stop with Esc and mute with M. A full-screen button sits in the bar. While the demo drives, a click shield stops stray clicks from steering the app; stop the demo to explore.
- **Voice.** 29 narration lines from Kokoro TTS (voice `af_heart`, the same as the walkthrough video) are baked into one 24 kbps Opus file (`src/assets/tour/narration.webm`, about 0.5 MB). Web Audio decodes it once and plays each line from its offset. The audio clock also drives the UI steps, so Pause freezes both together. Without Web Audio, or with sound blocked, the demo runs on a timer with captions only.
- **Skip.** Skip finishes the current part's steps at speed rather than jumping, so the next part always starts from the right app state.
- **Rebuild the narration.** `python3 scripts/bake_tour_audio.py` (needs ffmpeg with libopus) reads the walkthrough voice-over in `../video/walkthrough/vo` (part of the full source package; the GitHub repo ships the baked files only) and writes `narration.webm` and `src/tour/narration.json` (captions, offsets and timing).

## Works on any device

- **No WebGL.** Some college and office laptops block WebGL (old GPU drivers, remote desktops, locked-down browsers). The site checks once (`src/lib/gl.js`). If WebGL is missing, the 3D tiffin and the 3D map switch to still renders of the same scenes (`src/assets/posters/`), with a slow drift. Everything else, including the whole app, works as normal. Add `?nogl` to the URL (for example `#/app?nogl`) to preview this.
- **Phones (≤ 760 px).** The app fills the screen like a real app, the journey becomes a swipeable strip under the nav, and the Live 3D, Inspector and Why panels sit below it. The nav keeps the mark and scrollable route tabs.
- **Tablets and small laptops.** The nav tabs scroll when space runs out, and wide tables scroll inside their panels.

## Home page design

- **Product studio hero.** A steel tiffin, lit by a real HDRI, sits in front of extruded CAMPUS RUN letters. Drag it to turn it. Scrolling explodes it into its three tiers: Snack, Dinner and Midnight. Leader-line labels count up to the survey shares (44.5%, 86.1%, 74.0%). Click a tier to focus it. A 3D text ring then introduces the flat ₹15 run fee.
- **Real map of the Dinner Run.** The van drives the real 30.2 km road from the Mapusa Run Hub to the GIM gate, over real terrain and real satellite imagery. A HUD shows the clock, distance and hot-box temperature. Turn on *Explore freely* to orbit, pan and zoom.
- **Interaction.** Smooth scroll (Lenis), a section rail, a magnetic cursor, tilt cards, a draggable menu rail with real dish photos, a dot-matrix survey chart with a hoverable legend, and an economics slider that redraws the break-even curve.
- **Accessibility.** Smooth scroll and the custom cursor switch off for `prefers-reduced-motion` and for automated browsers.

## Real-world map

| Mode | Source | Key needed |
| --- | --- | --- |
| **Real terrain 3D** (default, works offline) | Imagery: Sentinel-2 cloudless 2023 by EOX (Copernicus data, CC BY-NC-SA 4.0, non-commercial). Elevation: AWS Terrain Tiles. Road: © OpenStreetMap contributors, routed with OSRM. All shipped with the app. | No |
| **Google Maps** | The real Google Maps driving route Mapusa → GIM in satellite view, embedded | No (a Maps Embed API key is used if one is set) |
| **Google 3D** | Google Photorealistic 3D Tiles streamed with `3d-tiles-renderer` | Yes: Map Tiles API |

The Google 3D key is not in the code or the repo. To use one:

1. In Google Cloud, enable **Map Tiles API** (and, optionally, **Maps Embed API**). Create an API key. Restrict it to those APIs and to your site's HTTP referrers.
2. On the home page, open the map section, pick **Google 3D** and paste the key into the dialog. The key is kept in your browser's `localStorage` (`campusrun.gmapsKey`) and sent only to Google.
3. If you host the site, you can instead define `window.CAMPUSRUN_CONFIG = { googleMapsKey: '…' }` in a script tag before the app bundle in `index.html`. Never commit a key.

**ETA.** The plan uses ≈35 min for a dedicated night run with no stops. Google Maps shows up to ≈55 min for the same road in daytime traffic. The site says so in the map story. The hot-boxes hold food at 68°C either way.

## Dinner Run timeline

| Time | Step |
| --- | --- |
| 7:45 PM | Cut-off; the manifest locks. Run-Ready dishes are batch-cooked to the live forecast, so kitchens only pack. |
| 7:45–7:52 | First-mile riders hand the sealed bags to the Mapusa Run Hub. |
| 7:52 PM | The EV cargo 3-wheeler departs: ≈30 km, a 35-minute line-haul. |
| ≈8:27 PM | The van reaches the GIM gate. |
| 8:30 PM | The bags are in the OTP shelf. |

Every run follows the same pattern: the van departs 7 minutes after cut-off and reaches the gate 3 minutes before slot time.

## Scripted demo: `window.CR`

`window.CR` drives the demo. Every method returns a Promise that resolves when the UI has settled. See `src/demo.js`. The guided demo uses it too: `CR.tour.start()` (call it from a click, so the browser allows sound), plus `pause`, `resume`, `skip`, `stop`, `mute` and `CR.tour.state`. `CR.tour.start({ rate: 4 })` runs the narration clock four times faster with captions only, for QA.

## Data and credits

- **Survey.** `src/data/crosstabs.json` holds the aggregated cross-tabs from our Google Form (n = 173). The raw responses are private primary research and are not in this repo. `scripts/gen-data.mjs` rebuilds the cross-tabs only when `../responses.csv` is present.
- **Dish photos.** From Wikimedia Commons, each under its own CC licence. Authors and licences are in `src/assets/photos/photos.json` and in the site's Credits panel. `scripts/fetch_photos.py` re-fetches them. Dishes without a suitable photo fall back to an icon.
- **Studio lighting.** Poly Haven HDRI (CC0).
- **Narration.** Kokoro-82M text-to-speech (Apache-2.0), voice `af_heart`.
- **Libraries.** React, three.js, Lenis and esbuild (MIT), Lucide icons (ISC) and 3d-tiles-renderer (Apache-2.0). The backend uses Flask (BSD-3-Clause) and Gunicorn (MIT).
- **Map data.** See *Real-world map* above. The Sentinel-2 imagery licence is non-commercial, which fits a student concept prototype.
