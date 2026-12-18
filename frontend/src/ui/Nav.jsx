// Top navigation: our CampusRun lock-up ("Swiggy" in plain text), route links and the prototype-mode badge.

import { useEffect, useState } from 'react';
import { useStore } from '../lib/store.js';
import { ui } from '../state.js';
import { mcpState } from '../mcp/index.js';
import { Lockup, Icon } from './common.jsx';
import { TourButton } from './Tour.jsx';

const LINKS = [['/', 'Story', 'nav-home'], ['/app', 'Prototype', 'nav-app'], ['/partner', 'Restaurant partner', 'nav-partner'], ['/ops', 'Ops & economics', 'nav-ops'], ['/insights', 'Survey insights', 'nav-insights']];
export function Nav() {
  const route = useStore(ui, (s) => s.route);
  const mode = useStore(mcpState, (s) => s.mode);
  const [scrolled, setScrolled] = useState(false);
  const [theme, setTheme] = useState('light');
  useEffect(() => { const f = (e) => setTheme(e.detail || 'light'); window.addEventListener('navtheme', f); return () => window.removeEventListener('navtheme', f); }, []);
  useEffect(() => { const f = () => setScrolled(window.scrollY > 12); f(); window.addEventListener('scroll', f, { passive: true }); return () => window.removeEventListener('scroll', f); }, []);
  const home = route === '/'; const dark = home && theme !== 'light';
  return (
    <nav className={`nav ${home ? 'home' : ''} ${dark ? 'dark' : ''} t-${home ? theme : 'page'} ${scrolled ? 'scrolled' : ''}`}>
      <a href="#/" className="nav-brand" aria-label="Swiggy CampusRun home"><Lockup size={30} dark={dark} /></a>
      <div className="nav-links">
        {LINKS.map(([to, label, id]) => <a href={`#${to}`} data-demo={id} className={route === to ? 'on' : ''}>{label}</a>)}
      </div>
      <div className="nav-right">
        <span className={`nav-badge ${mode}`} title="All restaurants, products, people and events are fictional"><i className="dot" /><span className="nb-long">Concept prototype · </span>{mode === 'live' ? 'Live Swiggy MCP' : 'Simulated Swiggy MCP'}</span>
        <TourButton />
        {route !== '/app' && <a className="btn sm primary" href="#/app" data-demo="nav-try">Open the app <Icon name="arrow-right" size={14} /></a>}
      </div>
    </nav>
  );
}
