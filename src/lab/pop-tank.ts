import { ball, line, type Ctx } from '../components/chaserArt'
import { BORN, D, HORIZON, type Look } from './pop-show'

/** The water, sand and plants of Pop's three tanks. What never moves is painted once; `live` is the little that sways. */
export interface Sea { top: string; mid: string; low: string; sand: string; sand2: string; far: string; near: string; weed: string; weed2: string; coral: readonly string[]; ray: string; chalk: string; stone: string }
/** Never a dark blue tank, in either theme: warm shallow water by day, lantern-lit green or plum by night. */
export const SEAS: Record<Look, { day: Sea; night: Sea }> = {
  lagoon: {
    day: { top: '#d9fbf2', mid: '#a6ece0', low: '#83dccf', sand: '#ffe9bd', sand2: '#f3cf8e', far: '#90dfd3', near: '#6fcbbd', weed: '#4fc08e', weed2: '#86d977', coral: ['#ff9bb5', '#ffb27a', '#c9a7ff'], ray: '#ffffff', chalk: '#ffffff', stone: '#e0c58f' },
    night: { top: '#2f6b62', mid: '#235650', low: '#1c4742', sand: '#6b5a4c', sand2: '#524237', far: '#28605a', near: '#1f4f49', weed: '#2f8a68', weed2: '#4b8f4f', coral: ['#a8536e', '#a8653f', '#7259a8'], ray: '#ffe9a8', chalk: '#d8fff2', stone: '#7d6a55' },
  },
  puffers: {
    day: { top: '#fff1dc', mid: '#ffdccb', low: '#ffc6c4', sand: '#e9cdf5', sand2: '#cfa9e4', far: '#ffcdbd', near: '#f9b3b3', weed: '#ff9fb8', weed2: '#ffb98a', coral: ['#ff8fae', '#ffa76b', '#a88be8'], ray: '#ffffff', chalk: '#ffffff', stone: '#d9b4e8' },
    night: { top: '#6b4257', mid: '#57344d', low: '#472a45', sand: '#5d4478', sand2: '#46325e', far: '#623b52', near: '#553049', weed: '#a04f74', weed2: '#a4623f', coral: ['#a04a6c', '#a86440', '#6d54a4'], ray: '#ffd9a0', chalk: '#ffe9f2', stone: '#6d5488' },
  },
  deep: {
    day: { top: '#f1fbd2', mid: '#b4ecc4', low: '#7fd6b8', sand: '#f6e3ae', sand2: '#d9bd7c', far: '#a2e3c2', near: '#58b897', weed: '#3fae7c', weed2: '#86c95e', coral: ['#ff8f9e', '#ffab66', '#b795f5'], ray: '#fffbe0', chalk: '#ffffff', stone: '#e3c48a' },
    night: { top: '#50704a', mid: '#2f5a47', low: '#204539', sand: '#6f6242', sand2: '#4f4530', far: '#35614a', near: '#1d4335', weed: '#2b7a57', weed2: '#577f3a', coral: ['#a84f5e', '#a8693b', '#735aa8'], ray: '#fff0a8', chalk: '#e8ffe4', stone: '#8a7a56' },
  },
}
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

/** Everything that stands still, wide enough for any phone. */
export function paintSea(c: Ctx, look: Look, S: Sea, w: number, h: number) {
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, S.top); g.addColorStop(0.5, S.mid); g.addColorStop(1, S.low); c.fillStyle = g; c.fillRect(0, 0, w, h)
  const X = (k: number) => k * w
  if (look === 'deep') {
    // The far wall, then a floor that really goes away from you.
    c.globalAlpha = 0.55; fill(c, S.far, () => { const y = HORIZON + 96; c.moveTo(0, y); for (let i = 0; i <= 12; i++) c.lineTo(X(i / 12), y - 34 - Math.sin(i * 1.7) * 18 - (i % 3) * 9); c.lineTo(w, y + 40); c.lineTo(0, y + 40); c.closePath() }); c.globalAlpha = 1
    const y0 = HORIZON + (h - HORIZON) * (D / (D + 640)), s = c.createLinearGradient(0, y0, 0, h); s.addColorStop(0, S.low); s.addColorStop(0.25, S.sand2); s.addColorStop(1, S.sand); c.fillStyle = s; c.fillRect(0, y0, w, h - y0)
    c.globalAlpha = 0.5
    for (let z = 0; z < 620; z += 44) { const f = D / (D + z), y = HORIZON + (h - HORIZON) * f; line(c, 3 * f, S.sand2, () => { for (let i = 0; i <= 20; i++) { const x = X(i / 20), q = y + Math.sin((x - w / 2) / f * 0.034 + z) * 5 * f; c[i ? 'lineTo' : 'moveTo'](x, q) } }) }
    c.globalAlpha = 1; return
  }
  c.globalAlpha = 0.6
  for (const [y, col, a] of [[h - 188, S.far, 26], [h - 142, S.near, 20]] as const) fill(c, col, () => { c.moveTo(0, h); for (let i = 0; i <= 16; i++) { const x = X(i / 16); c.lineTo(x, y + Math.sin(i * 0.9 + a) * a + Math.sin(i * 2.1) * a * 0.3) } c.lineTo(w, h); c.closePath() })
  c.globalAlpha = 1
  const [a, b, d] = S.coral, k = (col: string) => mix(col, S.sand2)
  coral(c, X(0.06), h - 78, 0.95, a, k(a), 0); coral(c, X(0.95), h - 80, 1.05, b, k(b), 2); coral(c, X(0.83), h - 72, 0.6, d, k(d), 1); coral(c, X(0.17), h - 74, 0.55, d, k(d), 2)
  if (look === 'lagoon') {
    fill(c, S.sand2, () => { c.moveTo(0, h - 84); c.quadraticCurveTo(w * 0.25, h - 100, w * 0.5, h - 84); c.quadraticCurveTo(w * 0.78, h - 68, w, h - 88); c.lineTo(w, h); c.lineTo(0, h); c.closePath() })
    fill(c, S.sand, () => { c.moveTo(0, h - 78); c.quadraticCurveTo(w * 0.25, h - 94, w * 0.5, h - 78); c.quadraticCurveTo(w * 0.78, h - 62, w, h - 82); c.lineTo(w, h); c.lineTo(0, h); c.closePath() })
    c.globalAlpha = 0.6; for (let i = 0; i < 4; i++) line(c, 2.4, S.sand2, () => { const y = h - 58 + i * 15; c.moveTo(X(0.04 + i * 0.05), y); c.quadraticCurveTo(X(0.2), y - 7, X(0.36), y); c.moveTo(X(0.62), y + 4); c.quadraticCurveTo(X(0.8), y - 4, X(0.97 - i * 0.03), y + 4) }); c.globalAlpha = 1
    shell(c, X(0.1), h - 24, 10, a, k(a)); shell(c, X(0.93), h - 34, 8, b, k(b))
  } else {
    // A shelf for everyone who has been let down to sit on.
    fill(c, S.sand2, () => { c.moveTo(0, h - 98); c.quadraticCurveTo(w * 0.5, h - 80, w, h - 98); c.lineTo(w, h); c.lineTo(0, h); c.closePath() })
    fill(c, S.sand, () => { c.moveTo(0, h - 91); c.quadraticCurveTo(w * 0.5, h - 73, w, h - 91); c.lineTo(w, h); c.lineTo(0, h); c.closePath() })
    c.globalAlpha = 0.7; for (let i = 0; i < 26; i++) ball(c, X(((i * 0.381) % 1)), h - 62 + ((i * 17) % 56), 3 + (i % 3), 2 + (i % 2), S.sand2); c.globalAlpha = 1
  }
}
function mix(a: string, b: string) { const p = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v * 0.55 + B[i] * 0.45 * 0.7).toString(16).padStart(2, '0')).join('') }

/** Things standing on the deep tank's floor, each its own picture, so they slide against each other as you look round. x is from the middle, in pixels at the glass. */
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
export function live(c: Ctx, look: Look, S: Sea, w: number, h: number, t: number, lean: number, push: number, night: boolean) {
  c.fillStyle = S.ray
  for (let i = 0; i < 3; i++) { const x = w * (0.16 + i * 0.33) + Math.sin(t * 0.3 + i * 2) * 16 - lean * 14, a = (night ? 0.07 : 0.2) + Math.sin(t * 0.5 + i) * 0.03; c.globalAlpha = a; c.beginPath(); c.moveTo(x - 12, 0); c.lineTo(x + 16, 0); c.lineTo(x + 78, h); c.lineTo(x + 2, h); c.closePath(); c.fill() }
  c.globalAlpha = 1
  const weed = (x: number, y: number, tall: number, wide: number, col: string, i: number) => line(c, wide, col, () => { c.moveTo(x, y); for (let k = 1; k <= 4; k++) c.lineTo(x + Math.sin(t * 1.1 + k * 0.8 + i) * k * 2.6 + push * k * k * 2.2, y - (tall * k) / 4) })
  if (look === 'deep') for (let i = 0; i < 7; i++) { const z = 430 - i * 6, f = D / (D + z), x = w / 2 + (i - 3) * 104 * f * 1.35 - lean * 60 * (1 - f); weed(x, HORIZON + (h - HORIZON) * f, 66 + (i % 3) * 26, 6, i % 2 ? S.weed : S.weed2, i) }
  else { const y = h - (look === 'lagoon' ? 74 : 82); for (const [i, k] of [0.02, 0.12, 0.24, 0.76, 0.88, 0.98].entries()) weed(w * k, y, (look === 'lagoon' ? 74 : 46) + (i % 3) * 20, look === 'lagoon' ? 6 : 8, i % 2 ? S.weed : S.weed2, i); if (look === 'puffers') for (const [i, k] of [0.02, 0.12, 0.24, 0.76, 0.88, 0.98].entries()) ball(c, w * k + Math.sin(t * 1.1 + 3.2 + i) * 10.4 + push * 35, y - 46 - (i % 3) * 20, 6, 6, S.coral[i % 3]) }
  c.strokeStyle = S.chalk; c.lineWidth = 1.2
  for (let i = 0; i < 9; i++) { const p = (t * (0.05 + (i % 3) * 0.014) + i * 0.137) % 1, r = 1.6 + (i % 3) * 1.1; c.globalAlpha = Math.min(1, (1 - p) * 3, p * 8) * 0.55; c.beginPath(); c.arc(w * ((i * 0.293 + 0.07) % 1) + Math.sin(t + i) * 5 - lean * 10, BORN + 20 - p * (BORN + 10), r, 0, TAU); c.stroke() }
  c.globalAlpha = 0.5; c.fillStyle = S.chalk; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i <= 14; i++) c.lineTo((i / 14) * w, 5 + Math.sin(i * 1.1 + t * 1.6) * 2.4); c.lineTo(w, 0); c.closePath(); c.fill(); c.globalAlpha = 1
}
