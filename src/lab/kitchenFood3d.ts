import type { Food } from '../lib/kitchen'
import { box, cut, mul, put, rgb, spun, type Finish, type Mat, type Painter, type Solid } from './solid3d'

/** Every dish as solids, before and after the knife, the pan and the oven. Lab only. */
export type Did = readonly [boolean, boolean, boolean]
const APPLE = spun('apple', [[0, -0.36], [0.12, -0.39], [0.28, -0.33], [0.4, -0.14], [0.44, 0.08], [0.38, 0.27], [0.24, 0.36], [0.1, 0.34], [0, 0.26]])
const ROOT = spun('root', [[0, -0.62], [0.06, -0.58], [0.13, -0.35], [0.2, 0], [0.26, 0.26], [0.25, 0.38], [0.16, 0.45], [0, 0.46]])
const TIN = spun('tin', [[0, 0], [0.36, 0], [0.38, 0.02], [0.5, 0.24], [0.54, 0.26], [0.5, 0.28], [0, 0.28]])
const ROUND = spun('round', [[0, -0.07], [0.44, -0.07], [0.5, -0.03], [0.52, 0.03], [0.48, 0.08], [0.42, 0.06], [0, 0.05]])
const TAIL = cut('tail', [[0.02, 0.06], [0.34, 0.27], [0.27, 0], [0.34, -0.27], [0.02, -0.06]], 0.05)
const INSIDE: Record<Food, string> = { pizza: '#ffd98a', carrot: '#ffb765', pie: '#fff3cf', bread: '#fff1d0', steak: '#e8778a', potato: '#ffe9ad', fish: '#ffd2c2' }

/** Draws a dish standing at `m`. `gap` pulls its slices apart (0 is whole). */
export function food(P: Painter, m: Mat, kind: Food, [chopped, fried, baked]: Did, gap = chopped ? 1 : 0) {
  const parts: [Solid, Mat, string, Finish?][] = [], O = put(ID, 0, 0, 0)
  const add = (s: Solid, l: Mat, c: string, f?: Finish) => parts.push([s, l, c, f])
  if (kind === 'pizza') {
    const T = put(O, 0, 0.34, 0, 0.95)
    add(ROUND, T, baked ? '#e39a3b' : '#f9e2b4'); add('can', put(T, 0, 0.03, 0, 0, 0, 0, 0.42, 0.045, 0.42), baked ? '#ffbe3d' : '#f0583f')
    for (const [x, z] of [[-0.18, -0.16], [0.17, -0.19], [0.24, 0.1], [-0.24, 0.12], [0.01, 0.25], [0, 0]]) add('can', put(T, x, 0.06, z, 0, 0, 0, 0.09, 0.04, 0.09), baked ? '#c8322a' : '#e8604a')
    for (const [x, z] of [[-0.05, -0.29], [0.31, -0.05], [-0.33, -0.05], [0.13, 0.13]]) add('ball', put(T, x, 0.08, z, 0, 0.6, 0, 0.06, 0.03, 0.035), '#3fae55')
  } else if (kind === 'carrot') {
    const T = put(O, 0.02, 0.27, 0, 0.12, 0, -1.25)
    add(ROOT, T, fried ? '#d9691a' : '#ff8a2b')
    for (const y of [0.22, 0.02, -0.2]) add('can', put(T, 0, y, 0, 0, 0, 0, 0.245 + (y - 0.22) * 0.18, 0.02, 0.245 + (y - 0.22) * 0.18), fried ? '#a34a10' : '#e8701c')
    for (const a of [-0.5, 0, 0.5]) add('ball', put(put(T, 0, 0.44, 0, 0, 0, a), 0, 0.18, 0, 0, 0, 0, 0.07, 0.2, 0.05), '#4cbb4f')
  } else if (kind === 'pie') {
    if (baked) {
      add(TIN, put(O, 0, 0, 0), '#bfcbe2', { shine: 1 }); add('lid', put(O, 0, 0.26, 0, 0, 0, 0, 0.5, 0.3, 0.5), '#eeb055')
      for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; add('ball', put(O, Math.cos(a) * 0.47, 0.28, Math.sin(a) * 0.47, 0, 0, 0, 0.1, 0.07, 0.1), '#dd9438') }
      for (const a of [0, 1.05, 2.1]) add(box(0.19, 0.03, 0.03, 0.03), put(O, 0, 0.55, 0, 0, a, 0), '#a8542a')
    } else {
      add(APPLE, put(O, 0, 0.39, 0), fried ? '#d98a35' : '#f0384e', { shine: 0.9 }); add('can', put(O, 0, 0.64, 0, 0, 0, -0.25, 0.03, 0.2, 0.03), '#7a4a22'); add('ball', put(O, 0.16, 0.78, 0, 0, 0.3, 0.45, 0.15, 0.035, 0.08), '#4cbb4f')
    }
  } else if (kind === 'bread') {
    const c = baked ? '#dc9240' : '#fbe9c6'
    add(box(0.46, 0.2, 0.3, 0.14), put(O, 0, 0.2, 0), c); for (const x of [-0.24, 0, 0.24]) add('ball', put(O, x, 0.36, 0, 0, 0, 0, 0.26, 0.21, 0.31), c)
    for (const x of [-0.24, 0, 0.24]) add(box(0.025, 0.02, 0.17, 0.02), put(O, x, 0.565, 0, 0, 0.5), baked ? '#ffe0a3' : '#ecd19c')
  } else if (kind === 'steak') {
    const c = fried ? '#8e4a2a' : baked ? '#b9684a' : '#f2546d', T = put(O, 0, 0.32, 0, 0.75)
    add(box(0.47, 0.11, 0.33, 0.11), put(T, 0, 0, 0), fried || baked ? '#e8bd8c' : '#ffe3e0'); add(box(0.41, 0.12, 0.27, 0.1), put(T, 0.02, 0.03, 0.02), c, { shine: 0.7 })
    add('can', put(T, -0.2, 0.08, -0.02, 0, 0, 0, 0.12, 0.09, 0.12), '#fff4e2'); add('can', put(T, -0.2, 0.09, -0.02, 0, 0, 0, 0.06, 0.09, 0.06), '#e0a088')
    if (fried) for (const x of [0.02, 0.16, 0.3]) add(box(0.025, 0.02, 0.2, 0.02), put(T, x, 0.15, 0.02, 0, 0.35), '#55250f')
  } else if (kind === 'potato') {
    const c = fried ? '#c98233' : baked ? '#d69a4c' : '#e9c88f'
    add('ball', put(O, -0.1, 0.33, 0, 0, 0, 0.2, 0.38, 0.33, 0.32), c); add('ball', put(O, 0.16, 0.35, 0, 0, 0, -0.1, 0.32, 0.29, 0.3), c)
    for (const [x, y] of [[-0.24, 0.42], [0.2, 0.44], [-0.02, 0.24], [0.33, 0.27]]) add('ball', put(O, x, y, 0.27, 0, 0, 0, 0.035), '#9a6b34')
    if (fried) { add('ball', put(O, 0, 0.6, 0, 0, 0, 0, 0.23, 0.08, 0.21), '#fff8df'); add(box(0.09, 0.05, 0.08, 0.02), put(O, 0, 0.69, 0, 0, 0.5), '#ffd84d') }
  } else {
    const c = fried ? '#e29a3f' : '#58b7ef', d = fried ? '#a8621c' : '#2f8bd0'
    add('ball', put(O, -0.06, 0.36, 0, 0, 0, 0, 0.42, 0.29, 0.2), c, { shine: 0.8 }); add(TAIL, put(O, 0.28, 0.36, 0), d); add('ball', put(O, -0.04, 0.63, 0, 0, 0, -0.3, 0.2, 0.09, 0.04), d)
    for (const z of [-1, 1]) { add('ball', put(O, -0.3, 0.42, z * 0.15, 0, 0, 0, 0.07), '#ffffff'); add('ball', put(O, -0.32, 0.42, z * 0.205, 0, 0, 0, 0.035), '#2a1f5c'); add('ball', put(O, 0.02, 0.31, z * 0.19, 0, 0, 0.5, 0.13, 0.07, 0.04), d) }
  }
  const whole = gap <= 0.01 || (kind === 'pie' && baked)
  for (const i of whole ? [0] : [-1, 0, 1]) {
    const at = whole ? m : put(m, i * 0.1 * gap, 0, 0, 0, 0, -i * 0.09 * gap)
    for (const [s, l, c, f] of parts) P.draw(s, mul(at, l), c, whole ? f : { ...f, slice: { by: [l[0], l[4], l[8], l[12]], from: i < 0 ? -9 : i ? 0.15 : -0.15, to: i > 0 ? 9 : i ? -0.15 : 0.15, inside: rgb(INSIDE[kind]) } })
  }
}
const ID = put(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 0, 0, 0)
