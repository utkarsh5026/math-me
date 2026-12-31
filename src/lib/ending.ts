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

/**
 * What Pi acts out on the results screen, over the score:
 *
 * - `duel`: you beat Ip, who takes it badly beside a dancing Pi.
 * - `best`: a new record. The crown is yours, and Pi wears it for you.
 * - `beaten`: Pi was the one you beat. It staggers, then is glad for you.
 * - `perfect`: all three stars. `solved`: done, with a star or more to go. `cheer`: a win in a game without stars.
 * - `over`: not this time. Pi is on your side.
 */
export type WinShowKind = 'duel' | 'best' | 'beaten' | 'perfect' | 'solved' | 'cheer' | 'over'

export interface WinFacts {
  /** Stars earned out of three, for a game that gives them. */
  stars?: number
  best?: boolean
  party: boolean
  /** Ip was the opponent, and lost. */
  beatIp?: boolean
  /** The mood the page asked for (Mascot.tsx). */
  mood: string
}

export function winShowFor({ stars, best, party, beatIp, mood }: WinFacts): WinShowKind {
  if (beatIp) return 'duel'
  if (best) return 'best'
  if (mood === 'dizzy' || mood === 'beaten') return 'beaten'
  if (stars !== undefined) return stars >= 3 ? 'perfect' : stars > 0 ? 'solved' : 'over'
  return party ? 'cheer' : mood === 'proud' ? 'solved' : 'over'
}

/** What Pi says about it. Never what to do differently: that's the hints' job. */
export function winLine(kind: WinShowKind, stars?: number): string {
  switch (kind) {
    case 'duel': return 'We won! We won!'
    case 'best': return 'Look, I’m wearing your crown!'
    case 'beaten': return 'Whoa! You got me!'
    case 'perfect': return 'Every star! Wheee!'
    case 'solved': return stars === undefined ? 'Nice going! That was fun.' : `You did it! ${stars === 2 ? 'One star' : 'Two stars'} still to get.`
    case 'cheer': return 'You did it! Wheee!'
    case 'over': return 'Good try! Shall we go again?'
  }
}
