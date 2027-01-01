import { CAST, FACE, fmt, INK } from '../../components/DollarPieces'
import { clamp, ease, lerp } from '../../components/show/clock'
import type { Cam, P3 } from './villagePlace'
import { ROOF_ORDER, TAG, Village } from './villageShow'

/**
 * Today's villagers, each with a house of their own, drawn flat: a bright
 * meadow seen from straight above, where only the houses stand up. It needs no
 * 3D and nothing to download.
 */
const FLAT_CAM: Cam = { at: [0, 0, 0], pitch: 1.4, half: 2.86, aspect: 0.94, deep: 1 }
type C = CanvasRenderingContext2D
const paths = new Map<string, Path2D>(), path = (d: string) => { let p = paths.get(d); if (!p) paths.set(d, (p = new Path2D(d))); return p }
const hex = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const mix = (a: string, b: string, k: number) => { const q = hex(b); return `rgb(${hex(a).map((x, i) => Math.round(lerp(x, q[i], clamp(k, 0, 1)))).join()})` }
const sin = Math.sin, W = 0.78, WALL = 0.42, ROOF = 0.5

export class DrawnVillage extends Village {
  private u = 60; private w = 0; private h = 0
  constructor(edges: readonly (readonly [number, number])[], money: readonly number[]) { super(edges, money, FLAT_CAM) }
  /** Where a place is on the picture. Height goes straight up it. */
  private at2([x, y, z]: P3): [number, number] { return [this.w / 2 + x * this.u, this.h / 2 + (z + 0.06) * this.u - y * this.u] }
  override spot([x, y, z]: P3) { const k = 1 / this.cam.half / 2; return { x: 0.5 + x * k, y: 0.5 + (z + 0.06 - y) * k * this.cam.aspect } }
  override stand(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.33, 0, z + 0.34] }
  override coin(v: number, k: number): P3 { const [x, z] = this.at[v], q = k % 9; return [x + 0.06 + (q % 3) * 0.215, Math.floor(k / 9) * 0.05, z + 0.2 + Math.floor(q / 3) * 0.155] }
  override patch(v: number, k: number): P3 { const [x, z] = this.at[v], q = ROOF_ORDER[k % 9]; return [x + 0.12 + ((q % 3) - 1) * 0.19, WALL + ROOF - 0.1 - Math.floor(q / 3) * 0.14 - Math.floor(k / 9) * 0.03, z + 0.08] }
  override tag(v: number): P3 { const [x, z] = this.at[v]; return [x - 0.14, 0, z + 0.82] }
  override chimney(v: number): P3 { const [x, z] = this.at[v]; return [x + 0.36, WALL + ROOF + 0.14, z + 0.08] }
  override draw(c: C, w: number, h: number) {
    this.w = w; this.h = h; const room = this.sum ? ease(clamp(this.sum.t / 0.5, 0, 1)) : 0; this.u = (w / 2 / this.cam.half) * (1 - room * 0.06); const { u } = this, k = this.dusk, T = this.pi.calm ? 0 : this.t
    const day = (a: string, b: string, n: string) => (k < 0.5 ? mix(a, b, k * 2) : mix(b, n, k * 2 - 1))
    const grass = c.createLinearGradient(0, 0, 0, h); grass.addColorStop(0, day('#cdeeb0', '#d9b98c', '#8f5f6c')); grass.addColorStop(1, day('#b2e29a', '#c79f86', '#764a5e')); c.fillStyle = grass; c.fillRect(0, 0, w, h)
    c.save(); c.translate(-this.lean[0] * 3, -this.lean[1] * 3 - room * u * 0.4)
    c.fillStyle = day('#a3d98a', '#bd9379', '#6b4257'); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 1 + ((i * 37) % 10) * 0.22; const [x, y] = this.at2([Math.cos(a) * r, 0, sin(a) * r]); c.beginPath(); c.ellipse(x, y, u * 0.16, u * 0.05, 0, 0, 7); c.fill() }
    c.lineCap = 'round'
    for (const [wide, col] of [[0.4, day('#d9b980', '#b98a6a', '#8d6460')], [0.32, day('#fff0c9', '#f2d3a6', '#d3a58c')]] as const) { c.strokeStyle = col; c.lineWidth = wide * u; for (const [a, b] of this.edges) { c.beginPath(); c.moveTo(...this.at2([this.at[a][0], 0, this.at[a][1]])); c.lineTo(...this.at2([this.at[b][0], 0, this.at[b][1]])); c.stroke() } }
    this.at.forEach(([x, z], v) => {
      const [X, Y] = this.at2([x, 0, z]), q = this.homes[v]
      for (const [d, col] of [[0.05, day('#d9b980', '#b98a6a', '#8d6460')], [0, mix(day('#fff6dc', '#f5dcb8', '#d9ae96').replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, a, b, e) => `#${[a, b, e].map((s: string) => (+s).toString(16).padStart(2, '0')).join('')}`), CAST[v].col, 0.14)]] as const) { c.fillStyle = col; c.beginPath(); c.ellipse(X, Y + d * u, 0.72 * u, 0.66 * u, 0, 0, 7); c.fill() }
      if (this.nudge === v) { c.strokeStyle = '#ffb300'; c.lineWidth = 4; c.stroke() }
      if (q.lit > 0.05) { c.globalAlpha = q.lit * lerp(0.5, 0.75, k) + q.glow * 0.2; c.fillStyle = '#ffe08a'; c.beginPath(); const [dx, dy] = this.at2([x + 0.3, 0, z + 0.06]), s = 0.34 + q.door * 0.2; c.moveTo(dx - 0.08 * u, dy); c.lineTo(dx + 0.08 * u, dy); c.lineTo(dx + 0.26 * u, dy + s * u); c.lineTo(dx - 0.26 * u, dy + s * u); c.fill(); c.globalAlpha = 1 }
    })
    if (this.done && this.done.stars >= 2) this.edges.forEach(([a, b], i) => { for (let j = 0; j < 5; j++) { const q = clamp((this.done!.t - 0.3 - (i * 5 + j) * 0.03) * 5, 0, 1), f = (j + 1) / 6, [x, y] = this.at2([lerp(this.at[a][0], this.at[b][0], f), 0, lerp(this.at[a][1], this.at[b][1], f)]); c.fillStyle = ['#ffe07a', '#ff9db5', '#a9e8ff'][(i + j) % 3]; c.beginPath(); c.arc(x, y, u * 0.045 * q, 0, 7); c.fill() } })
    // Back to front, so whoever is nearer covers what is behind.
    const order = this.at.map((_, v) => v).sort((a, b) => this.at[a][1] - this.at[b][1]), things = [...order.map(v => ({ z: this.at[v][1] + 0.08, go: () => this.house(c, v, T) })), ...order.map(v => ({ z: this.folk[v].z, go: () => this.person(c, v, T) }))].sort((a, b) => a.z - b.z)
    for (const t of things) t.go()
    this.money(c)
    this.signs(c, w); c.restore()
  }
  private house(c: C, v: number, T: number) {
    const q = this.homes[v], [x, z] = this.at[v], { u } = this, { lit } = q, [X, Y] = this.at2([x + 0.1, 0, z + 0.08]), col = mix(mix(CAST[v].side, '#8b7f95', 0.6).replace(/rgb\((\d+),(\d+),(\d+)\)/, (_, a, b, e) => `#${[a, b, e].map((s: string) => (+s).toString(16).padStart(2, '0')).join('')}`), CAST[v].col, lit)
    // Smoke first, from behind the roof.
    if (lit > 0.3) { const [sx, sy] = this.at2(this.chimney(v)); for (let i = 0; i < 4; i++) { const k = this.pi.calm ? 0.2 + i * 0.2 : (T * 0.3 + i / 4 + v * 0.17) % 1; c.globalAlpha = Math.min(1, k * 6) * (1 - k) * 0.9 * lit; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(sx + sin(k * 5 + v) * 0.05 * u + k * 0.14 * u, sy - k * 0.55 * u, (0.05 + k * 0.09) * u, 0, 7); c.fill() } c.globalAlpha = 1 }
    c.save(); c.translate(X, Y); c.scale(u * (1 - q.dip * 0.5), u * (1 + q.dip)); const box = (a: number, b: number, e: number, f: number, r: number) => { c.beginPath(); c.roundRect(a, b, e, f, r) }
    c.fillStyle = mix('#8a6f78', CAST[v].side, lit); box(0.2, -WALL - ROOF - 0.1, 0.13, 0.3, 0.02); c.fill()
    c.fillStyle = mix('#cfc3cc', '#e8d3b0', lit); box(-W / 2, -WALL - 0.04, W, WALL + 0.08, 0.05); c.fill(); c.fillStyle = mix('#e2d9e0', '#fff8e8', lit); box(-W / 2, -WALL - 0.04, W, WALL + 0.04, 0.05); c.fill()
    const fire = mix('#5b4d66', '#ffcf4d', lit * (0.94 + sin(T * 8 + v) * 0.05))
    c.fillStyle = fire; box(-0.14, -0.33, 0.2, 0.2, 0.04); c.fill(); c.strokeStyle = mix('#8d8193', '#b98a5a', lit); c.lineWidth = 0.022; c.stroke(); c.beginPath(); c.moveTo(-0.04, -0.33); c.lineTo(-0.04, -0.13); c.moveTo(-0.14, -0.23); c.lineTo(0.06, -0.23); c.stroke()
    c.fillStyle = fire; box(0.12, -0.3, 0.18, 0.3, [0.09, 0.09, 0, 0] as never); c.fill(); c.fillStyle = mix('#6f6478', CAST[v].side, lit); box(0.12, -0.3, 0.18 * (1 - q.door * 0.78), 0.3, [0.09, 0.09 * (1 - q.door), 0, 0] as never); c.fill()
    const R = (lift: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.moveTo(-W / 2 - 0.1, -WALL + 0.06 + lift); c.lineTo(-W / 2 + 0.06, -WALL - ROOF + 0.02 + lift); c.quadraticCurveTo(0, -WALL - ROOF - 0.05 + lift, W / 2 - 0.06, -WALL - ROOF + 0.02 + lift); c.lineTo(W / 2 + 0.1, -WALL + 0.06 + lift); c.closePath(); c.fill() }
    R(0.035, mix('#6f6478', CAST[v].side, lit)); R(0, col)
    c.strokeStyle = '#00000018'; c.lineWidth = 0.02; for (const y of [0.17, 0.33]) { c.beginPath(); c.moveTo(-W / 2 + 0.02 - y * 0.25, -WALL - ROOF + y); c.lineTo(W / 2 - 0.02 + y * 0.25, -WALL - ROOF + y); c.stroke() }
    c.restore()
    if (!this.sum) q.patches.forEach((born, i) => { const a = this.pi.calm ? 9 : this.t - born, [px, py] = this.at2(this.patch(v, i)); this.cloth(c, px, py, (a < 0.16 ? lerp(2.1, 1, a / 0.16) : 1) * 0.15 * u, ((i * 37) % 7 - 3) * 0.03, '#fff3cf') })
  }
  private cloth(c: C, x: number, y: number, s: number, turn: number, col: string) { c.save(); c.translate(x, y); c.rotate(turn); c.fillStyle = col; c.beginPath(); c.roundRect(-s / 2, -s / 2, s, s, s * 0.2); c.fill(); c.strokeStyle = '#8a5638'; c.lineWidth = s * 0.1; c.setLineDash([s * 0.18, s * 0.14]); c.stroke(); c.restore() }
  private coin2(c: C, x: number, y: number, r: number, squeeze = 1, turn = 0) { c.save(); c.translate(x, y); c.rotate(turn); c.scale(1, squeeze); c.fillStyle = '#d99a00'; c.beginPath(); c.arc(0, r * 0.2, r, 0, 7); c.fill(); c.fillStyle = '#ffc83d'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.fillStyle = '#8a5a00'; c.font = `700 ${r * 1.35}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 0, r * 0.06); c.restore() }
  private money(c: C) {
    const { u } = this
    if (this.sum) { const s = this.sum; s.coins.forEach((_, k) => { const q = this.inSum(0, k); if (!q.gone) { const [x, y] = this.at2(q.p); this.coin2(c, x, y, 0.105 * u) } }); s.patches.forEach((_, k) => { const q = this.inSum(1, k); if (!q.gone) { const [x, y] = this.at2(q.p); this.cloth(c, x, y, (q.left ? 0.27 : 0.19) * u, 0, q.left ? '#ff9a90' : '#fff3cf') } }); return }
    this.homes.forEach((h, v) => h.coins.forEach((born, k) => { const a = this.pi.calm ? 9 : this.t - born, [x, y] = this.at2(this.coin(v, k)); this.coin2(c, x, y - (a < 0.25 ? sin((a / 0.25) * Math.PI) * 0.08 * u : 0), 0.098 * u) }))
    for (const r of this.rollers) if (r.left) { const q = this.way(r, clamp((this.t - r.at) / 0.42, 0, 1)), [x, y] = this.at2(q.p); this.coin2(c, x, y, 0.125 * u, 1, q.turn) }
    for (const q of this.loose) { const k = q.t / q.life, [x, y] = this.at2(q.at); c.globalAlpha = 1 - k * k; if (q.k === 'patch') this.cloth(c, x, y, 0.16 * u, q.t * 6, '#fff3cf'); else { c.fillStyle = q.k === 'dust' ? '#ffffffb0' : '#ffd75e'; c.beginPath(); c.arc(x, y, (q.k === 'dust' ? 0.05 + k * 0.08 : 0.04 * (1 - k)) * u, 0, 7); c.fill() } c.globalAlpha = 1 }
  }
  /** The villager of DollarPieces.tsx, stroke for stroke, on a canvas. */
  private person(c: C, v: number, T: number) {
    const f = this.folk[v], K = CAST[v], m = this.feels(v), [x, y] = this.at2([f.x, this.rise(v) + 0.27, f.z]), s = (this.u / 29) * FACE * 0.78, sad = m === 'worried' || m === 'cry', closed = m === 'rich' || m === 'free' || m === 'win', q = f.sq
    const fill = (d: string, col: string) => { c.fillStyle = col; c.fill(path(d)) }, line = (d: string) => { c.strokeStyle = INK; c.lineWidth = 0.95; c.stroke(path(d)) }, dot = (a: number, b: number, r: number, col: string, r2 = r) => { c.fillStyle = col; c.beginPath(); c.ellipse(a, b, r, r2, 0, 0, 7); c.fill() }
    c.save(); c.globalAlpha = 0.16; const [gx, gy] = this.at2([f.x, 0, f.z]); c.fillStyle = '#2a1f5c'; c.beginPath(); c.ellipse(gx, gy, 8 * s, 2.4 * s, 0, 0, 7); c.fill(); c.globalAlpha = this.rests === v ? 0.5 : 1
    c.translate(x, y); c.rotate(f.roll + f.yaw * 0.06); c.scale(s * (1 - q * 0.6), s * (1 + q)); c.lineCap = 'round'
    dot(0, 0.9, 8.6, K.side); const a = f.arms, wave = a > 0.5 ? sin(T * 15 + v) : 0; for (const k of [-1, 1]) dot(k * (8.2 + a * 1.6), lerp(3, -5, a) + wave * k, 2, K.col)
    dot(0, 0, 8.6, K.col); dot(-3.6, -3.6, 3, '#ffffff40'); if (K.hat !== 'glasses') this.hat(c, v, fill, dot)
    if (closed || m === 'got') for (const k of [-1, 1]) dot(k * 5, 1.6, 1.6, '#ff8fb8b0', 0.9)
    if (sad) { line('M-4.8 -3.7 L-2 -4.8'); line('M4.8 -3.7 L2 -4.8') }
    if (closed) { line('M-4.2 -1 Q-3 -2.6 -1.8 -1'); line('M1.8 -1 Q3 -2.6 4.2 -1') } else if (m === 'give' || m === 'yawn' || this.blinking(v)) { line('M-4.2 -2.1 Q-3 -0.7 -1.8 -2.1'); line('M1.8 -2.1 Q3 -0.7 4.2 -2.1') } else for (const e of [-3, 3]) { dot(e, -1.4, m === 'got' ? 2.3 : 1.9, '#fff'); dot(e + f.lx * 0.8 + f.yaw * 0.3, -1.4 - f.ly * 0.7, m === 'got' ? 1.15 : 1.05, INK) }
    if (closed) fill('M-3.4 1.6 Q0 6.2 3.4 1.6 Z', INK); else if (m === 'got' || m === 'yawn' || m === 'give') dot(0, 3.1, m === 'give' ? 1.1 : 1.6, INK, m === 'give' ? 0.9 : 1.9); else line(m === 'happy' ? 'M-3 2.2 Q0 5 3 2.2' : m === 'calm' ? 'M-2 2.9 Q0 3.9 2 2.9' : m === 'worried' ? 'M-2.6 3.6 q.85 -.9 1.7 0 t1.7 0 t1.7 0' : 'M-2.4 4.2 Q0 2 2.4 4.2')
    if (K.hat === 'glasses') this.hat(c, v, fill, dot)
    if (m === 'cry') { const k = this.pi.calm ? 0.3 : (T * 0.8 + v * 0.3) % 1; c.globalAlpha *= 1 - k; dot(3, 1 + k * 4.5, 0.7, '#6fd3ff', 1) }
    c.restore()
  }
  private hat(c: C, v: number, fill: (d: string, col: string) => void, dot: (a: number, b: number, r: number, col: string, r2?: number) => void) {
    const { hat, side } = CAST[v]
    // HatShape in DollarPieces.tsx, number for number.
    if (hat === 'bow') { c.save(); c.translate(-4.6, -7.4); c.rotate(-0.349); c.scale(1.25, 1.25); fill('M0 0 L-2.6 -1.6 L-2.6 1.6 Z M0 0 L2.6 -1.6 L2.6 1.6 Z', '#ff8fb8'); dot(0, 0, 0.8, '#d65a8a'); c.restore() }
    else if (hat === 'cap') { fill('M-6.4 -5.2 Q0 -11 6.4 -5.2 Z', side); fill('M3 -5.4 L9.4 -5 Q9.6 -4 8 -4.2 L3 -4.6Z', side) }
    else if (hat === 'beanie') { fill('M-6.6 -4.6 Q0 -12 6.6 -4.6 Z', side); c.fillStyle = '#ffffffd9'; c.beginPath(); c.roundRect(-6.8, -5.6, 13.6, 1.8, 0.9); c.fill(); dot(0, -9.6, 1.4, '#fff') }
    else if (hat === 'glasses') { c.strokeStyle = INK; c.lineWidth = 0.55; c.beginPath(); c.arc(-3, -1.4, 2.6, 0, 7); c.stroke(); c.beginPath(); c.arc(3, -1.4, 2.6, 0, 7); c.stroke(); c.stroke(path('M-0.4 -1.6 h0.8')) }
    else if (hat === 'flower') { for (let i = 0; i < 5; i++) dot(5.2 + Math.sin(i * 1.257) * 1.4, -6.2 - Math.cos(i * 1.257) * 1.4, 1.25, '#ffffff'); dot(5.2, -6.2, 1, '#ffc83d') }
    else if (hat === 'curl') { c.strokeStyle = side; c.lineWidth = 1.2; c.stroke(path('M-1 -8.4 q2.6 -2.4 3.4 0.2 q0.4 1.8 -1.4 1.6')) }
    else { fill('M-3.6 -13.4 h7.2 v5.6 h-7.2 z M-5.6 -8.2 h11.2 v1.4 h-11.2 z', INK); fill('M-3.6 -9.6 h7.2 v1 h-7.2 z', '#d64545') }
  }
  private signs(c: C, w: number) {
    const px = Math.max(12, w * 0.034), fade = this.done ? clamp(1 - (this.done.t - 0.5) * 2, 0, 1) : this.sum ? clamp(1 - this.sum.t * 2, 0, 1) : 1; if (fade <= 0) return
    c.globalAlpha = fade; c.textBaseline = 'middle'; c.textAlign = 'left'
    this.homes.forEach((q, v) => {
      const [X0, Y0] = this.at2(this.tag(v)), owes = q.m < 0, sum = this.figures ? fmt(q.m) : ''; c.font = `600 ${px * 0.86}px Fredoka, sans-serif`; const a = c.measureText(CAST[v].name).width; c.font = `700 ${px * 1.12}px Fredoka, sans-serif`; const b = sum ? c.measureText(sum).width + px * 0.34 : 0, W2 = a + b + px * 0.95, H = Math.max(17, w * TAG), X = clamp(X0 - W2 / 2, 3, w - W2 - 3), Y = Y0 - H / 2
      c.fillStyle = owes && sum ? '#ffe3e3' : '#ffffff'; c.beginPath(); c.roundRect(X, Y, W2, H, H / 2); c.fill(); c.fillStyle = owes && sum ? '#d64545' : '#2a1f5c'; c.font = `600 ${px * 0.86}px Fredoka, sans-serif`; c.fillText(CAST[v].name, X + px * 0.47, Y + H * 0.53); if (sum) { c.font = `700 ${px * 1.12}px Fredoka, sans-serif`; c.fillText(sum, X + px * 0.47 + a + px * 0.34, Y + H * 0.53) }
    })
    c.globalAlpha = 1
  }
}
