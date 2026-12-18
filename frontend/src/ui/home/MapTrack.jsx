// The real-world run: a pinned, scroll-driven flight over North Goa (Sentinel-2 imagery on real elevation) along the
// real 30.2 km road route from the Mapusa Run Hub to the GIM gate. Switch to Google Maps (embedded directions) or,
// with your own Maps API key, Google Photorealistic 3D Tiles. "Explore" hands the camera to you.

import { useEffect, useRef, useState } from 'react';
import { onScroll, trackProgress } from '../fx.js';
import { Icon, Kicker } from '../common.jsx';
import { ensureWorld } from '../WorldHost.jsx';
import { GEO, ROUTE_KM } from '../../three/geo/terrain.js';
import { googleKey, GoogleKeyDialog, gmapsDirUrl, gmapsEmbedUrl } from './google.jsx';
import { glOK } from '../../lib/gl.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const P = GEO.places;
export const STORY_STEPS = [
  { at: 0.0, time: '7:45 PM', title: 'Cut-off locks the Dinner Run', body: 'North Goa from the Arabian Sea. Orders close 45 minutes before the run, the manifest locks, and Run-Ready kitchens in Mapusa start packing.', icon: 'timer' },
  { at: 0.13, time: '7:50 PM', title: 'Mapusa Run Hub', body: 'Riders bring sealed pod bags from nearby kitchens to one hub bay. Each bag is QR-scanned into a 68°C hot-box beside the Instamart add-ons.', icon: 'boxes' },
  { at: 0.27, time: 'The gap', title: 'GIM is outside every on-demand radius', body: `Restaurants deliver within a few km. GIM is ${(Math.hypot((P.gim.lng - P.hub.lng) * 107.2, (P.gim.lat - P.hub.lat) * 110.6)).toFixed(0)} km away as the crow flies, ${ROUTE_KM.toFixed(1)} km by road. That is why 80.3% of students failed or gave up.`, icon: 'map-pin' },
  { at: 0.42, time: '7:52 PM', title: 'One EV van, the real road', body: 'Duler Ground Road, SH1 and the Mapusa–Bicholim road. A dedicated night run with no stops is planned at about 35 min; Google Maps shows up to ~55 min in daytime traffic, and the hot-boxes hold food at 68°C either way. One van replaces dozens of 60 km rider round trips. ₹550 a run, all in.', icon: 'truck' },
  { at: 0.66, time: '8:10 PM', title: 'Bicholim bypass to NH748AA', body: 'Live location and hot-box temperature come back through track_food_order, so every student in the pod sees the van move.', icon: 'thermometer' },
  { at: 0.88, time: '8:27 PM', title: 'GIM gate → OTP Drop Shelf', body: 'The van unloads into insulated cubbies at the gate by 8:30. Students tap their OTP and collect in under 3 minutes, not 16.', icon: 'lock' },
];
const fmtClock = (mins) => { const m = Math.round(mins); const hh = Math.floor(m / 60), mm = m % 60; return `${hh > 12 ? hh - 12 : hh}:${String(mm).padStart(2, '0')} PM`; };

export function MapTrack() {
  const track = useRef(null), host = useRef(null), bar = useRef(null), clock = useRef(null), km = useRef(null), temp = useRef(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState('terrain');
  const [explore, setExplore] = useState(false);
  const [keyDlg, setKeyDlg] = useState(false);
  const [g3d, setG3d] = useState({ state: 'off', msg: '' });
  const stepRef = useRef(0);

  useEffect(() => {
    const w = ensureWorld(); let attached = false;
    const off = onScroll(() => {
      const el = track.current; if (!el) return;
      const r = el.getBoundingClientRect(); const on = r.top < window.innerHeight * 1.1 && r.bottom > -window.innerHeight * 0.1;
      if (on && !attached) { w.attach(host.current); w.setMode('story'); attached = true; }
      w.setActive(on);
      if (!on) return;
      const p = trackProgress(el); w.setStory(p);
      const i = STORY_STEPS.reduce((a, s, k) => (p >= s.at - 0.01 ? k : a), 0);
      if (i !== stepRef.current) { stepRef.current = i; setStep(i); }
      const runF = smooth(0.42, 0.9, p);
      if (bar.current) bar.current.style.transform = `scaleX(${p.toFixed(4)})`;
      if (clock.current) clock.current.textContent = p < 0.42 ? fmtClock(19 * 60 + 45 + smooth(0, 0.42, p) * 7) : fmtClock(19 * 60 + 52 + 35 * runF);
      if (km.current) km.current.textContent = (ROUTE_KM * runF).toFixed(1);
      if (temp.current) temp.current.textContent = (68 - runF * 1.4).toFixed(1);
    });
    return () => { off(); if (w.root.parentNode === host.current) w.detach(); w.setExplore && w.setExplore(false); };
  }, []);
  useEffect(() => { ensureWorld().setExplore(explore); }, [explore]);

  async function pickView(v) {
    if (v === 'g3d') {
      const key = googleKey();
      if (!key) { setKeyDlg(true); return; }
      setView('g3d'); setG3d({ state: 'loading', msg: 'Connecting to Google Map Tiles…' });
      try { await ensureWorld().setGoogle(key); setG3d({ state: 'on', msg: '' }); }
      catch (e) { setG3d({ state: 'error', msg: String(e && e.message || e) }); ensureWorld().setGoogle(null); setView('terrain'); }
      return;
    }
    if (view === 'g3d') ensureWorld().setGoogle(null);
    setView(v); setG3d({ state: 'off', msg: '' });
  }

  const s = STORY_STEPS[step];
  return (
    <section className="mp-track" ref={track} id="story">
      <div className="mp-stage">
        <div className="mp-host" ref={host} data-lenis-prevent={explore ? '' : undefined} data-cursor={explore ? 'Orbit' : undefined} />
        {view === 'gmaps' && <iframe className="mp-gmaps" title="Google Maps: Mapusa to Goa Institute of Management" src={gmapsEmbedUrl()} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen />}
        <div className="mp-vignette" />
        <div className="mp-card" data-geo-block>
          <Kicker className="light" text="How a Dinner Run works · real map" />
          <div className="mp-rail">{STORY_STEPS.map((_, k) => <i className={k <= step ? 'on' : ''} />)}</div>
          <div className="mp-step" key={step}>
            <div className="mp-time">{s.time}</div>
            <h3><Icon name={s.icon} size={20} /> {s.title}</h3>
            <p>{s.body}</p>
          </div>
        </div>
        <div className="mp-tools" data-geo-block>
          <div className="seg" role="tablist" aria-label="Map source">
            {[['terrain', 'Real terrain 3D', '3D terrain'], ['gmaps', 'Google Maps', 'Maps'], ['g3d', 'Google 3D', 'Google 3D']].map(([k, l, sh]) => <button role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => pickView(k)} data-demo={`map-${k}`} aria-label={l}><span className="lg">{l}</span><span className="sh" aria-hidden="true">{sh}</span></button>)}
          </div>
          <button className={`chip-btn ${explore ? 'on' : ''}`} onClick={() => setExplore(!explore)} disabled={view === 'gmaps' || !glOK()} title={glOK() ? (explore ? 'Back to story' : 'Explore freely') : 'Needs WebGL'} aria-label={explore ? 'Back to story' : 'Explore freely'} data-demo="map-explore"><Icon name={explore ? 'x' : 'move-3d'} size={15} /><span className="cb-t">{explore ? 'Back to story' : 'Explore freely'}</span></button>
          <a className="chip-btn" href={gmapsDirUrl()} target="_blank" rel="noopener" title="Open in Google Maps" aria-label="Open in Google Maps"><Icon name="external-link" size={15} /><span className="cb-t">Open in Google Maps</span></a>
          {g3d.state !== 'off' && <div className={`mp-g3d ${g3d.state}`}>{g3d.state === 'loading' ? g3d.msg : g3d.state === 'error' ? `Google 3D Tiles unavailable: ${g3d.msg}` : 'Google Photorealistic 3D Tiles · your key'}</div>}
        </div>
        <div className="mp-hud" data-geo-block>
          <div><small>Clock</small><b ref={clock}>7:45 PM</b></div>
          <div><small>Van on the road</small><b><span ref={km}>0.0</span> / {ROUTE_KM.toFixed(1)} km</b></div>
          <div><small>Hot-box</small><b><span ref={temp}>68.0</span>°C</b></div>
          <div className="mp-prog"><i ref={bar} /></div>
        </div>
        {explore && <div className="mp-explore-hint">Drag to orbit · right-drag to pan · scroll to zoom</div>}
      </div>
      {keyDlg && <GoogleKeyDialog onClose={(saved) => { setKeyDlg(false); if (saved) pickView('g3d'); }} />}
    </section>
  );
}
