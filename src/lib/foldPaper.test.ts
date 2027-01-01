import { describe, expect, it } from 'vitest'
import { apply, frames, NETS, NORMAL, plan, TURNS, variants } from './fold'
import { about, axisAngle, DIAGONAL_FOLD_MS, DIAGONAL_FOLD_TOTAL, diagonalFoldDeg, diagonalSheet, ease, lerp, mm, mv, rotX, rotY, rotZ, seen, sheets, spring, step, turnMat, type Mat, type Vec } from './foldPaper'

const close = (a: readonly number[], b: readonly number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 9))
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

describe("Fold's paper", () => {
  it('lies flat with every hinge at 0', () => {
    for (const s of NETS) sheets(s, plan(s), s.map(() => 0)).forEach((p, i) => { close(p.c, [s[i][0], s[i][1], 0]); close(p.n, [0, 0, 1]) })
  })

  it('makes the same box as the rules with every hinge at 90°, for all 11 nets every way round', () => {
    for (const n of NETS) for (const s of variants(n)) {
      const box = sheets(s, plan(s), s.map(() => 90))
      frames(s).forEach((m, i) => { close(box[i].x, apply(m, [1, 0, 0])); close(box[i].y, apply(m, [0, 1, 0])); close(box[i].n, apply(m, NORMAL.front)) })
      // Six sides, each half a square out from the middle of the box.
      const b = box[plan(s).base].c, mid: Vec = [b[0], b[1], -0.5]
      for (const p of box) close(p.c, mid.map((v, k) => v + p.n[k] / 2))
    }
  })

  it('never stretches the paper, whatever the hinges are doing', () => {
    const s = NETS[4]
    for (const p of sheets(s, plan(s), [10, 35, 60, 85, 100, 140])) {
      for (const v of [p.x, p.y, p.n]) expect(dot(v, v)).toBeCloseTo(1, 9)
      expect(dot(p.x, p.y)).toBeCloseTo(0, 9)
      expect(dot(p.x, p.n)).toBeCloseTo(0, 9)
    }
  })

  it('turns about one axis to reach any of the 24 ways a cube can stand', () => {
    for (const t of TURNS) {
      const m = turnMat(t), { axis, deg } = axisAngle(m)
      expect(deg).toBeGreaterThanOrEqual(0)
      expect(deg).toBeLessThanOrEqual(180)
      about(axis, deg).forEach((r, i) => close(r, m[i]))
    }
  })

  it('takes the short way round from any angle', () => {
    for (const d of [30, 170, 190, 330]) {
      const { axis, deg } = axisAngle(rotY(d))
      expect(deg).toBeCloseTo(d > 180 ? 360 - d : d, 6)
      about(axis, deg).forEach((r, i) => close(r, rotY(d)[i]))
    }
  })

  it('turns the way fold.ts does', () => {
    close(mv(rotX(90), [0, 0, 1]), NORMAL.top)
    close(mv(rotY(90), [0, 0, 1]), NORMAL.right)
    close(mv(rotZ(90), [1, 0, 0]), NORMAL.bottom)
    const both: Mat = mm(rotX(90), rotX(-90))
    both.forEach((r, i) => close(r, [0, 1, 2].map(j => (i === j ? 1 : 0))))
  })

  it('sees a sheet from a camera turned about a point', () => {
    const s = seen(rotY(90), { c: [2, 1, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] }, [1, 1, 0])
    close(s.c, [0, 0, -1]); close(s.n, [1, 0, 0]); close(s.y, [0, 1, 0])
  })

  it('springs overshoot a little and then settle', () => {
    const s = spring(0, 170, 10)
    s.to = 1
    let top = 0
    for (let i = 0; i < 600; i++) { step(s, 1 / 240); top = Math.max(top, s.v) }
    expect(top).toBeGreaterThan(1.02)
    expect(s.v).toBeCloseTo(1, 3)
    expect(spring(3)).toMatchObject({ v: 3, to: 3, vel: 0 })
  })

  it('eases between 0 and 1', () => {
    expect([-1, 0, 0.5, 1, 2].map(ease)).toEqual([0, 0, 0.5, 1, 1])
    expect(lerp(10, 20, 0.25)).toBe(12.5)
  })
})

describe("Word square's diagonal fold", () => {
  it('lies flat at 0° and moves only the squares below the diagonal', () => {
    for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
      close(diagonalSheet(r, c, 0).c, [c + 0.5, r + 0.5, 0])
      if (r <= c) close(diagonalSheet(r, c, 120).c, [c + 0.5, r + 0.5, 0])
    }
  })

  it('lays every flap square face down on its twin when shut', () => {
    for (let r = 1; r < 5; r++) for (let c = 0; c < r; c++) {
      const s = diagonalSheet(r, c, 180)
      close(s.c, [r + 0.5, c + 0.5, 0])
      close(s.n, [0, 0, -1])
      // Seen from the front it is the twin's square mirrored in the diagonal.
      close(s.x, [0, 1, 0]); close(s.y, [1, 0, 0])
    }
  })

  it('lifts the flap toward you on the way, never through the paper, and never stretches it', () => {
    for (const deg of [20, 60, 90, 130, 170]) for (let r = 1; r < 5; r++) for (let c = 0; c < r; c++) {
      const s = diagonalSheet(r, c, deg)
      expect(s.c[2]).toBeGreaterThan(0)
      for (const v of [s.x, s.y, s.n]) expect(dot(v, v)).toBeCloseTo(1, 9)
      expect(dot(s.x, s.y)).toBeCloseTo(0, 9)
    }
  })

  it('folds and opens in under 1.2 s, flat at both ends and shut in the middle', () => {
    expect(DIAGONAL_FOLD_TOTAL).toBeLessThan(1200)
    expect(diagonalFoldDeg(0)).toBe(0)
    expect(diagonalFoldDeg(DIAGONAL_FOLD_TOTAL)).toBe(0)
    expect(diagonalFoldDeg(DIAGONAL_FOLD_MS.down + 1)).toBe(180)
    let last = -1
    for (let t = 0; t <= DIAGONAL_FOLD_MS.down; t += 20) { const d = diagonalFoldDeg(t); expect(d).toBeGreaterThanOrEqual(last); last = d }
    // And it opens again the same way, back down to flat.
    const shut = DIAGONAL_FOLD_MS.down + DIAGONAL_FOLD_MS.hold
    for (let t = shut; t < DIAGONAL_FOLD_TOTAL; t += 20) { const d = diagonalFoldDeg(t); expect(d).toBeLessThanOrEqual(last); last = d }
    expect(diagonalFoldDeg(shut + DIAGONAL_FOLD_MS.open / 2)).toBeCloseTo(90, 6)
  })
})
