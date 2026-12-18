// #/partner: Restaurant partner console for a fictional Run-Ready kitchen.

import { useState } from 'react';
import { useTicker } from '../lib/store.js';
import { RESTAURANT_BY_ID, RUN_SLOTS } from '../data/goa.js';
import { MODEL } from '../lib/model.js';
import { clock, fmtCountdown } from '../lib/clock.js';
import { inr, num } from '../lib/format.js';
import { mulberry32 } from '../lib/rng.js';
import { Icon, Veg, Chip } from './common.jsx';

const R = RESTAURANT_BY_ID.rr_102;
const ITEMS = R.menu.flatMap((c) => c.items);
const RUNS = [
  { slot: RUN_SLOTS[0], status: 'Delivered', orders: 9, carts: 7, lines: [[0, 4], [3, 3], [6, 4]] },
  { slot: RUN_SLOTS[1], status: 'Preparing', orders: 14, carts: 11, lines: [[0, 6], [1, 5], [2, 3], [3, 4], [5, 2]] },
  { slot: RUN_SLOTS[2], status: 'Open', orders: 5, carts: 4, lines: [[1, 3], [4, 2], [6, 3]] },
];
const at = (h, m) => clock.todayAt(h, m);
function Forecast() {
  const r = mulberry32(102); const days = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
  const data = days.map((d, i) => { const wk = i < 2 ? 1.18 : i === 6 ? 1.1 : 1; return { d, s: Math.round((7 + r() * 4) * wk), n: Math.round((13 + r() * 5) * wk), m: Math.round((6 + r() * 4) * (i < 2 ? 1.3 : 1)) }; });
  const mx = Math.max(...data.map((x) => x.s + x.n + x.m));
  return (
    <div className="fc">
      {data.map((x) => (
        <div className="fc-col"><div className="fc-bar" style={{ height: `${((x.s + x.n + x.m) / mx) * 100}%` }}><i style={{ flex: x.m, background: '#6D5DF6' }} /><i style={{ flex: x.n, background: '#FF5200' }} /><i style={{ flex: x.s, background: '#F59E0B' }} /></div><b className="num">{x.s + x.n + x.m}</b><small>{x.d}</small></div>
      ))}
    </div>
  );
}
export function Partner() {
  useTicker(1000);
  const [flags, setFlags] = useState(() => Object.fromEntries(ITEMS.map((i, k) => [i.id, k % 5 !== 4])));
  const RVp = MODEL.restaurant_value;
  return (
    <div className="console partner">
      <header className="con-head">
        <div className="con-id"><span className="con-art" style={{ background: `linear-gradient(135deg, ${R.bg[0]}, ${R.bg[1]})` }}><Icon name={R.icon} size={26} /></span>
          <div><small>Partner console · Run-Ready kitchen</small><h1>{R.name}</h1><span className="con-sub">{R.area} · {R.cuisines.join(', ')} · ≈{R.distanceKm} km to GIM via the Mapusa Run Hub</span></div></div>
        <div className="con-right"><Chip tone="green" icon="circle-check">Run-Ready: ON</Chip><span className="con-clock num">Fri 18 Dec · {clock.fmt()}</span></div>
      </header>
      <div className="kpis">
        {[[`${RUNS.reduce((a, b) => a + b.orders, 0)}`, 'CampusRun orders tonight', 'across three runs'], [`+${Math.round(RVp.orders_per_partner_week)}`, 'orders a week from GIM', 'a market you could not serve before'], [`₹${(RVp.revenue_per_partner_week / 1000).toFixed(1)}k`, 'new weekly revenue', 'before commission'], [`${R.prepMins} min`, 'batched prep time', 'one cut-off per run'], ['98%', 'handed over on time', 'last 30 runs']].map(([a, b, c]) => <div className="kpi-t"><b className="num">{a}</b><span>{b}</span><small>{c}</small></div>)}
      </div>
      <div className="con-grid">
        <section className="panel span2">
          <div className="pn-h"><b>Tonight's runs</b><small>Batch-cook Run-Ready dishes to the live forecast; at cut-off, pack to the manifest</small></div>
          <div className="runs">
            {RUNS.map((x) => {
              const s = x.slot; const cut = at(...s.cutoff); const pickup = cut + 4 * 60000; const ms = pickup - clock.now();
              return (
                <div className={`run-col ${x.status.toLowerCase()}`} style={{ '--c': s.hex }}>
                  <div className="rc-h"><Icon name={s.icon} size={16} /><b>{s.name}</b><span className="rc-st">{x.status}</span></div>
                  <div className="rc-times"><div><small>Cut-off</small><b className="num">{clock.fmt(cut)}</b></div><div><small>Rider pickup</small><b className="num">{clock.fmt(pickup)}</b></div><div><small>{x.status === 'Preparing' ? 'Ready in' : 'At GIM'}</small><b className="num">{x.status === 'Preparing' ? fmtCountdown(ms) : clock.fmt(at(...s.time))}</b></div></div>
                  <div className="rc-orders"><b className="num">{x.orders}</b> orders · <b className="num">{x.carts}</b> carts</div>
                  <div className="rc-lines">{x.lines.map(([k, q]) => <div><Veg veg={ITEMS[k].veg} size={12} /><span>{ITEMS[k].name}</span><b className="num">×{q}</b></div>)}</div>
                  {x.status === 'Preparing' && <div className="rc-prog"><i style={{ width: '64%' }} /><small>9 of 14 bagged · labels printed</small></div>}
                </div>
              );
            })}
          </div>
        </section>
        <section className="panel">
          <div className="pn-h"><b>Run-Ready menu</b><small>Dishes that hold 35 minutes in a hot-box</small></div>
          <div className="flags">
            {ITEMS.slice(0, 9).map((i) => (
              <label className="flag"><Veg veg={i.veg} size={12} /><span>{i.name}<small>{inr(i.price)}{i.best ? ' · bestseller' : ''}</small></span><input type="checkbox" checked={flags[i.id]} data-demo={`flag-${i.id}`} onChange={() => setFlags({ ...flags, [i.id]: !flags[i.id] })} /><i className="sw" /></label>
            ))}
          </div>
        </section>
        <section className="panel">
          <div className="pn-h"><b>7-day forecast</b><small>Orders per day by run · seeded from survey windows</small></div>
          <Forecast />
          <div className="fc-leg"><span><i style={{ background: '#F59E0B' }} />Snack</span><span><i style={{ background: '#FF5200' }} />Dinner</span><span><i style={{ background: '#6D5DF6' }} />Midnight</span></div>
        </section>
        <section className="panel span2">
          <div className="pn-h"><b>How runs change your kitchen</b></div>
          <div className="why-grid">
            <div><Icon name="timer" size={18} /><b>Cook to the forecast, pack at cut-off</b><small>No trickle of single orders: pack the whole manifest in the 7 minutes before the van leaves the hub.</small></div>
            <div><Icon name="map" size={18} /><b>A market 30 km away</b><small>GIM and similar campuses were outside your delivery radius. Runs bring them in.</small></div>
            <div><Icon name="package" size={18} /><b>Fewer handovers</b><small>Bags go to the Mapusa Run Hub, not to dozens of riders.</small></div>
          </div>
        </section>
      </div>
      <div className="con-foot">Fictional restaurant and figures for the concept prototype. Weekly values from the CampusRun model ({RVp.partners} Run-Ready partners per campus).</div>
    </div>
  );
}
