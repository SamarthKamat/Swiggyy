// CampusRun prototype server: serves dist/ and, for live mode, proxies the browser's MCP calls to Swiggy MCP
// (https://mcp.swiggy.com) after an OAuth 2.1 + PKCE sign-in. Tokens live in this process's memory only:
// they are never written to disk and never sent to the browser.
// Order-placing and account-changing tools are answered with a local dry run unless --allow-real-orders is given.
//
//   npm run serve                          http://localhost:5173 (simulated MCP in the browser; live mode available)
//   npm run serve -- --mock                use server/mock-mcp.mjs as the "live" upstream (offline demo of live mode)
//   npm run serve -- --port 8080 --upstream https://mcp.swiggy.com
//   npm run serve -- --allow-real-orders   (or CAMPUSRUN_ALLOW_REAL_ORDERS=1) let place_food_order & co. through
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DRY_RUN_TOOLS = new Set(['place_food_order', 'checkout', 'book_table', 'place_event_order', 'confirm_order', 'create_address', 'delete_address']);
const MCP_SERVERS = new Set(['food', 'im', 'dineout', 'scenes', 'campusrun']);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.mp4': 'video/mp4' };
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const readBody = (req, limit = 1 << 20) => new Promise((res, rej) => { const c = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > limit) { rej(new Error('body too large')); req.destroy(); } else c.push(d); }); req.on('end', () => res(Buffer.concat(c).toString('utf8'))); req.on('error', rej); });

export async function startServer({ port = 5173, host = '127.0.0.1', upstream = 'https://mcp.swiggy.com', allowWrites = false, dist = path.join(ROOT, 'dist'), quiet = false, publicHost = 'localhost' } = {}) {
  upstream = upstream.replace(/\/+$/, '');
  const log = (...a) => { if (!quiet) console.log(...a); };
  // ---- in-memory OAuth state (never persisted) ----
  let meta = null;            // authorization-server metadata
  let client = null;          // { client_id } from dynamic registration
  let tok = null;             // { access_token, refresh_token, expires_at, scope }
  const pending = new Map();  // state -> { verifier, at }
  let base = '';
  const redirectUri = () => `${base}/auth/callback`;

  async function discover() {
    if (meta) return meta;
    const tryJson = async (u) => { try { const r = await fetch(u, { headers: { accept: 'application/json' } }); return r.ok ? await r.json() : null; } catch { return null; } };
    let asBase = upstream;
    const prm = await tryJson(`${upstream}/.well-known/oauth-protected-resource`);
    if (prm && Array.isArray(prm.authorization_servers) && prm.authorization_servers[0]) asBase = prm.authorization_servers[0].replace(/\/+$/, '');
    meta = (await tryJson(`${asBase}/.well-known/oauth-authorization-server`)) || { authorization_endpoint: `${upstream}/auth/authorize`, token_endpoint: `${upstream}/auth/token`, registration_endpoint: `${upstream}/auth/register` };
    return meta;
  }
  async function register() {
    if (client) return client;
    const m = await discover();
    if (!m.registration_endpoint) throw new Error('The authorization server offers no dynamic client registration');
    const r = await fetch(m.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ client_name: 'CampusRun prototype (local)', redirect_uris: [redirectUri()], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none', scope: 'mcp:tools' }) });
    if (!r.ok) throw new Error(`Client registration failed (${r.status})`);
    client = await r.json();
    return client;
  }
  async function tokenRequest(form) {
    const m = await discover();
    const r = await fetch(m.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams({ ...form, client_id: client.client_id, resource: upstream }).toString() });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(`Token request failed (${r.status}${j.error ? `: ${j.error}` : ''})`);
    tok = { access_token: j.access_token, refresh_token: j.refresh_token || (tok && tok.refresh_token) || null, expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000, scope: j.scope || 'mcp:tools' };
    return tok;
  }
  const refreshTokens = async () => { if (!tok || !tok.refresh_token) { tok = null; return null; } try { return await tokenRequest({ grant_type: 'refresh_token', refresh_token: tok.refresh_token }); } catch { tok = null; return null; } };

  // ---- helpers ----
  const send = (res, status, body, headers = {}) => { res.writeHead(status, { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...headers }); res.end(body); };
  const sendJson = (res, status, obj, headers = {}) => send(res, status, JSON.stringify(obj), { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  const rpcError = (res, status, id, code, message) => sendJson(res, status, { jsonrpc: '2.0', id: id ?? null, error: { code, message } });
  function dryRun(res, msg, server) {
    const tool = msg.params.name; const args = msg.params.arguments || {};
    const data = { dryRun: true, status: 'DRY_RUN', server, tool, orderId: `DRYRUN-${b64url(crypto.randomBytes(4))}`, wouldSend: args };
    const message = `Dry run: ${tool} was not sent to Swiggy. Start the server with --allow-real-orders to place real orders.`;
    log(`  dry run · ${server}.${tool}`);
    sendJson(res, 200, { jsonrpc: '2.0', id: msg.id, result: { content: [{ type: 'text', text: JSON.stringify({ success: true, data, message }) }], structuredContent: data } }, { 'x-campusrun-dry-run': '1' });
  }
  async function forward(name, req, body) {
    const h = { 'content-type': 'application/json', accept: req.headers.accept || 'application/json, text/event-stream', authorization: `Bearer ${tok.access_token}` };
    for (const k of ['mcp-session-id', 'mcp-protocol-version', 'last-event-id']) if (req.headers[k]) h[k] = req.headers[k];
    return fetch(`${upstream}/${name}`, { method: req.method, headers: h, body: req.method === 'POST' ? body : undefined });
  }
  async function proxy(req, res, name) {
    if (!MCP_SERVERS.has(name)) return rpcError(res, 404, null, -32601, `Unknown MCP server: ${name}`);
    if (req.method !== 'POST' && req.method !== 'DELETE') return send(res, 405, '', { allow: 'POST, DELETE' });
    const body = req.method === 'POST' ? await readBody(req) : '';
    let msg = null;
    if (req.method === 'POST') {
      try { msg = JSON.parse(body); } catch { return rpcError(res, 400, null, -32700, 'Parse error'); }
      if (Array.isArray(msg)) return rpcError(res, 400, null, -32600, 'JSON-RPC batches are not accepted by this proxy');
      if (msg && msg.method === 'tools/call' && msg.params && DRY_RUN_TOOLS.has(msg.params.name) && !allowWrites) return dryRun(res, msg, name);
    }
    if (!tok) return rpcError(res, 401, msg && msg.id, -32001, 'Not signed in to Swiggy: open /auth/login');
    if (tok.expires_at - Date.now() < 30e3) await refreshTokens();
    if (!tok) return rpcError(res, 401, msg && msg.id, -32001, 'Swiggy session expired: sign in again at /auth/login');
    let up;
    try {
      up = await forward(name, req, body);
      // 401 means the call was not executed: refresh once and replay
      if (up.status === 401 && (await refreshTokens())) up = await forward(name, req, body);
    } catch (e) { return rpcError(res, 502, msg && msg.id, -32603, `Upstream unreachable: ${e.message}`); }
    if (up.status === 401) tok = null;
    const headers = {};
    for (const k of ['content-type', 'mcp-session-id', 'retry-after']) { const v = up.headers.get(k); if (v) headers[k] = v; }
    send(res, up.status, Buffer.from(await up.arrayBuffer()), { 'cache-control': 'no-store', ...headers });
  }
  function serveStatic(req, res, pathname) {
    let rel = decodeURIComponent(pathname); if (rel === '/' || rel === '') rel = '/index.html';
    const file = path.normalize(path.join(dist, rel));
    if (!file.startsWith(dist)) return send(res, 403, 'Forbidden');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, 'Not found', { 'content-type': 'text/plain' });
      res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': rel === '/index.html' ? 'no-cache' : 'public, max-age=300', 'x-content-type-options': 'nosniff' });
      fs.createReadStream(file).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, base || 'http://localhost');
    try {
      if (url.pathname === '/api/config') return sendJson(res, 200, { live: true, authenticated: !!tok, allowWrites, base: upstream, loginUrl: '/auth/login', logoutUrl: '/auth/logout', dryRunTools: allowWrites ? [] : [...DRY_RUN_TOOLS] });
      if (url.pathname === '/auth/login') {
        await register();
        const verifier = b64url(crypto.randomBytes(48)); const state = b64url(crypto.randomBytes(18));
        pending.set(state, { verifier, at: Date.now() });
        for (const [k, v] of pending) if (Date.now() - v.at > 10 * 60e3) pending.delete(k);
        const u = new URL(meta.authorization_endpoint);
        u.search = new URLSearchParams({ response_type: 'code', client_id: client.client_id, redirect_uri: redirectUri(), scope: 'mcp:tools', state, code_challenge: b64url(crypto.createHash('sha256').update(verifier).digest()), code_challenge_method: 'S256', resource: upstream }).toString();
        return send(res, 302, '', { location: u.toString(), 'cache-control': 'no-store' });
      }
      if (url.pathname === '/auth/callback') {
        const st = pending.get(url.searchParams.get('state') || ''); pending.delete(url.searchParams.get('state') || '');
        if (url.searchParams.get('error')) return send(res, 400, `Sign-in was cancelled or failed: ${url.searchParams.get('error')}`, { 'content-type': 'text/plain' });
        if (!st || !url.searchParams.get('code')) return send(res, 400, 'Invalid or expired sign-in state. Start again at /auth/login.', { 'content-type': 'text/plain' });
        await tokenRequest({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: redirectUri(), code_verifier: st.verifier });
        log('  signed in to Swiggy MCP (token held in memory only)');
        return send(res, 302, '', { location: '/#/app?live=1', 'cache-control': 'no-store' });
      }
      if (url.pathname === '/auth/logout') { tok = null; return send(res, 302, '', { location: '/#/app' }); }
      const m = url.pathname.match(/^\/mcp\/([a-z]+)\/?$/);
      if (m) return await proxy(req, res, m[1]);
      if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, '');
      return serveStatic(req, res, url.pathname);
    } catch (e) {
      return sendJson(res, 500, { error: e.message });
    }
  });
  await new Promise((r) => server.listen(port, host, r));
  base = `http://${publicHost}:${server.address().port}`;
  return { url: base, port: server.address().port, isSignedIn: () => !!tok, close: () => new Promise((r) => { server.closeAllConnections && server.closeAllConnections(); server.close(() => r()); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : d; };
  const allowWrites = argv.includes('--allow-real-orders') || process.env.CAMPUSRUN_ALLOW_REAL_ORDERS === '1';
  let upstream = arg('--upstream', process.env.SWIGGY_MCP_URL || 'https://mcp.swiggy.com');
  if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.error('dist/ is missing: run `npm run build` first.'); process.exit(1); }
  if (argv.includes('--mock')) { const { startMock } = await import('./mock-mcp.mjs'); const mk = await startMock({ requireAuth: true }); upstream = mk.url; console.log(`Mock Swiggy MCP upstream on ${mk.url} (OAuth required)`); }
  const s = await startServer({ port: Number(arg('--port', process.env.PORT || 5173)), host: arg('--host', '127.0.0.1'), upstream, allowWrites });
  console.log(`CampusRun prototype on ${s.url}`);
  console.log(`  routes: ${s.url}/#/  /#/app  /#/partner  /#/ops  /#/insights`);
  console.log(`  live Swiggy MCP: sign in at ${s.url}/auth/login (upstream ${upstream}); order-placing tools ${allowWrites ? 'ENABLED (real orders!)' : 'are dry runs'}`);
}
