import { adjacency, tap } from '../lib/dollar'
import { clamp, ease, lerp } from './show/clock'
import type { BuddyShow } from './buddies/useBuddies'
import { CAST, fmt } from './DollarPieces'
import { plots, see, type Cam, type P3 } from './dollarPlace'

/**
 * The Dollar Game's village: what happens in it and when. The pop-up book
 * (dollarBook.ts) and the flat one (dollarDrawn.ts) only draw it. It is handed
 * the whole scene and works out what changed, so nothing can get out of step.
 * It is never told par, a best move or whether the board can be done, so
 * nobody in it can know.
 *
 * Nothing here needs a number: a dollar somebody has is a coin on the
 * doorstep, and a dollar they owe is a patch on the roof. At $0 or more the
 * house is lit and its chimney smokes.
 */
export type Tell = { k: 'leave' | 'land' | 'free' | 'broke' | 'light' | 'pair'; v: number; i: number; /** `land`: it paid for a patch. */ paid?: boolean } | { k: 'dusk' | 'dance' | 'sum' }
/** What the page knows now. `by` gave last, and `money` is what everybody has once those coins are in. */
export interface VillageScene {
  edges: readonly (readonly [number, number])[]; money: readonly number[]; taps: number; by: number | null
  /** Nobody is in debt, with this many stars, or it can't be done. */
  end: { stars: number } | 'cant' | null
  /** Ringed, and sitting out, as the hints say. */
  nudge?: number | null; rests?: number | null
  /** How many times somebody said "Can't be done" and was wrong: they all shake their heads. */
  no?: number
}
export type Face = 'rich' | 'happy' | 'calm' | 'worried' | 'cry' | 'give' | 'got' | 'free' | 'win' | 'yawn'
export const faceOf = (m: number): Face => (m <= -3 ? 'cry' : m < 0 ? 'worried' : m === 0 ? 'calm' : m >= 3 ? 'rich' : 'happy')
/** One who lives here. */
export interface Dweller { x: number; z: number; yaw: number; to: number; look: readonly [number, number]; lx: number; ly: number; hop: number; high: number; sq: number; sv: number; face: Face | null; until: number; arms: number; blink: number; roll: number }
/** One home. `lit` and `door` go from 0 to 1. Coins and patches are kept by when they arrived. */
export interface Home { m: number; coins: number[]; patches: number[]; lit: number; door: number; dip: number; dv: number; glow: number; /** When their money last changed. */ born: number }
/** A coin on its way from a to b. */
export interface Roller { a: number; b: number; i: number; at: number; left: boolean; from: P3 }
/** Something let go: a patch that came off, or a puff. */
export interface Loose { k: 'patch' | 'dust' | 'spark'; at: P3; v: P3; t: number; life: number; spin: number; who: number }

/** How tall a name tag is, as a share of the picture's width. */
export const TAG = 0.0483
export const ROLL_S = 0.42, GAP_S = 0.075
/** From the last coin in to dusk, and from dusk to the dance, in a village of `n`. */
export const BREATH_S = 0.26, danceAt = (n: number) => 0.45 + n * 0.11
/** How long it takes `many` coins to get next door. */
export const rollMs = (many: number) => (ROLL_S + Math.max(0, many - 1) * GAP_S) * 1000
/** The order places on a roof fill up in: the two that a villager's hat can hide come last. */
export const ROOF_ORDER = [0, 1, 2, 4, 5, 7, 8, 3, 6]
/** Moves on towards `b`, the quicker the bigger `k` is. */
const near = (a: number, b: number, k: number, dt: number) => lerp(a, b, 1 - Math.exp(-k * dt))
const sin = Math.sin, PI = Math.PI, same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x, i) => x === b[i])
export abstract class Village implements BuddyShow {
  dark = false; pi = { calm: false }; t = 0
  n = 0; adj: number[][] = []; at: readonly (readonly [number, number])[] = []
  homes: Home[] = []; folk: Dweller[] = []; rollers: Roller[] = []; loose: Loose[] = []
  /** How far the day has gone: 0 afternoon, 0.5 evening, 1 night with every light on. */
  dusk = 0
  /** Since everybody was out of debt, and how well that was done. */
  done: { t: number; stars: number } | null = null
  /** Adding everybody up: coins and patches meet, and what is left over stays. */
  sum: { t: number; coins: P3[]; patches: P3[]; paired: number } | null = null
  nudge: number | null = null; rests: number | null = null
  /** Where the player looks from: a tilted phone or a mouse, from -1 to 1. */
  tilt: { x: number; y: number } | null = null; lean = [0, 0]
  tell: (e: Tell) => void = () => {}
  private still = 0; private seed = 7; private next = 2; private told = 0
  /** Dusk waits for the last coin: how many stars, and how long ago that landed. */
  private due: { stars: number; t: number } | null = null
  /** When they began to shake their heads. */
  private shook = -9
  edges: readonly (readonly [number, number])[] = []
  private s: VillageScene
  constructor(s: VillageScene, readonly cam: Cam) { this.s = { ...s, end: null, no: s.no }; this.seat(s); if (s.end || s.nudge != null || s.rests != null) this.play(s) }
  /** A new village. */
  private seat({ edges, money }: VillageScene) {
    this.edges = edges; this.n = money.length; this.adj = adjacency(this.n, edges); this.at = plots(this.n, this.cam); this.homes = []; this.turned.clear()
    this.folk = money.map((_, v) => { const [x, , z] = this.stand(v); return { x, z, yaw: 0, to: 0, look: [0, 0], lx: 0, ly: 0, hop: 9, high: 0, sq: 0, sv: 0, face: null, until: 0, arms: 0, blink: this.t + 1 + v * 0.7, roll: 0 } })
    this.set(money, true)
  }
  /** What the page knows now: works out what happened, and lets it happen. */
  play(s: VillageScene) {
    const was = this.s; this.s = s; this.nudge = s.nudge ?? null; this.rests = s.rests ?? null; this.still = 0
    if (s.edges !== was.edges && !(s.edges.length === was.edges.length && s.edges.every((e, i) => same(e, was.edges[i])))) this.seat(s)
    else if (s.taps === was.taps + 1 && s.by !== null && !was.end && same(tap(was.money, this.adj, s.by), s.money)) this.give(s.by)
    else if (!same(s.money, was.money) || s.taps !== was.taps || (was.end && !s.end)) this.set(s.money)
    if ((s.no ?? 0) > (was.no ?? 0)) this.shook = this.t
    if (s.end && !was.end) { if (s.end === 'cant') { this.set(s.money); this.proof() } else this.due = { stars: s.end.stars, t: 0 } }
  }
  /** Puts everybody's money straight, with nothing in the air (a new board, an undo, a restart). */
  private set(money: readonly number[], first = false) {
    this.rollers = []; this.due = null; this.done = null; this.sum = null; this.still = 0
    money.forEach((m, v) => { const h = this.homes[v], coins = Array.from({ length: Math.max(0, m) }, (_, i) => h?.coins[i] ?? -9), patches = Array.from({ length: Math.max(0, -m) }, (_, i) => h?.patches[i] ?? -9); this.homes[v] = { m, coins, patches, lit: first ? +(m >= 0) : h.lit, door: first ? 0 : h.door, dip: 0, dv: 0, glow: h?.glow ?? 0, born: h?.born ?? -9 } })
    this.folk.forEach((f, v) => { f.face = null; const [x, , z] = this.stand(v); f.x = x; f.z = z; f.to = 0 })
  }
  get resting() { return this.pi.calm && this.still > 1.2 && !this.rollers.length }
  get quiet() { return this.still > 3 && !this.done && !this.sum }
  get busy() { return this.rollers.length > 0 }
  private dice() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647 }

  // ---------- places (the book and the flat one may move them) ----------
  /** Where somebody stands, where coin k lies and where patch k is sewn. */
  stand(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.42, 0.035, z + 0.44] }
  coin(v: number, k: number): P3 { const [x, z] = this.at[v], layer = Math.floor(k / 9), q = k % 9; return [x + 0.02 + (q % 3) * 0.225, 0.066 + layer * 0.06, z + 0.2 + Math.floor(q / 3) * 0.18] }
  patch(v: number, _k: number): P3 { const [x, z] = this.at[v]; return [x, 0.6, z] }
  /** Where the name goes: clear of the last row of coins. */
  tag(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.2, 0.03, z + 0.9] }
  chimney(v: number): P3 { const [x, z] = this.at[v]; return [x, 0.9, z - 0.3] }
  /** Where coin i of a roller is after k of its way (0 to 1). It hops off the pile, rolls down the path and hops onto the next. */
  way(r: Roller, k: number): { p: P3; yaw: number; turn: number; flat: number } {
    const [ax, az] = this.at[r.a], [bx, bz] = this.at[r.b], dx = bx - ax, dz = bz - az, long = Math.hypot(dx, dz), ux = dx / long, uz = dz / long, edge = 0.6, owes = -this.homes[r.b].m, to = owes > 0 ? this.patch(r.b, owes - 1) : this.coin(r.b, -owes), rad = 0.13
    const A: P3 = [ax + ux * edge, rad, az + uz * edge], B: P3 = [bx - ux * edge, rad, bz - uz * edge], yaw = Math.atan2(ux, uz)
    const hop = (a: P3, b: P3, q: number, up: number): P3 => [lerp(a[0], b[0], q), lerp(a[1], b[1], q) + sin(q * PI) * up, lerp(a[2], b[2], q)]
    if (k < 0.24) return { p: hop(r.from, A, k / 0.24, 0.22), yaw, turn: k * 9, flat: 0 }
    if (k > 0.78) { const q = (k - 0.78) / 0.22; return { p: hop(B, to, q, 0.3), yaw, turn: 12 + q * 5, flat: ease(q) } }
    const q = (k - 0.24) / 0.54; return { p: hop(A, B, q, 0), yaw, turn: (q * (long - edge * 2)) / rad, flat: 0 }
  }

  /** Where a place is on the picture, from 0 to 1 across and down, when nobody tilts anything. */
  spot(p: P3): { x: number; y: number } { return see(this.cam, p) }
  /** Over somebody's head, for a speech bubble. */
  head(v: number) { const [x, y, z] = this.stand(v); return this.spot([x, y + 0.98, z]) }
  /** Where a finger finds somebody's house and the one who lives there. */
  door(v: number) { const [x, z] = this.at[v]; return this.spot([x, 0.28, z + 0.14]) }

  // ---------- what happens ----------
  /** Somebody gives a dollar down every path. */
  private give(v: number) {
    this.still = 0; const calm = this.pi.calm, f = this.folk[v]
    f.face = 'give'; f.until = this.t + 0.5; this.hop(v, 0, 0.55)
    this.adj[v].forEach((b, i) => {
      if (calm) { this.leave(v, i); this.land(b, i); return }
      this.rollers.push({ a: v, b, i, at: this.t + i * GAP_S, left: false, from: [0, 0, 0] })
    })
    // Everybody next door watches it come.
    for (const b of this.adj[v]) this.face(b, v, 1.1)
  }
  private leave(v: number, i: number): P3 {
    const h = this.homes[v], was = h.m, from = was > 0 ? this.coin(v, was - 1) : this.patch(v, -was)
    h.m--; h.born = this.t; if (was > 0) h.coins.pop(); else h.patches.push(this.t)
    h.dv -= 2.6; this.folk[v].sv -= 2.2
    this.tell({ k: 'leave', v, i })
    if (was === 0) { this.tell({ k: 'broke', v, i }); this.puffs(this.chimney(v), 3, 0.3) }
    return from
  }
  private land(v: number, i: number) {
    const h = this.homes[v], was = h.m, f = this.folk[v]
    h.m++; h.born = this.t
    if (was < 0) { const p = this.patch(v, h.patches.length - 1); h.patches.pop(); if (!this.pi.calm) this.loose.push({ k: 'patch', at: p, v: [0.5 + this.dice() * 0.5, 1.5, 0.5], t: 0, life: 0.9, spin: this.dice() * 6, who: v }) } else h.coins.push(this.t)
    f.sv += 1.6; this.tell({ k: 'land', v, i, paid: was < 0 })
    if (was === -1) {
      f.face = 'free'; f.until = this.t + 1.3; this.hop(v, 0, 1.25); h.glow = 1; this.tell({ k: 'free', v, i })
      // The neighbours turn to look, and are glad with them.
      this.adj[v].forEach((b, j) => { this.face(b, v, 1.4); if (this.homes[b].m >= 0) this.hop(b, 0.16 + j * 0.06, 0.35) })
      for (let j = 0; j < 7; j++) { const a = (j / 7) * PI * 2, [x, , z] = this.stand(v); this.spark([x + 0.3, 0.3, z - 0.1], [Math.cos(a) * 1.1, 1.4, sin(a) * 0.9], v) }
    } else if (!f.face || f.until < this.t) { f.face = 'got'; f.until = this.t + 0.5 }
  }
  private spark(at: P3, v: P3, who: number) { if (!this.pi.calm) this.loose.push({ k: 'spark', at, v, t: 0, life: 0.6, spin: 0, who }) }
  private puffs(at: P3, many: number, wide: number) { if (!this.pi.calm) for (let i = 0; i < many; i++) this.loose.push({ k: 'dust', at, v: [(this.dice() - 0.5) * wide * 3, 0.5 + this.dice() * 0.4, (this.dice() - 0.5) * wide], t: 0, life: 0.6, spin: 0, who: 0 }) }
  /** Somebody jumps, `wait` seconds from now. */
  hop(v: number, wait = 0, high = 0.6) { const f = this.folk[v]; f.hop = -wait; f.high = high }
  /** Somebody turns to look at somebody else. */
  face(v: number, at: number, secs: number) { const f = this.folk[v], dx = this.at[at][0] - this.at[v][0], dz = this.at[at][1] - this.at[v][1], a = Math.atan2(dx, dz); f.to = clamp(a, -1.15, 1.15); f.look = [clamp(dx * 0.6, -1, 1), clamp(-dz * 0.5, -1, 1)]; f.blink = Math.max(f.blink, this.t + 0.3); this.turned.set(v, this.t + secs) }
  private turned = new Map<number, number>()
  /** Nobody is in debt. Stars say how big the evening gets. */
  private finish(stars: number) { this.done = { t: 0, stars }; this.still = 0; this.told = 0; for (const f of this.folk) { f.to = 0; f.look = [0, 0] } }
  /** It can't be done: everybody's coins and patches go into one sum. */
  private proof() {
    const coins: P3[] = [], patches: P3[] = []
    this.homes.forEach((h, v) => { h.coins.forEach((_, k) => coins.push(this.coin(v, k))); h.patches.forEach((_, k) => patches.push(this.patch(v, k))) })
    this.sum = { t: 0, coins, patches, paired: 0 }; this.still = 0
  }
  get sumReady() { return !this.sum || this.sum.paired >= Math.min(this.sum.coins.length, this.sum.patches.length) }
  /** A place in the sum, on the ground in front of the village: coins above, patches below. */
  sumSpot(row: number, k: number): P3 { const many = Math.max(this.sum?.coins.length ?? 1, this.sum?.patches.length ?? 1), gap = Math.min(0.27, 4.9 / many); return [(k - (many - 1) / 2) * gap, 0.17, this.cam.deep * 2 + 1.05 + row * 0.34] }

  // ---------- time ----------
  update(dt: number) {
    const d = Math.min(dt, 1 / 20), calm = this.pi.calm, steps = Math.max(1, Math.ceil(d * 60))
    this.still += dt
    for (let s = 0; s < steps; s++) this.step(d / steps, calm)
    const L = calm || !this.tilt ? [0, 0] : [this.tilt.x, this.tilt.y]; this.lean = this.lean.map((x, i) => near(x, L[i], 8, dt))
  }
  private step(dt: number, calm: boolean) {
    this.t += dt; const { t, sum } = this
    for (const r of this.rollers) { if (!r.left && t >= r.at) { r.left = true; r.from = this.leave(r.a, r.i) } }
    for (const r of this.rollers.filter(q => t >= q.at + ROLL_S)) { this.rollers = this.rollers.filter(q => q !== r); this.land(r.b, r.i) }
    if (this.due && !this.busy && ((this.due.t += dt) > BREATH_S || calm)) { const { stars } = this.due; this.due = null; this.finish(stars) }
    for (const q of this.loose) { q.t += dt; q.at = [q.at[0] + q.v[0] * dt, q.at[1] + q.v[1] * dt, q.at[2] + q.v[2] * dt]; q.v = [q.v[0], q.v[1] - (q.k === 'dust' ? 0 : q.k === 'patch' ? 2.4 : 5) * dt, q.v[2]] }
    this.loose = this.loose.filter(q => q.t < q.life)
    const { done } = this, base = this.dark ? 0.52 : 0, to = done ? 1 : sum ? Math.max(base, 0.3) : base
    this.dusk = calm ? to : near(this.dusk, to, done ? 1.9 : 3, dt)
    if (done) this.ending(dt)
    if (sum) {
      const was = sum.t, pairs = Math.min(sum.coins.length, sum.patches.length), start = 0.75, each = Math.min(0.14, 1.6 / Math.max(1, pairs)); sum.t += dt
      const now = calm ? pairs : clamp(Math.floor((sum.t - start) / each), 0, pairs)
      for (let k = sum.paired; k < now; k++) { this.tell({ k: 'pair', v: 0, i: k }); const [x, y, z] = this.sumSpot(0, k); this.puffs([x, y, z + 0.13], 2, 0.2) }
      if (now > sum.paired || (!was && !pairs)) { sum.paired = now; if (now >= pairs) this.tell({ k: 'sum' }) }
    }
    this.homes.forEach(h => {
      const on = h.m >= 0 ? 1 : 0
      h.lit = calm ? on : near(h.lit, on, on ? 9 : 14, dt); h.glow = Math.max(0, h.glow - dt * 0.7)
      h.door = calm ? (done ? 1 : 0) : near(h.door, done && done.t > 0.3 ? 1 : h.glow > 0.15 ? 1 : 0, 8, dt)
      h.dv += (-h.dip * 420 - h.dv * 16) * dt; h.dip = calm ? 0 : clamp(h.dip + h.dv * dt, -0.16, 0.12)
    })
    this.idle(); const no = t - this.shook
    this.folk.forEach((f, v) => {
      if (f.face && t > f.until && !done) f.face = null
      if (!done && (this.turned.get(v) ?? 0) < t) { f.to = 0; f.look = [0, 0] }
      if (no < 0.75 && !done) { f.to = sin(no * 17) * 0.6; f.look = [f.to, 0] }
      f.hop += dt; f.sv += (-f.sq * 380 - f.sv * 15) * dt; f.sq = calm ? 0 : clamp(f.sq + f.sv * dt, -0.22, 0.2)
      const k = calm ? 999 : 1; f.yaw = near(f.yaw, f.to, 11 * k, dt); f.lx = near(f.lx, f.look[0], 16 * k, dt); f.ly = near(f.ly, f.look[1], 16 * k, dt)
      f.arms = near(f.arms, f.face === 'free' || f.face === 'win' ? 1 : f.face === 'got' ? 0.55 : f.face === 'give' ? 0.3 : 0, 14 * k, dt); f.roll = near(f.roll, 0, 5 * k, dt)
      if (t > f.blink + 0.13) f.blink = t + 1.6 + this.dice() * 3.4
    })
  }
  /** How high somebody is now. */
  rise(v: number) { const f = this.folk[v], s = f.hop; if (this.pi.calm || s < 0 || !f.high) return 0; const long = 0.2 + f.high * 0.2; return s < long ? sin((s / long) * PI) * f.high * 0.42 : 0 }
  blinking(v: number) { return this.folk[v].blink < this.t && !this.pi.calm }
  feels(v: number): Face { const f = this.folk[v]; return f.face ?? faceOf(this.homes[v].m) }
  /**
   * Left alone they keep busy: a glance, a yawn, a stretch, a hop. Who and what
   * comes from a dice of its own and from their own money, never from the puzzle.
   */
  private idle() {
    if (this.pi.calm || this.done || this.sum || this.t < this.next || this.busy) return
    this.next = this.t + 0.9 + this.dice() * 1.8
    const v = Math.floor(this.dice() * this.n), f = this.folk[v], x = this.dice(); if (f.face) return
    if (x < 0.45) this.face(v, this.adj[v][Math.floor(this.dice() * this.adj[v].length)], 1)
    else if (x < 0.62) { f.face = 'yawn'; f.until = this.t + 1.1 }
    else if (x < 0.8 && this.homes[v].m >= 0) this.hop(v, 0, 0.35)
    else { f.roll = (this.dice() - 0.5) * 0.6; f.sv += 1.2 }
  }
  /** Dusk falls, the lights come on house by house, and everybody comes out to dance. */
  private ending(dt: number) {
    const e = this.done!, was = e.t, calm = this.pi.calm; e.t += dt; const { t } = e
    if (!was) this.tell({ k: 'dusk' })
    for (; this.told < this.n && t > 0.25 + this.told * 0.11; this.told++) { const v = this.told; this.homes[v].glow = 1; this.hop(v, 0, 0.8); this.folk[v].face = 'win'; this.folk[v].until = 1e9; this.tell({ k: 'light', v, i: v }) }
    const go = danceAt(this.n); if (was < go && t >= go) this.tell({ k: 'dance' })
    this.folk.forEach((f, v) => {
      if (t < go || calm) return
      const beat = (t - go) * 2.4 + (e.stars === 3 ? (v % 2) * 0.5 : v * 0.37), [hx, , hz] = this.stand(v)
      f.hop = (beat % 1) * 0.36; f.high = e.stars === 3 ? 0.75 : 0.5; f.roll = sin(beat * PI) * 0.16
      if (e.stars < 3 || v === 0) { f.to = e.stars === 3 ? (t - go) * 3.2 : sin(beat * PI * 0.5) * 0.5; if (v === 0 && e.stars === 3) f.yaw = f.to; return }
      // A perfect evening: they join hands in a ring round the middle house.
      const q = ease(clamp((t - go) / 0.9, 0, 1)), a = -PI / 2 + ((v - 1) / (this.n - 1)) * PI * 2 + Math.max(0, t - go - 0.5) * 0.75, r = 1.12, x = this.at[0][0] + Math.cos(a) * r, z = this.at[0][1] + 0.06 + sin(a) * r * this.cam.deep
      f.x = lerp(hx, x, q); f.z = lerp(hz, z, q); f.to = clamp(-Math.cos(a) * 0.55, -0.7, 0.7); f.look = [-Math.cos(a) * 0.5, 0]
    })
    // With a perfect finish the sky fills too.
    if (e.stars === 3 && !calm && t > go && Math.floor(was * 7) !== Math.floor(t * 7)) { const a = this.dice() * PI * 2; this.spark([Math.cos(a) * 1.9, 0.9, sin(a) * 1.9], [0, 1.8, 0], Math.floor(this.dice() * 7)) }
  }
  /** Where a coin or a patch of the sum is now. */
  inSum(row: 0 | 1, k: number): { p: P3; gone: boolean; left: boolean } {
    const s = this.sum!, from = (row ? s.patches : s.coins)[k], to = this.sumSpot(row, k), q = this.pi.calm ? 1 : ease(clamp((s.t - 0.02 * k) / 0.45, 0, 1)), pairs = Math.min(s.coins.length, s.patches.length)
    const meet = k < pairs && s.paired > k ? 1 : 0
    return { p: [lerp(from[0], to[0], q), lerp(from[1], to[1], q) + sin(q * PI) * 0.9, lerp(from[2], to[2], q)], gone: !!meet, left: k >= pairs && s.paired >= pairs }
  }
  abstract draw(c: CanvasRenderingContext2D, w: number, h: number): void
  /** Who lives here and how much they have, flat over the picture so it is always sharp. It pops when a dollar comes or goes. `see` is where a place is, in the canvas's own pixels. */
  protected signs(c: CanvasRenderingContext2D, w: number, h: number, ink: { card: string; text: string; owe: string; oweCard: string }, see: (p: P3) => readonly [number, number]) {
    const px = Math.max(12, w * 0.034), H = Math.max(17, w * TAG), fade = this.done ? clamp(1 - (this.done.t - 0.5) * 2, 0, 1) : this.sum ? clamp(1 - this.sum.t * 2, 0, 1) : 1; if (fade <= 0) return
    c.save(); c.textBaseline = 'middle'; c.textAlign = 'left'; c.globalAlpha = fade
    this.homes.forEach((q, v) => {
      const at = see(this.tag(v)), owes = q.m < 0, name = CAST[v].name, sum = fmt(q.m), small = `600 ${px * 0.86}px Fredoka, sans-serif`, big = `700 ${px * 1.12}px Fredoka, sans-serif`, a0 = this.t - q.born, pop = this.pi.calm || a0 > 0.25 ? 1 : 1.2 - 0.2 * (a0 / 0.25)
      c.font = small; const a = c.measureText(name).width; c.font = big; const b = c.measureText(sum).width + px * 0.34, W = a + b + px * 0.95, X = clamp(at[0] - W / 2, 3, w - W - 3), Y = Math.min(at[1] - H / 2, h - H - 3)
      c.save(); c.translate(X + W / 2, Y + H / 2); c.scale(pop, pop); c.translate(-W / 2, -H / 2)
      c.fillStyle = owes ? ink.oweCard : ink.card; c.beginPath(); c.roundRect(0, 0, W, H, H / 2); c.fill()
      if (this.nudge === v) { c.strokeStyle = '#ffb300'; c.lineWidth = 3; c.stroke() }
      c.fillStyle = owes ? ink.owe : ink.text; c.font = small; c.fillText(name, px * 0.47, H * 0.53); c.font = big; c.fillText(sum, px * 0.47 + a + px * 0.34, H * 0.53); c.restore()
    })
    c.restore()
  }
}
