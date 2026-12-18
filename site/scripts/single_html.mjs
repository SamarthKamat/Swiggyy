// Inline dist/app.css and dist/app.js into one self-contained HTML file that opens offline from disk.
// Usage: node scripts/single_html.mjs   (run from site/, after npm run build)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(site, 'dist');
const read = (f) => readFileSync(join(dist, f), 'utf8');
let html = read('index.html');
const css = read('app.css');
const js = read('app.js');

// An inline <style>/<script> ends at the first matching end tag, and "<script" after "<!--" changes how
// the parser finds that end tag. The bundle must contain none of these, or inlining would break it.
if (/<\/style/i.test(css)) throw new Error('app.css contains </style');
if (/<\/?script/i.test(js)) throw new Error('app.js contains <script or </script');

const link = '<link rel="stylesheet" href="app.css" />';
const tag = '<script src="app.js"></script>';
for (const t of [link, tag]) if (html.split(t).length !== 2) throw new Error(`expected exactly one ${t} in index.html`);
// Function replacers, so "$&" or "$1" inside the bundle is never treated as a replacement pattern.
html = html.replace(link, () => `<style>\n${css}\n</style>`).replace(tag, () => `<script>\n${js}\n</script>`);

const out = join(site, 'CampusRun_Website.html');
writeFileSync(out, html);
console.log(`wrote ${out} (${(Buffer.byteLength(html) / 1048576).toFixed(2)} MB)`);
