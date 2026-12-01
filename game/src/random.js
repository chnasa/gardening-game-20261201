// Seeded randomness for Mossbell Allotments. One PRNG for the whole game:
// the same seed always replays the same weather, pests and rain, so a
// screenshot scene and a test can be reproduced exactly. Nothing in the
// game logic calls Math.random or Date.
export function mulberry32(seed) {
  let a = seed >>> 0;
  function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Save/load support: the stream's position is one integer, so a saved
  // game resumes the exact same random sequence it left off with.
  next.state = () => a >>> 0;
  next.setState = (value) => { a = value >>> 0; };
  return next;
}

// Pick one entry from a weighted table [[value, weight], ...] using rng.
export function weightedPick(rng, table) {
  let total = 0;
  for (const [, weight] of table) total += weight;
  let roll = rng() * total;
  for (const [value, weight] of table) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return table[table.length - 1][0];
}

// Integer in [min, max] inclusive, from rng.
export function intBetween(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}
