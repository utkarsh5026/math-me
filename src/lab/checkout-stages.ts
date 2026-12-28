import { drawPi, drawSweet, INK, line, ball, type Ctx } from '../components/chaserArt'
import { box, drawLock, drawSpring, label, poly, ROOF, type P } from './checkout-art'

/**
 * Lab: three places for the lift to hang. A stage says where the lift is for a
 * height, and paints what is behind it and in front of it. The canvas is
 * always 360 wide here; the show scales it.
 */
export type Look = 'tower' | 'ride' | 'cable'
export interface Spot { x: number; y: number; s: number }
export interface View { /** The camera, for the stage that has one. */ cam: number; max: number; t: number; dark: boolean; /** Height of the lift, in points. */ h: number; /** Everyone on the way looks up: somebody is in trouble. */ gasp: number; /** Who is waiting at the bottom. */ pal: number }
export interface Stage {
  H: number
  /** Where the scene ends and the board's wall starts. */
  floor: number
  /** The middle of the board, and pixels to a board unit. */
  board: Spot
  /** The front edge of the lift's floor at a height, in points. Below 0 it runs into the spring. */
  at(h: number, v: View): Spot
  /** Where the eye is, for looking into the lift. */
  eye: P
  friend(v: View): Spot
  back(c: Ctx, v: View): void
  front(c: Ctx, v: View): void
  hud: { left: P; par: P; px: number; hand: P; word: P }
}
/** Past the bottom the spring pushes back, so however far too much it was, it stays in the picture. */
const under = (h: number, most: number) => most * (1 - Math.exp(h / 9))
const sky = (c: Ctx, H: number, a: string, b: string) => { const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.fillRect(0, 0, 360, H) }
/** Paper the board hangs on: warm in the day, plum at night, never dark blue. */
const wall = (c: Ctx, y: number, H: number, dark: boolean) => {
  c.fillStyle = dark ? '#47243a' : '#ffe6d3'; c.fillRect(0, y, 360, H - y)
  c.fillStyle = dark ? '#51294280' : '#ffd9be80'; for (let i = 0; i < 9; i++) c.fillRect(i * 42 + 4, y, 21, H - y)
}
const cable = (c: Ctx, x: number, y0: number, y1: number, s: number) => { for (const d of [-7, 7]) { line(c, 4 * s, INK, () => { c.moveTo(x + d * s, y0); c.lineTo(x + d * s, y1) }); line(c, 1.8 * s, '#d9d3e8', () => { c.moveTo(x + d * s, y0); c.lineTo(x + d * s, y1) }) } }
const wheel = (c: Ctx, x: number, y: number, r: number, a: number) => {
  ball(c, x, y, r + 2.5, r + 2.5, INK); ball(c, x, y, r, r, '#ffc83d'); ball(c, x, y, r * 0.72, r * 0.72, '#d99a00')
  c.save(); c.translate(x, y); c.rotate(a); for (let i = 0; i < 3; i++) { c.rotate(Math.PI / 3); box(c, -r * 0.8, -r * 0.1, r * 1.6, r * 0.2, 1, '#ffe08a') } c.restore(); ball(c, x, y, r * 0.22, r * 0.22, INK)
}

// ---------- 1. Tower: the whole drop beside the board ----------

const TOP = 112, GROUND = 424
const tower: Stage = {
  H: 470, floor: 470, board: { x: 133, y: 236, s: 1.1 }, eye: { x: 200, y: 236 },
  at: (h, v) => ({ x: 318, y: h >= 0 ? GROUND - (h / v.max) * (GROUND - TOP) : GROUND + under(h, 26), s: 0.88 }),
  friend: () => ({ x: 236, y: GROUND + 4, s: 0.5 }),
  hud: { left: { x: 94, y: 50 }, par: { x: 192, y: 52 }, px: 58, hand: { x: 44, y: 428 }, word: { x: 130, y: 390 } },
  back(c, v) {
    wall(c, 0, 470, v.dark)
    // The shaft: a deep box seen from the board's side, so you look along its left wall.
    const L = 278, R = 358, y0 = 6, y1 = 470, k = 0.8, e = tower.eye, q = (x: number, y: number) => ({ x: e.x + (x - e.x) * k + 18, y: e.y + (y - e.y) * k })
    box(c, L - 16, 0, 120, 480, 10, v.dark ? '#5a2742' : '#c9586a')
    poly(c, [{ x: L, y: y0 }, { x: R, y: y0 }, { x: R, y: y1 }, { x: L, y: y1 }], v.dark ? '#2b1322' : '#7a3148')
    const a = q(L, y0), b = q(R, y1); a.x = Math.max(a.x, L + 9)
    poly(c, [{ x: L, y: y0 }, a, { x: a.x, y: b.y }, { x: L, y: y1 }], v.dark ? '#4a2138' : '#a8485f')
    c.fillStyle = v.dark ? '#38192b' : '#8c3a53'; c.fillRect(a.x, a.y, R - a.x, b.y - a.y)
    // A ledge every ten points, going back into the shaft, with its number on the frame.
    const step = v.max > 130 ? 20 : v.max > 70 ? 20 : 10
    for (let n = step; n <= v.max; n += step) {
      const y = tower.at(n, v).y, p = q(L, y)
      line(c, 2, v.dark ? '#8c4a6a' : '#e88a96', () => { c.moveTo(L, y); c.lineTo(a.x, p.y); c.lineTo(R, p.y) })
      label(c, `${n}`, L - 8, y, 9.5, v.dark ? '#ffc4d4' : '#fff')
    }
    const p = tower.at(v.h, v); cable(c, p.x, 14, p.y - ROOF * p.s, 0.8); wheel(c, p.x, 14, 11, v.h * 0.16)
    c.save(); c.translate(p.x, 474); drawSpring(c, Math.max(10, 474 - Math.max(GROUND + 10, p.y + 6)), 44); c.restore()
  },
  front(c, v) {
    // The ground floor: a doorstep that sticks out under the board.
    const y = GROUND
    poly(c, [{ x: 196, y: y - 3 }, { x: 276, y: y - 3 }, { x: 280, y: y + 12 }, { x: 186, y: y + 12 }], v.dark ? '#8a5a48' : '#f0c08c'); c.fillStyle = v.dark ? '#5e3a30' : '#c98a5c'; c.fillRect(186, y + 12, 94, 10)
    c.fillStyle = v.dark ? '#5a2742' : '#c9586a'; c.fillRect(186, y + 22, 92, 40)
  },
}

// ---------- 2. Ride: the camera falls with Pi, through a doll's house ----------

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
const ride: Stage = {
  H: 556, floor: SCENE, board: { x: 180, y: 384, s: 1.41 }, eye: { x: 168, y: 104 },
  at: (h, v) => ({ x: 168, y: rideY(h, v), s: 1.18 }),
  friend: v => ({ x: 66, y: rideY(0, v) + 5, s: 0.66 }),
  hud: { left: { x: 40, y: 242 }, par: { x: 326, y: 243 }, px: 38, hand: { x: 30, y: 524 }, word: { x: 168, y: 38 } },
  back(c, v) {
    sky(c, SCENE, v.dark ? '#5a2f5c' : '#ffe3c4', v.dark ? '#a8506a' : '#ffc4b0')
    const e = ride.eye, k = 0.72, q = (x: number, y: number) => ({ x: e.x + (x - e.x) * k, y: e.y + (y - e.y) * k })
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
    const p = ride.at(v.h, v), wy = Math.max(-14, yT - 70); cable(c, p.x, wy, p.y - ROOF * p.s, 1); if (wy > -14) { for (const d of [-1, 1]) line(c, 7, INK, () => { c.moveTo(168 + d * 46, yT - 8); c.lineTo(168, wy) }); wheel(c, 168, wy, 17, v.h * 0.16) }
    if (yB > 0) { const g = rideY(0, v); c.fillStyle = v.dark ? '#3d2620' : '#a8704c'; c.fillRect(-10, g + 7, 126, 200); c.fillRect(220, g + 7, 150, 200); c.fillStyle = v.dark ? '#24121a' : '#5c2a38'; c.fillRect(116, g + 6, 104, 200); c.save(); c.translate(168, g + 62); drawSpring(c, Math.max(12, 62 - Math.max(10, p.y - g + 8)), 60); c.restore() }
  },
  front(c, v) {
    // The whole house, small: Pi, and who is waiting behind the lock, so the goal is never out of sight.
    const x = 342, y0 = 24, y1 = SCENE - 50
    box(c, x - 16, 5, 32, SCENE - 13, 13, INK); box(c, x - 13, 8, 26, SCENE - 19, 10.5, v.dark ? '#5a2f49' : '#fffaf0')
    for (let n = 0; n <= v.max; n += 10) { c.fillStyle = v.dark ? '#ffffff44' : '#d6b8c4'; c.fillRect(x - (n % 50 ? 4 : 8), y1 - (n / v.max) * (y1 - y0), n % 50 ? 8 : 16, 1.4) }
    c.save(); c.translate(x, SCENE - 14); c.scale(0.3, 0.3); drawSweet(c, v.pal, { mood: v.gasp ? 'shock' : 'ok', look: { x: 0, y: -1 }, t: v.t }); c.restore()
    c.fillStyle = INK; c.fillRect(x - 13, y1 + 10, 26, 2.5); c.save(); c.translate(x, y1 + 12); drawLock(c, 13, 0, 0); c.restore()
    const y = y1 - (Math.max(-2, v.h) / v.max) * (y1 - y0); c.save(); c.translate(x, y + 9); c.scale(0.24, 0.24); drawPi(c, { mood: v.gasp ? 'terror' : 'ok', look: { x: 0, y: 1 }, t: v.t }); c.restore()
  },
}

// ---------- 3. Cable car: down a mountain, from far away to right in front of you ----------

const V0 = { x: -88, y: -34 }, NEAR = { x: 272, y: 180 }, FAR = 1.5
const slope = (h: number, v: View) => { const f = h >= 0 ? 1 / (1 + (FAR * h) / v.max) : 1 + under(h, 0.09); return { x: V0.x + (NEAR.x - V0.x) * f, y: V0.y + (NEAR.y - V0.y) * f, s: 1.12 * f } }
/** How far the cable hangs above the lift's floor. */
const HOOK = 112
const cream = (c: Ctx, x: number, y: number, w: number, h: number, face: string, side: string, snow: string) => {
  poly(c, [{ x: x - w, y }, { x, y: y - h }, { x: x + w, y }], face); poly(c, [{ x, y: y - h }, { x: x + w, y }, { x: x + w * 0.25, y }], side)
  c.fillStyle = snow; c.beginPath(); c.moveTo(x, y - h - 2); c.lineTo(x + w * 0.34, y - h * 0.64); c.quadraticCurveTo(x + w * 0.22, y - h * 0.54, x + w * 0.14, y - h * 0.66); c.quadraticCurveTo(x + w * 0.02, y - h * 0.46, x - w * 0.09, y - h * 0.65); c.quadraticCurveTo(x - w * 0.22, y - h * 0.53, x - w * 0.34, y - h * 0.64); c.closePath(); c.fill()
}
const cableCar: Stage = {
  H: 556, floor: SCENE, board: { x: 180, y: 384, s: 1.41 }, eye: { x: 150, y: 90 },
  at: slope, friend: () => ({ x: 200, y: 190, s: 0.6 }),
  hud: { left: { x: 40, y: 242 }, par: { x: 326, y: 243 }, px: 38, hand: { x: 30, y: 524 }, word: { x: 180, y: 40 } },
  back(c, v) {
    sky(c, SCENE, v.dark ? '#6b3560' : '#bfeaff', v.dark ? '#e0785c' : '#fff0dc')
    ball(c, 302, 40, 17, 17, v.dark ? '#ffd9a0' : '#ffdf7d')
    const m = v.dark ? ['#8c4a78', '#6e3560', '#ffc9b8'] : ['#d9b3f0', '#b98ad9', '#ffffff'], n = v.dark ? ['#7a3a5c', '#5a2744', '#ffb8a0'] : ['#ffb3c9', '#e688a8', '#fffaf0']
    cream(c, 232, 172, 90, 118, m[0], m[1], m[2]); cream(c, 330, 180, 90, 92, m[0], m[1], m[2]); cream(c, 30, 170, 150, 150, n[0], n[1], n[2])
    // The slope under the cable, and lollipop trees that grow as they come nearer.
    const a = slope(v.max, v), g = (h: number) => { const p = slope(h, v); return { x: p.x, y: p.y + 26 * p.s } }
    c.fillStyle = v.dark ? '#c98a9c' : '#fffaf4'; c.beginPath(); c.moveTo(-10, a.y + 24); for (let i = 12; i >= 0; i--) { const p = g((i / 12) * v.max); c.lineTo(p.x, p.y) } c.lineTo(370, 206); c.lineTo(370, 260); c.lineTo(-10, 260); c.closePath(); c.fill()
    c.fillStyle = v.dark ? '#a8667c55' : '#e6d6ff66'; c.beginPath(); c.moveTo(-10, a.y + 60); c.quadraticCurveTo(90, a.y + 70, 200, 250); c.lineTo(-10, 250); c.closePath(); c.fill()
    for (const [x, y, s, col] of [[14, 118, 0.5, '#22c493'], [48, 140, 0.68, '#ff6b6b'], [18, 178, 0.95, '#ffa76b'], [96, 170, 0.86, '#7b61ff'], [136, 198, 1.0, '#22c493']] as const) { line(c, 6 * s, INK, () => { c.moveTo(x, y); c.lineTo(x, y - 24 * s) }); line(c, 3 * s, '#fff6fb', () => { c.moveTo(x, y); c.lineTo(x, y - 24 * s) }); ball(c, x, y - 34 * s, 15 * s, 15 * s, INK); ball(c, x, y - 34 * s, 13 * s, 13 * s, col); line(c, 2.6 * s, '#ffffffaa', () => { c.arc(x, y - 34 * s, 7 * s, 0.4, 4.6) }) }
    // Pylons with their number, and the cable from one to the next.
    const step = v.max > 70 ? 20 : 10, hook = (h: number) => { const p = slope(h, v); return { x: p.x, y: p.y - HOOK * p.s } }
    for (let h = Math.floor(v.max / step) * step; h > 0; h -= step) {
      const p = slope(h, v), t = hook(h), f = p.s; if (Math.abs(p.x - slope(0, v).x) < 46) continue
      line(c, 6 * f, INK, () => { c.moveTo(p.x + 12 * f, p.y + 30 * f); c.lineTo(p.x + 12 * f, t.y); c.moveTo(p.x + 14 * f, t.y); c.lineTo(p.x - 5 * f, t.y) }); line(c, 3 * f, '#ff8fb8', () => { c.moveTo(p.x + 12 * f, p.y + 30 * f); c.lineTo(p.x + 12 * f, t.y) })
      box(c, p.x + 12 * f - 11 * f - 3, p.y - 2 * f - 6, 22 * f + 6, 15 * f + 3, 4, INK); label(c, `${h}`, p.x + 12 * f, p.y + 1.5 * f, 9 * f + 4, '#fff')
    }
    const p = slope(v.h, v), k = hook(v.h), z = hook(v.max * 1.25), y = hook(0)
    for (const [w, col] of [[4, INK], [2, '#d9d3e8']] as const) { line(c, w, col, () => { c.moveTo(z.x, z.y); c.quadraticCurveTo((z.x + k.x) / 2, (z.y + k.y) / 2 + 3, k.x, k.y + 3 * p.s); c.lineTo(Math.max(y.x, k.x) + 30, y.y + (Math.max(y.x, k.x) + 30 - y.x) * 0.57) }) }
    ball(c, k.x, k.y + 3 * p.s, 7 * p.s, 7 * p.s, INK); ball(c, k.x, k.y + 3 * p.s, 4.6 * p.s, 4.6 * p.s, '#ffc83d'); line(c, 7 * p.s, INK, () => { c.moveTo(k.x, k.y + 6 * p.s); c.lineTo(p.x, p.y - ROOF * p.s) })
    // The buffer it bounces off when it comes in too fast.
    c.save(); c.translate(364, 196); c.rotate(-Math.PI / 2 + 0.3); drawSpring(c, 30, 40); c.restore()
  },
  front(c, v) {
    c.fillStyle = v.dark ? '#5e3a30' : '#c98a5c'; c.fillRect(166, 194, 200, 30); poly(c, [{ x: 178, y: 180 }, { x: 360, y: 180 }, { x: 360, y: 196 }, { x: 166, y: 196 }], v.dark ? '#8a5a48' : '#f0c08c')
    c.strokeStyle = v.dark ? '#5e3a3088' : '#c98a5c88'; c.lineWidth = 1.4; for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(184 + i * 22, 180); c.lineTo(174 + i * 23.4, 196); c.stroke() }
  },
}

export const STAGES: Record<Look, Stage> = { tower, ride, cable: cableCar }
export { wall }
