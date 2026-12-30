import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { motion, Reorder, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { blast } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { ball, INK, line, star, type Ctx } from '../components/chaserArt'
import { Bits } from '../components/show/bits'
import { Cam } from '../components/show/camera'
import { clamp, ease, lerp } from '../components/show/clock'
import { box, oval, slab } from '../components/show/solids'
import { makeCanvas, mayPlay, useShow, type Show } from '../components/show/stage'
import { boom, hiss, tone } from '../lib/audio'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'

/**
 * Prototype: Kitchen. Several dishes share a knife, a pan and an oven, each
 * dish has its steps in a fixed order, and each station holds one dish at a
 * time. Have everything ready as early as you can.
 *
 * Two ways to play (cook as you go, or line everything up and press Cook) and
 * two looks (Hungry kitchen: the stations are alive; Food spa: the food is).
 * Fixed boards: best times come from an exact search run offline, checked
 * against trying every order.
 */

type Way = 'go' | 'plan'
type Look = 'hungry' | 'spa'
type Level = 'Learn' | 'Easy' | 'Medium' | 'Hard'
type Kind = 'pizza' | 'carrot' | 'pie' | 'bread' | 'steak' | 'potato' | 'fish'
/** One step that was started: dish, station, and the minutes it runs from and to. */
interface Job { d: number; m: number; from: number; to: number }
/** `time` is how many minutes there are until 7 o'clock, `way` a best plan as [dish, minute it starts its next step]. */
interface Board { dishes: Kind[]; mins: number[][]; time: number; par: number; way: [number, number][] }

const LEVELS: readonly Level[] = ['Learn', 'Easy', 'Medium', 'Hard']
/** Stations in order: 0 knife, 1 pan, 2 oven. */
const FOOD: Record<Kind, { name: string; steps: number[]; tone: Tone }> = {
  pizza: { name: 'Pizza', steps: [0, 2], tone: 'coral' },
  carrot: { name: 'Carrots', steps: [0, 1], tone: 'orange' },
  pie: { name: 'Apple pie', steps: [0, 1, 2], tone: 'lime' },
  bread: { name: 'Bread', steps: [2, 0], tone: 'sun' },
  steak: { name: 'Steak', steps: [1, 2, 0], tone: 'pink' },
  potato: { name: 'Potato', steps: [2, 0, 1], tone: 'lilac' },
  fish: { name: 'Fish', steps: [1, 0], tone: 'sky' },
}
const NAMES: Record<Look, [string, string, string]> = { hungry: ['knife', 'pan', 'oven'], spa: ['barber', 'hot tub', 'sauna'] }

const BOARDS: Record<Level, Board[]> = {
  Learn: [
    { dishes: ['pizza', 'carrot'], mins: [[3, 4], [3, 1]], time: 9, par: 7, way: [[0, 0], [0, 3], [1, 3], [1, 6]] },
    { dishes: ['pizza', 'carrot', 'fish'], mins: [[1, 3], [4, 4], [1, 1]], time: 10, par: 8, way: [[1, 0], [2, 0], [0, 4], [1, 4], [0, 5], [2, 5]] },
    { dishes: ['pizza', 'carrot', 'bread'], mins: [[4, 4], [3, 2], [2, 1]], time: 11, par: 9, way: [[0, 0], [2, 0], [0, 4], [1, 4], [1, 7], [2, 7]] },
  ],
  Easy: [
    { dishes: ['pie', 'carrot', 'bread'], mins: [[6, 2, 4], [1, 2], [4, 4]], time: 14, par: 12, way: [[0, 0], [2, 0], [0, 6], [1, 6], [2, 7], [0, 8], [1, 8]] },
    { dishes: ['pizza', 'potato', 'carrot'], mins: [[3, 5], [2, 1, 2], [3, 5]], time: 13, par: 11, way: [[1, 0], [2, 0], [0, 3], [2, 3], [0, 6], [1, 6], [1, 8]] },
    { dishes: ['pie', 'carrot', 'bread'], mins: [[5, 4, 4], [4, 5], [5, 2]], time: 16, par: 14, way: [[0, 0], [2, 0], [0, 5], [1, 5], [0, 9], [1, 9], [2, 9]] },
  ],
  Medium: [
    { dishes: ['pizza', 'carrot', 'pie', 'steak'], mins: [[3, 4], [4, 3], [5, 5, 3], [5, 2, 2]], time: 16, par: 15, way: [[2, 0], [3, 0], [0, 5], [2, 5], [3, 5], [0, 8], [1, 8], [1, 12], [2, 12], [3, 12]] },
    { dishes: ['pizza', 'bread', 'carrot', 'potato'], mins: [[4, 6], [7, 6], [4, 7], [6, 7, 4]], time: 20, par: 21, way: [[0, 0], [3, 0], [2, 4], [1, 6], [2, 8], [3, 8], [0, 13], [1, 15], [3, 15]] },
    { dishes: ['pie', 'fish', 'carrot', 'potato'], mins: [[6, 2, 4], [1, 5], [3, 7], [3, 4, 5]], time: 19, par: 18, way: [[1, 0], [2, 0], [3, 0], [0, 3], [2, 3], [3, 9], [0, 10], [0, 12], [1, 13], [3, 13]] },
  ],
  Hard: [
    { dishes: ['pizza', 'steak', 'carrot', 'fish'], mins: [[3, 4], [1, 7, 5], [1, 4], [5, 8]], time: 19, par: 18, way: [[0, 0], [3, 0], [2, 3], [1, 5], [3, 5], [1, 6], [2, 6], [0, 13], [1, 13]] },
    { dishes: ['pizza', 'potato', 'fish', 'carrot'], mins: [[7, 7], [4, 3, 6], [2, 9], [2, 6]], time: 20, par: 21, way: [[0, 0], [1, 0], [2, 0], [0, 7], [3, 7], [1, 9], [3, 9], [2, 12], [1, 15]] },
    { dishes: ['pizza', 'potato', 'carrot', 'pie'], mins: [[9, 5], [3, 4, 6], [4, 2], [2, 2, 2]], time: 23, par: 22, way: [[1, 0], [3, 0], [3, 2], [1, 3], [3, 4], [0, 7], [1, 7], [0, 16], [2, 16], [2, 20]] },
  ],
}

// ---------- the rules ----------

const stepsOf = (b: Board, d: number) => FOOD[b.dishes[d]].steps
const begun = (log: readonly Job[], d: number) => log.filter(j => j.d === d).length
const all = (b: Board) => b.dishes.map((_, d) => d)
const complete = (b: Board, log: readonly Job[]) => all(b).every(d => begun(log, d) === stepsOf(b, d).length)
/** The step cooking on a station, or cooking a dish, at a minute. */
const on = (log: readonly Job[], m: number, t: number) => log.find(j => j.m === m && j.from <= t && t < j.to)
const cooking = (log: readonly Job[], d: number, t: number) => log.find(j => j.d === d && j.from <= t && t < j.to)
const nextOf = (b: Board, log: readonly Job[], d: number): number | undefined => stepsOf(b, d)[begun(log, d)]
const canStart = (b: Board, log: readonly Job[], d: number, t: number) => { const m = nextOf(b, log, d); return m !== undefined && !cooking(log, d, t) && !on(log, m, t) }
const started = (b: Board, log: readonly Job[], d: number, t: number): Job[] => { const k = begun(log, d); return [...log, { d, m: stepsOf(b, d)[k], from: t, to: t + b.mins[d][k] }] }
const nextDone = (log: readonly Job[], t: number) => Math.min(...log.filter(j => j.to > t).map(j => j.to))
/** Time runs on by itself while there is nothing to choose. */
function settle(b: Board, log: readonly Job[], t: number) { while (!all(b).some(d => canStart(b, log, d, t))) { const n = nextDone(log, t); if (n === Infinity) break; t = n } return t }
/** Cooks a plan: each station takes its dishes strictly in line. Stops where everybody waits for somebody. */
function cook(b: Board, lines: readonly number[][]) {
  let log: Job[] = [], t = 0
  const at = [0, 0, 0]
  for (;;) {
    for (const m of [0, 1, 2]) { const d = lines[m][at[m]]; if (d !== undefined && nextOf(b, log, d) === m && canStart(b, log, d, t)) { log = started(b, log, d, t); at[m]++ } }
    const n = nextDone(log, t)
    if (n === Infinity) return { log, t, jam: !complete(b, log) }
    t = n
  }
}
const bestLog = (b: Board) => b.way.reduce<Job[]>((log, [d, t]) => started(b, log, d, t), [])
/** Steps that ran one straight after the other up to the last finish: nothing on this chain could have started sooner. */
function chainOf(log: readonly Job[]) {
  const end = Math.max(...log.map(j => j.to)), chain = [log.find(j => j.to === end)!]
  while (chain[0].from > 0) {
    const h = chain[0], prev = log.find(j => j.to === h.from && j.m === h.m) ?? log.find(j => j.to === h.from && j.d === h.d)
    if (!prev) break
    chain.unshift(prev)
  }
  return chain
}
const load = (b: Board, m: number) => all(b).reduce((a, d) => a + stepsOf(b, d).reduce((x, s, k) => x + (s === m ? b.mins[d][k] : 0), 0), 0)
const oclock = (b: Board, t: number) => { const k = 420 - b.time + Math.floor(t); return `${Math.floor(k / 60)}:${String(k % 60).padStart(2, '0')}` }

// ---------- sounds (they move into sfx when the game is built) ----------

const may = () => getData().sound && mayPlay()
const NOTE = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760]
const snd = {
  chop: () => { if (may()) { tone(1900, 0, 0.03, 'triangle', 0.035); boom(330, 0, 0.05, 0.05, 210) } },
  start: (m: number) => {
    if (!may()) return
    if (m === 0) { hiss(0, 0.09, 0.05, 2600, 5200); tone(1500, 0.04, 0.09, 'triangle', 0.06, 2300) }
    else if (m === 1) { boom(420, 0, 0.08, 0.1, 260); hiss(0.03, 0.55, 0.06, 5200, 3000) }
    else { boom(260, 0, 0.16, 0.16, 130); hiss(0.05, 0.3, 0.04, 700, 1500) }
  },
  ding: (k: number) => { if (may()) { const f = NOTE[Math.min(k, NOTE.length - 1)]; tone(f, 0, 0.3, 'sine', 0.13); tone(f * 2.01, 0, 0.16, 'sine', 0.05) } },
  ready: () => { if (may()) { tone(784, 0.05, 0.14, 'triangle', 0.1); tone(1175, 0.14, 0.26, 'triangle', 0.1) } },
  no: () => { if (may()) { boom(300, 0, 0.09, 0.12, 190); boom(240, 0.1, 0.12, 0.1, 150) } },
  jam: () => { if (may()) [440, 392, 330, 247].forEach((f, i) => tone(f, i * 0.13, 0.17, 'triangle', 0.12, f * 0.94)) },
  served: (best: boolean) => {
    if (!may()) return
    ;(best ? [523, 659, 784, 1047, 1319] : [523, 659, 784]).forEach((f, i) => { tone(f, i * 0.09, 0.45, 'triangle', 0.1); tone(f * 2, i * 0.09, 0.2, 'sine', 0.04) })
    if (best) { hiss(0.45, 0.5, 0.04, 5000, 9000); [1047, 1319, 1568].forEach(f => tone(f, 0.5, 0.8, 'sine', 0.07)) }
  },
  late: () => { if (may()) { tone(494, 0, 0.22, 'triangle', 0.1); tone(392, 0.2, 0.4, 'triangle', 0.1) } },
  line: (i: number) => { if (may()) tone(620 + i * 60, 0, 0.05, 'triangle', 0.08) },
  rewind: () => { if (may()) { tone(700, 0, 0.14, 'triangle', 0.07, 380); hiss(0, 0.12, 0.03, 2500, 900) } },
}

// ---------- drawing ----------

interface Mug { eye?: 0 | 1 | 2; mouth: 'smile' | 'grin' | 'o' | 'flat' | 'sleep' | 'worry'; lx?: number; ly?: number; shut?: boolean; brow?: number; cheek?: string }
/** A face round (0, 0), about 40 units wide. */
function mug(c: Ctx, f: Mug, gap = 13) {
  const { eye = 0, lx = 0, ly = 0 } = f
  if (f.cheek) for (const s of [-1, 1]) ball(c, s * (gap + 9), 9, 6, 4, f.cheek)
  for (const s of [-1, 1]) {
    const x = s * gap
    if (f.shut || f.mouth === 'sleep') { line(c, 3, INK, () => { c.moveTo(x - 6, 0); c.quadraticCurveTo(x, 5, x + 6, 0) }); continue }
    if (eye === 1) { ball(c, x, 0, 9.5, 10.5, INK); ball(c, x, 0, 8, 9, '#fff'); ball(c, x + lx * 3.4, ly * 3.4, 4.6, 5, INK); ball(c, x + lx * 3.4 - 1.5, ly * 3.4 - 2, 1.6, 1.6, '#fff') }
    else if (eye === 2) { ball(c, x, 0, 8, 8, '#fff'); ball(c, x + lx * 3, ly * 3, 5, 5, INK); line(c, 4, INK, () => { c.moveTo(x - 9, -5); c.lineTo(x + 9, -5) }) }
    else { ball(c, x + lx * 2, ly * 2, 4.6, 5.6, INK); ball(c, x + lx * 2 - 1.4, ly * 2 - 2, 1.6, 1.8, '#fff') }
    if (f.brow) line(c, 3, INK, () => { c.moveTo(x - 7, -13 + s * f.brow! * -4); c.lineTo(x + 7, -13 + s * f.brow! * 4) })
  }
  const m = f.mouth
  if (m === 'smile') line(c, 3, INK, () => { c.moveTo(-6, 11); c.quadraticCurveTo(0, 18, 6, 11) })
  else if (m === 'flat') line(c, 3, INK, () => { c.moveTo(-5, 14); c.lineTo(5, 14) })
  else if (m === 'worry') line(c, 3, INK, () => { c.moveTo(-8, 15); c.quadraticCurveTo(-4, 10, 0, 14); c.quadraticCurveTo(4, 18, 8, 13) })
  else if (m === 'grin') { c.fillStyle = '#4a1230'; c.beginPath(); c.moveTo(-10, 9); c.quadraticCurveTo(0, 11, 10, 9); c.quadraticCurveTo(8, 23, 0, 23); c.quadraticCurveTo(-8, 23, -10, 9); c.fill(); ball(c, 0, 20, 5, 2.6, '#ff6b8b') }
  else ball(c, 0, 14, m === 'o' ? 4 : 3, m === 'o' ? 5 : 3, '#4a1230')
}

/** What has been done to a dish: knife, pan, oven. */
type Did = [boolean, boolean, boolean]
const TAN = ['#c9772f', '#8f4a18']

function shape(c: Ctx, kind: Kind, did: Did) {
  const [cut, fried, baked] = did, tan = (raw: string, k = 0) => (baked || fried ? (k ? TAN[1] : baked ? '#e0a04a' : TAN[0]) : raw)
  const fill = (col: string, edge: string, go: () => void) => { c.beginPath(); go(); c.closePath(); c.fillStyle = col; c.fill(); c.strokeStyle = edge; c.lineWidth = 3; c.lineJoin = 'round'; c.stroke() }
  if (kind === 'pizza') {
    fill(baked ? '#e39a3b' : '#f7e3b8', baked ? '#a8621c' : '#d3b577', () => c.ellipse(0, -39, 39, 37, 0, 0, 7))
    ball(c, 0, -40, 31, 29, baked ? '#ffb52e' : '#f26a4b')
    if (cut || baked) for (const [x, y] of [[-15, -54], [13, -58], [19, -30], [-20, -29], [0, -20]]) { ball(c, x, y, 7, 6.5, baked ? '#c23a2b' : '#e64a3a'); ball(c, x - 1.5, y - 2, 2.4, 1.8, '#ffffff66') }
    for (const [x, y] of [[-4, -63], [24, -46], [-26, -44], [10, -16]]) ball(c, x, y, 4, 2.6, '#3fa34d')
  } else if (kind === 'carrot') {
    line(c, 7, '#3fa34d', () => { for (const a of [-13, 0, 13]) { c.moveTo(0, -70); c.quadraticCurveTo(a * 0.6, -84, a, -92) } })
    fill(fried ? '#e0751f' : '#ff9238', fried ? '#9c4a0c' : '#d2661a', () => { c.moveTo(-26, -62); c.quadraticCurveTo(0, -82, 26, -62); c.quadraticCurveTo(24, -28, 6, -4); c.quadraticCurveTo(0, 2, -6, -4); c.quadraticCurveTo(-24, -28, -26, -62) })
    line(c, 3, fried ? '#9c4a0c' : '#d2661a', () => { c.moveTo(-23, -50); c.lineTo(-13, -48); c.moveTo(21, -40); c.lineTo(12, -38); c.moveTo(-14, -24); c.lineTo(-7, -23) })
  } else if (kind === 'pie') {
    if (baked) {
      fill('#c9d3e6', '#8f9cb8', () => { c.moveTo(-41, -28); c.lineTo(41, -28); c.lineTo(31, -3); c.lineTo(-31, -3) })
      fill('#eeb055', '#a8621c', () => { c.moveTo(-43, -28); c.quadraticCurveTo(-34, -66, 0, -68); c.quadraticCurveTo(34, -66, 43, -28); for (let i = 0; i < 7; i++) c.quadraticCurveTo(37 - i * 12.3, -20, 31 - i * 12.3, -28) })
      line(c, 4, '#a8621c', () => { for (const x of [-12, 0, 12]) { c.moveTo(x, -62); c.lineTo(x * 1.2, -54) } })
    } else {
      line(c, 5, '#7a4a22', () => { c.moveTo(0, -66); c.quadraticCurveTo(2, -78, 8, -84) }); c.save(); c.translate(14, -80); c.rotate(-0.4); ball(c, 0, 0, 11, 5, '#4fbf5f'); c.restore()
      fill(fried ? '#d98a35' : '#f0485a', fried ? '#94530f' : '#ad2438', () => { c.moveTo(0, -64); c.bezierCurveTo(-18, -76, -40, -62, -37, -34); c.bezierCurveTo(-34, -8, -14, 4, 0, -4); c.bezierCurveTo(14, 4, 34, -8, 37, -34); c.bezierCurveTo(40, -62, 18, -76, 0, -64) })
      ball(c, -20, -52, 6, 9, '#ffffff66')
    }
  } else if (kind === 'bread') {
    fill(baked ? '#dc9440' : '#f8e8c4', baked ? '#99591a' : '#d3b577', () => { c.moveTo(-40, -6); c.lineTo(-40, -36); c.bezierCurveTo(-52, -72, -16, -78, 0, -72); c.bezierCurveTo(16, -78, 52, -72, 40, -36); c.lineTo(40, -6); c.quadraticCurveTo(0, 2, -40, -6) })
    line(c, 5, baked ? '#ffd99a' : '#e6cf9c', () => { for (const x of [-20, 0, 20]) { c.moveTo(x - 6, -66); c.lineTo(x + 5, -56) } })
  } else if (kind === 'steak') {
    fill(fried || baked ? '#9a5230' : '#f4677c', fried || baked ? '#5e2c14' : '#b93350', () => { c.moveTo(-38, -30); c.bezierCurveTo(-44, -68, -4, -76, 18, -64); c.bezierCurveTo(46, -54, 44, -18, 20, -8); c.bezierCurveTo(-2, 2, -34, 0, -38, -30) })
    line(c, 5, fried || baked ? '#e6b98a' : '#ffe1e1', () => { c.moveTo(-31, -46); c.bezierCurveTo(-20, -68, 6, -68, 20, -58) })
    ball(c, -14, -34, 9, 8, fried || baked ? '#5e2c14' : '#b93350'); ball(c, -14, -34, 6.5, 5.5, '#fff4e0')
    if (fried) line(c, 4, '#5e2c14', () => { for (const k of [-24, 26]) { c.moveTo(k - 5, -20); c.lineTo(k + 5, -32) } })
  } else if (kind === 'potato') {
    fill(tan('#e7c489'), tan('#ab8245', 1), () => { c.moveTo(-34, -32); c.bezierCurveTo(-38, -66, -14, -80, 6, -74); c.bezierCurveTo(36, -70, 42, -38, 32, -18); c.bezierCurveTo(20, 2, -26, 4, -34, -32) })
    for (const [x, y] of [[-20, -56], [24, -48], [-22, -18], [18, -14]]) ball(c, x, y, 2.6, 2, tan('#ab8245', 1))
    if (fried) { ball(c, 2, -70, 19, 9, '#fff6d8'); for (const x of [-8, 0, 9]) ball(c, x, -73, 2.4, 1.6, '#3fa34d') }
  } else {
    const a = fried ? '#e2a04c' : '#78c6ef', e = fried ? '#96561a' : '#2f86ba'
    fill(a, e, () => { c.moveTo(26, -38); c.lineTo(48, -58); c.lineTo(46, -36); c.lineTo(48, -14) })
    fill(a, e, () => c.ellipse(-4, -36, 37, 30, 0, 0, 7))
    line(c, 3, e, () => { for (const [x, y] of [[16, -48], [22, -34], [15, -22]]) { c.moveTo(x, y - 5); c.quadraticCurveTo(x + 6, y, x, y + 5) } })
  }
}

interface Pose { t: number; feel: 'wait' | 'calm' | 'glad' | 'worry'; lx: number; ly: number; step: number; shut: boolean }
/** A dish with its feet at (0, 0), about 90 units tall. With a pose it is alive (Food spa), and wears what was done to it. */
function drawFood(c: Ctx, kind: Kind, did: Did, pose?: Pose) {
  if (!pose) {
    // Sliced: three strips, pulled apart.
    if (!did[0] || (kind === 'pie' && did[2])) { shape(c, kind, did); return }
    for (const i of [-1, 0, 1]) { c.save(); c.translate(i * 6, 0); c.beginPath(); c.rect(i < 0 ? -70 : i ? 13 : -13, -110, i ? 57 : 26, 120); c.clip(); shape(c, kind, did); c.restore() }
    return
  }
  const i = Object.keys(FOOD).indexOf(kind), wag = Math.sin(pose.t * 5 + i) * 0.06
  for (const s of [-1, 1]) ball(c, s * 13, -1 - Math.max(0, s * pose.step) * 8, 9, 5.5, INK)
  c.save(); c.translate(0, -5); shape(c, kind, [false, did[1] && kind !== 'potato', did[2] && kind !== 'pie'])
  const top = kind === 'carrot' ? -74 : kind === 'fish' ? -64 : kind === 'steak' ? -68 : -72
  // Hair: a wild tuft, or a neat quiff after the barber.
  c.save(); c.translate(kind === 'fish' ? -6 : 0, top); c.rotate(wag)
  const hair = ['#7a4a22', '#3fa34d', '#c23a2b', '#d99a00', '#4a2fc4', '#5c2400', '#2a6f97'][i]
  if (did[0]) { c.fillStyle = hair; c.beginPath(); c.moveTo(-17, 6); c.quadraticCurveTo(-20, -12, 2, -13); c.quadraticCurveTo(20, -13, 17, -22); c.quadraticCurveTo(28, -4, 15, 6); c.closePath(); c.fill() }
  else line(c, 6, hair, () => { for (const a of [-1.2, -0.75, -0.3, 0.1, 0.55, 1.05]) { c.moveTo(Math.sin(a) * 8, 3); c.quadraticCurveTo(Math.sin(a) * 18, -12, Math.sin(a * 1.4) * 30, -22 - ((a * 37) % 9)) } })
  c.restore()
  if (did[2]) { ball(c, 0, top + 5, 25, 12, '#ffffff'); ball(c, 2, top - 6, 15, 10, '#ffe3ee'); line(c, 3, '#ffb7d2', () => { c.moveTo(-20, top + 6); c.quadraticCurveTo(0, top - 8, 18, top + 2) }) }
  if (did[1]) { line(c, 13, '#ffd84d', () => c.ellipse(0, -17, 34, 8, 0, 0, Math.PI)); line(c, 13, '#ff8fb8', () => { c.ellipse(0, -17, 34, 8, 0, 0.9, 1.4) }); line(c, 13, '#ff8fb8', () => { c.ellipse(0, -17, 34, 8, 0, 2, 2.5) }) }
  c.translate(kind === 'fish' ? -9 : 0, kind === 'carrot' ? -52 : -46)
  mug(c, { eye: (i % 3) as 0 | 1 | 2, mouth: pose.feel === 'glad' ? 'grin' : pose.feel === 'worry' ? 'worry' : pose.feel === 'calm' ? 'smile' : i % 2 ? 'flat' : 'smile', lx: pose.lx, ly: pose.ly, shut: pose.shut || pose.feel === 'calm', cheek: '#ff6b8b66' }, 11 + (i % 3))
  c.restore()
}

/** A dish as a small picture on the page. */
function DishPic({ kind, did, look, size }: { kind: Kind; did: Did; look: Look; size: number }) {
  const ref = useRef<HTMLCanvasElement>(null), key = did.map(Number).join('')
  useEffect(() => {
    const c = ref.current?.getContext('2d')
    if (!c) return
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 144, 144); c.translate(72, 130); c.scale(1.22, 1.22)
    drawFood(c, kind, [...key].map(x => x === '1') as Did, look === 'spa' ? { t: 0, feel: 'wait', lx: 0, ly: 0, step: 0, shut: false } : undefined)
  }, [kind, key, look, size])
  return <canvas ref={ref} width={144} height={144} style={{ width: size, height: size }} aria-hidden="true" />
}

const MCOL = ['#6fd3ff', '#ffa76b', '#ff8fb8'] as const
function StIcon({ m, look, size = 18 }: { m: number; look: Look; size?: number }) {
  const art = look === 'hungry'
    ? [<path key="0" d="M2 6h13v11H7a5 5 0 0 1-5-5ZM15.5 6h5.500a1.7 1.7 0 0 1 0 4h-5.500Z" />, <path key="1" d="M1 11h15v3a5 5 0 0 1-5 5H6a5 5 0 0 1-5-5ZM15 11h8v3h-8ZM4 9V5h2v4ZM8 8V3h2v5ZM12 9V5h2v4Z" />, <path key="2" fillRule="evenodd" d="M3 3h18v18H3ZM6 10v8h12v-8ZM6 5.500v2h3v-2ZM15 5.500v2h3v-2Z" />]
    : [<path key="0" d="M6 3 12 11 18 3 20 4.5 13.5 13 16 16a3.5 3.5 0 1 1-2 1.300L12 15l-2 2.300A3.5 3.5 0 1 1 8 16l2.5-3L4 4.500Z" />, <path key="1" d="M2 12h20c0 6-3 9-10 9S2 18 2 12ZM7 9a2.5 2.5 0 1 1 .1 0ZM14 9a3.2 3.2 0 1 1 .1 0Z" />, <path key="2" d="M7 9C3 6 9 5 6 2h3c3 3-2 4 1 7ZM14 9c-4-3 2-4-1-7h3c3 3-2 4 1 7ZM3 11h18l-2 10H5Z" />]
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="shrink-0">{art[m]}</svg>
}

// ---------- the show: everything on screen follows from the log and the minute shown ----------

type Tell = { k: 'on'; m: number } | { k: 'off'; n: number; ready: boolean } | { k: 'chop' } | { k: 'rest' }
const SX = [1.02, 3, 4.98], SY = 1.5, W = 440, H = 372
const INKS = { light: { wall: '#ffe9cf', tile: '#ffdcb4', spa: '#d5f5ea', spaTile: '#bcead9', table: '#fff8ee', edge: '#e7c79b' }, dark: { wall: '#4a3a58', tile: '#544264', spa: '#2f5558', spaTile: '#386266', table: '#8a7196', edge: '#5f4a6e' } }

class KitchenShow implements Show {
  log: Job[] = []
  /** The minute on screen, and the one the rules are at. */
  now = 0
  goal = 0
  hurry = false
  calm = false
  dark = false
  look: Look = 'hungry'
  tell: (e: Tell) => void = () => {}
  over: 'no' | 'late' | 'good' | 'best' = 'no'
  jam = false
  private readonly b: Board
  private readonly cam = new Cam(6, 0.98, 2.1)
  private readonly bits = new Bits(Math.random)
  private t = 0
  private told = true
  private back: HTMLCanvasElement | null = null
  private backKey = ''
  private readonly at: { x: number; y: number; z: number; fx: number; fy: number; fz: number; k: number; key: string; no: number }[]
  private gulp = [0, 0, 0]
  private beat = 0
  constructor(b: Board) {
    this.b = b
    this.cam.fit(W, H, [[-0.02, 0.4, 2.62], [6.02, 0.4, 2.62], [-0.02, 5.35, -0.3], [6.02, 5.35, -0.3]])
    this.at = b.dishes.map((_, d) => { const h = this.home(d); return { x: h[0], y: h[1], z: h[2], fx: h[0], fy: h[1], fz: 2.5 + d * 0.5, k: -d * 0.35, key: 'home', no: 0 } })
  }
  private home(d: number): [number, number, number] { return [((d + 0.5) * 6) / this.b.dishes.length, 4.5, 0.12] }
  private spot(m: number): [number, number, number] { return m === 0 ? [SX[0] - 0.05, SY + 0.25, 0.7] : m === 1 ? [SX[1], SY + 0.1, this.look === 'spa' ? 0.42 : 0.72] : [SX[2], SY + 0.8, 0.36] }

  go(log: Job[], goal: number, from?: number) { if (from !== undefined) this.now = from; this.log = log; this.goal = goal; this.told = false; this.hurry = false }
  nope(d: number) { this.at[d].no = 0.4 }
  cheer(how: 'late' | 'good' | 'best') { const best = how === 'best'; this.over = how; this.bits.shout(best ? 'PERFECT!' : how === 'late' ? 'LATE!' : 'SERVED!', 3, 3, 1.6, best ? 44 : 34, how === 'late' ? '#ff8f8f' : '#ffc83d', 1.5); if (how !== 'late') this.at.forEach(a => this.bits.spray('star', best ? 8 : 3, a.x, a.y, 0.9, 1.7, ['#ffc83d', '#ff8fb8', '#6fd3ff'], 0.14, 1)) }
  stuck() { this.jam = true; this.bits.shout('STUCK!', 3, 3, 1.6, 42, '#ff8f8f', 1.4) }
  fresh() { this.over = 'no'; this.jam = false; this.bits.clear() }
  get resting() { return this.calm && this.now === this.goal && this.at.every(a => a.k >= 1 && a.no <= 0) && !this.bits.busy }

  update(dt: number) {
    this.t += dt; this.bits.calm = this.calm
    if (this.now < this.goal) this.now = Math.min(this.goal, this.now + dt * (this.hurry ? 22 : 5.2))
    this.at.forEach((a, d) => {
      const j = cooking(this.log, d, this.now), n = this.log.filter(x => x.d === d && x.to <= this.now).length, ready = n === stepsOf(this.b, d).length, key = j ? `on${j.m}` : 'home'
      if (key !== a.key) {
        if (a.key !== 'home' && this.now >= (this.log.filter(x => x.d === d && x.to <= this.now).at(-1)?.to ?? Infinity)) {
          this.tell({ k: 'off', n: this.log.filter(x => x.to <= this.now).length - 1, ready }); this.bits.spray('puff', 4, a.x, a.y, a.z + 0.3, 0.5, ['#ffffff'], 0.15, 0.5)
        }
        if (j) { this.tell({ k: 'on', m: j.m }); this.gulp[j.m] = 0.5 }
        Object.assign(a, { fx: a.x, fy: a.y, fz: a.z, k: 0, key })
        if (this.calm) a.k = 0.6
      }
      const to = j ? this.spot(j.m) : this.home(d), before = a.k
      a.k = Math.min(1, a.k + dt / (this.hurry ? 0.16 : 0.32))
      const e = ease(clamp(a.k, 0, 1)), far = Math.hypot(to[0] - a.fx, to[1] - a.fy)
      a.x = lerp(a.fx, to[0], e); a.y = lerp(a.fy, to[1], e); a.z = lerp(a.fz, to[2], e) + (this.calm ? 0 : Math.sin(e * Math.PI) * Math.min(1.1, far * 0.45))
      if (before < 1 && a.k >= 1) this.bits.ring(a.x, a.y, a.z, 0.42, '#ffffff', 0.3)
      a.no = Math.max(0, a.no - dt)
    })
    this.gulp = this.gulp.map(g => Math.max(0, g - dt))
    if (this.now < this.goal) {
      this.beat += dt * (this.hurry ? 2 : 1)
      if (this.beat > 0.17) {
        this.beat = 0
        const k = on(this.log, 0, this.now), p = on(this.log, 1, this.now), o = on(this.log, 2, this.now), s = this.look === 'spa'
        if (k) { this.tell({ k: 'chop' }); this.bits.spray('chip', 3, SX[0], SY + 0.4, 0.95, 1.2, s ? ['#7a4a22', '#3fa34d', '#d99a00'] : ['#ff9238', '#7cc24a', '#ffe1a8'], 0.09, 0.45) }
        if (p) this.bits.spray('puff', 2, SX[1], SY, 1.1, 0.4, s ? ['#ffffff', '#c9f0ff'] : ['#ffffff'], 0.12, 0.5, 0.4)
        if (o) this.bits.spray('puff', 1, SX[2] + 0.4, SY, 1.95, 0.25, ['#ffffff'], 0.14, 0.6)
      }
    }
    this.bits.update(dt)
    if (!this.told && this.now >= this.goal) { this.told = true; this.hurry = false; this.tell({ k: 'rest' }) }
  }

  // ---------- painting ----------

  private paintBack(w: number, h: number, s: number) {
    const cv = makeCanvas(w * 2, h * 2), c = cv.getContext('2d')!, P = INKS[this.dark ? 'dark' : 'light'], spa = this.look === 'spa'
    c.scale(s * 2, s * 2)
    c.fillStyle = spa ? P.spa : P.wall; c.fillRect(0, 0, W, H)
    const base = this.cam.p(3, 0.3, 0).y
    c.fillStyle = spa ? P.spaTile : P.tile
    for (let y = 0, r = 0; y < base; y += 26, r++) for (let x = (r % 2) * -26; x < W; x += 52) { c.beginPath(); c.roundRect(x + 2, y + 2, 48, 22, 6); c.fill() }
    box(c, this.cam, -0.6, 0.3, 6.6, 5.3, -0.35, 0, { top: P.table, front: P.edge, side: P.edge })
    // Little rugs that say which way is the stove and which way is the table.
    c.globalAlpha = 0.5; c.fillStyle = spa ? P.spaTile : P.tile; slab(c, this.cam, 0.05, 0.55, 5.95, 2.6, 0.01, 0.25); c.fill(); c.globalAlpha = 1
    this.b.dishes.forEach((_, d) => {
      const [x, y] = this.home(d), r = Math.min(0.66, 2.7 / this.b.dishes.length), o = (z: number, k: number, col: string) => oval(c, this.cam, x - 3, y - 3, z, r * k, col)
      o(0.005, 1.06, '#00000022'); o(0.03, 1, '#c9d6ee'); o(0.08, 1, '#ffffff'); o(0.085, 0.72, '#e6edf9')
    })
    return cv
  }
  private wallClock(c: Ctx) {
    const { b } = this, x = this.cam.p(1.95, 0.3, 0).x - 8, y = 40, r = 31, ang = (m: number) => ((m / 60) * 2 - 0.5) * Math.PI, from = 60 - b.time
    ball(c, x, y + 4, r + 5, r + 5, '#00000026'); ball(c, x, y, r + 5, r + 5, this.look === 'spa' ? '#22c493' : '#ff6b6b'); ball(c, x, y, r, r, '#ffffff')
    const wedge = (a: number, z: number, col: string) => { if (z <= a) return; c.fillStyle = col; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 3, ang(a), ang(z)); c.closePath(); c.fill() }
    wedge(from, 60, '#ffe08a'); wedge(from, Math.min(60, from + this.now), '#e2d9ff'); wedge(60, from + this.now, '#ff9c9c')
    line(c, 3, INK, () => { for (const q of [0, 15, 30, 45]) { c.moveTo(x + Math.cos(ang(q)) * (r - 5), y + Math.sin(ang(q)) * (r - 5)); c.lineTo(x + Math.cos(ang(q)) * (r - 2), y + Math.sin(ang(q)) * (r - 2)) } })
    const hr = ((7 - (b.time - this.now) / 60) / 12) * 60
    line(c, 5, INK, () => { c.moveTo(x, y); c.lineTo(x + Math.cos(ang(hr)) * 13, y + Math.sin(ang(hr)) * 13) })
    line(c, 3.4, '#d64545', () => { c.moveTo(x, y); c.lineTo(x + Math.cos(ang(from + this.now)) * 23, y + Math.sin(ang(from + this.now)) * 23) }); ball(c, x, y, 3.6, 3.6, INK)
  }
  /** Draws standing up at a spot, 100 units to `tall`. */
  private stand(c: Ctx, x: number, y: number, z: number, tall: number, go: () => void, rot = 0, sq = 0) { const p = this.cam.p(x, y, z), k = (p.f * tall) / 100; c.save(); c.translate(p.x, p.y); c.rotate(rot); c.scale(k * (1 + sq), k * (1 - sq)); go(); c.restore() }

  private food(c: Ctx, d: number, inside = false) {
    const a = this.at[d], j = cooking(this.log, d, this.now), run = this.now < this.goal && !!j, T = this.t
    if (a.k <= 0) return
    const did: Did = [false, false, false]
    for (const x of this.log) if (x.d === d && x.to <= this.now) did[x.m] = true
    const mine = this.log.filter(x => x.d === d && x.to <= this.now).length, ready = mine === stepsOf(this.b, d).length
    let dz = 0, rot = 0, sq = 0
    if (a.k < 1 && !this.calm) sq = -0.1 * Math.sin(a.k * Math.PI)
    else if (run && !this.calm) {
      if (j.m === 1) { if (this.look === 'hungry') { const q = (T * 1.7) % 1; dz = Math.sin(q * Math.PI) * 0.5; rot = q * Math.PI * 2 } else dz = Math.sin(T * 6) * 0.05 }
      else if (j.m === 0) { sq = Math.max(0, Math.sin(T * 18)) * 0.08; if (this.look === 'spa') rot = Math.sin(T * 9) * 0.05 }
    } else if (!this.calm && (this.over === 'good' || this.over === 'best')) dz = Math.abs(Math.sin(T * 5 + d * 0.8)) * (this.over === 'best' ? 0.45 : 0.2)
    else if (!this.calm && this.look === 'spa') sq = Math.sin(T * 2.6 + d) * 0.015
    if (a.no > 0) rot += Math.sin(a.no * 40) * 0.12
    if (!inside && a.key === 'home' && a.k >= 0) { c.globalAlpha = 0.16; oval(c, this.cam, a.x - 3, a.y - 3, 0.1, clamp(0.36 - (a.z + dz) * 0.1, 0.12, 0.36), '#2a1f5c'); c.globalAlpha = 1 }
    const tall = j?.m === 2 || (a.key === 'on2' && a.k > 0.6) ? 0.78 : 0.98
    const flip = rot && j?.m === 1 && this.look === 'hungry'
    const busy = [0, 1, 2].map(m => on(this.log, m, this.now)), look = busy.findIndex(Boolean), tx = look < 0 ? 3 : SX[look]
    const pose: Pose | undefined = this.look === 'spa' ? {
      t: T, step: a.k < 1 ? Math.sin(T * 24) : 0, lx: clamp((tx - a.x) / 2.5, -1, 1), ly: a.key === 'home' ? -0.7 : 0, shut: (T * 0.7 + d * 0.37) % 1 > 0.965,
      feel: this.over === 'late' ? 'worry' : this.over !== 'no' || ready ? 'glad' : this.jam || a.no > 0 ? 'worry' : j ? (j.m === 0 ? 'wait' : 'calm') : 'wait',
    } : undefined
    this.stand(c, a.x, a.y, a.z + dz, tall, () => { if (flip) { c.translate(0, -40); c.rotate(rot); c.translate(0, 40) } drawFood(c, this.b.dishes[d], did, pose) }, flip ? 0 : rot, sq)
    if (ready && this.over === 'no' && !this.calm) this.stand(c, a.x + 0.42, a.y, a.z + 0.95 + Math.sin(T * 3 + d) * 0.03, 1, () => star(c, 13, '#ffc83d'))
  }

  private board(c: Ctx) {
    const T = this.t, j = on(this.log, 0, this.now), run = !!j && this.now < this.goal, x = SX[0], cam = this.cam, spa = this.look === 'spa'
    if (spa) {
      // A striped pole and a chair on a stand.
      this.stand(c, x - 0.78, SY - 0.2, 0, 1.75, () => {
        c.fillStyle = '#c94f4f'; c.beginPath(); c.roundRect(-13, -8, 26, 10, 4); c.fill(); ball(c, 0, -92, 11, 11, '#ffc83d')
        c.save(); c.beginPath(); c.roundRect(-9, -84, 18, 77, 5); c.fillStyle = '#fff'; c.fill(); c.clip(); const o = this.calm ? 0 : (T * (run ? 40 : 7)) % 24
        for (let y = -110; y < 20; y += 24) line(c, 7, y % 48 ? '#ff6b6b' : '#6fa8ff', () => { c.moveTo(-14, y + o + 12); c.lineTo(14, y + o) }); c.restore()
      })
      oval(c, cam, x - 3, SY + 0.2 - 3, 0.01, 0.5, '#b9c4da'); this.stand(c, x, SY + 0.2, 0, 1, () => { c.fillStyle = '#8f9cb8'; c.fillRect(-6, -52, 12, 52) })
      box(c, cam, x - 0.55, SY - 0.35, x + 0.55, SY - 0.15, 0.5, 1.5, { top: '#ff9f9f', front: '#ff7b7b', side: '#d64545' }, 0.12); box(c, cam, x - 0.6, SY - 0.2, x + 0.6, SY + 0.6, 0.45, 0.66, { top: '#ff9f9f', front: '#d64545', side: '#b93a3a' }, 0.1)
      return
    }
    box(c, cam, x - 0.82, SY - 0.45, x + 0.82, SY + 0.7, 0, 0.55, { top: '#7cc7ee', front: '#4ba6d8', side: '#3a8bb8' }, 0.08)
    box(c, cam, x - 0.76, SY - 0.38, x + 0.76, SY + 0.64, 0.55, 0.68, { top: '#f3cf94', front: '#d3a35c', side: '#b98746' }, 0.06)
  }
  /** What does the work in front of the dish: the knife, or the barber's scissors. */
  private blade(c: Ctx) {
    const T = this.t, j = on(this.log, 0, this.now), run = !!j && this.now < this.goal, x = SX[0], chop = run && !this.calm ? Math.abs(Math.sin(T * 9)) : 0
    if (this.look === 'spa') {
      if (j) this.stand(c, x + 0.42 + (run ? Math.sin(T * 5) * 0.12 : 0), SY + 0.6, 1.25 + (run ? Math.cos(T * 7) * 0.08 : 0), 0.9, () => {
        c.rotate(-1.9); const o = 0.12 + chop * 0.35
        for (const s of [-1, 1]) { c.save(); c.rotate(s * o); c.fillStyle = '#dfe7f5'; c.strokeStyle = '#8f9cb8'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-4, 0); c.lineTo(0, -42); c.lineTo(5, 0); c.closePath(); c.fill(); c.stroke(); line(c, 6, '#7b61ff', () => c.ellipse(-s * 3, 18, 8, 11, 0, 0, 7)); c.restore() }
        ball(c, 0, 0, 3, 3, INK)
      })
      return
    }
    // The cleaver: leans asleep in its block, or hops along the dish.
    const more = this.log.length === 0 || this.over === 'no'
    this.stand(c, j ? x + 0.35 + Math.sin(T * 2.2) * (run ? 0.18 : 0) : x + 0.18, SY + (j ? 0.62 : 0.1), 0.72 + (j ? 0.3 + (1 - chop) * 0.42 : 0), 1.25, () => {
      c.rotate(j ? 0.18 - chop * 0.12 : -0.12 + (this.calm ? 0 : Math.sin(T * 1.6) * 0.03))
      c.fillStyle = '#7a4a22'; c.strokeStyle = '#4f2c10'; c.lineWidth = 3; c.beginPath(); c.roundRect(30, -62, 38, 15, 7); c.fill(); c.stroke()
      c.fillStyle = '#eef4ff'; c.strokeStyle = '#8f9cb8'; c.beginPath(); c.roundRect(-38, -66, 72, 58, [10, 6, 4, 14]); c.fill(); c.stroke(); line(c, 4, '#c6d2e8', () => { c.moveTo(-32, -14); c.lineTo(29, -14) }); ball(c, -29, -57, 4, 4, '#8f9cb8')
      c.translate(0, -44); mug(c, { eye: 2, mouth: j ? (run ? 'grin' : 'flat') : this.over === 'late' ? 'worry' : this.over !== 'no' ? 'grin' : more ? 'sleep' : 'smile', lx: -0.4, ly: 0.9, shut: !j && this.over === 'no' })
    })
    if (!j) this.zzz(c, x + 0.5, 1.65)
  }
  private zzz(c: Ctx, x: number, z: number) {
    if (this.over !== 'no' || this.calm || (this.now === 0 && !this.log.length)) return
    for (const i of [0, 1]) { const k = (this.t * 0.45 + i * 0.5) % 1; this.stand(c, x + k * 0.25, SY, z + k * 0.5, 0.5 + k * 0.4, () => { c.globalAlpha = Math.sin(k * Math.PI); c.font = "700 44px 'Fredoka', sans-serif"; c.lineWidth = 8; c.strokeStyle = '#fff'; c.strokeText('z', 0, 0); c.fillStyle = INK; c.fillText('z', 0, 0) }) }
    c.globalAlpha = 1
  }
  private hob(c: Ctx, front: boolean) {
    const T = this.t, j = on(this.log, 1, this.now), run = !!j && this.now < this.goal, x = SX[1], cam = this.cam, y = SY + 0.1, spa = this.look === 'spa'
    if (spa) {
      const R = 0.86
      if (!front) {
        oval(c, cam, x - 3, y - 3, 0.01, R * 1.08, '#00000022')
        for (let z = 0; z <= 0.6; z += 0.05) oval(c, cam, x - 3, y - 3, z, R, z > 0.18 && z < 0.26 ? '#8a5a2c' : '#c98a4b')
        oval(c, cam, x - 3, y - 3, 0.62, R, '#e8b478'); oval(c, cam, x - 3, y - 3, 0.62, R * 0.84, '#5ec4ee'); oval(c, cam, x - 3.1, y - 3.12, 0.62, R * 0.55, '#8fdcfa')
      } else {
        // Water in front of whoever is in it, and bubbles.
        c.save(); const p = cam.p(x, y, 0.62), r = R * 0.84 * p.f; c.beginPath(); c.ellipse(p.x, p.y, r, r * cam.cos * 1.02, 0, 0, Math.PI); c.closePath(); c.globalAlpha = 0.82; c.fillStyle = '#5ec4ee'; if (j) c.fill(); c.globalAlpha = 1; c.restore()
        for (let i = 0; i < 9; i++) { const a = i * 2.4 + (run && !this.calm ? Math.sin(T * 2 + i) * 0.2 : 0), q = 0.42 + (i % 3) * 0.12, up = run && !this.calm ? Math.abs(Math.sin(T * 4 + i * 1.7)) * 0.1 : 0.02; this.stand(c, x + Math.cos(a) * q, y + Math.sin(a) * q, 0.64 + up, 1, () => { ball(c, 0, 0, 7 + (i % 3) * 2, 7 + (i % 3) * 2, '#ffffffd9') }) }
      }
      return
    }
    if (front) return
    box(c, cam, x - 0.86, SY - 0.45, x + 0.86, SY + 0.7, 0, 0.58, { top: '#ffbf8f', front: '#ff9a57', side: '#d6702e' }, 0.08)
    if (j && !this.calm) for (let i = 0; i < 7; i++) { const u = (i - 3) * 0.16, s = 0.75 + Math.sin(T * 13 + i * 2) * 0.25; this.stand(c, x + u, y + 0.52, 0.56, 0.3 * s, () => { c.fillStyle = i % 2 ? '#ffd84d' : '#ff7a3d'; c.beginPath(); c.moveTo(-26, 0); c.quadraticCurveTo(-24, -60, 0, -100); c.quadraticCurveTo(24, -60, 26, 0); c.fill() }) }
    const wob = run && !this.calm ? Math.sin(T * 11) * 0.03 : 0
    const h1 = cam.p(x + 0.5, y + 0.25, 0.72), h2 = cam.p(x + 1.12, y + 0.72, 0.8); line(c, 9, '#33284f', () => { c.moveTo(h1.x, h1.y); c.lineTo(h2.x, h2.y) }); line(c, 5, '#5b4a86', () => { c.moveTo(h1.x, h1.y - 1); c.lineTo(h2.x, h2.y - 1) })
    for (let z = 0; z <= 0.16; z += 0.04) oval(c, cam, x - 3, y - 3, 0.62 + z, 0.6 + z * 0.5, z > 0.14 ? '#6a5a94' : '#3d3160', wob)
    oval(c, cam, x - 3, y - 3, 0.74, 0.58, '#4a3d70', wob)
    const p = cam.p(x, SY + 0.7, 0.36); c.save(); c.translate(p.x, p.y); c.scale(0.88, 0.88)
    mug(c, { eye: 1, mouth: j ? 'grin' : this.over === 'late' ? 'worry' : this.over !== 'no' ? 'grin' : 'sleep', ly: -0.9, lx: j ? Math.sin(T * 5) * 0.3 : 0, cheek: j ? '#ff5b3a99' : '#ff5b3a44' }, 15); c.restore()
    if (!j) this.zzz(c, x + 0.45, 0.95)
  }
  private oven(c: Ctx) {
    const T = this.t, j = on(this.log, 2, this.now), run = !!j && this.now < this.goal, x = SX[2], cam = this.cam, y1 = SY - 0.45, y2 = SY + 0.75, spa = this.look === 'spa'
    const puff = run && !this.calm ? Math.sin(T * 7) * 0.02 : 0, g = this.gulp[2] > 0 && !this.calm ? Math.sin(this.gulp[2] * 12) * 0.05 : 0, w = 0.88 + puff - g * 0.5, h = 1.72 + g
    box(c, cam, x - w, y1, x + w, y2, 0, h, spa ? { top: '#f0c48a', front: '#d9a05c', side: '#a86f34' } : { top: '#ffc0d8', front: '#ff8fb8', side: '#d65a8a' }, 0.1)
    const q = (u: number, z: number) => cam.p(x + u, y2, z), o = q(0, 0), s = o.f / 100, inner = !!j || this.at.some(a => a.key === 'on2')
    if (spa) { line(c, 2.5, '#b87d3f', () => { for (let z = 0.2; z < h; z += 0.25) { const a = q(-w, z), b = q(w, z); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y) } }) ; for (const u of [-0.4, 0, 0.4]) this.stand(c, x + u, y1 + 0.4, h, 1, () => ball(c, 0, 0, 14, 9, '#8b8799')) }
    // The window, which is also the mouth.
    const open = inner ? 1 : 0.62, ty = 1.02 * open + 0.16, a = q(-0.6, 0.16), b = q(0.6, 0.16), top = q(0, ty).y
    c.save(); c.beginPath(); c.roundRect(a.x, top, b.x - a.x, a.y - top, spa ? [40, 40, 6, 6] : [16, 16, 22, 22])
    c.fillStyle = spa ? (j ? '#ffcf8a' : '#7a4a22') : j ? '#ff9a3d' : '#5c1a3a'; c.fill(); c.lineWidth = 5; c.strokeStyle = spa ? '#8a5a2c' : '#b03a6a'; c.stroke(); c.clip()
    if (j) ball(c, o.x, a.y, (b.x - a.x) * 0.5, (a.y - top) * (0.55 + (run ? Math.sin(T * 9) * 0.05 : 0)), '#ffe08a')
    this.at.forEach((p, d) => { if (p.key === 'on2' && p.k > 0.6) this.food(c, d, true) })
    if (!spa) { if (!j) ball(c, o.x, a.y + 2, (b.x - a.x) * 0.3, 10, '#ff6b8b'); c.fillStyle = '#fff'; for (const k of [-1.5, -0.5, 0.5, 1.5]) { c.beginPath(); c.roundRect(o.x + k * 16 - 6, top - 3, 12, 11, 4); c.fill() } }
    c.restore()
    if (spa) return
    const f = q(0, 1.45); c.save(); c.translate(f.x, f.y); c.scale(s * 1.35, s * 1.35)
    const shut = !j && this.over === 'no'
    for (const k of [-1, 1]) { if (shut) line(c, 3.4, INK, () => { c.moveTo(k * 20 - 8, 0); c.quadraticCurveTo(k * 20, 6, k * 20 + 8, 0) }); else { ball(c, k * 20, 0, 9, 11, INK); ball(c, k * 20 - 2.5, -4, 3, 3.6, '#fff') } ball(c, k * 40, 10, 8, 5, j ? '#ff3f6b88' : '#ff3f6b33') }
    c.restore()
    if (!j) this.zzz(c, x + 0.45, 2)
  }
  /** How long until a station is free: a ring that empties, with the minutes in it. */
  private rings(c: Ctx) {
    for (const m of [0, 1, 2]) {
      const j = on(this.log, m, this.now)
      if (!j) continue
      const p = this.cam.p(SX[m] - (m === 2 ? 0.7 : 0.72), SY, m === 2 ? 2.15 : 1.75), k = (j.to - this.now) / (j.to - j.from)
      ball(c, p.x, p.y + 3, 19, 19, '#00000026'); ball(c, p.x, p.y, 19, 19, '#ffffff'); line(c, 5, '#e2d9ff', () => c.arc(p.x, p.y, 14.5, 0, 7)); line(c, 5, ['#2a9fd6', '#f07a2e', '#e0558a'][m], () => c.arc(p.x, p.y, 14.5, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2))
      c.font = "700 17px 'Fredoka', sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(String(Math.ceil(j.to - this.now - 1e-6)), p.x, p.y + 1); c.textAlign = 'start'; c.textBaseline = 'alphabetic'
    }
  }
  draw(c: Ctx, w: number, h: number) {
    const s = w / W, key = `${w}${this.look}${this.dark}`
    if (key !== this.backKey) { this.back = this.paintBack(w, h, s); this.backKey = key }
    c.drawImage(this.back!, 0, 0, w, h); c.save(); c.scale(s, s)
    this.wallClock(c); this.board(c); this.hob(c, false); this.oven(c)
    const free = this.at.map((_, d) => d).filter(d => !(this.at[d].key === 'on2' && this.at[d].k > 0.6)), back = (d: number) => this.at[d].key !== 'home'
    free.filter(back).forEach(d => this.food(c, d)); this.hob(c, true); this.blade(c); this.rings(c)
    free.filter(d => !back(d)).forEach(d => this.food(c, d))
    this.bits.draw(c, this.cam); this.bits.drawWords(c, this.cam, W, H); c.restore()
  }
}

function Stage({ show, board, look, label, onTap }: { show: RefObject<KitchenShow | null>; board: Board; look: Look; label: string; onTap: (d: number) => void }) {
  const cv = useShow(show), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  useEffect(() => { const s = show.current; if (s) { s.look = look; s.dark = dark; s.calm = calm } })
  return (
    <canvas ref={cv} role="img" aria-label={label} style={{ aspectRatio: `${W} / ${H}`, touchAction: 'manipulation' }}
      onPointerDown={e => { const r = e.currentTarget.getBoundingClientRect(); if ((e.clientY - r.top) / r.height > 0.6) onTap(clamp(Math.floor(((e.clientX - r.left) / r.width) * board.dishes.length), 0, board.dishes.length - 1)); else onTap(-1) }}
      className="mx-auto mt-2 block w-full max-w-[min(440px,54svh)] cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" />
  )
}

// ---------- the page ----------

type Phase = 'play' | 'cooking' | 'jam' | 'end' | 'cant' | 'pi'
interface End { t: number; stars: number }

/** One row a station: what it held and when. The chain that decided the finish stands out. */
function Strips({ b, log, look }: { b: Board; log: readonly Job[]; look: Look }) {
  const end = Math.max(...log.map(j => j.to)), wide = Math.max(end, b.time), chain = chainOf(log)
  return (
    <div className="relative mt-3 grid gap-1.5" role="img" aria-label="What each station did, minute by minute">
      {[0, 1, 2].map(m => (
        <div key={m} className="flex items-center gap-2">
          <span className="grid size-8 shrink-0 place-items-center rounded-xl text-deep" style={{ background: MCOL[m] }}><StIcon m={m} look={look} /></span>
          <div className="relative h-9 flex-1 rounded-xl bg-soft">
            {log.filter(j => j.m === m).map(j => {
              const [face, side] = PALETTE[FOOD[b.dishes[j.d]].tone], hot = chain.includes(j)
              return <motion.div key={j.d} initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: 1, opacity: hot ? 1 : 0.38 }} transition={{ delay: 0.15 + (j.from / wide) * 0.7, type: 'spring', stiffness: 420, damping: 30 }}
                className="absolute inset-y-0.5 grid origin-left place-items-center overflow-hidden rounded-lg" style={{ left: `${(j.from / wide) * 100}%`, width: `calc(${((j.to - j.from) / wide) * 100}% - 2px)`, background: face, boxShadow: hot ? `inset 0 -4px 0 ${side}, 0 0 0 2px var(--color-ink)` : 'none', zIndex: hot ? 1 : 0 }}>
                <span className="num text-sm font-bold text-deep">{j.to - j.from}</span></motion.div>
            })}
            <i className="absolute -inset-y-1 w-0.5 rounded bg-bad" style={{ left: `${(b.time / wide) * 100}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function Game({ b, look, way, onNext, hidePar }: { b: Board; look: Look; way: Way; onNext: () => void; hidePar: boolean }) {
  const show = useRef<KitchenShow | null>(null)
  if (!show.current) show.current = new KitchenShow(b) // eslint-disable-line react-hooks/refs
  const [log, setLog] = useState<Job[]>([]), [t, setT] = useState(0), [past, setPast] = useState<{ log: Job[]; t: number }[]>([])
  const [moving, setMoving] = useState(false), [phase, setPhase] = useState<Phase>('play'), [msg, setMsg] = useState(''), [end, setEnd] = useState<End | null>(null)
  const [wrong, setWrong] = useState(false), [cooks, setCooks] = useState(0), [shown, setShown] = useState(0)
  const [lines, setLines] = useState<number[][]>(() => [0, 1, 2].map(m => all(b).filter(d => stepsOf(b, d).includes(m))))
  /** A tap made while things still cook waits its turn, and hurries them along. */
  const waiting = useRef<number | null>(null)
  const names = NAMES[look], cant = b.par > b.time, over = phase === 'end' || phase === 'cant'

  useEffect(() => { let raf = 0; const f = () => { raf = requestAnimationFrame(f); setShown(Math.floor((show.current?.now ?? 0) + 1e-6)) }; raf = requestAnimationFrame(f); return () => cancelAnimationFrame(raf) }, [])

  const foot = useRef<HTMLDivElement>(null)
  useEffect(() => { if (over) foot.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [over])
  useImmersive(log.length > 0 && !over)
  const run = useCallback((l: Job[], to: number, from?: number) => { setLog(l); setT(to); setMoving(true); show.current!.go(l, to, from) }, [])
  const tap = (d: number) => {
    const s = show.current!
    if (phase === 'cooking' || phase === 'pi') { s.hurry = true; return }
    if (phase !== 'play') return
    if (moving) { s.hurry = true; if (d >= 0) waiting.current = d; return }
    if (d < 0 || way === 'plan') return
    const m = nextOf(b, log, d), name = FOOD[b.dishes[d]].name
    if (cooking(log, d, t)) { const j = cooking(log, d, t)!; setMsg(`${name}: ${j.to - t} more min at the ${names[j.m]}.`); return }
    if (m === undefined) { setMsg(`${name}: all done!`); return }
    const by = on(log, m, t)
    if (by) { s.nope(d); snd.no(); buzz(25); setMsg(`The ${names[m]} is busy for ${by.to - t} more min.`); return }
    const l = started(b, log, d, t)
    setPast(p => [...p, { log, t }]); setMsg(''); buzz(8); run(l, settle(b, l, t))
  }
  const wait = () => { const n = nextDone(log, t); if (moving || n === Infinity) return; setPast(p => [...p, { log, t }]); setMsg(''); run(log, settle(b, log, n)) }
  const undo = () => {
    const last = past.at(-1)
    if (!last || end || over || phase === 'pi') return
    waiting.current = null; setPast(past.slice(0, -1)); setMsg(''); setLog(last.log); setT(last.t); setMoving(false); snd.rewind()
    const s = show.current!; s.go(last.log, last.t, last.t)
  }
  const again = () => { const s = show.current!; s.fresh(); s.go([], 0, 0); setLog([]); setT(0); setPast([]); setMoving(false); setPhase('play'); setEnd(null); setMsg(''); snd.rewind() }
  const press = () => { const r = cook(b, lines); show.current!.fresh(); setCooks(c => c + 1); setMsg(''); setPhase('cooking'); run(r.log, r.t, 0) }
  const piWay = () => { const l = bestLog(b), s = show.current!; s.fresh(); setPhase('pi'); run(l, b.par, 0) }

  const rest = () => {
    setMoving(false)
    const s = show.current!
    if (phase === 'pi') { s.cheer('good'); setPhase('end'); return }
    if (phase === 'cooking' && !complete(b, log)) { s.stuck(); snd.jam(); buzz(90); setPhase('jam'); return }
    if (complete(b, log)) {
      const best = t === b.par && !cant, stars = Math.min(wrong ? 2 : 3, t > b.time ? 1 : best ? 3 : 2)
      setEnd({ t, stars }); s.cheer(t > b.time ? 'late' : best ? 'best' : 'good'); buzz(best ? 60 : 30)
      if (t > b.time) snd.late(); else snd.served(best)
      window.setTimeout(() => { if (best) blast(1.1); setPhase('end') }, 1200)
      return
    }
    const w = waiting.current
    waiting.current = null
    if (w !== null) tap(w)
  }
  const onTell = (e: Tell) => {
    if (e.k === 'chop') snd.chop()
    else if (e.k === 'on') snd.start(e.m)
    else if (e.k === 'off') { snd.ding(e.n); if (e.ready) { snd.ready(); buzz(15) } }
    else rest()
  }
  useEffect(() => { show.current!.tell = onTell })

  const claim = () => {
    if (cant) { setPhase('cant'); snd.served(true); return }
    setWrong(true); snd.no(); buzz(80); setMsg('It can be done! Look for a station that rests too much. Up to 2 stars now.')
  }
  const move = (m: number, i: number, by: number) => setLines(ls => ls.map((l, k) => { if (k !== m || l[i + by] === undefined) return l; const n = [...l]; [n[i], n[i + by]] = [n[i + by], n[i]]; snd.line(i + by); return n }))
  const live = phase === 'play', choice = live && way === 'go' && !moving && log.length > 0 && nextDone(log, t) < Infinity
  const top = [0, 1, 2].reduce((a, m) => (load(b, m) > load(b, a) ? m : a), 0)

  const say = phase === 'jam' ? `Stuck! Everyone waits for someone else. Change a line and cook again.`
    : phase === 'cooking' ? 'Tap the kitchen to hurry.' : phase === 'pi' ? `Pi's way: everything ready at ${oclock(b, b.par)}.`
      : msg || (way === 'plan' ? 'Put each line in order, then press Cook.' : !log.length ? 'Tap a dish to send it to its first station.' : moving ? 'Cooking…' : 'Who goes next?')

  return (
    <div>
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-1.5 text-center text-xs font-extrabold leading-tight text-muted shadow-[0_5px_0_var(--color-side)]">
        <span>Now<br /><b className={`num text-xl ${shown > b.time ? 'text-bad' : 'text-ink'}`}>{oclock(b, shown)}</b></span>
        <span>Dinner at<br /><b className="num text-xl text-ink">7:00</b></span>
        <span>Best time<br /><b className="num text-xl text-ink">{hidePar && !over && !wrong ? '?' : oclock(b, b.par)}</b></span>
      </div>
      <Stage show={show} board={b} look={look} onTap={tap} label={`A kitchen at ${oclock(b, shown)}. ${all(b).map(d => { const j = cooking(log, d, t); return `${FOOD[b.dishes[d]].name}: ${j ? `at the ${names[j.m]}` : nextOf(b, log, d) === undefined ? 'ready' : 'waiting'}` }).join(', ')}.`} />

      <div className="mx-auto mt-2.5 grid max-w-[min(440px,54svh)] gap-1.5" style={{ gridTemplateColumns: `repeat(${b.dishes.length}, 1fr)` }}>
        {b.dishes.map((k, d) => {
          const n = nextOf(b, log, d), ready = live && way === 'go' && !moving && canStart(b, log, d, t)
          return (
            <motion.button key={d} type="button" onClick={() => tap(d)} whileTap={way === 'go' && live ? { y: 3 } : undefined} disabled={!live || way === 'plan'}
              aria-label={`${FOOD[k].name}. ${stepsOf(b, d).map((m, i) => `${names[m]} ${b.mins[d][i]} minutes`).join(', then ')}. ${n === undefined ? 'All steps started' : `Next: ${names[n]}`}`}
              className="flex flex-col items-center gap-1 rounded-2xl bg-card px-1 pb-1.5 pt-1" style={{ boxShadow: `0 4px 0 ${ready ? '#138a66' : 'var(--color-side)'}`, outline: ready ? '3px solid #22c493' : 'none', outlineOffset: -3 }}>
              <span className="font-display text-sm font-bold leading-tight text-ink">{FOOD[k].name}</span>
              <span className="flex flex-wrap items-center justify-center gap-1">
                {stepsOf(b, d).map((m, i) => {
                  const j = log.filter(x => x.d === d)[i], done = !!j && j.to <= shown
                  return <span key={i} className="num flex items-center gap-0.5 rounded-lg px-1 py-0.5 text-base font-bold text-deep transition-opacity" style={{ background: MCOL[m], opacity: done ? 0.3 : 1, textDecoration: done ? 'line-through' : 'none' }}><StIcon m={m} look={look} size={17} />{b.mins[d][i]}</span>
                })}
              </span>
            </motion.button>
          )
        })}
      </div>

      {way === 'plan' && !over && phase !== 'pi' && (
        <div className="mx-auto mt-2.5 grid max-w-[min(440px,54svh)] gap-1.5">
          {[0, 1, 2].map(m => lines[m].length > 0 && (
            <div key={m} className="flex items-center gap-2 rounded-2xl p-1" style={{ background: MCOL[m] }}>
              <span className="grid w-9 shrink-0 place-items-center text-deep"><StIcon m={m} look={look} size={24} /></span>
              <Reorder.Group axis="x" values={lines[m]} onReorder={v => { if (phase === 'cooking') return; snd.line(1); setLines(ls => ls.map((l, k) => (k === m ? v : l))); if (phase === 'jam') again() }} className="flex flex-1 gap-1.5" aria-label={`Line for the ${names[m]}, first on the left`}>
                {lines[m].map((d, i) => (
                  <Reorder.Item key={d} value={d} drag={phase === 'cooking' ? false : 'x'} whileDrag={{ scale: 1.12, zIndex: 5 }} tabIndex={0} aria-label={`${FOOD[b.dishes[d]].name}, place ${i + 1}. Arrow keys move it.`}
                    onKeyDown={(e: KeyboardEvent) => { const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0; if (by && phase !== 'cooking') { e.preventDefault(); if (phase === 'jam') again(); move(m, i, by) } }}
                    className="flex h-12 max-w-24 flex-1 cursor-grab touch-none items-center justify-center rounded-xl bg-white" style={{ boxShadow: '0 3px 0 #00000026' }}>
                    <DishPic kind={b.dishes[d]} did={[false, false, false]} look={look} size={42} /></Reorder.Item>
                ))}
              </Reorder.Group>
            </div>
          ))}
        </div>
      )}

      {!over && <div className="mx-auto mt-2 flex min-h-14 max-w-[430px] items-center gap-2">
        <Mascot mood={phase === 'jam' ? 'oops' : end ? 'party' : msg ? 'think' : 'focus'} size={44} />
        <p className="flex-1 text-[15px] font-bold leading-snug" aria-live="polite">{say}</p>
        {way === 'go' && live && <Btn tone="white" depth={4} silent disabled={!past.length || !!end} onClick={undo} className="shrink-0 !px-4 !py-2 text-base">Undo</Btn>}
      </div>}
      {!over && (live || phase === 'jam') && <div className="mx-auto mt-1 grid max-w-[430px] grid-cols-2 gap-3">
        {way === 'go' ? <Btn tone="sun" onClick={wait} disabled={!choice} className={`!py-2.5 ${hidePar ? '' : 'col-span-2'}`}>Wait{choice ? ` ${settle(b, log, nextDone(log, t)) - t} min` : ''}</Btn>
          : <Btn tone="mint" onClick={press} className={`!py-2.5 ${hidePar ? '' : 'col-span-2'}`}>{cooks ? 'Cook again' : 'Cook!'}</Btn>}
        {hidePar && <CantBtn onClick={claim} disabled={wrong} className="!py-2.5" />}
      </div>}

      {phase === 'cant' && <Card className="mt-4 text-center">
        <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
        <p className="mt-1 font-semibold text-body">Count the {names[top]} alone:</p>
        <p className="num mt-1 text-2xl font-bold">{all(b).flatMap(d => stepsOf(b, d).flatMap((m, i) => (m === top ? [b.mins[d][i]] : []))).join(' + ')} = {load(b, top)} min</p>
        <p className="mt-1 font-semibold text-body">Dinner is in {b.time}. It takes one dish at a time, so no order helps.</p>
        <Btn onClick={onNext} className="mt-4 min-w-48">Next kitchen</Btn>
      </Card>}
      {phase === 'end' && end && <Card className="mt-4">
        <h2 className="text-center font-display text-2xl font-bold">{end.t > b.time ? 'Dinner was late' : end.t === b.par ? 'As fast as it gets!' : 'Dinner is served'}</h2>
        <p className="text-center font-semibold text-muted">Ready at {oclock(b, end.t)}{end.t > b.par && !cant ? `. It can be ready at ${oclock(b, b.par)}.` : '.'} {'★'.repeat(end.stars)}{'☆'.repeat(3 - end.stars)}{way === 'plan' ? ` · Cooked ${cooks}×` : ''}</p>
        <Strips b={b} log={log} look={look} />
        <p className="mt-3 font-semibold leading-snug text-body">{cant ? `Nobody could make it by 7:00. The ${names[top]} alone has ${load(b, top)} minutes of work, and there were ${b.time}.` : chainOf(log).every(j => j.m === top) && chainOf(log).length > 1
          ? `The ${names[top]} never stopped: ${load(b, top)} minutes of work, one dish at a time. Hurrying anything else would change nothing.`
          : `The outlined steps ran one straight after the other. That chain decided when dinner was ready. The faded steps had time to spare.`}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" onClick={again} className="!px-2 !py-2.5">{way === 'plan' ? 'Change plan' : 'Try again'}</Btn>
          {end.t > b.par && !cant ? <Btn tone="sun" onClick={piWay} className="!px-2 !py-2.5">See Pi's way</Btn> : null}
          <Btn onClick={onNext} className={`!px-2 !py-2.5 ${end.t > b.par && !cant ? 'col-span-2' : ''}`}>Next kitchen</Btn>
        </div>
      </Card>}
      <div ref={foot} className="h-24" />
    </div>
  )
}

export default function KitchenProto() {
  const [way, setWay] = useState<Way>('go'), [look, setLook] = useState<Look>('hungry'), [level, setLevel] = useState<Level>('Easy'), [n, setN] = useState(0)
  const b = useMemo(() => BOARDS[level][n % BOARDS[level].length], [level, n])
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Kitchen" sub="Three stations, one dish on each at a time. Get dinner ready early." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={way} onChange={setWay} options={[{ v: 'go', label: 'Cook as you go' }, { v: 'plan', label: 'Plan, then cook' }]} />
        <Segmented value={look} onChange={setLook} options={[{ v: 'hungry', label: 'Hungry kitchen' }, { v: 'spa', label: 'Food spa' }]} />
      </div>
      <LevelBar levels={LEVELS} level={level} onLevel={l => { setLevel(l); setN(0) }} info={<span>Kitchen {(n % BOARDS[level].length) + 1} of {BOARDS[level].length}</span>} newLabel="Next kitchen" onNew={() => setN(n + 1)} />
      <Game key={`${way}${level}${n}`} b={b} look={look} way={way} hidePar={level === 'Medium' || level === 'Hard'} onNext={() => setN(n + 1)} />
    </div>
  )
}
