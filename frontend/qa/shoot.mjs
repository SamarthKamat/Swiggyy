// npm run qa: Playwright screenshots of every route, every microsite section and every app screen (driven through
// the real flow with window.CR) at 1920×1080 and 1440×900, from dist/ over file://. Fails on any console error.
//   node qa/shoot.mjs [--size 1440x900] [--url http://localhost:5173/]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node-tools/node_modules/playwright'); }
const argv = process.argv.slice(2);
const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null; };
const SIZES = (arg('--size') ? [arg('--size')] : ['1920x1080', '1440x900']).map((s) => s.split('x').map(Number));
const BASE = arg('--url') || pathToFileURL(path.join(ROOT, 'dist/index.html')).href;
const OUT = path.join(ROOT, 'qa/shots');
// GPU read-back notices come from taking screenshots of a WebGL canvas, not from the app
const IGNORE = /GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/i;
if (!arg('--url') && !fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.error('dist/ is missing: run `npm run build` first.'); process.exit(1); }

const browser = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const problems = []; let count = 0; const t0 = Date.now();
for (const [w, h] of SIZES) {
  const dir = path.join(OUT, `${w}x${h}`); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !IGNORE.test(m.text())) errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  const wait = (ms) => page.waitForTimeout(ms);
  const ev = (fn, a) => page.evaluate(fn, a);
  // SwiftShader renders a few frames a second, so snap the damped 3D camera onto its target before a 3D shot
  const snap = async () => { await ev(() => window.__world && window.__world.snap()); await wait(450); };
  const shot = async (name) => { await page.screenshot({ path: path.join(dir, `${name}.png`) }); count++; process.stdout.write(`  ${w}x${h}/${name}.png\n`); };
  const scrollShots = async (prefix) => {
    const H = await ev(() => document.documentElement.scrollHeight); const step = Math.round(h * 0.85); let i = 1;
    await shot(`${prefix}-${i++}`);
    for (let y = step; y < H - h * 0.25; y += step) { await ev((y) => window.CR.scrollY(y, 350), y); await wait(1100); await shot(`${prefix}-${i++}`); }
  };

  console.log(`\n${w}×${h}`);
  // ── microsite ──
  await page.goto(`${BASE}#/`); await page.waitForFunction(() => window.CR && window.CR.ready);
  await ev(() => window.CR.ready()); await wait(2200);
  await shot('01-story-hero');
  let n = 2;
  for (const id of ['problem', 'insight', 'solution']) { await ev((id) => window.CR.scrollTo(id, 500), id); await wait(1200); await shot(`${String(n++).padStart(2, '0')}-story-${id}`); }
  for (const p of [0, 0.3, 0.6, 0.95]) { await ev((p) => window.CR.story(p, 600), p); await wait(1200); await snap(); await shot(`${String(n++).padStart(2, '0')}-story-run-${Math.round(p * 100)}`); }
  for (const id of ['mcp', 'impact', 'pilot', 'cta']) { await ev((id) => window.CR.scrollTo(id, 500), id); await wait(1200); await shot(`${String(n++).padStart(2, '0')}-story-${id}`); }
  // ── consoles ──
  for (const [route, name] of [['/partner', '20-partner'], ['/ops', '30-ops'], ['/insights', '40-insights']]) {
    await ev((r) => window.CR.go(r), route); await wait(1400); await scrollShots(name);
  }
  // ── app: the real journey ──
  await ev(() => window.CR.go('/app')); await ev(() => window.CR.reset()); await ev(() => window.CR.speed(0.5)); await wait(1500);
  const step = async (name, fn, settle = 900) => { if (fn) await ev(fn); await wait(settle); await snap(); await shot(name); };
  await step('50-app-01-onboarding');
  await step('51-app-02-home', () => window.CR.demo.onboard(), 1200);
  await step('52-app-03-restaurant', async () => { await window.CR.demo.openRestaurant('rr_102'); await window.CR.demo.addItem('rr_102_1', 2); });
  await step('53-app-04-captain-plan', async () => { const plan = await window.CR.demo.runCaptain(undefined, { typing: false }); window.__plan = plan; }, 1400);
  await step('53-app-04b-captain-why', () => window.CR.panel('why'), 700);
  await ev(() => window.CR.autoPanel(true));
  await step('54-app-05-pod-created', () => window.CR.demo.acceptPlan());
  await step('54-app-05b-pod-split', () => window.CR.demo.podJoinAll());
  await step('55-app-06-instamart', () => window.CR.demo.addInstamart());
  await step('56-app-07-checkout', () => window.CR.demo.checkout());
  await step('56-app-07b-paysheet', () => window.CR.demo.openPaySheet(), 900);
  await step('56-app-07c-placed', () => window.CR.demo.payWith('gpay://upi/'), 900);
  await step('56-app-07d-inspector', () => window.CR.panel('inspector'), 800);
  await ev(() => window.CR.autoPanel(true));
  await step('57-app-08-tracking-start', async () => { await window.CR.demo.startTracking(); await window.CR.ready(); }, 1500);
  await step('57-app-08b-tracking-mid', () => window.CR.demo.advanceRun(0.55), 1600);
  await step('57-app-08c-tracking-arrived', () => window.CR.demo.track('animate'), 1500);
  await step('58-app-09-shelf-otp', () => window.CR.demo.goShelf(), 1500);
  await step('58-app-09b-shelf-open', () => window.CR.demo.openShelf(), 1600);
  await step('59-app-10-weekend', () => window.CR.screen('weekend'), 1200);
  await step('59-app-10b-weekend-slots', async () => { document.querySelector('[data-demo="do-do_201"]').click(); await window.CR.idle(); }, 1200);
  await step('59-app-10c-weekend-booked', () => window.CR.demo.weekend(), 1200);
  const stats = await ev(() => ({ calls: window.CR.inspector.entries.filter((e) => e.method === 'tools/call').length, errors: window.CR.inspector.entries.filter((e) => e.status === 'error').length, plan: window.__plan }));
  console.log(`  app journey: ${stats.calls} MCP tool calls, ${stats.errors} errors · Run Captain ${stats.plan && stats.plan.restaurant} ₹${stats.plan && stats.plan.total}`);
  if (stats.errors) problems.push(`${w}x${h}: ${stats.errors} MCP errors in the journey`);
  for (const e of errors) problems.push(`${w}x${h}: ${e}`);
  await ctx.close();
}
await browser.close();
console.log(`\n${count} screenshots in ${path.relative(process.cwd(), OUT) || OUT} · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
if (problems.length) { console.log(`${problems.length} problem(s):`); for (const p of problems) console.log(`  ${p}`); process.exit(1); }
console.log('no console errors');
