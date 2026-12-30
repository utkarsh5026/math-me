import { ball, line, type Ctx } from '../components/chaserArt'
import { clamp, lerp } from '../components/show/clock'
import { seeded } from '../lib/rng'

/**
 * Glow's night boards, the paintings: three nights, and what the lights hang
 * in front of. Everything is painted twice, once by moonlight and once by
 * lamplight, and glow-show.ts lets the second one through wherever a lamp is
 * awake. So a lamp doesn't lay yellow over the picture, it shows what is there.
 *
 * The board is the square from (0, 0) to (360, 360). At the end the camera
 * pulls back and the rest of the painting turns out to be a place.
 */
export const SIZE = 360
const TAU = Math.PI * 2
export type Look = 'lanterns' | 'windows' | 'pond'
export type NightId = 'dusk' | 'wood' | 'blue'
export const PLACES = ['roofs', 'wood', 'harbour'] as const
export type Place = (typeof PLACES)[number]
/** What the place is called, once it has been seen. The pond is seen from above, so it has places of its own. */
export const PLACE_NAMES: Record<Look, Record<Place, string>> = {
  lanterns: { roofs: 'over the rooftops', wood: 'in the wood', harbour: 'between the masts' },
  windows: { roofs: 'in the old town', wood: 'in a hollow tree', harbour: 'on a ship in the harbour' },
  pond: { roofs: 'in a garden', wood: 'in a clearing in the wood', harbour: 'on a sleeping turtle' },
}

export const mix = (a: string, b: string, k: number) => {
  const p = (s: string, i: number) => parseInt(s.slice(i, i + 2), 16), q = clamp(k, 0, 1)
  return `rgb(${[1, 3, 5].map(i => Math.round(lerp(p(a, i), p(b, i), q))).join(',')})`
}

export interface Night {
  name: string
  /** Sky from top to bottom. */ sky: [string, string]
  /** Three steps from far away to near. */ far: string; mid: string; near: string
  /** What moonlight does to an edge, and to a wall or a cloud. */ pale: string; wall: string; wallDark: string
  /** Water and leaves. */ water: [string, string]; leaf: string; leafDark: string
  /** A sleeping lamp, and its darker side. */ sleep: string; sleepSide: string
  cap: readonly string[]
}
export const NIGHTS: Record<NightId, Night> = {
  dusk: { name: 'Dusk', sky: ['#5a3a6e', '#c4748a'], far: '#91577c', mid: '#6b3f66', near: '#452a4b', pale: '#f3c3cf', wall: '#96607f', wallDark: '#7d4b6c', water: ['#8a5a86', '#6a4270'], leaf: '#6f9a92', leafDark: '#4c6f74', sleep: '#d9a9c4', sleepSide: '#9c6689', cap: ['#ff8fa8', '#8fd8c8', '#ffd28a', '#b9a2f0', '#8ec5ee'] },
  wood: { name: 'Woods', sky: ['#1f5148', '#6ba17c'], far: '#4a8168', mid: '#2f6352', near: '#1b4238', pale: '#cdeccb', wall: '#5c8a70', wallDark: '#477259', water: ['#3d7f74', '#2a6159'], leaf: '#4f8f5e', leafDark: '#35694a', sleep: '#b5d8bd', sleepSide: '#6b9c7f', cap: ['#ff9d8a', '#ffd28a', '#9fd6f0', '#e8a9d4', '#f4f0d8'] },
  blue: { name: 'Blue, as today', sky: ['#2e2768', '#1d1846'], far: '#3f3785', mid: '#2f2870', near: '#17123c', pale: '#cfc8ff', wall: '#4a4292', wallDark: '#3b3480', water: ['#322b78', '#231d5a'], leaf: '#3f5f8a', leafDark: '#2d4570', sleep: '#8f86d6', sleepSide: '#5b52a6', cap: ['#ff8fa8', '#8fd8c8', '#ffd28a', '#b9a2f0', '#8ec5ee'] },
}
/** The same things by lamplight. */
const LAMPLIT: Night = { name: '', sky: ['#ffc874', '#ffb765'], far: '#fff0cf', mid: '#ffdca0', near: '#d98b45', pale: '#fffbe9', wall: '#ffd08a', wallDark: '#e9a75c', water: ['#cfe59a', '#86cf9c'], leaf: '#8ed069', leafDark: '#4f9a4a', sleep: '#ffe9b8', sleepSide: '#e0a95a', cap: [] }

const poly = (c: Ctx, col: string, ...p: number[]) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill() }
const box = (c: Ctx, col: string, x: number, y: number, w: number, h: number, r = 0) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

// ---------- what is right behind the board ----------

/** A heap of cloud: round lumps with a lighter top and a shaded belly. */
function cloud(c: Ctx, x: number, y: number, r: number, face: string, belly: string, top: string, seed: number) {
  const d = seeded(seed), lumps = Array.from({ length: 6 }, (_, i) => ({ x: x + (i - 2.5) * r * 0.62, y: y - Math.sin((i + 0.7) / 6 * Math.PI) * r * (0.35 + d() * 0.4), r: r * (0.52 + d() * 0.28) }))
  for (const [col, dy, k] of [[belly, r * 0.2, 1.02], [face, 0, 1], [top, -r * 0.16, 0.74]] as const) for (const l of lumps) ball(c, l.x - (k < 1 ? l.r * 0.12 : 0), l.y + dy, l.r * k, l.r * k * 0.88, col)
}
function clouds(c: Ctx, P: Night, lit: boolean) {
  const heaps: [number, number, number, number][] = [[52, 52, 38, 3], [212, 34, 30, 5], [330, 96, 40, 7], [126, 138, 42, 11], [262, 184, 46, 13], [30, 214, 40, 17], [156, 262, 44, 19], [322, 292, 42, 23], [64, 336, 38, 29], [232, 350, 40, 31]]
  for (const [x, y, r, s] of heaps) lit ? cloud(c, x, y, r, P.far, P.mid, P.pale, s) : cloud(c, x, y, r, mix(P.far, P.sky[1], 0.35), mix(P.far, P.mid, 0.35), mix(P.far, P.pale, 0.16), s)
}
const boards = (c: Ctx, P: Night, x0: number, y0: number, x1: number, y1: number, look: 'brick' | 'bark' | 'plank') => {
  const d = seeded(41)
  c.fillStyle = P.wall; c.fillRect(x0, y0, x1 - x0, y1 - y0)
  if (look === 'brick') {
    for (let r = 0, y = y0; y < y1; r++, y += 15) for (let x = x0 - (r % 2) * 17; x < x1; x += 34) { const k = d(); if (k < 0.55) box(c, k < 0.18 ? P.wallDark : mixed(P.wall, P.wallDark, 0.3 + k * 0.6), x + 1.5, y + 1.5, 31, 12, 3); if (k > 0.86) box(c, mixed(P.wall, P.pale, 0.3), x + 1.5, y + 1.5, 31, 12, 3) }
  } else if (look === 'plank') {
    for (let y = y0; y < y1; y += 24) { c.fillStyle = mixed(P.wall, P.wallDark, d() * 0.6); c.fillRect(x0, y, x1 - x0, 24); c.fillStyle = P.wallDark; c.fillRect(x0, y + 22, x1 - x0, 2.4); for (let k = 0; k < 6; k++) ball(c, x0 + d() * (x1 - x0), y + 11, 1.6, 1.6, P.wallDark) }
  } else {
    for (let k = 0; k < 90; k++) { const x = x0 + d() * (x1 - x0), y = y0 + d() * (y1 - y0), h = 26 + d() * 60; line(c, 2 + d() * 3, d() < 0.6 ? P.wallDark : mixed(P.wall, P.pale, 0.2), () => { c.moveTo(x, y); c.bezierCurveTo(x + 7, y + h * 0.3, x - 7, y + h * 0.6, x + 3, y + h) }) }
  }
}
/** `mix`, for colours that may already be mixed. */
const mixed = (a: string, b: string, k: number) => (a[0] === '#' && b[0] === '#' ? mix(a, b, k) : a)
const skinOf = { roofs: 'brick', wood: 'bark', harbour: 'plank' } as const

function bed(c: Ctx, P: Night, x0: number, y0: number, x1: number, y1: number) {
  const g = c.createRadialGradient(180, 180, 40, 180, 180, 300); g.addColorStop(0, P.water[0]); g.addColorStop(1, P.water[1])
  c.fillStyle = g; c.fillRect(x0, y0, x1 - x0, y1 - y0)
  const d = seeded(77)
  for (let k = 0; k < 120; k++) { const x = x0 + d() * (x1 - x0), y = y0 + d() * (y1 - y0), r = 3 + d() * 8, a = d() * 3; c.save(); c.translate(x, y); c.rotate(a); ball(c, 0, 1.6, r, r * 0.72, mixed(P.water[1], P.near, 0.4)); ball(c, 0, 0, r, r * 0.7, mixed(P.water[0], k % 3 ? P.wall : P.pale, k % 3 ? 0.45 : 0.3)); c.restore() }
  for (let k = 0; k < 26; k++) { const x = x0 + d() * (x1 - x0), y = y0 + d() * (y1 - y0), b = 8 + d() * 14; for (const s of [-1, 0, 1]) line(c, 2.6, mixed(P.leafDark, P.water[1], 0.35), () => { c.moveTo(x, y); c.quadraticCurveTo(x + s * 4, y - b * 0.6, x + s * 9, y - b) }) }
}

/** What the board hangs in front of, a little wider than the board. */
export function paintNear(c: Ctx, look: Look, place: Place, night: NightId, lit: boolean, m: number) {
  const P = lit ? LAMPLIT : NIGHTS[night], a = -m, b = SIZE + m
  if (look === 'lanterns') { skyOf(c, P, a, a, b, b); clouds(c, P, lit) }
  else if (look === 'windows') boards(c, P, a, a, b, b, skinOf[place])
  else bed(c, P, a, a, b, b)
}
function skyOf(c: Ctx, P: Night, x0: number, y0: number, x1: number, y1: number) {
  const g = c.createLinearGradient(0, -130, 0, 480); g.addColorStop(0, P.sky[0]); g.addColorStop(1, P.sky[1]); c.fillStyle = g; c.fillRect(x0, y0, x1 - x0, y1 - y0)
}

// ---------- the places ----------

/** Where the camera ends up. */
export const WIDE: Record<Look, { x: number; y: number; z: number }> = { lanterns: { x: 180, y: 262, z: 0.45 }, windows: { x: 180, y: 232, z: 0.45 }, pond: { x: 180, y: 180, z: 0.46 } }

const GLOW = '#ffd98a'
function pane(c: Ctx, x: number, y: number, w: number, h: number) { box(c, '#ffb84d55', x - 2, y - 2, w + 4, h + 4, 3); box(c, GLOW, x, y, w, h, 2); c.fillStyle = '#c4803a'; c.fillRect(x + w / 2 - 0.7, y, 1.4, h); c.fillRect(x, y + h / 2 - 0.7, w, 1.4) }
function house(c: Ctx, x: number, y: number, w: number, h: number, wall: string, roof: string, edge: string, seed: number) {
  const d = seeded(seed), top = y - h, peak = w * (0.42 + d() * 0.2)
  box(c, roof, x + w * (d() < 0.5 ? 0.16 : 0.7), top - peak * 0.9, w * 0.13, peak * 0.8)
  box(c, wall, x, top, w, h + 400)
  poly(c, roof, x - 7, top + 3, x + w / 2, top - peak, x + w + 7, top + 3)
  line(c, 2.4, edge, () => { c.moveTo(x - 7, top + 2); c.lineTo(x + w / 2, top - peak) })
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) if (d() < 0.45) pane(c, x + w * (0.2 + i * 0.38), top + 12 + j * 27, w * 0.2, 15)
}
function fir(c: Ctx, x: number, y: number, h: number, col: string, edge: string, slim = 1) {
  box(c, col, x - h * 0.03, y - h * 0.2, h * 0.06, h * 0.4)
  for (let k = 0; k < 4; k++) { const t = y - h + k * h * 0.2, w = h * (0.13 + k * 0.075) * slim; poly(c, col, x, t - h * 0.06, x + w, t + h * 0.26, x - w, t + h * 0.26); line(c, 1.6, edge, () => { c.moveTo(x, t - h * 0.06); c.lineTo(x - w * 0.8, t + h * 0.2) }) }
}
function boat(c: Ctx, x: number, y: number, s: number, hull: string, sail: string, edge: string) {
  c.save(); c.translate(x, y); c.scale(s, s)
  line(c, 3, hull, () => { c.moveTo(0, -6); c.lineTo(0, -86) })
  poly(c, sail, 4, -82, 44, -16, 4, -16); poly(c, mixed(sail, edge, 0.25), -4, -74, -32, -16, -4, -16)
  c.fillStyle = hull; c.beginPath(); c.moveTo(-46, -10); c.lineTo(50, -10); c.quadraticCurveTo(42, 16, 22, 16); c.lineTo(-26, 16); c.quadraticCurveTo(-42, 12, -46, -10); c.fill()
  line(c, 2.4, edge, () => { c.moveTo(-45, -9); c.lineTo(49, -9) }); ball(c, 40, -20, 9, 9, '#ffb84d44'); ball(c, 40, -20, 4, 4, GLOW)
  c.restore()
}

function town(c: Ctx, P: Night, y: number, gap: boolean) {
  const rows: [number, number, string, string, number][] = [[y + 6, 0.8, P.far, mixed(P.far, P.mid, 0.5), 5], [y + 74, 1, P.mid, mixed(P.mid, P.near, 0.45), 9], [y + 160, 1.25, mixed(P.mid, P.near, 0.6), P.near, 15]]
  for (const [ry, k, wall, roof, s] of rows) { const d = seeded(s); for (let x = -260 - s * 6; x < 640;) { const w = (58 + d() * 34) * k; if (!gap || x + w < -46 || x > 406 || k > 1.1) house(c, x, ry + 40, w, (62 + d() * 46) * k * (gap && k > 1.1 ? 0.5 : 1), wall, roof, mixed(P.mid, P.pale, 0.4), Math.round(x) + 900); x += w + 5 + d() * 10 } }
}
function firs(c: Ctx, P: Night, y: number, gap: boolean) {
  const rows: [number, number, string, number][] = [[y + 20, 150, P.far, 21], [y + 90, 200, P.mid, 25], [y + 200, 230, P.near, 33]]
  for (const [ry, h, col, s] of rows) { const d = seeded(s); c.fillStyle = col; c.fillRect(-400, ry - 12, 1200, 500); for (let x = -260; x < 640; x += 34 + d() * 30) if (!gap || x < -90 || x > 450 || h > 210) fir(c, x, ry + 10, h * (0.7 + d() * 0.5) * (gap && h > 210 ? 0.42 : 1), col, s === 21 ? mixed(col, P.pale, 0.22) : col) }
}
function sea(c: Ctx, P: Night, y: number) {
  for (let k = 0, d = seeded(8); k < 14; k++) { const x = -260 + k * 66 + d() * 20, h = 12 + d() * 34; ball(c, x, y + 6, 60, h, P.far) }
  const g = c.createLinearGradient(0, y, 0, y + 260); g.addColorStop(0, mixed(P.water[0], P.pale, 0.25)); g.addColorStop(1, P.water[1]); c.fillStyle = g; c.fillRect(-400, y, 1200, 600)
  const d = seeded(52); for (let k = 0; k < 90; k++) { const q = d(), yy = y + 6 + q * q * 230; line(c, 1 + q * 2.4, mixed(P.water[0], P.pale, 0.5), () => { const x = -260 + d() * 900, w = 8 + q * 26; c.moveTo(x, yy); c.quadraticCurveTo(x + w / 2, yy - 3 * q, x + w, yy) }) }
}

/** The whole place, board and all, as the camera sees it at the end. */
export function paintWide(c: Ctx, look: Look, place: Place, night: NightId) {
  const P = NIGHTS[night], edge = mixed(P.mid, P.pale, 0.35)
  if (look === 'pond') return fromAbove(c, place, night)
  skyOf(c, P, -500, -500, 900, 1100)
  if (look === 'lanterns') {
    clouds(c, P, false)
    for (const [x, y, r, s] of [[-120, 40, 44, 2], [470, 30, 40, 4], [-150, 210, 40, 6], [520, 230, 44, 8], [80, -70, 36, 10], [330, -60, 40, 12]]) cloud(c, x, y, r, mix(P.far, P.sky[1], 0.35), mix(P.far, P.mid, 0.35), mix(P.far, P.pale, 0.16), s)
    if (place === 'roofs') { town(c, P, 460, false); for (const x of [-64, 424]) { box(c, P.near, x - 15, -26, 30, 700, 3); box(c, P.near, x - 21, -34, 42, 13, 3); for (let y = -8; y < 440; y += 26) line(c, 1.4, mixed(P.near, P.pale, 0.16), () => { c.moveTo(x - 13, y); c.lineTo(x + 13, y) }); line(c, 2.4, edge, () => { c.moveTo(x - 20, -33); c.lineTo(x + 20, -33) }) } }
    else if (place === 'wood') { firs(c, P, 470, false); for (const x of [-70, 430]) fir(c, x, 590, 660, P.near, P.near, 0.5) }
    else { sea(c, P, 430); c.fillStyle = P.near; for (const x of [-64, 424]) { box(c, P.near, x - 6, -30, 12, 540, 5); line(c, 5, P.near, () => { c.moveTo(x - 46, 16); c.lineTo(x + 46, 16) }) } hull(c, P, 498, edge); boat(c, 500, 456, 0.6, P.mid, mixed(P.far, P.pale, 0.4), edge); boat(c, -150, 470, 0.72, P.mid, mixed(P.far, P.pale, 0.3), edge) }
    return
  }
  if (place === 'roofs') {
    town(c, P, 450, true)
    box(c, P.near, -34, -26, 428, 560, 4); c.save(); c.beginPath(); c.rect(-26, -20, 412, 500); c.clip(); boards(c, P, -26, -20, 386, 480, 'brick'); c.restore()
    poly(c, P.near, -64, -10, 180, -150, 424, -10); poly(c, mixed(P.mid, P.near, 0.3), -44, -20, 180, -140, 404, -20); line(c, 4, edge, () => { c.moveTo(-60, -13); c.lineTo(180, -150); c.lineTo(420, -13) })
    box(c, P.near, 280, -156, 36, 76, 3); box(c, P.near, 274, -164, 48, 13, 3); ball(c, 180, -70, 17, 17, P.near); ball(c, 180, -70, 12, 12, GLOW)
    box(c, P.near, 146, 392, 68, 100, [34, 34, 0, 0] as unknown as number); box(c, '#b06a3c', 152, 399, 56, 93, [28, 28, 0, 0] as unknown as number); ball(c, 198, 450, 3.4, 3.4, GLOW); pane(c, 44, 412, 46, 40); pane(c, 270, 412, 46, 40)
    box(c, P.near, -400, 482, 1200, 300)
  } else if (place === 'wood') {
    firs(c, P, 440, true)
    c.fillStyle = P.near; c.beginPath(); c.moveTo(-30, -60); c.bezierCurveTo(-22, 260, -40, 420, -130, 540); c.lineTo(490, 540); c.bezierCurveTo(400, 420, 382, 260, 390, -60); c.fill()
    c.save(); c.beginPath(); c.moveTo(-20, -60); c.bezierCurveTo(-14, 260, -30, 420, -110, 536); c.lineTo(470, 536); c.bezierCurveTo(390, 420, 374, 260, 380, -60); c.clip(); boards(c, P, -130, -60, 490, 540, 'bark'); c.restore()
    for (const [x, y, r] of [[-120, -30, 88], [480, -40, 92], [-20, -76, 84], [380, -84, 86], [90, -104, 82], [270, -110, 84], [180, -128, 80]]) { ball(c, x, y + 8, r, r * 0.68, P.leafDark); ball(c, x - 6, y, r * 0.93, r * 0.6, P.leaf); ball(c, x - r * 0.3, y - r * 0.24, r * 0.4, r * 0.2, mixed(P.leaf, P.pale, 0.24)) }
    box(c, P.near, 148, 400, 64, 110, 32); box(c, '#b06a3c', 154, 407, 52, 110, 26); ball(c, 196, 458, 3.4, 3.4, GLOW); ball(c, 60, 446, 19, 19, P.near); ball(c, 60, 446, 14, 14, GLOW)
    box(c, P.near, -400, 508, 1200, 300)
  } else {
    sea(c, P, 430)
    for (const x of [60, 300]) { line(c, 9, P.near, () => { c.moveTo(x, -10); c.lineTo(x, -190) }); for (const y of [-70, -150]) { line(c, 6, P.near, () => { c.moveTo(x - 72, y); c.lineTo(x + 72, y) }); box(c, mixed(P.far, P.pale, 0.45), x - 62, y + 3, 124, 15, 8) } }
    c.fillStyle = P.near; c.beginPath(); c.moveTo(-46, -34); c.quadraticCurveTo(180, -4, 406, -34); c.bezierCurveTo(410, 260, 380, 430, 300, 500); c.lineTo(60, 500); c.bezierCurveTo(-20, 430, -50, 260, -46, -34); c.fill()
    c.save(); c.beginPath(); c.moveTo(-34, -22); c.quadraticCurveTo(180, 6, 394, -22); c.bezierCurveTo(398, 260, 370, 424, 294, 490); c.lineTo(66, 490); c.bezierCurveTo(-10, 424, -38, 260, -34, -22); c.clip(); boards(c, P, -60, -40, 420, 520, 'plank'); c.restore()
    line(c, 6, '#e0a95a', () => { c.moveTo(-42, -28); c.quadraticCurveTo(180, 2, 402, -28) }); for (const x of [-42, 402]) { ball(c, x, -46, 20, 20, '#ffb84d44'); ball(c, x, -46, 10, 12, GLOW) }
    c.save(); c.globalAlpha = 0.9; const g = c.createLinearGradient(0, 470, 0, 560); g.addColorStop(0, P.water[0]); g.addColorStop(1, P.water[1]); c.fillStyle = g; c.beginPath(); c.moveTo(-400, 474); for (let x = -400; x <= 800; x += 40) c.quadraticCurveTo(x + 20, 464, x + 40, 474); c.lineTo(800, 900); c.lineTo(-400, 900); c.fill(); c.restore()
    boat(c, 510, 450, 0.7, P.mid, mixed(P.far, P.pale, 0.3), edge); boat(c, -160, 462, 0.8, P.mid, mixed(P.far, P.pale, 0.4), edge)
  }
}
function hull(c: Ctx, P: Night, y: number, edge: string) {
  c.fillStyle = P.near; c.beginPath(); c.moveTo(-150, y - 40); c.quadraticCurveTo(180, y - 6, 510, y - 40); c.bezierCurveTo(480, y + 40, 420, y + 60, 380, y + 60); c.lineTo(-20, y + 60); c.bezierCurveTo(-60, y + 60, -130, y + 30, -150, y - 40); c.fill()
  line(c, 3, edge, () => { c.moveTo(-148, y - 39); c.quadraticCurveTo(180, y - 5, 508, y - 39) }); for (const x of [-60, 20, 100, 180, 260, 340, 420]) ball(c, x, y + 16, 6.5, 6.5, GLOW)
}

/** The pond, from above: what is round the water. */
function fromAbove(c: Ctx, place: Place, night: NightId) {
  const P = NIGHTS[night], d = seeded(63), rim = (m: number, r: number, col: string) => box(c, col, -m, -m, SIZE + 2 * m, SIZE + 2 * m, r)
  if (place === 'harbour') {
    // The turtle: the pond is on its back.
    const g = c.createRadialGradient(180, 180, 200, 180, 180, 560); g.addColorStop(0, P.sky[1]); g.addColorStop(1, P.sky[0]); c.fillStyle = g; c.fillRect(-500, -500, 1400, 1400)
    for (let k = 0; k < 60; k++) { const x = -250 + d() * 860, y = -250 + d() * 860, w = 14 + d() * 24; line(c, 3, mixed(P.sky[1], P.pale, 0.35), () => { c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 7, x + w, y) }) }
    const skin = mixed(P.leaf, P.pale, 0.2)
    for (const [x, y, a] of [[-24, 20, -2.4], [384, 20, -0.75], [-14, 356, 2.4], [374, 356, 0.75]]) { c.save(); c.translate(x, y); c.rotate(a); ball(c, 62, 6, 84, 38, P.leafDark); ball(c, 60, 0, 82, 36, skin); for (let k = 0; k < 5; k++) ball(c, 28 + k * 20, (k % 2) * 14 - 7, 7, 5, P.leaf); c.restore() }
    ball(c, 180, 440, 22, 34, skin)
    ball(c, 180, -84, 66, 62, P.leafDark); ball(c, 180, -90, 64, 60, skin); for (const s of [-1, 1]) { line(c, 5, '#2a1f55', () => { c.moveTo(180 + s * 40, -92); c.quadraticCurveTo(180 + s * 27, -82, 180 + s * 14, -92) }); ball(c, 180 + s * 46, -72, 9, 6, '#ff8fa877') } line(c, 4, '#2a1f55', () => { c.moveTo(170, -72); c.quadraticCurveTo(180, -65, 190, -72) })
    c.fillStyle = P.cap[0]; c.beginPath(); c.moveTo(120, -116); c.quadraticCurveTo(180, -178, 240, -116); c.quadraticCurveTo(180, -134, 120, -116); c.fill(); c.beginPath(); c.moveTo(180, -146); c.quadraticCurveTo(260, -190, 282, -132); c.quadraticCurveTo(250, -152, 220, -122); c.fill(); ball(c, 284, -126, 11, 11, '#fff'); box(c, '#fff', 116, -124, 128, 14, 7)
    rim(56, 150, P.near); rim(50, 144, P.leafDark)
    for (let k = 0; k < 20; k++) { const a = ((k + 0.5) / 20) * TAU, q = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), f = Math.min(q, 1.2) * 211; c.save(); c.translate(180 + Math.cos(a) * f, 180 + Math.sin(a) * f); c.rotate(a + Math.PI / 2); box(c, P.near, -25, -13, 50, 32, 11); box(c, k % 2 ? P.wall : mixed(P.wall, P.pale, 0.35), -25, -17, 50, 31, 11); box(c, mixed(P.wall, P.pale, 0.55), -17, -13, 34, 6, 3); c.restore() }
  } else {
    const wood = place === 'wood', floor = wood ? P.mid : mixed(P.leaf, P.mid, 0.35)
    c.fillStyle = floor; c.fillRect(-500, -500, 1400, 1400)
    for (let k = 0; k < 240; k++) { const x = -250 + d() * 860, y = -250 + d() * 860; for (const s of [-1, 0, 1]) line(c, 2, mixed(P.leaf, P.pale, 0.12), () => { c.moveTo(x, y); c.lineTo(x + s * 4, y - 8) }) }
    // A path to the water.
    for (let k = 0; k < 9; k++) { const x = 420 + k * 22 + Math.sin(k) * 9, y = 420 + k * 21; ball(c, x, y + 3, 17, 13, P.near); ball(c, x, y, 16, 12, mixed(P.wall, P.pale, 0.2)) }
    if (!wood) {
      for (let k = 0; k < 60; k++) { const side = k % 2 ? -1 : 1, x = side < 0 ? -190 + d() * 110 : -100 + d() * 330, y = side < 0 ? 60 + d() * 420 : 440 + d() * 110; for (let a = 0; a < 5; a++) ball(c, x + Math.cos(a * 1.257) * 5, y + Math.sin(a * 1.257) * 5, 4.4, 4.4, P.cap[k % 5]); ball(c, x, y, 3, 3, '#fff3c4') }
      box(c, P.near, 440, -60, 120, 150, 10); box(c, '#b06a3c', 436, -68, 120, 150, 10); for (let k = 1; k < 5; k++) { c.fillStyle = '#8f5230'; c.fillRect(436, -68 + k * 30, 120, 3) } ball(c, 496, 6, 34, 34, '#ffb84d33'); ball(c, 496, 6, 12, 12, GLOW)
      c.save(); c.translate(180, -40); for (let k = -5; k <= 5; k++) { box(c, P.near, k * 15 - 7, -70 + 5, 13, 96, 3); box(c, k % 2 ? '#c98a55' : '#b87a48', k * 15 - 7, -72, 13, 96, 3) } for (const y of [-74, 20]) box(c, '#8f5230', -88, y, 176, 8, 4); c.restore()
    } else {
      for (let k = 0; k < 44; k++) { const a = (k / 44) * Math.PI * 2, r = 300 + (k % 3) * 62 + d() * 20, x = 180 + Math.cos(a) * r, y = 180 + Math.sin(a) * r, q = 40 + d() * 22; if (x > 390 && y > 390 && Math.abs(x - y) < 60) continue; ball(c, x + 5, y + 9, q, q, P.near); ball(c, x, y, q, q, P.leafDark); ball(c, x - 4, y - 5, q * 0.72, q * 0.72, P.leaf); ball(c, x - 9, y - 10, q * 0.36, q * 0.36, mixed(P.leaf, P.pale, 0.22)) }
      poly(c, P.near, -96, 470, -10, 410, 60, 476, -26, 536); poly(c, '#e58a5a', -96, 462, -10, 402, -18, 466); poly(c, '#c96f45', -10, 402, 60, 468, -18, 466); poly(c, '#d97d50', -96, 462, -18, 466, -26, 528); poly(c, '#b9623c', 60, 468, -18, 466, -26, 528); ball(c, 24, 514, 30, 30, '#ffb84d33'); ball(c, 24, 514, 8, 8, GLOW)
    }
    // Stones round the edge.
    rim(24, 74, P.near); for (let k = 0; k < 52; k++) { const q = (k / 52) * 4, s = Math.floor(q), f = (q - s) * 380 - 10, x = [f, 370, 360 - f, -10][s], y = [-10, f, 370, 360 - f][s]; ball(c, x, y + 4, 17 + d() * 4, 14, P.near); ball(c, x, y, 16 + d() * 4, 13, mixed(P.wall, P.pale, 0.1 + d() * 0.25)) }
  }
  c.save(); c.beginPath(); c.roundRect(-8, -8, SIZE + 16, SIZE + 16, 48); c.clip(); bed(c, P, -14, -14, SIZE + 14, SIZE + 14); c.restore()
}

/** A soft round light, painted once. */
export function paintPool(c: Ctx, r: number, col: string, hard: number) {
  const g = c.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, `rgba(${col},1)`); g.addColorStop(hard, `rgba(${col},.86)`); g.addColorStop((1 + hard) / 2, `rgba(${col},.34)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(0, 0, r * 2, r * 2)
}
