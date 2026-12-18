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
    <div className="scr weekend">
      <div className="wk-head">
        <button className="back light" data-demo="back-home" onClick={() => (w.step === 'slots' ? A.backToResults() : setScreen('home'))}><Icon name="arrow-left" size={20} /></button>
        <div><b>Weekend Out</b><small>Dineout tables + Scenes events · for your pod</small></div>
      </div>
      {w.step === 'search' && (
        <div>
          <div className="wk-sec"><b>This weekend near North Goa</b><span className="tag scenes">Scenes</span></div>
          <div className="ev-rail">
            {(w.events || []).map((e) => { const m = EV[e.eventId] || {}; return (
              <div className="ev" style={{ background: grad(m.bg || ['#6D5DF6', '#312E81']) }}><Icon name={m.icon || 'ticket'} size={24} /><b>{e.title}</b><small>{e.venueName}</small><span className="ev-f"><span>{e.upcomingDate}</span><b className="num">{inr(e.price)}</b></span></div>); })}
            {!w.events.length && [0, 1].map(() => <div className="ev skel" />)}
          </div>
          <div className="wk-sec"><b>Tables with student deals</b><span className="tag dineout">Dineout</span></div>
          {(w.results || []).map((r) => { const m = DO[r.restaurantId] || {}; return (
            <button className="do-card" data-demo={`do-${r.restaurantId}`} onClick={() => A.pickDineout(r.restaurantId)}>
              <span className="do-art" style={{ background: grad(m.bg || ['#F59E0B', '#78350F']) }}><Icon name={m.icon || 'utensils'} size={26} /></span>
              <div><b>{r.name}</b><small>{r.cuisines.join(', ')} · {r.locality} · {inr(r.costForTwo)} for two</small><span className="deal"><Icon name="ticket" size={12} /> {r.offers[0]}</span></div>
              <span className="do-r"><span className="rate"><Icon name="star" size={11} /> {r.rating}</span><Icon name="chevron-right" size={16} /></span>
            </button>); })}
          {!w.results.length && [0, 1, 2].map(() => <div className="do-card skel" />)}
        </div>
      )}
      {(w.step === 'slots' || w.step === 'booking') && sel && (
        <div className="wk-slots">
          <div className="do-hero" style={{ background: grad(sel.bg) }}><Icon name={sel.icon} size={44} /><div><b>{sel.name}</b><small>{sel.cuisines.join(', ')} · {sel.locality} · {sel.highlights[0]}</small></div></div>
          <div className="days">{(w.days || []).slice(0, 5).map((d, i) => <button className={i === (w.day || 0) ? 'on' : ''} data-demo={`day-${i}`} onClick={() => A.pickDay(i)}><small>{d.weekday}</small><b className="num">{d.dateStr.slice(-2)}</b></button>)}</div>
          {!w.days.length && <div className="rs-loading"><Spinner /> get_available_slots…</div>}
          {day && ['Lunch', 'Dinner'].map((g) => (
            <div><div className="wk-sub">{g}</div>
              <div className="times">{day.slots.filter((x) => x.slotGroupName === g).map((x) => <button className={w.slot && w.slot.slotId === x.slotId ? 'on' : ''} data-demo={`time-${x.displayTime.replace(/[: ]/g, '')}`} onClick={() => A.pickSlot(x)}>{x.displayTime}<small>{x.deals[0].discountPercentage}% off</small></button>)}</div>
            </div>
          ))}
          <div className="deal-box"><Icon name="graduation-cap" size={18} /><div><b>Flat {sel.studentDeal}% off · Student deal</b><small>FREE booking · pay at the restaurant · table for your 4-person pod</small></div></div>
          <button className="btn primary block lg" data-demo="book" disabled={!w.slot || w.step === 'booking'} onClick={() => A.bookSlot()}>{w.step === 'booking' ? <span><Spinner size={14} /> book_table…</span> : `Book for 4${w.slot ? ' · ' + w.slot.displayTime : ''}`}</button>
        </div>
      )}
      {w.step === 'done' && w.booking && (
        <div className="wk-done pop">
          <span className="done-check"><Icon name="check" size={34} stroke={3} /></span>
          <b>Table for {w.booking.guestCount} confirmed</b>
          <small>{w.booking.restaurant} · {new Date(w.booking.reservationTime + 5.5 * 3600e3).toUTCString().slice(0, 11)} · {clock.fmt(w.booking.reservationTime)}</small>
          <div className="dn-cubby"><Icon name="ticket" size={16} /> {w.booking.deal} · booking <span className="mono">{w.booking.orderId}</span></div>
          <small className="faint">Next: add “{EVENTS[1].title}” for the pod via Scenes (place_event_order stays a dry run in live mode).</small>
          <button className="btn ghost block" data-demo="wk-home" onClick={() => setScreen('home')}>Back to tonight's runs</button>
        </div>
      )}
      <div style={{ height: 40 }} />
    </div>
  );
}
