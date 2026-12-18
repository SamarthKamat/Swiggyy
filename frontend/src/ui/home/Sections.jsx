// Content sections of the home page, restyled: features + tonight's menu (real food photos), survey evidence,
// the range insight, Run Captain on Swiggy MCP, interactive unit economics, the pilot plan and credits.
import { Fragment } from 'react';
import { useEffect, useRef, useState } from 'react';
import { MODEL, SURVEY, H, contributionAtFill, scenario } from '../../lib/model.js';
import { num } from '../../lib/format.js';
import { Icon, Mark, CountUp, useInView, Kicker } from '../common.jsx';
import { Waterfall, DotMatrix } from '../charts.jsx';
import { RESTAURANTS } from '../../data/goa.js';
import { cover, photoCredits } from '../../lib/photos.js';
import { GEO } from '../../three/geo/terrain.js';

const B = MODEL.scenarios.base; const SV = MODEL.student_value; const RV = MODEL.restaurant_value;
const feat = (k) => (SURVEY.q11_features.find((x) => x.match === k) || {}).pct;
const cr = (v) => `₹${Math.round(v / 1e7)} Cr`;
const rgb = (hx) => { const n = parseInt(hx.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const Words = ({ text, as: Tag = 'h2', className: cls = '' }) => <Tag className={`rv-words ${cls}`}>{text.split(' ').map((w, i) => <span className="w" style={{ '--i': i }}><span>{w}</span></span>)}</Tag>;

export function Features() {
  const cards = [
    ['route', 'Three scheduled runs', '6:00 Snack · 8:30 Dinner · 11:45 Midnight. Cut-off 45 minutes before each run, flat ₹15 run fee.', `${H.slot_yes_pct}%`, 'would order from fixed slots', 'campusrun.get_run_slots'],
    ['users', 'Wing Pods', 'One cart per hostel wing. Everyone adds their own dish; the bill splits itself over UPI.', `${feat('Hostel Wing Pooling')}%`, 'asked for wing pooling', 'create_wing_pod · split_bill'],
    ['shopping-bag', 'Instamart in the same van', 'Snacks, cold coffee and essentials ride along. No extra delivery fee, no second wait.', `${feat('Instamart')}%`, 'want Instamart in the run', 'im.search_products · update_cart'],
    ['lock', 'OTP Drop Shelf', 'Insulated cubbies at the gate. Tap the OTP and go: a 16-minute gate walk becomes 3.', `${feat('OTP-secured')}%`, 'asked for an OTP shelf', 'assign_shelf_cubby'],
    ['sparkles', 'Run Captain AI', '"Dinner for 4 under ₹900, 1 non-veg" becomes a ready cart, in the app or in any MCP client.', `${feat('AI order planner')}%`, 'want an AI planner', 'food.* · im.* tools'],
    ['ticket', 'Weekend Out', 'Dineout tables with a 20% student deal and Scenes events for the whole pod.', `${feat('Dineout')}%`, 'want weekend deals', 'dineout.book_table · scenes'],
  ];
  return (
    <section className="sx sx-orange" id="features" data-nav="orange">
      <div className="wrap">
        <div className="sx-head">
          <Kicker className="light rv" text={`Swiggy CampusRun · built from ${SURVEY.n} survey answers`} />
          <Words text="Six things students asked for. One van." className="sx-h light" />
        </div>
        <div className="feat-grid">
          {cards.map(([ic, t, d, pct, pl, tools], i) => (
            <article className="feat tilt rv" style={{ '--d': `${i * 70}ms` }}>
              <div className="feat-top"><span className="feat-ic"><Icon name={ic} size={22} /></span><span className="feat-pct"><b>{pct}</b><small>{pl}</small></span></div>
              <h3>{t}</h3><p>{d}</p>
              <code>{tools}</code>
              <i className="feat-glow" />
            </article>
          ))}
        </div>
      </div>
      <RunMenu />
    </section>
  );
}

function RunMenu() {
  const list = RESTAURANTS.slice().sort((a, b) => (cover(b.id) ? 1 : 0) - (cover(a.id) ? 1 : 0)).slice(0, 12);
  const rail = useRef(null); const drag = useRef(null);
  const down = (e) => { drag.current = { x: e.clientX, s: rail.current.scrollLeft, moved: false }; rail.current.setPointerCapture?.(e.pointerId); };
  const move = (e) => { const d = drag.current; if (!d) return; const dx = e.clientX - d.x; if (Math.abs(dx) > 4) d.moved = true; rail.current.scrollLeft = d.s - dx; };
  const up = () => { setTimeout(() => { drag.current = null; }, 0); };
  return (
    <div className="menu-wrap">
      <div className="wrap menu-head">
        <div><Kicker className="light" text="Tonight on the Dinner Run · order by 7:45 PM" /><h3 className="menu-h">Mapusa's kitchens, delivered to the GIM gate at 8:30.</h3></div>
        <div className="menu-nav"><button className="round" aria-label="Scroll left" onClick={() => rail.current.scrollBy({ left: -420, behavior: 'smooth' })}><Icon name="arrow-left" size={18} /></button><button className="round" aria-label="Scroll right" onClick={() => rail.current.scrollBy({ left: 420, behavior: 'smooth' })}><Icon name="arrow-right" size={18} /></button></div>
      </div>
      <div className="menu-rail" ref={rail} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} data-cursor="Drag" data-lenis-prevent-horizontal>
        {list.map((r) => {
          const img = cover(r.id);
          return (
            <a className="mcard" href="#/app" onClick={(e) => { if (drag.current && drag.current.moved) e.preventDefault(); }} draggable={false}>
              <div className="mcard-img" style={img ? { backgroundImage: `url(${img})` } : { background: `linear-gradient(135deg, ${(r.bg || ['#FF7A2F'])[0]}, ${(r.bg || ['', '#E23D00'])[1]})` }}>
                {!img && <Icon name={r.icon || 'utensils'} size={40} stroke={1.4} />}
                <span className="mcard-run">8:30 PM run</span>
              </div>
              <div className="mcard-b"><b>{r.name}</b><span>{(r.cuisines || []).slice(0, 2).join(' · ')}</span><small><Icon name="star" size={12} /> {r.rating || '4.3'} · ₹{r.costForTwo || 300} for two · ₹15 run fee</small></div>
            </a>
          );
        })}
      </div>
      <p className="wrap menu-note">Restaurant names are fictional; food photos are real, from Wikimedia Commons (credits at the bottom of the page).</p>
    </div>
  );
}

export function Problem() {
  const [ref, v] = useInView({ threshold: 0.3 });
  const q3 = SURVEY.q3_failure;
  const cols = ['#FF5200', '#E5484D', '#F5A524', '#CDBFB2'];
  const groups = q3.slice(0, 4).map((x, i) => ({ n: x.count, color: cols[i] }));
  const [hl, setHl] = useState(-1);
  return (
    <section className="sx sx-paper" id="problem" ref={ref} data-nav="light">
      <div className="wrap two">
        <div>
          <Kicker className="rv" text={`Primary research · ${SURVEY.n} GIM students · 26–27 Nov 2026`} />
          <Words text="The demand is real. The delivery isn't." className="sx-h" />
          <div className="mega"><CountUp to={H.failed_or_abandoned_pct} d={1} start={v} ms={1800} suffix="%" /></div>
          <p className="lead rv">tried to order food to campus and <b>failed or abandoned</b>. GIM sits ≈30 km from Mapusa's restaurants and {H.hostel_pct}% of students live on campus.</p>
        </div>
        <div className={`dots-card rv ${hl >= 0 ? 'hl' : ''}`} style={{ '--hl': hl >= 0 ? cols[hl] : 'transparent' }}>
          <DotMatrix groups={groups} cols={20} size={17} gap={7} inView={v} />
          <div className="legend">{q3.slice(0, 4).map((x, i) => <button className={hl === i ? 'on' : ''} onMouseEnter={() => setHl(i)} onMouseLeave={() => setHl(-1)} onFocus={() => setHl(i)} onBlur={() => setHl(-1)}><i style={{ background: cols[i] }} />{x.label}<b>{x.pct}%</b></button>)}</div>
          <small className="dots-n">Each dot is one student who answered (n = {SURVEY.n}).</small>
          {hl >= 0 && <style>{`.dots-card .dot-matrix i:not([style*="${rgb(cols[hl])}"]) { opacity: .14 }`}</style>}
        </div>
      </div>
      <div className="wrap stat-row">
        {[[`${H.unserviceable_pct}%`, 'saw restaurants marked "unserviceable"', 'map-pin'], [`${H.fee_abandon_pct}%`, 'abandoned carts because fees made small orders pointless', 'receipt'], [`${H.avg_gate_minutes} min`, 'average gate walk + rider wait when food did come', 'timer'], [`₹${H.avg_spend_inr}`, 'average spend per order: real money already on the table', 'wallet']].map(([a, b, ic], i) => (
          <div className="stat tilt rv" style={{ '--d': `${i * 80}ms` }}><Icon name={ic} size={20} /><b>{a}</b><small>{b}</small></div>
        ))}
      </div>
    </section>
  );
}

export function Insight() {
  const od = MODEL.ondemand_today;
  return (
    <section className="sx sx-ink" id="insight" data-nav="dark">
      <div className="wrap">
        <div className="kicker light rv">The insight</div>
        <Words text="Remote campuses aren't short of demand. They're short of range." className="sx-h light xl" />
        <div className="flip">
          <div className="flip-c bad rv"><small>On-demand today</small><b>−₹{Math.round(-od.contribution)}</b><span>per order. Every meal is a 60 km rider round trip: ≈₹{od.cost} to deliver a ₹{H.avg_spend_inr} meal.</span></div>
          <div className="flip-mid rv"><span>batch the demand</span><Icon name="arrow-right" size={26} /></div>
          <div className="flip-c good rv"><small>CampusRun</small><b>+₹{B.contribution_per_cart.toFixed(1)}</b><span>per cart. Three runs a day on one EV van. Break-even at {B.breakeven_carts_per_run.toFixed(1)} carts a run; base case {B.carts_per_run.toFixed(1)}.</span></div>
        </div>
        <p className="sx-foot rv">Scroll on to fly the real route, from the Mapusa Run Hub to the GIM gate.</p>
      </div>
    </section>
  );
}

const TRACE = [
  ['food', 'search_restaurants', '"dinner", Run Hub address'], ['food', 'search_menu', '×3 kitchens · vegFilter 0'], ['food', 'update_food_cart', 'one restaurant · 6 items'], ['food', 'get_food_cart', 'bill ₹883 all-in'],
  ['im', 'search_products', '"cold coffee"'], ['im', 'update_cart', 'same van'], ['campusrun', 'create_wing_pod', 'Block C · Wing 2'], ['campusrun', 'split_bill', 'UPI pay links'],
  ['food', 'place_food_order', '→ PENDING_PAYMENT'], ['food', 'check_payment_status', 'poll → success'], ['food', 'track_food_order', 'van · 68°C hot-box'],
];
const SRV = { food: ['Food', '#FF5200', 20], im: ['Instamart', '#D63AB4', 16], dineout: ['Dineout', '#E89B0C', 11], scenes: ['Scenes', '#7B6CF6', 15], campusrun: ['CampusRun', '#9C84FF', 7] };
export function CaptainMCP() {
  const [ref, v] = useInView({ threshold: 0.25 });
  return (
    <section className="sx sx-ink" id="mcp" ref={ref} data-nav="dark">
      <div className="wrap two">
        <div>
          <Kicker className="light rv" text="Run Captain · built on Swiggy MCP" />
          <Words text="An AI planner that orders with Swiggy's own tools." className="sx-h light" />
          <p className="lead light rv">Run Captain turns "Dinner for 4 under ₹900, 1 non-veg" into one budget-fit cart with a per-person UPI split. It calls the same Food and Instamart MCP tools any assistant can call, so students can also use it in ChatGPT or Claude.</p>
          <div className="srv-grid rv">{Object.entries(SRV).map(([k, [l, c, n]]) => <div className="srv" style={{ '--c': c }}><b>{l}</b><span>{n} tools</span>{k === 'campusrun' && <em>proposed</em>}</div>)}</div>
          <div className="mono-note rv">Streamable HTTP · JSON-RPC 2.0 · OAuth 2.1 + PKCE · order tools stay dry-run unless explicitly enabled</div>
        </div>
        <div className="trace">
          <div className="tr-chat"><span className="tr-u">Dinner for 4 under ₹900, 1 non-veg</span><span className="tr-a"><Icon name="sparkles" size={14} /> Mapusa Masala House fits all four at <b>₹883</b> all-in: ₹209 · ₹258 · ₹208 · ₹208.</span></div>
          {TRACE.map(([s, t, a], k) => (
            <div className={`tr-row ${v ? 'in' : ''}`} style={{ '--c': SRV[s][1], transitionDelay: `${300 + k * 110}ms` }}><span className="tr-s">{s}</span><span className="tr-t">{t}</span><span className="tr-a2">{a}</span><Icon name="check" size={14} stroke={3} className="tr-ok" /></div>
          ))}
          <a className="btn btn-orange block magnetic" href="#/app" data-demo="cta-captain">Watch it run in the prototype <Icon name="arrow-right" size={16} /></a>
        </div>
      </div>
    </section>
  );
}

export function Impact() {
  const [ref, v] = useInView({ threshold: 0.2 });
  const [fill, setFill] = useState(Number(B.carts_per_run.toFixed(1)));
  const c = contributionAtFill(fill); const be = B.breakeven_carts_per_run;
  const runsYear = scenario().runsWeek * MODEL.assumptions.academic_weeks;
  const steps = [
    ...Object.entries(B.revenue).map(([k, x]) => ({ label: k.split(' (')[0].replace('Restaurant commission', 'Commission').replace('Run Menu featured listings', 'Listings').replace('Instamart attach margin', 'Instamart'), v: x, kind: 'rev' })),
    { label: 'Revenue', v: B.rev_total, kind: 'total' },
    ...Object.entries(B.cost).map(([k, x]) => ({ label: k.split(' (')[0].replace('First-mile hub consolidation', 'First mile').replace('Line-haul EV run', 'EV run').replace('Support, refunds, promos', 'Support'), v: x, kind: 'cost' })),
    { label: 'Contribution', v: B.contribution_per_cart, kind: 'total', last: true },
  ];
  const pts = []; for (let x = 4; x <= 40; x += 0.5) pts.push([x, contributionAtFill(x)]);
  const W = 560, HH = 220, x2 = (x) => ((x - 4) / 36) * W, y2 = (y) => HH / 2 - (y / 160) * (HH / 2);
  const nat = MODEL.scale[MODEL.scale.length - 1];
  return (
    <section className="sx sx-paper" id="impact" ref={ref} data-nav="light">
      <div className="wrap">
        <div className="kicker rv">Business impact</div>
        <Words text="Batching flips the economics." className="sx-h" />
        <div className="imp-grid">
          <div className="card sim rv">
            <div className="card-t">Try it: carts per run <small>drag the slider; base case {B.carts_per_run.toFixed(1)}</small></div>
            <div className="sim-big"><b className={c >= 0 ? 'pos' : 'neg'}>{c >= 0 ? '+' : '−'}₹{Math.abs(c).toFixed(1)}</b><span>contribution per cart at <b>{fill.toFixed(1)}</b> carts a run</span></div>
            <input type="range" min="4" max="40" step="0.1" value={fill} onChange={(e) => setFill(Number(e.currentTarget.value))} aria-label="Carts per run" style={{ '--k': `${((fill - 4) / 36) * 100}%` }} data-demo="impact-slider" />
            <svg className="sim-chart" viewBox={`0 0 ${W} ${HH}`} preserveAspectRatio="none" aria-hidden="true">
              <line x1="0" x2={W} y1={y2(0)} y2={y2(0)} className="zero" />
              <rect x={x2(4)} y={y2(0)} width={x2(be)} height={HH - y2(0)} className="loss" />
              <polyline points={pts.map(([x, y]) => `${x2(x).toFixed(1)},${y2(Math.max(-160, y)).toFixed(1)}`).join(' ')} className="curve" />
              <line x1={x2(be)} x2={x2(be)} y1="0" y2={HH} className="be" />
              <circle cx={x2(fill)} cy={y2(Math.max(-160, c))} r="7" className="knob" />
            </svg>
            <div className="sim-row"><span><i className="be-i" />Break-even {be.toFixed(1)} carts</span><span>Per run: <b>{c * fill >= 0 ? '+' : '−'}₹{Math.abs(c * fill).toFixed(0)}</b></span><span>Per year at GIM: <b>{c * fill * runsYear >= 0 ? '+' : '−'}₹{(Math.abs(c * fill * runsYear) / 1e5).toFixed(1)} L</b></span></div>
          </div>
          <div className="card rv">
            <div className="card-t">Per cart, base case <small>₹{B.cart_value.toFixed(0)} cart · {MODEL.meals_per_cart.toFixed(2)} meals</small></div>
            <Waterfall steps={steps} inView={v} />
          </div>
        </div>
        <div className="kpis">
          {[[`${num(B.meals_week)}`, 'meals a week at GIM', `${num(B.carts_week)} carts · ₹${((B.food_gmv_year + B.im_gmv_year) / 1e5).toFixed(0)} L GMV a year`], [`₹${SV.saving_per_meal} + ${SV.minutes_saved_per_order} min`, 'saved per student meal', `${Math.round(SV.hours_saved_per_week_gim)} student-hours back each week`], [`+${Math.round(RV.orders_per_partner_week)}`, 'orders per partner a week', `≈₹${(RV.revenue_per_partner_week / 1000).toFixed(1)}k new weekly revenue for ${RV.partners} kitchens`]].map(([a, b, cc], i) => <div className="kpi rv" style={{ '--d': `${i * 90}ms` }}><b>{a}</b><span>{b}</span><small>{cc}</small></div>)}
        </div>
        <div className="roadmap">
          {MODEL.scale.map((p, i) => (
            <div className="rm rv" style={{ '--d': `${i * 110}ms` }}>
              <small>{p.phase} · {p.when}</small>
              <b>{p.campuses} campus{p.campuses > 1 ? 'es' : ''}</b>
              <span>{p.students_reached >= 1e5 ? `${(p.students_reached / 1e5).toFixed(p.students_reached % 1e5 ? 2 : 0).replace(/\.?0+$/, '')} L` : num(p.students_reached)} students</span>
              <em>{p.food_gmv + p.im_gmv >= 1e7 ? cr(p.food_gmv + p.im_gmv) : `₹${((p.food_gmv + p.im_gmv) / 1e5).toFixed(1)} L`} GMV</em>
            </div>
          ))}
        </div>
        <p className="rm-note rv">2029: {num(nat.campuses)} remote residential campuses · ₹{Math.round((nat.food_gmv + nat.im_gmv) / 1e7)} Cr yearly GMV · ₹{Math.round(nat.contribution / 1e7)} Cr contribution</p>
      </div>
    </section>
  );
}

export function Pilot() {
  const [ref, v] = useInView({ threshold: 0.25 });
  const wk = MODEL.pilot_weeks; const mx = Math.max(...wk.map((w) => Math.abs(w.contribution)));
  const bud = Object.entries(MODEL.pilot_budget); const tot = MODEL.pilot_total;
  const cols = ['#FF5200', '#FF8A4C', '#9C84FF', '#E89B0C', '#1BA672', '#A39890'];
  return (
    <section className="sx sx-cream" id="pilot" ref={ref} data-nav="light">
      <div className="wrap">
        <div className="kicker rv">Execution plan</div>
        <Words text={`An 11-week pilot at GIM for ₹${(tot / 1e5).toFixed(2)} L.`} className="sx-h" />
        <div className="gantt rv">
          <div className="g-setup"><b>Weeks 1–3 · Setup</b><small>GIM MoU, shelf install, 15 Run-Ready kitchens, EV partner, slot rule in dispatch</small></div>
          {wk.map((w, i) => (
            <div className="g-wk"><div className="g-bar"><i className={w.contribution < 0 ? 'neg' : ''} style={{ height: v ? `${(Math.abs(w.contribution) / mx) * 100}%` : 0, transitionDelay: `${i * 80}ms` }} /></div><b>W{w.week + 3}</b><small>{w.carts_per_run.toFixed(0)}<span className="g-u"> carts/run</span></small></div>
          ))}
        </div>
        <p className="g-cap">Bar: contribution that week · number: carts per run</p>
        <div className="pilot-row">
          <div className="card rv">
            <div className="card-t">Budget <small>8-week contribution ₹{(MODEL.pilot_contribution_8w / 1e5).toFixed(2)} L → net cost ₹{((tot - MODEL.pilot_contribution_8w) / 1e5).toFixed(2)} L</small></div>
            <div className="bud">{bud.map(([k, x], i) => <i style={{ flex: x, background: cols[i] }} title={k} />)}</div>
            <div className="bud-leg">{bud.map(([k, x], i) => <span><i style={{ background: cols[i] }} />{k.split(' (')[0].replace('Launch: ₹0 run-fee week + posters + wing contests', 'Launch').replace('DineCash rewards for Wing Pods & referrals', 'DineCash rewards')}<b>₹{(x / 1000).toFixed(x % 1000 ? 1 : 0)}k</b></span>)}</div>
          </div>
          <div className="card rv">
            <div className="card-t">Stage gates to the Goa cluster</div>
            <div className="gates">{[['Fill', '≥ 20 carts / run'], ['On-time', '≥ 92%'], ['Weekly repeat', '≥ 40%'], ['Contribution', '≥ ₹20 / cart'], ['NPS', '≥ 50']].map(([a, b]) => <div><b>{a}</b><span>{b}</span></div>)}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function CTA() {
  const [credits, setCredits] = useState(false);
  return (
    <section className="sx sx-orange cta" id="cta" data-nav="orange">
      <div className="wrap center">
        <Mark size={76} bg="#FFFFFF" fg="#FF5200" />
        <Words text="See it working." className="sx-h light xl" />
        <p className="lead light rv">The prototype runs the whole Dinner Run on simulated Swiggy MCP servers, with every JSON-RPC call visible.</p>
        <div className="cta-row rv">
          <a className="btn btn-white lg magnetic" href="#/app" data-demo="cta-app-2">Open the student app <Icon name="smartphone" size={18} /></a>
          <a className="btn btn-glass lg" href="#/partner" data-demo="cta-partner">Partner console</a>
          <a className="btn btn-glass lg" href="#/ops" data-demo="cta-ops">Ops & economics</a>
          <a className="btn btn-glass lg" href="#/insights" data-demo="cta-insights">Survey insights</a>
        </div>
      </div>
      <footer className="foot">
        <span>Concept prototype by Team Syntara (Samarth & Yogendra, Goa Institute of Management) for Swiggy Food for Thought 2.0. Restaurants, products, people and events are fictional. Not affiliated with or endorsed by Swiggy; not for public distribution.</span>
        <button className="linkish" onClick={() => setCredits(true)} data-demo="credits">Credits & data sources</button>
      </footer>
      {credits && <Credits onClose={() => setCredits(false)} />}
    </section>
  );
}

export function Credits({ onClose }) {
  const ph = photoCredits();
  return (
    <div className="dlg-back" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dlg wide" role="dialog" aria-modal="true" aria-label="Credits">
        <button className="dlg-x" onClick={onClose} aria-label="Close"><Icon name="x" size={18} /></button>
        <div className="kicker">Credits & data sources</div>
        <h3>Real data, openly licensed</h3>
        <ul className="cred">
          {GEO.attribution && Object.values(GEO.attribution).map((a) => <li>{a}</li>)}
          <li>Studio lighting: "Studio Small 09" HDRI by Poly Haven (CC0).</li>
          <li>Fonts: Bricolage Grotesque, Plus Jakarta Sans, JetBrains Mono (SIL Open Font License). Icons: Lucide (ISC).</li>
          <li>3D: three.js (MIT). Smooth scrolling: Lenis (MIT). Optional Google Photorealistic 3D Tiles via 3d-tiles-renderer (Apache-2.0), with your own key.</li>
        </ul>
        <div className="kicker" style={{ marginTop: '18px' }}>Food photos · Wikimedia Commons</div>
        <ul className="cred small">
          {ph.length ? ph.map((c) => <li><a href={c.page} target="_blank" rel="noopener">{c.title}</a> by {c.author} · <a href={c.license_url || c.page} target="_blank" rel="noopener">{c.license}</a></li>) : <li>No photos bundled in this build.</li>}
        </ul>
      </div>
    </div>
  );
}
