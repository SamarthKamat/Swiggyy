// MCP Inspector: every JSON-RPC exchange with the (simulated or live) Swiggy MCP servers, colour-coded by server.
import { Fragment } from 'react';
import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store.js';
import { inspector, mcpState, SERVERS } from '../mcp/index.js';
import { Icon, Spinner, fmtJSON, compactArgs } from './common.jsx';

const TOOL_COUNTS = { food: 20, im: 16, dineout: 11, scenes: 15, campusrun: 7 };
export function Inspector({ dense = false }) {
  const { entries, counts } = useStore(inspector);
  const mode = useStore(mcpState, (s) => s.mode);
  const backend = useStore(mcpState, (s) => s.backend);
  const [open, setOpen] = useState(null);
  const [showHandshake, setShowHandshake] = useState(false);
  const list = entries.filter((e) => showHandshake || e.method === 'tools/call');
  const box = useRef(null);
  useEffect(() => { const el = box.current; if (el) el.scrollTop = el.scrollHeight; }, [list.length, list.length && list[list.length - 1].status]);
  return (
    <div className={`insp ${dense ? 'dense' : ''}`} data-demo="inspector">
      <div className="insp-head">
        <div>
          <div className="insp-title"><Icon name="square-terminal" size={18} /> MCP Inspector</div>
          <div className="insp-sub mono">{mode === 'live' ? 'LIVE · mcp.swiggy.com via the local OAuth proxy' : backend === 'flask' ? 'SIMULATED ON FLASK · Streamable HTTP · JSON-RPC 2.0 · 2025-06-18' : 'SIMULATED IN BROWSER · Streamable HTTP · JSON-RPC 2.0 · 2025-06-18'}</div>
        </div>
        <button className="insp-toggle" data-demo="insp-handshake" onClick={() => setShowHandshake(!showHandshake)}>{showHandshake ? 'Hide handshakes' : 'Show handshakes'}</button>
      </div>
      <div className="insp-servers">
        {Object.entries(SERVERS).map(([k, s]) => (
          <div className={`insp-srv ${counts[k] ? 'on' : ''}`} style={{ '--c': s.color }}>
            <b>{s.label}</b><span className="mono">{counts[k] || 0}<i>/{TOOL_COUNTS[k]} tools{s.proposed ? ' · proposed' : ''}</i></span>
          </div>
        ))}
      </div>
      <div className="insp-list" ref={box}>
        {!list.length && <div className="insp-empty"><Icon name="radio" size={22} /><div>Waiting for tool calls…<br /><small>Every screen in the prototype reads and writes through Swiggy MCP tools.</small></div></div>}
        {list.map((e) => {
          const s = SERVERS[e.server] || { color: '#999', label: e.server };
          const isOpen = open === e.key;
          return (
            <div className={`insp-row ${e.status} ${isOpen ? 'open' : ''}`} style={{ '--c': s.color }} key={e.key} onClick={() => setOpen(isOpen ? null : e.key)}>
              <div className="insp-line">
                <span className="insp-badge mono">{e.server}</span>
                <span className="insp-tool mono">{e.method === 'tools/call' ? e.tool : e.method}</span>
                <span className="insp-st mono">{e.status === 'pending' ? <Spinner size={12} /> : e.status === 'error' ? <span className="err">✕ {e.httpStatus || ''}</span> : <span className="ok">✓ {Math.round(e.ms)} ms{e.sse ? ' · SSE' : ''}</span>}</span>
              </div>
              {e.method === 'tools/call' && <div className="insp-args mono">{compactArgs(e.args)}</div>}
              {e.error && <div className="insp-error">{e.error}</div>}
              {isOpen && (
                <div className="insp-json">
                  <div className="insp-jh mono">→ request</div><pre>{fmtJSON(e.request, 1800)}</pre>
                  <div className="insp-jh mono">← response</div><pre>{fmtJSON(e.response, 3200)}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="insp-foot mono">Food · Instamart · Dineout · Scenes = 62 published Swiggy MCP tools · CampusRun MCP (proposed) adds 7</div>
    </div>
  );
}
