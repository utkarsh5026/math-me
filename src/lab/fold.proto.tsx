import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi, type Mood } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import type { HowToStep, Shot } from '../lib/howto'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Fold prototype (roadmap Next up #9): cube nets. You see a cube with three
 * faces showing and a few flat nets; tap the one that folds into it, then
 * watch it fold up in 3D and turn to match. A wrong net folds too, and the
 * fold shows why it fails: two of the colours land on opposite faces, or it
 * comes out the mirror way round.
 *
 * Throwaway lab page: the rules live in this file and move to src/lib/fold.ts
 * with tests when the mode is built. Nothing here touches storage, XP or the
 * real game list.
 *
 * Three directions to compare:
 * - Pick the net (my pick): the cube and 3 nets (4 on Hard).
 * - Opposite: one net, Pi sits on one square; tap the square that lands opposite.
 * - Does it fold?: a shape of six squares; say whether it folds into a cube.
 *
 * Checked out of tree: of the 35 shapes made of six squares, exactly 11 fold
 * into a cube; a net flipped left to right never makes a cube with three
 * different colours showing (3000 tries); 300 rounds per level each have
 * exactly one net that works, and every wrong net fails for the reason its
 * level promises.
 */


type Sq = readonly [number, number] // [column, row]
type V3 = readonly [number, number, number]
type M3 = readonly number[] // 3x3, row-major
type Dir = 'r' | 'l' | 'u' | 'd'

const mul = (a: M3, b: M3): M3 => {
  const o: number[] = []
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j])
  return o
}
const app = (m: M3, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]
const eq = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
const I: M3 = [1, 0, 0, 0, 1, 0, 0, 0, 1]
// CSS conventions: x right, y down, z toward the viewer. A quarter turn is cos 0, sin ±1.
const ry = (s: number): M3 => [0, 0, s, 0, 1, 0, -s, 0, 0] // rotateY(s·90deg)
const rx = (s: number): M3 => [1, 0, 0, 0, 0, -s, 0, s, 0] // rotateX(s·90deg)
const rot = (axis: 'x' | 'y' | 'z', q: number): M3 => {
  const c = [1, 0, -1, 0][((q % 4) + 4) % 4], s = [0, 1, 0, -1][((q % 4) + 4) % 4]
  if (axis === 'x') return [1, 0, 0, 0, c, -s, 0, s, c]
  if (axis === 'y') return [c, 0, s, 0, 1, 0, -s, 0, c]
  return [c, -s, 0, s, c, 0, 0, 0, 1]
}
/** The hinge turn that folds a square away from the viewer, in its parent's frame (the CSS rotate the page uses). */
const HINGE: Record<Dir, { m: M3; css: string; d: Sq }> = {
  r: { m: ry(1), css: 'rotateY', d: [1, 0] },
  l: { m: ry(-1), css: 'rotateY', d: [-1, 0] },
  u: { m: rx(1), css: 'rotateX', d: [0, -1] },
  d: { m: rx(-1), css: 'rotateX', d: [0, 1] },
}
const HINGE_SIGN: Record<Dir, number> = { r: 1, l: -1, u: 1, d: -1 }

type Face = 'front' | 'back' | 'right' | 'left' | 'top' | 'bottom'
const NORMAL: Record<Face, V3> = { front: [0, 0, 1], back: [0, 0, -1], right: [1, 0, 0], left: [-1, 0, 0], top: [0, -1, 0], bottom: [0, 1, 0] }
const faceOf = (n: V3): Face => (Object.keys(NORMAL) as Face[]).find(f => eq(NORMAL[f], n))!

/** A folding plan: which square is the base (it stays facing you) and, for every other square, its parent and the hinge direction. */
type Tree = { base: number; parent: number[]; dir: (Dir | null)[]; depth: number[] }
function tree(sqs: readonly Sq[], base = centreSquare(sqs)): Tree {
  const parent = sqs.map(() => -1), dir: (Dir | null)[] = sqs.map(() => null), depth = sqs.map(() => 0)
  const seen = new Set([base]), q = [base]
  while (q.length) {
    const i = q.shift()!
    for (const k of ['r', 'l', 'u', 'd'] as Dir[]) {
      const [dx, dy] = HINGE[k].d
      const j = sqs.findIndex(s => s[0] === sqs[i][0] + dx && s[1] === sqs[i][1] + dy)
      if (j < 0 || seen.has(j)) continue
      seen.add(j); parent[j] = i; dir[j] = k; depth[j] = depth[i] + 1; q.push(j)
    }
  }
  return { base, parent, dir, depth }
}
/** The square nearest the middle of the net: it stays put and the rest fold around it. */
function centreSquare(sqs: readonly Sq[]): number {
  const cx = sqs.reduce((t, s) => t + s[0], 0) / sqs.length, cy = sqs.reduce((t, s) => t + s[1], 0) / sqs.length
  let best = 0
  sqs.forEach((s, i) => { if (Math.hypot(s[0] - cx, s[1] - cy) < Math.hypot(sqs[best][0] - cx, sqs[best][1] - cy) - 1e-9) best = i })
  return best
}
/** Where each square ends up when the net is folded: the cube face it lands on and which way its "up" points. */
function fold(sqs: readonly Sq[], t: Tree = tree(sqs)): { normal: V3; up: V3 }[] {
  const ms: M3[] = sqs.map(() => I)
  const order = sqs.map((_, i) => i).sort((a, b) => t.depth[a] - t.depth[b])
  for (const i of order) if (i !== t.base) ms[i] = mul(ms[t.parent[i]], HINGE[t.dir[i]!].m)
  return ms.map(m => ({ normal: app(m, [0, 0, 1]), up: app(m, [0, -1, 0]) }))
}
/** A hexomino is a cube net when its six squares land on six different faces. */
const isNet = (sqs: readonly Sq[]) => new Set(fold(sqs).map(f => faceOf(f.normal))).size === 6

/* ---- Shapes ---- */
const norm = (sqs: Sq[]): Sq[] => {
  const mx = Math.min(...sqs.map(s => s[0])), my = Math.min(...sqs.map(s => s[1]))
  return sqs.map(s => [s[0] - mx, s[1] - my] as Sq).sort((a, b) => a[1] - b[1] || a[0] - b[0])
}
const key = (sqs: readonly Sq[]) => sqs.map(s => s.join(',')).join(' ')
/** The 8 ways to turn or flip a shape. */
const variants = (sqs: readonly Sq[]): Sq[][] => {
  const out: Sq[][] = [], seen = new Set<string>()
  for (let m = 0; m < 2; m++) for (let r = 0; r < 4; r++) {
    const v = norm(sqs.map(([x, y]) => {
      let a = m ? -x : x, b = y
      for (let k = 0; k < r; k++) [a, b] = [-b, a]
      return [a, b] as Sq
    }))
    if (!seen.has(key(v))) { seen.add(key(v)); out.push(v) }
  }
  return out
}
const canon = (sqs: readonly Sq[]) => variants(sqs).map(key).sort()[0]
/** All 35 free hexominoes, built by growing one square at a time. */
function hexominoes(): Sq[][] {
  let level = new Map<string, Sq[]>([['0,0', [[0, 0]]]])
  for (let n = 2; n <= 6; n++) {
    const next = new Map<string, Sq[]>()
    for (const sqs of level.values()) for (const [x, y] of sqs) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c: Sq = [x + dx, y + dy]
      if (sqs.some(s => s[0] === c[0] && s[1] === c[1])) continue
      const v = norm([...sqs, c]), k = canon(v)
      if (!next.has(k)) next.set(k, v)
    }
    level = next
  }
  return [...level.values()]
}
const ALL = hexominoes()
const NETS = ALL.filter(isNet)
const NOT_NETS = ALL.filter(s => !isNet(s))
const has2x2 = (sqs: readonly Sq[]) => sqs.some(([x, y]) => [[1, 0], [0, 1], [1, 1]].every(([dx, dy]) => sqs.some(s => s[0] === x + dx && s[1] === y + dy)))

/* ---- Rotations of the cube ---- */
/** The 24 ways to turn a cube, as matrices and as the CSS turns (rotateY, rotateX, rotateZ in quarter turns) that make them. */
const TURNS: { m: M3; q: [number, number, number] }[] = (() => {
  const out: { m: M3; q: [number, number, number] }[] = []
  const qs = [0, 1, -1, 2]
  const cand: [number, number, number][] = []
  for (const a of qs) for (const b of qs) for (const c of qs) cand.push([a, b, c])
  cand.sort((p, q) => p.reduce((t, x) => t + Math.abs(x), 0) - q.reduce((t, x) => t + Math.abs(x), 0))
  for (const q of cand) {
    const m = mul(mul(rot('y', q[0]), rot('x', q[1])), rot('z', q[2]))
    if (!out.some(o => o.m.join() === m.join())) out.push({ m, q })
  }
  return out
})()

/* ---- Painted cubes ---- */
/** A face's paint: a colour, and for Hard a mark near one edge (its direction, as a vector on the face). */
type Paint = { c: number; mark: number | null } // mark: quarter turns clockwise from the square's top edge
type Piece = { sqs: Sq[]; paint: Paint[] }
const markVec = (k: number): V3 => [[0, -1, 0], [1, 0, 0], [0, 1, 0], [-1, 0, 0]][k] as unknown as V3
type Painted = { normal: V3; c: number; mark: V3 | null }[]
function painted(p: Piece): Painted {
  const t = tree(p.sqs), f = fold(p.sqs, t)
  // The mark's direction in 3D: the square's own frame, folded with it.
  const ms: M3[] = p.sqs.map(() => I)
  const order = p.sqs.map((_, i) => i).sort((a, b) => t.depth[a] - t.depth[b])
  for (const i of order) if (i !== t.base) ms[i] = mul(ms[t.parent[i]], HINGE[t.dir[i]!].m)
  return p.sqs.map((_, i) => ({ normal: f[i].normal, c: p.paint[i].c, mark: p.paint[i].mark === null ? null : app(ms[i], markVec(p.paint[i].mark!)) }))
}
/** The three faces you see on the shown cube. */
const SHOWN: Face[] = ['front', 'top', 'right']
type View = { face: Face; c: number; mark: V3 | null }[]
function look(cube: Painted, turn: M3): View {
  return SHOWN.map(face => {
    const s = cube.find(x => eq(app(turn, x.normal), NORMAL[face]))!
    return { face, c: s.c, mark: s.mark ? app(turn, s.mark) : null }
  })
}
const sameView = (a: View, b: View) => a.every((x, i) => x.c === b[i].c && ((x.mark === null && b[i].mark === null) || (!!x.mark && !!b[i].mark && eq(x.mark, b[i].mark!))))
/** Every turn of the folded piece that shows exactly this view (empty: the piece can't make it). */
const turnsShowing = (p: Piece, v: View) => { const cube = painted(p); return TURNS.filter(t => sameView(look(cube, t.m), v)) }
const makes = (p: Piece, v: View) => turnsShowing(p, v).length > 0

/** Why a piece can't make the view: two shown colours land opposite, the right order is mirrored, or a mark points the wrong way. */
type Why = 'ok' | 'opposite' | 'mirror' | 'mark'
function why(p: Piece, v: View): Why {
  if (makes(p, v)) return 'ok'
  const cube = painted(p)
  const where = (c: number) => cube.find(x => x.c === c)!.normal
  const cs = v.map(x => x.c)
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const a = where(cs[i]), b = where(cs[j]); if (a[0] === -b[0] && a[1] === -b[1] && a[2] === -b[2]) return 'opposite' }
  const colourOnly = v.map(x => ({ ...x, mark: null }))
  const plain = { sqs: p.sqs, paint: p.paint.map(q => ({ ...q, mark: null })) }
  return makes(plain, colourOnly) ? 'mark' : 'mirror'
}
/** The turn to show after a pick: the whole view if the piece makes it, else front and top matched (or just front). */
function revealTurn(p: Piece, v: View) {
  const cube = painted(p)
  const ok = turnsShowing(p, v)
  if (ok.length) return ok[0]
  const score = (t: (typeof TURNS)[number]) => { const l = look(cube, t.m); return (l[0].c === v[0].c ? 4 : 0) + (l[1].c === v[1].c ? 2 : 0) + (l[2].c === v[2].c ? 1 : 0) }
  return [...TURNS].sort((a, b) => score(b) - score(a))[0]
}

/* ---- Rounds ---- */
type Level = 'easy' | 'normal' | 'hard'
type Rand = () => number
const rng = (seed: number): Rand => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 }
const pickOne = <T,>(r: Rand, xs: readonly T[]) => xs[Math.floor(r() * xs.length)]
const shuffled = <T,>(r: Rand, xs: readonly T[]) => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const randomShape = (r: Rand, pool: readonly Sq[][] = NETS) => pickOne(r, variants(pickOne(r, pool)))
const randomPaint = (r: Rand, marks: boolean): Paint[] => shuffled(r, [0, 1, 2, 3, 4, 5]).map(c => ({ c, mark: marks ? Math.floor(r() * 4) : null }))

type Round = { view: View; turn: (typeof TURNS)[number]; options: Piece[]; answer: number; why: Why[] }
/** What each level's wrong nets are. Easy: two shown colours land opposite. Normal: also mirror images. Hard: marks too. */
const WRONG: Record<Level, Why[][]> = {
  easy: [['opposite', 'opposite']],
  normal: [['mirror', 'opposite'], ['mirror', 'mirror']],
  hard: [['mark', 'mirror', 'opposite'], ['mark', 'mark', 'mirror']],
}
function makeRound(level: Level, r: Rand): Round {
  const marks = level === 'hard'
  const answer: Piece = { sqs: randomShape(r), paint: randomPaint(r, marks) }
  const turn = pickOne(r, TURNS)
  const view = look(painted(answer), turn.m)
  const used = new Set([canon(answer.sqs)])
  const wrongs: Piece[] = [], whys: Why[] = []
  for (const want of pickOne(r, WRONG[level])) {
    for (let tries = 0; ; tries++) {
      // A fresh shape when one is left, so the nets look different from each other.
      const base = NETS.filter(s => !used.has(canon(s)))
      const sqs = randomShape(r, base.length ? base : NETS)
      let p: Piece = { sqs, paint: randomPaint(r, marks) }
      if (want === 'mark') {
        // Same colours as a piece that makes the view, then marks until one points the wrong way.
        if (why({ sqs, paint: p.paint.map(q => ({ ...q, mark: null })) }, view.map(v => ({ ...v, mark: null }))) !== 'ok') continue
        p = { sqs, paint: p.paint.map(q => ({ ...q, mark: Math.floor(r() * 4) })) }
      }
      if (why(p, view) === want) { wrongs.push(p); whys.push(want); used.add(canon(sqs)); break }
      if (tries > 2000) throw new Error('no ' + want)
    }
  }
  const at = Math.floor(r() * (wrongs.length + 1))
  const options = [...wrongs.slice(0, at), answer, ...wrongs.slice(at)]
  return { view, turn, options, answer: at, why: [...whys.slice(0, at), 'ok', ...whys.slice(at)] }
}

/* ---------- Proposed sounds (a local helper in sound.ts's style; they move into sfx when the mode is built) ---------- */

let actx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  let on = false
  try { on = getData().sound } catch { on = false }
  if (!on || typeof window === 'undefined') return
  const c = (actx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const foldSfx = {
  /** Each flap folding up: a papery tick that falls 1400 to 800 Hz, one per flap, 35 ms apart and a little lower each time. */
  crease(flaps = 5) { for (let i = 0; i < Math.min(flaps, 6); i++) note(1400 - i * 90, i * 0.035, 0.05, 'triangle', 0.05, 800 - i * 40) },
}

/* ---------- Pieces ---------- */

/** The six face colours, each with its own symbol so colour isn't the only way to tell them apart. */
const COLS = ['violet', 'mint', 'sun', 'pink', 'sky', 'coral'] as const
const NAMES = ['purple', 'green', 'yellow', 'pink', 'blue', 'red']
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

function Glyph({ k, size }: { k: number; size: number }) {
  const ink = 'rgb(42 31 92 / .55)'
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className="block">
      {k === 0 ? <circle cx={10} cy={10} r={5.5} fill={ink} />
        : k === 1 ? <circle cx={10} cy={10} r={5} fill="none" stroke={ink} strokeWidth={3} />
        : k === 2 ? <rect x={4.5} y={4.5} width={11} height={11} rx={1.5} fill={ink} />
        : k === 3 ? <path d="M10 3v14M3 10h14" stroke={ink} strokeWidth={4} strokeLinecap="round" />
        : k === 4 ? <path d="M10 2.5 17.5 10 10 17.5 2.5 10z" fill={ink} />
        : <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" stroke={ink} strokeWidth={3.6} strokeLinecap="round" />}
    </svg>
  )
}

type Ring = 'good' | 'bad' | 'hint' | null
/** What one square shows: a colour (or plain paper), its symbol, the symbol's edge on Hard, a ring, or a label. */
type Skin = { tone?: Tone; glyph?: number | null; mark?: number | null; ring?: Ring; label?: ReactNode }
const paintSkin = (q: Paint, ring: Ring = null): Skin => ({ tone: COLS[q.c], glyph: q.c, mark: q.mark, ring })
const RING_C = { good: '#22c493', bad: '#ff6b6b', hint: '#7b61ff' }

function FaceSkin({ s, S }: { s: Skin; S: number }) {
  const [face, side] = s.tone ? PALETTE[s.tone] : ['var(--color-card)', 'var(--color-line)']
  const r = Math.round(S * 0.16)
  return (
    <div className="absolute inset-0 grid place-items-center" style={{ borderRadius: r, background: face, boxShadow: `inset 0 0 0 ${Math.max(1.5, S * 0.06)}px ${side}` }}>
      {s.glyph != null && (
        <div className="absolute inset-0 grid place-items-center" style={{ transform: s.mark != null ? `rotate(${s.mark * 90}deg)` : undefined }}>
          <div style={{ transform: s.mark != null ? `translateY(${-S * 0.26}px)` : undefined }}><Glyph k={s.glyph} size={S * (s.mark != null ? 0.32 : 0.44)} /></div>
        </div>
      )}
      {s.label}
      {s.ring && <div className="absolute -inset-px" style={{ borderRadius: r, boxShadow: `inset 0 0 0 ${Math.max(2.5, S * 0.1)}px ${RING_C[s.ring]}` }} />}
    </div>
  )
}

const flat = (sqs: readonly Sq[]) => { const mx = Math.min(...sqs.map(s => s[0])), my = Math.min(...sqs.map(s => s[1])); return sqs.map(s => [s[0] - mx, s[1] - my] as Sq) }

/** A net lying flat (the options). */
function NetFlat({ p, S, ring }: { p: Piece; S: number; ring?: (i: number) => Ring }) {
  const n = flat(p.sqs)
  const W = Math.max(...n.map(s => s[0])) + 1, H = Math.max(...n.map(s => s[1])) + 1
  return (
    <div className="relative" style={{ width: W * S, height: H * S }}>
      {n.map(([x, y], i) => <div key={i} className="absolute" style={{ left: x * S, top: y * S, width: S, height: S }}><FaceSkin s={paintSkin(p.paint[i], ring?.(i) ?? null)} S={S} /></div>)}
    </div>
  )
}

type Turn = readonly [number, number, number]
const VIEW_X = -24, VIEW_Y = -36 // the camera: looking down at the top, round to the right
const FOLD_MS = 700, TURN_MS = 650
const EASE = 'cubic-bezier(.45,0,.25,1)'

/**
 * A net that folds up in 3D. Each square is a box nested inside the square it
 * hinges on, turned 90° away from you about their shared edge, so the whole
 * net folds with one prop. Once folded, the cube moves to the middle, grows,
 * tilts so you see its front, top and right, and then turns by `turn`
 * (quarter turns: rotateY, rotateX, rotateZ, the same turns the logic uses).
 */
function Fold3D({ sqs, S: size, w, h, folded, turn = null, grow = 1.7, instant, skin, onTap, label }: {
  sqs: readonly Sq[]; S: number; w: number; h: number; folded: boolean; turn?: Turn | null; grow?: number; instant?: boolean
  skin: (i: number) => Skin; onTap?: (i: number) => void; label?: (i: number) => string
}) {
  const still = !!useReducedMotion() || !!instant
  const n = useMemo(() => flat(sqs), [sqs])
  const t = useMemo(() => tree(n), [n])
  const kids = n.map((_, i) => n.map((_, j) => j).filter(j => t.parent[j] === i))
  const W = Math.max(...n.map(s => s[0])) + 1, H = Math.max(...n.map(s => s[1])) + 1
  // A long net lies smaller so it fits flat; it grows back once folded, so every cube ends up the same size.
  const S = Math.min(size, Math.floor((w - 8) / W), Math.floor((h - 8) / H))
  const ox = (w - W * S) / 2, oy = (h - H * S) / 2
  const [bx, by] = n[t.base]
  const dx = folded ? w / 2 - (ox + bx * S + S / 2) : 0, dy = folded ? h / 2 - (oy + by * S + S / 2) : 0
  const [a, b, c] = folded && turn ? turn : [0, 0, 0]
  const k = folded ? (grow * size) / S : 1
  const go = (ms: number) => (still ? 'none' : `transform ${ms}ms ${EASE}`)
  const hidden: CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }

  const flap = (i: number): ReactNode => {
    const d = t.dir[i]
    const place: CSSProperties = d === null ? { left: bx * S, top: by * S }
      : d === 'r' ? { left: S, top: 0, transformOrigin: '0 50%' }
      : d === 'l' ? { left: -S, top: 0, transformOrigin: '100% 50%' }
      : d === 'u' ? { left: 0, top: -S, transformOrigin: '50% 100%' }
      : { left: 0, top: S, transformOrigin: '50% 0' }
    const tap = onTap && !folded ? () => onTap(i) : undefined
    return (
      <div key={i} style={{ position: 'absolute', width: S, height: S, transformStyle: 'preserve-3d', ...place,
        transform: d ? `${HINGE[d].css}(${folded ? HINGE_SIGN[d] * 90 : 0}deg)` : undefined, transition: go(FOLD_MS) }}>
        <div className={`absolute inset-0 ${tap ? 'cursor-pointer outline-none [&:focus-visible>div]:ring-4 [&:focus-visible>div]:ring-violet' : ''}`} style={hidden}
          role={tap ? 'button' : undefined} tabIndex={tap ? 0 : undefined} aria-label={tap ? label?.(i) : undefined} onClick={tap}
          onKeyDown={tap ? (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap() } } : undefined}>
          <FaceSkin s={skin(i)} S={S} />
        </div>
        {/* The back of the paper, seen while it folds. */}
        <div className="absolute inset-0" style={{ ...hidden, transform: 'rotateY(180deg)', borderRadius: S * 0.16, background: 'var(--color-soft)', boxShadow: 'inset 0 0 0 1.5px var(--color-line)' }} />
        {kids[i].map(flap)}
      </div>
    )
  }

  return (
    <div className="relative mx-auto select-none" style={{ width: w, height: h, perspective: size * 14 }}>
      <div style={{ position: 'absolute', left: ox, top: oy, width: W * S, height: H * S, transformStyle: 'preserve-3d',
        transformOrigin: `${bx * S + S / 2}px ${by * S + S / 2}px ${-S / 2}px`,
        transform: `translate3d(${dx}px, ${dy}px, ${folded ? S / 2 : 0}px) scale3d(${k}, ${k}, ${k}) rotateX(${folded ? VIEW_X : 0}deg) rotateY(${folded ? VIEW_Y : 0}deg) rotateY(${a * 90}deg) rotateX(${b * 90}deg) rotateZ(${c * 90}deg)`,
        transition: go(folded && turn ? TURN_MS : FOLD_MS) }}>
        {flap(t.base)}
      </div>
    </div>
  )
}

/** Which square of a piece sits on each face after a turn. */
function squareOn(p: Piece, turn: M3, face: Face) {
  return painted(p).findIndex(x => eq(app(turn, x.normal), NORMAL[face]))
}

/** What the fold shows after a pick: the turn, the squares to ring, and Pi's line. */
function reveal(p: Piece, v: View, w: Why) {
  const t = revealTurn(p, v)
  const cube = painted(p)
  const name = (c: number) => NAMES[c]
  if (w === 'ok') return { t, rings: SHOWN.map(f => squareOn(p, t.m, f)), ring: 'good' as Ring, say: 'It folds into your cube!' }
  if (w === 'opposite') {
    const at = (c: number) => cube.find(x => x.c === c)!.normal
    const cs = v.map(x => x.c)
    let pair: [number, number] = [cs[0], cs[1]]
    for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) { const A = at(cs[i]), B = at(cs[j]); if (A[0] === -B[0] && A[1] === -B[1] && A[2] === -B[2]) pair = [cs[i], cs[j]] }
    const shown = SHOWN.map(f => squareOn(p, t.m, f)).filter(i => pair.includes(p.paint[i].c))
    return { t, rings: shown, ring: 'bad' as Ring, say: `${cap(name(pair[0]))} and ${name(pair[1])} land on opposite sides, so you can't see both at once.` }
  }
  if (w === 'mirror') {
    const got = look(cube, t.m)[2].c
    return { t, rings: [squareOn(p, t.m, 'right')], ring: 'bad' as Ring, say: `It comes out the mirror way round: with ${name(v[0].c)} in front and ${name(v[1].c)} on top, ${name(got)} lands on the right, not ${name(v[2].c)}.` }
  }
  const l = look(cube, t.m)
  const off = SHOWN.filter((_, i) => !(l[i].mark && v[i].mark && eq(l[i].mark!, v[i].mark!))).map(f => squareOn(p, t.m, f))
  return { t, rings: off, ring: 'bad' as Ring, say: 'The colours fit, but a symbol sits by the wrong edge.' }
}

/* ---------- Direction A: pick the net ---------- */

const RUN = 6
const PRE_MS = 140

function useLater() {
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
}

function Pips({ k, total, misses }: { k: number; total: number; misses: number[] }) {
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Cube ${Math.min(k + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, j) => (
        <motion.span key={j} className="block h-2.5 rounded-full" animate={{ width: j === k ? 22 : 10 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          style={{ background: j < k ? (misses[j] ? '#ffa76b' : '#22c493') : j === k ? '#7b61ff' : 'var(--color-line)' }} />
      ))}
    </div>
  )
}

/** The cube to make (left) and the picked net folding (right). */
function Stage({ round, pick, phase, foldKey, small }: { round: Round; pick: number | null; phase: 0 | 1 | 2; foldKey: number; small?: boolean }) {
  const S = small ? 22 : 28, w = small ? 118 : 148, h = small ? 100 : 124
  const p = pick === null ? null : round.options[pick]
  const r = p ? reveal(p, round.view, round.why[pick!]) : null
  const answer = round.options[round.answer]
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-soft pt-1.5 text-center">
        <div className="text-xs font-extrabold tracking-wide text-muted">MAKE THIS CUBE</div>
        <Fold3D sqs={answer.sqs} S={S} w={w} h={h} folded turn={round.turn.q} instant skin={i => paintSkin(answer.paint[i])} />
      </div>
      <div className="rounded-2xl bg-soft pt-1.5 text-center">
        <div className="text-xs font-extrabold tracking-wide text-muted">YOUR NET</div>
        {p && r ? (
          <Fold3D key={foldKey} sqs={p.sqs} S={S} w={w} h={h} folded={phase > 0} turn={phase === 2 ? r.t.q : null}
            skin={i => paintSkin(p.paint[i], phase === 2 && r.rings.includes(i) ? r.ring : null)} />
        ) : (
          <div className="mx-auto grid place-items-center" style={{ width: w, height: h }}>
            <div className="rounded-xl border-2 border-dashed border-line px-2 py-3 text-xs font-bold text-muted">Tap a net below</div>
          </div>
        )}
      </div>
    </div>
  )
}

function Options({ round, picked, crossed, solved, onPick, aim, small }: {
  round: Round; picked: number | null; crossed: number[]; solved: boolean; onPick?: (i: number) => void; aim?: Aim<NetTarget>; small?: boolean
}) {
  const four = round.options.length === 4
  const S = small ? 14 : four ? 20 : 18
  return (
    <div className={`mt-3 grid gap-2 ${four ? 'grid-cols-2' : small ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {round.options.map((p, i) => {
        const out = crossed.includes(i), won = solved && i === round.answer
        return (
          <motion.button key={i} type="button" ref={aim?.(`n${i}`)} disabled={!onPick || out || solved}
            onClick={() => onPick?.(i)} aria-label={`Net ${i + 1}${out ? ', ruled out' : ''}`}
            whileTap={onPick && !out && !solved ? { y: 3 } : undefined} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
            animate={{ opacity: out || (solved && !won) ? 0.4 : 1, scale: won ? 1.04 : 1 }}
            className="relative grid min-h-24 place-items-center rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]"
            style={{ outline: picked === i && !out ? `3px solid ${won ? '#22c493' : '#7b61ff'}` : undefined, outlineOffset: -3 }}>
            <NetFlat p={p} S={S} />
            {out && <span className="absolute right-1.5 top-1 font-display text-xl font-bold text-coral">✕</span>}
          </motion.button>
        )
      })}
    </div>
  )
}

function stars(misses: number) { return misses === 0 ? 3 : misses <= 2 ? 2 : 1 }

function PickGame({ level, onAgain }: { level: Level; onAgain: () => void }) {
  const rand = useRef(rng(Date.now() >>> 0)).current
  const [k, setK] = useState(0)
  const [round, setRound] = useState(() => makeRound(level, rand))
  const [picked, setPicked] = useState<number | null>(null)
  const [phase, setPhase] = useState<0 | 1 | 2>(0)
  const [foldKey, setFoldKey] = useState(0)
  const [crossed, setCrossed] = useState<number[]>([])
  const [solved, setSolved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [misses, setMisses] = useState<number[]>([])
  const [done, setDone] = useState(false)
  const [pi, react] = usePi('think')
  const [said, setSaid] = useState(level === 'hard' ? 'Check the colours, then which edge each symbol sits by.' : 'Which net folds into this cube?')
  const later = useLater()
  useImmersive(!done && (k > 0 || picked !== null))

  function pick(i: number) {
    if (busy || solved || crossed.includes(i)) return
    setBusy(true); setPicked(i); setPhase(0); setFoldKey(f => f + 1); sfx.flip(); setSaid('Folding…')
    later(() => { setPhase(1); foldSfx.crease(5) }, PRE_MS)
    later(() => sfx.snap(), PRE_MS + FOLD_MS - 60)
    later(() => { setPhase(2); sfx.swish(true) }, PRE_MS + FOLD_MS + 120)
    later(() => {
      const w = round.why[i], r = reveal(round.options[i], round.view, w)
      setSaid(r.say); setBusy(false)
      if (w === 'ok') {
        setSolved(true); react('party'); sfx.correct(k)
      } else {
        setCrossed(c => [...c, i]); react('oops'); sfx.wrong(); buzz(40)
        setMisses(m => { const n = m.slice(); n[k] = (n[k] ?? 0) + 1; return n })
      }
    }, PRE_MS + FOLD_MS + 120 + TURN_MS + 60)
  }

  function next() {
    if (k + 1 >= RUN) { setDone(true); sfx.win(); blast(0.7); react('party'); return }
    setK(k + 1); setRound(makeRound(level, rand)); setPicked(null); setPhase(0); setCrossed([]); setSolved(false)
    setSaid('Which net folds into this cube?')
  }

  const missTotal = misses.reduce((t, x) => t + (x ?? 0), 0)
  if (done) {
    const st = stars(missTotal)
    return (
      <Card tone="mint" className="text-center">
        <Mascot mood="party" size={84} className="mx-auto" />
        <div className="mt-1 font-display text-3xl font-bold">{'★'.repeat(st)}<span className="opacity-30">{'★'.repeat(3 - st)}</span></div>
        <p className="mt-1 font-semibold">{RUN} cubes folded, {missTotal === 0 ? 'every one on the first try.' : `${missTotal} wrong ${missTotal === 1 ? 'net' : 'nets'} on the way.`}</p>
        <Btn tone="violet" className="mt-4 w-full" onClick={onAgain}>Play again</Btn>
      </Card>
    )
  }
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold leading-snug" aria-live="polite">{said}</div>
      </div>
      <div className="my-3"><Pips k={k} total={RUN} misses={misses} /></div>
      <Stage round={round} pick={picked} phase={phase} foldKey={foldKey} />
      <Options round={round} picked={picked} crossed={crossed} solved={solved} onPick={pick} />
      <AnimatePresence>
        {solved && (
          <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
            <Btn tone="mint" className="mt-4 w-full" onClick={next}>{k + 1 >= RUN ? 'See how you did' : 'Next cube'}</Btn>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

/* ---------- Direction B: opposite ---------- */

const NET_RUN = 8

function OppositeGame() {
  const rand = useRef(rng((Date.now() >>> 0) ^ 0x9e37)).current
  const make = () => ({ sqs: randomShape(rand), pi: Math.floor(rand() * 6) })
  const [k, setK] = useState(0)
  const [net, setNet] = useState(make)
  const [pick, setPick] = useState<number | null>(null)
  const [phase, setPhase] = useState<0 | 1 | 2>(0)
  const [hint, setHint] = useState(false)
  const [settled, setSettled] = useState(false)
  const [right, setRight] = useState(0)
  const [pi, react] = usePi('think')
  const [said, setSaid] = useState('Pi sits on the yellow square. Tap the square that lands opposite Pi when it folds.')
  const later = useLater()
  useImmersive(k > 0 || pick !== null)

  const f = fold(flat(net.sqs))
  const piN = f[net.pi].normal
  const opp = f.findIndex(x => eq(x.normal, [-piN[0], -piN[1], -piN[2]]))
  /** A turn that puts square `top` on top and, if given, square `front` in front. */
  const turnFor = (top: number, front: number | null) =>
    TURNS.find(t => eq(app(t.m, f[top].normal), NORMAL.top) && (front === null || eq(app(t.m, f[front].normal), NORMAL.front)))!
  // Folded, Pi goes on top. A right pick then turns over to the top; a wrong one sits in front, right next to Pi.
  const first = pick === null ? null : pick === opp ? turnFor(net.pi, null) : turnFor(net.pi, pick)
  const flipped = pick === opp ? turnFor(opp, null) : null

  function tap(i: number) {
    if (pick !== null || i === net.pi) return
    setPick(i); sfx.flip(); setSaid('Folding…')
    later(() => { setPhase(1); foldSfx.crease(5) }, PRE_MS)
    later(() => sfx.snap(), PRE_MS + FOLD_MS - 60)
    if (i === opp) {
      later(() => setSaid('Pi is on top. Where did yours go?'), PRE_MS + FOLD_MS)
      later(() => { setPhase(2); sfx.swish(true) }, PRE_MS + FOLD_MS + 700)
      later(() => { setRight(r => r + 1); react('party'); sfx.correct(right); setSaid('Yes! It was on the bottom, right under Pi.'); setSettled(true) }, PRE_MS + FOLD_MS + 700 + TURN_MS)
    } else {
      later(() => { react('oops'); sfx.wrong(); setSaid('Yours lands right next to Pi, not opposite.') }, PRE_MS + FOLD_MS + 100)
      later(() => { setPhase(0); sfx.swish(false) }, PRE_MS + FOLD_MS + 1500)
      later(() => { setHint(true); setSaid('The ringed square is the one that lands opposite Pi.'); setSettled(true) }, PRE_MS + 2 * FOLD_MS + 1500)
    }
  }
  function next() {
    if (k + 1 >= NET_RUN) { setK(0); setRight(0) } else setK(k + 1)
    setNet(make()); setPick(null); setPhase(0); setHint(false); setSettled(false); setSaid('Tap the square that lands opposite Pi.')
  }
  const skin = (i: number): Skin => i === net.pi ? { tone: 'sun', label: <span className="font-display text-sm font-bold text-deep">Pi</span> }
    : i === pick ? { tone: i === opp ? 'mint' : 'coral' }
    : hint && i === opp ? { tone: 'mint', ring: 'hint' } : {}
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold leading-snug" aria-live="polite">{said}</div>
      </div>
      <div className="mt-2 text-center text-sm font-extrabold text-muted">Net {k + 1} of {NET_RUN} · Right <b className="num font-display text-lg text-ink">{right}</b></div>
      <div className="mt-2 rounded-2xl bg-soft">
        <Fold3D key={k} sqs={net.sqs} S={40} w={260} h={220} folded={phase > 0} grow={1.5}
          turn={phase === 2 && flipped ? flipped.q : phase >= 1 && first ? first.q : null} skin={skin} onTap={tap}
          label={i => (i === net.pi ? "Pi's square" : `Square ${i + 1}`)} />
      </div>
      {settled && <Btn tone="mint" className="mt-4 w-full" onClick={next}>{k + 1 >= NET_RUN ? 'Start over' : 'Next net'}</Btn>}
    </Card>
  )
}

/* ---------- Direction C: does it fold? ---------- */

function FoldsGame() {
  const rand = useRef(rng((Date.now() >>> 0) ^ 0x51ab)).current
  const make = () => variants(pickOne(rand, rand() < 0.5 ? NETS : NOT_NETS))[0]
  const [k, setK] = useState(0)
  const [sqs, setSqs] = useState(make)
  const [said, setSaid] = useState('Six squares. Do they fold into a cube?')
  const [guess, setGuess] = useState<boolean | null>(null)
  const [phase, setPhase] = useState<0 | 1>(0)
  const [right, setRight] = useState(0)
  const [pi, react] = usePi('think')
  const later = useLater()
  useImmersive(k > 0 || guess !== null)

  const ok = isNet(sqs)
  const f = fold(flat(sqs))
  const clash = f.map((x, i) => f.some((y, j) => j !== i && eq(x.normal, y.normal)))
  function answer(g: boolean) {
    if (guess !== null) return
    setGuess(g); setSaid('Folding…')
    later(() => { setPhase(1); foldSfx.crease(5) }, PRE_MS)
    later(() => {
      const yes = g === ok
      if (yes) { setRight(r => r + 1); react('party'); sfx.correct(right) } else { react('oops'); sfx.wrong() }
      if (ok) sfx.snap(); else sfx.bump()
      setSaid(`${yes ? 'Right! ' : 'Not quite. '}${ok ? 'It closes up into a cube.' : has2x2(sqs) ? 'Four squares meet at one corner, so two of them land on the same face and one face stays open.' : 'Two squares land on the same face, so one face stays open.'}`)
    }, PRE_MS + FOLD_MS)
  }
  function next() {
    if (k + 1 >= NET_RUN) { setK(0); setRight(0) } else setK(k + 1)
    setSqs(make()); setGuess(null); setPhase(0); setSaid('Six squares. Do they fold into a cube?')
  }
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold leading-snug" aria-live="polite">{said}</div>
      </div>
      <div className="mt-2 text-center text-sm font-extrabold text-muted">Shape {k + 1} of {NET_RUN} · Right <b className="num font-display text-lg text-ink">{right}</b></div>
      <div className="mt-2 rounded-2xl bg-soft">
        <Fold3D key={k} sqs={sqs} S={36} w={260} h={200} folded={phase > 0} grow={1.5}
          skin={i => (phase === 0 ? { tone: 'lilac' } : ok ? { tone: 'mint' } : clash[i] ? { tone: 'coral' } : { tone: 'lilac' })} />
      </div>
      {guess === null
        ? <div className="mt-4 flex gap-3"><Btn tone="mint" className="flex-1" onClick={() => answer(true)}>It folds</Btn><Btn tone="coral" className="flex-1" onClick={() => answer(false)}>It can't</Btn></div>
        : phase === 1 && <Btn tone="violet" className="mt-4 w-full" onClick={next}>{k + 1 >= NET_RUN ? 'Start over' : 'Next shape'}</Btn>}
    </Card>
  )
}

/* ---------- How to play (for Pick the net) ---------- */

const P = (c: number): Paint => ({ c, mark: null })
const CROSS: Sq[] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]
/** Pink in front, yellow on top, green on the right: the plus-shaped net's middle square and its top and right flaps. */
const RIGHT: Piece = { sqs: CROSS, paint: [P(2), P(4), P(3), P(1), P(0), P(5)] }
/** The same net with green and blue swapped: it folds the mirror way round. */
const MIRROR: Piece = { sqs: CROSS, paint: [P(2), P(1), P(3), P(4), P(0), P(5)] }
/** A row of four with pink and yellow one square apart: they land opposite. */
const OPP: Piece = { sqs: [[1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [1, 2]], paint: [P(0), P(3), P(1), P(2), P(4), P(5)] }
const DEMO_TURN = TURNS[0]
const DEMO_VIEW = look(painted(RIGHT), DEMO_TURN.m)
const demoRound = (options: Piece[]): Round => ({ view: DEMO_VIEW, turn: DEMO_TURN, options, answer: options.indexOf(RIGHT), why: options.map(o => why(o, DEMO_VIEW)) })

type NetTarget = `n${number}`
type FoldDemo = { options: Piece[]; pick: number | null; phase: 0 | 1 | 2; mood: Mood }
type FoldStep = HowToStep<FoldDemo, NetTarget>
const fd = (options: Piece[], extra: Partial<FoldDemo> = {}): FoldDemo => ({ options, pick: null, phase: 0, mood: 'think', ...extra })
const pickFrames = (i: number, mood: Mood): FoldStep['frames'] => [
  { hand: `n${i}`, ms: 700 }, { tap: true, set: { pick: i }, ms: 250 },
  { hand: null, set: { phase: 1 }, ms: FOLD_MS + 150 }, { set: { phase: 2, mood }, ms: 2200 },
]
const HOWTO: FoldStep[] = [
  {
    caption: 'Tap the net that makes this cube',
    sub: 'It folds up in front of you and turns to match.',
    start: fd([OPP, RIGHT]),
    frames: pickFrames(1, 'party'),
    still: { pick: 1, phase: 2, mood: 'party', hand: 'n1' },
  },
  {
    caption: 'A wrong net folds to show why',
    sub: '**Pink** and **yellow** land on opposite sides, so you could never see both.',
    start: fd([OPP, RIGHT]),
    frames: pickFrames(0, 'oops'),
    still: { pick: 0, phase: 2, mood: 'oops', hand: 'n0' },
  },
  {
    caption: 'Check which way round it folds',
    sub: 'Same colours, mirror way round: **blue** lands on the right, not **green**.',
    start: fd([RIGHT, MIRROR]),
    frames: pickFrames(1, 'oops'),
    still: { pick: 1, phase: 2, mood: 'oops', hand: 'n1' },
  },
]
function HowBoard(_: FoldStep, { demo: d }: Shot<FoldDemo, NetTarget>, aim: Aim<NetTarget>) {
  const round = demoRound(d.options)
  return (
    <div style={{ minHeight: 290 }}>
      <div className="mb-1 flex min-h-8 items-center"><Mascot mood={d.mood} size={44} /></div>
      <Stage round={round} pick={d.pick} phase={d.phase} foldKey={d.options.indexOf(RIGHT) * 10 + (d.pick ?? 9)} small />
      <Options round={round} picked={d.pick} crossed={[]} solved={false} aim={aim} small />
    </div>
  )
}

/* ---------- The page ---------- */

type Way = 'pick' | 'opposite' | 'folds'
const WAYS: { v: Way; label: string }[] = [{ v: 'pick', label: 'Pick the net' }, { v: 'opposite', label: 'Opposite' }, { v: 'folds', label: 'Does it fold?' }]
const LEVELS: { v: Level; label: string }[] = [{ v: 'easy', label: 'Easy' }, { v: 'normal', label: 'Normal' }, { v: 'hard', label: 'Hard' }]

export default function FoldProto() {
  const [way, setWay] = useState<Way>('pick')
  const [level, setLevel] = useState<Level>('easy')
  const [howto, setHowto] = useState(true)
  const [game, setGame] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Fold" back="/lab" sub="Fold a flat net into a cube in your head, then watch it fold." action={<HowToBtn onClick={() => setHowto(true)} />} />
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={setWay} options={WAYS} /></div>
      {way === 'pick' && (
        <div className="mb-3 flex items-center justify-center gap-1.5">
          {LEVELS.map(l => <Chip key={l.v} on={level === l.v} tone="sky" onClick={() => { setLevel(l.v); setGame(g => g + 1) }}>{l.label}</Chip>)}
        </div>
      )}
      {way === 'pick' ? <PickGame key={`${level}-${game}`} level={level} onAgain={() => setGame(g => g + 1)} />
        : way === 'opposite' ? <OppositeGame /> : <FoldsGame />}
      <Moments />
      <AnimatePresence>{howto && <HowTo<FoldDemo, NetTarget, FoldStep> title="Fold" steps={HOWTO} board={HowBoard} onClose={() => setHowto(false)} />}</AnimatePresence>
    </div>
  )
}

/** Lab only: hear each sound on its own. */
function Moments() {
  const play: [string, () => void][] = [
    ['Flaps fold (new)', () => foldSfx.crease(5)], ['Cube closes (snap)', () => sfx.snap()], ['Cube turns (swish)', () => sfx.swish(true)],
    ['Right net', () => sfx.correct(0)], ['Wrong net', () => sfx.wrong()], ['All six done', () => sfx.win()],
  ]
  return (
    <Card className="mt-6">
      <div className="mb-2 font-display text-lg font-bold">Lab: sounds</div>
      <p className="mb-3 text-sm font-semibold text-muted">Only the first is new and would join sfx when Fold is built. They follow the sound toggle.</p>
      <div className="flex flex-wrap gap-2">{play.map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}</div>
    </Card>
  )
}
