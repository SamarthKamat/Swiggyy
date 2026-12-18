const nf0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const num = (n, d = 0) => (d ? new Intl.NumberFormat('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n) : nf0.format(Math.round(n)));
export const inr = (n, d = 0) => `${n < 0 ? '−' : ''}₹${num(Math.abs(n), d)}`;
export const lakh = (n, d = 1) => `₹${nf1.format(n / 1e5).replace(/\.0$/, d ? '.0' : '')} L`.replace('.0 L', d === 0 ? ' L' : '.0 L');
export const L = (n, d = 1) => `₹${(n / 1e5).toFixed(d)} L`;
export const Cr = (n, d = 1) => `₹${(n / 1e7).toFixed(d)} Cr`;
export const pct = (n, d = 1) => `${Number(n).toFixed(d)}%`;
export const signed = (n, d = 0) => `${n >= 0 ? '+' : '−'}₹${num(Math.abs(n), d)}`;
