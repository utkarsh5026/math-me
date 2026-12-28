import { drawPi, drawSweet, INK, line, ball, type Ctx } from './chaserArt'
import { box, drawLock, drawSpring, label, poly, ROOF } from './checkoutArt'

/**
 * Where Checkout happens: a tall house cut open down the middle, with a lift
 * shaft, a neighbour on every floor and a locked gate at the bottom. A floor
 * is ten points. The camera falls with the lift, and a strip down the side
 * keeps Pi, the lock and whoever is waiting in sight the whole time. The
 * dartboard hangs below. Everything is drawn 360 wide; the show scales it.
 */
export interface Spot { x: number; y: number; s: number }
export interface View { /** The camera, for the stage that has one. */ cam: number; max: number; t: number; dark: boolean; /** Height of the lift, in points. */ h: number; /** Everyone on the way looks up: somebody is in trouble. */ gasp: number; /** Who is waiting at the bottom. */ pal: number }
/** Past the bottom the spring pushes back, so however far too much it was, it stays in the picture. */
const under = (h: number, most: number) => most * (1 - Math.exp(h / 9))
const sky = (c: Ctx, H: number, a: string, b: string) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 360, H) }
/** Paper the board hangs on: warm in the day, plum at night, never dark blue. */
export const wall = (c: Ctx, y: number, H: number, dark: boolean) => {
  c.fillStyle = dark ? '#47243a' : '#ffe6d3'; c.fillRect(0, y, 360, H - y)
  c.fillStyle = dark ? '#51294280' : '#ffd9be80'; for (let i = 0; i < 9; i++) c.fillRect(i * 42 + 4, y, 21, H - y)
}
const cable = (c: Ctx, x: number, y0: number, y1: number, s: number) => { for (const d of [-7, 7]) { line(c, 4 * s, INK, () => { c.moveTo(x + d * s, y0); c.lineTo(x + d * s, y1) }); line(c, 1.8 * s, '#d9d3e8', () => { c.moveTo(x + d * s, y0); c.lineTo(x + d * s, y1) }) } }
const wheel = (c: Ctx, x: number, y: number, r: number, a: number) => {
  ball(c, x, y, r + 2.5, r + 2.5, INK); ball(c, x, y, r, r, '#ffc83d'); ball(c, x, y, r * 0.72, r * 0.72, '#d99a00')
  c.save(); c.translate(x, y); c.rotate(a); for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); box(c, -r * 0.8, -r * 0.1, r * 1.6, r * 0.2, 1, '#ffe08a') } c.restore(); ball(c, x, y, r * 0.22, r * 0.22, INK)
}

/** Pixels to a point; where the lift's floor sits in the picture; how tall the house's picture is. */
const PX = 12, RY = 150, SCENE = 212
const ROOMS = [['#ffd6a5', '#f0a96b'], ['#ffc4dc', '#e88ab0'], ['#d5f0b8', '#9ccc6c'], ['#c4ebff', '#86c4e6'], ['#e6d6ff', '#b99ae6'], ['#fff0b3', '#e6c25c']], NIGHT = [['#7a4a34', '#52301f'], ['#7a3a56', '#52253a'], ['#4a6038', '#324324'], ['#3f6070', '#2a424e'], ['#5e4680', '#402e59'], ['#75602c', '#50411c']]
const rideY = (h: number, v: View) => (h >= 0 ? RY + (v.cam - h) * PX : RY + v.cam * PX + under(h, 34))
/** Something to see in each room as it goes by. */
function prop(c: Ctx, n: number, x: number, y: number) {
  c.save(); c.translate(x, y); c.scale(0.9, 0.9)
  if (n % 5 === 0) { box(c, -3, -26, 6, 26, 2, '#8c5a3c'); ball(c, 0, -36, 15, 13, '#4fb86a'); ball(c, -6, -42, 8, 7, '#7fd68f'); box(c, -10, -10, 20, 11, 3, '#ff8a5c') }
  else if (n % 5 === 1) { box(c, -2, -40, 4, 40, 1, INK); poly(c, [{ x: -13, y: -38 }, { x: 13, y: -38 }, { x: 8, y: -56 }, { x: -8, y: -56 }], '#ffc83d'); ball(c, 0, 0, 11, 3, INK) }
  else if (n % 5 === 2) { box(c, -17, -34, 34, 34, 5, '#8558d6'); ball(c, 0, -17, 12, 12, '#eadcff'); ball(c, 0, -17, 8, 8, '#6fd3ff') }
  else if (n % 5 === 3) { box(c, -18, -18, 36, 18, 5, '#e0506e'); box(c, -18, -34, 9, 32, 4, '#c23a57'); box(c, -12, -22, 28, 8, 4, '#ff8fa6') }
  else { box(c, -14, -48, 28, 48, 4, '#a86a44'); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) box(c, -11 + j * 5.6, -44 + i * 15, 4.4, 11, 1, ['#ff6b6b', '#6fd3ff', '#ffc83d', '#22c493'][(i + j + n) % 4]) }
  c.restore()
}
export const HOUSE = {
  /** How tall the whole picture is, and where the house ends and the board's wall starts. */
  H: 556, floor: SCENE,
  /** The middle of the board, and pixels to a board unit. */
  board: { x: 180, y: 384, s: 1.41 } as Spot,
  /** Where you look from, so you see into the lift from above or below. */
  eye: { x: 168, y: 104 },
  /** The score, the par, the darts in your hand and the shouted words. */
  left: { x: 40, y: 242 }, par: { x: 326, y: 243 }, hand: { x: 30, y: 524 }, word: { x: 168, y: 38 },
  /** The front edge of the lift's floor at a height, in points. Below 0 it runs into the spring. */
  at: (h: number, v: View): Spot => ({ x: 168, y: rideY(h, v), s: 1.18 }),
  /** Whoever is waiting. */
  friend: (v: View): Spot => ({ x: 66, y: rideY(0, v) + 5, s: 0.66 }),
  /** What is behind the lift. */
  back(c: Ctx, v: View) {
    sky(c, SCENE, v.dark ? '#5a2f5c' : '#ffe3c4', v.dark ? '#a8506a' : '#ffc4b0')
    const e = HOUSE.eye, k = 0.72, q = (x: number, y: number) => ({ x: e.x + (x - e.x) * k, y: e.y + (y - e.y) * k })
    const top = Math.ceil(v.max / 10), lo = Math.max(0, Math.floor(v.cam / 10) - 1), hi = Math.min(top, Math.floor(v.cam / 10) + 2)
    const room = (x1: number, x2: number, n: number, y: number) => {
      const [face, side] = (v.dark ? NIGHT : ROOMS)[n % 6], Y = y - 10 * PX, a = q(x1, Y), b = q(x2, y)
      poly(c, [{ x: x1, y: Y }, { x: x2, y: Y }, { x: x2, y }, { x: x1, y }], side)
      poly(c, [{ x: x1, y }, { x: x2, y }, b, { x: a.x, y: b.y }], v.dark ? '#5e3a30' : '#d9a06b')
      if (a.y > Y) poly(c, [{ x: x1, y: Y }, { x: x2, y: Y }, { x: b.x, y: a.y }, a], v.dark ? '#33202c' : '#fff6ea')
      c.fillStyle = face; c.fillRect(a.x, a.y, b.x - a.x, b.y - a.y); c.fillStyle = '#ffffff22'; for (let i = 0; i < 5; i += 2) c.fillRect(a.x + ((b.x - a.x) * i) / 5, a.y, (b.x - a.x) / 5, b.y - a.y)
      return { a, b }
    }
    for (let n = lo; n <= hi; n++) {
      const y = rideY(n * 10, v); if (n === top) break
      const l = room(-30, 112, n, y); room(224, 330, n, y)
      // A window in the back wall, then whoever lives here, who turns to watch Pi go by.
      if (n % 2) { box(c, l.a.x + 18, l.a.y + 14, 30, 30, 4, INK); box(c, l.a.x + 20.5, l.a.y + 16.5, 25, 25, 3, v.dark ? '#ffb38a' : '#bfeaff'); c.fillStyle = INK; c.fillRect(l.a.x + 32, l.a.y + 16, 2, 26); c.fillRect(l.a.x + 20, l.a.y + 28, 26, 2) }
      prop(c, n, n ? 270 : 280, y - 8)
      if (n > 0) { const me = rideY(v.h, v) - 60, up = Math.max(-1, Math.min(1, (me - (y - 30)) / 60)); c.save(); c.translate(72, y - 4); c.scale(0.44, 0.44); drawSweet(c, n * 5 + 1, { mood: v.gasp ? 'shock' : Math.abs(me - (y - 30)) < 60 ? 'happy' : 'ok', look: { x: 1, y: up, shut: (v.t + n * 0.7) % 3.4 < 0.12 }, t: v.t + n, up: v.gasp }); c.restore() }
    }
    // The shaft between the rooms.
    const yT = rideY(top * 10, v), yB = rideY(0, v) + 60, s1 = 116, s2 = 220, a = q(s1, 0), b = q(s2, 0), top0 = Math.max(-10, yT - 14)
    c.fillStyle = v.dark ? '#33192a' : '#8c3a53'; c.fillRect(s1, top0, s2 - s1, yB - top0); c.fillStyle = v.dark ? '#47243a' : '#b5506a'; c.fillRect(a.x, top0, b.x - a.x, yB - top0)
    // Bricks on its back wall: they rush by, and that is the speed.
    c.fillStyle = v.dark ? '#5a2f49' : '#c9627b'; const run = rideY(0, v) * k + e.y * (1 - k)
    for (let i = -1; i < 14; i++) for (let j = 0; j < 3; j++) { const y = ((run % 36) + 36) % 36 + i * 18 - 18; if (y > top0) box(c, a.x + 3 + j * 24 + (i % 2 ? 9 : 0), y, 17, 7, 2, c.fillStyle as string) }
    // Floors: thick, with their number, and a ledge that goes back.
    for (let n = lo; n <= Math.min(top, hi + 1); n++) {
      const y = rideY(n * 10, v), p = q(0, y).y
      line(c, 3, v.dark ? '#8c4a6a' : '#f0a0ac', () => { c.moveTo(s1, y); c.lineTo(a.x, p); c.lineTo(b.x, p); c.lineTo(s2, y) })
      for (const [x1, x2] of [[-30, s1], [s2, 336]]) { c.fillStyle = v.dark ? '#7a4a5c' : '#fffaf0'; c.fillRect(x1, y - 4, x2 - x1, 11); c.fillStyle = v.dark ? '#4a2a38' : '#d6b8c4'; c.fillRect(x1, y + 5, x2 - x1, 3) }
      label(c, `${n * 10}`, s1 - 13, y + 1, 11, v.dark ? '#ffe3ec' : '#8c2f55')
      if (n === top) { poly(c, [{ x: -30, y: y - 4 }, { x: 336, y: y - 4 }, { x: 320, y: y - 16 }, { x: -20, y: y - 16 }], '#c9586a') }
    }
    const p = HOUSE.at(v.h, v), wy = Math.max(-14, yT - 70); cable(c, p.x, wy, p.y - ROOF * p.s, 1); if (wy > -14) { for (const d of [-1, 1]) line(c, 7, INK, () => { c.moveTo(168 + d * 46, yT - 8); c.lineTo(168, wy) }); wheel(c, 168, wy, 17, v.h * 0.16) }
    if (yB > 0) { const g = rideY(0, v); c.fillStyle = v.dark ? '#3d2620' : '#a8704c'; c.fillRect(-10, g + 7, 126, 200); c.fillRect(220, g + 7, 150, 200); c.fillStyle = v.dark ? '#24121a' : '#5c2a38'; c.fillRect(116, g + 6, 104, 200); c.save(); c.translate(168, g + 62); drawSpring(c, Math.max(12, 62 - Math.max(10, p.y - g + 8)), 60); c.restore() }
  },
  /** The strip. */
  strip(c: Ctx, v: View) {
    // The whole house, small: Pi, and who is waiting behind the lock, so the goal is never out of sight.
    const x = 342, y0 = 24, y1 = SCENE - 50
    box(c, x - 16, 5, 32, SCENE - 13, 13, INK); box(c, x - 13, 8, 26, SCENE - 19, 10.5, v.dark ? '#5a2f49' : '#fffaf0')
    for (let n = 0; n <= v.max; n += 10) { c.fillStyle = v.dark ? '#ffffff44' : '#d6b8c4'; c.fillRect(x - (n % 50 ? 4 : 8), y1 - (n / v.max) * (y1 - y0), n % 50 ? 8 : 16, 1.4) }
    c.save(); c.translate(x, SCENE - 14); c.scale(0.3, 0.3); drawSweet(c, v.pal, { mood: v.gasp ? 'shock' : 'ok', look: { x: 0, y: -1 }, t: v.t }); c.restore()
    c.fillStyle = INK; c.fillRect(x - 13, y1 + 10, 26, 2.5); c.save(); c.translate(x, y1 + 12); drawLock(c, 13, 0, 0); c.restore()
    const y = y1 - (Math.max(-2, v.h) / v.max) * (y1 - y0); c.save(); c.translate(x, y + 9); c.scale(0.24, 0.24); drawPi(c, { mood: v.gasp ? 'terror' : 'ok', look: { x: 0, y: 1 }, t: v.t }); c.restore()
  },
}
