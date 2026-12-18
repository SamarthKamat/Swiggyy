// App-wide UI state. The prototype's source of truth for screens; data comes back from MCP calls.
import { createStore } from './lib/store.js';
export const SCREENS = [
  { id: 'onboarding', label: 'Onboard', n: 1 },
  { id: 'home', label: 'Tonight\'s runs', n: 2 },
  { id: 'restaurant', label: 'Run Menu', n: 3 },
  { id: 'captain', label: 'Run Captain AI', n: 4 },
  { id: 'pod', label: 'Wing Pod', n: 5 },
  { id: 'instamart', label: 'Instamart add-ons', n: 6 },
  { id: 'checkout', label: 'Checkout & UPI', n: 7 },
  { id: 'tracking', label: 'Live run', n: 8 },
  { id: 'shelf', label: 'OTP Drop Shelf', n: 9 },
  { id: 'weekend', label: 'Weekend Out', n: 10 },
];
export const initialApp = () => ({
  screen: 'onboarding', prevScreen: null, dir: 1,
  onboard: { step: 0, verified: false, located: false, inRange: false },
  slots: [], slotId: 'run_dinner', addresses: [],
  restaurants: [], restaurantsLoading: true, restaurantId: 'rr_102', menu: null, menuLoading: false,
  cart: null, cartBusy: false,
  captain: { input: '', messages: [], status: 'idle', steps: [], plan: null },
  pod: null, podLines: null,
  im: { goTo: [], results: [], cart: null, query: '' },
  checkout: { coupon: null, coupons: [], payState: 'idle', order: null, sheet: false, paymentOptions: null, imOrder: null },
  run: { progress: 0, stage: 'CUTOFF', tracking: null },
  shelf: { cubby: null, entered: '', state: 'locked', collectedIn: null },
  weekend: { results: [], selected: null, days: [], slot: null, booking: null, events: [], step: 'search' },
  toast: null,
});
export const appStore = createStore(initialApp());
export const ui = createStore({ route: '/', panel: '3d', autoPanel: true, scrollP: 0, section: 'hero' });
/** high-frequency run progress lives in its own store so the 60 fps tween re-renders only the tracking views */
export const runStore = createStore({ progress: 0, stage: 'CUTOFF' });
/** which context-panel tab best explains each screen (used while ui.autoPanel is on) */
export const SCREEN_PANEL = { onboarding: '3d', home: '3d', restaurant: 'inspector', captain: 'inspector', pod: 'why', instamart: 'inspector', checkout: 'inspector', tracking: 'why', shelf: 'why', weekend: 'inspector' };
export const patchApp = (fn) => appStore.set((s) => ({ ...s, ...fn(s) }));
export function setScreen(screen) {
  const s = appStore.get(); if (s.screen === screen) return;
  const order = SCREENS.findIndex((x) => x.id === screen) - SCREENS.findIndex((x) => x.id === s.screen);
  appStore.set({ ...s, prevScreen: s.screen, screen, dir: order >= 0 ? 1 : -1 });
  if (ui.get().autoPanel && SCREEN_PANEL[screen]) ui.set({ panel: SCREEN_PANEL[screen] });
}
let toastSeq = 0;
export function toast(text, kind = 'ok', ms = 2400) {
  const id = ++toastSeq; patchApp(() => ({ toast: { id, text, kind } }));
  setTimeout(() => { if (appStore.get().toast && appStore.get().toast.id === id) patchApp(() => ({ toast: null })); }, ms);
}
