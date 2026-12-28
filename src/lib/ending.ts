/**
 * Which ending sound the results screen plays. A sound means one thing everywhere:
 *
 * - `best`: you beat your own record. Always played, because no page announces it earlier.
 * - `perfect`: full marks (par, or 3 stars). Pages whose own solve sound already says so don't pass it.
 * - `solved`: the board is done.
 * - `over`: a timed round ran out without a record. Soft, never a win.
 */
export type Ending = 'best' | 'perfect' | 'solved' | 'over'

export interface EndingFacts {
  /** Pi parties: the result is worth celebrating. */
  party: boolean
  /** The screen says this is a new best. */
  best?: boolean
  /** Full marks, and the page hasn't said so with a sound yet. */
  perfect?: boolean
  /** The page already played its solve sound when the board was finished. */
  rang?: boolean
  /** A round that ends by itself (a clock, hearts), so ending it isn't a win. */
  over?: boolean
}

/** The one ending to play, or null when the page has already said it all. */
export function endingFor({ party, best, perfect, rang, over }: EndingFacts): Ending | null {
  if (best) return 'best'
  if (perfect) return 'perfect'
  if (rang) return null
  if (party) return 'solved'
  return over ? 'over' : null
}
