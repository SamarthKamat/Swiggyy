// Test helper for tests/test_live.py: starts the mock Swiggy MCP upstream (frontend/server/mock-mcp.mjs, OAuth
// required) and a small control server, then prints {"url", "control"} as one JSON line.
import http from 'node:http';
import { startMock } from '../../frontend/server/mock-mcp.mjs';

const mock = await startMock({ requireAuth: true });
const control = http.createServer((req, res) => {
  const send = (obj) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/expire') { mock.expireTokens(); return send({ ok: true }); }
  if (path === '/issued') return send(mock.issuedTokens());
  if (path === '/calls') return send(mock.calls);
  if (path === '/reset') { mock.reset(); return send({ ok: true }); }
  res.writeHead(404); return res.end();
});
control.listen(0, '127.0.0.1', () => {
  console.log(JSON.stringify({ url: mock.url, control: `http://127.0.0.1:${control.address().port}` }));
});
