// #/insights: every survey question (n = 173, GIM, 26–27 Nov 2026) plus the crosstabs that shaped CampusRun.

import { SURVEY, H, MODEL } from '../lib/model.js';
import XT from '../data/crosstabs.json';
import { Icon, Chip, CountUp, useInView } from './common.jsx';
import { HBars, StackBar, Heat, Line } from './charts.jsx';

const C = { o: '#FF5200', o2: '#FF8A4C', o3: '#FFC2A0', ink: '#14110F', g: '#1BA672', p: '#5B4BF5', m: '#B4179A', y: '#E89B0C', grey: '#CDBFB2' };
const pctRows = (arr, colors) => arr.map((x, i) => ({ label: x.label, pct: x.pct, color: colors ? colors[i] : undefined }));

function Card({ q, title, so, wide, children, tag }) {
  const [ref, v] = useInView({ threshold: 0.2 });
  return (
    <article ref={ref} className={`ins-card ${wide ? 'wide' : ''} ${v ? 'in' : ''}`}>
      <header><span className="ins-q">{q}</span><h3>{title}</h3>{tag && <Chip tone="soft">{tag}</Chip>}</header>
      <div className="ins-body">{typeof children === 'function' ? children(v) : children}</div>
      {so && <footer className="ins-so"><Icon name="arrow-right" size={15} /><span>{so}</span></footer>}
    </article>
  );
}

export function Insights() {
  const s = SURVEY;
  const hours = Object.entries(XT.perHour);
  const [hRef, hv] = useInView({ threshold: 0.2 });
  const featAvg = XT.featCount.reduce((a, n, i) => a + n * i, 0) / XT.featCount.reduce((a, b) => a + b, 0);
  return (
    <div className="console insights">
      <header className="ins-hero" ref={hRef}>
        <div>
          <span className="eyebrow">Primary research · Team Syntara</span>
          <h1>What 173 GIM students told us</h1>
          <p>Google Form, {s.window}. {H.hostel_pct}% live in the on-campus hostel at Sanquelim, about 30 km from the Mapusa restaurant cluster. Every number on this page comes from those responses.</p>
        </div>
        <div className="ins-kpis">
          {[[H.failed_or_abandoned_pct, '%', 'had a campus order fail, or abandoned the cart', C.o], [H.slot_yes_pct, '%', 'would order in a scheduled campus slot', C.g], [H.avg_gate_minutes, ' min', 'average gate walk + rider wait', C.p], [H.dinner_or_midnight_pct, '%', 'want a dinner or midnight window', C.m]].map(([v, u, l, c]) => (
            <div className="ins-kpi" style={{ '--c': c }}><b className="num"><CountUp to={v} d={1} start={hv} suffix={u} /></b><span>{l}</span></div>
          ))}
        </div>
      </header>

      <h2 className="ins-sec"><span>01</span> The problem is real and frequent</h2>
      <div className="ins-grid">
        <Card q="Q3" title="Ever had a campus order fail, or abandoned the cart?" so={`${H.unserviceable_pct}% were told "unserviceable": the restaurants exist, they are just outside the delivery radius. A scheduled run hub brings 18 of them in range.`}>
          {(v) => <HBars inView={v} data={pctRows(s.q3_failure, [C.o, C.o2, C.o3, C.grey])} max={60} labelW={240} />}
        </Card>
        <Card q="Q6" title="Biggest frustration when ordering" so="Gate wait and fee stack are 78% of answers. The OTP shelf removes the first, and the flat ₹15 run fee the second.">
          {(v) => <HBars inView={v} data={pctRows(s.q6_frustration, [C.o, C.o2, C.o3, C.grey])} max={50} labelW={230} />}
        </Card>
        <Card q="Q7" title="Time lost walking to the gate and waiting" so={`${H.gate_15plus_pct}% lose 15+ minutes per order. Average ${H.avg_gate_minutes} minutes.`}>
          <StackBar parts={s.q7_gate.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.o3, C.o2, C.o, '#C43E00'][i] }))} />
        </Card>
        <Card q="Q4" title="Why students order outside food (multi-select)" so="Mess fatigue and late-night hunger drive demand: the Dinner and Midnight runs are built around them.">
          {(v) => <HBars inView={v} data={pctRows(s.q4_reasons)} max={100} labelW={250} />}
        </Card>
      </div>

      <h2 className="ins-sec"><span>02</span> Students will wait for a slot if it's reliable and cheap</h2>
      <div className="ins-grid">
        <Card q="Q9" title="Would you order in a scheduled slot that always delivers?" so={`${H.slot_yes_pct}% say yes and only ${H.instant_only_pct}% insist on instant delivery. This is the core assumption of CampusRun.`} tag="core assumption">
          <StackBar parts={s.q9_slot.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.g, '#6FCF97', C.y, C.grey][i] }))} />
          <div className="ins-callout"><b className="num">{H.slot_yes_among_unserviceable_pct}%</b> of students who hit "unserviceable" would use it, and <b className="num">{H.slot_yes_among_fee_abandoners_pct}%</b> of those who abandoned over fees.</div>
        </Card>
        <Card q="Q8" title="Which windows would you use? (multi-select)" so="Three runs (6 PM, 8:30 PM, 11:45 PM) cover the windows students asked for. Lunch is served by the mess.">
          {(v) => <HBars inView={v} data={pctRows(s.q8_windows, [C.grey, '#F59E0B', C.o, '#6D5DF6'])} max={100} labelW={230} />}
        </Card>
        <Card q="Q10" title="How often would you order?" so={`${H.weekly_intent_pct}% weekly. Stated ${H.stated_orders_per_week} orders a week, which we discount to ${H.calibrated_orders_per_week} for the model.`}>
          <StackBar parts={s.q10_freq.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.o, C.o2, C.o3, C.grey][i] }))} />
        </Card>
        <Card q="Q5" title="Typical spend per meal" so={`Average ₹${H.avg_spend_inr}. On a ₹235 meal today's fee stack adds about ₹60, or 26%. A ₹15 run fee is 6%.`}>
          <StackBar parts={s.q5_spend.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.o3, C.o2, C.o, '#C43E00'][i] }))} />
        </Card>
      </div>

      <h2 className="ins-sec"><span>03</span> What they want in the product</h2>
      <div className="ins-grid">
        <Card q="Q11" title="Features they would use (multi-select)" so={`Every feature in the prototype maps to one of these. Students picked ${featAvg.toFixed(1)} features on average.`} wide>
          {(v) => (
            <div className="ins-two">
              <HBars inView={v} data={pctRows(s.q11_features, [C.o, C.m, C.g, '#7C5CFF', C.y])} max={100} labelW={260} />
              <div className="ins-mini">
                <small>Number of features picked</small>
                <div className="ins-cols">{XT.featCount.map((n, i) => <span><i style={{ height: v ? `${(n / 61) * 100}%` : 0 }} /><b className="num">{n}</b><em>{i}</em></span>)}</div>
              </div>
            </div>
          )}
        </Card>
        <Card q="Q12" title="Would you order healthy / high-protein meals in these slots?" so={`${H.healthy_any_pct}% would order them at least occasionally: Run Menu has a Protein collection and Run Captain can plan for macros.`}>
          <StackBar parts={s.q12_healthy.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.g, '#6FCF97', C.grey][i] }))} />
        </Card>
        <Card q="Q1–Q2" title="Who answered" so="Consistent across all four programmes, so this is not one batch's preference.">
          <StackBar parts={s.programs.map((x, i) => ({ label: x.label.replace('PGDM – ', '').replace('PGDM (Core)', 'PGDM Core'), pct: x.pct, color: [C.ink, '#4A403A', '#7D7069', '#B5A89E'][i] }))} />
          <div style={{ height: 14 }} />
          <StackBar parts={s.stay.map((x, i) => ({ label: x.label, pct: x.pct, color: [C.o, C.grey][i] }))} h={30} />
        </Card>
      </div>

      <h2 className="ins-sec"><span>04</span> Crosstabs that shaped the design</h2>
      <div className="ins-grid">
        <Card q="X1" title="Slot acceptance × order frequency (respondents)" so={`Heavy users want it most: ${XT.slotXfreq[0][0]} of the ${XT.slotXfreq.reduce((a, r) => a + r[0], 0)} people ordering 3+ times a week said "Definitely". They are ${H.heavy_users_pct}% of students but ${H.heavy_users_share_of_volume_pct}% of stated volume.`}>
          <Heat rows={XT.slotShort} cols={XT.freqShort} values={XT.slotXfreq} title="slot ↓ · freq →" />
        </Card>
        <Card q="X2" title="Slot acceptance by what went wrong last time" so="Every failure group says yes at 65% or more: a scheduled run fixes all three failure modes.">
          <div className="ins-groups">
            {XT.slotByFail.map((r) => (
              <div className="ig-row"><span className="ig-l">{r.label}<small>n = {r.n}</small></span>
                <span className="ig-bars"><i className="a" style={{ width: `${r.yes}%` }}><b className="num">{r.yes}%</b></i><i className="b" style={{ width: `${r.definitely}%` }}><b className="num">{r.definitely}%</b></i></span></div>
            ))}
            <div className="ig-leg"><span><i className="a" />yes (definitely + probably)</span><span><i className="b" />definitely</span></div>
          </div>
        </Card>
        <Card q="X3" title="Which windows go together (% of all students)" so={`${XT.winCo[2][3]}% want both Dinner and Midnight, so one van does two runs a night with the same crew.`}>
          <Heat rows={XT.winLabels} cols={XT.winLabels} values={XT.winCo} fmt={(v) => `${v}`} color="91,75,245" title="% of 173" />
        </Card>
        <Card q="X4" title="Gate wait × biggest frustration (respondents)" so="Gate hassle and fees split the complaints at every wait length, so the fix has to cover both: the OTP shelf for the walk and the flat ₹15 run fee for the stack.">
          <Heat rows={XT.gateLabels.map((g) => `${g} min`)} cols={XT.fruLabels} values={XT.gateXfru} title="wait ↓" />
        </Card>
        <Card q="X5" title="Feature demand by frustration (% who want each feature)" so="Wing Pod is first or second in every group. Students whose main complaint is fees want the AI planner more (62% vs 52% for gate wait), because it plans to a budget." wide>
          <Heat rows={XT.featByFrustration.map((r) => `${r.label} (${r.n})`)} cols={XT.featLabels} values={XT.featByFrustration.map((r) => r.values)} fmt={(v) => `${v}%`} max={100} color="27,166,114" />
        </Card>
        <Card q="X6" title="By programme" so="Demand holds in every programme, between 76% and 86% slot acceptance.">
          <table className="tbl compact">
            <thead><tr><th>Programme</th><th>n</th><th>Slot yes</th><th>Weekly</th><th>Unserviceable</th></tr></thead>
            <tbody>{XT.byProgram.map((r) => <tr><td>{r.label}</td><td className="num">{r.n}</td><td className="num">{r.slotYes}%</td><td className="num">{r.weekly}%</td><td className="num">{r.unserviceable}%</td></tr>)}</tbody>
          </table>
        </Card>
      </div>

      <h2 className="ins-sec"><span>05</span> From stated intent to the model</h2>
      <div className="ins-grid">
        <Card q="M1" title="Calibrating demand" so={`The model uses ${H.calibrated_orders_per_week} orders a week, not ${H.stated_orders_per_week}: 44% lower than stated, to stay conservative.`} wide>
          <div className="calib">
            {[[`${s.n}`, 'responses'], [`${H.slot_yes_pct}%`, 'say yes to a slot'], [`${H.stated_orders_per_week}`, 'stated orders / week'], [`× 0.7 · 0.3 · 0.1`, 'weights: Definitely · Probably · Maybe'], [`${H.calibrated_orders_per_week}`, 'calibrated orders / week'], [`${MODEL.scenarios.base.carts_per_run}`, 'carts per run at 70% reach']].map(([a, b], i) => (
              <div className="cb"><b className="num">{a}</b><span>{b}</span>{i < 5 && <Icon name="chevron-right" size={18} />}</div>
            ))}
          </div>
        </Card>
        <Card q="M2" title="When responses came in" so="Two peaks: the night it launched (9–11 PM) and the next afternoon. The night peak matches the Dinner and Midnight runs.">
          <Line points={hours.map((x, i) => [i, x[1]])} w={560} h={220} zero={false} fmtX={(i) => (hours[Math.round(i)] ? hours[Math.round(i)][0].slice(6) : '')} fmtY={(v) => Math.round(v)} xLabel="hour (IST)" color="#5B4BF5" />
        </Card>
      </div>
      <p className="ins-method"><Icon name="info" size={15} /> Method: self-reported Google Form, single campus, convenience sample (n = {s.n}). Stated intent is discounted before use. Multi-select questions add up to more than 100%.</p>
    </div>
  );
}
