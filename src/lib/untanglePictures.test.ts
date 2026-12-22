import { describe, expect, it } from 'vitest'
import { seeded } from './rng'
import { crosses, EDGE, generate, isUntangled, LEVELS, R, RULES, runsOver, SIZE, tangles } from './untangle'
import { PICTURE_SHARE, PICTURES, pickPicture, pictureById, pictureName, picturesFor } from './untanglePictures'

/** Whether every dot can be reached from dot 0 along the lines. */
function connected(n: number, edges: readonly (readonly [number, number])[]) {
  const seen = new Set([0]), q = [0]
  for (let k = 0; k < q.length; k++) for (const [u, v] of edges) {
    if (u === q[k] && !seen.has(v)) { seen.add(v); q.push(v) }
    if (v === q[k] && !seen.has(u)) { seen.add(u); q.push(u) }
  }
  return seen.size === n
}

/** The big levels have none yet. */
const WITH_PICTURES = LEVELS.filter(l => l !== 'Expert' && l !== 'Master')

describe('untangle pictures: every drawing is a fair solution', () => {
  it('has at least six pictures for each level, with unique ids', () => {
    for (const level of WITH_PICTURES) expect(picturesFor(level).length).toBeGreaterThanOrEqual(6)
    expect(new Set(PICTURES.map(p => p.id)).size).toBe(PICTURES.length)
  })

  it('fits its level: dot count, line range, whole points on the board, no repeated lines', () => {
    for (const p of PICTURES) {
      const r = RULES[p.level]
      expect(p.pts, p.id).toHaveLength(r.n)
      expect(p.edges.length, p.id).toBeGreaterThanOrEqual(r.lines[0])
      expect(p.edges.length, p.id).toBeLessThanOrEqual(r.lines[1])
      for (const q of p.pts) {
        expect(Number.isInteger(q.x) && Number.isInteger(q.y), p.id).toBe(true)
        expect(Math.min(q.x, q.y), p.id).toBeGreaterThanOrEqual(EDGE)
        expect(Math.max(q.x, q.y), p.id).toBeLessThanOrEqual(SIZE - EDGE)
      }
      const keys = p.edges.map(([u, v]) => `${Math.min(u, v)}-${Math.max(u, v)}`)
      expect(new Set(keys).size, p.id).toBe(keys.length)
      for (const [u, v] of p.edges) { expect(u, p.id).not.toBe(v); expect(Math.max(u, v), p.id).toBeLessThan(r.n) }
    }
  })

  it('has no two lines crossing and no line running over another dot', () => {
    for (const p of PICTURES) {
      const { pts, edges } = p
      edges.forEach(([u, v], i) => {
        for (let j = i + 1; j < edges.length; j++) {
          const [s, t] = edges[j]
          if (u !== s && u !== t && v !== s && v !== t) expect(crosses(pts[u], pts[v], pts[s], pts[t]), `${p.id} ${i} ${j}`).toBe(false)
        }
        pts.forEach((q, w) => { if (w !== u && w !== v) expect(runsOver(q, pts[u], pts[v]), `${p.id} line ${i} dot ${w}`).toBe(false) })
      })
      expect(isUntangled(edges, pts), p.id).toBe(true)
    }
  })

  it('is one connected network with every dot on two lines or more, and dots well apart', () => {
    for (const p of PICTURES) {
      expect(connected(p.pts.length, p.edges), p.id).toBe(true)
      const deg = p.pts.map((_, v) => p.edges.filter(e => e.includes(v)).length)
      expect(Math.min(...deg), p.id).toBeGreaterThanOrEqual(2)
      for (let a = 0; a < p.pts.length; a++) for (let b = a + 1; b < p.pts.length; b++) {
        expect(Math.hypot(p.pts[a].x - p.pts[b].x, p.pts[a].y - p.pts[b].y), `${p.id} ${a} ${b}`).toBeGreaterThan(3 * R)
      }
    }
  })

  it('fills only real dots, in loops of three or more', () => {
    for (const p of PICTURES) for (const f of p.fills) {
      expect(f.loop.length, p.id).toBeGreaterThanOrEqual(3)
      for (const v of f.loop) expect(v >= 0 && v < p.pts.length, p.id).toBe(true)
    }
  })
})

describe('untangle pictures: dealing', () => {
  it('deals each picture tangled to the level minimum, solvable, with the picture as the proof', () => {
    for (const p of PICTURES) for (let k = 0; k < 5; k++) {
      const b = generate(p.level, seeded(500 + k), undefined, { picture: p.id })
      expect(b.picture).toBe(p.id)
      expect(b.proof).toBeNull()
      expect(b.solution).toEqual(p.pts)
      expect(b.edges).toEqual(p.edges)
      expect(tangles(b.edges, b.start).count, p.id).toBeGreaterThanOrEqual(RULES[p.level].minTangles)
    }
  })

  it('makes about one board in three that can be done a picture, and never one that can\'t', () => {
    for (const level of WITH_PICTURES) {
      let pics = 0
      for (let k = 0; k < 300; k++) if (generate(level, seeded(2000 + k), false).picture) pics++
      expect(Math.abs(pics / 300 - PICTURE_SHARE), level).toBeLessThan(0.08)
      for (let k = 0; k < 40; k++) expect(generate(level, seeded(3000 + k), true).picture).toBeNull()
    }
  })

  it('prefers a picture not in the gallery yet, and any once all are found', () => {
    const learn = picturesFor('Learn'), last = learn[learn.length - 1]
    const found = new Set(learn.slice(0, -1).map(p => p.id))
    for (let k = 0; k < 20; k++) expect(pickPicture('Learn', seeded(k), found)?.id).toBe(last.id)
    const all = new Set(learn.map(p => p.id))
    const seen = new Set(Array.from({ length: 60 }, (_, k) => pickPicture('Learn', seeded(k), all)?.id))
    expect(seen.size).toBe(learn.length)
  })

  it('locks in the seeded choice', () => {
    const picks = Array.from({ length: 12 }, (_, k) => generate('Learn', seeded(40 + k), false).picture)
    expect(picks).toEqual(LOCKED)
  })

  it('finds pictures by id and names them', () => {
    expect(pictureById('owl')?.level).toBe('Hard')
    expect(pictureById('nope')).toBeNull()
    expect(pictureName(pictureById('owl')!)).toBe('an owl')
    expect(pictureName(pictureById('house')!)).toBe('a house')
  })
})

const LOCKED: (string | null)[] = [null, null, null, null, null, 'tree', 'tree', null, null, null, null, 'house']
