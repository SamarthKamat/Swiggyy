// Preact 11 no longer appends "px" to numeric style values. Restore that (React/Preact 10 semantics) once,
// globally, so `style={{ width: 120 }}` keeps working. Unitless CSS properties are left alone.
import { options } from 'preact';
const UNITLESS = /^(opacity|zIndex|flex|flexGrow|flexShrink|order|fontWeight|lineHeight|zoom|gridRow|gridColumn|gridRowStart|gridRowEnd|gridColumnStart|gridColumnEnd|animationIterationCount|tabSize|orphans|widows|fillOpacity|strokeOpacity|strokeWidth|aspectRatio|scale)$/;
const prev = options.vnode;
options.vnode = (vnode) => {
  const st = typeof vnode.type === 'string' && vnode.props && vnode.props.style;
  if (st && typeof st === 'object') {
    for (const k in st) { const v = st[k]; if (typeof v === 'number' && v !== 0 && k[0] !== '-' && !UNITLESS.test(k)) st[k] = `${v}px`; }
  }
  if (prev) prev(vnode);
};
