// Build-time: derive cross-tabs from the raw survey CSV (read-only input) -> src/data/crosstabs.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const csvPath = path.resolve(here, '../../responses.csv');
const out = path.resolve(here, '../src/data/crosstabs.json');

function parseCSV(text) {
  const rows = []; let row = []; let f = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f.length || row.length) { row.push(f); rows.push(row); }
  return rows;
}
if (!fs.existsSync(csvPath)) {
  // The raw survey responses are private primary research and are not shipped with the source.
  // The committed src/data/crosstabs.json already holds the aggregated cross-tabs.
  console.log('responses.csv not found: keeping the committed crosstabs.json');
  process.exit(0);
}
const raw = fs.readFileSync(csvPath, 'utf8').replace(/^﻿/, '');
const rows = parseCSV(raw).filter(r => r.length > 5);
const head = rows.shift();
const K = ['ts','program','stay','q3','q4','q5','q6','q7','q8','q9','q10','q11','q12'];
const data = rows.map(r => Object.fromEntries(K.map((k, i) => [k, r[i]])));
const n = data.length;
const has = (s, p) => (s || '').includes(p);
const slotOrder = ['Definitely yes','Probably yes','Maybe, depends on restaurant variety','No, I only want instant on-demand delivery'];
const slotShort = ['Definitely','Probably','Maybe','No (instant only)'];
const freqOrder = ['3+ times a week','1 – 2 times a week','2 – 3 times a month','Rarely / Never'];
const freqShort = ['3+ / wk','1–2 / wk','2–3 / mo','Rarely'];
const failOrder = [
  ['unserviceable','Unserviceable'], ['abandoned','Fee abandon'], ['gate pickup','Gate hassle'], ['Never tried','Never tried']];
const fruOrder = [['Walking to the main gate','Gate walk + wait'], ['Extra fees','Fee stack'], ['Coordinating group','Group/UPI chasing'], ['cold or delayed','Cold / late']];
const feats = [['Hostel Wing Pooling','Wing Pod'], ['Instamart','Instamart'], ['OTP-secured','OTP shelf'], ['AI order planner','AI planner'], ['Dineout','Dineout']];
const progs = ['PGDM (Core)','PGDM – BDA','PGDM – BIFS','PGDM – HCM'];
const progShort = ['PGDM Core','BDA','BIFS','HCM'];

// 1. slot intent x frequency (counts)
const slotXfreq = slotOrder.map(s => freqOrder.map(f => data.filter(d => d.q9 === s && d.q10 === f).length));
// 2. slot intent by failure type (row %)
const slotByFail = failOrder.map(([p, label]) => {
  const g = data.filter(d => has(d.q3, p));
  return { label, n: g.length, yes: g.filter(d => slotOrder.slice(0, 2).includes(d.q9)).length / g.length * 100,
           definitely: g.filter(d => d.q9 === slotOrder[0]).length / g.length * 100 };
});
// 3. feature pull by biggest frustration (row %)
const featByFrustration = fruOrder.map(([p, label]) => {
  const g = data.filter(d => has(d.q6, p));
  return { label, n: g.length, values: feats.map(([fp]) => g.filter(d => has(d.q11, fp)).length / g.length * 100) };
});
// 4. by programme
const byProgram = progs.map((p, i) => {
  const g = data.filter(d => d.program === p);
  return { label: progShort[i], n: g.length,
    slotYes: g.filter(d => slotOrder.slice(0, 2).includes(d.q9)).length / g.length * 100,
    weekly: g.filter(d => freqOrder.slice(0, 2).includes(d.q10)).length / g.length * 100,
    unserviceable: g.filter(d => has(d.q3, 'unserviceable')).length / g.length * 100 };
});
// 5. window co-occurrence
const win = { lunch: 'Lunch', snack: 'Evening Snacks', dinner: 'Dinner', mid: 'Midnight' };
const winKeys = Object.keys(win);
const winCo = winKeys.map(a => winKeys.map(b => data.filter(d => has(d.q8, win[a]) && has(d.q8, win[b])).length / n * 100));
// 6. gate time x frustration (counts)
const gateOrder = ['Under 10 minutes','10 – 15 minutes','15 – 20 minutes','More than 20 minutes'];
const gateXfru = gateOrder.map(g => fruOrder.map(([p]) => data.filter(d => d.q7 === g && has(d.q6, p)).length));
// 7. responses per hour (collection curve)
const perHour = {};
for (const d of data) { const t = new Date(d.ts); const k = `${t.getMonth()+1}/${t.getDate()} ${String(t.getHours()).padStart(2,'0')}:00`; perHour[k] = (perHour[k] || 0) + 1; }
// 8. number of features selected distribution
const featCount = [0,1,2,3,4,5].map(k => data.filter(d => feats.filter(([fp]) => has(d.q11, fp)).length === k).length);

const res = { n, slotShort, freqShort, slotXfreq, slotByFail, featLabels: feats.map(f => f[1]), featByFrustration, byProgram,
  winLabels: ['Lunch','Snacks','Dinner','Midnight'], winCo, gateLabels: ['<10','10–15','15–20','>20'], fruLabels: fruOrder.map(f => f[1]), gateXfru,
  perHour, featCount };
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(res, (k, v) => typeof v === 'number' ? Math.round(v * 10) / 10 : v, 1));
console.log('crosstabs.json written, n =', n);
