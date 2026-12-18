import { useStore } from '../../lib/store.js';
import { appStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { POD_MEMBERS } from '../../data/goa.js';
import { inr } from '../../lib/format.js';
import { Icon, Avatar, Spinner, FakeQR, Veg } from '../common.jsx';

const STATUS = { CAPTAIN_PAYS: ['You pay at checkout', 'cap'], LINK_SENT: ['UPI link sent', 'sent'], PAID: ['Paid', 'paid'] };
export function Pod() {
  const s = useStore(appStore, (x) => ({ pod: x.pod, lines: x.podLines, plan: x.captain.plan }));
  if (!s.pod) {
    return (
      <div className="scr pod empty">
        <div className="pod-empty"><Icon name="users" size={40} /><b>Start a Wing Pod</b><small>Run Captain plans one cart for your wing; everyone pays their share by UPI.</small>
          <button className="btn primary" data-demo="pod-start" onClick={() => A.podInviteAndJoin()}>Plan with Run Captain</button></div>
      </div>
    );
  }
  const joined = new Set((s.pod.members || []).map((m) => m.id));
  const lineOf = (id) => (s.lines || []).find((l) => l.memberId === id);
  const total = (s.lines || []).reduce((a, b) => a + b.amount, 0) || (s.plan && s.plan.total) || 0;
  const paid = (s.lines || []).filter((l) => l.status === 'PAID').length;
  return (
    <div className="scr pod">
      <div className="pod-head">
        <button className="back" data-demo="back-home" onClick={() => setScreen('home')}><Icon name="arrow-left" size={20} /></button>
        <div><small>Wing Pod · {s.pod.podId}</small><b>{s.pod.wing}</b></div>
        <span className="pod-run"><Icon name="utensils" size={13} /> Dinner Run</span>
      </div>
      <div className="invite">
        <FakeQR seed={2030} size={104} />
        <div className="inv-t">
          <b>Invite your wing</b>
          <small className="mono">{(s.pod.inviteLink || '').replace('https://', '')}</small>
          <button className={`btn sm ${s.pod.shared ? 'ghost' : 'primary'}`} data-demo="pod-invite" onClick={() => A.podInviteAndJoin()}>{s.pod.shared ? <span><Icon name="check" size={14} /> Shared to wing group</span> : <span><Icon name="send" size={14} /> Share invite</span>}</button>
          <small className="closes"><Icon name="clock" size={12} /> {s.pod.closesAt}</small>
        </div>
      </div>
      <div className="pod-sec"><b>Members</b><span>{joined.size}/4 joined</span></div>
      <div className="members">
        {POD_MEMBERS.map((m) => {
          const j = joined.has(m.id); const l = lineOf(m.id); const st = l && STATUS[l.status];
          return (
            <div className={`member ${j ? 'in' : 'wait'} ${s.pod.lastJoined === m.id ? 'just' : ''}`}>
              <Avatar m={m} size={40} ring={j} />
              <div className="mb-t"><b>{m.name}{m.you && <em>captain</em>}</b><small>{l ? <span><Veg veg={m.diet !== 'nonveg'} size={10} /> {l.item}</span> : j ? 'Joined · picking…' : s.pod.inviting ? 'Invite delivered…' : 'Not joined yet'}</small></div>
              <div className="mb-r">{l ? <span><b className="num">{inr(l.amount)}</b><span className={`mb-st ${st[1]}`}>{st[0]}</span></span> : j ? <Spinner size={14} /> : <Icon name="clock" size={16} className="faint" />}</div>
            </div>
          );
        })}
      </div>
      {s.lines && (
        <div className="split-card pop">
          <div className="sc-row"><span>Pod total (food + GST + ₹15 × 4 run fee)</span><b className="num">{inr(total)}</b></div>
          <div className="sc-bar">{s.lines.map((l) => <i className={l.status === 'PAID' ? 'paid' : l.status === 'CAPTAIN_PAYS' ? 'cap' : ''} style={{ flex: l.amount, background: (POD_MEMBERS.find((m) => m.id === l.memberId) || {}).color }} />)}</div>
          <small>Each pays their own dish plus an equal share of GST and run fees. split_bill sends UPI pay links: no VPA collection, no chasing.</small>
          <div className="sc-paid"><Icon name="check-check" size={15} /> {paid}/3 friends paid back</div>
        </div>
      )}
      <div className="pod-actions">
        <button className="btn ghost" data-demo="pod-instamart" onClick={() => A.loadInstamart()}><Icon name="shopping-bag" size={16} /> Add Instamart</button>
        <button className="btn primary" data-demo="pod-checkout" onClick={() => A.goCheckout()} disabled={!s.lines}>Checkout <Icon name="arrow-right" size={16} /></button>
      </div>
      <div style={{ height: 30 }} />
    </div>
  );
}
