// Export the fictional Goa demo data (src/data/goa.js, the single source of truth) to JSON for the Flask backend's
// simulated MCP servers. Run by build.mjs; writes ../backend/campusrun/data/goa.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const goa = await import(pathToFileURL(path.join(root, 'src/data/goa.js')).href);
const KEYS = ['PLACES', 'ADDRESSES', 'STUDENT', 'POD_MEMBERS', 'RESTAURANTS', 'PRODUCTS', 'DINEOUT', 'EVENTS', 'RUN_SLOTS', 'RUN_TIMING', 'RUN_STAGE_P'];
const out = { _comment: 'Generated from frontend/src/data/goa.js by frontend/scripts/export-sim-data.mjs: do not edit. All data is fictional.' };
for (const k of KEYS) { if (goa[k] === undefined) throw new Error(`goa.js has no export ${k}`); out[k] = goa[k]; }
const file = path.resolve(root, '../backend/campusrun/data/goa.json');
const json = `${JSON.stringify(out, null, 1)}\n`;
if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== json) fs.writeFileSync(file, json);
console.log(`sim data: ${path.relative(path.resolve(root, '..'), file)} (${(json.length / 1024).toFixed(0)} KB)`);
