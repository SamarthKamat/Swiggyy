// Shared UI atoms: icons, brand mark, money, chips, counters, in-view reveal, countdowns.
import { Fragment } from 'react';
import { useEffect, useRef, useState } from 'react';
import { iconInner } from '../lib/icons.js';
import { inr, num } from '../lib/format.js';

export function Icon({ name, size = 18, stroke = 1.9, className: cls = '', style }) {
  return <svg className={`ic ${cls}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true" dangerouslySetInnerHTML={{ __html: iconInner(name) }} />;
}

/** Our own CampusRun mark: an orange rounded square with a white route that curls into a "C" and ends in the van dot. */
export function Mark({ size = 32, bg = '#FF5200', fg = '#FFFFFF', className: cls = '' }) {
  return (
    <svg className={`mark ${cls}`} width={size} height={size} viewBox="0 0 64 64" aria-label="CampusRun">
      <rect width="64" height="64" rx="18" fill={bg} />
      <path d="M45 19.5a17 17 0 1 0 0 25" fill="none" stroke={fg} strokeWidth="7" strokeLinecap="round" />
      <path d="M45 19.5a17 17 0 1 0 0 25" fill="none" stroke={bg} strokeWidth="2.2" strokeLinecap="round" strokeDasharray="0.1 7.5" opacity="0.9" />
      <circle cx="46" cy="44.5" r="6.2" fill={fg} />
    </svg>
  );
}
/** "Swiggy | CampusRun" lock-up: Swiggy as plain text (no Swiggy artwork), our mark beside the CampusRun wordmark. */
export function Lockup({ size = 30, dark = false, compact = false }) {
  return (
    <span className={`lockup ${dark ? 'dark' : ''}`}>
      <Mark size={size} />
      {!compact && <span className="lk-swiggy">Swiggy</span>}
      {!compact && <span className="lk-bar" />}
      <span className="lk-word">CampusRun</span>
    </span>
  );
}

// Kicker: small caps line split at ' · '; each segment stays on one line so phones break between segments.
export function Kicker({ text, dot = false, className: cls = '', ...rest }) {
  const parts = String(text).split(' · ');
  return <div className={`kicker ${cls}`} {...rest}>{dot && <span className="kdot" />}<span className="ktx">{parts.map((p, i) => <Fragment key={i}><span className="kseg">{p}{i < parts.length - 1 ? ' ·' : ''}</span>{i < parts.length - 1 ? ' ' : ''}</Fragment>)}</span></div>;
}
export const Money = ({ v, d = 0, strike = false, className: cls = '' }) => <span className={`num ${strike ? 'strike' : ''} ${cls}`}>{inr(v, d)}</span>;
export const Veg = ({ veg = true, size = 14 }) => <span className={`vegmark ${veg ? 'veg' : 'nonveg'}`} style={{ width: size, height: size }} title={veg ? 'Veg' : 'Non-veg'}><i /></span>;
export function Avatar({ m, size = 34, ring = false }) {
  return <span className={`avatar ${ring ? 'ring' : ''}`} style={{ width: size, height: size, background: m.color || '#A39890', fontSize: Math.round(size * 0.38) }}>{m.initials || (m.name || '?')[0]}</span>;
}
export function Chip({ children, tone = '', icon, className: cls = '', ...rest }) {
  return <span className={`chip ${tone} ${cls}`} {...rest}>{icon && <Icon name={icon} size={14} />}{children}</span>;
}
export function Spinner({ size = 16 }) { return <span className="spin" style={{ width: size, height: size }} />; }

/** true once the element has scrolled into view (sticky: stays true) */
export function useInView(opts = { threshold: 0.25 }, once = true) {
  const ref = useRef(null); const [v, setV] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) { setV(true); if (once) io.disconnect(); } else if (!once) setV(false); } }, opts);
    io.observe(el); return () => io.disconnect();
  }, []);
  return [ref, v];
}
/** Section wrapper that adds .in when visible (CSS handles the staggered reveal). */
export function Reveal({ as: Tag = 'div', className: cls = '', children, threshold = 0.2, ...rest }) {
  const [ref, v] = useInView({ threshold });
  return <Tag ref={ref} className={`reveal ${v ? 'in' : ''} ${cls}`} {...rest}>{children}</Tag>;
}

/** rAF-driven count-up (virtual-time friendly). */
export function CountUp({ to, d = 0, start = true, ms = 1400, prefix = '', suffix = '', format }) {
  const [v, setV] = useState(0); const raf = useRef(0);
  useEffect(() => {
    if (!start) return undefined;
    const t0 = performance.now();
    const step = () => { const k = Math.min(1, (performance.now() - t0) / ms); const e = 1 - Math.pow(1 - k, 3); setV(to * e); if (k < 1) raf.current = requestAnimationFrame(step); };
    raf.current = requestAnimationFrame(step); return () => cancelAnimationFrame(raf.current);
  }, [to, start]);
  const shown = format ? format(v) : d ? v.toFixed(d) : num(v);
  return <span className="num">{prefix}{shown}{suffix}</span>;
}

/** QR-like pattern for the pod invite (decorative, seeded; not a scannable code). */
export function FakeQR({ seed = 7, size = 128, fg = '#14110F' }) {
  const n = 25; const cells = []; let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { if (finder(x, y)) continue; if (rnd() < 0.46) cells.push(<rect x={x} y={y} width="1" height="1" />); }
  const F = ({ x, y }) => <g><rect x={x} y={y} width="7" height="7" fill={fg} /><rect x={x + 1} y={y + 1} width="5" height="5" fill="#fff" /><rect x={x + 2} y={y + 2} width="3" height="3" fill={fg} /></g>;
  return <svg width={size} height={size} viewBox={`-1 -1 ${n + 2} ${n + 2}`} shapeRendering="crispEdges"><rect x="-1" y="-1" width={n + 2} height={n + 2} fill="#fff" /><g fill={fg}>{cells}</g><F x={0} y={0} /><F x={n - 7} y={0} /><F x={0} y={n - 7} /><rect x={n / 2 - 2.5} y={n / 2 - 2.5} width="5" height="5" rx="1.2" fill="#FF5200" /></svg>;
}

export const fmtJSON = (o, max = 4000) => { let s; try { s = JSON.stringify(o, null, 2); } catch { s = String(o); } return s && s.length > max ? s.slice(0, max) + '\n…' : s; };
export const compactArgs = (o) => { if (!o) return ''; try { return JSON.stringify(o).replace(/"([a-zA-Z_][\w]*)":/g, '$1: ').replace(/,/g, ', ').replace(/[{]/, '{ ').replace(/[}]$/, ' }'); } catch { return ''; } };
