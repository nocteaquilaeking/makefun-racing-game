// Seeded random numbers (mulberry32) so a ?seed=N race always plays the same way:
// screenshots are reproducible renders of the real game, never staged by hand.
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] from a seeded source. */
export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}

/** Pick one element of `items` from a seeded source. */
export function randomPick(random, items) {
  return items[Math.floor(random() * items.length)];
}
