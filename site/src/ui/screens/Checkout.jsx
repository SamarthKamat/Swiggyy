import { h } from 'preact';
import { useStore } from '../../lib/store.js';
import { appStore, setScreen, toast, patchApp } from '../../state.js';
import * as A from '../../app/actions.js';
import { mcp } from '../../mcp/index.js';
import { POD_MEMBERS } from '../../data/goa.js';
import { inr } from '../../lib/format.js';
import { Icon, Veg, Spinner, Avatar } from '../common.jsx';
import { SlotCard } from './Home.jsx';

const APP_ICON = { 'gpay://upi/': ['Google Pay', 'G', '#1A73E8'], 'phonepe://pay': ['PhonePe', 'Pe', '#5F259F'], 'paytmmp://pay': ['Paytm', 'P', '#00B9F1'], 'upi://pay': ['Other UPI app', 'U', '#14110F'] };
const demoKey = (intent) => ({ 'gpay://upi/': 'gpay', 'phonepe://pay': 'phonepe', 'paytmmp://pay': 'paytm', 'upi://pay': 'upi' })[intent];
async function applyCoupon(code) {
  try { await mcp.call('food', 'apply_food_coupon', { couponCode: code, addressId: A.HUB }); const c = await mcp.call('food', 'get_food_cart', { addressId: A.HUB }); patchApp(() => ({ cart: c.data })); toast(`${code} applied · savings shared across the pod`); }
  catch (e) { toast(e.message, 'error'); }
}
function PaySheet({ co, toPay }) {
  const st = co.payState;
  const upi = (co.paymentOptions || []).find((m) => m.group === 'UPI');
  const sm = (co.paymentOptions || []).find((m) => m.group === 'SwiggyPay');
  const cash = (co.paymentOptions || []).find((m) => m.group === 'Cash');
  const app = APP_ICON[co.intentApp || 'gpay://upi/'];
  return (
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && A.closePaySheet()}>
      <div class="sheet pop-up">
        <div class="sh-grab" />
        {st === 'loading' && <div class="sh-state"><Spinner size={22} /><b>get_payment_options…</b></div>}
        {st === 'choose' && (
          <div>
            <div class="sh-t"><b>Pay {inr(toPay)}</b><small>Food order · UPI · Instamart add-ons debit Swiggy Money</small></div>
            <div class="sh-g">UPI</div>
            {(upi ? upi.apps : []).map((a) => { const m = APP_ICON[a.intentApp] || [a.name, a.name[0], '#333']; return (
              <button class="pay-opt" data-demo={`pay-${demoKey(a.intentApp)}`} onClick={() => A.payWith(a.intentApp)}><span class="po-ic" style={{ background: m[2] }}>{m[1]}</span><b>{m[0]}</b><Icon name="chevron-right" size={16} /></button>); })}
            {sm && <div class="pay-opt muted"><span class="po-ic" style={{ background: '#FF5200' }}>₹</span><b>Swiggy Money<small> · balance {inr(sm.swiggyMoney.balance)} · used for Instamart</small></b></div>}
            {cash && <div class="pay-opt off"><span class="po-ic" style={{ background: '#A39890' }}><Icon name="wallet" size={14} /></span><b>Cash<small> · {cash.reason}</small></b></div>}
          </div>
        )}
        {['placing', 'pending', 'confirming', 'instamart'].includes(st) && (
          <div class="sh-flow">
            <div class={`upi-anim ${st}`}><span class="ua-app" style={{ background: app[2] }}>{app[1]}</span><span class="ua-ring" /></div>
            <b>{st === 'placing' ? 'Placing your order…' : st === 'pending' ? `Approve ${inr(toPay)} in ${app[0]}` : st === 'confirming' ? 'Payment received · confirming' : 'Adding Instamart (Swiggy Money)'}</b>
            <div class="flow-steps mono">
              <span class="done">get_payment_options ✓</span>
              <span class={st === 'placing' ? 'run' : 'done'}>place_food_order {st === 'placing' ? '…' : '→ PENDING_PAYMENT'}</span>
              <span class={st === 'pending' ? 'run' : ['confirming', 'instamart'].includes(st) ? 'done' : ''}>check_payment_status {co.polls ? `· poll ${co.polls}` : ''}</span>
              <span class={st === 'confirming' ? 'run' : st === 'instamart' ? 'done' : ''}>confirm_order</span>
              <span class={st === 'instamart' ? 'run' : ''}>im.checkout · SwiggyPay</span>
            </div>
          </div>
        )}
        {st === 'placed' && (
          <div class="sh-done">
            <span class="done-check"><Icon name="check" size={34} stroke={3} /></span>
            <b>You're in the Dinner Run</b>
            <small>Order <span class="mono">{co.order && co.order.orderId}</span>{co.imOrder ? <span> + Instamart <span class="mono">{co.imOrder.orderId}</span></span> : null}</small>
            <div class="dn-cubby"><Icon name="lock" size={16} /> Cubby C-14 · OTP arrives at 8:30 PM</div>
            <button class="btn primary block" data-demo="track" onClick={() => { A.closePaySheet(); A.startTracking(); }}>Track the run <Icon name="truck" size={16} /></button>
          </div>
        )}
        {st === 'failed' && <div class="sh-state"><Icon name="triangle-alert" size={24} /><b>Payment not completed</b><button class="btn sm" onClick={A.openPaySheet}>Try again</button></div>}
      </div>
    </div>
  );
}
export function Checkout() {
  const s = useStore(appStore, (x) => ({ cart: x.cart, im: x.im, co: x.checkout, slots: x.slots, slotId: x.slotId, lines: x.podLines, pod: x.pod }));
  const c = s.cart; const b = (c && c.bill) || {}; const imc = s.im.cart;
  const imTotal = imc && imc.bill ? imc.bill.toPay : 0;
  const mine = s.lines && s.lines.find((l) => l.status === 'CAPTAIN_PAYS');
  const paidBack = s.lines ? s.lines.filter((l) => l.status === 'PAID').reduce((a, l) => a + l.amount, 0) : 0;
  return (
    <div class="scr checkout">
      <div class="co-scroll">
      <div class="co-head">
        <button class="back" data-demo="back" onClick={() => setScreen(s.pod ? 'pod' : 'restaurant')}><Icon name="arrow-left" size={20} /></button>
        <div><b>Checkout</b><small>{c && c.restaurant ? c.restaurant.name : 'Your cart'}</small></div>
      </div>
      <div class="co-sec">Pick your run</div>
      <div class="slots compact">{s.slots.map((x) => <SlotCard s={x} compact selected={x.slotId === s.slotId} onClick={() => A.selectSlot(x.slotId)} />)}</div>
      <div class="co-drop"><Icon name="lock" size={16} /><div><b>GIM Gate Shelf · insulated cubby</b><small>Assigned after payment · pick up with an OTP, no gate wait</small></div></div>
      {c && c.items && c.items.length > 0 && (
        <div class="co-card">
          <div class="co-ct"><Icon name="utensils" size={15} /> {c.restaurant && c.restaurant.name}</div>
          {c.items.map((i) => <div class="co-line"><Veg veg={i.isVeg} size={12} /><span>{i.quantity} × {i.name}</span><b class="num">{inr(i.total)}</b></div>)}
        </div>
      )}
      {imc && imc.items && imc.items.length > 0 && (
        <div class="co-card im">
          <div class="co-ct"><Icon name="shopping-bag" size={15} /> Instamart · same van</div>
          {imc.items.map((i) => <div class="co-line"><span class="dot-im" /><span>{i.quantity} × {i.name}</span><b class="num">{inr(i.total)}</b></div>)}
        </div>
      )}
      {s.co.coupons && s.co.coupons.length > 0 && (
        <div class="coupons">{s.co.coupons.map((cp) => <button class={`coupon ${b.couponDiscount && c.offers && c.offers.coupon_applied && c.offers.coupon_applied.code === cp.code ? 'on' : ''}`} data-demo={`coupon-${cp.code}`} onClick={() => applyCoupon(cp.code)}><Icon name="ticket" size={14} /><span><b class="mono">{cp.code}</b><small>{cp.title}</small></span></button>)}</div>
      )}
      <div class="bill">
        <div><span>Item total</span><b class="num">{inr(b.itemTotal || 0)}</b></div>
        <div><span>GST &amp; restaurant charges</span><b class="num">{inr(b.gstAndCharges || 0)}</b></div>
        <div class="run-fee"><span>Run fee <small>{b.runFeeNote}</small></span><b class="num">{inr(b.runFee || 0)}</b></div>
        <div class="saved"><span>Delivery, platform &amp; small-cart fees</span><b><s class="num">{inr(b.typicalFeeStack || 0)}</s> <span class="num">₹0</span></b></div>
        {b.couponDiscount ? <div class="saved"><span>Coupon</span><b class="num">−{inr(b.couponDiscount)}</b></div> : null}
        {imTotal ? <div><span>Instamart add-ons <small>Swiggy Money</small></span><b class="num">{inr(imTotal)}</b></div> : null}
        <div class="tot"><span>To pay</span><b class="num">{inr((b.toPay || 0) + imTotal)}</b></div>
      </div>
      {s.lines && (
        <div class="co-split">
          <div class="cs-av">{s.lines.map((l) => <Avatar m={POD_MEMBERS.find((m) => m.id === l.memberId) || {}} size={26} />)}</div>
          <small>Wing Pod split: your share <b class="num">{inr(mine ? mine.amount : 0)}</b> · friends paid back <b class="num">{inr(paidBack)}</b> by UPI link</small>
        </div>
      )}
      <div style={{ height: 16 }} />
      </div>
      <div class="pay-bar">
        <div><b class="num">{inr((b.toPay || 0) + imTotal)}</b><small>Saved {inr(Math.max(0, (b.typicalFeeStack || 0) - (b.runFee || 0)))} vs on-demand fees</small></div>
        <button class="btn primary lg" data-demo="pay" onClick={A.openPaySheet} disabled={!c || !c.items || !c.items.length}>Pay with UPI <Icon name="arrow-right" size={16} /></button>
      </div>
      {s.co.sheet && <PaySheet co={s.co} toPay={b.toPay || 0} />}
    </div>
  );
}
