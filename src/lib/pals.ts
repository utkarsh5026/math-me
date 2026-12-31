import { hashSeed } from './rng'

/**
 * The cast of the toy box: every game is a little character, and no two look
 * alike. Each one is put together from a body, something on its head, eyes and
 * a mouth, picked to suit its game (Mines has a fuse, Dots sees with three
 * eyes, Boss Battle wears a crown). They are drawn in src/components/Pal.tsx.
 *
 * A game with no entry here still gets a face of its own, dealt from its route,
 * so it looks the same on every visit.
 */
export const BODIES = ['ball', 'block', 'egg', 'gumdrop', 'hex', 'drop', 'cloud', 'bean'] as const
export const TOPS = ['none', 'cat', 'bear', 'bunny', 'horns', 'antenna', 'feelers', 'tuft', 'leaf', 'fuse', 'crown', 'party', 'phones', 'bow', 'cap', 'spikes'] as const
export const EYES = ['round', 'big', 'dots', 'sleepy', 'one', 'side', 'odd', 'specs', 'brave', 'lashes', 'three', 'wide'] as const
export const MOUTHS = ['smile', 'grin', 'oh', 'tongue', 'flat', 'smirk', 'kitty', 'tooth', 'wobble'] as const
/** What it does when the search finds it. */
export const CHEERS = ['hop', 'spin', 'wiggle', 'squash', 'nod'] as const

export interface Pal {
  body: (typeof BODIES)[number]
  top: (typeof TOPS)[number]
  eyes: (typeof EYES)[number]
  mouth: (typeof MOUTHS)[number]
  cheer: (typeof CHEERS)[number]
}

/** body, top, eyes, mouth, cheer */
const CAST: Readonly<Record<string, readonly [Pal['body'], Pal['top'], Pal['eyes'], Pal['mouth'], Pal['cheer']]>> = {
  '/pour': ['drop', 'none', 'big', 'tongue', 'squash'],
  '/slide': ['block', 'cap', 'side', 'smirk', 'wiggle'],
  '/robots': ['block', 'antenna', 'round', 'flat', 'nod'],
  '/glow': ['ball', 'tuft', 'sleepy', 'smile', 'hop'],
  '/roll': ['block', 'none', 'dots', 'grin', 'spin'],
  '/pancakes': ['gumdrop', 'leaf', 'round', 'tongue', 'squash'],
  '/traffic': ['bean', 'cap', 'brave', 'grin', 'wiggle'],
  '/wrap': ['cloud', 'feelers', 'wide', 'smile', 'spin'],
  '/dollar': ['ball', 'party', 'lashes', 'smile', 'nod'],
  '/gears': ['hex', 'spikes', 'one', 'flat', 'spin'],
  '/chaser': ['egg', 'bunny', 'side', 'oh', 'hop'],
  '/pastme': ['bean', 'phones', 'odd', 'smirk', 'nod'],
  '/achoo': ['cloud', 'none', 'dots', 'wobble', 'squash'],
  '/borders': ['gumdrop', 'cat', 'dots', 'grin', 'wiggle'],
  '/kitchen': ['bean', 'cap', 'brave', 'tongue', 'hop'],
  '/mines': ['ball', 'fuse', 'brave', 'tooth', 'hop'],
  '/liars': ['egg', 'horns', 'side', 'smirk', 'wiggle'],
  '/alibi': ['gumdrop', 'cap', 'specs', 'flat', 'nod'],
  '/code': ['egg', 'feelers', 'specs', 'kitty', 'nod'],
  '/rule': ['gumdrop', 'bow', 'brave', 'flat', 'nod'],
  '/onelie': ['drop', 'horns', 'lashes', 'smirk', 'wiggle'],
  '/balance': ['bean', 'antenna', 'wide', 'flat', 'wiggle'],
  '/loop': ['ball', 'leaf', 'one', 'smile', 'spin'],
  '/bridges': ['cloud', 'cap', 'round', 'grin', 'squash'],
  '/dominoes': ['block', 'bow', 'dots', 'kitty', 'nod'],
  '/dots': ['hex', 'none', 'three', 'smile', 'hop'],
  '/nim': ['gumdrop', 'party', 'odd', 'tongue', 'hop'],
  '/hex': ['hex', 'crown', 'brave', 'smirk', 'nod'],
  '/pattern': ['block', 'phones', 'big', 'oh', 'wiggle'],
  '/curtain': ['gumdrop', 'bunny', 'lashes', 'grin', 'squash'],
  '/chime': ['gumdrop', 'phones', 'sleepy', 'smile', 'wiggle'],
  '/keys': ['egg', 'tuft', 'one', 'tooth', 'nod'],
  '/compass': ['ball', 'antenna', 'wide', 'oh', 'spin'],
  '/untangle': ['cloud', 'tuft', 'odd', 'wobble', 'wiggle'],
  '/fold': ['hex', 'bow', 'big', 'kitty', 'squash'],
  '/target': ['ball', 'spikes', 'specs', 'grin', 'hop'],
  '/sumtrail': ['bean', 'feelers', 'round', 'tongue', 'wiggle'],
  '/ladder': ['egg', 'party', 'wide', 'tooth', 'hop'],
  '/hive': ['hex', 'feelers', 'lashes', 'smile', 'wiggle'],
  '/picheats': ['ball', 'horns', 'odd', 'smirk', 'spin'],
  '/trace': ['drop', 'cat', 'side', 'kitty', 'wiggle'],
  '/groups': ['cloud', 'bear', 'three', 'grin', 'squash'],
  '/fillin': ['block', 'leaf', 'specs', 'smile', 'nod'],
  '/wordsquare': ['block', 'cat', 'wide', 'tongue', 'squash'],
  '/cipher': ['drop', 'cap', 'one', 'flat', 'spin'],
  '/cryptic': ['bean', 'bow', 'specs', 'oh', 'nod'],
  '/cut': ['egg', 'spikes', 'brave', 'kitty', 'hop'],
  '/daily': ['ball', 'bear', 'dots', 'smile', 'nod'],
  '/review': ['bean', 'bunny', 'sleepy', 'wobble', 'nod'],
  '/sprint': ['drop', 'spikes', 'side', 'grin', 'wiggle'],
  '/survival': ['cloud', 'horns', 'brave', 'tooth', 'hop'],
  '/zen': ['egg', 'leaf', 'sleepy', 'flat', 'nod'],
  '/pop': ['ball', 'bow', 'big', 'oh', 'squash'],
  '/gates': ['gumdrop', 'crown', 'wide', 'grin', 'hop'],
  '/beat': ['hex', 'phones', 'dots', 'tongue', 'wiggle'],
  '/checkout': ['ball', 'cap', 'one', 'smirk', 'spin'],
  '/shop': ['bean', 'cat', 'round', 'smile', 'nod'],
  '/boss': ['gumdrop', 'horns', 'one', 'tooth', 'squash'],
  '/deckrun': ['block', 'crown', 'odd', 'grin', 'spin'],
  '/compare': ['egg', 'bear', 'odd', 'oh', 'wiggle'],
  '/memory': ['cloud', 'antenna', 'big', 'flat', 'nod'],
  '/tricks': ['drop', 'party', 'specs', 'grin', 'spin'],
}

const deal = <T,>(xs: readonly T[], to: string, part: string): T => xs[hashSeed(`${part}${to}`) % xs.length]

/** The character for a game, by its route. */
export function palOf(to: string): Pal {
  const c = CAST[to]
  return c ? { body: c[0], top: c[1], eyes: c[2], mouth: c[3], cheer: c[4] }
    : { body: deal(BODIES, to, 'b'), top: deal(TOPS, to, 't'), eyes: deal(EYES, to, 'e'), mouth: deal(MOUTHS, to, 'm'), cheer: deal(CHEERS, to, 'c') }
}

/** Every route that has a hand-picked character. */
export const CAST_ROUTES = Object.keys(CAST)
