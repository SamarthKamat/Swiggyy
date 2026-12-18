// #/ops: Swiggy ops control tower: tonight's run manifests + the unit-economics calculator (same formulas as build_model.py).

import { useState } from 'react';
import { useStore, useTicker } from '../lib/store.js';
import { MODEL, DEFAULTS, scenario, contributionAtFill } from '../lib/model.js';
import { runStore } from '../state.js';
import { RUN_SLOTS, RUN_TIMING } from '../data/goa.js';
import { clock, fmtCountdown } from '../lib/clock.js';
import { inr, num } from '../lib/format.js';
import { Icon, Chip } from './common.jsx';
import { Waterfall, Line } from './charts.jsx';

const SLIDERS = [
  ['residents', 'Residents on campus', 600, 3000, 50, (v) => num(v)],
  ['reach', 'Reach (students who use it)', 0.3, 0.95, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['calibrated', 'Orders per student a week', 0.5, 2.0, 0.05, (v) => v.toFixed(2)],
  ['podShare', 'Meals ordered in Wing Pods', 0, 0.7, 0.05, (v) => `${Math.round(v * 100)}%`],
  ['aov', 'Average meal value', 150, 350, 5, (v) => `₹${v}`],
  ['takeRate', 'Restaurant commission', 0.12, 0.25, 0.01, (v) => `${Math.round(v * 100)}%`],
  ['runFee', 'Run fee per meal', 0, 30, 1, (v) => `₹${v}`],
  ['runCost', 'Cost per run (EV + driver)', 350, 900, 10, (v) => `₹${v}`],
];
const RV = { commission: 'Commission', runFee: 'Run fee', ads: 'Listings', instamart: 'Instamart' };
const CS = { firstMile: 'First mile', lineHaul: 'EV run', lastYard: 'Shelf + staff', payments: 'Payments', support: 'Support' };
const MAN = [
  { slot: RUN_SLOTS[0], carts: 38, meals: 52, kitchens: 11, temp: 66 },
  { slot: RUN_SLOTS[1], carts: 31, meals: 45, kitchens: 13, temp: 68 },
  { slot: RUN_SLOTS[2], carts: 7, meals: 10, kitchens: 4, temp: 68 },
];
/** where a run is on its timeline now: cut-off → pack + hub hand-off → van departs (cut-off + 7 min) → gate (slot − 3 min) → shelf */
function runNow(slot) {
  const now = clock.now(); const cut = clock.todayAt(...slot.cutoff); const at = clock.todayAt(...slot.time);
  const dep = cut + RUN_TIMING.departAfterCutoffMin * 60000; const gate = at - RUN_TIMING.gateBeforeSlotMin * 60000;
  const r = { cut, dep, at, eta: `ETA ${clock.fmt(at)}`, live: true };
  if (now < cut) return { ...r, status: 'Open · taking orders', live: false };
  if (now < dep) return { ...r, status: 'Packing · hub hand-off' };
  if (now < gate) return { ...r, status: 'On the way' };
  if (now < at) return { ...r, status: 'At the GIM gate' };
  return { ...r, status: now < at + 20 * 60000 ? 'In the shelf' : 'Delivered', eta: `${clock.fmt(at - 2 * 60000)} · on time`, live: now < at + 20 * 60000, done: true };
}
export function Ops() {
  useTicker(1000);
  const [p, setP] = useState({});
  const s = scenario(p); const base = scenario();
  const run = useStore(runStore);
  const dn = runNow(RUN_SLOTS[1]);
  const steps = [
    ...Object.entries(s.revenue).map(([k, v]) => ({ label: RV[k], v, kind: 'rev' })),
    { label: 'Revenue', v: s.R, kind: 'total' },
    ...Object.entries(s.cost).map(([k, v]) => ({ label: CS[k], v, kind: 'cost' })),
    { label: 'Contribution', v: s.contribution, kind: 'total', last: true },
  ];
  // Run break-even (as in the business-case model): line-haul cost spread over more carts, other per-cart costs held.
  const preLH = s.R - (s.C - s.cost.lineHaul);
  const pts = []; for (let c = 4; c <= 46; c += 0.5) pts.push([c, preLH - s.q.runCost / c]);
  let full = null; for (let c = 2; c <= 80; c += 0.05) if (contributionAtFill(c, p) >= 0) { full = c; break; }
  const xExp = Math.min(46, Math.max(4, s.cartsRun));
  const changed = Object.keys(p).length > 0;
  return (
    <div className="console ops">
      <header className="con-head">
        <div className="con-id"><span className="con-art" style={{ background: 'linear-gradient(135deg,#14110F,#2C2521)' }}><Icon name="gauge" size={26} /></span>
          <div><small>Swiggy ops · CampusRun control tower</small><h1>GIM · North Goa cluster</h1><span className="con-sub">Mapusa Run Hub → GIM Gate Shelf · ≈{MODEL.assumptions.route_km_one_way} km · 1 EV cargo 3W · 3 runs a day</span></div></div>
        <div className="con-right"><Chip tone="dark" icon="radio">Live · simulated</Chip><span className="con-clock num">Fri 18 Dec · {clock.fmt()}</span></div>
      </header>
      <div className="kpis">
        {[[`${MAN[1].carts}/${MAN[1].slot.capacity}`, 'Dinner Run fill', 'carts booked'], ['96.8%', 'on-time arrivals', 'last 30 runs'], [`${MAN[1].temp}°C`, 'hot-box temperature', dn.live || dn.done ? 'Dinner Run, live' : 'pre-heated at the hub'], run.progress > 0 ? [`${Math.round(run.progress * 100)}%`, 'Dinner Run progress', 'track_food_order'] : [clock.now() < dn.cut ? fmtCountdown(dn.cut - clock.now()) : 'Locked', 'to Dinner Run cut-off', `van departs ${clock.fmt(dn.dep)}`], [`₹${base.contribution.toFixed(1)}`, 'contribution per cart', 'base case']].map(([a, b, c]) => <div className="kpi-t"><b className="num">{a}</b><span>{b}</span><small>{c}</small></div>)}
      </div>
      <section className="panel">
        <div className="pn-h"><b>Tonight's run manifests</b><small>Every cart is a Wing Pod or a solo order bound for the GIM Gate Shelf</small></div>
        <table className="tbl">
          <thead><tr><th>Run</th><th>Cut-off</th><th>Van departs</th><th>Carts</th><th>Meals</th><th>Kitchens</th><th>Fill</th><th>Status</th><th>Arrival</th><th>Hot-box</th></tr></thead>
          <tbody>{MAN.map((m) => { const r = runNow(m.slot); return (
            <tr className={r.live ? 'live' : ''}><td><span className="tdot" style={{ background: m.slot.hex }} />{m.slot.name} · {clock.fmt(r.at)}</td><td className="num">{clock.fmt(r.cut)}</td><td className="num">{clock.fmt(r.dep)}</td><td className="num">{m.carts}</td><td className="num">{m.meals}</td><td className="num">{m.kitchens}</td>
              <td><span className="mini-fill"><i style={{ width: `${(m.carts / m.slot.capacity) * 100}%`, background: m.slot.hex }} /></span> <span className="num">{Math.round((m.carts / m.slot.capacity) * 100)}%</span></td><td>{r.status}</td><td>{r.eta}</td><td className="num">{r.live || r.done ? `${m.temp}°C` : '—'}</td></tr>
          ); })}</tbody>
        </table>
      </section>
      <div className="calc">
        <section className="panel sliders">
          <div className="pn-h"><b>Unit-economics calculator</b><small>Same formulas as the business-case model</small>{changed && <button className="btn sm ghost" data-demo="calc-reset" onClick={() => setP({})}><Icon name="rotate-ccw" size={13} /> Base case</button>}</div>
          {SLIDERS.map(([k, label, mn, mx, st, fmt]) => {
            const v = p[k] ?? DEFAULTS[k];
            return (
              <label className="sl"><span className="sl-l">{label}</span><b className="num">{fmt(v)}</b>
                <input type="range" min={mn} max={mx} step={st} value={v} data-demo={`calc-${k}`} onChange={(e) => setP({ ...p, [k]: Number(e.currentTarget.value) })} style={{ '--k': `${((v - mn) / (mx - mn)) * 100}%` }} /></label>
            );
          })}
        </section>
        <section className="panel results">
          <div className="res-grid">
            {[[s.cartsRun.toFixed(1), 'carts per run', base.cartsRun.toFixed(1)], [`₹${s.contribution.toFixed(1)}`, 'contribution per cart', `₹${base.contribution.toFixed(1)}`], [s.breakeven.toFixed(1), 'break-even carts per run', base.breakeven.toFixed(1)], [`${s.marginPct.toFixed(1)}%`, 'margin on cart value', `${base.marginPct.toFixed(1)}%`], [`₹${((s.foodGmvYear + s.imGmvYear) / 1e5).toFixed(1)} L`, 'GMV a year at this campus', `₹${((base.foodGmvYear + base.imGmvYear) / 1e5).toFixed(1)} L`], [`₹${(s.contributionYear / 1e5).toFixed(2)} L`, 'contribution a year', `₹${(base.contributionYear / 1e5).toFixed(2)} L`]].map(([a, b, c]) => (
              <div className={`res ${a.startsWith('₹-') ? 'neg' : ''}`}><b className="num">{a.replace('₹-', '−₹')}</b><span>{b}</span>{changed && <small>base {c}</small>}</div>
            ))}
          </div>
          <Waterfall steps={steps} w={820} h={300} />
          <div className="sens">
            <div className="pn-h"><b>Contribution per cart vs. carts per run</b><small>Break-even where the line crosses zero</small></div>
            <Line points={pts} w={820} h={250} xLabel="carts per run" fmtY={(v) => `₹${Math.round(v)}`} fmtX={(v) => Math.round(v)}
              markers={[...(s.breakeven >= 4 && s.breakeven <= 46 ? [{ x: s.breakeven, y: 0, label: `break-even ${s.breakeven.toFixed(1)}`, color: '#E5484D', left: true }] : []), { x: xExp, y: preLH - s.q.runCost / xExp, label: `expected ${s.cartsRun.toFixed(1)}`, color: '#1BA672' }]} />
            <p className="sens-note">The van pays for itself at <b className="num">{s.breakeven.toFixed(1)}</b> carts a run ({Math.round((s.breakeven / 44) * 100)}% of a 44-cart van). Counting the shelf and Shelf Captains as a fixed monthly cost, full break-even is <b className="num">{full ? full.toFixed(1) : '—'}</b> carts.</p>
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="pn-h"><b>Scale projection</b><small>Residential campuses 10–40 km from a restaurant cluster · 1,500 residents each · 36.75 carts a run at scale</small></div>
        <table className="tbl">
          <thead><tr><th>Phase</th><th>When</th><th>Campuses</th><th>Students</th><th>Live weeks</th><th>Carts</th><th>Food GMV</th><th>Instamart GMV</th><th>Contribution</th><th>₹ / cart</th></tr></thead>
          <tbody>{MODEL.scale.map((x) => {
            const f = (v) => (v >= 1e7 ? `₹${(v / 1e7).toFixed(v >= 1e9 ? 0 : 1)} Cr` : `₹${(v / 1e5).toFixed(1)} L`);
            return <tr><td><b>{x.phase}</b></td><td>{x.when}</td><td className="num">{num(x.campuses)}</td><td className="num">{num(x.students_reached)}</td><td className="num">{x.live_weeks}</td><td className="num">{num(x.carts)}</td><td className="num">{f(x.food_gmv)}</td><td className="num">{f(x.im_gmv)}</td><td className="num">{f(x.contribution)}</td><td className="num">₹{x.contribution_per_cart.toFixed(1)}</td></tr>;
          })}</tbody>
        </table>
      </section>
      <div className="con-foot">Base case: {num(MODEL.assumptions.residents)} residents, {Math.round(MODEL.assumptions.reach_base * 100)}% reach, {MODEL.scenarios.base.meals_week} meals a week. Calibrated from stated intent (Definitely 0.7 · Probably 0.3 · Maybe 0.1).</div>
    </div>
  );
}
