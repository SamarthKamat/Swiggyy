// Entry: hash router (#/ #/app #/partner #/ops #/insights), the shared nav, and the window.CR demo API.
import './lib/preact-px.js';
import { h, render } from 'preact';
import { useEffect } from 'preact/hooks';
import './styles/index.css';
import { useStore } from './lib/store.js';
import { ui } from './state.js';
import { detectLive } from './mcp/index.js';
import { Nav } from './ui/Nav.jsx';
import { Microsite } from './ui/Microsite.jsx';
import { AppPage } from './ui/AppPage.jsx';
import { Partner } from './ui/Partner.jsx';
import { Ops } from './ui/Ops.jsx';
import { Insights } from './ui/Insights.jsx';
import { installCR } from './demo.js';
import { TourLayer } from './ui/Tour.jsx';

const PAGES = { '/': Microsite, '/app': AppPage, '/partner': Partner, '/ops': Ops, '/insights': Insights };
const parse = () => { const p = (location.hash || '#/').replace(/^#/, '').split('?')[0] || '/'; return PAGES[p] ? p : '/'; };

function App() {
  const route = useStore(ui, (s) => s.route);
  useEffect(() => {
    const f = () => { const r = parse(); if (r !== ui.get().route) { ui.set({ route: r }); window.scrollTo(0, 0); } };
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  useEffect(() => { document.documentElement.dataset.route = route; document.title = `${{ '/': 'Swiggy CampusRun', '/app': 'Prototype', '/partner': 'Restaurant partner', '/ops': 'Ops & economics', '/insights': 'Survey insights' }[route]} · Swiggy CampusRun concept · Team Syntara (GIM)`; }, [route]);
  const Page = PAGES[route];
  return (
    <div class={`shell r-${route === '/' ? 'home' : route.slice(1)}`}>
      <Nav />
      <div class="page" key={route}><Page /></div>
      <TourLayer />
    </div>
  );
}

ui.set({ route: parse() });
installCR();
render(<App />, document.getElementById('root'));
detectLive();
