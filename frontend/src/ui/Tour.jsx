// Guided demo UI: the start buttons, the caption bar with its controls, the demo cursor and a click shield that
// keeps stray clicks from steering the app while the demo drives it. On the prototype page (wide screens) the bar
// docks into the journey rail as a presenter panel with the chapter list.

import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store.js';
import { ui } from '../state.js';
import { Icon } from './common.jsx';
import { tour, CHAPTERS, TOTAL_S, startTour, toggle, skip, mute, stop, closeTour } from '../tour/engine.js';

const mins = Math.max(1, Math.round(TOTAL_S / 60));
export const TOUR_LEN = `${mins} min`;

export function TourButton({ variant = 'nav' }) {
  const state = useStore(tour, (s) => s.state);
  const busy = state === 'loading' || state === 'playing' || state === 'paused';
  if (variant === 'hero') {
    return <button className="btn btn-ghost magnetic tour-start" data-demo="cta-tour" onClick={() => startTour()} disabled={busy}><Icon name="play" size={15} /> Guided demo · {TOUR_LEN}</button>;
  }
  return <button className="btn sm tour-nav" data-demo="nav-tour" onClick={() => startTour()} disabled={busy} title={`A ${TOUR_LEN} narrated walk through the whole prototype`}><Icon name="play" size={13} /> <span className="tn-long">Guided demo</span><span className="tn-short">Demo</span></button>;
}

function useWide() {
  const q = '(min-width: 1181px)';
  const [w, setW] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(q).matches);
  useEffect(() => { const m = matchMedia(q); const f = () => setW(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, []);
  return w;
}

const CURSOR = (
  <svg width="26" height="30" viewBox="0 0 26 30" aria-hidden="true">
    <path d="M3 2.5 L3 24 L8.6 18.9 L12.4 27.6 L16.6 25.8 L12.9 17.2 L20.6 17.2 Z" fill="#fff" stroke="#14110F" strokeWidth="1.9" strokeLinejoin="round" />
  </svg>
);

export function TourLayer() {
  const s = useStore(tour);
  const route = useStore(ui, (x) => x.route);
  const wide = useWide();
  const shield = useRef(null);
  const [hint, setHint] = useState(0);
  useEffect(() => {
    const el = shield.current; if (!el) return undefined;
    const block = (e) => e.preventDefault();
    el.addEventListener('wheel', block, { passive: false }); el.addEventListener('touchmove', block, { passive: false });
    return () => { el.removeEventListener('wheel', block); el.removeEventListener('touchmove', block); };
  });
  useEffect(() => { if (!hint) return undefined; const t = setTimeout(() => setHint(0), 2600); return () => clearTimeout(t); }, [hint]);
  if (s.state === 'idle') return null;

  const live = s.state === 'playing' || s.state === 'paused' || s.state === 'loading';
  const dock = wide && route === '/app' && live;
  const n = CHAPTERS.length, cur = Math.max(0, s.beat);
  const ch = s.beat >= 0 ? CHAPTERS[s.beat] : null;
  const prog = (
    <div className="tb-prog" aria-hidden="true">
      {CHAPTERS.map((c, i) => <i style={{ '--k': i < cur ? 1 : i === cur && s.beat >= 0 ? s.k : 0 }} />)}
    </div>
  );
  const controls = (
    <div className="tb-ctl">
      <button className="main" onClick={toggle} disabled={s.state === 'loading'} aria-label={s.state === 'paused' ? 'Resume' : 'Pause'} title={s.state === 'paused' ? 'Resume (Space)' : 'Pause (Space)'}><Icon name={s.state === 'paused' ? 'play' : 'pause'} size={18} /></button>
      <button onClick={skip} disabled={s.state === 'loading' || s.skipping || s.beat >= n - 1} aria-label="Skip to the next part" title="Next part (→)"><Icon name="skip-forward" size={17} /></button>
      {s.voice && <button onClick={mute} aria-label={s.muted ? 'Unmute' : 'Mute'} title={s.muted ? 'Unmute (M)' : 'Mute (M)'}><Icon name={s.muted ? 'volume-x' : 'volume-2'} size={17} /></button>}
      <button onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); }} aria-label="Full screen" title="Full screen"><Icon name={document.fullscreenElement ? 'minimize' : 'maximize'} size={16} /></button>
      <button onClick={stop} aria-label="Stop the demo" title="Stop and explore yourself (Esc)"><Icon name="x" size={18} /></button>
    </div>
  );

  return (
    <div className="tour-layer">
      {live && <div className="tour-shield" ref={shield} onClick={() => setHint((x) => x + 1)} />}
      {live && <div className={`tour-cursor ${s.cursor.on ? 'on' : ''}`} style={{ transform: `translate3d(${s.cursor.x}px, ${s.cursor.y}px, 0)` }}>{CURSOR}</div>}
      {live && s.ripple && <span className="tour-ripple" key={s.ripple.n} style={{ left: `${s.ripple.x}px`, top: `${s.ripple.y}px` }} />}

      {s.state === 'done' ? (
        <div className="tour-bar end" role="dialog" aria-label="Guided demo finished">
          <div className="tb-end">
            <div className="tb-end-t"><span className="tb-badge"><Icon name="check" size={14} /></span><div><b>That's CampusRun, end to end.</b><small>Now try it yourself: every screen is clickable.</small></div></div>
            <div className="tb-end-b">
              <button className="btn sm ghost-dark" onClick={() => startTour()}><Icon name="rotate-ccw" size={14} /> Replay</button>
              <button className="btn sm primary" onClick={async () => { closeTour(); await window.CR.go('/app'); await window.CR.reset(); }}>Explore the prototype <Icon name="arrow-right" size={14} /></button>
              <button className="tb-x" onClick={closeTour} aria-label="Close"><Icon name="x" size={17} /></button>
            </div>
          </div>
        </div>
      ) : (
        <div className={`tour-bar ${dock ? 'dock' : ''} ${s.state}`} role="region" aria-label="Guided demo">
          {!dock && prog}
          {dock && <div className="tb-head"><span className="tb-live"><i />{s.state === 'paused' ? 'Paused' : 'Guided demo'}</span><span className="mono">{s.beat >= 0 ? `${s.beat + 1}/${n}` : ''}</span></div>}
          {dock && (
            <ol className="tb-chapters">
              {CHAPTERS.map((c, i) => <li className={i < cur ? 'past' : i === cur && s.beat >= 0 ? 'on' : ''}><span className="num">{i + 1}</span>{c.title}{i === cur && s.beat >= 0 && <i style={{ '--k': s.k }} />}</li>)}
            </ol>
          )}
          <div className="tb-row">
            <div className="tb-main">
              {!dock && <div className="tb-ch">{s.state === 'loading' ? 'Guided demo' : <span><b>{s.beat + 1}/{n}</b> · {ch ? ch.title : ''}{s.state === 'paused' ? ' · paused' : ''}</span>}</div>}
              <p className="tb-cap" aria-live="polite" dangerouslySetInnerHTML={{ __html: s.state === 'loading' ? 'Getting the demo ready…' : s.cap }} />
            </div>
            {!dock && controls}
          </div>
          {dock && controls}
          {hint > 0 && <div className="tb-hint" key={hint}>The demo is driving. Pause it, or press <b>×</b> to explore yourself.</div>}
        </div>
      )}
    </div>
  );
}
