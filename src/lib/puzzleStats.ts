import type { Data, Mode, Session } from './storage'
import { FULL_MARKS, LEVELS as POUR_LEVELS, pool, threeStars } from './pour'
import { FLOOD_KEY } from './pourFlood'
import { needsFraction } from './target'
import { bestKey as nimKey, LEVELS as NIM_LEVELS } from './nim'
import { bestKey as cutKey, LEVELS as CUT_LEVELS } from './cut'
import { boardLabel as hexBoard, FULL_KEY as HEX_FULL, LADDER as HEX_LADDER, levelKey as hexKey, TOP as HEX_TOP } from './hex'
import { CROWN_KEY, HEARTS, RIVALS, ROAD_KEY } from './hexRivals'
import { bestKey as balanceKey, LEVELS as BALANCE_LEVELS } from './balance'
import { bestKey as dotsKey, LEVELS as DOTS_LEVELS } from './dots'
import { levelKey as rollKey, LEVELS as ROLL_LEVELS } from './roll'
import { levelKey as pancakesKey, LEVELS as PANCAKES_LEVELS, ORDERS_KEY as PANCAKES_ORDERS } from './pancakes'
import { levelKey as curtainKey, LEVELS as CURTAIN_LEVELS } from './curtain'
import { levelKey as patternKey, LEVELS as PATTERN_LEVELS } from './pattern'
import { bandKey, STARTS as BAND_STARTS } from './patternBand'
import { levelKey as chimeKey, LEVELS as CHIME_LEVELS } from './chime'
import { bestKey as untangleBest, levelKey as untangleKey, LEVELS as UNTANGLE_LEVELS } from './untangle'
import { bestKey as dominoesBest, levelKey as dominoesKey, LEVELS as DOMINOES_LEVELS } from './dominoes'
import { levelKey as robotsKey, LEVELS as ROBOTS_LEVELS } from './robots'
import { levelKey as dollarKey, LEVELS as DOLLAR_LEVELS } from './dollar'
import { levelKey as codeKey, LEVELS as CODE_LEVELS } from './code'
import { levelKey as wrapKey, LEVELS as WRAP_LEVELS } from './wrap'
import { LEVELS as MINES_LEVELS } from './mines'
import { LEVELS as LIARS_LEVELS } from './liars'
import { LEVELS as LOOP_LEVELS } from './loop'
import { levelKey as keysKey, LEVELS as KEYS_LEVELS } from './keys'
import { levelKey as groupsKey, LEVELS as GROUPS_LEVELS } from './groups'
import { levelKey as foldKey, LEVELS as FOLD_LEVELS } from './fold'
import { levelKey as trafficKey, LEVELS as TRAFFIC_LEVELS, parkKey as trafficPark, RUSH_KEY as TRAFFIC_RUSH } from './traffic'
import { levelKey as ladderKey, LEVELS as LADDER_LEVELS } from './ladder'
import { levelKey as hiveKey, LEVELS as HIVE_LEVELS } from './hive'
import { levelKey as fillinKey, LEVELS as FILLIN_LEVELS } from './fillin'
import { levelKey as traceKey, LEVELS as TRACE_LEVELS } from './trace'
import { levelKey as picheatsKey, LEVELS as PICHEATS_LEVELS } from './picheats'
import { ALL_LEVELS as ONELIE_LEVELS, levelKey as onelieKey } from './onelie'
import { levelKey as wordsquareKey, LEVELS as WORDSQUARE_LEVELS } from './wordsquare'
import { levelKey as cipherKey, LEVELS as CIPHER_LEVELS } from './cipher'
import { levelKey as kitchenKey, LEVELS as KITCHEN_LEVELS } from './kitchen'
import { levelKey as bordersKey, LEVELS as BORDERS_LEVELS } from './borders'
import { levelKey as alibiKey, LEVELS as ALIBI_LEVELS } from './alibi'
import { levelKey as gearsKey, LEVELS as GEARS_LEVELS } from './gears'
import { levelKey as compassKey, LEVELS as COMPASS_LEVELS } from './compass'
import { KINDS as CHASER_KINDS, levelKey as chaserKey, LEVELS as CHASER_LEVELS } from './chaser'
import { levelKey as achooKey, LEVELS as ACHOO_LEVELS } from './achoo'
import { levelKey as bridgesKey, LEVELS as BRIDGES_LEVELS } from './bridges'
import { levelKey as pastmeKey, LEVELS as PASTME_LEVELS } from './pastme'
import { levelKey as ruleKey, LEVELS as RULE_LEVELS } from './rule'
import { formatMs } from './dates'
import { BEST_KEY as SUMTRAIL_RUN, LADDER_CLOCK_KEY as SUMTRAIL_LADDER_CLOCK, LADDER_KEY as SUMTRAIL_LADDER, RUN as SUMTRAIL_TARGETS } from './sumtrail'
import { CLEAR_KEY as SUMTRAIL_CLEAR, CLEAR_RUN as SUMTRAIL_CLEAR_LEVELS } from './sumtrailClear'

const SUMTRAIL_STARS = 3 * SUMTRAIL_TARGETS

/**
 * Progress per puzzle, for the Stats page: how many solves, how often they
 * matched par, and impossible boards proved. Everything is worked out
 * from the saved sessions and bests, so nothing extra has to be stored.
 *
 * Par is only counted where a puzzle has an exact one (Glow, Pour), and only
 * over solves that recorded it: sessions saved before par was recorded are
 * left out of the rate rather than counted as misses.
 */

export const PUZZLE_MODES = ['slide', 'glow', 'sumtrail', 'pour', 'nim', 'hex', 'cut', 'onelie', 'balance', 'dots', 'roll', 'pancakes', 'robots', 'dollar', 'code', 'wrap', 'mines', 'liars', 'loop', 'curtain', 'pattern', 'chime', 'untangle', 'dominoes', 'keys', 'fold', 'traffic', 'target', 'ladder', 'hive', 'fillin', 'trace', 'wordsquare', 'picheats', 'groups', 'cipher', 'gears', 'compass', 'borders', 'kitchen', 'chaser', 'rule', 'cryptic', 'pastme', 'achoo', 'bridges', 'alibi'] as const
export type PuzzleMode = (typeof PUZZLE_MODES)[number]

export interface PuzzleStat {
  mode: PuzzleMode
  /** Boards solved (Sum Trail: trails cleared). */
  solves: number
  /** Solves at par, out of solves that recorded par. Only for puzzles with an exact par. */
  par?: { hit: number; of: number }
  /** Correct "Impossible" calls. */
  proved?: number
  /** Other facts worth showing, already in words. */
  notes: { label: string; text: string }[]
}

/** Retries are left out: the rate is about boards met fresh. */
const parOf = (ss: Session[]) => {
  const known = ss.filter(s => s.par !== undefined && !s.retry)
  return { hit: known.filter(s => s.par).length, of: known.length }
}

/** The largest n×n board solved, from tags that start with the size ("4", "4:numbers"). */
const largest = (ss: Session[]) => Math.max(0, ...ss.map(s => Number(s.tag?.split(':')[0]) || 0))
const sizeNote = (n: number) => (n ? [{ label: 'Largest board', text: `${n}×${n}` }] : [])

export function puzzleStats(d: Data): PuzzleStat[] {
  const of = (m: Mode) => d.sessions.filter(s => s.mode === m)
  const solved = (m: Mode) => of(m).filter(s => s.correct > 0)
  return PUZZLE_MODES.map((mode): PuzzleStat => {
    const ss = solved(mode)
    switch (mode) {
      case 'slide':
        return { mode, solves: ss.length, notes: sizeNote(largest(ss)) }
      case 'glow':
        return { mode, solves: ss.length, par: parOf(ss), notes: sizeNote(largest(ss)) }
      case 'sumtrail': {
        // Trails cleared, from both versions. Runs of ten targets against par (tag BEST_KEY) show their best stars
        // and how many runs hit par on all ten; the old timed games, saved before, keep their best trail count.
        // The ladder (tags LADDER_KEY and LADDER_CLOCK_KEY) shows the highest target reached, with and without the clock.
        // Clear the board (tag CLEAR_KEY) shows its best stars over the four boards.
        const ladderTags: (string | undefined)[] = [SUMTRAIL_LADDER, SUMTRAIL_LADDER_CLOCK]
        const runs = ss.filter(s => s.tag === SUMTRAIL_RUN)
        const timed = ss.filter(s => s.tag !== SUMTRAIL_RUN && s.tag !== SUMTRAIL_CLEAR && !ladderTags.includes(s.tag))
        const clears = ss.filter(s => s.tag === SUMTRAIL_CLEAR)
        const best = Math.max(0, ...timed.map(s => s.correct))
        const stars = Math.max(0, ...runs.map(s => s.score))
        const perfect = runs.filter(s => s.par).length
        const ladder = Math.max(0, ...ss.filter(s => s.tag === SUMTRAIL_LADDER).map(s => s.score))
        const ladderClock = Math.max(0, ...ss.filter(s => s.tag === SUMTRAIL_LADDER_CLOCK).map(s => s.score))
        const notes = [
          ...(runs.length ? [{ label: 'Best run', text: `${stars}/${SUMTRAIL_STARS} stars` }] : []),
          ...(perfect ? [{ label: 'All ten at par', text: `${perfect}` }] : []),
          ...(best ? [{ label: runs.length ? 'Best timed game' : 'Best run', text: `${best} trail${best > 1 ? 's' : ''}` }] : []),
          ...(ladder ? [{ label: 'Best ladder', text: `up to ${ladder}` }] : []),
          ...(ladderClock ? [{ label: 'Best ladder on the clock', text: `up to ${ladderClock}` }] : []),
          ...(clears.length ? [{ label: 'Best clear the board', text: `${Math.max(...clears.map(s => s.score))}/${SUMTRAIL_CLEAR_LEVELS * 3} stars` }] : []),
        ]
        return { mode, solves: ss.reduce((a, s) => a + s.correct, 0), notes }
      }
      case 'pour': {
        // Boards are generated, so there is no fixed total of stars: count the boards finished with 3.
        const all = new Set(POUR_LEVELS.flatMap(l => [...pool(l).keys]).filter(k => (d.best[k] ?? 0) >= 3)).size
        const hard = threeStars(d.best, 'Hard'), flood = d.best[FLOOD_KEY] ?? 0
        const notes = [
          ...(all ? [{ label: '3-star boards', text: `${all}` }] : []),
          ...(hard ? [{ label: 'Hard 3-star boards', text: `${Math.min(hard, FULL_MARKS)}/${FULL_MARKS}${hard > FULL_MARKS ? ` (${hard})` : ''}` }] : []),
          ...(flood ? [{ label: 'Best Flood run', text: `${flood} board${flood > 1 ? 's' : ''}` }] : []),
        ]
        // A Flood run is one session of many boards.
        return { mode, solves: ss.reduce((a, s) => a + (s.tag === FLOOD_KEY ? s.correct : 1), 0), par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes }
      }
      case 'nim': {
        // Wins against Pi; the hardest level beaten and the longest win streak there.
        const top = [...NIM_LEVELS].reverse().find(l => ss.some(s => s.tag === nimKey(l)))
        return { mode, solves: ss.length, notes: top ? [{ label: 'Beaten on', text: top }, { label: 'Best streak', text: `${d.best[nimKey(top)] ?? 1}` }] : [] }
      }
      case 'cut': {
        // Duels won against Pi; the hardest level beaten and the longest win streak there.
        const top = [...CUT_LEVELS].reverse().find(l => ss.some(s => s.tag === cutKey(l)))
        return { mode, solves: ss.length, notes: top ? [{ label: 'Beaten on', text: top }, { label: 'Best streak', text: `${d.best[cutKey(top)] ?? 1}` }] : [] }
      }
      case 'hex': {
        // Matches won: one for each plain board, and one for each rival beaten on a road. Then the
        // furthest road and what was left of it, the biggest plain board, and the streak at full strength.
        const roads = ss.filter(s => s.tag?.startsWith('hex:road:')), far = d.best[ROAD_KEY], hearts = d.best[CROWN_KEY]
        const solves = ss.length - roads.length + roads.reduce((a, s) => a + s.correct, 0)
        const top = HEX_LADDER.map((_, k) => k).reverse().find(k => ss.some(s => s.tag === hexKey(k)))
        const full = d.best[HEX_FULL]
        return { mode, solves, notes: [...(far ? [{ label: 'Furthest on the road', text: `${far} of ${RIVALS.length}` }] : []), ...(hearts ? [{ label: 'Hearts kept', text: `${hearts} of ${HEARTS}` }] : []), ...(top !== undefined ? [{ label: 'Biggest board beaten', text: top === HEX_TOP ? 'Full strength' : hexBoard(top) }] : []), ...(full ? [{ label: 'Full strength streak', text: `${full}` }] : [])] }
      }
      case 'balance': {
        // Fakes found against Pi; the hardest level won and the best streak there.
        const top = [...BALANCE_LEVELS].reverse().find(l => ss.some(s => s.tag === balanceKey(l)))
        return { mode, solves: ss.length, notes: top ? [{ label: 'Hardest level', text: top }, { label: 'Best streak', text: `${d.best[balanceKey(top)] ?? 1}` }] : [] }
      }
      case 'dots': {
        // Decks cleared; the hardest level cleared and the best time there (hint seconds included).
        const top = [...DOTS_LEVELS].reverse().find(l => ss.some(s => s.tag === dotsKey(l)))
        const best = top && d.best[dotsKey(top)]
        return { mode, solves: ss.length, notes: top ? [{ label: 'Hardest level', text: top }, ...(best ? [{ label: 'Best time', text: formatMs(best) }] : [])] : [] }
      }
      case 'roll': {
        // Boards solved or proved impossible; par over the solved ones, and the hardest level cleared.
        const top = [...ROLL_LEVELS].reverse().find(l => ss.some(s => s.tag === rollKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'gears': {
        // Machines built or boards proved impossible; par over the built ones, and the hardest level cleared.
        const top = [...GEARS_LEVELS].reverse().find(l => ss.some(s => s.tag === gearsKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'pancakes': {
        // Stacks sorted, par over them, the hardest level cleared and customer orders served.
        const top = [...PANCAKES_LEVELS].reverse().find(l => ss.some(s => s.tag === pancakesKey(l)))
        const orders = ss.filter(s => s.tag === PANCAKES_ORDERS).length
        return { mode, solves: ss.length, par: parOf(ss), notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(orders ? [{ label: 'Orders served', text: `${orders}` }] : [])] }
      }
      case 'liars': {
        // Boards solved, the hardest level solved, and boards solved without a wrong mark.
        const top = [...LIARS_LEVELS].reverse().find(l => ss.some(s => s.tag === `liars:${l}`))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless boards', text: `${flawless}` }] : [])] }
      }
      case 'curtain': {
        // Rows sorted blind, par over them, and the hardest level cleared.
        const top = [...CURTAIN_LEVELS].reverse().find(l => ss.some(s => s.tag === curtainKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'pattern': {
        // Runs that got somewhere, the hardest start of the Band and the most parts from it, then the old
        // light-up pads for anyone who played them: the hardest level that cleared a pattern, and the longest there.
        const start = [...BAND_STARTS].reverse().find(l => ss.some(s => s.tag === bandKey(l))), parts = start ? (d.best[bandKey(start)] ?? 0) : 0
        const band = start ? [{ label: `Best band, ${start}`, text: parts === 1 ? '1 part' : `${parts} parts` }] : []
        const top = [...PATTERN_LEVELS].reverse().find(l => ss.some(s => s.tag === patternKey(l)))
        const longest = top ? (d.best[patternKey(top)] ?? 0) : 0
        return { mode, solves: ss.length, notes: [...band, ...(top ? [{ label: 'Hardest level', text: top }, ...(longest ? [{ label: 'Longest pattern', text: `${longest} pads` }] : [])] : [])] }
      }
      case 'chime': {
        // Grooves locked, the hardest level locked, and grooves locked in the first loop with at most two slips.
        const top = [...CHIME_LEVELS].reverse().find(l => ss.some(s => s.tag === chimeKey(l)))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'First-loop grooves', text: `${flawless}` }] : [])] }
      }
      case 'untangle': {
        // Networks untangled or proved impossible, the hardest level cleared, and the best time untangling there.
        const top = [...UNTANGLE_LEVELS].reverse().find(l => ss.some(s => s.tag === untangleKey(l)))
        const best = top && d.best[untangleBest(top)]
        return { mode, solves: ss.length, proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }, ...(best ? [{ label: 'Best time', text: formatMs(best) }] : [])] : [] }
      }
      case 'dominoes': {
        // Boards covered or proved impossible, the hardest level cleared, and the best time covering a board there.
        const top = [...DOMINOES_LEVELS].reverse().find(l => ss.some(s => s.tag === dominoesKey(l)))
        const best = top && d.best[dominoesBest(top)]
        return { mode, solves: ss.length, proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }, ...(best ? [{ label: 'Best time', text: formatMs(best) }] : [])] : [] }
      }
      case 'keys': {
        // Vaults opened, the hardest level opened, and vaults opened with no wrong pair or take-back.
        const top = [...KEYS_LEVELS].reverse().find(l => ss.some(s => s.tag === keysKey(l)))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless vaults', text: `${flawless}` }] : [])] }
      }
      case 'fold': {
        // Parades of five pals finished, the hardest level finished, and parades with no silly fold.
        const top = [...FOLD_LEVELS].reverse().find(l => ss.some(s => s.tag === foldKey(l)))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless runs', text: `${flawless}` }] : [])] }
      }
      case 'traffic': {
        // Lots cleared (a Rush hour run counts each of its lots at par), par over the single lots, the hardest level cleared, the hardest Park it level and the best run.
        const lots = ss.filter(s => s.tag !== TRAFFIC_RUSH), runs = ss.filter(s => s.tag === TRAFFIC_RUSH)
        const top = [...TRAFFIC_LEVELS].reverse().find(l => lots.some(s => s.tag === trafficKey(l)))
        const parked = [...TRAFFIC_LEVELS].reverse().find(l => lots.some(s => s.tag === trafficPark(l)))
        const run = d.best[TRAFFIC_RUSH]
        return { mode, solves: lots.length + runs.reduce((t, s) => t + s.correct, 0), par: parOf(lots),
          notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(parked ? [{ label: 'Hardest Park it', text: parked }] : []), ...(run ? [{ label: 'Best Rush hour', text: `${run} at par` }] : [])] }
      }
      case 'robots': {
        // Boards solved, par over them, and the hardest level cleared.
        const top = [...ROBOTS_LEVELS].reverse().find(l => ss.some(s => s.tag === robotsKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'chaser': {
        // Escapes, par over them, the hardest level escaped, and how many of the monsters you have got away from.
        const from = (l: (typeof CHASER_LEVELS)[number]) => CHASER_KINDS.filter(k => ss.some(s => s.tag === chaserKey(l, k)))
        const top = [...CHASER_LEVELS].reverse().find(l => from(l).length), who = new Set(CHASER_LEVELS.flatMap(from)).size
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }, { label: 'Monsters escaped', text: `${who} of ${CHASER_KINDS.length}` }] : [] }
      }
      case 'bridges': {
        // Boards linked up or proved impossible, the hardest level cleared, and boards with all three stars.
        const top = [...BRIDGES_LEVELS].reverse().find(l => ss.some(s => s.tag === bridgesKey(l)))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, proved: ss.filter(s => s.proved).length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless boards', text: `${flawless}` }] : [])] }
      }
      case 'achoo': {
        // Boards kept dry, par over them, and the hardest level cleared.
        const top = [...ACHOO_LEVELS].reverse().find(l => ss.some(s => s.tag === achooKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'pastme': {
        // Rooms escaped or proved impossible; par over the escaped ones, and the hardest level cleared.
        const top = [...PASTME_LEVELS].reverse().find(l => ss.some(s => s.tag === pastmeKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'kitchen': {
        // Dinners served or proved impossible; par over the ones served, and the hardest level cleared.
        const top = [...KITCHEN_LEVELS].reverse().find(l => ss.some(s => s.tag === kitchenKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'borders': {
        // Cakes won or proved impossible; par over the ones won, and the hardest level cleared.
        const top = [...BORDERS_LEVELS].reverse().find(l => ss.some(s => s.tag === bordersKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'dollar': {
        // Villages cleared or proved impossible; par over the cleared ones, and the hardest level cleared.
        const top = [...DOLLAR_LEVELS].reverse().find(l => ss.some(s => s.tag === dollarKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'code': {
        // Codes cracked; par over all of them, and the hardest level cracked.
        const top = [...CODE_LEVELS].reverse().find(l => ss.some(s => s.tag === codeKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'wrap': {
        // Boards solved or proved impossible; par over the solved ones, and the hardest level cleared.
        const top = [...WRAP_LEVELS].reverse().find(l => ss.some(s => s.tag === wrapKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'mines': {
        // Boards cleared, the hardest level cleared (any twist), and boards cleared without a pop or any help.
        const top = [...MINES_LEVELS].reverse().find(l => ss.some(s => s.tag?.split(':')[1] === l))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless boards', text: `${flawless}` }] : [])] }
      }
      case 'loop': {
        // Loops closed, the hardest level closed, and loops closed without a sour loop or the hint's last step.
        const top = [...LOOP_LEVELS].reverse().find(l => ss.some(s => s.tag?.split(':')[1] === l))
        const flawless = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(flawless ? [{ label: 'Flawless loops', text: `${flawless}` }] : [])] }
      }
      case 'ladder': {
        // Ladders climbed, par over them, and the longest words climbed.
        const top = [...LADDER_LEVELS].reverse().find(l => ss.some(s => s.tag === ladderKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Longest words', text: `${top} letters` }] : [] }
      }
      case 'compass': {
        // Runs of five skies finished, the hardest level finished, and runs where no buddy was missed.
        const top = [...COMPASS_LEVELS].reverse().find(l => ss.some(s => s.tag === compassKey(l)))
        const perfect = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(perfect ? [{ label: 'Perfect runs', text: `${perfect}` }] : [])] }
      }
      case 'rule': {
        // Rules found and proved, the hardest level, and rules worth all three stars.
        const top = [...RULE_LEVELS].reverse().find(l => ss.some(s => s.tag === ruleKey(l)))
        const sharp = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(sharp ? [{ label: '3-star rules', text: `${sharp}` }] : [])] }
      }
      case 'groups': {
        // Boards sorted, the hardest level sorted, and boards with no wrong bin or peek.
        const top = [...GROUPS_LEVELS].reverse().find(l => ss.some(s => s.tag === groupsKey(l)))
        const clean = ss.filter(s => s.stars === 3).length
        return { mode, solves: ss.length, notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(clean ? [{ label: 'Clean boards', text: `${clean}` }] : [])] }
      }
      case 'picheats': {
        // Times Pi was cornered, par over them, and the hardest level won.
        const top = [...PICHEATS_LEVELS].reverse().find(l => ss.some(s => s.tag === picheatsKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'onelie': {
        // Times Pi was cornered or a board was proved impossible; par over the cornered ones, and the hardest level cleared.
        const top = [...ONELIE_LEVELS].reverse().find(l => ss.some(s => s.tag === onelieKey(l)))
        return { mode, solves: ss.length, par: parOf(ss.filter(s => !s.proved)), proved: ss.filter(s => s.proved).length, notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'hive': {
        // Boards taken to Halfway or further, the hardest level played that far, boards with every word, and the most words on one board.
        const top = [...HIVE_LEVELS].reverse().find(l => ss.some(s => s.tag === hiveKey(l)))
        const every = ss.filter(s => s.par).length
        const most = Math.max(0, ...ss.map(s => s.score))
        return {
          mode, solves: ss.length,
          notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(every ? [{ label: 'Every word', text: `${every}` }] : []), ...(most ? [{ label: 'Most words', text: `${most}` }] : [])],
        }
      }
      case 'trace': {
        // Boards taken to Halfway or further (calm or timed), the hardest level played that far, boards with every word,
        // and the most words found in three minutes.
        const top = [...TRACE_LEVELS].reverse().find(l => ss.some(s => s.tag === traceKey(l) || s.tag === traceKey(l, true)))
        const every = ss.filter(s => s.par).length
        const timed = Math.max(0, ...of(mode).filter(s => s.tag?.endsWith(':3m')).map(s => s.score))
        return {
          mode, solves: ss.length,
          notes: [...(top ? [{ label: 'Hardest level', text: top }] : []), ...(every ? [{ label: 'Every word', text: `${every}` }] : []), ...(timed ? [{ label: 'Most in 3 minutes', text: `${timed}` }] : [])],
        }
      }
      case 'fillin': {
        // Grids filled, par as no hints used, and the hardest level filled.
        const top = [...FILLIN_LEVELS].reverse().find(l => ss.some(s => s.tag === fillinKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'wordsquare': {
        // Squares solved, par as no hints used, and the hardest level solved.
        const top = [...WORDSQUARE_LEVELS].reverse().find(l => ss.some(s => s.tag === wordsquareKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'alibi': {
        // Cases solved, par as no slips (no wrong accusation, no hint), and the hardest level solved.
        const top = [...ALIBI_LEVELS].reverse().find(l => ss.some(s => s.tag === alibiKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'cipher': {
        // Sayings cracked, par as no hints used, and the hardest level cracked.
        const top = [...CIPHER_LEVELS].reverse().find(l => ss.some(s => s.tag === cipherKey(l)))
        return { mode, solves: ss.length, par: parOf(ss), notes: top ? [{ label: 'Hardest level', text: top }] : [] }
      }
      case 'cryptic': {
        // Clues solved, par as no slips and no hints, and how many were the day's clue.
        const days = ss.filter(s => s.tag === 'cryptic:daily').length
        return { mode, solves: ss.length, par: parOf(ss), notes: days ? [{ label: 'Daily clues', text: `${days}` }] : [] }
      }
      case 'target': {
        const traps = ss.filter(s => s.tag && needsFraction(s.tag.split(',').map(Number))).length
        const streak = d.best['target-streak'] ?? 0
        const notes = []
        if (streak) notes.push({ label: 'Best streak', text: `${streak}` })
        if (traps) notes.push({ label: 'Fraction traps', text: `${traps}` })
        return { mode, solves: ss.length, notes }
      }
    }
  })
}

/** Totals across every puzzle, for the tiles at the top of Stats. */
export function puzzleTotals(stats: PuzzleStat[]) {
  const withPar = stats.filter(s => s.par)
  return {
    solves: stats.reduce((a, s) => a + s.solves, 0),
    parHit: withPar.reduce((a, s) => a + s.par!.hit, 0),
    parOf: withPar.reduce((a, s) => a + s.par!.of, 0),
    proved: stats.reduce((a, s) => a + (s.proved ?? 0), 0),
  }
}
