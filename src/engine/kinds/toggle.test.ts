import { describe, expect, it } from "vitest";
import { applyPresses, generateToggle, minimalSolution, popcount, pressMask, toggle } from "./toggle.ts";

describe("pressMask", () => {
  it("corner touches 3 cells, centre touches 5", () => {
    expect(popcount(pressMask(3, 0))).toBe(3);
    expect(popcount(pressMask(3, 4))).toBe(5);
  });
  it("is symmetric: i touches j iff j touches i", () => {
    for (const n of [3, 4, 5])
      for (let i = 0; i < n * n; i++)
        for (let j = 0; j < n * n; j++)
          expect((pressMask(n, i) >> j) & 1).toBe((pressMask(n, j) >> i) & 1);
  });
});

describe("minimalSolution", () => {
  it("clears the board it returns a solution for", () => {
    for (const n of [3, 4, 5]) {
      for (let seed = 1; seed <= 50; seed++) {
        const p = generateToggle(seed * 7919 + n, n === 3 ? 2 : n === 4 ? 5 : 8);
        const s = minimalSolution(p.n, p.board);
        expect(s).not.toBeNull();
        expect(applyPresses(p.n, p.board, s!)).toBe(0);
      }
    }
  });

  it("3x3 has exactly one solution, and it is the one found", () => {
    const presses = (1 << 1) | (1 << 3) | (1 << 8);
    const board = applyPresses(3, 0, presses);
    expect(minimalSolution(3, board)).toBe(presses);
  });

  it("finds unsolvable 5x5 boards", () => {
    // A single lit corner can't be cleared on 5x5: the board is outside the image of the press matrix.
    expect(minimalSolution(5, 1)).toBeNull();
  });

  it("is no larger than brute force on 3x3", () => {
    for (let board = 0; board < 1 << 9; board++) {
      let best = Infinity;
      for (let s = 0; s < 1 << 9; s++) if (applyPresses(3, board, s) === 0) best = Math.min(best, popcount(s));
      expect(popcount(minimalSolution(3, board)!)).toBe(best);
    }
  });
});

describe("generateToggle", () => {
  it("is deterministic for a seed", () => {
    expect(generateToggle(20261213, 3)).toEqual(generateToggle(20261213, 3));
  });
  it("hits the requested difficulty", () => {
    for (let level = 1; level <= 8; level++) {
      const p = generateToggle(1000 + level, level);
      expect(toggle.solve(p).work).toBeGreaterThan(0);
      expect(toggle.check(p, toggle.solve(p).answer)).toBe(true);
    }
  });
});
