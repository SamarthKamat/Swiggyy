import { useStore } from '../../lib/store.js';
import { appStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { Icon, Spinner } from '../common.jsx';
import { WorldHost } from '../WorldHost.jsx';

export function Shelf() {
  const sh = useStore(appStore, (x) => x.shelf);
  const c = sh.cubby || { cubby: 'C-14', otp: '4821', shelf: 'GIM Main Gate Shelf', holdMins: 45 };
  const open = sh.state === 'open';
  return (
    <div className="scr shelf">
      <div className="sh-3d">
        <WorldHost mode="shelf" className="phone-world" snap />
        <button className="back glass" data-demo="back-track" onClick={() => setScreen('tracking')}><Icon name="arrow-left" size={20} /></button>
        <div className={`cub-tag glass ${open ? 'open' : ''}`}><Icon name={open ? 'unlock' : 'lock'} size={14} /> Cubby <b>{c.cubby}</b></div>
      </div>
      <div className="sh-body">
        {!open ? (
          <div>
            <div className="sh-h"><b>Your food is in cubby {c.cubby}</b><small>{c.shelf} · held hot for {c.holdMins} min</small></div>
            <div className={`otp ${sh.error ? 'err' : ''} ${sh.state === 'unlocking' ? 'ok' : ''}`}>
              {[0, 1, 2, 3].map((i) => <span className={sh.entered[i] ? 'f' : ''}>{sh.entered[i] || ''}</span>)}
            </div>
            <div className="otp-hint">{sh.state === 'unlocking' ? <span><Spinner size={13} /> Unlocking…</span> : sh.error ? 'Wrong OTP, try again' : <span>OTP sent by SMS · <button className="link" data-demo="otp-autofill" onClick={A.openShelf}>autofill 4821</button></span>}</div>
            <div className="keypad">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => k === '' ? <span /> : <button data-demo={`otp-${k === '⌫' ? 'del' : k}`} onClick={() => (k === '⌫' ? A.clearOtp() : A.enterOtpDigit(k))}>{k}</button>)}
            </div>
          </div>
        ) : (
          <div className="collected pop">
            <span className="done-check"><Icon name="check" size={34} stroke={3} /></span>
            <b>Collected in {sh.collectedIn}</b>
            <small>No gate walk, no rider wait. GIM students told us the gate costs them <b>16.2 min</b> per order.</small>
            <div className="col-stats"><div><b className="num">−13.2</b><small>min per order</small></div><div><b className="num">₹45</b><small>saved per meal</small></div><div><b className="num">4/4</b><small>pod meals hot</small></div></div>
            <div className="rate">{[1, 2, 3, 4, 5].map((i) => <Icon name="star" size={24} className="on" />)}</div>
            <button className="btn ghost block" data-demo="go-weekend" onClick={() => A.loadWeekend()}>Plan the weekend <Icon name="ticket" size={16} /></button>
          </div>
        )}
      </div>
    </div>
  );
}
