// The studio track: a pinned, scroll-driven product film. A polished steel tiffin (one tier per run) sits in front
// of giant plaster letters, explodes into its three tiers with leader-line labels whose survey numbers count with
// the scroll, then floats inside a ring of run features on Swiggy orange. Drag to spin, hover or click a tier.

import { useEffect, useRef, useState } from 'react';
import { createStudio } from '../../three/studio/studio.js';
import { onScroll, trackProgress, scrollToEl, AUTOMATED } from '../fx.js';
import { Icon } from '../common.jsx';
import { SURVEY, H } from '../../lib/model.js';
import { glOK } from '../../lib/gl.js';
import { TourButton } from '../Tour.jsx';
import studioPosterUrl from '../../assets/posters/studio.webp';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const q8 = (k) => (SURVEY.q8_windows || []).find((x) => x.label.toLowerCase().includes(k)) || {};
// tier index (0 = bottom) -> run. Listed top to bottom in time order.
export const RUNS = [
  { tier: 2, id: 'run_snack', name: 'Snack Run', time: '6:00 PM', cut: '5:15 PM', pct: q8('snack').pct ?? 44.5, n: q8('snack').count ?? 77, line: 'order evening snacks', detail: 'Chaat, rolls, chai and Instamart munchies for the post-class slump.' },
  { tier: 1, id: 'run_dinner', name: 'Dinner Run', time: '8:30 PM', cut: '7:45 PM', pct: q8('dinner').pct ?? 86.1, n: q8('dinner').count ?? 149, line: 'order dinner', detail: 'Van leaves Mapusa 7:52, OTP shelf at the gate by 8:30.' },
  { tier: 0, id: 'run_midnight', name: 'Midnight Run', time: '11:45 PM', cut: '11:00 PM', pct: q8('midnight').pct ?? 74.0, n: q8('midnight').count ?? 128, line: 'order at midnight', detail: 'Biryani, maggi and desserts for deadline nights.' },
];

export function StudioTrack() {
  const track = useRef(null), canvas = useRef(null), stage = useRef(null), svg = useRef(null);
  const labelEls = useRef([]), lineEls = useRef([]), numEls = useRef([]), dotEls = useRef([]);
  const hero = useRef(null), explodeHead = useRef(null), ringCopy = useRef(null), hint = useRef(null);
  const [focus, setFocus] = useState(-1);
  const focusRef = useRef(-1); focusRef.current = focus;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let studio = null;
    if (!glOK()) { setFailed(true); return undefined; }
    try {
      studio = createStudio({
        canvas: canvas.current, lowPower: AUTOMATED,
        onTier: (tierIdx) => { const k = RUNS.findIndex((r) => r.tier === tierIdx); setFocus((f) => (f === k ? -1 : k)); if (trackProgress(track.current) < 0.3 || trackProgress(track.current) > 0.6) scrollToEl(document.getElementById('solution'), 0); },
        onFrame: ({ p, explode: e, ring, labels, hover, w }) => {
          const heroK = 1 - smooth(0.05, 0.15, p);
          if (hero.current) { hero.current.style.opacity = heroK.toFixed(3); hero.current.style.transform = `translateY(${(1 - heroK) * -40}px)`; hero.current.style.pointerEvents = heroK > 0.5 ? '' : 'none'; }
          if (hint.current) hint.current.style.opacity = (1 - smooth(0.02, 0.06, p)).toFixed(3);
          const eh = smooth(0.26, 0.34, p) * (1 - smooth(0.6, 0.66, p));
          if (explodeHead.current) { explodeHead.current.style.opacity = eh.toFixed(3); explodeHead.current.style.transform = `translateY(${(1 - eh) * 24}px)`; }
          const rk = smooth(0.76, 0.86, p);
          if (ringCopy.current) { ringCopy.current.style.opacity = rk.toFixed(3); ringCopy.current.style.transform = `translateY(${(1 - rk) * 30}px)`; ringCopy.current.style.pointerEvents = rk > 0.5 ? '' : 'none'; }
          const narrow = w < 820;
          RUNS.forEach((r, k) => {
            const el = labelEls.current[k], ln = lineEls.current[k], nm = numEls.current[k], dt = dotEls.current[k]; if (!el) return;
            const a = 0.45 + k * 0.12, vis = smooth(a, a + 0.25, e);
            const L = labels && labels[r.tier];
            el.style.opacity = vis.toFixed(3); el.style.pointerEvents = vis > 0.5 ? '' : 'none';
            const f = focusRef.current; el.classList.toggle('dim', f >= 0 && f !== k); el.classList.toggle('focus', f === k); el.classList.toggle('hover', hover === r.tier);
            if (nm) { const c = smooth(a, 0.98, e); nm.textContent = (Math.round(r.pct * 10 * c) / 10).toFixed(1); }
            if (!L || narrow) { if (ln) ln.setAttribute('opacity', '0'); if (dt) dt.setAttribute('opacity', '0'); if (narrow) el.style.transform = ''; return; }
            const lx = Math.max(L.x + 90, w * 0.6), ly = L.y;
            el.style.transform = `translate3d(${lx.toFixed(1)}px, ${(ly - 28).toFixed(1)}px, 0)`;
            const len = lx - 14 - L.x, drawn = len * smooth(a, a + 0.2, e);
            if (ln) { ln.setAttribute('x1', L.x.toFixed(1)); ln.setAttribute('y1', L.y.toFixed(1)); ln.setAttribute('x2', (L.x + drawn).toFixed(1)); ln.setAttribute('y2', ly.toFixed(1)); ln.setAttribute('opacity', vis.toFixed(3)); }
            if (dt) { dt.setAttribute('cx', L.x.toFixed(1)); dt.setAttribute('cy', L.y.toFixed(1)); dt.setAttribute('opacity', vis.toFixed(3)); }
          });
        },
      });
      window.__studio = studio;
    } catch (err) { console.warn('studio unavailable', err); setFailed(true); return undefined; }
    const off = onScroll(() => {
      const el = track.current; if (!el) return;
      const r = el.getBoundingClientRect(); const on = r.top < window.innerHeight && r.bottom > 0;
      studio.setActive(on); if (on) studio.setProgress(trackProgress(el));
    });
    return () => { off(); studio.dispose(); window.__studio = null; };
  }, []);

  return (
    <section className={`st-track ${failed ? 'no-gl' : ''}`} ref={track} id="hero">
      <span className="st-anchor" id="solution" style={{ top: '29%' }} />
      <div className="st-stage" ref={stage}>
        <canvas className="st-canvas" ref={canvas} data-cursor="Drag" aria-label="3D steel tiffin: drag to spin, click a tier" />
        <svg className="st-lines" ref={svg} aria-hidden="true">
          {RUNS.map((r, k) => <g><line ref={(e) => (lineEls.current[k] = e)} opacity="0" /><circle r="4.5" ref={(e) => (dotEls.current[k] = e)} opacity="0" /></g>)}
        </svg>

        <div className="st-hero" ref={hero}>
          <div className="st-hero-l">
            <div className="kicker"><span className="kdot" />Swiggy · Food for Thought 2.0 · Team Syntara, GIM Goa</div>
            <h1 className="st-h1">Three runs a day.<br />Every campus in range.</h1>
          </div>
          <div className="st-hero-r">
            <p>Remote campuses sit outside every on-demand radius. <b>Swiggy CampusRun</b> batches a campus's orders into three scheduled runs, with a flat ₹15 run fee.</p>
            <div className="st-cta">
              <a className="btn btn-ink magnetic" href="#/app" data-demo="cta-app">Open the prototype <Icon name="arrow-right" size={17} /></a>
              <TourButton variant="hero" />
            </div>
          </div>
        </div>
        <div className="st-runs" ref={hint}>
          {RUNS.map((r, k) => <button className="st-run" onClick={() => { setFocus(k); scrollToEl(document.getElementById('solution'), 0); }}><b>{r.time}</b><span>{r.name}</span></button>)}
          <span className="st-scroll"><i />Scroll · drag the tiffin</span>
        </div>

        <div className="st-explode-h" ref={explodeHead}>
          <div className="kicker">The solution · one tiffin, three runs</div>
          <h2>Built around when students<br />actually eat.</h2>
          <p>Q8 of our survey: when do you order? <b>{H.dinner_or_midnight_pct}%</b> pick dinner or midnight, so demand is predictable enough to batch. Click a tier.</p>
        </div>
        {RUNS.map((r, k) => (
          <div className="st-label" ref={(e) => (labelEls.current[k] = e)} style={{ opacity: 0, '--k': 2 - k }} onClick={() => setFocus((f) => (f === k ? -1 : k))} data-cursor="Details">
            <div className="sl-top"><span className="sl-time">{r.time}</span><span className="sl-name">{r.name}</span></div>
            <div className="sl-num"><b ref={(e) => (numEls.current[k] = e)}>0.0</b><i>%</i></div>
            <small>of {SURVEY.n} students {r.line} ({r.n})</small>
            <div className="sl-more"><span><Icon name="timer" size={13} /> Order by {r.cut}</span><span><Icon name="lock" size={13} /> OTP shelf {r.time}</span><p>{r.detail}</p></div>
          </div>
        ))}

        <div className="st-ring-copy" ref={ringCopy}>
          <div className="kicker light">Everything rides in one van</div>
          <h2>One flat ₹15<br />run fee.</h2>
          <a className="btn btn-white magnetic" href="#features" onClick={(e) => { e.preventDefault(); scrollToEl(document.getElementById('features'), 60); }}>See what's inside <Icon name="arrow-down" size={16} /></a>
        </div>
        {failed && <div className="st-still" style={{ backgroundImage: `url(${studioPosterUrl})` }} role="img" aria-label="A three-tier steel tiffin in front of the words CAMPUS RUN" />}
      </div>
    </section>
  );
}
