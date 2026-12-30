/**
 * How water sits in a jug and how far a jug must tip to let it out. All of it
 * is plain geometry on a rectangle `w` wide and `h` high, so a jug standing
 * still always shows its exact amount: `f` full means water `f * h` high.
 *
 * Points are in the jug's own frame: x from -w/2 to w/2, y up from its base.
 */
export interface P { x: number; y: number }

const area = (q: readonly P[]) => { let a = 0; for (let i = 0; i < q.length; i++) { const p = q[i], n = q[(i + 1) % q.length]; a += p.x * n.y - n.x * p.y } return Math.abs(a) / 2 }

/** The part of the jug under a surface that leans by `a` and lies `d` from the middle of the base, and the two points where the surface meets the glass. */
function under(w: number, h: number, a: number, d: number) {
  const nx = -Math.sin(a), ny = Math.cos(a), box: P[] = [{ x: -w / 2, y: 0 }, { x: w / 2, y: 0 }, { x: w / 2, y: h }, { x: -w / 2, y: h }]
  const q: P[] = [], cut: P[] = []
  for (let i = 0; i < 4; i++) {
    const p = box[i], n = box[(i + 1) % 4], dp = p.x * nx + p.y * ny - d, dn = n.x * nx + n.y * ny - d
    if (dp <= 0) q.push(p)
    if (dp <= 0 !== dn <= 0) { const k = dp / (dp - dn), m = { x: p.x + (n.x - p.x) * k, y: p.y + (n.y - p.y) * k }; q.push(m); cut.push(m) }
  }
  return { q, cut }
}

/**
 * The surface of water filling `f` (0 to 1) of a jug when it leans by `a` to
 * the jug's base (up toward the right when positive). Returns its two ends,
 * left one first, or null when there is no surface to see.
 */
export function surface(w: number, h: number, f: number, a: number): [P, P] | null {
  if (f <= 0) return null
  if (Math.abs(a) < 1e-4) return [{ x: -w / 2, y: f * h }, { x: w / 2, y: f * h }]
  let lo = -w - h, hi = w + h
  for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (area(under(w, h, a, m).q) < f * w * h) lo = m; else hi = m }
  const { cut } = under(w, h, a, (lo + hi) / 2)
  if (cut.length < 2) return null
  // Along the surface, so it doesn't swap ends when the jug lies on its side.
  const along = (p: P) => p.x * Math.cos(a) + p.y * Math.sin(a)
  return along(cut[0]) < along(cut[1]) ? [cut[0], cut[1]] : [cut[1], cut[0]]
}

/** How far a jug must tip, in radians, before water filling `f` of it reaches its lip: 0 when it is full, lying down when it is empty. */
export const tipFor = (w: number, h: number, f: number) => (f >= 0.5 ? Math.atan((2 * h * (1 - f)) / w) : f <= 0 ? Math.PI / 2 : Math.atan(h / (2 * w * f)))

/** The most a surface can lean without reaching the rim, or the base showing dry. */
export const mostLean = (w: number, h: number, f: number) => Math.atan((2 * h * Math.min(f, 1 - f)) / w)
