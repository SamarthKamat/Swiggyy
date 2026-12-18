import { useStore } from '../../lib/store.js';
import { appStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { PRODUCT_BY_SPIN } from '../../data/goa.js';
import { inr } from '../../lib/format.js';
import { Icon, Spinner } from '../common.jsx';
import { photo } from '../../lib/photos.js';
import { Qty } from './Restaurant.jsx';

function Product({ p, qty }) {
  const v = p.variations[0]; const meta = PRODUCT_BY_SPIN[v.spinId] || {};
  return (
    <div className="prod">
      <div className={`pr-art ${photo(meta.productId) ? 'ph' : ''}`} style={photo(meta.productId) ? { backgroundImage: `url(${photo(meta.productId)})` } : { background: `linear-gradient(140deg, ${(meta.bg || ['#F0ABFC'])[0]}, ${(meta.bg || ['', '#86198F'])[1]})` }}>{!photo(meta.productId) && <Icon name={meta.icon || 'package'} size={30} stroke={1.5} />}{p.tag && <span className="pr-tag">{p.tag}</span>}</div>
      <b>{p.displayName}</b>
      <small>{v.quantityDescription}</small>
      <div className="pr-foot"><span className="num">{inr(v.price.offerPrice)}{v.price.mrp > v.price.offerPrice && <s>{inr(v.price.mrp)}</s>}</span>
        <Qty id={v.spinId} q={qty} onAdd={() => A.setImQty(v.spinId, v.skuId, qty + 1)} onSub={() => A.setImQty(v.spinId, v.skuId, qty - 1)} /></div>
    </div>
  );
}
export function Instamart() {
  const im = useStore(appStore, (x) => x.im);
  const qtyOf = (spin) => { const it = im.cart && im.cart.items && im.cart.items.find((i) => i.spinId === spin); return it ? it.quantity : 0; };
  const n = im.cart && im.cart.items ? im.cart.items.reduce((a, b) => a + b.quantity, 0) : 0;
  return (
    <div className="scr instamart">
      <div className="im-head">
        <button className="back light" data-demo="back-pod" onClick={() => setScreen('pod')}><Icon name="arrow-left" size={20} /></button>
        <div><b>Instamart</b><small>Rides in the 8:30 PM Dinner Run · no extra delivery fee</small></div>
      </div>
      <div className="im-search"><Icon name="search" size={18} /><input data-demo="im-search" value={im.query} placeholder="Search snacks, drinks, essentials" onChange={(e) => A.searchInstamart(e.currentTarget.value)} />{im.searching && <Spinner size={14} />}</div>
      {im.results && im.results.length > 0 && im.query && (
        <div><div className="im-sec">Results for “{im.query}”</div><div className="prods">{im.results.map((p) => <Product p={p} qty={qtyOf(p.variations[0].spinId)} />)}</div></div>
      )}
      <div className="im-sec">Your go-to items</div>
      <div className="prods">{(im.goTo || []).map((p) => <Product p={p} qty={qtyOf(p.variations[0].spinId)} />)}{!im.goTo.length && [0, 1, 2, 3].map(() => <div className="prod skel" />)}</div>
      <div style={{ height: 110 }} />
      {n > 0 && (
        <button className="cart-bar im pop" data-demo="im-done" onClick={() => A.goCheckout()}>
          <span><b className="num">{n} item{n > 1 ? 's' : ''} · {inr(im.cart.bill.toPay)}</b><small>Separate Instamart cart · same van, same shelf</small></span>
          <span className="cb-go">Checkout <Icon name="arrow-right" size={16} /></span>
        </button>
      )}
    </div>
  );
}
