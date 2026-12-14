import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Roll: prototype (design stage only, see `.claude/commands/prototype-mode.md`).
 *
 * Tip a die across a grid, edge over edge, until it sits on the gold square with
 * the goal number on top and the goal number facing the far edge, or prove that
 * no route exists. Every roll moves to the other colour of a chessboard and is a
 * quarter turn of the die, so the square's colour and the die's turn parity
 * always change together: half of all goals can't be reached.
 *
 * Three directions, all phone-first:
 * - Tilted: a 3D board seen at an angle, arrows under it.
 * - Flat: the board seen from above, the die's four side numbers shown around it.
 * - Thumb: the tilted board, with a large swipe pad in thumb reach instead of arrows.
 *
 * Fake, self-contained logic below (no new src/lib module, no storage writes).
 * When the mode is built it moves to `src/lib/roll.ts` with brute-force tests.
 */

type Mat = number[][]
type Dir = 'N' | 'S' | 'E' | 'W'
type Pos = { x: number; y: number; R: Mat }
type Level = 'learn' | 'easy' | 'hard'
type Board = { level: Level; n: number; walls: number[]; start: Pos; goal: Pos; par: number | null }
type Look = 'tilt' | 'flat' | 'thumb'

// ---- Throwaway logic (ported from the tested standalone prototype) ----
const PIP: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const NORM: Record<number, number[]> = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [0, 1, 0], 5: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0] }
const ID: Mat = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]
const ROT: Record<Dir, Mat> = { E: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], W: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], S: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], N: [[1, 0, 0], [0, 0, -1], [0, 1, 0]] }
const STEP: Record<Dir, [number, number]> = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }
const DIRS: Dir[] = ['N', 'E', 'S', 'W']
const mul = (A: Mat, B: Mat): Mat => A.map(r => [0, 1, 2].map(j => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]))
const tr = (A: Mat): Mat => [0, 1, 2].map(i => [0, 1, 2].map(j => A[j][i]))
const app = (A: Mat, v: number[]) => A.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2])
const rk = (R: Mat) => R.flat().join(',')
const ORI: Mat[] = (() => {
  const out = [ID], seen = new Set([rk(ID)])
  for (let i = 0; i < out.length; i++) for (const d of DIRS) { const n = mul(ROT[d], out[i]); if (!seen.has(rk(n))) { seen.add(rk(n)); out.push(n) } }
  return out
})()
const faceAt = (R: Mat, v: number[]) => +Object.keys(NORM).find(n => app(R, NORM[+n]).join() === v.join())!
const UP = [0, 0, 1], FAR = [0, -1, 0]
const SIDE: Record<Dir, number[]> = { N: [0, -1, 0], S: [0, 1, 0], E: [1, 0, 0], W: [-1, 0, 0] }
const DIAG = [[1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]]
function turnParity(M: Mat) {
  const p = DIAG.map(d => { let w = app(M, d); if (w[2] < 0) w = w.map(x => -x); return DIAG.findIndex(e => e.join() === w.join()) })
  let s = 0
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) if (p[i] > p[j]) s++
  return s % 2
}
const sk = (s: Pos) => `${s.x}:${s.y}:${rk(s.R)}`
const free = (b: Board, x: number, y: number) => x >= 0 && y >= 0 && x < b.n && y < b.n && !b.walls.includes(y * b.n + x)
function roll(b: Board, s: Pos, d: Dir): Pos | null {
  const x = s.x + STEP[d][0], y = s.y + STEP[d][1]
  return free(b, x, y) ? { x, y, R: mul(ROT[d], s.R) } : null
}
function solve(b: Board, from: Pos): Dir[] | null {
  const goal = sk(b.goal), q = [from], prev = new Map<string, [string, Dir] | null>([[sk(from), null]])
  for (let i = 0; i < q.length; i++) {
    const s = q[i], k = sk(s)
    if (k === goal) { const path: Dir[] = []; let c = k; while (prev.get(c)) { const [p, d] = prev.get(c)!; path.unshift(d); c = p } return path }
    for (const d of DIRS) { const t = roll(b, s, d); if (t && !prev.has(sk(t))) { prev.set(sk(t), [k, d]); q.push(t) } }
  }
  return null
}
const dist = (a: Pos, c: Pos) => Math.abs(a.x - c.x) + Math.abs(a.y - c.y)
const parityOk = (b: Board) => dist(b.start, b.goal) % 2 === turnParity(mul(b.goal.R, tr(b.start.R)))
const LEVELS: Record<Level, { n: number; walls: number; min: number; max: number; imp: number }> = {
  learn: { n: 4, walls: 0, min: 3, max: 4, imp: 0 },
  easy: { n: 4, walls: 0, min: 5, max: 8, imp: 0.25 },
  hard: { n: 5, walls: 3, min: 9, max: 99, imp: 0.25 },
}
function connected(n: number, walls: number[]) {
  const ok = (i: number) => !walls.includes(i)
  const st = [...Array(n * n).keys()].find(ok)!, seen = new Set([st]), q = [st]
  while (q.length) {
    const i = q.pop()!, x = i % n, y = (i / n) | 0
    for (const [dx, dy] of Object.values(STEP)) { const X = x + dx, Y = y + dy, j = Y * n + X; if (X >= 0 && Y >= 0 && X < n && Y < n && ok(j) && !seen.has(j)) { seen.add(j); q.push(j) } }
  }
  return seen.size === n * n - walls.length
}
function gen(level: Level): Board {
  const c = LEVELS[level], pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0], wantImp = Math.random() < c.imp
  for (;;) {
    const walls: number[] = []
    while (walls.length < c.walls) { const i = (Math.random() * c.n * c.n) | 0; if (!walls.includes(i)) walls.push(i) }
    if (c.walls && !connected(c.n, walls)) continue
    const cells = [...Array(c.n * c.n).keys()].filter(i => !walls.includes(i)), a = pick(cells), g = pick(cells)
    if (a === g) continue
    const b: Board = { level, n: c.n, walls, start: { x: a % c.n, y: (a / c.n) | 0, R: level === 'learn' ? ID : pick(ORI) }, goal: { x: g % c.n, y: (g / c.n) | 0, R: pick(ORI) }, par: null }
    if (wantImp) { if (!parityOk(b) && dist(b.start, b.goal) >= 2) return b; continue }
    if (!parityOk(b)) continue
    const p = solve(b, b.start)
    if (p && p.length >= c.min && p.length <= c.max) return { ...b, par: p.length }
  }
}
const starsFor = (moves: number, par: number, capped: boolean) => Math.min(capped ? 2 : 3, moves <= par ? 3 : moves <= par + 2 ? 2 : 1)

// ---- Proposed new sounds, played locally until the mode is built (then they move into sfx) ----
let ctx: AudioContext | null = null
function tone(f: number, start: number, dur: number, type: OscillatorType, vol = 0.1, to?: number) {
  try {
    if (!getData().sound) return
    ctx ??= new AudioContext()
    const c = ctx, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
    if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
    g.gain.setValueAtTime(vol, c.currentTime + start); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur)
    o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
  } catch { /* no audio */ }
}
const rollSfx = {
  /** The die lands on its new face: a short wooden knock, low thud plus a click. */
  tip() { tone(210, 0, 0.09, 'sine', 0.14, 120); tone(1400, 0, 0.025, 'triangle', 0.04) },
  /** A goal check turns green: a bright blip that rises with how many checks are green (1 to 3). */
  match(n: number) { tone(660 * Math.pow(2, (n - 1) * 4 / 12), 0, 0.1, 'triangle', 0.1) },
}

// ---- Drawing ----
function Pips({ n, className = '' }: { n: number; className?: string }) {
  return (
    <div className={`grid grid-cols-3 grid-rows-3 p-[16%] ${className}`}>
      {[...Array(9).keys()].map(i => <i key={i} className={`m-auto aspect-square w-[70%] rounded-full bg-deep ${PIP[n].includes(i) ? '' : 'invisible'}`} />)}
    </div>
  )
}
const FACE_T: [number, string][] = [[1, 'translateZ(var(--h))'], [6, 'rotateY(180deg) translateZ(var(--h))'], [3, 'rotateY(90deg) translateZ(var(--h))'], [4, 'rotateY(-90deg) translateZ(var(--h))'], [2, 'rotateX(-90deg) translateZ(var(--h))'], [5, 'rotateX(90deg) translateZ(var(--h))']]
const m3 = (R: Mat) => `matrix3d(${R[0][0]},${R[1][0]},${R[2][0]},0,${R[0][1]},${R[1][1]},${R[2][1]},0,${R[0][2]},${R[1][2]},${R[2][2]},0,0,0,0,1)`
function axisRot(d: Dir, deg: number): Mat {
  const a = deg * Math.PI / 180, c = Math.cos(a), t = { E: 1, W: -1, S: -1, N: 1 }[d] * Math.sin(a)
  return d === 'E' || d === 'W' ? [[c, 0, t], [0, 1, 0], [-t, 0, c]] : [[1, 0, 0], [0, c, -t], [0, t, c]]
}

const GAP = 6, PAD = 10

function Stage({ b, cur, preview, look, solved, chess, hintDir, onPreview, onMove }: {
  b: Board; cur: Pos; preview: Dir | null; look: Look; solved: boolean; chess: boolean; hintDir: Dir | null
  onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void
}) {
  const reduce = useReducedMotion()
  const wrap = useRef<HTMLDivElement>(null)
  const die = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(340)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(Math.min(el.clientWidth, 460)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const cell = (W - 2 * PAD - (b.n - 1) * GAP) / b.n, cs = cell * 0.8, h = cs / 2
  const cx = (i: number) => PAD + i * (cell + GAP) + cell / 2
  const tfPx = (px: number, py: number, z: number, R: Mat) => `translate3d(${px - h}px,${py - h}px,${z}px) ${m3(R)}`
  const tf = (s: Pos) => tfPx(cx(s.x), cx(s.y), h, s.R)
  const flat = look === 'flat'

  // Tip over the leading bottom edge: the centre swings round that edge, plus a small slide across the gap.
  const prevCur = useRef(cur)
  useLayoutEffect(() => {
    const from = prevCur.current
    prevCur.current = cur
    if (reduce || !die.current?.animate || dist(from, cur) !== 1) return
    const d = DIRS.find(k => from.x + STEP[k][0] === cur.x && from.y + STEP[k][1] === cur.y)!
    if (rk(mul(ROT[d], from.R)) !== rk(cur.R)) return // an undo: no tip
    const [ux, uy] = STEP[d], step = cell + GAP, frames: Keyframe[] = []
    for (let k = 0; k <= 12; k++) {
      const p = k / 12, e = p < 0.5 ? 2 * p * p : 1 - ((-2 * p + 2) ** 2) / 2, a = (90 * e) * Math.PI / 180
      const along = h - h * Math.cos(a) + h * Math.sin(a) + (step - 2 * h) * e
      frames.push({ transform: tfPx(cx(from.x) + ux * along, cx(from.y) + uy * along, h * (Math.sin(a) + Math.cos(a)), mul(axisRot(d, 90 * e), from.R)) })
    }
    die.current.animate(frames, { duration: 280 })
  }, [cur])

  const landing = preview ? roll(b, cur, preview) : null
  const dirTo = (x: number, y: number): Dir | null => DIRS.find(d => cur.x + STEP[d][0] === x && cur.y + STEP[d][1] === y) ?? null
  const tileDir = (e: { target: EventTarget }) => {
    const t = (e.target as HTMLElement).closest?.('[data-x]') as HTMLElement | null
    return t ? dirTo(+t.dataset.x!, +t.dataset.y!) : null
  }
  const sw = useRef<{ x: number; y: number; d: Dir | null; moved: boolean } | null>(null)
  const swipeDir = (dx: number, dy: number): Dir => Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N')
  const topN = faceAt(b.goal.R, UP), farN = faceAt(b.goal.R, FAR)

  return (
    <div ref={wrap} className="w-full select-none" style={{ perspective: 1100, touchAction: 'none' }}
      onPointerDown={e => { const d = tileDir(e); sw.current = { x: e.clientX, y: e.clientY, d, moved: false }; if (d) onPreview(d) }}
      onPointerMove={e => {
        const s = sw.current
        if (s) { if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 24) { s.moved = true; onPreview(null) } return }
        if (e.pointerType === 'mouse') onPreview(tileDir(e))
      }}
      onPointerUp={e => {
        const s = sw.current; sw.current = null
        if (!s) return
        if (s.moved) return onMove(swipeDir(e.clientX - s.x, e.clientY - s.y))
        if (s.d && tileDir(e) === s.d) onMove(s.d); else onPreview(null)
      }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && !sw.current) onPreview(null) }}
      onPointerCancel={() => { sw.current = null; onPreview(null) }}>
      <div className="relative mx-auto grid rounded-[22px] bg-line" style={{
        width: W, padding: PAD, gap: GAP, gridTemplateColumns: `repeat(${b.n},minmax(0,1fr))`,
        transform: flat ? undefined : 'rotateX(46deg)', transformStyle: 'preserve-3d', boxShadow: '0 12px 0 var(--color-side)',
        marginBottom: flat ? 12 : -W * 0.18,
      }}>
        {[...Array(b.n * b.n).keys()].map(i => {
          const x = i % b.n, y = (i / b.n) | 0, wall = b.walls.includes(i), goal = x === b.goal.x && y === b.goal.y
          const nb = !solved && !wall && dirTo(x, y) !== null, land = landing && landing.x === x && landing.y === y
          const odd = (x + y) % 2 === 1
          return (
            <div key={i} data-x={x} data-y={y} className="relative aspect-square rounded-xl transition-colors" style={{
              background: wall ? 'var(--color-lilac-d)' : goal ? '#ffc83d' : chess && odd ? 'var(--color-lilac)' : 'var(--color-soft)',
              boxShadow: goal ? 'inset 0 0 0 4px #d99a00' : land ? 'inset 0 0 0 4px #7b61ff' : nb ? 'inset 0 0 0 3px var(--color-lilac)' : undefined,
              transform: wall ? 'translateZ(14px)' : undefined, cursor: nb ? 'pointer' : undefined,
            }}>
              {goal && <>
                <Pips n={topN} className="absolute inset-[16%] rounded-[18%] bg-white/55 opacity-80" />
                <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-deep px-2 py-0.5 font-display text-xs font-bold text-white" title="This number faces the far edge">▲ {farN}</span>
              </>}
              {hintDir && dirTo(x, y) === hintDir && <span className="absolute inset-2 animate-pulse rounded-lg border-4 border-dashed border-sun" />}
            </div>
          )
        })}
        {landing && <Cube R={landing.R} cs={cs} transform={tf(landing)} ghost />}
        <Cube ref={die} R={cur.R} cs={cs} transform={tf(cur)} />
        {flat && !preview && DIRS.map(d => {
          const [ux, uy] = STEP[d], off = cs / 2 + 11
          return (
            <span key={d} className="pointer-events-none absolute grid size-6 place-items-center rounded-full bg-deep font-display text-sm font-bold text-white shadow" aria-hidden
              style={{ left: cx(cur.x) + ux * off - 12, top: cx(cur.y) + uy * off - 12, transform: 'translateZ(60px)' }}>{faceAt(cur.R, SIDE[d])}</span>
          )
        })}
      </div>
    </div>
  )
}

function Cube({ ref, cs, transform, ghost }: { ref?: React.Ref<HTMLDivElement>; R: Mat; cs: number; transform: string; ghost?: boolean }) {
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0" style={{ width: cs, height: cs, transform, transformStyle: 'preserve-3d', ['--h' as string]: `${cs / 2}px`, opacity: ghost ? 0.5 : 1 }}>
      {FACE_T.map(([n, t]) => (
        <div key={n} className="absolute inset-0 rounded-[16%]" style={{ transform: t, backfaceVisibility: 'hidden', background: ghost ? '#efeaff' : '#fff', boxShadow: 'inset 0 0 0 2px #e2d9ff, inset 0 -6px 10px rgba(74,47,196,.15)' }}>
          <Pips n={n} className="h-full w-full" />
        </div>
      ))}
    </div>
  )
}

// ---- Page ----
const LOOKS: { v: Look; label: string }[] = [{ v: 'tilt', label: 'Tilted' }, { v: 'flat', label: 'Flat' }, { v: 'thumb', label: 'Thumb' }]

export default function RollProto() {
  const [look, setLook] = useState<Look>('tilt')
  const [level, setLevel] = useState<Level>('learn')
  const [b, setB] = useState<Board>(() => gen('learn'))
  const [cur, setCur] = useState<Pos>(b.start)
  const [hist, setHist] = useState<Pos[]>([])
  const [moves, setMoves] = useState(0)
  const [preview, setPreview] = useState<Dir | null>(null)
  const [over, setOver] = useState<null | { stars: number; title: string; line: string; proof?: ReactNode }>(null)
  const [claimed, setClaimed] = useState(false)
  const [capped, setCapped] = useState(false)
  const [hintStep, setHintStep] = useState(0)
  const [hintDir, setHintDir] = useState<Dir | null>(null)
  const [say, setSay] = useState('Get all three ticks green. Press an arrow or a square next to the die to preview a roll.')
  const [pi, react] = usePi('focus')

  const fresh = useCallback((lv: Level = level) => {
    const nb = gen(lv)
    setLevel(lv); setB(nb); setCur(nb.start); setHist([]); setMoves(0); setPreview(null); setOver(null); setClaimed(false); setCapped(false); setHintStep(0); setHintDir(null)
    setSay(lv === 'learn' ? 'Get all three ticks green. Press an arrow or a square next to the die to preview a roll.' : 'Plan it first. Can you get all three ticks, or is it impossible?')
  }, [level])

  const checks = (s: Pos) => ({ sq: s.x === b.goal.x && s.y === b.goal.y, top: faceAt(s.R, UP) === faceAt(b.goal.R, UP), far: faceAt(s.R, FAR) === faceAt(b.goal.R, FAR) })
  const count = (c: ReturnType<typeof checks>) => +c.sq + +c.top + +c.far

  const move = useCallback((d: Dir) => {
    if (over) return
    const n = roll(b, cur, d)
    setPreview(null)
    if (!n) { sfx.bump(); buzz(30); react('oops'); setSay('Bump! That way is blocked.'); return }
    const before = count(checks(cur)), c = checks(n), after = count(c)
    setHist(h => [...h, cur]); setCur(n); setMoves(m => m + 1); setHintDir(null)
    rollSfx.tip(); buzz(15)
    if (after > before) setTimeout(() => rollSfx.match(after), 120)
    if (after === 3) {
      const s = starsFor(moves + 1, b.par!, capped)
      setTimeout(() => { sfx.win(); react(s === 3 ? 'party' : 'proud') }, 300)
      setOver({ stars: s, title: `Solved in ${moves + 1} rolls`, line: moves + 1 <= b.par! ? "That's par: no route is shorter." : `Par is ${b.par}. A shorter route exists.` })
      setSay(s === 3 ? 'Perfect! Right on par.' : 'Solved! Want to chase par?')
    } else if (c.sq) { react('encourage'); setSay('Right square, but not every face matches. Check the ticks.') }
  }, [b, cur, over, moves, capped, react])

  const claim = () => {
    if (over || claimed) return
    setPreview(null)
    if (b.par === null) {
      const same = dist(b.start, b.goal) % 2 === 0, tp = turnParity(mul(b.goal.R, tr(b.start.R)))
      sfx.win(); react('aha')
      setSay('Yes! The colours and the turns never agree.')
      setOver({ stars: capped ? 2 : 3, title: "Proved: it can't be done", line: 'A right call counts as a solve.', proof: <>
        <p>Colour the board like a chessboard, as it is now. Every roll moves the die to the other colour, so reaching the gold square from the start always takes an <b>{same ? 'even' : 'odd'}</b> number of rolls.</p>
        <p className="mt-2">Every roll is also a quarter turn of the die. Turning the start die into the goal die always takes an <b>{tp ? 'odd' : 'even'}</b> number of quarter turns.</p>
        <p className="mt-2">One count can't be both even and odd, so no route exists, however you roll.</p>
      </> })
    } else {
      const p = solve(b, cur)
      sfx.wrong(); buzz(80); react('encourage'); setClaimed(true); setCapped(true)
      setSay(`It can be done: ${p ? p.length : 'a few'} more rolls from here. Max 2 stars now.`)
    }
  }
  const hint = () => {
    if (over) return
    const step = hintStep + 1
    setHintStep(step); setCapped(true); react('encourage')
    if (step === 1) return setSay('Watch two things on every roll: the square the die lands on, and how the die turns.')
    const p = solve(b, cur)
    const d = p?.[0] ?? DIRS.find(k => { const n = roll(b, cur, k); return n && dist(n, b.goal) < dist(cur, b.goal) }) ?? 'N'
    setHintDir(d); setSay('Try the square with the dashed ring.')
  }
  const undo = () => { if (over || !hist.length) return; setCur(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMoves(m => m - 1); setPreview(null) }
  const restart = () => { setCur(b.start); setHist([]); setMoves(0); setOver(null); setClaimed(false); setCapped(hintStep > 0); setPreview(null) }

  useEffect(() => {
    const K: Record<string, Dir> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E', w: 'N', s: 'S', a: 'W', d: 'E' }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = K[e.key] ?? K[e.key.toLowerCase()]
      if (k) { e.preventDefault(); move(k) } else if (e.key.toLowerCase() === 'z') undo()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  })

  const shown = preview ? roll(b, cur, preview) ?? cur : cur
  const ck = checks(shown)
  const chess = !!over?.proof

  return (
    <div>
      <PageTitle title="Roll (prototype)" sub="Tip the die onto the gold square, turned the goal way." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={setLook} options={LOOKS} />
        <Segmented value={level} onChange={v => fresh(v)} options={[{ v: 'learn', label: 'Learn' }, { v: 'easy', label: 'Easy' }, { v: 'hard', label: 'Hard' }]} />
      </div>

      <GoalStrip b={b} shown={shown} ck={ck} previewing={!!preview} moves={moves} par={over ? b.par : null} />

      <div className="mt-4">
        <Stage b={b} cur={cur} preview={preview} look={look} solved={!!over} chess={chess} hintDir={hintDir} onPreview={setPreview} onMove={move} />
      </div>

      {look === 'thumb'
        ? <SwipePad disabled={!!over} onPreview={setPreview} onMove={move} />
        : <Arrows disabled={!!over} onPreview={setPreview} onMove={move} />}

      <div className="mt-4 flex items-center gap-3">
        <Mascot {...pi} size={68} />
        <p className="flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold" aria-live="polite">{say}</p>
      </div>

      {over
        ? <Card className="mt-4">
            <h2 className="font-display text-xl font-bold">{over.title}</h2>
            <p className="my-1 text-3xl tracking-widest text-sun-d">{[1, 2, 3].map(i => <span key={i} className={i > over.stars ? 'text-line' : ''}>★</span>)}</p>
            {over.proof && <div className="mb-2 font-semibold text-body">{over.proof}</div>}
            <p className="font-semibold text-muted">{over.line}</p>
            <div className="mt-3 flex gap-2"><Btn tone="violet" className="flex-1" onClick={() => fresh()}>Next board</Btn><Btn tone="white" onClick={restart}>Replay</Btn></div>
          </Card>
        : <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Btn tone="coral" className="col-span-2 sm:col-span-4" onClick={claim} disabled={claimed}>It can't be done</Btn>
            <Btn tone="white" onClick={undo} disabled={!hist.length}>Undo</Btn>
            <Btn tone="white" onClick={hint} disabled={hintStep >= 2}>Hint</Btn>
            <Btn tone="white" onClick={restart}>Restart</Btn>
            <Btn tone="white" onClick={() => fresh()}>New board</Btn>
          </div>}

      <Card className="mt-6">
        <h2 className="font-display text-lg font-bold">Hear and see the feedback</h2>
        <p className="mb-3 text-sm font-semibold text-muted">Prototype only: trigger each moment without playing.</p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => rollSfx.tip()}>Roll knock</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [1, 2, 3].forEach((n, i) => setTimeout(() => rollSfx.match(n), i * 220))}>Ticks 1-2-3</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.bump(); react('oops') }}>Bump</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.win(); react('party') }}>Solve at par</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.win(); react('aha') }}>Impossible proved</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.wrong(); react('encourage') }}>Wrong claim</Btn>
        </div>
      </Card>
    </div>
  )
}

function GoalStrip({ b, shown, ck, previewing, moves, par }: { b: Board; shown: Pos; ck: { sq: boolean; top: boolean; far: boolean }; previewing: boolean; moves: number; par: number | null }) {
  const away = dist(shown, b.goal)
  const cells: { k: keyof typeof ck; label: string; want: ReactNode; have: ReactNode }[] = [
    { k: 'sq', label: 'Square', want: <div className="size-9 rounded-lg bg-sun shadow-[inset_0_0_0_3px_#d99a00]" />, have: <div className="grid size-7 place-items-center rounded-md bg-soft font-display text-xs font-bold text-muted shadow-[inset_0_0_0_2px_var(--color-line)]">{ck.sq ? '' : away}</div> },
    { k: 'top', label: 'On top', want: <Pips n={faceAt(b.goal.R, UP)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={faceAt(shown.R, UP)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
    { k: 'far', label: 'Far edge', want: <Pips n={faceAt(b.goal.R, FAR)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={faceAt(shown.R, FAR)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
  ]
  return (
    <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
        <span className="font-display text-lg font-bold">Goal</span>
        <span className={`text-sm font-bold ${previewing ? 'text-violet' : 'text-muted'}`}>{previewing ? 'After this roll' : 'Your die now'}</span>
        <span className="font-display font-bold"><span className="num">{moves}</span><span className="text-sm text-muted"> rolls{par !== null ? ` · par ${par}` : ''}</span></span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cells.map(c => (
          <div key={c.k} className={`relative rounded-2xl bg-soft p-2 text-center ${previewing ? 'ring-2 ring-violet' : ''}`}>
            <div className="mb-1 text-xs font-extrabold text-muted">{c.label}</div>
            <div className="flex items-center justify-center gap-1.5">{c.want}<span className="text-muted">·</span>{c.have}</div>
            <span className={`absolute -right-1 -top-1 grid size-6 place-items-center rounded-full font-display text-sm font-bold transition-transform ${ck[c.k] ? 'scale-110 bg-mint text-white' : 'border-2 border-line bg-card text-transparent'}`}>✓</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Tilted and Flat: four big arrows. Press shows the preview, release rolls, slide off cancels. */
function Arrows({ disabled, onPreview, onMove }: { disabled: boolean; onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void }) {
  const at: Record<Dir, string> = { N: '1 / 2', W: '2 / 1', E: '2 / 3', S: '3 / 2' }
  const glyph: Record<Dir, string> = { N: '↑', S: '↓', E: '→', W: '←' }
  return (
    <div className="mx-auto mt-4 grid w-fit grid-cols-[repeat(3,60px)] grid-rows-[repeat(3,56px)] gap-1.5">
      {DIRS.map(d => (
        <Btn key={d} tone="white" silent disabled={disabled} aria-label={`Roll ${({ N: 'up', S: 'down', E: 'right', W: 'left' })[d]}`}
          className="!p-0 !text-2xl" style={{ gridArea: at[d] }}
          onPointerEnter={e => { if (e.pointerType === 'mouse') onPreview(d) }} onPointerDown={() => onPreview(d)} onPointerLeave={() => onPreview(null)}
          onClick={() => onMove(d)}>{glyph[d]}</Btn>
      ))}
    </div>
  )
}

/** Thumb: one wide pad near the bottom of the screen. Swipe in it to roll; the preview follows your thumb before you let go. */
function SwipePad({ disabled, onPreview, onMove }: { disabled: boolean; onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void }) {
  const s = useRef<{ x: number; y: number; d: Dir | null } | null>(null)
  const pick = (dx: number, dy: number): Dir | null => Math.hypot(dx, dy) < 18 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N')
  const [d, setD] = useState<Dir | null>(null)
  const label = useMemo(() => d ? `Let go to roll ${({ N: 'up', S: 'down', E: 'right', W: 'left' })[d]}` : 'Swipe here to roll', [d])
  return (
    <div role="application" aria-label="Swipe pad: swipe to roll the die" aria-disabled={disabled}
      className={`mx-auto mt-4 grid h-36 w-full max-w-md select-none place-items-center rounded-3xl bg-card font-display text-lg font-bold shadow-[0_5px_0_var(--color-side)] ${disabled ? 'opacity-50' : ''}`}
      style={{ touchAction: 'none' }}
      onPointerDown={e => { if (disabled) return; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); s.current = { x: e.clientX, y: e.clientY, d: null } }}
      onPointerMove={e => { const c = s.current; if (!c) return; const nd = pick(e.clientX - c.x, e.clientY - c.y); if (nd !== c.d) { c.d = nd; setD(nd); onPreview(nd) } }}
      onPointerUp={() => { const c = s.current; s.current = null; setD(null); if (c?.d) onMove(c.d); else onPreview(null) }}
      onPointerCancel={() => { s.current = null; setD(null); onPreview(null) }}>
      <div className="grid grid-cols-3 grid-rows-3 place-items-center gap-1 text-2xl text-muted">
        <span className={`col-start-2 ${d === 'N' ? 'text-violet' : ''}`}>↑</span>
        <span className={`row-start-2 ${d === 'W' ? 'text-violet' : ''}`}>←</span>
        <span className="row-start-2 col-start-2 text-center text-sm text-ink">{label}</span>
        <span className={`row-start-2 col-start-3 ${d === 'E' ? 'text-violet' : ''}`}>→</span>
        <span className={`row-start-3 col-start-2 ${d === 'S' ? 'text-violet' : ''}`}>↓</span>
      </div>
    </div>
  )
}
