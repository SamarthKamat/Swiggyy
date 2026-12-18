import { useEffect, useRef } from 'react';
import { useStore } from '../../lib/store.js';
import { appStore, patchApp, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { SERVERS } from '../../mcp/index.js';
import { inr } from '../../lib/format.js';
import { Icon, Veg, Spinner, Avatar } from '../common.jsx';

const SUGGEST = ['Dinner for 4 under ₹900, 1 non-veg', 'Midnight snacks for 3 under ₹450', 'High-protein dinner for 2 under ₹600'];
function PlanCard({ plan }) {
  const under = plan.budget - plan.total;
  return (
    <div className="plan pop" data-demo="captain-plan">
      <div className="pl-head">
        <div><small>One cart · {plan.slotName}</small><b>{plan.restaurant.name}</b></div>
        <span className="pl-rate"><Icon name="star" size={12} /> {plan.restaurant.rating}</span>
      </div>
      <div className="pl-lines">
        {plan.lines.map((l) => <div className="pl-line"><Veg veg={l.isVeg} size={13} /><span>{l.qty} × {l.name}</span><b className="num">{inr(l.price * l.qty)}</b></div>)}
      </div>
      <div className="pl-bill">
        <div><span>Food</span><b className="num">{inr(plan.food)}</b></div>
        <div><span>GST (5%)</span><b className="num">{inr(plan.gst)}</b></div>
        <div><span>Run fee · ₹15 × {plan.people} meals</span><b className="num">{inr(plan.runFee)}</b></div>
        <div className="pl-tot"><span>All-in for {plan.people}</span><b className="num">{inr(plan.total)}</b></div>
        <div className="pl-under"><Icon name="circle-check" size={14} /> {inr(under)} under your ₹{plan.budget} budget · saves {inr(plan.feesSaved)} in fees</div>
      </div>
      <div className="pl-split">
        <small>Per-person UPI split (own dish + equal share of GST and run fees)</small>
        <div className="pl-people">
          {plan.split.map((p) => <div className="pl-p"><Avatar m={p} size={30} /><span>{p.name}</span><b className="num">{inr(p.amount)}</b>{p.diet === 'nonveg' && <Veg veg={false} size={11} />}</div>)}
        </div>
      </div>
      {plan.addOn && (
        <button className={`pl-addon ${plan.addOn.include ? 'on' : ''}`} data-demo="captain-addon" onClick={A.toggleAddOn}>
          <span className="pa-ic"><Icon name="cup-soda" size={16} /></span>
          <span><b>+ {plan.addOn.qty} × {plan.addOn.name}</b><small>Instamart · rides in the same van · {inr(plan.addOn.price * plan.addOn.qty)}</small></span>
          <span className="tog"><i /></span>
        </button>
      )}
      <div className="pl-compared">
        {plan.compared.map((c) => <span className={`pc ${c.chosen ? 'win' : ''} ${c.feasible ? '' : 'no'}`}>{c.chosen && <Icon name="check" size={12} stroke={3} />}{c.name}<b className="num">{c.feasible ? inr(c.total) : '✕'}</b></span>)}
      </div>
      <button className="btn primary block" data-demo="captain-accept" onClick={A.acceptPlan}>Accept &amp; open a Wing Pod <Icon name="users" size={16} /></button>
    </div>
  );
}
export function Captain() {
  const c = useStore(appStore, (s) => s.captain);
  const box = useRef(null);
  useEffect(() => { const el = box.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }); }, [c.messages.length, c.steps.length, c.status, c.steps.map((x) => x.state).join()]);
  const send = (t) => { const text = (t || c.input || '').trim(); if (text) A.runCaptain(text, { typing: false }); };
  return (
    <div className="scr captain">
      <div className="cap-head">
        <button className="back dark" data-demo="back-home" onClick={() => setScreen('home')}><Icon name="arrow-left" size={20} /></button>
        <span className="cap-av"><Icon name="sparkles" size={18} /></span>
        <div><b>Run Captain</b><small>AI planner · Swiggy Food + Instamart MCP</small></div>
      </div>
      <div className="cap-body" ref={box}>
        {!c.messages.length && (
          <div className="cap-intro">
            <div className="ci-orb"><Icon name="wand-sparkles" size={28} /></div>
            <b>Tell me the crew, the budget and the cravings.</b>
            <small>I search Run-Ready kitchens, read menus, and build one cart that fits everyone, all-in with the run fee.</small>
            <div className="ci-sugg">{SUGGEST.map((t, i) => <button data-demo={`captain-suggest-${i}`} onClick={() => send(t)}>{t}</button>)}</div>
          </div>
        )}
        {c.messages.map((m) => m.role === 'user'
          ? <div className="msg user pop">{m.text}</div>
          : <div className="msg ai pop"><span className="ai-dot"><Icon name="sparkles" size={12} /></span><div>{m.text}</div></div>)}
        {c.steps.length > 0 && (
          <div className="steps">
            {c.steps.map((st) => (
              <div className={`step ${st.state}`} style={{ '--c': (SERVERS[st.server] || {}).color }}>
                <span className="st-ic">{st.state === 'run' ? <Spinner size={13} /> : <Icon name="check" size={13} stroke={3} />}</span>
                <span className="st-t">{st.text}{st.note && <small>{st.note}</small>}</span>
                <span className="st-tool mono">{st.server}.{st.tool}</span>
              </div>
            ))}
          </div>
        )}
        {c.status === 'thinking' && !c.steps.length && <div className="msg ai typing"><span className="ai-dot"><Icon name="sparkles" size={12} /></span><div className="dots"><i /><i /><i /></div></div>}
        {c.plan && <PlanCard plan={c.plan} />}
        <div style={{ height: 16 }} />
      </div>
      <div className="cap-input">
        <input data-demo="captain-input" value={c.input} placeholder="Dinner for 4 under ₹900, 1 non-veg" onChange={(e) => patchApp((s) => ({ captain: { ...s.captain, input: e.currentTarget.value } }))} onKeyDown={(e) => e.key === 'Enter' && send()} />
        <button className={`send ${c.input ? 'on' : ''}`} data-demo="captain-send" onClick={() => send()}>{c.status === 'typing' || c.status === 'thinking' ? <Spinner size={16} /> : <Icon name="send" size={18} />}</button>
      </div>
    </div>
  );
}
