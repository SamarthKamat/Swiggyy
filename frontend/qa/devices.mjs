// npm run qa:devices: opens the site the way judges might (laptops, a phone, a tablet, a browser with WebGL blocked,
// a slow CPU) and fails on console errors, sideways overflow, a missing app screen or a missing 3D fallback.
//   node qa/devices.mjs [--url http://127.0.0.1:5173/]   (default: dist/ from disk)
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require(process.env.PLAYWRIGHT_PATH || '/opt/node-tools/node_modules/playwright'); }
const argv = process.argv.slice(2);
const at = argv.indexOf('--url');   // e.g. --url http://127.0.0.1:5173/ to test the Flask backend (default: dist/ from disk)
const URL0 = (at >= 0 ? argv[at + 1] : pathToFileURL(path.join(ROOT, 'dist/index.html')).href).replace(/#.*$/, '');
const IGNORE = /GPU stall due to ReadPixels|GL Driver Message|Automatic fallback to software WebGL/i;
const GL = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const PROFILES = [
  { name: 'laptop 1366x768', ctx: { viewport: { width: 1366, height: 768 } }, args: GL },
  { name: 'laptop 1280x720', ctx: { viewport: { width: 1280, height: 720 } }, args: GL },
  { name: 'tablet 1024x768', ctx: { viewport: { width: 1024, height: 768 }, hasTouch: true }, args: GL },
  { name: 'phone (Pixel 7)', ctx: () => ({ ...pw.devices['Pixel 7'] }), args: GL },
  { name: 'no WebGL 1366x768', ctx: { viewport: { width: 1366, height: 768 } }, args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'], nogl: true },
  { name: 'slow CPU 4x', ctx: { viewport: { width: 1366, height: 768 } }, args: GL, cpu: 4 },
];
let failed = 0;
for (const p of PROFILES) {
  const browser = await pw.chromium.launch({ args: p.args });
  const ctx = await browser.newContext({ ...(typeof p.ctx === 'function' ? p.ctx() : p.ctx), deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !IGNORE.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  if (p.cpu) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu }); }
  const t0 = Date.now(); const issues = [];
  await page.goto(URL0 + '#/', { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => window.CR, null, { timeout: 60000 });
  await page.evaluate(() => Promise.race([window.CR.ready(), new Promise((r) => setTimeout(r, 45000))]));
  const ready = Date.now() - t0;
  for (const r of ['/', '/app', '/partner', '/ops', '/insights']) {
    await page.evaluate((r) => window.CR.go(r), r); await page.waitForTimeout(900);
    const m = await page.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, phone: !!document.querySelector('.phone .ph-screen'), stills: document.querySelectorAll('.geo-still, .st-still').length }));
    if (m.over > 1) issues.push(`${r} overflows sideways by ${m.over}px`);
    if (r === '/app' && !m.phone) issues.push('the app screen did not render');
    if (p.nogl && (r === '/' || r === '/app') && !m.stills) issues.push(`${r} has no 3D fallback still`);
  }
  await page.evaluate(() => window.CR.screen('tracking')); await page.waitForTimeout(600);
  if (!(await page.evaluate(() => !!document.querySelector('[data-screen="tracking"]')))) issues.push('tracking screen missing');
  issues.push(...errors.map((e) => 'console: ' + e.slice(0, 160)));
  console.log(`${issues.length ? 'FAIL' : 'ok  '} ${p.name.padEnd(20)} ready in ${(ready / 1000).toFixed(1)} s${issues.length ? '\n     ' + issues.join('\n     ') : ''}`);
  if (issues.length) failed++;
  await browser.close();
}
process.exit(failed ? 1 : 0);
