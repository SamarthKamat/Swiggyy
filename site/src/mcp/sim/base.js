// A virtual MCP server that speaks JSON-RPC 2.0 exactly like a Streamable-HTTP endpoint would.
// handle(rawBody, headers) → { status, headers, body } (JSON or text/event-stream).
import { rng } from '../../lib/rng.js';

export class ToolFail extends Error {}
export const ok = (data, message) => ({ data, message });

export class VirtualServer {
  constructor({ name, title, version = '2026.11', structured = true, sse = false, instructions = '', tools = [] }) {
    Object.assign(this, { name, title, version, structured, sse, instructions });
    this.tools = new Map(tools.map((t) => [t.name, t]));
  }
  schemaFor(t) {
    const properties = {}; const required = [];
    for (const [k, v] of Object.entries(t.params || {})) {
      const [type, req, desc] = v; properties[k] = { type, description: desc || '' }; if (req) required.push(k);
    }
    return { type: 'object', properties, required };
  }
  reply(id, result, { status = 200, sse = false, extraHeaders = {} } = {}) {
    const msg = { jsonrpc: '2.0', id, ...(result.error ? { error: result.error } : { result }) };
    if (sse) return { status, headers: { 'content-type': 'text/event-stream', ...extraHeaders }, body: `event: message\ndata: ${JSON.stringify(msg)}\n\n` };
    return { status, headers: { 'content-type': 'application/json', ...extraHeaders }, body: JSON.stringify(msg) };
  }
  handle(rawBody) {
    let m;
    try { m = JSON.parse(rawBody); } catch { return this.reply(null, { error: { code: -32700, message: 'Parse error' } }, { status: 400 }); }
    if (m.id === undefined) return { status: 202, headers: {}, body: '' }; // notification
    if (m.method === 'initialize') {
      return this.reply(m.id, {
        protocolVersion: (m.params && m.params.protocolVersion) || '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: `swiggy-${this.name}`, title: this.title, version: this.version },
        instructions: this.instructions,
      }, { extraHeaders: { 'mcp-session-id': `sim-${this.name}-${Math.floor(rng.next() * 1e9).toString(36)}` } });
    }
    if (m.method === 'tools/list') {
      return this.reply(m.id, { tools: [...this.tools.values()].map((t) => ({ name: t.name, title: t.title || t.name, description: t.description, inputSchema: this.schemaFor(t), annotations: { readOnlyHint: !t.mutating, destructiveHint: !!t.destructive } })) });
    }
    if (m.method === 'tools/call') {
      const { name, arguments: args = {} } = m.params || {};
      const t = this.tools.get(name);
      if (!t) return this.reply(m.id, { error: { code: -32602, message: `Unknown tool: ${name}` } });
      for (const [k, v] of Object.entries(t.params || {})) {
        if (v[1] && (args[k] === undefined || args[k] === null || args[k] === '')) {
          return this.reply(m.id, this.wrapFail(`Missing required parameter: ${k}`), { sse: this.sse });
        }
      }
      try {
        const { data, message } = t.run(args) || {};
        return this.reply(m.id, this.wrap(data, message), { sse: this.sse });
      } catch (e) {
        if (e instanceof ToolFail) return this.reply(m.id, this.wrapFail(e.message), { sse: this.sse });
        return this.reply(m.id, { error: { code: -32603, message: `Internal error: ${e.message}` } });
      }
    }
    if (m.method === 'ping') return this.reply(m.id, {});
    return this.reply(m.id, { error: { code: -32601, message: `Method not found: ${m.method}` } });
  }
  wrap(data, message) {
    const envelope = { success: true, data, ...(message ? { message } : {}) };
    const res = { content: [{ type: 'text', text: JSON.stringify(envelope) }] };
    if (this.structured) res.structuredContent = data;
    return res;
  }
  wrapFail(message) {
    return { content: [{ type: 'text', text: JSON.stringify({ success: false, error: { message, reportLink: 'https://mcp.swiggy.com/builders/docs/support' } }) }], isError: true };
  }
}
