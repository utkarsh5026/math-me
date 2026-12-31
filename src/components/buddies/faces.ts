import type { Mood } from '../Mascot'
import type { Feel } from './body'

/**
 * The faces on the still sheets (pi-faces.webp and ip-faces.webp), left to
 * right and top to bottom, COLS in a row. src/lab/blender/pictures.mjs draws
 * the sheets from this list, so add a feeling here and run it again.
 */
export const FACES = ['wait', 'hello', 'think', 'happy', 'party', 'proud', 'cheeky', 'giggle', 'gloat', 'shock', 'oops', 'cross', 'sad', 'dizzy', 'sleep', 'star'] as const satisfies readonly Feel[]
export type Face = (typeof FACES)[number]
export const COLS = 4

/** The drawn Pi's moods (Mascot.tsx) as feelings, for a game that changes over. */
const FEEL: Partial<Record<Mood, Face>> = {
  think: 'think', focus: 'think', memorize: 'think', worried: 'oops', nervous: 'oops', oops: 'shock', smug: 'gloat', dizzy: 'dizzy', sleepy: 'sleep', giggle: 'giggle',
  correct: 'happy', cheer: 'happy', impressed: 'star', starstruck: 'star', aha: 'star', party: 'party', levelup: 'party', proud: 'proud', greet: 'hello', ready: 'hello', encourage: 'happy', relieved: 'happy', deflated: 'sad',
}
export const feelOf = (m: Mood): Face => FEEL[m] ?? 'wait'
