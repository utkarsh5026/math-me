import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Btn, Card, Chip, PALETTE, PageTitle } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { buzz } from '../lib/sound'

/**
 * Loop (Slitherlink) prototype, round 2: Licorice, made sweeter.
 *
 * Kirti picked the Licorice look and asked for it to be more fun. This round
 * keeps only that look and turns the board into a candy shop:
 *  - a candy-cane frame and a cream tray with a few sprinkles;
 *  - the dots are gumdrops that squish when a rope reaches them and take the
 *    rope's colour once it passes through;
 *  - the rope is twisted licorice in a flavour you pick (strawberry, blue
 *    raspberry, lemon, grape or rainbow), and drawing puffs out sprinkles;
 *  - numbers are wrapped sweets: they smile and say "Yum!" when met, frown and
 *    wobble when they have too many sides;
 *  - a wrong closed loop turns sour green and jiggles like jelly;
 *  - a solve rolls a gumball round the loop, then fills the inside with
 *    candies ring by ring and counts them.
 *
 * After a solve, tap any candy to send a ray out to the edge and count the
 * crossings (odd means inside), the idea the puzzle is built on.
 *
 * Fake boards only (both checked unique by an exact search). Nothing here
 * touches storage, XP or real game logic.
 */

type Size = '5×5' | '6×6'
type Ed = 0 | 1 | 2 // empty, line, ✕
type Flavor = 'strawberry' | 'blue' | 'lemon' | 'grape' | 'rainbow'

const BOARDS: Record<Size, { w: number; h: number; ins: string[]; clues: string[] }> = {
  '5×5': { w: 5, h: 5, ins: ['00000', '00100', '11110', '00111', '01111'], clues: ['..1.0', '...20', '320..', '.3102', '13...'] },
  '6×6': { w: 6, h: 6, ins: ['010100', '111100', '111100', '011110', '001011', '000010'], clues: ['.333.0', '2...1.', '2.01..', '..0...', '02...3', '0.11.2'] },
}

const S = 60 // cell size in SVG units
const P = 26 // padding

const FLAVORS: { v: Flavor; label: string; tone: 'pink' | 'sky' | 'sun' | 'violet' | 'orange' }[] = [
  { v: 'strawberry', label: 'Strawberry', tone: 'pink' },
  { v: 'blue', label: 'Blue raspberry', tone: 'sky' },
  { v: 'lemon', label: 'Lemon', tone: 'sun' },
  { v: 'grape', label: 'Grape', tone: 'violet' },
  { v: 'rainbow', label: 'Rainbow', tone: 'orange' },
]
type Trio = readonly [string, string, string]
const RAINBOW: Trio[] = [PALETTE.pink, PALETTE.orange, PALETTE.sun, PALETTE.mint, PALETTE.sky, PALETTE.violet]
const ROPE: Record<Exclude<Flavor, 'rainbow'>, Trio> = {
  strawberry: PALETTE.pink, blue: PALETTE.sky, lemon: PALETTE.sun, grape: PALETTE.violet,
}
const ropeColor = (f: Flavor, i: number): Trio => (f === 'rainbow' ? RAINBOW[i % RAINBOW.length] : ROPE[f])
const SOUR: Trio = PALETTE.lime
const YUM = ['Yum!', 'Sweet!', 'Tasty!', 'Nice!', 'Sugar!']
const SPRINKLE = [PALETTE.pink[0], PALETTE.sky[0], PALETTE.sun[0], PALETTE.mint[0], PALETTE.violet[0], PALETTE.orange[0]]

// ---------- tiny local sounds (same style as src/lib/sound.ts) ----------

let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.16, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain()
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
const on = () => { try { return getData().sound } catch { return false } }
const snd = {
  /** A rope piece goes down: a springy pluck that climbs as the loop grows. */
  draw(len: number) { if (!on()) return; const f = 392 * Math.pow(2, (Math.min(len, 24) * 0.5) / 12); tone(f, 0, 0.09, 'triangle', 0.11, f * 1.35) },
  /** Rubbing a piece out: the pluck sliding down. */
  erase() { if (!on()) return; tone(620, 0, 0.1, 'sine', 0.09, 280) },
  /** ✕ placed: a sprinkle tick. */
  cross() { if (!on()) return; tone(1500, 0, 0.03, 'square', 0.03); tone(1900, 0.03, 0.03, 'square', 0.025) },
  /** A sweet is happy: a pop, then two bells (one step higher for each sweet in a row). */
  met(streak: number) {
    if (!on()) return
    const k = Math.pow(2, (Math.min(streak, 6) * 2) / 12)
    tone(700, 0, 0.05, 'sine', 0.14, 1400); tone(784 * k, 0.05, 0.1, 'sine', 0.1); tone(1175 * k, 0.1, 0.18, 'sine', 0.09)
  },
  /** Too many sides, or a gumdrop with three ropes: a low boing. */
  over() { if (!on()) return; tone(330, 0, 0.22, 'sine', 0.14, 130) },
  /** The loop closes but the sweets disagree: a sour wah-wah. */
  womp() { if (!on()) return; tone(330, 0, 0.2, 'square', 0.06, 290); tone(260, 0.2, 0.34, 'square', 0.06, 190) },
  /** Solved: a gumball roll timed to its lap, then a chord. */
  zip(lap: number) { if (!on()) return; tone(330, 0, lap, 'triangle', 0.08, 1320); [523, 659, 784, 1046].forEach((f, i) => tone(f, lap + i * 0.06, 0.4, 'triangle', 0.12)) },
  /** Candies popping in: one bright pop per ring, rising. */
  ring(i: number) { if (!on()) return; const f = 600 * Math.pow(2, (i * 4) / 12); tone(f, 0, 0.08, 'sine', 0.1, f * 1.6) },
  /** Tapping a candy. */
  pop() { if (!on()) return; tone(500, 0, 0.06, 'sine', 0.12, 1100) },
  /** The ray hops a rope. */
  hop(i: number) { if (!on()) return; tone(500 + i * 90, 0, 0.08, 'sine', 0.1, 760 + i * 90) },
  /** The ray's verdict: high for inside, low for outside. */
  verdict(inside: boolean) { if (!on()) return; if (inside) [784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.2, 'triangle', 0.12)); else tone(300, 0, 0.22, 'triangle', 0.1, 240) },
}

// ---------- board geometry ----------

const hk = (r: number, c: number) => `h${r},${c}` // dot (r,c) to (r,c+1)
const vk = (r: number, c: number) => `v${r},${c}` // dot (r,c) to (r+1,c)
function ends(k: string): [[number, number], [number, number]] {
  const [r, c] = k.slice(1).split(',').map(Number)
  return k[0] === 'h' ? [[r, c], [r, c + 1]] : [[r, c], [r + 1, c]]
}
const xy = (r: number, c: number) => [P + c * S, P + r * S] as const
const sides = (r: number, c: number) => [hk(r, c), hk(r + 1, c), vk(r, c), vk(r, c + 1)]
function dotEdges(r: number, c: number, w: number, h: number) {
  const out: string[] = []
  if (c > 0) out.push(hk(r, c - 1))
  if (c < w) out.push(hk(r, c))
  if (r > 0) out.push(vk(r - 1, c))
  if (r < h) out.push(vk(r, c))
  return out
}

interface Info {
  count: number[][] // ropes around each cell
  deg: number[][] // ropes at each dot
  closed: boolean // the ropes make exactly one closed loop
  path: [number, number][] // dots in loop order when closed
  solved: boolean
}

function analyse(e: Record<string, Ed>, w: number, h: number, clue: (number | null)[][]): Info {
  const L = (k: string) => e[k] === 1
  const count = Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => sides(r, c).filter(L).length))
  const deg = Array.from({ length: h + 1 }, (_, r) => Array.from({ length: w + 1 }, (_, c) => dotEdges(r, c, w, h).filter(L).length))
  const lines = Object.keys(e).filter(L)
  let closed = false, path: [number, number][] = []
  if (lines.length >= 4 && deg.every(row => row.every(d => d === 0 || d === 2))) {
    const [a] = ends(lines[0])
    path = [a]
    let prev = '', cur = a
    for (let guard = 0; guard < 400; guard++) {
      const next = dotEdges(cur[0], cur[1], w, h).find(k => L(k) && k !== prev)!
      const [p, q] = ends(next)
      cur = p[0] === cur[0] && p[1] === cur[1] ? q : p
      prev = next
      if (cur[0] === a[0] && cur[1] === a[1]) break
      path.push(cur)
    }
    closed = path.length === lines.length
  }
  const met = clue.every((row, r) => row.every((v, c) => v === null || v === count[r][c]))
  return { count, deg, closed, path, solved: closed && met }
}

/** How far each inside square is from the loop (0 = touching it), for the candy wave. */
function rings(ins: boolean[][]) {
  const h = ins.length, w = ins[0].length
  const d = ins.map(row => row.map(() => -1))
  let q: [number, number][] = []
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (!ins[r][c]) continue
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dr, dc]) => !ins[r + dr]?.[c + dc])
    if (edge) { d[r][c] = 0; q.push([r, c]) }
  }
  for (let k = 1; q.length; k++) {
    const nq: [number, number][] = []
    for (const [r, c] of q) for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc
      if (ins[rr]?.[cc] && d[rr][cc] < 0) { d[rr][cc] = k; nq.push([rr, cc]) }
    }
    q = nq
  }
  return d
}

/** A small stable "random" number from a few integers, so sprinkles stay put between renders. */
const hash = (...n: number[]) => { let x = 2166136261; for (const v of n) x = Math.imul(x ^ (v + 97), 16777619); return ((x >>> 0) % 1000) / 1000 }

// ---------- the page ----------

export default function LoopProto() {
  const [size, setSize] = useState<Size>('5×5')
  const [flavor, setFlavor] = useState<Flavor>('strawberry')
  const [round, setRound] = useState(0)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Loop" sub="Prototype round 2: Licorice, made sweeter. Draw one loop; numbers count its sides." back="/lab" />
      <p className="mb-3 text-center text-sm font-semibold text-muted">
        A candy shop: gumdrop dots, twisted licorice in the flavour you pick, wrapped sweets that cheer when they're happy, a sour jelly wobble for a wrong loop, and a jar of candy when you solve it.
      </p>
      <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
        {FLAVORS.map(f => <Chip key={f.v} on={flavor === f.v} tone={f.tone} onClick={() => setFlavor(f.v)}>{f.label}</Chip>)}
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        {(Object.keys(BOARDS) as Size[]).map(s => <Chip key={s} on={size === s} tone="lilac" onClick={() => { setSize(s); setRound(r => r + 1) }}>{s}</Chip>)}
      </div>
      <Game key={`${size}:${round}`} size={size} flavor={flavor} onNew={() => setRound(r => r + 1)} />
      <HomeCards />
    </div>
  )
}

type Moment = { m: 'met' | 'over' | 'dead' | 'womp' | 'won' | null; n: number }
type Yum = { r: number; c: number; word: string; id: number }
type Puff = { x: number; y: number; id: number }

function Game({ size, flavor, onNew }: { size: Size; flavor: Flavor; onNew: () => void }) {
  const d = useTheme() === 'dark'
  const B = BOARDS[size]
  const { w, h } = B
  const clue = useMemo(() => B.clues.map(row => [...row].map(ch => (ch === '.' ? null : Number(ch)))), [B])
  const ins = useMemo(() => B.ins.map(row => [...row].map(ch => ch === '1')), [B])
  const solution = useMemo(() => {
    const e: Record<string, Ed> = {}
    const I = (r: number, c: number) => !!ins[r]?.[c]
    for (let r = 0; r <= h; r++) for (let c = 0; c < w; c++) if (I(r - 1, c) !== I(r, c)) e[hk(r, c)] = 1
    for (let r = 0; r < h; r++) for (let c = 0; c <= w; c++) if (I(r, c - 1) !== I(r, c)) e[vk(r, c)] = 1
    return e
  }, [ins, w, h])
  const ring = useMemo(() => rings(ins), [ins])
  const maxRing = Math.max(...ring.flat())
  const candies = ins.flat().filter(Boolean).length

  const [e, setE] = useState<Record<string, Ed>>({})
  const [hist, setHist] = useState<Record<string, Ed>[]>([])
  const origin = useRef<Record<string, [number, number]>>({})
  const order = useRef<Record<string, number>>({}) // draw order, for the rainbow rope
  const drawn = useRef(0)
  const info = useMemo(() => analyse(e, w, h, clue), [e, w, h, clue])
  const [moment, setMoment] = useState<Moment>({ m: null, n: 0 })
  const fire = (m: Moment['m']) => setMoment(x => ({ m, n: x.n + 1 }))
  const [streak, setStreak] = useState(0)
  const [yums, setYums] = useState<Yum[]>([])
  const [puffs, setPuffs] = useState<Puff[]>([])
  const ids = useRef(0)
  const [ray, setRay] = useState<{ r: number; c: number; n: number } | null>(null)
  const [pi, react] = usePi('focus')
  const shake = useAnimationControls()
  const reduce = useReducedMotion()
  const lap = reduce ? 0 : Math.min(1.6, 0.5 + info.path.length * 0.035)
  const sour = moment.m === 'womp' && info.closed && !info.solved

  function puff(r: number, c: number) {
    if (reduce) return
    const id = ++ids.current, [x, y] = xy(r, c)
    setPuffs(ps => [...ps.slice(-6), { x, y, id }])
    window.setTimeout(() => setPuffs(ps => ps.filter(p => p.id !== id)), 600)
  }
  function addLine(next: Record<string, Ed>, k: string, from: [number, number], to: [number, number]) {
    next[k] = 1
    origin.current[k] = from
    order.current[k] = drawn.current++
    snd.draw(Object.values(next).filter(v => v === 1).length)
    puff(to[0], to[1])
  }
  const stamp = (keys: string[]) => keys.forEach(k => { order.current[k] = drawn.current++ })

  // Sounds, words and Pi for the changes each edit makes.
  const prev = useRef<Info>(info)
  useEffect(() => {
    const was = prev.current
    prev.current = info
    if (info.solved && !was.solved) {
      snd.zip(lap); buzz(40); react('party'); fire('won')
      const t1 = window.setTimeout(() => blast(1), lap * 1000)
      const ts = Array.from({ length: maxRing + 1 }, (_, i) => window.setTimeout(() => snd.ring(i), (lap + 0.15 + i * 0.14) * 1000))
      return () => { clearTimeout(t1); ts.forEach(clearTimeout) }
    }
    if (info.closed && !was.closed && !info.solved) {
      snd.womp(); buzz(80); react('oops'); fire('womp'); setStreak(0)
      shake.start({ scaleX: [1, 1.04, 0.97, 1.02, 1], scaleY: [1, 0.95, 1.03, 0.98, 1], transition: { duration: 0.5 } })
      return
    }
    const newlyMet: [number, number][] = []
    let gotOver = false
    clue.forEach((row, r) => row.forEach((v, c) => {
      if (v === null) return
      const a = was.count[r][c], b = info.count[r][c]
      if (b === v && a !== v) newlyMet.push([r, c])
      if (b > v && a <= v) gotOver = true
    }))
    const dead = info.deg.some((row, r) => row.some((x, c) => x > 2 && was.deg[r][c] <= 2))
    if (gotOver || dead) { snd.over(); buzz(30); fire(dead ? 'dead' : 'over'); setStreak(0); react('oops') }
    else if (newlyMet.length) {
      const s = streak + newlyMet.length
      setStreak(s); snd.met(s); fire('met')
      if (s >= 3 && s % 3 === 0) react('cheer')
      const add = newlyMet.map(([r, c], i) => ({ r, c, word: YUM[(s + i) % YUM.length], id: ++ids.current }))
      setYums(ys => [...ys, ...add])
      window.setTimeout(() => setYums(ys => ys.filter(y => !add.some(a => a.id === y.id))), 1000)
    }
  }, [info])

  function edit(next: Record<string, Ed>) { setHist(hs => [...hs.slice(-60), e]); setE(next); setRay(null) }

  // ----- pointer: drag from dot to dot, or tap a gap to cycle -----
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ dot: [number, number] | null; tap: string | null; moved: boolean; base: Record<string, Ed>; cur: Record<string, Ed> } | null>(null)
  const toGrid = (ev: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const vx = ((ev.clientX - r.left) / r.width) * (w * S + 2 * P), vy = ((ev.clientY - r.top) / r.height) * (h * S + 2 * P)
    return [(vy - P) / S, (vx - P) / S] as const // row, col in dot units
  }
  const inDots = (r: number, c: number) => r >= 0 && r <= h && c >= 0 && c <= w
  function nearestEdge(gr: number, gc: number): string | null {
    const hr = Math.round(gr), hc = Math.floor(gc), vc = Math.round(gc), vr = Math.floor(gr)
    const dh = Math.abs(gr - hr), dv = Math.abs(gc - vc)
    const okH = hr >= 0 && hr <= h && hc >= 0 && hc < w, okV = vc >= 0 && vc <= w && vr >= 0 && vr < h
    if (okH && (!okV || dh <= dv)) return dh < 0.45 ? hk(hr, hc) : null
    if (okV) return dv < 0.45 ? vk(vr, vc) : null
    return null
  }
  function down(ev: RPointerEvent) {
    if (info.solved) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const [gr, gc] = toGrid(ev)
    const dr = Math.round(gr), dc = Math.round(gc)
    const nearDot = inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3
    drag.current = { dot: nearDot ? [dr, dc] : null, tap: nearDot ? null : nearestEdge(gr, gc), moved: false, base: e, cur: e }
  }
  function move(ev: RPointerEvent) {
    const dg = drag.current
    if (!dg) return
    const [gr, gc] = toGrid(ev)
    const dr = Math.round(gr), dc = Math.round(gc)
    if (!dg.dot) {
      // A tap that wandered onto a dot becomes a drag from there.
      if (inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3) { dg.dot = [dr, dc]; dg.tap = null }
      return
    }
    if (!inDots(dr, dc) || Math.hypot(gr - dr, gc - dc) > 0.36) return
    const [r0, c0] = dg.dot
    if (Math.abs(dr - r0) + Math.abs(dc - c0) !== 1) return
    const k = dr === r0 ? hk(r0, Math.min(c0, dc)) : vk(Math.min(r0, dr), c0)
    const next = { ...dg.cur }
    if (next[k] === 1) { delete next[k]; snd.erase() } else addLine(next, k, [r0, c0], [dr, dc])
    if (!dg.moved) setHist(hs => [...hs.slice(-60), dg.base])
    dg.moved = true; dg.cur = next; dg.dot = [dr, dc]
    setE(next); setRay(null)
  }
  function up() {
    const dg = drag.current
    drag.current = null
    if (!dg || dg.moved || !dg.tap) return
    const k = dg.tap, cur = e[k] ?? 0
    const next = { ...e }
    if (cur === 0) { const [a, b] = ends(k); addLine(next, k, a, b) }
    else if (cur === 1) { next[k] = 2; snd.cross() }
    else { delete next[k]; snd.erase() }
    edit(next)
  }

  function tapCell(r: number, c: number) {
    if (!info.solved) return
    snd.pop()
    const n = Array.from({ length: w - c }, (_, i) => c + 1 + i).filter(cc => e[vk(r, cc)] === 1).length
    setRay(x => ({ r, c, n: (x?.n ?? 0) + 1 }))
    for (let i = 0; i < n; i++) window.setTimeout(() => snd.hop(i), 250 + i * 220)
    window.setTimeout(() => snd.verdict(n % 2 === 1), 300 + n * 220)
  }

  const status = info.solved ? 'Sweet! One loop, every number happy.'
    : sour ? "Sour! That's a loop, but some sweets disagree."
    : info.deg.flat().some(x => x > 2) ? 'A gumdrop can only hold two ropes.'
    : 'Draw one loop. Each sweet counts its sides.'

  const W = w * S + 2 * P, H = h * S + 2 * P
  const cellXY = (r: number, c: number) => [P + c * S, P + r * S] as const
  const solved = info.solved
  const tray = d ? '#2a1838' : '#fff6fa'
  const frame = d ? `repeating-linear-gradient(45deg, ${PALETTE.pink[1]} 0 12px, #3a2050 12px 24px)` : `repeating-linear-gradient(45deg, ${PALETTE.pink[0]} 0 12px, #ffffff 12px 24px)`

  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <Mascot {...pi} size={72} />
        <div className="min-w-0">
          <motion.p key={status} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-display text-lg font-bold">{status}</motion.p>
          <AnimatePresence>
            {streak >= 2 && !solved && (
              <motion.span key={streak} initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
                className="mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-bold" style={{ background: PALETTE.mint[0], color: PALETTE.mint[2] }}>
                {streak} sweets in a row
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <motion.div animate={shake} className="mx-auto w-full max-w-[440px] rounded-[28px] p-2.5" style={{ background: frame, boxShadow: `0 6px 0 ${PALETTE.pink[1]}` }}>
        <div className="rounded-[20px]" style={{ background: tray }}>
          <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
            <Sprinkles w={w} h={h} clue={clue} dim={solved} />

            {/* the candy jar: the inside fills ring by ring after a solve */}
            {solved && ins.flatMap((row, r) => row.map((isIn, c) => isIn
              ? <Candy key={`in${r},${c}`} x={cellXY(r, c)[0] + S / 2} y={cellXY(r, c)[1] + S / 2} kind={(r * 3 + c * 5) % 4} color={RAINBOW[(r + c * 2) % RAINBOW.length]}
                  delay={lap + 0.12 + ring[r][c] * 0.14} bump={ray && ray.r === r && ray.c === c ? ray.n : 0} />
              : null))}

            {/* tap targets for the ray, after a solve */}
            {solved && ins.flatMap((row, r) => row.map((_, c) => {
              const [x, y] = cellXY(r, c)
              return <rect key={`t${r},${c}`} x={x} y={y} width={S} height={S} fill="transparent" style={{ cursor: 'pointer' }} onPointerDown={ev => { ev.stopPropagation(); tapCell(r, c) }} />
            }))}

            {/* ✕ marks: two crossed sprinkles */}
            {Object.entries(e).filter(([, v]) => v === 2).map(([k]) => {
              const [[r1, c1], [r2, c2]] = ends(k)
              const [x1, y1] = xy(r1, c1), [x2, y2] = xy(r2, c2), mx = (x1 + x2) / 2, my = (y1 + y2) / 2
              const col = d ? PALETTE.lilac[1] : PALETTE.lilac[0]
              return (
                <motion.g key={k} initial={reduce ? false : { scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }} style={{ transformOrigin: `${mx}px ${my}px` }} pointerEvents="none">
                  <path d={`M${mx - 6} ${my - 6}L${mx + 6} ${my + 6}M${mx + 6} ${my - 6}L${mx - 6} ${my + 6}`} stroke={col} strokeWidth={4.5} strokeLinecap="round" />
                </motion.g>
              )
            })}

            {/* rope */}
            <motion.g animate={sour && !reduce ? { y: [0, -3, 2, -1, 0] } : { y: 0 }} transition={{ duration: 0.45 }}>
              {Object.entries(e).filter(([, v]) => v === 1).map(([k]) => {
                const o = origin.current[k] ?? ends(k)[0]
                const [a, b] = ends(k)
                const far = a[0] === o[0] && a[1] === o[1] ? b : a
                const [x1, y1] = xy(o[0], o[1]), [x2, y2] = xy(far[0], far[1])
                const col = sour ? SOUR : ropeColor(flavor, order.current[k] ?? 0)
                return <Rope key={k} x1={x1} y1={y1} x2={x2} y2={y2} face={col[0]} side={col[1]} />
              })}
            </motion.g>

            {/* gumball lap, after a solve */}
            {solved && !reduce && info.path.length > 0 && (
              <motion.g initial={{ x: xy(...info.path[0])[0], y: xy(...info.path[0])[1], opacity: 1 }}
                animate={{ x: [...info.path, info.path[0]].map(p => xy(p[0], p[1])[0]), y: [...info.path, info.path[0]].map(p => xy(p[0], p[1])[1]), opacity: [1, 1, 0] }}
                transition={{ duration: lap, ease: 'linear', opacity: { duration: lap + 0.2, times: [0, 0.9, 1] } }}>
                <motion.g animate={{ rotate: 720 }} transition={{ duration: lap, ease: 'linear' }}>
                  <circle r={11} fill={PALETTE.sun[0]} />
                  <path d="M-11 0a11 11 0 0 0 22 0" fill={PALETTE.coral[0]} />
                  <circle cx={-4} cy={-4} r={3} fill="#fff" opacity={0.8} />
                </motion.g>
              </motion.g>
            )}

            {/* gumdrop dots */}
            {Array.from({ length: h + 1 }, (_, r) => Array.from({ length: w + 1 }, (_, c) => {
              const [x, y] = xy(r, c)
              const deg = info.deg[r][c]
              const thru = dotEdges(r, c, w, h).filter(k => e[k] === 1)
              const col = sour && deg ? SOUR : thru.length ? ropeColor(flavor, Math.max(...thru.map(k => order.current[k] ?? 0))) : null
              return <Gumdrop key={`d${r},${c}`} x={x} y={y} deg={deg} col={col} dark={d} />
            }))}

            {/* sprinkle puffs while drawing */}
            {puffs.map(p => <SprinklePuff key={p.id} x={p.x} y={p.y} seed={p.id} />)}

            {/* wrapped sweets (the numbers) */}
            {clue.flatMap((row, r) => row.map((v, c) => {
              if (v === null) return null
              const [x, y] = cellXY(r, c)
              const n = info.count[r][c]
              const state = n === v ? 'met' : n > v ? 'over' : 'open'
              return <Sweet key={`c${r},${c}`} x={x + S / 2} y={y + S / 2} v={v} state={state} dark={d} hidden={solved && ins[r][c]} />
            }))}

            {/* "Yum!" words */}
            <AnimatePresence>
              {yums.map(y => {
                const [x, yy] = cellXY(y.r, y.c)
                return <YumWord key={y.id} x={x + S / 2} y={yy + 6} word={y.word} />
              })}
            </AnimatePresence>

            {/* the crossing ray */}
            <AnimatePresence>{ray && <Ray key={`ray${ray.n}`} r={ray.r} c={ray.c} w={w} e={e} />}</AnimatePresence>
          </svg>
        </div>
      </motion.div>

      <AnimatePresence>
        {solved && (
          <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: lap + 0.3 + maxRing * 0.14 }}
            className="mx-auto mt-3 w-fit rounded-full px-4 py-1.5 font-display text-lg font-bold" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 4px 0 ${PALETTE.sun[1]}` }}>
            You boxed in {candies} candies!
          </motion.div>
        )}
      </AnimatePresence>
      {solved && <p className="mt-2 text-center font-bold text-muted">Tap any candy: count the ropes between it and the edge. Odd means inside.</p>}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Btn tone="white" depth={5} className="px-4 text-base" disabled={!hist.length} onClick={() => { setE(hist[hist.length - 1]); setHist(hs => hs.slice(0, -1)); setRay(null) }}>Undo</Btn>
        <Btn tone="white" depth={5} className="px-4 text-base" onClick={() => edit({})}>Clear</Btn>
        <Btn tone="pink" depth={5} className="px-4 text-base" onClick={onNew}>New board</Btn>
      </div>

      <Card className="mt-6">
        <p className="mb-2 font-display text-lg font-bold">Try the moments</p>
        <p className="mb-3 text-sm font-semibold text-muted">Drag from a gumdrop to lay rope, drag back to take it up. Tap a gap: rope, ✕, empty.</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => { const r = clue.findIndex(row => row.some(v => v !== null && v > 0)); const c = clue[r].findIndex(v => v !== null && v > 0); const need = clue[r][c]!; const next = { ...e }; const ks = sides(r, c).filter(k => solution[k]).slice(0, need); ks.forEach(k => { next[k] = 1 }); stamp(ks); edit(next) }}>Make a sweet happy</Chip>
          <Chip on={false} tone="coral" onClick={() => { const r = clue.findIndex(row => row.some(v => v !== null && v < 3)); const c = clue[r].findIndex(v => v !== null && v < 3); const next = { ...e }; sides(r, c).forEach(k => { next[k] = 1 }); stamp(sides(r, c)); edit(next) }}>Too many sides</Chip>
          <Chip on={false} tone="lime" onClick={() => { const next: Record<string, Ed> = {}; for (let c = 0; c < w; c++) { next[hk(0, c)] = 1; next[hk(h, c)] = 1 } for (let r = 0; r < h; r++) { next[vk(r, 0)] = 1; next[vk(r, w)] = 1 } stamp(Object.keys(next)); edit(next) }}>Sour loop</Chip>
          <Chip on={false} tone="violet" onClick={() => { stamp(Object.keys(solution)); edit({ ...solution }) }}>Solve it</Chip>
        </div>
      </Card>
    </div>
  )
}

// ---------- pieces ----------

/** Twisted licorice: a darker underside, the rope, twist bands and a shine. Springs fat as it lands. */
function Rope({ x1, y1, x2, y2, face, side }: { x1: number; y1: number; x2: number; y2: number; face: string; side: string }) {
  const reduce = useReducedMotion()
  const fat = { type: 'spring' as const, stiffness: 600, damping: 11 }
  const init = reduce ? false : { pathLength: 0, strokeWidth: 4 }
  return (
    <g pointerEvents="none">
      <motion.line x1={x1} y1={y1 + 4} x2={x2} y2={y2 + 4} strokeLinecap="round" initial={init} animate={{ pathLength: 1, strokeWidth: 13, stroke: side }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: fat }} />
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" initial={init} animate={{ pathLength: 1, strokeWidth: 13, stroke: face }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: fat }} />
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,.3)" strokeWidth={13} strokeDasharray="3 7" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
      <motion.line x1={x1} y1={y1 - 3} x2={x2} y2={y2 - 3} stroke="rgba(255,255,255,.55)" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="5 11" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
    </g>
  )
}

/** A gumdrop dot: squishes whenever a rope arrives or leaves, takes the rope's colour, pulses coral with three ropes. */
function Gumdrop({ x, y, deg, col, dark }: { x: number; y: number; deg: number; col: Trio | null; dark: boolean }) {
  const reduce = useReducedMotion()
  const bad = deg > 2
  const face = bad ? PALETTE.coral[0] : col ? col[0] : dark ? '#4a3a6a' : '#efe6ff'
  const side = bad ? PALETTE.coral[1] : col ? col[1] : dark ? '#1c1030' : '#cdbcf5'
  const dome = (dy: number) => `M${x - 8} ${y + 5 + dy}Q${x - 8} ${y - 8 + dy} ${x} ${y - 8 + dy}Q${x + 8} ${y - 8 + dy} ${x + 8} ${y + 5 + dy}Z`
  return (
    <motion.g key={deg} pointerEvents="none" style={{ transformOrigin: `${x}px ${y + 7}px` }}
      initial={reduce || deg === 0 ? false : { scaleX: 1.35, scaleY: 0.65 }}
      animate={bad && !reduce ? { scaleX: [1, 1.3, 1], scaleY: [1, 1.3, 1] } : { scaleX: 1, scaleY: 1 }}
      transition={bad && !reduce ? { duration: 0.6, repeat: Infinity } : { type: 'spring', stiffness: 700, damping: 10 }}>
      <path d={dome(3)} fill={side} />
      <path d={dome(0)} fill={face} />
      <circle cx={x - 3} cy={y - 3} r={1.6} fill="#fff" opacity={0.85} />
      <circle cx={x + 2.5} cy={y + 1} r={1} fill="#fff" opacity={0.7} />
    </motion.g>
  )
}

/** A number on a wrapped sweet. Happy (mint, smile, a hop) when met; grumpy (coral, frown, a wobble) when over. */
function Sweet({ x, y, v, state, dark, hidden }: { x: number; y: number; v: number; state: 'met' | 'over' | 'open'; dark: boolean; hidden: boolean }) {
  const reduce = useReducedMotion()
  const [face, side, ink] = state === 'met' ? PALETTE.mint : state === 'over' ? PALETTE.coral : [dark ? '#3a2a58' : '#ffffff', dark ? '#1c1030' : '#e7dcfb', 'var(--color-ink)']
  const anim = hidden ? { scale: 0, opacity: 0 }
    : reduce ? { scale: 1, opacity: 1 }
    : state === 'met' ? { y: [0, -9, 0], rotate: [0, -8, 8, 0], scale: 1, opacity: 1 }
    : state === 'over' ? { x: [0, -4, 4, -3, 3, 0], rotate: [0, 6, -6, 0], scale: 1, opacity: 1 }
    : { scale: 1, opacity: 1 }
  const wrap = (dir: 1 | -1, dy: number) => `M${x + dir * 14} ${y - 4 + dy}L${x + dir * 26} ${y - 13 + dy}L${x + dir * 26} ${y + 5 + dy}Z`
  return (
    <motion.g key={state} animate={anim} transition={{ duration: hidden ? 0.2 : 0.42 }} style={{ transformOrigin: `${x}px ${y}px` }} pointerEvents="none">
      <path d={wrap(-1, 3)} fill={side} /><path d={wrap(1, 3)} fill={side} />
      <path d={wrap(-1, 0)} fill={face} stroke={side} strokeWidth={1.5} strokeLinejoin="round" /><path d={wrap(1, 0)} fill={face} stroke={side} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={x} cy={y - 1} r={17} fill={side} />
      <circle cx={x} cy={y - 4} r={17} fill={face} />
      {state === 'open' && <path d={`M${x - 12} ${y - 12}q4 -5 9 -6`} stroke={dark ? 'rgba(255,255,255,.25)' : PALETTE.pink[0]} strokeWidth={2.5} strokeLinecap="round" fill="none" opacity={0.6} />}
      <text x={x} y={state === 'open' ? y - 4 : y - 7} textAnchor="middle" dominantBaseline="central" className="num font-display" fontSize={state === 'open' ? 22 : 19} fontWeight={700} fill={ink}>{v}</text>
      {state === 'met' && <path d={`M${x - 5} ${y + 4}q5 4 10 0`} stroke={ink} strokeWidth={2} strokeLinecap="round" fill="none" />}
      {state === 'over' && <path d={`M${x - 5} ${y + 7}q5 -4 10 0`} stroke={ink} strokeWidth={2} strokeLinecap="round" fill="none" />}
      {state === 'met' && !reduce && !hidden && <SprinkleBurst x={x} y={y - 4} />}
    </motion.g>
  )
}

/** One candy for the jar: a swirl lolly, a wrapped bonbon, a heart gummy or a star. */
function Candy({ x, y, kind, color, delay, bump }: { x: number; y: number; kind: number; color: Trio; delay: number; bump: number }) {
  const reduce = useReducedMotion()
  const [face, side] = color
  const heart = `M${x} ${y + 16}C${x - 22} ${y + 2} ${x - 14} ${y - 17} ${x} ${y - 7}C${x + 14} ${y - 17} ${x + 22} ${y + 2} ${x} ${y + 16}Z`
  const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 8 : 18; return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}` }).join(' ')
  const body = kind === 0
    ? <><circle cx={x} cy={y + 3} r={17} fill={side} /><circle cx={x} cy={y} r={17} fill={face} /><path d={`M${x} ${y}m-2 0a2 2 0 1 1 4 0a5 5 0 1 1 -9 0a8 8 0 1 1 15 0a11 11 0 1 1 -20 0`} stroke="#fff" strokeWidth={2.5} fill="none" opacity={0.75} strokeLinecap="round" /></>
    : kind === 1
    ? <><rect x={x - 13} y={y - 10} width={26} height={22} rx={8} fill={side} /><path d={`M${x - 13} ${y - 2}l-9 -7v14zM${x + 13} ${y - 2}l9 -7v14z`} fill={face} stroke={side} strokeWidth={1.5} strokeLinejoin="round" /><rect x={x - 13} y={y - 13} width={26} height={22} rx={8} fill={face} /><rect x={x - 8} y={y - 10} width={6} height={4} rx={2} fill="#fff" opacity={0.7} /></>
    : kind === 2
    ? <><path d={heart} fill={side} transform="translate(0 3)" /><path d={heart} fill={face} /><circle cx={x - 7} cy={y - 5} r={3} fill="#fff" opacity={0.7} /></>
    : <><polygon points={star} fill={side} transform="translate(0 3)" strokeLinejoin="round" stroke={side} strokeWidth={3} /><polygon points={star} fill={face} strokeLinejoin="round" stroke={face} strokeWidth={3} /><circle cx={x - 3} cy={y - 5} r={2.5} fill="#fff" opacity={0.75} /></>
  return (
    <motion.g key={bump} pointerEvents="none" style={{ transformOrigin: `${x}px ${y}px` }}
      initial={reduce ? false : bump ? { scale: 1 } : { scale: 0, rotate: -50 }}
      animate={bump && !reduce ? { scale: [1, 1.25, 1], rotate: [0, -10, 10, 0] } : { scale: 1, rotate: 0 }}
      transition={bump ? { duration: 0.35 } : { type: 'spring', stiffness: 520, damping: 13, delay }}>
      {body}
    </motion.g>
  )
}

/** A few sprinkles on the tray, away from the numbers. */
function Sprinkles({ w, h, clue, dim }: { w: number; h: number; clue: (number | null)[][]; dim: boolean }) {
  const bits: { x: number; y: number; a: number; col: string }[] = []
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (clue[r][c] !== null || hash(r, c) > 0.55) continue
    bits.push({ x: P + c * S + 16 + hash(r, c, 1) * 28, y: P + r * S + 16 + hash(r, c, 2) * 28, a: hash(r, c, 3) * 180, col: SPRINKLE[Math.floor(hash(r, c, 4) * SPRINKLE.length)] })
  }
  return (
    <g pointerEvents="none" opacity={dim ? 0 : 0.45} style={{ transition: 'opacity .3s' }}>
      {bits.map((b, i) => <rect key={i} x={b.x - 4} y={b.y - 1.5} width={8} height={3} rx={1.5} fill={b.col} transform={`rotate(${b.a} ${b.x} ${b.y})`} />)}
    </g>
  )
}

/** Sprinkles that puff out of a gumdrop when a rope reaches it. */
function SprinklePuff({ x, y, seed }: { x: number; y: number; seed: number }) {
  return (
    <g pointerEvents="none">
      {Array.from({ length: 5 }, (_, i) => {
        const a = hash(seed, i) * Math.PI * 2, dist = 14 + hash(seed, i, 1) * 10
        return (
          <motion.rect key={i} x={x - 3.5} y={y - 1.25} width={7} height={2.5} rx={1.25} fill={SPRINKLE[(seed + i) % SPRINKLE.length]}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: Math.cos(a) * dist, y: Math.sin(a) * dist, opacity: 0, rotate: 200 }}
            transition={{ duration: 0.5, ease: 'easeOut' }} style={{ transformOrigin: `${x}px ${y}px` }} />
        )
      })}
    </g>
  )
}

/** A ring of sprinkles when a sweet becomes happy. */
function SprinkleBurst({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4
        return (
          <motion.rect key={i} x={x - 3.5} y={y - 1.25} width={7} height={2.5} rx={1.25} fill={SPRINKLE[i % SPRINKLE.length]}
            initial={{ x: 0, y: 0, opacity: 1, rotate: (a * 180) / Math.PI }} animate={{ x: Math.cos(a) * 30, y: Math.sin(a) * 30, opacity: 0, rotate: (a * 180) / Math.PI }}
            transition={{ duration: 0.45, ease: 'easeOut' }} style={{ transformOrigin: `${x}px ${y}px` }} />
        )
      })}
    </g>
  )
}

/** "Yum!" rising off a sweet that just got happy. */
function YumWord({ x, y, word }: { x: number; y: number; word: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.g pointerEvents="none" initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.6 }} animate={{ opacity: 1, y: -22, scale: 1 }} exit={{ opacity: 0, y: -34 }}
      transition={{ type: 'spring', stiffness: 400, damping: 14 }} style={{ transformOrigin: `${x}px ${y}px` }}>
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="font-display" fontSize={17} fontWeight={800} fill={PALETTE.mint[1]} stroke="#fff" strokeWidth={4} paintOrder="stroke">{word}</text>
    </motion.g>
  )
}

function Ray({ r, c, w, e }: { r: number; c: number; w: number; e: Record<string, Ed> }) {
  const reduce = useReducedMotion()
  const y = P + r * S + S / 2, x0 = P + c * S + S / 2, x1 = P + w * S + P - 4
  const hits = Array.from({ length: w - c }, (_, i) => c + 1 + i).filter(cc => e[vk(r, cc)] === 1)
  const inside = hits.length % 2 === 1
  const dur = 0.25 + hits.length * 0.22
  return (
    <motion.g initial={{ opacity: 1 }} exit={{ opacity: 0 }} pointerEvents="none">
      <motion.line x1={x0} y1={y} x2={x1} y2={y} stroke={PALETTE.violet[0]} strokeWidth={4} strokeDasharray="2 7" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: dur, ease: 'linear' }} />
      <circle cx={x0} cy={y} r={6} fill={PALETTE.violet[0]} />
      {hits.map((cc, i) => {
        const hx = P + cc * S
        return (
          <motion.g key={cc} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.22, type: 'spring', stiffness: 600, damping: 14 }} style={{ transformOrigin: `${hx}px ${y - 18}px` }}>
            <circle cx={hx} cy={y - 18} r={11} fill={PALETTE.violet[0]} />
            <text x={hx} y={y - 18} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={800} fill="#fff" className="num">{i + 1}</text>
          </motion.g>
        )
      })}
      <motion.g initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: dur + 0.05 }}>
        <rect x={x0 - 62} y={y + 10} width={124} height={26} rx={13} fill={inside ? PALETTE.mint[0] : PALETTE.coral[0]} />
        <text x={x0} y={y + 23} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={800} fill={inside ? PALETTE.mint[2] : '#fff'}>
          {hits.length} {hits.length === 1 ? 'crossing' : 'crossings'}: {inside ? 'inside' : 'outside'}
        </text>
      </motion.g>
    </motion.g>
  )
}

/** How the Home card could look (the real card is built from games.ts). */
function HomeCards() {
  const tones = ['orange', 'pink', 'sky'] as const
  return (
    <Card className="mt-6">
      <p className="mb-3 font-display text-lg font-bold">Home card</p>
      <div className="grid grid-cols-3 gap-3">
        {tones.map(t => {
          const [face, side, text] = PALETTE[t]
          return (
            <div key={t} className="aspect-square rounded-3xl p-3" style={{ background: face, boxShadow: `0 5px 0 ${side}`, color: text }}>
              <svg viewBox="0 0 40 40" width={36} height={36} aria-hidden="true">
                <path d="M8 8h16v8h8v16H16v-8H8z" fill="none" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" />
                {[[8, 8], [24, 8], [24, 16], [32, 16], [32, 32], [16, 32], [16, 24], [8, 24]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={2.4} fill="currentColor" />)}
              </svg>
              <p className="mt-1 font-display text-base font-bold leading-tight">Loop</p>
              <p className="text-[11px] font-bold leading-tight opacity-80">Draw one loop round the numbers</p>
            </div>
          )
        })}
      </div>
      <p className="mt-2 text-sm font-semibold text-muted">Orange, pink or sky. Orange is used by only two modes, so it stands apart best; pink matches the licorice but four modes already use it.</p>
    </Card>
  )
}
