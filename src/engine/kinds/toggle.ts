import type { PuzzleKind } from "../types.ts";
import { randInt, rng } from "../rng.ts";

/**
 * Lights out. Pressing a cell flips it and its 4 neighbours; clear the board.
 *
 * The idea: pressing twice cancels, and order doesn't matter. So a solution
 * is a SET of cells, and "is light j on at the end?" is a sum mod 2.
 * The whole puzzle is a linear system over GF(2), solved by Gaussian elimination.
 *
 * Boards are bitmasks (bit i = cell i is lit). Up to 5x5 = 25 cells, one
 * equation fits in a 32-bit int: 25 coefficient bits + 1 answer bit.
 */
export interface TogglePuzzle {
  n: number;
  board: number;
  seed: number;
  level: number;
}

export const MAX_N = 5;

export const popcount = (x: number) => {
  let c = 0;
  while (x) {
    x &= x - 1;
    c++;
  }
  return c;
};

/** Cells that pressing cell i flips: itself and its orthogonal neighbours. */
export function pressMask(n: number, i: number): number {
  const r = Math.floor(i / n);
  const c = i % n;
  let m = 1 << i;
  if (r > 0) m |= 1 << (i - n);
  if (r < n - 1) m |= 1 << (i + n);
  if (c > 0) m |= 1 << (i - 1);
  if (c < n - 1) m |= 1 << (i + 1);
  return m;
}

/** Apply a set of presses (bitmask) to a board. Order doesn't matter, so XOR is enough. */
export function applyPresses(n: number, board: number, presses: number): number {
  let b = board;
  for (let i = 0; i < n * n; i++) if ((presses >> i) & 1) b ^= pressMask(n, i);
  return b;
}

/** Smallest set of presses that clears `board`, or null if it can't be cleared. */
export function minimalSolution(n: number, board: number): number | null {
  if (n < 1 || n > MAX_N) throw new RangeError(`board size must be 1..${MAX_N}`);
  const N = n * n;
  // Equation j: presses touching light j must sum (mod 2) to light j's state.
  // "press i touches j" is symmetric, so equation j's coefficients = pressMask(n, j).
  const rows = Array.from({ length: N }, (_, j) => pressMask(n, j) | (((board >> j) & 1) << N));
  const pivots: number[] = [];
  let r = 0;
  for (let col = 0; col < N && r < N; col++) {
    let p = -1;
    for (let k = r; k < N; k++) {
      if ((rows[k] >> col) & 1) {
        p = k;
        break;
      }
    }
    if (p === -1) continue; // no pivot: this press is a free choice
    [rows[r], rows[p]] = [rows[p], rows[r]];
    for (let k = 0; k < N; k++) if (k !== r && (rows[k] >> col) & 1) rows[k] ^= rows[r];
    pivots.push(col);
    r++;
  }
  for (let k = r; k < N; k++) if ((rows[k] >> N) & 1) return null; // 0 = 1

  // Try every setting of the free presses; keep the smallest.
  // 3x3: 0 free (unique answer). 4x4: 4 free (16 tries). 5x5: 2 free (4 tries).
  const free: number[] = [];
  for (let c = 0; c < N; c++) if (!pivots.includes(c)) free.push(c);
  let best: number | null = null;
  for (let f = 0; f < 1 << free.length; f++) {
    let x = 0;
    free.forEach((c, k) => {
      if ((f >> k) & 1) x |= 1 << c;
    });
    pivots.forEach((c, k) => {
      let v = (rows[k] >> N) & 1;
      for (const fc of free) if ((rows[k] >> fc) & 1) v ^= (x >> fc) & 1;
      if (v) x |= 1 << c;
    });
    if (best === null || popcount(x) < popcount(best)) best = x;
  }
  return best;
}

/** Level -> board size and how many presses the best solution should need. */
export function levelSpec(level: number): { n: number; presses: number } {
  const l = Math.max(1, Math.floor(level));
  if (l <= 3) return { n: 3, presses: l + 1 }; // 2..4
  if (l <= 6) return { n: 4, presses: l }; // 4..6
  return { n: 5, presses: Math.min(l, 12) }; // 7..12
}

/**
 * Generate -> solve -> grade -> keep. Start from a dark board and press
 * `presses` distinct random cells (solvable by construction), then keep it
 * only if its *minimal* solution really needs that many presses. On 4x4 and
 * 5x5 random presses can cancel into a shorter solution, so we retry.
 */
export function generateToggle(seed: number, level: number): TogglePuzzle {
  const { n, presses } = levelSpec(level);
  const rand = rng(seed);
  const N = n * n;
  let fallback = 0;
  for (let attempt = 0; attempt < 200; attempt++) {
    let set = 0;
    while (popcount(set) < presses) set |= 1 << randInt(rand, N);
    const board = applyPresses(n, 0, set);
    const best = minimalSolution(n, board);
    if (best !== null && popcount(best) === presses) return { n, board, seed, level };
    if (best !== null && popcount(best) > popcount(minimalSolution(n, fallback) ?? 0)) fallback = board;
  }
  return { n, board: fallback, seed, level };
}

export const toggle: PuzzleKind<TogglePuzzle, number> = {
  id: "toggle",
  family: "invariants",
  generate: generateToggle,
  solve(p) {
    const answer = minimalSolution(p.n, p.board);
    if (answer === null) throw new Error("generated an unsolvable board");
    return { answer, work: popcount(answer) };
  },
  check: (p, presses) => applyPresses(p.n, p.board, presses) === 0,
  hints: [
    "Does the order of your presses change the final board?",
    "Pressing the same cell twice cancels out, so each cell is pressed once or not at all.",
    "Work row by row: the presses in each row are forced by the lights left in the row above.",
  ],
};
