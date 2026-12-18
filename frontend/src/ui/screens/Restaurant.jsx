import { useStore } from '../../lib/store.js';
import { appStore, setScreen } from '../../state.js';
import * as A from '../../app/actions.js';
import { RESTAURANT_BY_ID } from '../../data/goa.js';
import { inr } from '../../lib/format.js';
import { Icon, Veg, Spinner } from '../common.jsx';
import { cover, photo } from '../../lib/photos.js';

export function Qty({ q, onAdd, onSub, id }) {
  if (!q) return <button className="add-btn" data-demo={`add-${id}`} onClick={onAdd}>ADD<i>+</i></button>;
  return <span className="qty"><button data-demo={`sub-${id}`} onClick={onSub}><Icon name="minus" size={14} stroke={2.6} /></button><b className="num">{q}</b><button data-demo={`inc-${id}`} onClick={onAdd}><Icon name="plus" size={14} stroke={2.6} /></button></span>;
}
export function Restaurant() {
  const s = useStore(appStore, (x) => ({ rid: x.restaurantId, menu: x.menu, loading: x.menuLoading, cart: x.cart, busy: x.cartBusy }));
  const R = RESTAURANT_BY_ID[s.rid] || {};
  const qtyOf = (id) => { const it = s.cart && s.cart.restaurant && s.cart.restaurant.id === s.rid && s.cart.items.find((i) => i.menu_item_id === id); return it ? it.quantity : 0; };
  const count = s.cart && s.cart.items ? s.cart.items.reduce((a, b) => a + b.quantity, 0) : 0;
  const total = s.cart && s.cart.bill ? s.cart.bill.itemTotal : 0;
  return (
    <div className="scr restaurant">
      <div className={`rs-hero ${cover(R.id) ? 'ph' : ''}`} style={cover(R.id) ? { backgroundImage: `linear-gradient(180deg, rgba(0,0,0,.35), rgba(0,0,0,0) 40%, rgba(0,0,0,.55)), url(${cover(R.id)})` } : { background: `linear-gradient(140deg, ${(R.bg || ['#FF7A2F'])[0]}, ${(R.bg || ['', '#C23400'])[1]})` }}>
        <button className="back" data-demo="back-home" onClick={() => setScreen('home')}><Icon name="arrow-left" size={20} /></button>
        {!cover(R.id) && <Icon name={R.icon || 'utensils'} size={64} stroke={1.3} className="rs-art" />}
        <span className="rs-badge"><Icon name="zap" size={12} /> Run-Ready</span>
      </div>
      <div className="rs-card">
        <div className="rs-name">{R.name}</div>
        <div className="rs-meta"><span className="rate"><Icon name="star" size={12} /> {R.rating}</span> {R.ratings} ratings · {(R.cuisines || []).join(', ')} · {R.area}</div>
        <div className="rs-run"><Icon name="truck" size={15} /><div><b>Arrives 8:30 PM in the Dinner Run</b><small>Order by 7:45 PM · the van leaves the hub at 7:52 PM · ₹15 run fee</small></div></div>
      </div>
      {s.loading && <div className="rs-loading"><Spinner /> get_restaurant_menu…</div>}
      {s.menu && s.menu.categories.map((c) => (
        <div className="menu-cat">
          <div className="mc-t">{c.name}<small>{c.totalItems}</small></div>
          {c.items.map((it) => (
            <div className="dish">
              <div className="d-l">
                <div className="d-tags"><Veg veg={it.isVeg} />{it.isBestseller && <span className="best"><Icon name="flame" size={11} /> Bestseller</span>}{it.proteinG ? <span className="prot">{it.proteinG} g protein</span> : null}</div>
                <b>{it.name}</b>
                <span className="num price">{inr(it.price)}</span>
                {it.description && <small>{it.description}</small>}
              </div>
              <div className="d-r">
                <div className={`d-art ${photo(it.id) ? 'ph' : ''}`} style={photo(it.id) ? { backgroundImage: `url(${photo(it.id)})` } : { background: `linear-gradient(135deg, ${(R.bg || ['#FFB27A'])[0]}22, ${(R.bg || ['', '#FF5200'])[1]}33)` }}>{!photo(it.id) && <Icon name={it.isVeg ? 'salad' : 'drumstick'} size={30} stroke={1.5} />}</div>
                <Qty id={it.id} q={qtyOf(it.id)} onAdd={() => A.setQty(it.id, qtyOf(it.id) + 1)} onSub={() => A.setQty(it.id, qtyOf(it.id) - 1)} />
              </div>
            </div>
          ))}
        </div>
      ))}
      <div style={{ height: 110 }} />
      {count > 0 && (
        <button className="cart-bar pop" data-demo="view-cart" onClick={() => A.goCheckout()}>
          <span><b className="num">{count} item{count > 1 ? 's' : ''} · {inr(total)}</b><small>+ ₹15 run fee per meal · Dinner Run</small></span>
          <span className="cb-go">{s.busy ? <Spinner size={14} /> : null} View cart <Icon name="arrow-right" size={16} /></span>
        </button>
      )}
    </div>
  );
}
