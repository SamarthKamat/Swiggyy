import { useStore } from '../../lib/store.js';
import { appStore, runStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { clock } from '../../lib/clock.js';
import { useTicker } from '../../lib/store.js';
import { Icon } from '../common.jsx';
import { WorldHost } from '../WorldHost.jsx';

export function Tracking() {
  useTicker(250);
  const run = useStore(runStore);
  const s = useStore(appStore, (x) => ({ tracking: x.run.tracking, timelapse: x.run.timelapse, arrived: x.run.arrived, order: x.checkout.order }));
  const idx = A.STAGES.findIndex((x) => x.key === run.stage);
  const km = 30 * (1 - A.routeAt(run.progress));
  const t = s.tracking || {};
  return (
    <div className="scr tracking">
      <div className="trk-map">
        <WorldHost mode="track" className="phone-world" snap />
        <button className="back glass" data-demo="back-home" onClick={() => setScreen('home')}><Icon name="arrow-left" size={20} /></button>
        <div className="trk-eta glass"><small>{run.progress >= 0.98 ? 'Arrived' : 'Arrives'}</small><b className="num">8:30 PM</b><span className="num">{clock.fmt()}</span></div>
        <div className="trk-chips"><span className="glass"><Icon name="thermometer" size={13} /> {t.temperatureC || 68}°C hot-box</span><span className="glass"><Icon name="route" size={13} /> {A.routeAt(run.progress) <= 0 ? '≈30 km' : `${km.toFixed(1)} km`} to go</span></div>
      </div>
      <div className="trk-sheet">
        <div className="trk-title"><b>{(A.STAGES[idx] || A.STAGES[0]).title}</b><small>Dinner Run · {t.run ? t.run.vehicle : 'EV cargo 3W · GA-03-EV-1182'}</small></div>
        <div className="trk-bar"><i style={{ width: `${run.progress * 100}%` }} /></div>
        <div className="stages">
          {A.STAGES.map((st, i) => (
            <div className={`stage ${i < idx ? 'done' : i === idx ? 'cur' : ''}`}>
              <span className="sg-dot">{i < idx || (i === idx && i === A.STAGES.length - 1) ? <Icon name="check" size={12} stroke={3} /> : null}</span>
              <div><b>{st.title}</b><small>{st.sub}</small></div>
              <span className="sg-t num">{st.time}</span>
            </div>
          ))}
        </div>
        <div className="trk-facts">
          <div><Icon name="package" size={16} /><b className="num">{(t.run && t.run.bagsOnboard) || 31}</b><small>pod bags on board</small></div>
          <div><Icon name="zap" size={16} /><b>EV</b><small>one van, three runs</small></div>
          <div><Icon name="user" size={16} /><b>Sanjay N.</b><small>run driver</small></div>
        </div>
        {!s.arrived
          ? <button className="btn dark block" data-demo="track-timelapse" disabled={s.timelapse} onClick={() => A.track('animate')}>{s.timelapse ? <span><Icon name="hourglass" size={16} /> Time-lapsing the run…</span> : <span><Icon name="play" size={16} /> Time-lapse to 8:30 PM</span>}</button>
          : <button className="btn primary block" data-demo="go-shelf" onClick={() => A.goShelf()}>Collect at the shelf · OTP 4821 <Icon name="arrow-right" size={16} /></button>}
      </div>
    </div>
  );
}
