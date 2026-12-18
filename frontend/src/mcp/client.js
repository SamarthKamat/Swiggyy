// Isomorphic MCP client (browser + Node 18+). JSON-RPC 2.0 over MCP "Streamable HTTP".
// Handshake once per server (initialize → notifications/initialized), then tools/list · tools/call.
// Responses may be JSON or Server-Sent Events. Tool payloads are read from structuredContent first,
// else from the first text block holding Swiggy's { success, data, message } envelope.
// A transport is any function-like object with post(url, body, headers) → Response-like
// ({ status, headers.get(name), text() }); global fetch satisfies it directly.

export const PROTOCOL_VERSION = '2025-06-18';
export const NON_IDEMPOTENT_TOOLS = new Set(['place_food_order', 'checkout', 'book_table', 'place_event_order']);

export class McpError extends Error {
  constructor(kind, message, extra = {}) {
    super(message);
    this.name = 'McpError';
    this.kind = kind; // auth | tool | rate_limited | transient | invalid | protocol | network
    Object.assign(this, extra);
  }
}

export const fetchTransport = (fetchImpl = (...a) => fetch(...a)) => ({
  post: (url, body, headers) => fetchImpl(url, { method: 'POST', body, headers }),
});

/** Parse an SSE body and return the JSON-RPC message whose id matches (or the first message if id is null). */
export function parseSSE(text, id = null) {
  const events = text.replace(/\r\n/g, '\n').split(/\n\n+/);
  for (const ev of events) {
    const data = ev.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n');
    if (!data) continue;
    let msg;
    try { msg = JSON.parse(data); } catch { continue; }
    if (id === null || String(msg.id) === String(id)) return msg;
  }
  throw new McpError('protocol', 'No JSON-RPC message with a matching id in the event stream');
}

/** Apply Swiggy's rules for reading a tool result. Returns { data, message, structured, raw }. */
export function unwrapToolResult(tool, result) {
  if (!result || typeof result !== 'object') throw new McpError('protocol', `Empty result from ${tool}`);
  const textBlock = (result.content || []).find((c) => c && c.type === 'text');
  let envelope = null;
  if (textBlock) { try { envelope = JSON.parse(textBlock.text); } catch { envelope = null; } }
  const failed = result.isError || (envelope && envelope.success === false) || (result.structuredContent && result.structuredContent.success === false);
  if (failed) {
    const err = (envelope && envelope.error) || (result.structuredContent && result.structuredContent.error) || {};
    const message = err.message || (textBlock && !envelope ? textBlock.text : `Tool ${tool} failed`);
    throw new McpError('tool', message, { tool, reportLink: err.reportLink });
  }
  const sc = result.structuredContent;
  if (sc && typeof sc === 'object' && Object.keys(sc).length) {
    const data = sc.data !== undefined && sc.success !== undefined ? sc.data : sc;
    return { data, message: (envelope && envelope.message) || sc.message || null, structured: true, raw: result };
  }
  if (envelope && typeof envelope === 'object') {
    const { success, data, message, ...rest } = envelope;
    const payload = data !== undefined ? (Object.keys(rest).length && data && typeof data === 'object' ? { ...data, ...rest } : data) : rest;
    return { data: payload, message: message || null, structured: false, raw: result };
  }
  return { data: null, message: textBlock ? textBlock.text : null, structured: false, raw: result };
}

export class McpClient {
  /**
   * @param {object} o
   * @param {string} o.url        server endpoint, e.g. https://mcp.swiggy.com/food or /mcp/food (proxy)
   * @param {string} o.server     short name: food | im | dineout | scenes | campusrun
   * @param {object} o.transport  { post(url, body, headers) }
   * @param {() => string|null} [o.getToken] bearer token supplier (live mode via proxy leaves this null)
   * @param {(ev:object)=>void} [o.onTraffic] observer for every JSON-RPC exchange (Inspector)
   */
  constructor({ url, server, transport, getToken = () => null, onTraffic = () => {}, clientInfo = { name: 'campusrun-prototype', version: '1.0.0' }, retries = 2, now = () => Date.now() }) {
    Object.assign(this, { url, server, transport, getToken, onTraffic, clientInfo, retries, now });
    this.seq = 0; this.sessionId = null; this.initPromise = null; this.serverInfo = null;
  }

  headers() {
    const h = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': PROTOCOL_VERSION };
    if (this.sessionId) h['mcp-session-id'] = this.sessionId;
    const t = this.getToken && this.getToken();
    if (t) h.authorization = `Bearer ${t}`;
    return h;
  }

  async send(message, meta = {}) {
    const started = this.now();
    const isNotification = message.id === undefined;
    const ev = { server: this.server, url: this.url, id: message.id, method: message.method, tool: meta.tool, args: meta.args, request: message, startedAt: started, status: 'pending' };
    this.onTraffic({ phase: 'request', ...ev });
    let resp;
    try {
      resp = await this.transport.post(this.url, JSON.stringify(message), this.headers());
    } catch (e) {
      const err = new McpError('network', `Network error calling ${meta.tool || message.method}: ${e.message}`, { mayHavePlacedOrder: NON_IDEMPOTENT_TOOLS.has(meta.tool) });
      this.onTraffic({ phase: 'error', ...ev, error: err.message, ms: this.now() - started });
      throw err;
    }
    const sid = resp.headers.get('mcp-session-id');
    if (sid) this.sessionId = sid;
    const ctype = resp.headers.get('content-type') || '';
    const fail = (kind, msg, extra) => { const err = new McpError(kind, msg, extra); this.onTraffic({ phase: 'error', ...ev, httpStatus: resp.status, error: msg, ms: this.now() - started }); throw err; };
    if (resp.status === 401 || resp.status === 419) fail('auth', 'Swiggy session expired or missing. Sign in again.', { status: resp.status });
    if (resp.status === 403) fail('auth', 'Token lacks the scope for this call.', { status: 403 });
    if (resp.status === 429) fail('rate_limited', 'Rate limited by Swiggy. Try again shortly.', { retryAfter: Number(resp.headers.get('retry-after') || 1) });
    if (resp.status >= 500) fail('transient', `Swiggy MCP returned ${resp.status}.`);
    if (resp.status === 202 || (isNotification && resp.status < 300)) {
      this.onTraffic({ phase: 'response', ...ev, httpStatus: resp.status, ms: this.now() - started, sse: false, response: null, status: 'ok' });
      return null;
    }
    const body = await resp.text();
    if (resp.status >= 400 && !body.trim().startsWith('{') && !ctype.includes('event-stream')) fail('invalid', `HTTP ${resp.status}: ${body.slice(0, 200)}`);
    let msg;
    const sse = ctype.includes('text/event-stream');
    try { msg = sse ? parseSSE(body, message.id) : JSON.parse(body); }
    catch (e) { fail('protocol', e instanceof McpError ? e.message : `Unreadable response: ${body.slice(0, 120)}`); }
    if (msg && msg.error) {
      const code = msg.error.code;
      const kind = code === -32001 ? 'auth' : code === -32602 || code === -32601 ? 'invalid' : code === -32000 ? 'rate_limited' : 'protocol';
      fail(kind, msg.error.message || 'JSON-RPC error', { code });
    }
    this.onTraffic({ phase: 'response', ...ev, httpStatus: resp.status, ms: this.now() - started, sse, response: msg, status: 'ok' });
    return msg ? msg.result : null;
  }

  rpc(method, params, meta) { return this.send({ jsonrpc: '2.0', id: `${this.server}-${++this.seq}`, method, params }, meta); }
  notify(method, params) { return this.send({ jsonrpc: '2.0', method, ...(params ? { params } : {}) }); }

  ensureInitialized() {
    if (!this.initPromise) {
      this.initPromise = (async () => {
        const r = await this.rpc('initialize', { protocolVersion: PROTOCOL_VERSION, capabilities: { tools: {} }, clientInfo: this.clientInfo });
        this.serverInfo = r && r.serverInfo;
        await this.notify('notifications/initialized');
        return r;
      })().catch((e) => { this.initPromise = null; throw e; });
    }
    return this.initPromise;
  }

  async listTools() {
    await this.ensureInitialized();
    const tools = []; let cursor;
    do {
      const r = await this.rpc('tools/list', cursor ? { cursor } : {});
      tools.push(...((r && r.tools) || []));
      cursor = r && r.nextCursor;
    } while (cursor);
    return tools;
  }

  async callTool(name, args = {}, { retryable = !NON_IDEMPOTENT_TOOLS.has(name) } = {}) {
    await this.ensureInitialized();
    let attempt = 0;
    for (;;) {
      try {
        const result = await this.rpc('tools/call', { name, arguments: args }, { tool: name, args });
        return unwrapToolResult(name, result);
      } catch (e) {
        // A remembered session the server no longer knows: handshake once and replay (the call did not run).
        if (e.kind === 'protocol' && /not initiali[sz]ed|session/i.test(e.message) && attempt === 0) {
          this.sessionId = null; this.initPromise = null; await this.ensureInitialized(); attempt++; continue;
        }
        if (e.kind === 'transient' && retryable && attempt < this.retries) {
          attempt++; await new Promise((r) => setTimeout(r, 500 * 2 ** (attempt - 1))); continue;
        }
        throw e;
      }
    }
  }
}
