import { B } from './play'

/**
 * The balls' faces. A face is a handful of numbers (how open the eyes are, how
 * wide the smile is…), so it melts from one feeling into the next instead of
 * switching. `MOODS` lists the feelings, `toward` moves a face toward one, and
 * `draw` turns the numbers into SVG attributes, one record per part.
 */

export interface Look {
  /** Eyes: how open (0 shut, 1 normal), how big, how big the pupils are, and how far the upper lid hangs. */
  open: number; big: number; pupil: number; lid: number
  /** Brows: how strongly they show, how high they are, and their tilt (1 worried, −1 cross). */
  brow: number; lift: number; tilt: number
  /** Mouth: 1 smile to −1 frown, how open, how wide. */
  smile: number; mouth: number; wide: number
  blush: number; sweat: number; tears: number
  /** Tongue poking out. */
  lick: number
  /** What shut eyes look like: ⌒ happy, ‿ asleep or > < squeezed. */
  shut: 'joy' | 'sleep' | 'squeeze'
  /** Eyes swapped for something else, and gritted teeth. */
  eyes: 'eyes' | 'dizzy' | 'love'
  grit: boolean
}

const base: Look = { open: 1, big: 1, pupil: 1, lid: 0, brow: 0, lift: 0, tilt: 0, smile: 0.6, mouth: 0, wide: 0.9, blush: 0.35, sweat: 0, tears: 0, lick: 0, shut: 'joy', eyes: 'eyes', grit: false }
const mood = (m: Partial<Look>): Look => ({ ...base, ...m })

export const MOODS = {
  /** Five characters at rest, so no two neighbours look the same. */
  sunny: mood({ smile: 1, wide: 1.05, blush: 0.6 }),
  shy: mood({ big: 0.95, pupil: 1.15, smile: 0.45, wide: 0.55, blush: 0.95, brow: 0.7, tilt: 0.7, lift: 0.2 }),
  cheeky: mood({ smile: 0.9, wide: 1.1, brow: 1, lift: 0.5, tilt: -0.35, lick: 1 }),
  dreamy: mood({ lid: 0.45, smile: 0.5, wide: 0.7, blush: 0.5 }),
  curious: mood({ big: 1.12, pupil: 1.1, smile: 0.35, wide: 0.6, brow: 0.8, lift: 0.8 }),
  /** Watching another ball being held. */
  watch: mood({ big: 1.15, pupil: 1.1, brow: 0.9, lift: 0.9, smile: 0.3, mouth: 0.25, wide: 0.55 }),
  /** Being tugged along by a tight band. */
  tugged: mood({ big: 1.15, pupil: 0.7, brow: 1, lift: 0.5, tilt: 1, smile: -0.6, mouth: 0.15, wide: 0.8, sweat: 1, blush: 0.2 }),
  /** Held: singing. The mouth follows the note. */
  sing: mood({ open: 0.05, shut: 'joy', brow: 0.9, lift: 1, smile: 0.25, mouth: 0.8, wide: 0.75, blush: 0.8 }),
  held: mood({ big: 1.2, pupil: 1.2, brow: 0.6, lift: 0.9, smile: 1, mouth: 0.45, wide: 1, blush: 0.7 }),
  /** Held and stretched as far as it goes. */
  strain: mood({ open: 0.05, shut: 'squeeze', brow: 1, tilt: -0.8, grit: true, blush: 0.9, sweat: 1 }),
  /** Flying. */
  whee: mood({ big: 1.3, pupil: 0.75, brow: 0.8, lift: 1, smile: 1, mouth: 1, wide: 1.25, blush: 0.7 }),
  ouch: mood({ open: 0.05, shut: 'squeeze', brow: 0.8, tilt: 0.8, smile: -0.5, mouth: 0.35, wide: 0.6 }),
  dizzy: mood({ eyes: 'dizzy', brow: 0.7, tilt: 0.8, lift: 0.6, smile: -0.2, mouth: 0.3, wide: 0.8, lick: 1 }),
  giggle: mood({ open: 0.05, shut: 'joy', smile: 1, mouth: 0.6, wide: 1.15, blush: 1 }),
  laugh: mood({ open: 0.05, shut: 'squeeze', smile: 1, mouth: 1, wide: 1.35, blush: 1, tears: 1 }),
  /** Snuggled up against another ball. */
  love: mood({ eyes: 'love', smile: 1, mouth: 0.25, wide: 0.9, blush: 1 }),
  /** Humming along with the music. */
  hum: mood({ smile: 0.85, wide: 0.9, blush: 0.55, lift: 0.5, brow: 0.4 }),
  /** Held over the edge, about to pop. */
  scared: mood({ big: 1.35, pupil: 0.45, brow: 1, lift: 1, tilt: 1, smile: -1, mouth: 0.7, wide: 1, sweat: 1, blush: 0 }),
  yawn: mood({ open: 0.05, shut: 'sleep', brow: 0.6, lift: 0.8, smile: 0, mouth: 1, wide: 0.75, tears: 0.6 }),
  asleep: mood({ open: 0, shut: 'sleep', smile: 0.35, mouth: 0.12, wide: 0.4, blush: 0.7 }),
} satisfies Record<string, Look>
export type Mood = keyof typeof MOODS
export const CHARACTERS: readonly Mood[] = ['sunny', 'shy', 'cheeky', 'dreamy', 'curious']

/** Moves a face part of the way to another (by = 1 goes all the way). Changes the face it is given. */
export function toward(l: Look, to: Look, by: number) {
  for (const k of Object.keys(to) as (keyof Look)[]) {
    const t = to[k]
    if (typeof t === 'number') (l[k] as number) += (t - (l[k] as number)) * by
    else (l as unknown as Record<string, unknown>)[k] = t
  }
}

const INK = '#2a1f5c', EX = 21, EY = -9
export type Part = 'blushL' | 'blushR' | 'whiteL' | 'whiteR' | 'pupilL' | 'pupilR' | 'glintL' | 'glintR' | 'lids' | 'shut' | 'dizzyL' | 'dizzyR' | 'loveL' | 'loveR' | 'brows' | 'mouth' | 'tongue' | 'lick' | 'teeth' | 'sweat' | 'tears'
export type Attrs = Record<string, string | number>
const f = (n: number) => Math.round(n * 10) / 10
const HIDE: Attrs = { display: 'none' }

/** The parts of a face, back to front, with the tag of each and what never changes about it. */
export const PARTS: readonly { part: Part; tag: 'path' | 'ellipse' | 'circle'; fixed: Attrs }[] = [
  { part: 'blushL', tag: 'ellipse', fixed: { cx: -37, cy: 13, rx: 10, ry: 6.5, fill: '#ff6f9f' } },
  { part: 'blushR', tag: 'ellipse', fixed: { cx: 37, cy: 13, rx: 10, ry: 6.5, fill: '#ff6f9f' } },
  { part: 'whiteL', tag: 'ellipse', fixed: { cx: -EX, cy: EY, fill: '#fff' } },
  { part: 'whiteR', tag: 'ellipse', fixed: { cx: EX, cy: EY, fill: '#fff' } },
  { part: 'pupilL', tag: 'ellipse', fixed: { fill: INK } },
  { part: 'pupilR', tag: 'ellipse', fixed: { fill: INK } },
  { part: 'glintL', tag: 'circle', fixed: { fill: '#fff' } },
  { part: 'glintR', tag: 'circle', fixed: { fill: '#fff' } },
  { part: 'lids', tag: 'path', fixed: { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' } },
  { part: 'shut', tag: 'path', fixed: { fill: 'none', stroke: INK, strokeWidth: 5.5, strokeLinecap: 'round', strokeLinejoin: 'round' } },
  { part: 'dizzyL', tag: 'path', fixed: { fill: 'none', stroke: INK, strokeWidth: 3.6, strokeLinecap: 'round', d: spiral() } },
  { part: 'dizzyR', tag: 'path', fixed: { fill: 'none', stroke: INK, strokeWidth: 3.6, strokeLinecap: 'round', d: spiral() } },
  { part: 'loveL', tag: 'path', fixed: { fill: '#ff3d6e', d: 'M0 15C-20-1-20-14-9-15-3-15 0-10 0-7 0-10 3-15 9-15 20-14 20-1 0 15Z' } },
  { part: 'loveR', tag: 'path', fixed: { fill: '#ff3d6e', d: 'M0 15C-20-1-20-14-9-15-3-15 0-10 0-7 0-10 3-15 9-15 20-14 20-1 0 15Z' } },
  { part: 'brows', tag: 'path', fixed: { fill: 'none', stroke: INK, strokeWidth: 4.5, strokeLinecap: 'round' } },
  { part: 'mouth', tag: 'path', fixed: { fill: '#5b1238', stroke: INK, strokeWidth: 5, strokeLinejoin: 'round', strokeLinecap: 'round' } },
  { part: 'tongue', tag: 'ellipse', fixed: { cx: 0, fill: '#ff7a9c' } },
  { part: 'lick', tag: 'path', fixed: { fill: '#ff7a9c', stroke: INK, strokeWidth: 3.5 } },
  { part: 'teeth', tag: 'path', fixed: { fill: '#fff', stroke: INK, strokeWidth: 4, strokeLinejoin: 'round', d: 'M-19 14H19Q24 14 24 21 24 29 19 29H-19Q-24 29-24 21-24 14-19 14ZM-9 14V29M4 14V29M-24 21.5H24' } },
  { part: 'sweat', tag: 'path', fixed: { d: 'M46-38C39-27 38-20 44-17 51-15 54-23 46-38Z', fill: '#bdeeff', stroke: '#2a9fd6', strokeWidth: 2 } },
  { part: 'tears', tag: 'path', fixed: { d: 'M-46-6C-54 2-55 9-49 11-43 12-42 5-46-6ZM46-6C54 2 55 9 49 11 43 12 42 5 46-6Z', fill: '#9fe3ff', stroke: '#2a9fd6', strokeWidth: 2 } },
]

function spiral() {
  let d = 'M0 0'
  for (let a = 0.6; a < 15; a += 0.6) d += `L${f(Math.cos(a) * a)} ${f(Math.sin(a) * a)}`
  return d
}

/** The changing attributes of every part. `gx`, `gy` is where the eyes look (−1 to 1), `t` seconds for the parts that move by themselves. */
export function draw(l: Look, gx: number, gy: number, t: number): Record<Part, Attrs> {
  const rx = 14.5 * l.big, ry = 17.5 * l.big * Math.min(1.2, l.open)
  const swapped = l.eyes !== 'eyes', closed = !swapped && l.open < 0.16, eyes = !swapped && !closed
  const pr = Math.min(9.5 * l.pupil * Math.sqrt(l.big), rx - 1), ph = Math.min(pr * 1.12, ry * 0.92)
  const dx = gx * Math.max(0, rx - pr - 0.5), dy = gy * Math.max(0, ry - ph) * 0.9
  const white: Attrs = eyes ? { display: 'inline', rx: f(rx), ry: f(ry) } : HIDE
  const pupil = (x: number): Attrs => (eyes ? { display: 'inline', cx: f(x + dx), cy: f(EY + dy), rx: f(pr), ry: f(ph) } : HIDE)
  const glint = (x: number): Attrs => (eyes ? { display: 'inline', cx: f(x + dx + pr * 0.35), cy: f(EY + dy - ph * 0.4), r: f(Math.min(pr, ph) * 0.36) } : HIDE)
  const lidY = EY - ry + 2 * ry * l.lid, half = (rx + 1) * Math.sqrt(Math.max(0, 1 - ((lidY - EY) / (ry || 1)) ** 2))
  const lid = (x: number) => `M${f(x - half)} ${f(lidY)}A${f(rx + 1)} ${f(ry + 1)} 0 ${l.lid > 0.5 ? 1 : 0} 1 ${f(x + half)} ${f(lidY)}Z`
  const shut = (x: number, side: number) => (l.shut === 'joy' ? `M${x - 12} ${EY + 5}Q${x} ${EY - 13} ${x + 12} ${EY + 5}`
    : l.shut === 'sleep' ? `M${x - 12} ${EY}Q${x} ${EY + 13} ${x + 12} ${EY}` : `M${x - side * -10} ${EY - 9}L${x + side * -9} ${EY}L${x - side * -10} ${EY + 9}`)
  const by = Math.max(-46, -35 - 6 * l.lift - 26 * (l.big - 1))
  const brow = (side: number) => `M${f(side * (EX + 11))} ${f(by + 5 * l.tilt)}Q${side * EX} ${f(by - 5)} ${f(side * (EX - 10))} ${f(by - 5 * l.tilt)}`
  // The mouth is one shape: closed, its two lips lie on each other and only the outline shows.
  const w = 17 * l.wide, yc = 20 - 5 * l.smile, bend = yc + 14 * l.smile, top = bend - l.mouth * (14 * l.smile + 12 * (1 - Math.max(0, l.smile))), low = bend + l.mouth * 29
  const mouth = `M${f(-w)} ${f(yc)}C${f(-w * 0.8)} ${f(top)} ${f(w * 0.8)} ${f(top)} ${f(w)} ${f(yc)}C${f(w * 0.8)} ${f(low)} ${f(-w * 0.8)} ${f(low)} ${f(-w)} ${f(yc)}Z`
  const chin = yc + 0.75 * (low - yc), tip = yc + 0.75 * (bend - yc)
  const spin = (x: number, dir: number): Attrs => (l.eyes === 'dizzy' ? { display: 'inline', transform: `translate(${x} ${EY}) rotate(${f((t * 420 * dir) % 360)})` } : HIDE)
  const heart = (x: number): Attrs => (l.eyes === 'love' ? { display: 'inline', transform: `translate(${x} ${EY}) scale(${f(0.95 + 0.12 * Math.sin(t * 9))})` } : HIDE)
  return {
    blushL: { opacity: f(l.blush * 0.7) }, blushR: { opacity: f(l.blush * 0.7) },
    whiteL: white, whiteR: white, pupilL: pupil(-EX), pupilR: pupil(EX), glintL: glint(-EX), glintR: glint(EX),
    lids: eyes && l.lid > 0.08 ? { display: 'inline', d: lid(-EX) + lid(EX) } : HIDE,
    shut: closed ? { display: 'inline', d: shut(-EX, -1) + shut(EX, 1) } : HIDE,
    dizzyL: spin(-EX, 1), dizzyR: spin(EX, -1), loveL: heart(-EX), loveR: heart(EX),
    brows: l.brow > 0.1 ? { display: 'inline', opacity: f(Math.min(1, l.brow * 1.3)), d: brow(-1) + brow(1) } : HIDE,
    mouth: l.grit ? HIDE : { display: 'inline', d: mouth },
    tongue: !l.grit && l.mouth > 0.4 ? { display: 'inline', cy: f(chin - 5 * l.mouth), rx: f(w * 0.5), ry: f(6 * l.mouth) } : HIDE,
    lick: !l.grit && l.lick > 0.3 && l.mouth < 0.4 ? { display: 'inline', d: `M-1 ${f(tip)}V${f(tip + 8 * l.lick)}Q6 ${f(tip + 17 * l.lick)} 13 ${f(tip + 8 * l.lick)}V${f(tip - 1.5)}` } : HIDE,
    teeth: l.grit ? { display: 'inline' } : HIDE,
    sweat: l.sweat > 0.2 ? { display: 'inline', opacity: f(l.sweat), transform: `translate(0 ${f(((t * 1.4) % 1) * 9)})` } : HIDE,
    tears: l.tears > 0.2 ? { display: 'inline', opacity: f(l.tears), transform: `translate(0 ${f(((t * 2) % 1) * 7)})` } : HIDE,
  }
}

/** Where a ball's rim is for its shadow: kept here so art and faces agree on size. */
export const RADIUS = B

/** What is going on around a ball, to decide how it feels. Times are seconds since something happened. */
export interface Around {
  held: boolean
  /** How far its bands stretch, 0 to 1, and how fast it goes, in units a second. */
  reach: number; speed: number
  sincePoke: number; pokes: number
  sinceHit: number; hit: number
  /** Touching another ball, and for how long. */
  near: number
  /** Another ball is held, and this one is on a band with it. */
  watching: boolean; joined: boolean
  outside: boolean; yawning: boolean; asleep: boolean
  /** Its mouth is open in the tune. */
  sings: boolean; music: boolean
  loud: number
}

export function feeling(a: Around, character: Mood): Mood {
  if (a.held) {
    if (a.outside) return 'scared'
    if (a.reach > 0.78) return 'strain'
    return a.loud > 0.06 ? 'sing' : 'held'
  }
  if (a.sincePoke < 0.8) return a.pokes > 3 ? 'laugh' : 'giggle'
  if (a.sinceHit < 0.28 && a.hit > 350) return 'ouch'
  if (a.sinceHit < 1.5 && a.hit > 1300) return 'dizzy'
  if (a.speed > 520) return 'whee'
  if (a.asleep) return 'asleep'
  if (a.yawning) return 'yawn'
  if (a.watching) return a.joined && a.reach > 0.42 ? 'tugged' : 'watch'
  if (a.near > 0.35 && a.near < 4) return 'love'
  return a.sings || (a.music && character === 'sunny') ? 'hum' : character
}
