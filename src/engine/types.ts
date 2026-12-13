/**
 * The contract every puzzle kind follows.
 * P = the puzzle state, A = an answer the player gives.
 * Engine code never imports React, so it can be tested alone,
 * run in a Web Worker, or ported to Rust/WASM later.
 */
export interface PuzzleKind<P, A> {
  id: string;
  family: Family;
  /** Deterministic: the same seed and level always give the same puzzle. */
  generate(seed: number, level: number): P;
  /** work = how hard the solver found it; the starting difficulty signal. */
  solve(p: P): { answer: A; work: number };
  check(p: P, a: A): boolean;
  /** Nudge, name of the idea, nearly the solution. */
  hints: readonly [string, string, string];
}

export type Family = "invariants" | "strategy" | "counting";
