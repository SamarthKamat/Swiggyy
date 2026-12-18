// Parity helper for tests/test_parity.py: runs JSON-RPC requests through the in-browser simulation
// (frontend/src/mcp/sim) and prints what it answered, so the Python port can be compared byte for byte.
// stdin: [{ server, body, now, progress } | { reset: true }]  ->  stdout: [{ status, contentType, body } | null]
import { VIRTUAL, world, resetWorld } from '../../frontend/src/mcp/sim/index.js';
import { clock } from '../../frontend/src/lib/clock.js';

let input = '';
for await (const chunk of process.stdin) input += chunk;
let now = 0;
clock.now = () => now;      // the virtual time each request carries (X-Sim-Now in the Flask app)
Date.now = () => 0;          // placedAt
const out = [];
for (const r of JSON.parse(input)) {
  if (r.reset) { resetWorld(); out.push(null); continue; }
  now = r.now;
  if (r.progress !== undefined && r.progress !== null) world.run.progress = r.progress;
  const res = VIRTUAL[r.server].handle(r.body);
  out.push({ status: res.status, contentType: res.headers['content-type'] || null, body: res.body });
}
process.stdout.write(JSON.stringify(out));
