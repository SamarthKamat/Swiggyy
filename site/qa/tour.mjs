// npm run qa:tour: plays the whole guided demo (captions only, narration clock at 4x) on dist/ over file:// and
// fails unless it reaches the end card through all 15 parts with no console errors and no failed MCP calls.
//   node qa/tour.mjs [--size 1440x900] [--rate 4]
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node-tools/node_modules/playwright'); }
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const [W, H] = arg('--size', '1440x900').split('x').map(Number);
const RATE = Number(arg('--rate', '4'));
const IGNORE = /GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/i;

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text()); if (m.type() === 'warning' && /\[tour\]/.test(m.text())) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(pathToFileURL(path.join(ROOT, 'dist/index.html')).href + '#/', { waitUntil: 'load' });
await page.waitForFunction(() => window.CR && window.CR.tour);
await page.evaluate(() => window.CR.ready());
const t0 = Date.now();
await page.evaluate((rate) => { window.CR.tour.start({ rate }); }, RATE);
const seen = new Set(); let st;
for (;;) {
  st = await page.evaluate(() => window.CR.tour.state);
  if (st.beat >= 0) seen.add(st.beat);
  if (st.state === 'done' || st.state === 'idle' || Date.now() - t0 > 8 * 60e3) break;
  await page.waitForTimeout(300);
}
const res = await page.evaluate(() => { const e = window.CR.inspector.entries; return { route: window.CR.route, calls: e.filter((x) => x.method === 'tools/call').length, mcpErrors: e.filter((x) => x.status === 'error').length }; });
await browser.close();
const ok = st.state === 'done' && seen.size === 15 && !errors.length && res.mcpErrors === 0 && res.calls >= 40;
console.log(`guided demo ${W}x${H} @${RATE}x: ${st.state} after ${((Date.now() - t0) / 1000).toFixed(0)} s · parts ${seen.size}/15 · MCP calls ${res.calls}, errors ${res.mcpErrors} · console errors ${errors.length}`);
errors.slice(0, 10).forEach((e) => console.log('  ' + e.slice(0, 200)));
process.exit(ok ? 0 : 1);
