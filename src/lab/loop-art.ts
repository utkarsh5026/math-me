import { ball, line, star, type Ctx } from '../components/chaserArt'
import { PALETTE } from '../components/ui'
import { K, S, type Rope } from './loop-rope'

/** Lab: drawing for Loop's rope, sweets, candies and gummy worms. Flat shapes on a canvas, in the board's own units (a square is 60). */
export type LookName = 'bag' | 'worm' | 'scoop'
export type Trio = readonly [string, string, string]
export const PINK: Trio = PALETTE.pink, LIME: Trio = PALETTE.lime
export const RAINBOW: Trio[] = [PALETTE.pink, PALETTE.orange, PALETTE.sun, PALETTE.mint, PALETTE.sky, PALETTE.violet]
export const R = 14
const TAU = Math.PI * 2

export interface Paper { dark: boolean; tray: string; trayTop: string; trayEdge: string; ink: string; cross: string; drop: Trio; sweet: Trio }
export const paper = (dark: boolean): Paper => dark
  ? { dark, tray: '#2a1838', trayTop: '#3b2450', trayEdge: '#150a1e', ink: '#f1ecff', cross: PALETTE.lilac[1], drop: ['#4a3a6a', '#1c1030', '#fff'], sweet: ['#3a2a58', '#1c1030', '#f1ecff'] }
  : { dark, tray: '#fff6fa', trayTop: '#ffffff', trayEdge: '#f0b6cd', ink: '#2a1f5c', cross: PALETTE.lilac[0], drop: ['#e6dbff', '#c4b2f2', '#fff'], sweet: ['#ffffff', '#e4d8fb', '#2a1f5c'] }

/** A lump running along the rope: beads in order, where its middle is (in beads), how fat, how long. */
export interface Lump { beads: Int32Array; at: number; fat: number; long: number }

/** All the rope at once: a dark underside, the rope, its twist and a shine. Sour beads are lime. */
export function drawRope(c: Ctx, r: Rope, look: LookName, lumps: readonly Lump[] = [], run = 0, runs?: Int8Array) {
  const worm = look === 'worm', w = worm ? 12 : 10
  /** Goes along every piece, bead by bead, as far as it has grown. */
  const each = (sour: boolean, dy: number) => {
    c.beginPath()
    for (let e = 0; e < r.E; e++) {
      if (!r.on[e]) continue
      const back = r.start[e] !== r.dotsOf(e)[0], g = r.grown[e] * K
      let pen = false
      for (let k = 0; k < K && k < g; k++) {
        const i = r.bead(e, back ? K - k : k), j = r.bead(e, back ? K - k - 1 : k + 1)
        if ((r.sour[i] + r.sour[j] > 1) !== sour) { pen = false; continue }
        if (!pen) { c.moveTo(r.x[i], r.y[i] + dy); pen = true }
        const q = Math.min(1, g - k)
        c.lineTo(r.x[i] + (r.x[j] - r.x[i]) * q, r.y[i] + (r.y[j] - r.y[i]) * q + dy)
      }
    }
    c.stroke()
  }
  c.lineCap = 'round'; c.lineJoin = 'round'
  const some = [r.sour.some(v => v <= 0.5), r.sour.some(v => v > 0.5)]
  for (const [dy, side] of [[3, 1], [0, 0]] as const) {
    c.lineWidth = w
    if (some[0]) { c.strokeStyle = PINK[side]; each(false, dy) }
    if (some[1]) { c.strokeStyle = LIME[side]; each(true, dy) }
    for (const l of lumps) for (let i = Math.ceil(l.at - l.long); i <= l.at + l.long; i++) {
      const n = l.beads.length, b = l.beads[((i % n) + n) % n], k = Math.cos(((i - l.at) / l.long) * (Math.PI / 2)) ** 2
      ball(c, r.x[b], r.y[b] + dy, w / 2 + l.fat * k, w / 2 + l.fat * k, (r.sour[b] > 0.5 ? LIME : PINK)[side])
    }
  }
  // The twist, sliding along with the slack. On a worm it's fat stripes.
  c.beginPath()
  for (let e = 0; e < r.E; e++) {
    if (!r.on[e]) continue
    const back = r.start[e] !== r.dotsOf(e)[0], n = worm ? 3 : 6, off = (r.slip[e] + run * (runs?.[e] ?? 0)) / S
    for (let q = 0; q < n; q++) {
      const t = (((q + 0.5) / n + off) % 1 + 1) % 1, k = Math.min(K - 1, Math.floor(t * K)), f = t * K - k
      if ((back ? 1 - t : t) > r.grown[e]) continue
      const i = r.bead(e, k), j = r.bead(e, k + 1), x = r.x[i] + (r.x[j] - r.x[i]) * f, y = r.y[i] + (r.y[j] - r.y[i]) * f, d = Math.hypot(r.x[j] - r.x[i], r.y[j] - r.y[i]) || 1, tx = (r.x[j] - r.x[i]) / d, ty = (r.y[j] - r.y[i]) / d, a = worm ? 3.6 : 3.4, b = worm ? 0 : 2
      c.moveTo(x - ty * a - tx * b, y + tx * a - ty * b); c.lineTo(x + ty * a + tx * b, y - tx * a + ty * b)
    }
  }
  c.strokeStyle = worm ? 'rgba(255,214,102,.85)' : 'rgba(255,255,255,.42)'; c.lineWidth = worm ? 5 : 2.6; c.stroke()
  c.save(); c.translate(0, -2); c.beginPath()
  for (let e = 0; e < r.E; e++) if (r.on[e] && r.grown[e] >= 1) for (let k = 0; k < K; k++) { const i = r.bead(e, k); if (k) c.lineTo(r.x[i], r.y[i]); else c.moveTo(r.x[i], r.y[i]) }
  c.setLineDash([5, 11]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 2; c.stroke(); c.restore()
}

/** A gumdrop: `q` squashes it (above 0 is flat), `rock` leans it. */
export function drawDrop(c: Ctx, x: number, y: number, col: Trio, q: number, rock = 0) {
  c.save(); c.translate(x, y + 5); c.rotate(rock); c.scale(1 + q, 1 - q)
  const dome = (dy: number) => { c.beginPath(); c.moveTo(-6, -1 + dy); c.quadraticCurveTo(-6, -11 + dy, 0, -11 + dy); c.quadraticCurveTo(6, -11 + dy, 6, -1 + dy); c.closePath(); c.fill() }
  c.fillStyle = col[1]; dome(2.5); c.fillStyle = col[0]; dome(0); ball(c, -2, -7.5, 1.3, 1.3, 'rgba(255,255,255,.85)'); c.restore()
}

export function drawCross(c: Ctx, x: number, y: number, k: number, col: string) {
  c.save(); c.translate(x, y); c.rotate((k - 1) * 1.6); c.scale(k, k); line(c, 4.5, col, () => { c.moveTo(-6, -6); c.lineTo(6, 6); c.moveTo(6, -6); c.lineTo(-6, 6) }); c.restore()
}

export type Face = 'calm' | 'glad' | 'wow' | 'grump' | 'puff' | 'bleh' | 'sleepy'
/** Two eyes and a mouth for a small round thing. `kind` gives each one its own: round eyes, wide ones, lashes, one big eye, glasses, freckles. */
export function drawFace(c: Ctx, f: Face, o: { kind: number; ink: string; lx: number; ly: number; shut: boolean; gap?: number; size?: number }) {
  const k = o.kind % 6, one = k === 3, s = (o.size ?? 1) * (k === 1 ? 1.18 : 1), g = (o.gap ?? 5.4) * (k === 1 ? 1.12 : 1), r = one ? 4.7 * s : 3.3 * s
  for (const d of one ? [0] : [-1, 1]) {
    const x = d * g
    if (f === 'glad' && !one) { line(c, 1.7 * s, o.ink, () => { c.moveTo(x - 2.6 * s, 0.6); c.quadraticCurveTo(x, -3.4 * s, x + 2.6 * s, 0.6) }); continue }
    if (o.shut || f === 'bleh') { line(c, 1.6 * s, o.ink, () => { if (f === 'bleh') { c.moveTo(x - 2.4 * s * (d || 1), -2.2); c.lineTo(x + 1.6 * s * (d || 1), 0); c.lineTo(x - 2.4 * s * (d || 1), 2.2) } else { c.moveTo(x - r * 0.8, 0.4); c.quadraticCurveTo(x, 1.8, x + r * 0.8, 0.4) } }); continue }
    ball(c, x, 0, r, r * (f === 'wow' ? 1.25 : 1.08), '#fff'); ball(c, x + o.lx * r * 0.42, o.ly * r * 0.45, r * 0.56, r * 0.6, '#2a1f5c'); ball(c, x + o.lx * r * 0.42 - r * 0.18, o.ly * r * 0.45 - r * 0.22, r * 0.17, r * 0.17, '#fff')
    if (f === 'grump') line(c, 1.7 * s, o.ink, () => { c.moveTo(x - 3 * s, -3.2 * s - (d < 0 ? 1.4 : -1.4)); c.lineTo(x + 3 * s, -3.2 * s + (d < 0 ? 1.4 : -1.4)) })
    if (k === 2) line(c, 1.1 * s, o.ink, () => { for (const a of [-0.7, 0, 0.7]) { c.moveTo(x + Math.sin(a) * r, -Math.cos(a) * r); c.lineTo(x + Math.sin(a) * r * 1.55, -Math.cos(a) * r * 1.55) } })
    if (k === 4) line(c, 1.1 * s, o.ink, () => c.ellipse(x, 0, r + 1.1, r + 1.1, 0, 0, TAU))
  }
  if (k === 4 && !one) line(c, 1.1 * s, o.ink, () => { c.moveTo(-g + r + 1, 0); c.lineTo(g - r - 1, 0) })
  if (k === 5) for (const d of [-1, 1]) for (const q of [0, 1]) ball(c, d * (g + 1.6 + q * 1.6), 4 + q * 1.4, 0.6, 0.6, o.ink)
  const y = (one ? 7 : 5.2) * s
  if (f === 'glad' || f === 'calm') { if (f === 'glad') { c.fillStyle = '#7a1838'; c.beginPath(); c.arc(0, y - 1.5, 3.3 * s, 0, Math.PI); c.closePath(); c.fill() } else line(c, 1.5 * s, o.ink, () => { c.moveTo(-2.7 * s, y - 0.8); c.quadraticCurveTo(0, y + 2.2, 2.7 * s, y - 0.8) }) }
  else if (f === 'wow') ball(c, 0, y + 1, 1.9 * s, 2.5 * s, '#7a1838')
  else if (f === 'sleepy') ball(c, 0, y + 0.6, 1.4 * s, 1.1 * s, '#7a1838')
  else if (f === 'puff') { for (const d of [-1, 1]) ball(c, d * 7 * s, y, 3.2 * s, 2.8 * s, 'rgba(255,90,120,.55)'); ball(c, 0, y, 1.3 * s, 1.3 * s, '#7a1838') }
  else if (f === 'bleh') { c.fillStyle = '#7a1838'; c.beginPath(); c.ellipse(0, y, 3.6 * s, 2.2 * s, 0, 0, TAU); c.fill(); ball(c, 0.6, y + 3, 2.1 * s, 3.4 * s, PALETTE.pink[0]) }
  else line(c, 1.7 * s, o.ink, () => { c.moveTo(-3 * s, y + 1.6); c.quadraticCurveTo(0, y - 1.4, 3 * s, y + 1.6) })
}

/** A number on a sweet. The number is as big as today: an unhappy or waiting sweet shows nothing else. */
export function drawSweet(c: Ctx, p: Paper, v: number, state: 'open' | 'met' | 'over', o: { puff: number; shut: boolean; lx: number; kind: number; dash: boolean }) {
  const [face, side, ink] = state === 'met' ? PALETTE.mint : state === 'over' ? PALETTE.coral : p.sweet, r = R * (1 + o.puff * 0.16)
  ball(c, 0, 3, r, r, side); ball(c, 0, 0, r, r, face)
  if (state === 'open' && o.dash) { c.setLineDash([3, 4]); line(c, 1.5, p.dark ? 'rgba(255,255,255,.14)' : 'rgba(255,143,184,.35)', () => c.ellipse(0, 0, R - 3.5, R - 3.5, 0, 0, TAU)); c.setLineDash([]) }
  const faced = state !== 'open' || o.puff > 0.05
  c.fillStyle = ink; c.font = `700 ${faced ? 15 : 18}px Fredoka, Nunito, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(v), 0, faced ? -3 : 0.8)
  if (!faced) return
  if (state === 'met') { for (const d of [-1, 1]) { if (o.shut) line(c, 1.3, ink, () => { c.moveTo(d * 7.6 - 1.7, 4.6); c.quadraticCurveTo(d * 7.6, 6.4, d * 7.6 + 1.7, 4.6) }); else ball(c, d * 7.6 + o.lx * 0.7, 4.4, 1.6, 1.9, ink) } line(c, 1.8, ink, () => { c.moveTo(-3.6, 6.4); c.quadraticCurveTo(0, 10.2, 3.6, 6.4) }) }
  else if (o.puff > 0.05) { for (const d of [-1, 1]) ball(c, d * 7.5, 6, 3.4 * o.puff, 3 * o.puff, 'rgba(120,200,60,.8)'); ball(c, 0, 7, 1.8, 1.8, '#5b7a1e') }
  else line(c, 1.8, ink, () => { c.moveTo(-4, 8.5); c.quadraticCurveTo(0, 4.5, 4, 8.5) })
}

/** A candy from the jar, awake: its colour, a pattern that shows through, and a face of its own. */
export function drawCandy(c: Ctx, col: Trio, kind: number, f: Face, o: { lx: number; ly: number; shut: boolean }) {
  ball(c, 0, 3, R, R, col[1]); ball(c, 0, 0, R, R, col[0])
  c.save(); c.globalAlpha *= 0.4
  if (kind % 4 === 0) line(c, 2.2, '#fff', () => c.ellipse(0, 0, 10.6, 10.6, 0, 0, TAU))
  else if (kind % 4 === 1) for (let i = 0; i < 7; i++) ball(c, Math.cos((i * TAU) / 7) * 10.6, Math.sin((i * TAU) / 7) * 10.6, 1.7, 1.7, '#fff')
  else if (kind % 4 === 2) line(c, 2.6, '#fff', () => { for (let i = 0; i < 4; i++) c.ellipse(0, 0, 10.6, 10.6, 0, i * 1.57, i * 1.57 + 0.8) })
  else { c.translate(-7.5, -7.5); star(c, 3.6, '#fff'); c.translate(15, 0); star(c, 3.6, '#fff') }
  c.restore()
  c.save(); c.translate(0, -1); drawFace(c, f, { kind, ink: '#3a1030', ...o }); c.restore()
}

/** A gummy worm's head: it looks out at you, so it never points along the board. */
export function drawHead(c: Ctx, f: Face, sour: number, o: { kind: number; lx: number; ly: number; shut: boolean; q: number }) {
  const col = sour > 0.5 ? LIME : PINK
  c.save(); c.scale(1 + o.q, 1 - o.q)
  ball(c, 0, 3, 12, 11.4, col[1]); ball(c, 0, 0, 12, 11.4, col[0]); ball(c, -4.4, -7.4, 3, 1.6, 'rgba(255,255,255,.6)')
  for (const d of [-1, 1]) ball(c, d * 8, 4, 2.2, 1.5, sour > 0.5 ? 'rgba(90,150,30,.5)' : 'rgba(214,60,110,.45)')
  c.translate(0, -1.6); drawFace(c, f, { kind: o.kind, ink: sour > 0.5 ? '#244a08' : '#5c0f30', lx: o.lx, ly: o.ly, shut: o.shut, gap: 4.6 }); c.restore()
}

/** The bow the drawstring ties itself into. `k` is how tied it is; `limp` lets it hang. */
export function drawBow(c: Ctx, k: number, limp: number, col: Trio) {
  for (const dy of [2.6, 0]) {
    const s = dy ? col[1] : col[0]
    for (const d of [-1, 1]) {
      c.save(); c.translate(0, dy); c.scale(d * k, k)
      line(c, 5, s, () => { c.moveTo(1, 2); c.quadraticCurveTo(6, 9, 9 - limp * 4, 17 + limp * 3) })
      c.rotate(limp * 1.1); c.fillStyle = s; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(7, -15, 21, -14, 19, -2); c.bezierCurveTo(19, 7, 8, 7, 0, 0); c.fill()
      if (!dy) { c.fillStyle = col[1]; c.globalAlpha *= 0.45; c.beginPath(); c.moveTo(4, -1.6); c.bezierCurveTo(9, -9, 16, -8, 15, -2.4); c.bezierCurveTo(14, 2, 8, 2, 4, -1.6); c.fill() }
      c.restore()
    }
  }
  ball(c, 0, 2, 5.6 * k, 5.6 * k, col[1]); ball(c, 0, 0, 5.6 * k, 5.6 * k, col[0]); ball(c, -1.6 * k, -2 * k, 1.5 * k, 1.2 * k, 'rgba(255,255,255,.7)')
}
export const heart = (c: Ctx, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(0, r * 0.9); c.bezierCurveTo(-r * 1.5, -r * 0.2, -r * 0.7, -r * 1.2, 0, -r * 0.4); c.bezierCurveTo(r * 0.7, -r * 1.2, r * 1.5, -r * 0.2, 0, r * 0.9); c.fill() }
