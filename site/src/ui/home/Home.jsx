// Home page composition + page-level interaction: smooth scroll, cursor/magnetic/tilt, reveals, nav theme that
// follows the section under it, a scroll progress line and a section rail.
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { enableSmoothScroll, installPointerFX, observeReveal, onScroll, scrollToEl, trackProgress } from '../fx.js';
import { StudioTrack } from './StudioTrack.jsx';
import { MapTrack } from './MapTrack.jsx';
import { Features, Problem, Insight, CaptainMCP, Impact, Pilot, CTA } from './Sections.jsx';

const RAIL = [['hero', 'Intro'], ['solution', 'Three runs'], ['features', 'Inside the van'], ['problem', 'Survey'], ['insight', 'Insight'], ['story', 'Real route'], ['mcp', 'Swiggy MCP'], ['impact', 'Economics'], ['pilot', 'Pilot'], ['cta', 'Prototype']];

export function Microsite() {
  const [cur, setCur] = useState('hero');
  useEffect(() => {
    enableSmoothScroll(true); installPointerFX(); observeReveal();
    const prog = document.querySelector('.page-prog i');
    let last = '';
    const off = onScroll((y) => {
      const dh = document.documentElement.scrollHeight - window.innerHeight;
      if (prog) prog.style.transform = `scaleX(${(y / Math.max(1, dh)).toFixed(4)})`;
      // nav theme from the section under the nav
      let theme = 'light';
      const st = document.querySelector('.st-track');
      for (const el of document.querySelectorAll('[data-nav], .st-track, .mp-track')) {
        const r = el.getBoundingClientRect(); if (r.top <= 36 && r.bottom > 36) {
          theme = el === st ? (trackProgress(st) > 0.74 ? 'orange' : 'light') : el.classList.contains('mp-track') ? 'dark' : el.dataset.nav; break;
        }
      }
      if (theme !== last) { last = theme; document.documentElement.dataset.navTheme = theme; window.dispatchEvent(new CustomEvent('navtheme', { detail: theme })); }
      // current section for the rail
      let c = 'hero';
      for (const [id] of RAIL) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top < window.innerHeight * 0.45) c = id; }
      setCur((p) => (p === c ? p : c));
    });
    const mo = new MutationObserver(() => observeReveal()); mo.observe(document.querySelector('.home'), { childList: true, subtree: true });
    return () => { off(); mo.disconnect(); enableSmoothScroll(false); delete document.documentElement.dataset.navTheme; window.dispatchEvent(new CustomEvent('navtheme', { detail: 'light' })); };
  }, []);
  return (
    <div class="home">
      <div class="page-prog"><i /></div>
      <nav class="secrail" aria-label="Sections">
        {RAIL.map(([id, l]) => <button class={cur === id ? 'on' : ''} onClick={() => scrollToEl(document.getElementById(id), id === 'hero' || id === 'solution' || id === 'story' ? 0 : 64)} aria-label={l}><span>{l}</span><i /></button>)}
      </nav>
      <StudioTrack />
      <Features />
      <Problem />
      <Insight />
      <MapTrack />
      <CaptainMCP />
      <Impact />
      <Pilot />
      <CTA />
    </div>
  );
}
