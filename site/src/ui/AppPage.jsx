// #/app: the student app prototype in a phone frame, the journey rail and the context panel (3D · Inspector · Why).
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { useStore, useTicker } from '../lib/store.js';
import { appStore, ui, SCREENS, setScreen, runStore } from '../state.js';
import { mcpState } from '../mcp/index.js';
import * as A from '../app/actions.js';
import { clock } from '../lib/clock.js';
import { Icon, Mark } from './common.jsx';
import { WorldHost } from './WorldHost.jsx';
import { Inspector } from './Inspector.jsx';
import { WHY } from './why.js';
import { Onboarding } from './screens/Onboarding.jsx';
import { Home } from './screens/Home.jsx';
import { Restaurant } from './screens/Restaurant.jsx';
import { Captain } from './screens/Captain.jsx';
import { Pod } from './screens/Pod.jsx';
import { Instamart } from './screens/Instamart.jsx';
import { Checkout } from './screens/Checkout.jsx';
import { Tracking } from './screens/Tracking.jsx';
import { Shelf } from './screens/Shelf.jsx';
import { Weekend } from './screens/Weekend.jsx';

const VIEWS = { onboarding: Onboarding, home: Home, restaurant: Restaurant, captain: Captain, pod: Pod, instamart: Instamart, checkout: Checkout, tracking: Tracking, shelf: Shelf, weekend: Weekend };
const PHONE_WORLD = new Set(['tracking', 'shelf']);
export const JUMP = {
  onboarding: () => setScreen('onboarding'),
  home: async () => { if (!appStore.get().restaurants.length) await A.finishOnboarding(); else setScreen('home'); },
  restaurant: () => A.openRestaurant(appStore.get().restaurantId || 'rr_102'),
  captain: () => setScreen('captain'),
  pod: async () => { if (appStore.get().pod) setScreen('pod'); else await A.podInviteAndJoin(); },
  instamart: () => A.loadInstamart(),
  checkout: () => A.goCheckout(),
  tracking: () => A.startTracking(),
  shelf: () => A.goShelf(),
  weekend: () => A.loadWeekend(),
};
function StatusBar({ dark }) {
  useTicker(1000);
  return (
    <div class={`ph-status ${dark ? 'dark' : ''}`}>
      <span class="num">{clock.fmtShort()}</span>
      <span class="ph-island" />
      <span class="ph-sys"><Icon name="signal" size={15} stroke={2.4} /><Icon name="wifi" size={15} stroke={2.4} /><Icon name="battery-full" size={18} stroke={2} /></span>
    </div>
  );
}
const NARROW = '(max-width: 760px)';
const isNarrow = () => typeof matchMedia !== 'undefined' && matchMedia(NARROW).matches;
/** phone-frame scale on desktop; on a real phone (narrow screens) the app fills the screen instead (scale 0 = no frame) */
function usePhoneScale() {
  const calc = () => (typeof window === 'undefined' ? 1 : isNarrow() ? 0 : Math.min(1, Math.max(0.6, (window.innerHeight - 64 - 40) / 872)));
  const [s, setS] = useState(calc());
  useEffect(() => { const f = () => setS(calc()); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return s;
}
/** keep the current step of the journey strip in view (narrow screens, where the journey is a horizontal strip) */
function useStripFollow(screen) {
  useEffect(() => {
    if (!isNarrow()) return;
    const ol = document.querySelector('.journey ol'), li = ol && ol.querySelector('li.on'); if (!li) return;
    const x = li.offsetLeft - (ol.clientWidth - li.offsetWidth) / 2;
    ol.scrollTo({ left: Math.max(0, x), behavior: 'smooth' });
  }, [screen]);
}
function WhyPanel({ screen }) {
  const w = WHY[screen]; const idx = SCREENS.findIndex((x) => x.id === screen);
  return (
    <div class="why" data-demo="why">
      <div class="why-n mono">Screen {idx + 1} of 10 · {SCREENS[idx].label}</div>
      <div class="why-stat"><b class="num">{w.stat}</b><span>{w.label}</span></div>
      <ul>{w.points.map((p) => <li>{p}</li>)}</ul>
      <div class="why-tools"><small>Swiggy MCP tools on this screen</small>{w.tools.map((t) => <span class="mono" style={{ '--c': t.startsWith('food') ? '#FF5200' : t.startsWith('im') ? '#B4179A' : t.startsWith('dineout') ? '#E89B0C' : t.startsWith('scenes') ? '#5B4BF5' : '#7C5CFF' }}>{t}</span>)}</div>
      <div class="why-src">Source: Team Syntara survey of {173} GIM students, 26–27 Nov 2026 · unit economics from the CampusRun model</div>
    </div>
  );
}
function Panel3D() {
  const run = useStore(runStore);
  return (
    <div class="p3d">
      <WorldHost mode={run.progress > 0.02 && run.progress < 1 ? 'track' : 'overview'} class="panel-world" />
      <div class="p3d-cap glass-dark"><b>Live 3D · Mapusa Run Hub → GIM</b><small>≈30 km · one EV van · 6:00, 8:30 and 11:45 PM runs</small></div>
      <div class="p3d-legend glass-dark"><span><i style={{ background: '#FF5200' }} />Run Hub &amp; route</span><span><i style={{ background: '#3DDC97' }} />GIM campus</span><span><i style={{ background: '#FFB27A' }} />OTP shelf</span></div>
    </div>
  );
}
export function AppPage() {
  const screen = useStore(appStore, (s) => s.screen);
  const dir = useStore(appStore, (s) => s.dir);
  const t = useStore(appStore, (s) => s.toast);
  const panel = useStore(ui, (s) => s.panel);
  const mode = useStore(mcpState, (s) => s.mode);
  const scale = usePhoneScale();
  const bare = scale === 0;
  useStripFollow(screen);
  const View = VIEWS[screen];
  const idx = SCREENS.findIndex((x) => x.id === screen);
  const darkStatus = ['onboarding', 'captain', 'tracking', 'shelf'].includes(screen);
  return (
    <div class={`app-page ${bare ? 'bare' : ''}`}>
      <aside class="journey">
        <div class="j-title"><small>Core user journey</small><b>One Dinner Run, end to end</b></div>
        <ol>
          {SCREENS.map((s, i) => (
            <li class={`${s.id === screen ? 'on' : ''} ${i < idx ? 'past' : ''}`}>
              <button data-demo={`jump-${s.id}`} onClick={() => JUMP[s.id]()}><span class="j-n num">{s.n}</span><span>{s.label}</span></button>
            </li>
          ))}
        </ol>
        <div class="j-foot">
          <div class="j-mode"><span class={`dot ${mode}`} />{mode === 'live' ? 'Live Swiggy MCP (read-only, orders dry-run)' : 'Simulated Swiggy MCP · fictional data'}</div>
          <button class="btn sm ghost" data-demo="reset" onClick={() => { A.resetAll(); }}><Icon name="rotate-ccw" size={14} /> Reset demo</button>
        </div>
      </aside>
      <main class="phone-col" style={bare ? undefined : { '--pw': `${412 * scale}px` }}>
        {!bare && <button class="ph-nav prev" data-demo="prev" aria-label="Previous screen" disabled={idx <= 0} onClick={() => JUMP[SCREENS[idx - 1].id]()}><Icon name="chevron-left" size={22} /></button>}
        {!bare && <button class="ph-nav next" data-demo="next" aria-label="Next screen" disabled={idx >= SCREENS.length - 1} onClick={() => JUMP[SCREENS[idx + 1].id]()}><Icon name="chevron-right" size={22} /></button>}
        <div class="phone-sizer" style={bare ? undefined : { width: 412 * scale, height: 872 * scale }}>
          <div class={`phone ${bare ? 'bare' : ''}`} style={bare ? undefined : { transform: `scale(${scale})` }}>
            <div class="ph-screen">
              <StatusBar dark={darkStatus} />
              <div class={`ph-content ${dir > 0 ? 'fwd' : 'back'}`} key={screen} data-screen={screen}><View /></div>
              {t && <div class={`ph-toast ${t.kind}`} key={t.id}><Icon name={t.kind === 'error' ? 'triangle-alert' : t.kind === 'info' ? 'info' : 'circle-check'} size={16} />{t.text}</div>}
              <div class="ph-indicator" />
            </div>
            <span class="ph-btn a" /><span class="ph-btn b" /><span class="ph-btn c" />
          </div>
        </div>
      </main>
      <section class="ctx">
        <div class="ctx-tabs">
          {[['3d', 'Live 3D', 'mountain'], ['inspector', 'MCP Inspector', 'square-terminal'], ['why', 'Why this screen', 'info']].map(([k, l, ic]) => (
            <button class={panel === k ? 'on' : ''} data-demo={`panel-${k}`} onClick={() => ui.set({ panel: k, autoPanel: false })}><Icon name={ic} size={15} />{l}</button>
          ))}
          <label class="ctx-auto"><input type="checkbox" checked={useStore(ui, (s) => s.autoPanel)} onChange={(e) => ui.set({ autoPanel: e.currentTarget.checked })} /> auto</label>
        </div>
        <div class="ctx-body">
          {panel === '3d' && (PHONE_WORLD.has(screen) ? <div class="p3d-moved"><Icon name="smartphone" size={28} /><b>The 3D run is live inside the phone</b><small>Tracking and the shelf use the same scene.</small></div> : <Panel3D />)}
          {panel === 'inspector' && <Inspector />}
          {panel === 'why' && <WhyPanel screen={screen} />}
        </div>
      </section>
    </div>
  );
}
