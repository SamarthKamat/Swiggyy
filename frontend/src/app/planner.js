// Run Captain's budget planner. Pure functions: parse a natural-language request, then find the best
// single-restaurant cart (Swiggy Food carts hold one restaurant) that feeds every pod member within budget.
export const GST = 0.05;
export const RUN_FEE = 15;

const WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
const toN = (w) => (WORDS[w] !== undefined ? WORDS[w] : parseInt(w, 10));

export function parsePrompt(text) {
  const t = ` ${text.toLowerCase().replace(/[₹,]/g, ' ').replace(/rs\.?/g, ' ')} `;
  let people = 1;
  const pm = t.match(/(?:for|of|feed)\s+(\d+|one|two|three|four|five|six|seven|eight)\b/) || t.match(/\b(\d+|two|three|four|five|six)\s+(?:people|friends|of us|persons|pax)/);
  if (pm) people = toN(pm[1]);
  let budget = null;
  const bm = t.match(/(?:under|below|within|budget|max|upto|up to|less than)\s*(?:of\s*)?(\d{2,5})/) || t.match(/\b(\d{3,5})\b/);
  if (bm) budget = parseInt(bm[1], 10);
  let nonVeg = 0;
  const nm = t.match(/(\d+|one|two|three|four|five|six)\s+non[- ]?veg/);
  if (nm) nonVeg = toN(nm[1]); else if (/\bnon[- ]?veg\b/.test(t) && !/\bveg only\b/.test(t)) nonVeg = 1;
  let veg = people - nonVeg;
  const vm = t.match(/(\d+|one|two|three|four|five|six)\s+veg\b/);
  if (vm) veg = toN(vm[1]);
  if (/all veg|pure veg|veg only|only veg/.test(t)) { nonVeg = 0; veg = people; }
  people = Math.max(people, nonVeg + veg);
  const cuisines = ['biryani', 'thali', 'chinese', 'pizza', 'goan', 'seafood', 'south indian', 'burger', 'kebab', 'healthy', 'protein', 'dessert', 'cake'].filter((c) => t.includes(c));
  const healthy = /protein|healthy|eatright|gym|light/.test(t);
  const slotKind = /midnight|late|night owl|11/.test(t) ? 'mid' : /snack|evening|6 ?pm/.test(t) ? 'snack' : 'dinner';
  return { people, budget: budget || people * 250, nonVeg, veg, cuisines, healthy, slotKind };
}

/** total the pod pays: food + GST + ₹15 run fee per meal */
export const payable = (food, people) => Math.round(food * (1 + GST)) + RUN_FEE * people;

/** Best cart for one restaurant's menu items (array of {id,name,price,isVeg,role,isBestseller}). */
export function bestCartFor(items, c, rating = 4.3) {
  const mains = items.filter((i) => i.role === 'main');
  const nv = mains.filter((i) => !i.isVeg);
  const vg = mains.filter((i) => i.isVeg);
  if (c.nonVeg > 0 && !nv.length) return { feasible: false, reason: 'no complete non-veg meal' };
  if (c.veg > 0 && !vg.length) return { feasible: false, reason: 'no complete veg meal' };
  const extras = items.filter((i) => ['dessert', 'side', 'drink', 'snack'].includes(i.role) && i.price < 200);
  const foodCap = Math.floor((c.budget - RUN_FEE * c.people) / (1 + GST));
  let best = null;
  const nvOpts = c.nonVeg > 0 ? nv : [null];
  const vgPairs = [];
  if (c.veg > 0) {
    for (let a = 0; a < vg.length; a++) {
      vgPairs.push([[vg[a], c.veg]]);
      for (let b = a + 1; b < vg.length; b++) for (let k = 1; k < c.veg; k++) vgPairs.push([[vg[a], c.veg - k], [vg[b], k]]);
    }
  } else vgPairs.push([]);
  const extraOpts = [[]];
  for (const e of extras) for (let q = 1; q <= Math.max(1, Math.ceil(c.people / 2)); q++) extraOpts.push([[e, q]]);
  for (const nvi of nvOpts) for (const vp of vgPairs) {
    const lines = [];
    if (nvi) lines.push([nvi, c.nonVeg]);
    for (const l of vp) lines.push(l);
    const base = lines.reduce((s, [i, q]) => s + i.price * q, 0);
    if (base > foodCap) continue;
    for (const ex of extraOpts) {
      const food = base + ex.reduce((s, [i, q]) => s + i.price * q, 0);
      if (food > foodCap) continue;
      const total = payable(food, c.people);
      const util = total / c.budget;
      const cover = ex.reduce((s, [i, q]) => s + (i.role === 'dessert' ? 0.05 : i.role === 'side' ? 0.035 : 0.015) * Math.min(1, q / (c.people / 2)), 0);
      const best$ = [...lines, ...ex].filter(([i]) => i.isBestseller).length * 0.01;
      const variety = vp.length > 1 ? 0.004 : 0;
      const score = util + cover + best$ + variety + 0.15 * (rating - 4) - (util < 0.8 ? 0.2 : 0);
      if (!best || score > best.score) best = { feasible: true, lines: [...lines, ...ex], food, gst: Math.round(food * GST), runFee: RUN_FEE * c.people, total, score };
    }
  }
  return best || { feasible: false, reason: `nothing fits ₹${c.budget} for ${c.people}` };
}

export function describeLines(lines) {
  return lines.map(([i, q]) => `${q} × ${i.name}`).join(', ');
}
