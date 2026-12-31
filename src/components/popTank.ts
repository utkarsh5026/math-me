import { ball, line, type Ctx } from './chaserArt'

/** The big tank in Pop: its water, floor, stone arch, coral and weed. What never moves is painted once; `live` is the little that sways. */
export interface Sea { top: string; mid: string; low: string; sand: string; sand2: string; far: string; near: string; weed: string; weed2: string; coral: readonly string[]; ray: string; chalk: string; stone: string }
/** Never a dark blue tank, in either theme: sunny green water by day, and lantern light by night. */
export const DAY: Sea = { top: '#f1fbd2', mid: '#b4ecc4', low: '#7fd6b8', sand: '#f6e3ae', sand2: '#d9bd7c', far: '#a2e3c2', near: '#58b897', weed: '#3fae7c', weed2: '#86c95e', coral: ['#ff8f9e', '#ffab66', '#b795f5'], ray: '#fffbe0', chalk: '#ffffff', stone: '#e3c48a' }
export const NIGHT: Sea = { top: '#50704a', mid: '#2f5a47', low: '#204539', sand: '#6f6242', sand2: '#4f4530', far: '#35614a', near: '#1d4335', weed: '#2b7a57', weed2: '#577f3a', coral: ['#a84f5e', '#a8693b', '#735aa8'], ray: '#fff0a8', chalk: '#e8ffe4', stone: '#8a7a56' }
/** The camera: how far it stands from the glass. */
export const D = 420
/** The height of its eye in a tank this high, and how big things are in it next to the game's own tank. */
export const horizon = (h: number) => h * 0.3826
export const sizeIn = (h: number) => (h - horizon(h)) / 284
const TAU = Math.PI * 2
const fill = (c: Ctx, col: string, go: () => void) => { c.fillStyle = col; c.beginPath(); go(); c.fill() }
/** A clump of coral: fat rounded branches, darker behind. */
function coral(c: Ctx, x: number, y: number, s: number, col: string, dark: string, kind: number) {
  c.save(); c.translate(x, y); c.scale(s, s)
  if (kind === 0) for (const [w, tone, dx] of [[13, dark, 0], [8, col, -1]] as const) line(c, w, tone, () => { c.moveTo(dx, 0); c.lineTo(dx, -26); c.moveTo(dx, -12); c.quadraticCurveTo(-17, -14, -18, -34); c.moveTo(dx, -16); c.quadraticCurveTo(16, -18, 17, -40); c.moveTo(dx, -26); c.quadraticCurveTo(-3, -40, 3, -52) })
  else if (kind === 1) { for (const [r, tone, dy] of [[20, dark, 0], [18, col, -2]] as const) { ball(c, -14, -10 + dy, r * 0.8, r * 0.75, tone); ball(c, 13, -9 + dy, r * 0.78, r * 0.7, tone); ball(c, 0, -20 + dy, r, r * 0.95, tone) } for (const [a, b] of [[-14, -14], [-4, -28], [8, -24], [15, -13], [0, -14]]) ball(c, a, b, 2.6, 2.2, dark) }
  else { for (const [r, tone] of [[1, dark], [0.86, col]] as const) fill(c, tone, () => { c.moveTo(0, 0); for (let i = 0; i <= 8; i++) { const a = -Math.PI * (0.1 + (i / 8) * 0.8), q = (38 + (i % 2) * 7) * r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q) } c.closePath() }); line(c, 1.8, dark, () => { for (let i = 0; i < 5; i++) { const a = -Math.PI * (0.2 + i * 0.15); c.moveTo(0, -2); c.lineTo(Math.cos(a) * 32, Math.sin(a) * 32) } }) }
  c.restore()
}
const rock = (c: Ctx, x: number, y: number, rx: number, ry: number, col: string, dark: string) => { c.save(); c.beginPath(); c.rect(x - rx * 2, y - ry * 3, rx * 4, ry * 3); c.clip(); ball(c, x, y, rx, ry, dark); ball(c, x - rx * 0.06, y - ry * 0.12, rx * 0.93, ry * 0.94, col); c.restore() }
const shell = (c: Ctx, x: number, y: number, r: number, col: string, dark: string) => { fill(c, col, () => { c.moveTo(x, y); c.arc(x, y - r * 0.2, r, Math.PI * 1.06, -Math.PI * 0.06); c.closePath() }); line(c, 1.1, dark, () => { for (let i = -2; i <= 2; i++) { c.moveTo(x, y); c.lineTo(x + i * r * 0.42, y - r * (1.12 - Math.abs(i) * 0.14)) } }) }

/** Everything that stands still, wide enough for any phone: the far wall, then a floor that really goes away from you. */
export function paintSea(c: Ctx, S: Sea, w: number, h: number) {
  const X = (k: number) => k * w, H0 = horizon(h), g = sizeIn(h)
  const sky = c.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, S.top); sky.addColorStop(0.5, S.mid); sky.addColorStop(1, S.low); c.fillStyle = sky; c.fillRect(0, 0, w, h)
  c.globalAlpha = 0.55; fill(c, S.far, () => { const y = H0 + 96 * g; c.moveTo(0, y); for (let i = 0; i <= 12; i++) c.lineTo(X(i / 12), y - (34 + Math.sin(i * 1.7) * 18 + (i % 3) * 9) * g); c.lineTo(w, y + 40 * g); c.lineTo(0, y + 40 * g); c.closePath() }); c.globalAlpha = 1
  const y0 = H0 + (h - H0) * (D / (D + 640)), s = c.createLinearGradient(0, y0, 0, h); s.addColorStop(0, S.low); s.addColorStop(0.25, S.sand2); s.addColorStop(1, S.sand); c.fillStyle = s; c.fillRect(0, y0, w, h - y0)
  c.globalAlpha = 0.5
  for (let z = 0; z < 620; z += 44) { const f = D / (D + z), y = H0 + (h - H0) * f; line(c, 3 * f, S.sand2, () => { for (let i = 0; i <= 20; i++) { const x = X(i / 20); c[i ? 'lineTo' : 'moveTo'](x, y + Math.sin(((x - w / 2) / f) * 0.034 + z) * 5 * f * g) } }) }
  c.globalAlpha = 1
}
function mix(a: string, b: string) { const p = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v * 0.55 + B[i] * 0.45 * 0.7).toString(16).padStart(2, '0')).join('') }

/** Things standing on the floor, each its own picture, so they slide against each other as you look round. x is from the middle, in pixels at the glass. */
export const PROPS: readonly { id: 'arch' | 'fan' | 'horn' | 'rocks' | 'brain'; x: number; z: number; w: number; h: number }[] = [
  { id: 'fan', x: -250, z: 520, w: 150, h: 130 }, { id: 'horn', x: 230, z: 470, w: 130, h: 150 }, { id: 'arch', x: 0, z: 250, w: 270, h: 190 }, { id: 'brain', x: -190, z: 120, w: 110, h: 90 }, { id: 'rocks', x: 200, z: 90, w: 130, h: 80 },
]
/** Paints one of them, standing on the bottom edge of its own picture. */
export function paintProp(c: Ctx, id: (typeof PROPS)[number]['id'], S: Sea, w: number, h: number) {
  const [a, b, d] = S.coral, k = (col: string) => mix(col, S.sand2), stone = S.stone, dark = mix(S.stone, S.near)
  if (id === 'arch') {
    // A stone arch grown over with coral. The shoal swims behind it and in front of it.
    const go = (r: number) => { c.moveTo(w * 0.13, h); c.bezierCurveTo(w * 0.1, h * (0.12 - r), w * 0.9, h * (0.12 - r), w * 0.87, h) }
    line(c, 40, dark, () => go(0)); line(c, 30, stone, () => { c.save(); c.translate(-3, -3); go(0); c.restore() })
    for (const [x, y, s, col, kind] of [[0.16, 0.62, 0.5, a, 0], [0.3, 0.3, 0.55, d, 1], [0.52, 0.2, 0.6, a, 2], [0.72, 0.3, 0.5, b, 0], [0.86, 0.66, 0.5, d, 1]] as const) coral(c, w * x, h * y, s, col, k(col), kind)
  } else if (id === 'fan') { coral(c, w * 0.5, h, 2.4, b, k(b), 2) } else if (id === 'horn') { coral(c, w * 0.5, h, 2.3, d, k(d), 0) }
  else if (id === 'brain') { rock(c, w * 0.5, h, w * 0.44, h * 0.5, stone, dark); coral(c, w * 0.42, h * 0.62, 0.9, a, k(a), 1); shell(c, w * 0.8, h - 3, 9, b, k(b)) }
  else { rock(c, w * 0.62, h, w * 0.34, h * 0.75, stone, dark); rock(c, w * 0.3, h, w * 0.26, h * 0.42, stone, dark); coral(c, w * 0.6, h * 0.36, 0.45, b, k(b), 0) }
}

/** Light falling in, swaying weed and tiny far bubbles. A far bubble is a plain dot: never a number, never anybody in it. */
export function live(c: Ctx, S: Sea, w: number, h: number, t: number, lean: number, push: number, night: boolean) {
  const H0 = horizon(h), g = sizeIn(h)
  c.fillStyle = S.ray
  for (let i = 0; i < 3; i++) { const x = w * (0.16 + i * 0.33) + Math.sin(t * 0.3 + i * 2) * 16 - lean * 14; c.globalAlpha = (night ? 0.07 : 0.2) + Math.sin(t * 0.5 + i) * 0.03; c.beginPath(); c.moveTo(x - 12, 0); c.lineTo(x + 16, 0); c.lineTo(x + 78, h); c.lineTo(x + 2, h); c.closePath(); c.fill() }
  c.globalAlpha = 1
  for (let i = 0; i < 7; i++) { const z = 430 - i * 6, f = D / (D + z), x = w / 2 + (i - 3) * 104 * f * 1.35 - lean * 60 * (1 - f), y = H0 + (h - H0) * f, tall = (66 + (i % 3) * 26) * g; line(c, 6 * Math.max(0.6, g), i % 2 ? S.weed : S.weed2, () => { c.moveTo(x, y); for (let k = 1; k <= 4; k++) c.lineTo(x + (Math.sin(t * 1.1 + k * 0.8 + i) * k * 2.6 + push * k * k * 2.2) * g, y - (tall * k) / 4) }) }
  const born = h - 130 * g
  c.strokeStyle = S.chalk; c.lineWidth = 1.2; c.globalAlpha = 0.45; c.beginPath()
  for (let i = 0; i < 9; i++) { const p = (t * (0.05 + (i % 3) * 0.014) + i * 0.137) % 1, r = (1.6 + (i % 3) * 1.1) * Math.min(1, (1 - p) * 4, p * 10), x = w * ((i * 0.293 + 0.07) % 1) + Math.sin(t + i) * 5 - lean * 10, y = born + 20 - p * (born + 10); c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU) }
  c.stroke()
  c.globalAlpha = 0.5; c.fillStyle = S.chalk; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= 14; i++) c.lineTo((i / 14) * w, 5 + Math.sin(i * 1.1 + t * 1.6) * 2.4); c.lineTo(w, 0); c.closePath(); c.fill(); c.globalAlpha = 1
}
