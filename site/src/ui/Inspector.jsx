// MCP Inspector: every JSON-RPC exchange with the (simulated or live) Swiggy MCP servers, colour-coded by server.
import { h, Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useStore } from '../lib/store.js';
import { inspector, mcpState, SERVERS } from '../mcp/index.js';
import { Icon, Spinner, fmtJSON, compactArgs } from './common.jsx';

const TOOL_COUNTS = { food: 20, im: 16, dineout: 11, scenes: 15, campusrun: 7 };
export function Inspector({ dense = false }) {
  const { entries, counts } = useStore(inspector);
  const mode = useStore(mcpState, (s) => s.mode);
  const [open, setOpen] = useState(null);
  const [showHandshake, setShowHandshake] = useState(false);
  const list = entries.filter((e) => showHandshake || e.method === 'tools/call');
  const box = useRef(null);
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [list.length, list.length && list[list.length - 1].status]);
  return (
    <div class={`insp ${dense ? 'dense' : ''}`} data-demo="inspector">
      <div class="insp-head">
        <div>
          <div class="insp-title"><Icon name="square-terminal" size={18} /> MCP Inspector</div>
          <div class="insp-sub mono">{mode === 'live' ? 'LIVE · mcp.swiggy.com via local OAuth proxy' : 'SIMULATED · Streamable HTTP · JSON-RPC 2.0 · protocol 2025-06-18'}</div>
        </div>
        <button class="insp-toggle" data-demo="insp-handshake" onClick={() => setShowHandshake(!showHandshake)}>{showHandshake ? 'Hide handshakes' : 'Show handshakes'}</button>
      </div>
      <div class="insp-servers">
        {Object.entries(SERVERS).map(([k, s]) => (
          <div class={`insp-srv ${counts[k] ? 'on' : ''}`} style={{ '--c': s.color }}>
            <b>{s.label}</b><span class="mono">{counts[k] || 0}<i>/{TOOL_COUNTS[k]} tools{s.proposed ? ' · proposed' : ''}</i></span>
          </div>
        ))}
      </div>
      <div class="insp-list" ref={box}>
        {!list.length && <div class="insp-empty"><Icon name="radio" size={22} /><div>Waiting for tool calls…<br /><small>Every screen in the prototype reads and writes through Swiggy MCP tools.</small></div></div>}
        {list.map((e) => {
          const s = SERVERS[e.server] || { color: '#999', label: e.server };
          const isOpen = open === e.key;
          return (
            <div class={`insp-row ${e.status} ${isOpen ? 'open' : ''}`} style={{ '--c': s.color }} key={e.key} onClick={() => setOpen(isOpen ? null : e.key)}>
              <div class="insp-line">
                <span class="insp-badge mono">{e.server}</span>
                <span class="insp-tool mono">{e.method === 'tools/call' ? e.tool : e.method}</span>
                <span class="insp-st mono">{e.status === 'pending' ? <Spinner size={12} /> : e.status === 'error' ? <span class="err">✕ {e.httpStatus || ''}</span> : <span class="ok">✓ {Math.round(e.ms)} ms{e.sse ? ' · SSE' : ''}</span>}</span>
              </div>
              {e.method === 'tools/call' && <div class="insp-args mono">{compactArgs(e.args)}</div>}
              {e.error && <div class="insp-error">{e.error}</div>}
              {isOpen && (
                <div class="insp-json">
                  <div class="insp-jh mono">→ request</div><pre>{fmtJSON(e.request, 1800)}</pre>
                  <div class="insp-jh mono">← response</div><pre>{fmtJSON(e.response, 3200)}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div class="insp-foot mono">Food · Instamart · Dineout · Scenes = 62 published Swiggy MCP tools · CampusRun MCP (proposed) adds 7</div>
    </div>
  );
}
