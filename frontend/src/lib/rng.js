// Seeded PRNG (mulberry32). Every random value in the prototype flows through here.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let _r = mulberry32(20261218);
export const rng = {
  next: () => _r(),
  range: (a, b) => a + (b - a) * _r(),
  int: (a, b) => Math.floor(a + (b - a + 1) * _r()),
  pick: (arr) => arr[Math.floor(_r() * arr.length)],
  reseed: (s) => { _r = mulberry32(s); },
};
