/**
 * Elo-style rating per puzzle family.
 * score: 1 = solved with no hints, 0.5 = solved with hints, 0 = gave up.
 */
export function expectedScore(player: number, puzzle: number): number {
  return 1 / (1 + 10 ** ((puzzle - player) / 400));
}

export function updateRatings(player: number, puzzle: number, score: number, k = 24) {
  const delta = k * (score - expectedScore(player, puzzle));
  return { player: player + delta, puzzle: puzzle - delta };
}

/** Rating of a puzzle you'd solve about 70% of the time (~147 points below you). */
export const targetRating = (player: number) => player - 147;

export const STARTING_RATING = 1200;
