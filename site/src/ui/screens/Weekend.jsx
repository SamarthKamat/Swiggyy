import { h } from 'preact';
import { useStore } from '../../lib/store.js';
import { appStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { DINEOUT, EVENTS } from '../../data/goa.js';
import { inr } from '../../lib/format.js';
import { clock } from '../../lib/clock.js';
import { Icon, Spinner } from '../common.jsx';

const DO = Object.fromEntries(DINEOUT.map((d) => [d.restaurantId, d]));
const EV = Object.fromEntries(EVENTS.map((e) => [e.eventId, e]));
const grad = (bg) => `linear-gradient(140deg, ${bg[0]}, ${bg[1]})`;
export function Weekend() {
  const w = useStore(appStore, (x) => x.weekend);
  const sel = w.selected && DO[w.selected];
  const day = w.days && w.days[w.day || 0];
  return (
    <div class="scr weekend">
      <div class="wk-head">
        <button class="back light" data-demo="back-home" onClick={() => (w.step === 'slots' ? A.backToResults() : setScreen('home'))}><Icon name="arrow-left" size={20} /></button>
        <div><b>Weekend Out</b><small>Dineout tables + Scenes events · for your pod</small></div>
      </div>
      {w.step === 'search' && (
        <div>
          <div class="wk-sec"><b>This weekend near North Goa</b><span class="tag scenes">Scenes</span></div>
          <div class="ev-rail">
            {(w.events || []).map((e) => { const m = EV[e.eventId] || {}; return (
              <div class="ev" style={{ background: grad(m.bg || ['#6D5DF6', '#312E81']) }}><Icon name={m.icon || 'ticket'} size={24} /><b>{e.title}</b><small>{e.venueName}</small><span class="ev-f"><span>{e.upcomingDate}</span><b class="num">{inr(e.price)}</b></span></div>); })}
            {!w.events.length && [0, 1].map(() => <div class="ev skel" />)}
          </div>
          <div class="wk-sec"><b>Tables with student deals</b><span class="tag dineout">Dineout</span></div>
          {(w.results || []).map((r) => { const m = DO[r.restaurantId] || {}; return (
            <button class="do-card" data-demo={`do-${r.restaurantId}`} onClick={() => A.pickDineout(r.restaurantId)}>
              <span class="do-art" style={{ background: grad(m.bg || ['#F59E0B', '#78350F']) }}><Icon name={m.icon || 'utensils'} size={26} /></span>
              <div><b>{r.name}</b><small>{r.cuisines.join(', ')} · {r.locality} · {inr(r.costForTwo)} for two</small><span class="deal"><Icon name="ticket" size={12} /> {r.offers[0]}</span></div>
              <span class="do-r"><span class="rate"><Icon name="star" size={11} /> {r.rating}</span><Icon name="chevron-right" size={16} /></span>
            </button>); })}
          {!w.results.length && [0, 1, 2].map(() => <div class="do-card skel" />)}
        </div>
      )}
      {(w.step === 'slots' || w.step === 'booking') && sel && (
        <div class="wk-slots">
          <div class="do-hero" style={{ background: grad(sel.bg) }}><Icon name={sel.icon} size={44} /><div><b>{sel.name}</b><small>{sel.cuisines.join(', ')} · {sel.locality} · {sel.highlights[0]}</small></div></div>
          <div class="days">{(w.days || []).slice(0, 5).map((d, i) => <button class={i === (w.day || 0) ? 'on' : ''} data-demo={`day-${i}`} onClick={() => A.pickDay(i)}><small>{d.weekday}</small><b class="num">{d.dateStr.slice(-2)}</b></button>)}</div>
          {!w.days.length && <div class="rs-loading"><Spinner /> get_available_slots…</div>}
          {day && ['Lunch', 'Dinner'].map((g) => (
            <div><div class="wk-sub">{g}</div>
              <div class="times">{day.slots.filter((x) => x.slotGroupName === g).map((x) => <button class={w.slot && w.slot.slotId === x.slotId ? 'on' : ''} data-demo={`time-${x.displayTime.replace(/[: ]/g, '')}`} onClick={() => A.pickSlot(x)}>{x.displayTime}<small>{x.deals[0].discountPercentage}% off</small></button>)}</div>
            </div>
          ))}
          <div class="deal-box"><Icon name="graduation-cap" size={18} /><div><b>Flat {sel.studentDeal}% off · Student deal</b><small>FREE booking · pay at the restaurant · table for your 4-person pod</small></div></div>
          <button class="btn primary block lg" data-demo="book" disabled={!w.slot || w.step === 'booking'} onClick={() => A.bookSlot()}>{w.step === 'booking' ? <span><Spinner size={14} /> book_table…</span> : `Book for 4${w.slot ? ' · ' + w.slot.displayTime : ''}`}</button>
        </div>
      )}
      {w.step === 'done' && w.booking && (
        <div class="wk-done pop">
          <span class="done-check"><Icon name="check" size={34} stroke={3} /></span>
          <b>Table for {w.booking.guestCount} confirmed</b>
          <small>{w.booking.restaurant} · {new Date(w.booking.reservationTime + 5.5 * 3600e3).toUTCString().slice(0, 11)} · {clock.fmt(w.booking.reservationTime)}</small>
          <div class="dn-cubby"><Icon name="ticket" size={16} /> {w.booking.deal} · booking <span class="mono">{w.booking.orderId}</span></div>
          <small class="faint">Next: add “{EVENTS[1].title}” for the pod via Scenes (place_event_order stays a dry run in live mode).</small>
          <button class="btn ghost block" data-demo="wk-home" onClick={() => setScreen('home')}>Back to tonight's runs</button>
        </div>
      )}
      <div style={{ height: 40 }} />
    </div>
  );
}
