// Mock Swiggy MCP upstream: the same virtual servers the browser simulation uses, served over real
// Streamable HTTP (JSON-RPC 2.0, JSON or SSE responses, Mcp-Session-Id sessions), plus a minimal
// OAuth 2.1 authorization server (discovery, dynamic client registration, PKCE S256, refresh tokens).
// Used by `npm test` and by `npm run serve -- --mock` to exercise live mode offline. Fictional data only.
//
//   node server/mock-mcp.mjs [--port 8787] [--auth]      (--auth: MCP endpoints require a bearer token)
import http from 'node:http';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { VIRTUAL, resetWorld } from '../src/mcp/sim/index.js';

const PROTOCOLS = new Set(['2025-06-18', '2025-03-26']);
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const readBody = (req) => new Promise((res, rej) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => res(Buffer.concat(c).toString('utf8'))); req.on('error', rej); });

export async function startMock({ port = 0, host = '127.0.0.1', requireAuth = false, quiet = true } = {}) {
  const sessions = new Map();           // sessionId -> server name
  const clients = new Map();            // client_id -> registration
  const codes = new Map();              // code -> { clientId, redirectUri, challenge, scope }
  const tokens = new Map();             // access_token -> { exp, scope }
  const refresh = new Map();            // refresh_token -> { clientId, scope }
  const calls = [];                     // every tools/call received: { server, tool, args }
  const faults = [];                    // queued faults: { status, tool? }
  const issued = [];                    // every token ever issued (tests check none of them leak)
  let base = '';

  const json = (res, status, obj, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers }); res.end(JSON.stringify(obj)); };
  const rpcErr = (res, status, id, code, message, headers) => json(res, status, { jsonrpc: '2.0', id: id ?? null, error: { code, message } }, headers);
  const issue = (clientId, scope) => {
    const access = b64url(crypto.randomBytes(24)); const rt = b64url(crypto.randomBytes(24));
    tokens.set(access, { exp: Date.now() + 3600e3, scope }); refresh.set(rt, { clientId, scope }); issued.push(access, rt);
    return { access_token: access, token_type: 'Bearer', expires_in: 3600, refresh_token: rt, scope };
  };

  async function handleMcp(req, res, name) {
    const srv = VIRTUAL[name];
    if (!srv) return rpcErr(res, 404, null, -32601, `No MCP server at /${name}`);
    if (req.method === 'GET') { res.writeHead(405, { allow: 'POST, DELETE' }); return res.end(); }
    const sid = req.headers['mcp-session-id'];
    if (req.method === 'DELETE') { if (sid) sessions.delete(sid); res.writeHead(204); return res.end(); }
    if (req.method !== 'POST') { res.writeHead(405); return res.end(); }
    if (requireAuth) {
      const tok = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const t = tokens.get(tok);
      if (!t || t.exp < Date.now()) return rpcErr(res, 401, null, -32001, 'Missing or expired access token', { 'www-authenticate': `Bearer resource_metadata="${base}/.well-known/oauth-protected-resource"` });
    }
    const accept = req.headers.accept || '';
    if (!accept.includes('application/json') || !accept.includes('text/event-stream')) return rpcErr(res, 406, null, -32600, 'Accept must include application/json and text/event-stream');
    const pv = req.headers['mcp-protocol-version'];
    if (pv && !PROTOCOLS.has(pv)) return rpcErr(res, 400, null, -32600, `Unsupported MCP-Protocol-Version: ${pv}`);
    const raw = await readBody(req);
    let msg = null; try { msg = JSON.parse(raw); } catch { /* handled by the virtual server */ }
    if (msg && msg.method !== 'initialize') {
      if (!sid || sessions.get(sid) !== name) return rpcErr(res, sid ? 404 : 400, msg.id, -32600, sid ? 'Session not found: initialize again' : 'Missing Mcp-Session-Id: initialize first');
    }
    if (msg && msg.method === 'tools/call') {
      const tool = msg.params && msg.params.name;
      calls.push({ server: name, tool, args: (msg.params && msg.params.arguments) || {} });
      const fi = faults.findIndex((f) => !f.tool || f.tool === tool);
      if (fi >= 0) { const f = faults.splice(fi, 1)[0]; return rpcErr(res, f.status, msg.id, -32603, `Injected ${f.status}`, f.status === 429 ? { 'retry-after': '1' } : {}); }
    }
    const out = srv.handle(raw);
    if (msg && msg.method === 'initialize' && out.headers['mcp-session-id']) sessions.set(out.headers['mcp-session-id'], name);
    res.writeHead(out.status, out.headers); res.end(out.body);
  }

  async function handleAuth(req, res, url) {
    const p = url.pathname;
    if (p === '/.well-known/oauth-authorization-server') {
      return json(res, 200, { issuer: base, authorization_endpoint: `${base}/auth/authorize`, token_endpoint: `${base}/auth/token`, registration_endpoint: `${base}/auth/register`, response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'], token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['mcp:tools'] });
    }
    if (p.startsWith('/.well-known/oauth-protected-resource')) return json(res, 200, { resource: base, authorization_servers: [base], scopes_supported: ['mcp:tools'] });
    if (p === '/auth/register' && req.method === 'POST') {
      let b = {}; try { b = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'invalid_client_metadata' }); }
      if (!Array.isArray(b.redirect_uris) || !b.redirect_uris.length) return json(res, 400, { error: 'invalid_redirect_uri' });
      const id = `mock-client-${b64url(crypto.randomBytes(6))}`;
      clients.set(id, { redirect_uris: b.redirect_uris });
      return json(res, 201, { client_id: id, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris: b.redirect_uris, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', client_name: b.client_name });
    }
    if (p === '/auth/authorize' && req.method === 'GET') {
      const q = url.searchParams; const c = clients.get(q.get('client_id'));
      if (!c) return json(res, 400, { error: 'invalid_client' });
      if (!c.redirect_uris.includes(q.get('redirect_uri'))) return json(res, 400, { error: 'invalid_redirect_uri' });
      if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge')) return json(res, 400, { error: 'invalid_request', error_description: 'PKCE S256 is required' });
      // A real authorization server shows Swiggy sign-in + consent here; the mock approves at once.
      const code = b64url(crypto.randomBytes(18));
      codes.set(code, { clientId: q.get('client_id'), redirectUri: q.get('redirect_uri'), challenge: q.get('code_challenge'), scope: q.get('scope') || 'mcp:tools' });
      const to = new URL(q.get('redirect_uri')); to.searchParams.set('code', code); if (q.get('state')) to.searchParams.set('state', q.get('state'));
      res.writeHead(302, { location: to.toString() }); return res.end();
    }
    if (p === '/auth/token' && req.method === 'POST') {
      const f = new URLSearchParams(await readBody(req));
      if (f.get('grant_type') === 'authorization_code') {
        const c = codes.get(f.get('code')); codes.delete(f.get('code'));
        if (!c || c.clientId !== f.get('client_id') || c.redirectUri !== f.get('redirect_uri')) return json(res, 400, { error: 'invalid_grant' });
        const ch = b64url(crypto.createHash('sha256').update(f.get('code_verifier') || '').digest());
        if (ch !== c.challenge) return json(res, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
        return json(res, 200, issue(c.clientId, c.scope));
      }
      if (f.get('grant_type') === 'refresh_token') {
        const r = refresh.get(f.get('refresh_token')); refresh.delete(f.get('refresh_token'));
        if (!r || r.clientId !== f.get('client_id')) return json(res, 400, { error: 'invalid_grant' });
        return json(res, 200, issue(r.clientId, r.scope));
      }
      return json(res, 400, { error: 'unsupported_grant_type' });
    }
    return false;
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, base || 'http://localhost');
      if (!quiet) console.log(req.method, url.pathname);
      if (url.pathname === '/health') return json(res, 200, { ok: true, servers: Object.keys(VIRTUAL) });
      if (url.pathname.startsWith('/.well-known/') || url.pathname.startsWith('/auth/')) { const r = await handleAuth(req, res, url); if (r !== false) return undefined; }
      const m = url.pathname.match(/^\/([a-z]+)\/?$/);
      if (m) return await handleMcp(req, res, m[1]);
      return json(res, 404, { error: 'not_found' });
    } catch (e) { return json(res, 500, { error: String(e && e.message) }); }
  });
  await new Promise((r) => server.listen(port, host, r));
  base = `http://${host}:${server.address().port}`;
  return {
    url: base, calls, sessions,
    /** queue a fault for the next matching tools/call (e.g. { status: 500, tool: 'search_menu' }) */
    fault: (f) => faults.push(f),
    /** expire every issued access token (refresh tokens stay valid) */
    expireTokens: () => { for (const t of tokens.values()) t.exp = 0; },
    dropSessions: () => sessions.clear(),
    /** every access and refresh token issued so far (for leak checks in tests) */
    issuedTokens: () => issued.slice(),
    reset: () => { resetWorld(); calls.length = 0; faults.length = 0; },
    close: () => new Promise((r) => { server.closeAllConnections && server.closeAllConnections(); server.close(() => r()); }),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const m = await startMock({ port: Number(arg('--port', 8787)), requireAuth: process.argv.includes('--auth'), quiet: false });
  console.log(`Mock Swiggy MCP on ${m.url}  (/food /im /dineout /scenes /campusrun${process.argv.includes('--auth') ? ', OAuth required' : ''})`);
}
