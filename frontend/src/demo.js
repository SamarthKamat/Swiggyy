// window.CR: the scripted-demo API used for the walkthrough video and QA (Playwright).
// Every method returns a Promise that resolves when the UI has settled after that step.
import { appStore, runStore, ui, SCREENS, setScreen } from './state.js';
import { mcp, inspector, mcpState, setMode } from './mcp/index.js';
import * as A from './app/actions.js';
import { clock } from './lib/clock.js';
import { sleep, frames } from './lib/sleep.js';
import { JUMP } from './ui/AppPage.jsx';
import { worldReady, worldStarted } from './ui/WorldHost.jsx';
import { tour, startTour, pause, resume, skip, stop, mute } from './tour/engine.js';

const ROUTES = ['/', '/app', '/partner', '/ops', '/insights'];
const withTimeout = (p, ms) => Promise.race([p, sleep(ms)]);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** resolves when no MCP request is in flight (checked over two consecutive frames) */
async function idle(timeout = 15000) {
  const t0 = performance.now();
  for (;;) {
    const pending = inspector.get().entries.some((e) => e.status === 'pending');
    if (!pending) { await frames(2); if (!inspector.get().entries.some((e) => e.status === 'pending')) return true; }
    if (performance.now() - t0 > timeout) return false;
    await sleep(50);
  }
}
async function ready() {
  if (document.fonts && document.fonts.ready) await withTimeout(document.fonts.ready, 4000);
  await frames(2);
  const r = ui.get().route; const s = appStore.get().screen;
  const uses3d = r === '/' || (r === '/app' && (ui.get().panel === '3d' || s === 'tracking' || s === 'shelf'));
  if (uses3d && worldStarted()) await withTimeout(worldReady(), 10000);
  await frames(2);
  return true;
}
/** deterministic smooth scroll (rAF tween), resolves when it lands */
function scrollToY(y, ms = 1200) {
  const from = window.scrollY; const to = Math.max(0, Math.min(y, document.documentElement.scrollHeight - window.innerHeight));
  if (ms <= 0 || Math.abs(to - from) < 2) { window.scrollTo(0, to); return frames(2); }
  return new Promise((res) => {
    const t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); window.scrollTo(0, from + (to - from) * easeInOut(k)); if (k < 1) requestAnimationFrame(step); else frames(2).then(res); };
    requestAnimationFrame(step);
  });
}
const absTop = (el) => el.getBoundingClientRect().top + window.scrollY;

export function installCR() {
  const CR = {
    version: '1.0.0',
    routes: ROUTES,
    screens: SCREENS.map((s) => s.id),
    clock,
    get route() { return ui.get().route; },
    get state() { return appStore.get(); },
    get run() { return runStore.get(); },
    get world() { return window.__world || null; },
    /** navigate to a route ('/', '/app', '/partner', '/ops', '/insights'), resolves when rendered (and the 3D world has drawn) */
    async go(route = '/') { const r = route.replace(/^#/, ''); if (location.hash !== `#${r}`) location.hash = `#${r}`; await frames(3); return ready(); },
    ready,
    idle,
    /** back to the initial state (screen 1, clock 19:31:40 IST, seeded data, empty Inspector) */
    async reset() { A.resetAll(); await frames(2); return true; },
    /** jump the phone to a screen id (prepares the data that screen needs) */
    async screen(id) { if (ui.get().route !== '/app') await CR.go('/app'); if (JUMP[id]) await JUMP[id](); else setScreen(id); await idle(); await sleep(450); return appStore.get().screen; },
    /** context panel on #/app: '3d' | 'inspector' | 'why' (turns the auto panel off) */
    panel(name) { ui.set({ panel: name, autoPanel: false }); return frames(2); },
    autoPanel(on = true) { ui.set({ autoPanel: !!on }); },
    /** microsite: smooth-scroll to a section id (hero, problem, insight, solution, story, mcp, impact, pilot, cta) */
    async scrollTo(id, ms = 1200) { const el = document.getElementById(id); if (!el) return false; await scrollToY(absTop(el) - (id === 'hero' ? 0 : 64), ms); return true; },
    /** microsite: scroll the pinned story to progress p (0..1) */
    async story(p, ms = 1500) { const el = document.getElementById('story'); if (!el) return false; await scrollToY(absTop(el) + Math.max(0, Math.min(1, p)) * (el.offsetHeight - window.innerHeight), ms); return true; },
    /** home: scroll the pinned 3D tiffin studio (#hero) to progress p (0..1): 0 hero, ~0.45 exploded tiers, ~0.8 ring */
    async hero(p, ms = 1500) { const el = document.getElementById('hero'); if (!el) return false; await scrollToY(absTop(el) + Math.max(0, Math.min(1, p)) * (el.offsetHeight - window.innerHeight), ms); return true; },
    scrollY: (y, ms) => scrollToY(y, ms),
    /** the narrated guided demo: CR.tour.start() (from a click, for sound), pause/resume/skip/stop/mute, CR.tour.state */
    tour: { start: (o) => startTour(o), pause, resume, skip, stop, mute, get state() { return tour.get(); } },
    /** MCP latency multiplier (1 = realistic; 0.5 = twice as fast) */
    speed(k = 1) { mcpState.set({ speed: k }); },
    mcp: {
      call: (server, tool, args) => mcp.call(server, tool, args),
      list: (server) => mcp.list(server),
      get mode() { return mcpState.get().mode; },
      /** 'flask' when the Flask backend answers MCP calls, 'browser' when the simulation runs in the page */
      get backend() { return mcpState.get().backend; },
      /** answers where the Flask and browser simulations differed (recorded when window.__CR_PARITY__ is set) */
      get parity() { return mcp.parity.slice(); },
      setMode,
    },
    inspector: {
      get entries() { return inspector.get().entries; },
      get counts() { return inspector.get().counts; },
      clear: () => mcp.clearLog(),
    },
    demo: {
      onboard: async () => { await CR.screen('onboarding'); await A.onboard(); await idle(); },
      openRestaurant: async (id = 'rr_102') => { await A.openRestaurant(id); await idle(); },
      addItem: async (itemId = 'rr_102_1', qty = 1) => { await A.addItem(itemId, qty); await idle(); },
      runCaptain: async (prompt = A.DEFAULT_PROMPT, opts = {}) => { if (appStore.get().screen !== 'captain') setScreen('captain'); await sleep(400); const plan = await A.runCaptain(prompt, { typing: true, ...opts }); await idle(); return plan && { restaurant: plan.restaurant.name, food: plan.food, gst: plan.gst, runFee: plan.runFee, total: plan.total, split: plan.split.map((s) => ({ name: s.name, amount: s.amount })) }; },
      toggleAddOn: async () => { A.toggleAddOn(); await frames(2); },
      acceptPlan: async () => { await A.acceptPlan(); await idle(); },
      podJoinAll: async () => { await A.podInviteAndJoin(); await idle(); },
      addInstamart: async () => { await A.addInstamart(); await idle(); },
      checkout: async () => { await A.checkout(); await idle(); },
      openPaySheet: async () => { await A.openPaySheet(); await idle(); },
      payWith: async (intentApp = 'gpay://upi/') => { await A.payWith(intentApp); await idle(); },
      pay: async () => { await A.pay(); await idle(); },
      startTracking: async () => { await A.startTracking(); await idle(); },
      advanceRun: async (p) => { await A.track(p); await frames(2); },
      track: async (target = 'animate') => { await A.track(target); await idle(); },
      goShelf: async () => { await A.goShelf(); await idle(); },
      openShelf: async () => { await A.openShelf(); await idle(); },
      weekend: async () => { await A.weekendBook(); await idle(); },
      /** the whole journey, screen by screen, with the pauses a viewer needs */
      async all(pause = 1200) {
        const d = CR.demo;
        await CR.reset(); await d.onboard(); await sleep(pause);
        await d.openRestaurant('rr_102'); await sleep(pause / 2); await d.addItem('rr_102_1', 2); await sleep(pause);
        await d.runCaptain(); await sleep(pause * 2); await d.acceptPlan(); await sleep(pause);
        await d.podJoinAll(); await sleep(pause); await d.addInstamart(); await sleep(pause);
        await d.checkout(); await sleep(pause); await d.pay(); await sleep(pause);
        await d.startTracking(); await sleep(pause); await d.track('animate'); await sleep(pause);
        await d.openShelf(); await sleep(pause); await d.weekend(); await sleep(pause);
        return { screen: appStore.get().screen, calls: inspector.get().entries.filter((e) => e.method === 'tools/call').length, errors: inspector.get().entries.filter((e) => e.status === 'error').length };
      },
    },
  };
  window.CR = CR;
  return CR;
}
