/**
 * mulberry32: a tiny seeded PRNG. Same seed, same sequence, on every device.
 * That makes every puzzle reproducible ("toggle#81723") and the daily puzzle
 * is just the date turned into a seed.
 */
export type Rand = () => number;

export function rng(seed: number): Rand {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [0, max). */
export const randInt = (rand: Rand, max: number) => Math.floor(rand() * max);

/** 2026-12-13 -> 20261213. Local date, so the puzzle changes at your midnight. */
export function dailySeed(date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
