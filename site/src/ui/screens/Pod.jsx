import { h } from 'preact';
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
      <div class="scr pod empty">
        <div class="pod-empty"><Icon name="users" size={40} /><b>Start a Wing Pod</b><small>Run Captain plans one cart for your wing; everyone pays their share by UPI.</small>
          <button class="btn primary" data-demo="pod-start" onClick={() => A.podInviteAndJoin()}>Plan with Run Captain</button></div>
      </div>
    );
  }
  const joined = new Set((s.pod.members || []).map((m) => m.id));
  const lineOf = (id) => (s.lines || []).find((l) => l.memberId === id);
  const total = (s.lines || []).reduce((a, b) => a + b.amount, 0) || (s.plan && s.plan.total) || 0;
  const paid = (s.lines || []).filter((l) => l.status === 'PAID').length;
  return (
    <div class="scr pod">
      <div class="pod-head">
        <button class="back" data-demo="back-home" onClick={() => setScreen('home')}><Icon name="arrow-left" size={20} /></button>
        <div><small>Wing Pod · {s.pod.podId}</small><b>{s.pod.wing}</b></div>
        <span class="pod-run"><Icon name="utensils" size={13} /> Dinner Run</span>
      </div>
      <div class="invite">
        <FakeQR seed={2030} size={104} />
        <div class="inv-t">
          <b>Invite your wing</b>
          <small class="mono">{(s.pod.inviteLink || '').replace('https://', '')}</small>
          <button class={`btn sm ${s.pod.shared ? 'ghost' : 'primary'}`} data-demo="pod-invite" onClick={() => A.podInviteAndJoin()}>{s.pod.shared ? <span><Icon name="check" size={14} /> Shared to wing group</span> : <span><Icon name="send" size={14} /> Share invite</span>}</button>
          <small class="closes"><Icon name="clock" size={12} /> {s.pod.closesAt}</small>
        </div>
      </div>
      <div class="pod-sec"><b>Members</b><span>{joined.size}/4 joined</span></div>
      <div class="members">
        {POD_MEMBERS.map((m) => {
          const j = joined.has(m.id); const l = lineOf(m.id); const st = l && STATUS[l.status];
          return (
            <div class={`member ${j ? 'in' : 'wait'} ${s.pod.lastJoined === m.id ? 'just' : ''}`}>
              <Avatar m={m} size={40} ring={j} />
              <div class="mb-t"><b>{m.name}{m.you && <em>captain</em>}</b><small>{l ? <span><Veg veg={m.diet !== 'nonveg'} size={10} /> {l.item}</span> : j ? 'Joined · picking…' : s.pod.inviting ? 'Invite delivered…' : 'Not joined yet'}</small></div>
              <div class="mb-r">{l ? <span><b class="num">{inr(l.amount)}</b><span class={`mb-st ${st[1]}`}>{st[0]}</span></span> : j ? <Spinner size={14} /> : <Icon name="clock" size={16} class="faint" />}</div>
            </div>
          );
        })}
      </div>
      {s.lines && (
        <div class="split-card pop">
          <div class="sc-row"><span>Pod total (food + GST + ₹15 × 4 run fee)</span><b class="num">{inr(total)}</b></div>
          <div class="sc-bar">{s.lines.map((l) => <i class={l.status === 'PAID' ? 'paid' : l.status === 'CAPTAIN_PAYS' ? 'cap' : ''} style={{ flex: l.amount, background: (POD_MEMBERS.find((m) => m.id === l.memberId) || {}).color }} />)}</div>
          <small>Each pays their own dish plus an equal share of GST and run fees. split_bill sends UPI pay links: no VPA collection, no chasing.</small>
          <div class="sc-paid"><Icon name="check-check" size={15} /> {paid}/3 friends paid back</div>
        </div>
      )}
      <div class="pod-actions">
        <button class="btn ghost" data-demo="pod-instamart" onClick={() => A.loadInstamart()}><Icon name="shopping-bag" size={16} /> Add Instamart</button>
        <button class="btn primary" data-demo="pod-checkout" onClick={() => A.goCheckout()} disabled={!s.lines}>Checkout <Icon name="arrow-right" size={16} /></button>
      </div>
      <div style={{ height: 30 }} />
    </div>
  );
}
