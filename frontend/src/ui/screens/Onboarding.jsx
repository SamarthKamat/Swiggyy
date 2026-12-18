import { useStore } from '../../lib/store.js';
import { appStore } from '../../state.js';
import * as A from '../../app/actions.js';
import { RUN_SLOTS } from '../../data/goa.js';
import { Icon, Mark, Spinner } from '../common.jsx';

function Step({ n, done, busy, title, sub, action }) {
  return (
    <div className={`ob-step ${done ? 'done' : ''} ${busy ? 'busy' : ''}`}>
      <span className="ob-n">{done ? <Icon name="check" size={16} stroke={3} /> : busy ? <Spinner size={16} /> : n}</span>
      <div className="ob-st"><b>{title}</b><small>{sub}</small></div>
      {action}
    </div>
  );
}
export function Onboarding() {
  const ob = useStore(appStore, (s) => s.onboard);
  return (
    <div className="scr onboarding">
      <div className="ob-hero">
        <div className="ob-orbit" />
        <Mark size={68} bg="#FFFFFF" fg="#FF5200" />
        <div className="ob-brand"><span>Swiggy</span>CampusRun</div>
        <div className="ob-tag">Three runs a day.<br />Every campus in range.</div>
      </div>
      <div className="ob-body">
        <Step n={1} done={ob.verified} busy={ob.verifying} title="Verify with Student Rewards"
          sub={ob.verified ? 'GIM · PGDM 2026–28 · Ananya K.' : 'Unlocks student pricing and Wing Pods'}
          action={!ob.verified && !ob.verifying && <button className="btn sm dark" data-demo="onboard-verify" onClick={A.onboardVerify}>Verify</button>} />
        <Step n={2} done={ob.inRange} busy={ob.locating} title="Find my campus"
          sub={ob.located ? 'Goa Institute of Management · Sanquelim' : 'Uses your hostel address'}
          action={ob.verified && !ob.located && !ob.locating && <button className="btn sm dark" data-demo="onboard-locate" onClick={A.onboardLocate}>Detect</button>} />
        {ob.located && (
          <div className="ob-card bad pop">
            <Icon name="map-pin" size={18} />
            <div><b>Outside the on-demand radius</b><small>{ob.unserviceableMsg || '0 restaurants deliver here on demand'}. Your nearest kitchens are ≈30 km away in Mapusa.</small></div>
          </div>
        )}
        {ob.inRange && (
          <div className="ob-card good pop">
            <Icon name="route" size={18} />
            <div><b>CampusRun puts {ob.runMenuCount || 18} restaurants in range</b><small>One EV van brings them from the Mapusa Run Hub on three scheduled runs:</small>
              <div className="ob-slots">{RUN_SLOTS.map((s) => <span style={{ '--c': s.hex }}><Icon name={s.icon} size={13} />{s.name.replace(' Run', '')} {s.time[0] > 12 ? s.time[0] - 12 : s.time[0]}:{String(s.time[1]).padStart(2, '0')}</span>)}</div>
            </div>
          </div>
        )}
      </div>
      <div className="ob-cta">
        <button className="btn primary block lg" disabled={!ob.inRange} data-demo="onboard-finish" onClick={A.finishOnboarding}>See tonight's runs <Icon name="arrow-right" size={18} /></button>
        <small>Flat ₹15 run fee per meal · no delivery, platform or small-cart fees</small>
      </div>
    </div>
  );
}
