import type { Mat, V3 } from '../../components/show/solid3d'

/**
 * Just enough physics for sweets in a bowl. Each macaron is seven little balls
 * (six in a ring, one in the middle) that keep their shape: move them all,
 * push apart whatever overlaps, then put the rigid shape back as near as it
 * will go to where its balls ended up. What's left is tumbling and rattling.
 */
export interface Bowl { x: number; y: number; z: number }
/** The bowl's inside, as table.py builds it. */
export const RADIUS = 0.75, DEEP = 0.5
const G = -9.5, N = 7, STEPS = 3, LOOPS = 4, MU = 0.35

export class Macaron {
  readonly p = new Float64Array(N * 3); readonly o = new Float64Array(N * 3); readonly v = new Float64Array(N * 3)
  c: [number, number, number]; q: [number, number, number, number] = [0, 0, 0, 1]
  /** Seconds it has lain still. */ still = 0
  /** It has touched something already. */ met = false
  constructor(readonly id: number, readonly bowl: number, at: V3, speed: V3, spin: V3, tilt: V3, readonly k: number) {
    this.c = [...at]
    const l = Math.hypot(...tilt) || 1e-9, s = Math.sin(l / 2) / l; this.q = [tilt[0] * s, tilt[1] * s, tilt[2] * s, Math.cos(l / 2)]
    this.place()
    for (let i = 0; i < N; i++) { const r = [0, 1, 2].map(a => this.p[i * 3 + a] - at[a]); this.v[i * 3] = speed[0] + spin[1] * r[2] - spin[2] * r[1]; this.v[i * 3 + 1] = speed[1] + spin[2] * r[0] - spin[0] * r[2]; this.v[i * 3 + 2] = speed[2] + spin[0] * r[1] - spin[1] * r[0] }
    this.o.set(this.p)
  }
  /** The size of one of its balls. */
  get r() { return 0.12 * this.k }
  axes(): number[] { const [x, y, z, w] = this.q; return [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w), 2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)] }
  place() { const a = this.axes(), d = 0.18 * this.k; for (let i = 0; i < N; i++) { const x = i ? Math.cos(i * Math.PI / 3) * d : 0, z = i ? Math.sin(i * Math.PI / 3) * d : 0; for (const k of [0, 1, 2]) this.p[i * 3 + k] = this.c[k] + a[k] * x + a[6 + k] * z } }
  /** Finds the turn that best fits where the balls are, and puts them back in shape. */
  fit() {
    const { p, c } = this, d = 0.18 * this.k; c.fill(0)
    for (let i = 0; i < N; i++) for (const k of [0, 1, 2]) c[k] += p[i * 3 + k] / N
    const X = [0, 0, 0], Z = [0, 0, 0]
    for (let i = 1; i < N; i++) { const x = Math.cos(i * Math.PI / 3) * d, z = Math.sin(i * Math.PI / 3) * d; for (const k of [0, 1, 2]) { const e = p[i * 3 + k] - c[k]; X[k] += e * x; Z[k] += e * z } }
    for (let n = 0; n < 5; n++) {
      const a = this.axes(), w = [a[1] * X[2] - a[2] * X[1] + a[7] * Z[2] - a[8] * Z[1], a[2] * X[0] - a[0] * X[2] + a[8] * Z[0] - a[6] * Z[2], a[0] * X[1] - a[1] * X[0] + a[6] * Z[1] - a[7] * Z[0]]
      const f = 1 / (Math.abs(a[0] * X[0] + a[1] * X[1] + a[2] * X[2] + a[6] * Z[0] + a[7] * Z[1] + a[8] * Z[2]) + 1e-9), t = Math.hypot(...w) * f
      if (t < 1e-7) break
      const s = Math.sin(t / 2) * f / t, [bx, by, bz, bw] = [w[0] * s, w[1] * s, w[2] * s, Math.cos(t / 2)], [x, y, z, q] = this.q
      this.q = [bw * x + bx * q + by * z - bz * y, bw * y - bx * z + by * q + bz * x, bw * z + bx * y - by * x + bz * q, bw * q - bx * x - by * y - bz * z]
      const l = Math.hypot(...this.q); for (const k of [0, 1, 2, 3]) this.q[k] /= l
    }
    this.place()
  }
  matrix(): Mat { const a = this.axes(), k = this.k; return new Float32Array([a[0] * k, a[1] * k, a[2] * k, 0, a[3] * k, a[4] * k, a[5] * k, 0, a[6] * k, a[7] * k, a[8] * k, 0, ...this.c, 1]) }
}

export class Sweets {
  readonly all: Macaron[] = []
  /** A sweet lands on something for the first time, and how hard. */
  onLand?: (m: Macaron, hard: number) => void
  constructor(readonly bowls: readonly Bowl[]) {}
  add(m: Macaron) { this.all.push(m); this.wake(m.bowl) }
  private wake(bowl: number) { for (const m of this.all) if (m.bowl === bowl) m.still = 0 }
  /** Gives a bowl a shake. */
  shake(bowl: number, hard = 1) { this.wake(bowl); for (const m of this.all) if (m.bowl === bowl) { const x = (Math.random() - 0.5) * 1.6 * hard, y = (1.3 + Math.random() * 0.9) * hard, z = (Math.random() - 0.5) * 1.6 * hard; for (let i = 0; i < N; i++) { m.v[i * 3] += x; m.v[i * 3 + 1] += y; m.v[i * 3 + 2] += z } } }
  get resting() { return this.all.every(m => m.still > 0.4) }
  step(dt: number) { for (let s = 0; s < STEPS; s++) this.small(dt / STEPS) }
  private small(h: number) {
    const live = this.all.filter(m => m.still <= 0.4)
    if (!live.length) return
    for (const m of live) { m.o.set(m.p); for (let i = 0; i < N; i++) { m.v[i * 3 + 1] += G * h; for (const k of [0, 1, 2]) m.p[i * 3 + k] += m.v[i * 3 + k] * h } for (const k of [0, 1, 2]) m.c[k] += m.v[k] * h }
    const near: [Macaron, Macaron][] = []
    for (let i = 0; i < this.all.length; i++) for (let j = i + 1; j < this.all.length; j++) { const a = this.all[i], b = this.all[j]; if ((a.still <= 0.4 || b.still <= 0.4) && Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]) < 0.66 * a.k) near.push([a, b]) }
    for (let n = 0; n < LOOPS; n++) {
      for (const [a, b] of near) this.apart(a, b)
      for (const m of live) { this.walls(m); m.fit() }
    }
    for (const m of live) {
      let fast = 0
      for (let i = 0; i < N * 3; i++) { m.v[i] = (m.p[i] - m.o[i]) / h * 0.9955; fast = Math.max(fast, Math.abs(m.v[i])) }
      if (fast < 0.2) { m.still += h; for (let i = 0; i < N * 3; i++) m.v[i] *= 0.9 } else m.still = 0
    }
  }
  private hit(m: Macaron) { if (m.met) return; m.met = true; this.onLand?.(m, Math.min(1, Math.hypot(m.v[0], m.v[1], m.v[2]) / 4)) }
  private apart(a: Macaron, b: Macaron) {
    const r = a.r + b.r
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const dx = a.p[i * 3] - b.p[j * 3], dy = a.p[i * 3 + 1] - b.p[j * 3 + 1], dz = a.p[i * 3 + 2] - b.p[j * 3 + 2], d2 = dx * dx + dy * dy + dz * dz
      if (d2 >= r * r || d2 < 1e-12) continue
      const d = Math.sqrt(d2), push = (r - d) / d, sa = a.still > 0.4 ? 0 : b.still > 0.4 ? 1 : 0.5, sb = 1 - sa
      if (!a.met) this.hit(a); if (!b.met) this.hit(b)
      // Hit hard enough, a sleeper wakes up.
      if ((!sa || !sb) && Math.hypot(...(sa ? a.v : b.v).slice(0, 3)) > 0.5) { a.still = b.still = 0 }
      const n = [dx / d, dy / d, dz / d], slip = [0, 1, 2].map(k => (a.p[i * 3 + k] - a.o[i * 3 + k]) - (b.p[j * 3 + k] - b.o[j * 3 + k])), along = slip[0] * n[0] + slip[1] * n[1] + slip[2] * n[2]
      for (const k of [0, 1, 2]) { const rub = (slip[k] - along * n[k]) * MU * 0.5, e = n[k] * push * d; a.p[i * 3 + k] += (e - rub) * sa; b.p[j * 3 + k] -= (e - rub) * sb }
    }
  }
  private walls(m: Macaron) {
    const b = this.bowls[m.bowl], cy = b.y + RADIUS, r = m.r, rim = b.y + DEEP, inside = Math.hypot(m.c[0] - b.x, m.c[1] - cy, m.c[2] - b.z) < RADIUS || (m.c[1] > rim - 0.05 && Math.hypot(m.c[0] - b.x, m.c[2] - b.z) < 0.78)
    for (let i = 0; i < N; i++) {
      const j = i * 3, dx = m.p[j] - b.x, dy = m.p[j + 1] - cy, dz = m.p[j + 2] - b.z, d = Math.hypot(dx, dy, dz)
      let n: number[] | null = null, deep = 0
      if (m.p[j + 1] < rim + r * 0.5) { if (inside && d > RADIUS - r) { n = [-dx / d, -dy / d, -dz / d]; deep = d - (RADIUS - r) } else if (!inside && d < RADIUS + 0.05 + r) { n = [dx / d, dy / d, dz / d]; deep = RADIUS + 0.05 + r - d } }
      // Nobody loses a sweet they've won: over the rim there's a wall you can't see.
      const out = Math.hypot(dx, dz); if (!n && m.c[1] > rim - 0.1 && inside && out > 0.7 - r) { n = [-dx / out, 0, -dz / out]; deep = out - (0.7 - r) }
      if (!n && m.p[j + 1] < r && Math.hypot(m.p[j] / 2.95, m.p[j + 2] / 2.6) < 1) { n = [0, 1, 0]; deep = r - m.p[j + 1] }
      if (!n) continue
      this.hit(m)
      const s = [0, 1, 2].map(k => m.p[j + k] - m.o[j + k]), along = s[0] * n[0] + s[1] * n[1] + s[2] * n[2]
      for (const k of [0, 1, 2]) m.p[j + k] += n[k] * deep - (s[k] - along * n[k]) * MU
    }
  }
}
