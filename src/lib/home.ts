import { PUZZLE_MODES, type PuzzleMode } from './puzzleStats'
import { seeded, shuffle } from './rng'
import type { Session } from './storage'

/**
 * Home's game picker. Instead of one long list of equal banners, Pi asks a
 * first-time player one question ("What sounds fun right now?") and answers
 * with a few games of that kind, each with one line on why it's worth a try.
 * The full list is grouped by the same kinds of fun.
 *
 * The groups are about what playing feels like, not the maths behind it, so
 * anyone can answer the question. Every puzzle sits in at most one group; a
 * puzzle added later and not yet placed shows in its own "New" group on Home
 * (see `ungrouped`), so a new game is never hidden.
 */

export type Kind = 'plan' | 'detective' | 'pi' | 'memory' | 'shapes' | 'words'
/** An answer to Pi's question: one kind of fun, or "Surprise me". */
export type Answer = Kind | 'surprise'

export interface Group {
  k: Kind
  title: string
  /** One line under the group's heading: what the fun feels like. */
  pitch: string
  /** The answer as the player says it, on the picker tile. */
  ask: string
  /** In Pi's order of preference for a first game of this kind. */
  modes: readonly PuzzleMode[]
}

export const GROUPS: readonly Group[] = [
  { k: 'plan', title: 'Plan ahead', pitch: 'Find the shortest way. Every board has a best answer.', ask: 'Plan clever moves',
    modes: ['pour', 'slide', 'robots', 'glow', 'roll', 'pancakes', 'traffic', 'wrap', 'dollar', 'gears', 'chaser', 'pastme', 'achoo', 'borders', 'kitchen'] },
  { k: 'detective', title: 'Detective', pitch: 'Every clue counts. Work it out, never guess.', ask: 'Solve a mystery',
    modes: ['mines', 'liars', 'alibi', 'code', 'rule', 'onelie', 'balance', 'loop', 'bridges', 'dominoes', 'dots'] },
  { k: 'pi', title: 'Beat Ip', pitch: 'Two-player games. Ip plays well, so find its weak spot.', ask: 'Beat naughty Ip',
    modes: ['nim', 'hex', 'cut'] },
  { k: 'memory', title: 'Memory and rhythm', pitch: 'Watch, listen, then play it back.', ask: 'Test my memory',
    modes: ['pattern', 'curtain', 'chime', 'keys', 'compass'] },
  { k: 'shapes', title: 'Shapes and numbers', pitch: 'Drag, fold and add your way to the answer.', ask: 'Play with shapes',
    modes: ['untangle', 'fold', 'target', 'sumtrail'] },
  { k: 'words', title: 'Words', pitch: 'The same fair puzzles, played with letters.', ask: 'Play with words',
    modes: ['ladder', 'hive', 'picheats', 'trace', 'groups', 'fillin', 'wordsquare', 'cipher', 'cryptic'] },
]

/** Why each game is worth a try, in one line, shown with Pi's picks. A game without one shows its usual subtitle. */
export const WHY: Partial<Record<PuzzleMode, string>> = {
  cut: 'Saw your beams and bring Ip’s down with them. The last to cut wins.',
  pour: 'Measure 4 litres with a 3 and a 5. The first boards teach you.',
  slide: 'The classic sliding tiles, with a best score to chase.',
  compass: 'Remember where the buddies sit, then find them after the sky turns.',
  rule: 'Only some trios get in. Find out why, then run the door.',
  robots: 'Zip only stops at walls. Bounce it onto the star.',
  chaser: 'Reach the door before you’re caught. Every monster moves its own way.',
  pastme: 'Hold a door, rewind, and walk through it with your earlier self.',
  kitchen: 'One knife, one pan, one oven. Who goes first decides when you eat.',
  borders: 'There are fewer berries. Move the lines, and they win anyway.',
  achoo: 'Everyone sneezes in turn. Nudge them so the cakes stay dry.',
  glow: 'Every tap flips its neighbours too. Switch them all off.',
  roll: 'Tip the die across the board so it lands the right way up.',
  pancakes: 'Flip the stack with a spatula until it sits in order.',
  traffic: 'Shuffle the cars until yours can drive out.',
  wrap: 'Slide whole rows round until every gumdrop is home.',
  dollar: 'Lend and borrow coins until nobody is in debt.',
  gears: 'Take gears out of a stuck machine until everyone spins.',
  mines: 'Every candy bomb can be found by logic alone.',
  liars: 'Some tell the truth, some always lie. Who is who?',
  alibi: 'Nobody’s words count here, only the times. Slide the bars and catch the liar.',
  code: 'Ask the owls yes or no and crack the code.',
  balance: 'One coin is fake. Find it in as few weighings as you can.',
  loop: 'Draw one loop that fits every number.',
  bridges: 'Build bridges until every island is linked and every number fits.',
  dominoes: 'Cover the board with dominoes, or spot why you never can.',
  dots: 'Pair up the colours until every one is even.',
  nim: 'Take the last macaron and you win. There is a secret.',
  hex: 'Join hands across the pond before your rival does.',
  onelie: 'Ask yes or no to find Pi’s number. One answer may be a lie.',
  pattern: 'Remember each part, tap it back, and hear your song grow.',
  curtain: 'Remember the row, then sort it with the curtain down.',
  chime: 'Hear a little groove and play it back on the bells.',
  keys: 'Remember which key opens which lock.',
  untangle: 'Drag the dots until no lines cross. Very relaxing.',
  fold: 'Stick on ears, paws and a tail, fold it up, and wake a pal.',
  target: 'Four numbers, one target: make 24.',
  sumtrail: 'Draw the longest line of numbers that adds up.',
  ladder: 'Turn CAT into DOG, one letter at a time.',
  hive: 'Seven letters. How many words can you find?',
  picheats: 'Pi keeps changing its secret word. Corner it.',
  trace: 'Drag across the letters to spell hidden words.',
  groups: 'Sort sixteen words into four groups by spelling or meaning.',
  fillin: 'Every word fits in exactly one place.',
  wordsquare: 'Every row and every column spells a word.',
  cipher: 'Every letter of a saying was swapped. Crack it back.',
  cryptic: 'Every clue says its answer twice. Take one apart each day.',
}

/** Games whose first boards teach the moves in about a minute: what "Surprise me" deals a newcomer. */
export const EASY: ReadonlySet<PuzzleMode> = new Set<PuzzleMode>(['pour', 'pattern', 'untangle', 'nim', 'slide', 'roll', 'ladder', 'trace', 'glow', 'mines'])

/** How many games Pi suggests for one answer. */
export const PICKS = 3

export const groupOf = (m: PuzzleMode): Group | undefined => GROUPS.find(g => g.modes.includes(m))

/** Puzzles not placed in any group yet, so Home can still show them. */
export const ungrouped = (modes: readonly PuzzleMode[] = PUZZLE_MODES): PuzzleMode[] => modes.filter(m => !groupOf(m))

/**
 * Pi's picks for an answer. A brand-new player gets each group's first games
 * (the gentlest way in). Once they've played, games they haven't tried come
 * first, so the picker keeps finding them something new. "Surprise me" deals
 * games from different groups: easy ones for a newcomer, unplayed ones after
 * that (or any, once everything is played). `seed` changes the surprise.
 */
export function picksFor(answer: Answer, played: ReadonlySet<string>, seed: number): PuzzleMode[] {
  const fresh = (m: PuzzleMode) => !played.has(m)
  if (answer !== 'surprise') {
    const modes = GROUPS.find(g => g.k === answer)!.modes
    return [...modes.filter(fresh), ...modes.filter(m => !fresh(m))].slice(0, PICKS)
  }
  const grouped = GROUPS.flatMap(g => g.modes)
  const unplayed = grouped.filter(fresh)
  const pool = played.size === 0 ? grouped.filter(m => EASY.has(m)) : unplayed.length ? unplayed : grouped
  const out: PuzzleMode[] = []
  const used = new Set<Kind>()
  for (const m of shuffle(seeded(seed), pool)) {
    const k = groupOf(m)!.k
    if (used.has(k)) continue
    used.add(k)
    out.push(m)
    if (out.length === PICKS) break
  }
  return out
}

const isPuzzle = (m: string): m is PuzzleMode => (PUZZLE_MODES as readonly string[]).includes(m)

/** The puzzle played most recently, for Home's "pick up where you left off" card; null before any puzzle. */
export function lastPuzzle(sessions: readonly Session[]): PuzzleMode | null {
  let best: Session | null = null
  for (const s of sessions) if (isPuzzle(s.mode) && (!best || s.at > best.at)) best = s
  return best ? (best.mode as PuzzleMode) : null
}
