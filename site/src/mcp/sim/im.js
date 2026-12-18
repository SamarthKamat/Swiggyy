// Simulated Swiggy Instamart MCP server (https://mcp.swiggy.com/im): 16 published tools.
import { VirtualServer, ToolFail, ok } from './base.js';
import { world, nextId, imCartView } from './world.js';
import { PRODUCTS, PRODUCT_BY_SPIN, ADDRESSES } from '../../data/goa.js';
const S = 'string', N = 'number', B = 'boolean', O = 'object', A = 'array';
const card = (p) => ({ productId: p.productId, displayName: p.name, tag: p.tag || null, variations: [{ spinId: p.spinId, skuId: p.skuId, quantityDescription: p.qty, price: { offerPrice: p.price, mrp: p.mrp }, inStock: true }] });
export const im = new VirtualServer({
  name: 'im', title: 'Swiggy Instamart', sse: false, structured: true,
  instructions: 'Instamart grocery. CampusRun add-ons ride in the same scheduled run from the Mapusa store.',
  tools: [
    { name: 'get_addresses', params: { page: [N], pageSize: [N], explicitAddressId: [S], selectedAddressId: [S], latitude: [N], longitude: [N] }, description: 'Saved addresses.', run: () => ok({ addresses: ADDRESSES.map((a) => ({ id: a.id, label: a.label, latitude: a.lat, longitude: a.lng })), defaultAddressId: 'addr_hub_mapusa' }) },
    { name: 'search_products', params: { query: [S, true], addressId: [S], latitude: [N], longitude: [N], offset: [N] }, description: 'Search products with variants.',
      run: (a) => { const q = a.query.toLowerCase(); const list = PRODUCTS.filter((p) => q === '*' || `${p.name} ${p.tag || ''}`.toLowerCase().split(/\W+/).some((w) => q.split(/\W+/).some((x) => x.length > 2 && w.startsWith(x.slice(0, 4))))); return ok({ products: list.map(card), store: 'Instamart · Mapusa', nextOffset: null }); } },
    { name: 'your_go_to_items', params: { addressId: [S, true], offset: [N] }, description: 'Frequently bought items.', run: () => ok({ items: PRODUCTS.filter((p) => p.tag === 'Go-to' || p.tag === 'EatRight' || p.tag === 'Exam week').map(card) }) },
    { name: 'update_cart', mutating: true, params: { items: [A, true], selectedAddressId: [S], latitude: [N], longitude: [N] }, description: 'Replace the Instamart cart.',
      run: (a) => { for (const i of a.items) if (!PRODUCT_BY_SPIN[i.spinId]) throw new ToolFail(`Unknown spinId ${i.spinId}`); world.imCart = a.items.filter((i) => i.quantity > 0).map((i) => ({ spinId: i.spinId, skuId: i.skuId, quantity: i.quantity })); return ok(imCartView(), 'Cart updated'); } },
    { name: 'get_cart', params: {}, description: 'Current Instamart cart.', run: () => ok(imCartView(), 'Cart loaded') },
    { name: 'clear_cart', mutating: true, destructive: true, params: {}, description: 'Empty the cart.', run: () => { world.imCart = []; return ok(null, 'Cart cleared.'); } },
    { name: 'checkout', mutating: true, destructive: true, params: { addressId: [S, true], paymentMethod: [S], intentApp: [S], generateUPIQR: [B], confirmDuplicate: [B] }, description: 'Place and confirm the Instamart order.',
      run: (a) => { const v = imCartView(); if (!v.items.length) throw new ToolFail('Cart is empty'); const orderId = nextId('IM'); world.orders[orderId] = { orderId, kind: 'im', status: 'PLACED', cart: v }; return ok({ orders: [{ orderId, store: 'Instamart · Mapusa', status: 'PLACED', amount: v.bill.toPay, paidWith: a.paymentMethod || 'SwiggyPay', rideAlong: 'Dinner Run · 8:30 PM' }] }, a.paymentMethod === 'SwiggyPay' ? 'Paid from Swiggy Money. Order placed.' : 'Order placed.'); } },
    { name: 'get_payment_options', params: { addressId: [S] }, description: 'Payment methods.', run: () => ok({ methods: [{ group: 'SwiggyPay', paymentMethod: 'SwiggyPay', swiggyMoney: { available: true, balance: 250 } }, { group: 'UPI', paymentMethod: 'UPI', generateUPIQR: true }] }) },
    { name: 'check_payment_status', params: { paasId: [S, true], orderId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Payment status.', run: (a) => ok({ paasId: a.paasId, status: 'success', terminal: true, isTerminalSuccess: true }) },
    { name: 'confirm_order', mutating: true, params: { orderId: [S, true], paasId: [S, true], transactionId: [S], addressId: [S], cartId: [S], lat: [N], lng: [N] }, description: 'Confirm a paid order.', run: (a) => ok({ orderId: a.orderId, status: 'PLACED' }) },
    { name: 'get_orders', params: { count: [N], orderType: [S], activeOnly: [B] }, description: 'Recent orders.', run: () => ok({ orders: Object.values(world.orders).filter((o) => o.kind === 'im').map((o) => ({ orderId: o.orderId, status: o.status })) }) },
    { name: 'track_order', params: { orderId: [S, true], lat: [N, true], lng: [N, true] }, description: 'Track an order.', run: (a) => ok({ orderId: a.orderId, status: world.run.progress >= 0.98 ? 'DELIVERED' : 'IN_TRANSIT', rideAlong: 'Dinner Run · 8:30 PM' }) },
    { name: 'get_delivery_status', params: { orderId: [S, true], addressId: [S, true] }, description: 'Delivery status.', run: (a) => ok({ orderId: a.orderId, progress: world.run.progress }) },
    { name: 'create_address', mutating: true, params: { fullAddress: [S, true], addressLine: [S, true], addressLine2: [S, true], city: [S, true], postalCode: [S, true], addressCategory: [S, true], userName: [S, true], userPhone: [S, true] }, description: 'Save an address.', run: (a) => ok({ addressId: nextId('addr'), ...a }) },
    { name: 'delete_address', mutating: true, destructive: true, params: { addressId: [S, true] }, description: 'Delete an address.', run: (a) => ok({ deleted: a.addressId }) },
    { name: 'report_error', mutating: true, params: { tool: [S, true], errorMessage: [S, true], domain: [S], flowDescription: [S], toolContext: [O], userNotes: [S] }, description: 'Report a problem.', run: () => ok({ reported: true }) },
  ],
});
