import { useStore, useTicker } from '../../lib/store.js';
import { appStore } from '../../state.js';
import * as A from '../../app/actions.js';
import { RUN_SLOTS, RESTAURANT_BY_ID, STUDENT } from '../../data/goa.js';
import { clock, fmtCountdown } from '../../lib/clock.js';
import { Icon, Avatar, Spinner } from '../common.jsx';
import { cover } from '../../lib/photos.js';

const SLOT_META = Object.fromEntries(RUN_SLOTS.map((s) => [s.slotId, s]));
export function SlotCard({ s, selected, onClick, compact = false }) {
  useTicker(500);
  const m = SLOT_META[s.slotId]; const now = clock.now();
  const ms = s.cutoffAt - now; const closed = ms <= 0;
  const fill = Math.min(1, s.cartsBooked / s.capacity);
  return (
    <button className={`slot ${selected ? 'sel' : ''} ${closed ? 'closed' : ''} ${compact ? 'compact' : ''}`} style={{ '--c': m.hex }} onClick={onClick} data-demo={`slot-${m.kind}`}>
      <div className="slot-top"><span className="slot-ic"><Icon name={m.icon} size={16} /></span><span className="slot-name">{m.name.replace(/ Run$/, '')}</span>{selected && <Icon name="circle-check" size={16} className="slot-check" />}</div>
      <div className="slot-time num">{clock.fmt(s.arrivesAt).replace(' PM', '')}<small>PM</small></div>
      <div className="slot-cut">{closed ? (s.status === 'DELIVERED' ? 'Delivered' : 'Cut-off passed') : <span>Cut-off in <b className="num">{fmtCountdown(ms)}</b></span>}</div>
      <div className="fill"><i style={{ width: `${fill * 100}%` }} /></div>
      <div className="slot-fill num">{s.cartsBooked}/{s.capacity} carts</div>
    </button>
  );
}
export function Home() {
  const s = useStore(appStore, (x) => ({ slots: x.slots, slotId: x.slotId, restaurants: x.restaurants, loading: x.restaurantsLoading, runInfo: x.runInfo, pod: x.pod }));
  const protein = s.restaurants.filter((r) => r.badges.includes('EatRight')).length;
  const celeb = s.restaurants.filter((r) => r.badges.includes('Celebration')).length;
  return (
    <div className="scr home">
      <div className="hm-head">
        <div className="hm-loc"><Icon name="map-pin" size={18} className="o" /><div><b>GIM Gate Shelf <Icon name="chevron-down" size={14} /></b><small>{STUDENT.hostel} · Sanquelim</small></div></div>
        <Avatar m={{ initials: STUDENT.initials, color: '#14110F' }} size={36} />
      </div>
      <div className="hm-sec-t"><b>Tonight's runs</b><span className="live"><i />live</span></div>
      <div className="slots">
        {s.slots.length ? s.slots.map((x) => <SlotCard s={x} selected={x.slotId === s.slotId} onClick={() => A.selectSlot(x.slotId)} />) : <div className="skel" style={{ height: 150 }} />}
      </div>
      <div className="fee-strip">
        <div><b className="num">₹15</b> run fee per meal</div>
        <div className="fee-old"><s className="num">≈₹60</s> delivery + platform + small-cart fees</div>
      </div>
      <button className="captain-cta" data-demo="home-captain" onClick={() => A.runCaptain(A.DEFAULT_PROMPT)}>
        <span className="cc-ic"><Icon name="sparkles" size={20} /></span>
        <span className="cc-t"><b>Ask Run Captain</b><small>“{A.DEFAULT_PROMPT}”</small></span>
        <Icon name="arrow-right" size={18} />
      </button>
      <div className="hm-sec-t"><b>Run Menu</b><small>{s.restaurants.length || 18} Run-Ready kitchens · Mapusa &amp; Panaji</small></div>
      <div className="rail">
        {s.loading && [0, 1, 2].map(() => <div className="rcard skel" />)}
        {!s.loading && s.restaurants.slice(0, 8).map((r) => {
          const R = RESTAURANT_BY_ID[r.id] || {};
          return (
            <button className="rcard" data-demo={`rest-${r.id}`} onClick={() => A.openRestaurant(r.id)}>
              <div className={`rc-art ${cover(r.id) ? 'ph' : ''}`} style={cover(r.id) ? { backgroundImage: `url(${cover(r.id)})` } : { background: `linear-gradient(135deg, ${(R.bg || ['#FF7A2F'])[0]}, ${(R.bg || ['', '#E23D00'])[1]})` }}>{!cover(r.id) && <Icon name={R.icon || 'utensils'} size={34} stroke={1.6} />}{r.badges.includes('EatRight') && <span className="rc-tag">EatRight</span>}</div>
              <b>{r.name}</b>
              <small><Icon name="star" size={11} className="star" /> {r.avgRating} · {r.cuisines.slice(0, 2).join(', ')}</small>
              <small className="rc-run">Prep {R.prepMins || 18} min · {r.areaName}</small>
            </button>
          );
        })}
      </div>
      <div className="collections">
        <div className="coll protein"><Icon name="dumbbell" size={20} /><b>Protein Run</b><small>{protein || 4} EatRight kitchens · 82.7% want healthy</small></div>
        <div className="coll celeb"><Icon name="party-popper" size={20} /><b>Celebration Run</b><small>Cakes for the midnight birthday · {celeb || 3} bakers</small></div>
      </div>
      <button className="pod-card" data-demo="home-pod" onClick={() => (s.pod ? A.podInviteAndJoin() : A.runCaptain(A.DEFAULT_PROMPT))}>
        <div className="pc-av">{['#FF5200', '#5B4BF5', '#1BA672', '#B4179A'].map((c, i) => <span style={{ background: c, zIndex: 4 - i }}>{'ARKM'[i]}</span>)}</div>
        <div><b>Wing Pod · Block C, Wing 2</b><small>One cart for the wing, automatic UPI split</small></div>
        <Icon name="chevron-right" size={18} />
      </button>
      <button className="weekend-card" data-demo="home-weekend" onClick={() => A.loadWeekend()}>
        <div><b>Weekend Out</b><small>Panaji tables with 20% student deals + live events</small></div>
        <span className="wk-ic"><Icon name="ticket" size={22} /></span>
      </button>
      <div style={{ height: 90 }} />
    </div>
  );
}
