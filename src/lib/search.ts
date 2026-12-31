import { ALL_PUZZLES, TRAINING, type Game } from '../components/games'
import { EASY, GROUPS, WHY } from './home'
import { NEWS } from './news'

/**
 * Game search, the part with no UI (src/components/GameSearch.tsx is the toy box).
 * A game is searchable as soon as it is in `games.ts`: its name, its line on
 * Home, Pi's reason to try it, its group and its What's new cards are all read
 * from where they already live. EXTRA only adds words those don't say, and is
 * optional.
 *
 * Matching is forgiving, because this is typed with a thumb: half-typed words,
 * plurals, missing spaces and small slips all count. A slip is only guessed at
 * when no game has the word as typed, so "cut" never brings up "cat".
 */

/** `ways`: named ways to play inside a game, shown on the result ("Has Rush hour"). `about`: what people might call it. */
type Extra = { ways?: readonly string[]; about?: string }
export const EXTRA: Readonly<Record<string, Extra>> = {
  '/slide': { ways: ['Maths tiles'], about: 'fifteen puzzle, 15 puzzle, numbers, order' },
  '/glow': { about: 'lights out, light, lamp, night, stars, music' },
  '/sumtrail': { ways: ['The climb', 'The ladder', 'Clear the board'], about: 'adding, addition, sums, numbers, line, draw' },
  '/pour': { ways: ['Golf', 'Café', 'Trio'], about: 'water, litres, drinks, cups, customers' },
  '/nim': { about: 'sweets, heaps, duel, versus, two player' },
  '/hex': { about: 'hexagons, duel, versus, two player, connect, rivals, pond, friends, holding hands, tricks, pip, dash, swipe, tic and toc, hoot' },
  '/cut': { about: 'building site, beams, wood, saw, crane, timber, duel, versus, two player' },
  '/onelie': { ways: ['Two lies', 'Runs only'], about: 'questions, guess, liar' },
  '/balance': { about: 'coins, money, weigh, scales, seesaw, weight' },
  '/dots': { about: 'cards, colours, colors, prism, light, lantern, fireflies' },
  '/roll': { about: 'dice, cube, rolling' },
  '/pancakes': { ways: ['Orders'], about: 'food, cooking, sort, sorting, kitchen' },
  '/robots': { ways: ['Portals', 'Bumpers', 'Sticky pads', 'One-way doors'], about: 'robot, bounce, maze' },
  '/dollar': { about: 'money, coins, lend, share, bank' },
  '/code': { about: 'dials, lock, safe, questions, birds' },
  '/rule': { ways: ['2-4-6'], about: 'numbers, club, guess, science' },
  '/wrap': { about: 'sweets, critters, rows, colours, colors' },
  '/mines': { about: 'minesweeper, bombs, flags' },
  '/liars': { about: 'truth, lie, people, faces, logic' },
  '/alibi': { about: 'detective, mystery, timeline, party, liar, clock' },
  '/loop': { about: 'slitherlink, rope, fence, draw' },
  '/bridges': { about: 'hashi, islands, sea' },
  '/curtain': { ways: ['Expert'], about: 'cards, magic, magician, sort, sorting' },
  '/pattern': { about: 'pads, repeat, copy, music, lights, band, song, drums, beat' },
  '/compass': { about: 'stars, space, night, map, turn, rotate' },
  '/chime': { about: 'music, song, tune, bells, beat, sound' },
  '/untangle': { ways: ['Free play', 'Pictures'], about: 'knots, string, strings, rubber bands, music, relax, calm' },
  '/dominoes': { about: 'domino, tiles, tiling' },
  '/keys': { about: 'locks, vault, adding' },
  '/fold': { about: 'cube, paper, origami, box, 3d, net, animals, stickers, cat, robot' },
  '/chaser': { about: 'chase, maze, escape, catch, run, monster' },
  '/pastme': { about: 'time travel, rewind, clone, ghost' },
  '/kitchen': { about: 'cook, cooking, chef, food, dinner, oven, pan, knife, recipe, schedule, time, restaurant, pizza' },
  '/borders': { about: 'vote, map, gerrymander, election, cake, strawberry, blueberry, fruit, area' },
  '/achoo': { about: 'sneeze, animals, cake, birthday, picnic' },
  '/traffic': { ways: ['Rush hour', 'Park it'], about: 'cars, trucks, vehicles, driving, parking, road, jam' },
  '/gears': { about: 'cogs, machine, wheels, engine, unjam, stuck' },
  '/target': { about: '24, numbers, arithmetic, sums, fractions' },
  '/ladder': { ways: ['Relays', 'Opposites'], about: 'spelling, letters, words' },
  '/hive': { about: 'spelling, bee, flower, letters' },
  '/fillin': { about: 'crossword, letters' },
  '/trace': { about: 'word search, spelling, letters' },
  '/wordsquare': { about: 'crossword, grid, letters' },
  '/picheats': { about: 'guess the word, letters, cheat' },
  '/groups': { about: 'animals, clothes, vehicles, weather, spelling, bins' },
  '/cipher': { about: 'secret code, cryptogram, quotes, spy, letters' },
  '/cryptic': { about: 'crossword, clues, daily' },
  '/sprint': { about: 'speed, fast, quick, timer, sums' },
  '/survival': { about: 'lives, endless, sums' },
  '/zen': { about: 'calm, relax, endless, practice, sums' },
  '/pop': { about: 'bubbles, balloons, primes, factors, multiples' },
  '/gates': { about: 'running, stampede, crowd, army, monsters, boss, order of operations' },
  '/beat': { about: 'music, rhythm, times tables, multiplication, multiply, xylophone' },
  '/checkout': { about: 'darts, dartboard, subtraction, minus' },
  '/shop': { ways: ['Moon market'], about: 'money, coins, shopping, store, customers, cash' },
  '/boss': { ways: ['Endless tower'], about: 'fight, monster, battle, sums' },
  '/deckrun': { about: 'deck, cards, daily, perks' },
  '/compare': { about: 'fractions, percentages, estimate, greater, quick' },
  '/memory': { ways: ['Digit span', 'Backwards'], about: 'numbers, digits, remember, train' },
  '/tricks': { about: 'learn, shortcuts, multiply, squares, mental maths' },
  '/daily': { about: 'today, everyone, challenge, sums' },
  '/review': { about: 'mistakes, practice, weak spots, repeat' },
}

/** Screens that are played but have no entry in games.ts. */
const OTHERS: Game[] = [
  { to: '/daily', title: 'Daily Mix', sub: 'Same 20 problems for all', icon: 'calendar', tone: 'violet' },
  { to: '/review', title: 'Review', sub: 'Catch your weak spots', icon: 'refresh', tone: 'lilac' },
]

type Kind = 'name' | 'way' | 'about' | 'text'
/** `w` is how much a match counts: a game's first few "about" words describe it better than its last. */
interface Field { kind: Kind; label: string; words: string[]; w: number }
export interface Entry extends Game { group: string; fields: Field[] }
/** One result. `why` says what matched when it isn't the name, so the player isn't left wondering. */
export interface Hit { game: Entry; score: number; why: string | null }
export interface Found { hits: Hit[]; /** Nothing matched as typed, so these are the closest. */ near: boolean }

const WEIGHT: Record<Kind, number> = { name: 10, way: 8, about: 6, text: 3 }

/** Lower case, no accents or punctuation: "Café" and "cafe", "Fill-in" and "fill in" are the same. */
export const words = (s: string): string[] =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]/g, '').replace(/×/g, 'x').split(/[^a-z0-9]+/).filter(Boolean)

/** The words of a phrase plus the phrase run together, so "gaterunner" finds Gate Runner. */
const joined = (s: string) => { const w = words(s); return w.length > 1 ? [...w, w.join('')] : w }

const newsOf = new Map<string, string>()
for (const n of NEWS) newsOf.set(n.to, `${newsOf.get(n.to) ?? ''} ${n.title} ${n.text}`)
const easy = new Set([...EASY].map(m => `/${m}`))

function entry(g: Game & { mode?: string }): Entry {
  const gr = GROUPS.find(x => (x.modes as readonly string[]).includes(g.mode ?? ''))
  const x = EXTRA[g.to]
  const about = [x?.about, gr?.title, gr?.ask, g.mode ? 'puzzle' : 'training', easy.has(g.to) ? 'easy, beginner' : '']
    .filter(s => s !== undefined && s !== '').join(', ').split(', ')
  return {
    ...g, group: gr?.title ?? (g.mode ? 'Just added' : 'Training'),
    fields: [
      { kind: 'name', label: g.title, words: joined(g.title), w: WEIGHT.name },
      ...(x?.ways ?? []).map(w => ({ kind: 'way' as const, label: w, words: joined(w), w: WEIGHT.way })),
      ...about.map((a, i) => ({ kind: 'about' as const, label: a, words: joined(a), w: WEIGHT.about - i * 0.05 })),
      { kind: 'text', label: '', words: words(`${g.sub} ${(g.mode && (WHY as Record<string, string>)[g.mode]) ?? ''} ${newsOf.get(g.to) ?? ''}`), w: WEIGHT.text },
    ],
  }
}

/** Every game, in Home's order: by group, then anything not on a shelf yet, then Training. */
const at = (m: string) => { const i = GROUPS.flatMap(g => g.modes as readonly string[]).indexOf(m); return i < 0 ? 999 : i }
export const CATALOG: readonly Entry[] = [...[...ALL_PUZZLES].sort((a, b) => at(a.mode) - at(b.mode)), ...OTHERS, ...TRAINING].map(entry)

/** Words that say nothing about which game: "the game with cars" is a search for cars. */
const FILLER = new Set('a an and find for game games i in is it like me my of on or play show the to want where with you your'.split(' '))

const stem = (w: string) => w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 5 && w.endsWith('ing') ? w.slice(0, -3)
  : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w

/** How well a typed word fits a game's word as typed, 0 to 1. */
function fit(q: string, w: string): number {
  if (q === w) return 1
  const a = stem(q), b = stem(w)
  if (a === b) return 0.95
  if (w.startsWith(q)) return 0.6 + 0.3 * (q.length / w.length)
  return a.length > 3 && w.startsWith(a) ? 0.6 : 0
}

/** Slips between two words: a letter wrong, missing, extra, or two swapped. */
export function slips(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
  }
  return d[a.length][b.length]
}

/** How well a mistyped word fits: one slip from 4 letters, two from 7. The game's word may still be half typed. */
function nearFit(q: string, w: string, kind: Kind): number {
  // Four letters are easily one slip from something else ("hard" and "cards"), so they only reach for a name.
  if (kind === 'text' || q.length < (kind === 'name' ? 4 : 5) || w.length < 3 || q.length > w.length + 2) return 0
  const max = q.length > 6 ? 2 : 1
  let best = slips(q, w)
  for (const n of [q.length - 1, q.length, q.length + 1]) if (n >= 3 && n < w.length) best = Math.min(best, slips(q, w.slice(0, n)) + 0.3)
  return best < max + 0.5 ? 0.75 - 0.2 * best : 0
}

type Best = { v: number; f: Field | null }
function bestOf(e: Entry, q: string, how: (q: string, w: string, kind: Kind) => number): Best {
  let v = 0, hit: Field | null = null
  for (const f of e.fields) for (const w of f.words) {
    // One letter only starts a name: every game has some word beginning with "s".
    if (q.length < 2 && f.kind !== 'name') continue
    const s = how(q, w, f.kind) * f.w
    if (s > v) { v = s; hit = f }
  }
  return { v, f: hit }
}

/** The games a search finds, best first. An empty search finds nothing (the screen shows the whole shelf instead). */
export function searchGames(raw: string, games: readonly Entry[] = CATALOG): Found {
  const all = words(raw)
  if (!all.length) return { hits: [], near: false }
  const said = all.filter(w => !FILLER.has(w))
  const qs = said.length ? said : all
  let near = false
  const table = qs.map(q => {
    const asTyped = games.map(e => bestOf(e, q, fit))
    if (asTyped.some(b => b.v > 0)) return asTyped
    near = true
    return games.map(e => bestOf(e, q, nearFit))
  })
  const run = all.join('')
  const rank = (every: boolean): Hit[] => {
    const hits: Hit[] = []
    games.forEach((game, i) => {
      const got = table.map(r => r[i])
      let v = got.reduce((s, b) => s + b.v, 0) / qs.length
      let f = got.reduce((a, b) => (b.v > a.v ? b : a)).f
      if (every && got.some(b => b.v === 0)) { v = 0; f = null }
      // What was typed, spaces and all, against each name and way to play: "sumtr", "rush h", "one lie".
      for (const x of game.fields) if (x.kind === 'name' || x.kind === 'way') {
        const w = x.words[x.words.length - 1]
        if (w === run) { v = Math.max(v, WEIGHT[x.kind] + 5); f = x } else if (run.length > 1 && w.startsWith(run)) {
          const half = WEIGHT[x.kind] - 1 + 2 * (run.length / w.length)
          if (half > v) { v = half; f = x }
        }
      }
      if (v > 0) hits.push({ game, score: v, why: f && f.kind === 'way' ? `Has ${f.label}` : f && f.kind === 'about' ? f.label : null })
    })
    return hits.sort((a, b) => b.score - a.score)
  }
  let hits = rank(true)
  if (!hits.length && qs.length > 1) { hits = rank(false); near = hits.length > 0 }
  // Far weaker matches (a word deep in a What's new card) only clutter a search that already has good ones.
  hits = hits.filter(h => h.score >= Math.min(4, hits[0].score * 0.4))
  return { hits, near: near && hits.length > 0 }
}
