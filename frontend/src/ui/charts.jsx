// Minimal, crisp chart primitives (HTML/SVG): horizontal bars, stacked bar, heatmap, waterfall, line, dot matrix.

import { useEffect, useRef, useState } from 'react';
import { num } from '../lib/format.js';

// width of an element in CSS px (0 until measured); charts use it to keep text at its real size on phones
export function useWidth() {
  const ref = useRef(null); const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    setW(Math.round(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

export function HBars({ data, max, color = 'var(--cr-orange)', unit = '%', d = 1, hl = -1, inView = true, labelW = 210 }) {
  const m = max || Math.max(...data.map((x) => x.pct ?? x.v));
  return (
    <div className="hbars" style={{ '--lw': `${labelW}px` }}>
      {data.map((x, i) => { const v = x.pct ?? x.v; return (
        <div className={`hb ${i === hl ? 'hl' : ''}`}>
          <span className="hb-l">{x.label}</span>
          <span className="hb-t"><i style={{ width: inView ? `${(v / m) * 100}%` : 0, background: x.color || color, transitionDelay: `${i * 60}ms` }} /></span>
          <b className="hb-v num">{unit === '₹' ? `₹${num(v)}` : `${Number(v).toFixed(d)}${unit}`}</b>
        </div>); })}
    </div>
  );
}
export function StackBar({ parts, h: hh = 44, labels = true }) {
  const tot = parts.reduce((a, b) => a + b.pct, 0);
  const [ref, bw] = useWidth(); const room = (f) => (bw ? f * bw >= 46 : f > 0.09);
  return (
    <div className="stack">
      <div className="stk" ref={ref} style={{ height: hh }}>{parts.map((p) => <i style={{ flex: p.pct / tot, background: p.color, color: p.fg || '#fff' }}>{labels && room(p.pct / tot) ? `${p.pct.toFixed(1)}%` : ''}</i>)}</div>
      <div className="stk-leg">{parts.map((p) => <span><i style={{ background: p.color }} />{p.label} <b className="num">{p.pct.toFixed(1)}%</b></span>)}</div>
    </div>
  );
}
export function Heat({ rows, cols, values, max, fmt = (v) => v, color = '255,82,0', title }) {
  const m = max || Math.max(...values.flat());
  return (
    <div className="heat" style={{ gridTemplateColumns: `minmax(110px,auto) repeat(${cols.length}, 1fr)` }}>
      <span className="hh-corner">{title || ''}</span>
      {cols.map((c) => <span className="hh-c">{c}</span>)}
      {rows.map((r, i) => [<span className="hh-r">{r}</span>, ...values[i].map((v) => <span className="hh-v num" style={{ background: `rgba(${color},${0.08 + 0.85 * (v / m)})`, color: v / m > 0.55 ? '#fff' : 'var(--cr-text)' }}>{fmt(v)}</span>)])}
    </div>
  );
}
/** steps: [{label, v, kind: 'rev'|'cost'|'total'}] */
export function Waterfall(props) {
  const [ref, cw] = useWidth();
  // wide: columns drawn 1:1 so labels keep their size; narrower than 720 px: one row per step
  return <div className="wf-box" ref={ref}>{cw > 0 && cw < 720 ? <WaterfallRows {...props} w={cw} /> : <WaterfallCols {...props} w={cw || props.w || 900} />}</div>;
}
function wfBars(steps) {
  let run = 0;
  return steps.map((s) => { let a, b; if (s.kind === 'total') { a = 0; b = s.v; run = s.v; } else if (s.kind === 'rev') { a = run; b = run + s.v; run = b; } else { a = run; b = run - s.v; run = b; } return { ...s, a, b }; });
}
const wfSign = (b) => `${b.kind === 'cost' || b.v < 0 ? '−' : b.kind === 'rev' ? '+' : ''}${b.kind === 'total' ? '₹' : ''}${Math.abs(b.v).toFixed(1)}`;
function WaterfallRows({ steps, w, dark = false, inView = true }) {
  const bars = wfBars(steps); const n = bars.length;
  const LW = Math.min(112, Math.round(w * 0.32)), VW = 50, RH = 26, top = 6;
  const hi = Math.max(...bars.map((b) => Math.max(b.a, b.b))), lo = Math.min(0, ...bars.map((b) => Math.min(b.a, b.b)));
  const X = (v) => LW + 6 + ((v - lo) / (hi - lo || 1)) * (w - LW - VW - 12);
  const col = { rev: '#1BA672', cost: '#E5484D', total: dark ? '#FFFFFF' : '#14110F' };
  const H = top * 2 + n * RH;
  return (
    <svg className="wf wf-rows" viewBox={`0 0 ${w} ${H}`} width={w} height={H}>
      <line x1={X(0)} x2={X(0)} y1={top - 2} y2={H - top + 2} stroke={dark ? 'rgba(255,255,255,.2)' : '#E2D4C6'} strokeWidth="1.5" />
      {bars.map((b, i) => { const y = top + i * RH; const x0 = X(Math.min(b.a, b.b)), x1 = X(Math.max(b.a, b.b));
        const c = b.last ? (b.v < 0 ? '#E5484D' : '#FF5200') : col[b.kind];
        return (
          <g className="wf-b" style={{ transitionDelay: `${i * 50}ms`, opacity: inView ? 1 : 0, transform: inView ? 'none' : 'translateX(-12px)' }}>
            <text x="0" y={y + RH / 2 + 4} className="wf-l" fill={dark ? 'rgba(255,255,255,.75)' : '#5C534C'}>{b.label}</text>
            <rect x={x0} y={y + 5} width={Math.max(2, x1 - x0)} height={RH - 10} rx="4" fill={c} />
            {i < n - 1 && b.kind !== 'total' && <line x1={X(b.b)} x2={X(b.b)} y1={y + RH - 5} y2={y + RH + 5} stroke={dark ? 'rgba(255,255,255,.3)' : '#CDBFB2'} strokeDasharray="2 2" />}
            <text x={w} y={y + RH / 2 + 4} textAnchor="end" className="wf-v" fill={b.kind === 'total' ? (b.v < 0 ? '#E5484D' : dark ? '#fff' : '#14110F') : c}>{wfSign(b)}</text>
          </g>);
      })}
    </svg>
  );
}
function WaterfallCols({ steps, w = 900, h: H = 340, dark = false, inView = true }) {
  let run = 0; const bars = steps.map((s) => { let a, b; if (s.kind === 'total') { a = 0; b = s.v; run = s.v; } else if (s.kind === 'rev') { a = run; b = run + s.v; run = b; } else { a = run; b = run - s.v; run = b; } return { ...s, a, b }; });
  const top = Math.max(...bars.map((b) => Math.max(b.a, b.b))) * 1.12; const bot = Math.min(0, ...bars.map((b) => Math.min(b.a, b.b))) * 1.25;
  const pad = 26, floor = H - 64, sc = (floor - pad) / (top - bot), base = pad + top * sc; const n = bars.length; const bw = Math.min(64, (w - 40) / n * 0.62); const gap = (w - 40 - bw * n) / (n - 1);
  const col = { rev: '#1BA672', cost: '#E5484D', total: dark ? '#FFFFFF' : '#14110F' };
  return (
    <svg className="wf" viewBox={`0 0 ${w} ${H}`} width="100%">
      <line x1="10" x2={w - 10} y1={base} y2={base} stroke={dark ? 'rgba(255,255,255,.2)' : '#E2D4C6'} strokeWidth="2" />
      {bars.map((b, i) => { const x = 20 + i * (bw + gap); const y0 = base - Math.max(b.a, b.b) * sc; const hh = Math.max(2, Math.abs(b.b - b.a) * sc);
        const c = b.last ? (b.v < 0 ? '#E5484D' : '#FF5200') : col[b.kind]; const below = b.kind === 'total' && b.v < 0;
        return (
          <g className="wf-b" style={{ transitionDelay: `${i * 70}ms`, opacity: inView ? 1 : 0, transform: inView ? 'none' : 'translateY(16px)' }}>
            <rect x={x} y={y0} width={bw} height={hh} rx="6" fill={c} />
            {i < n - 1 && b.kind !== 'total' && <line x1={x + bw} x2={x + bw + gap} y1={base - b.b * sc} y2={base - b.b * sc} stroke={dark ? 'rgba(255,255,255,.25)' : '#CDBFB2'} strokeDasharray="3 3" />}
            <text x={x + bw / 2} y={below ? y0 + hh + 18 : y0 - 8} textAnchor="middle" className="wf-v" fill={b.kind === 'total' ? (below ? '#E5484D' : dark ? '#fff' : '#14110F') : c}>{wfSign(b)}</text>
            <text x={x + bw / 2} y={floor + 26} textAnchor="middle" className="wf-l" fill={dark ? 'rgba(255,255,255,.7)' : '#6E645C'}>{b.label}</text>
          </g>);
      })}
    </svg>
  );
}
/** points [[x,y]], markers [{x, y, label, color}] */
export function Line(props) {
  const [ref, cw] = useWidth(); const dw = props.w || 560;
  const narrow = cw > 0 && cw < dw * 0.8;
  return <div className="line-box" ref={ref}><LineSvg {...props} w={narrow ? cw : dw} h={narrow ? Math.max(200, Math.round((props.h || 260) * 0.85)) : props.h} /></div>;
}
function LineSvg({ points, w = 560, h: H = 260, xLabel, yLabel, markers = [], zero = true, fmtY = (v) => v, fmtX = (v) => v, color = '#FF5200' }) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(...ys) * 1.1;
  const L = 52, R = 16, T = 16, Bm = 40; const X = (v) => L + (v - x0) / (x1 - x0) * (w - L - R); const Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - Bm);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join('');
  const ticks = 4; const yt = [...Array(ticks + 1).keys()].map((i) => y0 + (y1 - y0) * i / ticks);
  return (
    <svg className="line" viewBox={`0 0 ${w} ${H}`} width="100%">
      {yt.map((v) => <g><line x1={L} x2={w - R} y1={Y(v)} y2={Y(v)} stroke="#EADFD4" /><text x={L - 8} y={Y(v) + 4} textAnchor="end" className="ax">{fmtY(v)}</text></g>)}
      {zero && <line x1={L} x2={w - R} y1={Y(0)} y2={Y(0)} stroke="#A39890" strokeWidth="1.5" />}
      {[x0, (x0 + x1) / 2, x1].map((v) => <text x={X(v)} y={H - 14} textAnchor="middle" className="ax">{fmtX(v)}</text>)}
      <path d={`${d}L${X(x1)},${Y(y0)}L${X(x0)},${Y(y0)}Z`} fill={color} opacity="0.08" />
      <path d={d} fill="none" stroke={color} strokeWidth="3" strokeLinejoin="round" />
      {markers.map((m) => <g><line x1={X(m.x)} x2={X(m.x)} y1={T} y2={H - Bm} stroke={m.color} strokeDasharray="4 4" /><circle cx={X(m.x)} cy={Y(m.y)} r="6" fill={m.color} stroke="#fff" strokeWidth="2" /><text x={X(m.x) + (m.left ? -10 : 10)} y={T + 14} textAnchor={m.left ? 'end' : 'start'} className="mk" fill={m.color}>{m.label}</text></g>)}
      {xLabel && <text x={(L + w - R) / 2} y={H - 1} textAnchor="middle" className="ax-t">{xLabel}</text>}
      {yLabel && <text x="12" y={T + 4} className="ax-t">{yLabel}</text>}
    </svg>
  );
}
export function DotMatrix({ groups, cols = 20, size = 16, gap = 6, inView = true }) {
  const dots = []; let k = 0; for (const g of groups) for (let i = 0; i < g.n; i++) dots.push({ c: g.color, k: k++ });
  return <div className="dot-matrix" style={{ gridTemplateColumns: `repeat(${cols}, ${size}px)`, gap: `${gap}px` }}>{dots.map((d) => <i style={{ width: size, height: size, background: inView ? d.c : '#E9DDD1', transitionDelay: `${d.k * 6}ms` }} />)}</div>;
}
