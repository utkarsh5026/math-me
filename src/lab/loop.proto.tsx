import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Btn, Card, Chip, PALETTE, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { buzz } from '../lib/sound'

/**
 * Loop (Slitherlink) prototype: three looks for the same puzzle.
 *
 * Draw one closed loop along the dots; each number says how many of its four
 * sides the loop uses. Drag from a dot to draw (drag back to rub out), or tap
 * the gap between two dots: line, then ✕ (no line here), then empty.
 *
 *  A Lights   a string of fairy lights on a calm lilac board; a spark runs
 *             round the closed loop and the inside lights up.
 *  B Licorice a chunky 3D candy rope on a white board; numbers sit on candy
 *             chips that turn mint when they're met; the inside pops up as
 *             candy tiles.
 *  C Fence    Pi's garden: posts and planks on grass, ✕ is a flower; the pen
 *             blooms and Pi hops in.
 *
 * Shared: after a solve, tap any square to send a ray out to the edge and
 * count the crossings (odd means inside), the idea the puzzle is built on.
 *
 * Fake boards only (both checked unique by an exact search). Nothing here
 * touches storage, XP or real game logic.
 */

type Look = 'lights' | 'licorice' | 'fence'
type Size = '5×5' | '6×6'
type Ed = 0 | 1 | 2 // empty, line, ✕

const BOARDS: Record<Size, { w: number; h: number; ins: string[]; clues: string[] }> = {
  '5×5': { w: 5, h: 5, ins: ['00000', '00100', '11110', '00111', '01111'], clues: ['..1.0', '...20', '320..', '.3102', '13...'] },
  '6×6': { w: 6, h: 6, ins: ['010100', '111100', '111100', '011110', '001011', '000010'], clues: ['.333.0', '2...1.', '2.01..', '..0...', '02...3', '0.11.2'] },
}

const S = 60 // cell size in SVG units
const P = 26 // padding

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
  /** A segment joins the loop: a soft note that climbs a whole tone every few segments, so a long loop sounds like it's building. */
  draw(len: number) { if (!on()) return; tone(392 * Math.pow(2, (Math.min(len, 24) * 0.5) / 12), 0, 0.07, 'triangle', 0.1) },
  /** Rubbing a segment out: the same note sliding down. */
  erase() { if (!on()) return; tone(620, 0, 0.09, 'sine', 0.09, 300) },
  /** ✕ placed: a dry tick. */
  cross() { if (!on()) return; tone(1300, 0, 0.025, 'square', 0.03) },
  /** A number has exactly its count: two bright bell notes. */
  met() { if (!on()) return; tone(784, 0, 0.1, 'sine', 0.1); tone(1175, 0.05, 0.16, 'sine', 0.09) },
  /** A number has too many sides, or a dot has three lines: a low bump. */
  over() { if (!on()) return; tone(210, 0, 0.12, 'square', 0.06, 160) },
  /** The loop closes but the numbers disagree: wah-wah. */
  womp() { if (!on()) return; tone(330, 0, 0.2, 'square', 0.06, 290); tone(260, 0.2, 0.32, 'square', 0.06, 200) },
  /** Solved: a glide up timed to the spark's lap, then a chord. */
  zip(lap: number) { if (!on()) return; tone(330, 0, lap, 'triangle', 0.08, 1320); [523, 659, 784, 1046].forEach((f, i) => tone(f, lap + i * 0.06, 0.4, 'triangle', 0.12)) },
  /** Inside wave: one note per ring, rising. */
  ring(i: number) { if (!on()) return; tone(523 * Math.pow(2, (i * 4) / 12), 0, 0.14, 'sine', 0.08) },
  /** The ray hops a line. */
  hop(i: number) { if (!on()) return; tone(500 + i * 90, 0, 0.08, 'sine', 0.1, 760 + i * 90) },
  /** The ray's verdict: high for inside, low for outside. */
  verdict(inside: boolean) { if (!on()) return; inside ? [784, 1046].forEach((f, i) => tone(f, i * 0.07, 0.2, 'triangle', 0.12)) : tone(300, 0, 0.22, 'triangle', 0.1, 240) },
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
  count: number[][] // lines around each cell
  deg: number[][] // lines at each dot
  closed: boolean // the lines make exactly one closed loop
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

/** How far each inside square is from the loop (0 = touching it), for the inside wave. */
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

// ---------- looks ----------

interface Skin {
  board: string; boardSide: string; dot: string; dotSide: string
  line: string; lineSide: string; halo?: string; width: number
  cross: string; clue: string; met: string; over: string; inside: string; ray: string; spark: string
}
const skinFor = (look: Look, d: boolean): Skin => ({
  lights: {
    board: (d ? '#1a1438' : '#f1ecff'), boardSide: (d ? '#0c0920' : '#d9cffc'), dot: (d ? '#3a3070' : '#c9b8ff'), dotSide: (d ? '#0c0920' : '#9a85e6'),
    line: '#ffc83d', lineSide: '#d99a00', halo: (d ? 'rgba(255,200,61,.22)' : 'rgba(255,200,61,.35)'), width: 7,
    cross: (d ? '#6b5fa3' : '#9a85e6'), clue: 'var(--color-ink)', met: '#138a66', over: '#d64545', inside: (d ? '#4a3a12' : '#fff1c4'), ray: '#7b61ff', spark: '#ffffff',
  },
  licorice: {
    board: 'var(--color-card)', boardSide: 'var(--color-side)', dot: (d ? '#3a3070' : '#e2d9ff'), dotSide: (d ? '#0c0920' : '#c9b8ff'),
    line: PALETTE.pink[0], lineSide: PALETTE.pink[1], width: 12,
    cross: (d ? '#6b5fa3' : '#c9b8ff'), clue: 'var(--color-ink)', met: PALETTE.mint[0], over: PALETTE.coral[0], inside: PALETTE.mint[0], ray: PALETTE.violet[0], spark: '#ffffff',
  },
  fence: {
    board: (d ? '#1f3a18' : '#d9f7c2'), boardSide: (d ? '#0f220b' : '#9fd47a'), dot: PALETTE.orange[0], dotSide: PALETTE.orange[1],
    line: '#e0a070', lineSide: '#a8683a', width: 9,
    cross: PALETTE.pink[0], clue: (d ? '#eaffd8' : '#244a08'), met: '#138a66', over: '#d64545', inside: (d ? '#5a4a12' : '#fff3b0'), ray: PALETTE.violet[0], spark: PALETTE.sun[0],
  },
})[look]

const LOOKS: { v: Look; label: string }[] = [{ v: 'lights', label: 'A Lights' }, { v: 'licorice', label: 'B Licorice' }, { v: 'fence', label: 'C Fence' }]
const BLURB: Record<Look, string> = {
  lights: 'A string of fairy lights on a calm board. A spark runs round the finished loop and the inside lights up.',
  licorice: 'A chunky candy rope with a 3D edge. Numbers sit on candy chips: mint when met, coral when over. The inside pops up as candy.',
  fence: "Pi's garden: posts and planks on grass, ✕ is a flower. The pen blooms and Pi hops inside.",
}

// ---------- the page ----------

export default function LoopProto() {
  const [look, setLook] = useState<Look>('licorice')
  const [size, setSize] = useState<Size>('5×5')
  const [round, setRound] = useState(0)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Loop" sub="Prototype: three looks. Draw one loop; numbers count its sides." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">{BLURB[look]}</p>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        {(Object.keys(BOARDS) as Size[]).map(s => <Chip key={s} on={size === s} tone="orange" onClick={() => { setSize(s); setRound(r => r + 1) }}>{s}</Chip>)}
      </div>
      <Game key={`${size}:${round}:${look}`} look={look} size={size} onNew={() => setRound(r => r + 1)} />
      <HomeCards />
    </div>
  )
}

type Moment = { m: 'met' | 'over' | 'dead' | 'womp' | 'won' | null; n: number }

function Game({ look, size, onNew }: { look: Look; size: Size; onNew: () => void }) {
  const d = useTheme() === 'dark'
  const B = BOARDS[size], sk = skinFor(look, d)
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

  const [e, setE] = useState<Record<string, Ed>>({})
  const [hist, setHist] = useState<Record<string, Ed>[]>([])
  const origin = useRef<Record<string, [number, number]>>({})
  const info = useMemo(() => analyse(e, w, h, clue), [e, w, h, clue])
  const [moment, setMoment] = useState<Moment>({ m: null, n: 0 })
  const fire = (m: Moment['m']) => setMoment(x => ({ m, n: x.n + 1 }))
  const [ray, setRay] = useState<{ r: number; c: number; n: number } | null>(null)
  const [pi, react] = usePi('focus')
  const shake = useAnimationControls()
  const reduce = useReducedMotion()
  const lap = reduce ? 0 : Math.min(1.6, 0.5 + info.path.length * 0.035)

  // Sounds and Pi for the changes each edit makes.
  const prev = useRef<Info>(info)
  useEffect(() => {
    const was = prev.current
    prev.current = info
    if (info.solved && !was.solved) {
      snd.zip(lap); buzz(40); react('party'); fire('won')
      const t1 = window.setTimeout(() => blast(1), lap * 1000)
      const ts = Array.from({ length: maxRing + 1 }, (_, i) => window.setTimeout(() => snd.ring(i), (lap + 0.15 + i * 0.12) * 1000))
      return () => { clearTimeout(t1); ts.forEach(clearTimeout) }
    }
    if (info.closed && !was.closed && !info.solved) {
      snd.womp(); buzz(80); react('oops'); fire('womp')
      shake.start({ x: [0, -8, 8, -5, 5, 0], transition: { duration: 0.35 } })
      return
    }
    let gotMet = false, gotOver = false
    clue.forEach((row, r) => row.forEach((v, c) => {
      if (v === null) return
      const a = was.count[r][c], b = info.count[r][c]
      if (b === v && a !== v) gotMet = true
      if (b > v && a <= v) gotOver = true
    }))
    const dead = info.deg.some((row, r) => row.some((d, c) => d > 2 && was.deg[r][c] <= 2))
    if (gotOver || dead) { snd.over(); buzz(30); fire(dead ? 'dead' : 'over') }
    else if (gotMet) { snd.met(); fire('met') }
  }, [info])

  function edit(next: Record<string, Ed>) { setHist(hs => [...hs.slice(-60), e]); setE(next); setRay(null) }
  const lineCount = Object.values(e).filter(v => v === 1).length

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
    const d = drag.current
    if (!d) return
    const [gr, gc] = toGrid(ev)
    const dr = Math.round(gr), dc = Math.round(gc)
    if (!d.dot) {
      // A tap that wandered onto a dot becomes a drag from there.
      if (inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3) { d.dot = [dr, dc]; d.tap = null }
      return
    }
    if (!inDots(dr, dc) || Math.hypot(gr - dr, gc - dc) > 0.36) return
    const [r0, c0] = d.dot
    if (Math.abs(dr - r0) + Math.abs(dc - c0) !== 1) return
    const k = dr === r0 ? hk(r0, Math.min(c0, dc)) : vk(Math.min(r0, dr), c0)
    const next = { ...d.cur }
    if (next[k] === 1) { delete next[k]; snd.erase() } else { next[k] = 1; origin.current[k] = [r0, c0]; snd.draw(Object.values(next).filter(v => v === 1).length) }
    if (!d.moved) setHist(hs => [...hs.slice(-60), d.base])
    d.moved = true; d.cur = next; d.dot = [dr, dc]
    setE(next); setRay(null)
  }
  function up() {
    const d = drag.current
    drag.current = null
    if (!d || d.moved || !d.tap) return
    const k = d.tap, cur = e[k] ?? 0
    const next = { ...e }
    if (cur === 0) { next[k] = 1; origin.current[k] = ends(k)[0]; snd.draw(lineCount + 1) }
    else if (cur === 1) { next[k] = 2; snd.cross() }
    else { delete next[k]; snd.erase() }
    edit(next)
  }

  function tapCell(r: number, c: number) {
    if (!info.solved) return
    const n = Array.from({ length: w - c }, (_, i) => c + 1 + i).filter(cc => e[vk(r, cc)] === 1).length
    setRay(x => ({ r, c, n: (x?.n ?? 0) + 1 }))
    for (let i = 0; i < n; i++) window.setTimeout(() => snd.hop(i), 250 + i * 220)
    window.setTimeout(() => snd.verdict(n % 2 === 1), 300 + n * 220)
  }

  const status = info.solved ? 'One loop, every number happy!'
    : moment.m === 'womp' && info.closed ? "That's a loop, but some numbers disagree."
    : info.deg.flat().some(d => d > 2) ? 'A dot can only take two lines.'
    : 'Draw one loop. Each number counts its sides.'

  const W = w * S + 2 * P, H = h * S + 2 * P
  const cellXY = (r: number, c: number) => [P + c * S, P + r * S] as const
  const inner = info.solved

  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <Mascot {...pi} size={72} />
        <motion.p key={status} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="font-display text-lg font-bold">{status}</motion.p>
      </div>

      <motion.div animate={shake} className="mx-auto w-full max-w-[440px] rounded-3xl p-2" style={{ background: sk.board, boxShadow: `0 6px 0 ${sk.boardSide}` }}>
        <svg ref={svg} viewBox={`0 0 ${W} ${H}`} className="block w-full touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
          {look === 'fence' && <Grass w={w} h={h} />}

          {/* inside fill, after a solve */}
          {inner && ins.flatMap((row, r) => row.map((isIn, c) => {
            if (!isIn) return null
            const [x, y] = cellXY(r, c)
            const delay = lap + 0.12 + ring[r][c] * 0.12
            return look === 'licorice'
              ? <motion.rect key={`in${r},${c}`} x={x + 6} y={y + 6} width={S - 12} height={S - 12} rx={12} fill={sk.inside} style={{ filter: `drop-shadow(0 4px 0 ${PALETTE.mint[1]})`, transformOrigin: `${x + S / 2}px ${y + S / 2}px` }}
                  initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18, delay }} />
              : <motion.rect key={`in${r},${c}`} x={x} y={y} width={S} height={S} fill={sk.inside}
                  initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25, delay }} />
          }))}
          {inner && look === 'fence' && ins.flatMap((row, r) => row.map((isIn, c) => isIn && clue[r][c] === null
            ? <Flower key={`fl${r},${c}`} x={cellXY(r, c)[0] + S / 2} y={cellXY(r, c)[1] + S / 2} delay={lap + 0.2 + ring[r][c] * 0.12} big /> : null))}

          {/* tap targets for the ray, after a solve */}
          {inner && ins.flatMap((row, r) => row.map((_, c) => {
            const [x, y] = cellXY(r, c)
            return <rect key={`t${r},${c}`} x={x} y={y} width={S} height={S} fill="transparent" style={{ cursor: 'pointer' }} onPointerDown={ev => { ev.stopPropagation(); tapCell(r, c) }} />
          }))}

          {/* ✕ marks */}
          {Object.entries(e).filter(([, v]) => v === 2).map(([k]) => {
            const [[r1, c1], [r2, c2]] = ends(k)
            const [x1, y1] = xy(r1, c1), [x2, y2] = xy(r2, c2), mx = (x1 + x2) / 2, my = (y1 + y2) / 2
            return look === 'fence'
              ? <Flower key={k} x={mx} y={my} delay={0} />
              : <motion.g key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }} style={{ transformOrigin: `${mx}px ${my}px` }}>
                  <path d={`M${mx - 6} ${my - 6}L${mx + 6} ${my + 6}M${mx + 6} ${my - 6}L${mx - 6} ${my + 6}`} stroke={sk.cross} strokeWidth={3.5} strokeLinecap="round" />
                </motion.g>
          })}

          {/* lines */}
          {Object.entries(e).filter(([, v]) => v === 1).map(([k]) => {
            const o = origin.current[k] ?? ends(k)[0]
            const [a, b] = ends(k)
            const far = a[0] === o[0] && a[1] === o[1] ? b : a
            const [x1, y1] = xy(o[0], o[1]), [x2, y2] = xy(far[0], far[1])
            return <Segment key={k} look={look} sk={sk} x1={x1} y1={y1} x2={x2} y2={y2} bad={moment.m === 'womp' && info.closed && !info.solved} />
          })}

          {/* spark lap, after a solve */}
          {inner && !reduce && info.path.length > 0 && (
            <motion.circle r={look === 'licorice' ? 8 : 7} fill={sk.spark} stroke={look === 'lights' ? sk.line : 'none'} strokeWidth={3}
              initial={{ cx: xy(...info.path[0])[0], cy: xy(...info.path[0])[1], opacity: 1 }}
              animate={{ cx: [...info.path, info.path[0]].map(p => xy(p[0], p[1])[0]), cy: [...info.path, info.path[0]].map(p => xy(p[0], p[1])[1]), opacity: [1, 1, 0] }}
              transition={{ duration: lap, ease: 'linear', opacity: { duration: lap + 0.2, times: [0, 0.9, 1] } }} />
          )}

          {/* dots */}
          {Array.from({ length: h + 1 }, (_, r) => Array.from({ length: w + 1 }, (_, c) => {
            const [x, y] = xy(r, c)
            const d = info.deg[r][c]
            return <Dot key={`d${r},${c}`} look={look} sk={sk} x={x} y={y} deg={d} />
          }))}

          {/* clues */}
          {clue.flatMap((row, r) => row.map((v, c) => {
            if (v === null) return null
            const [x, y] = cellXY(r, c)
            const n = info.count[r][c]
            const state = n === v ? 'met' : n > v ? 'over' : 'open'
            return <Clue key={`c${r},${c}`} look={look} sk={sk} x={x + S / 2} y={y + S / 2} v={v} state={state} inside={inner && ins[r][c]} />
          }))}

          {/* the crossing ray */}
          <AnimatePresence>{ray && <Ray key={`ray${ray.n}`} r={ray.r} c={ray.c} w={w} e={e} sk={sk} look={look} />}</AnimatePresence>
          {look === 'fence' && inner && <PiInPen ins={ins} ring={ring} delay={lap + 0.4} />}
        </svg>
      </motion.div>

      {inner && <p className="mt-3 text-center font-bold text-muted">Tap any square: count the lines between it and the edge. Odd means inside.</p>}

      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Btn tone="white" depth={5} className="px-4 text-base" disabled={!hist.length} onClick={() => { setE(hist[hist.length - 1]); setHist(hs => hs.slice(0, -1)); setRay(null) }}>Undo</Btn>
        <Btn tone="white" depth={5} className="px-4 text-base" onClick={() => edit({})}>Clear</Btn>
        <Btn tone="orange" depth={5} className="px-4 text-base" onClick={onNew}>New board</Btn>
      </div>

      <Card className="mt-6">
        <p className="mb-2 font-display text-lg font-bold">Try the moments</p>
        <p className="mb-3 text-sm font-semibold text-muted">Drag from a dot to draw, drag back to rub out. Tap a gap: line, ✕, empty.</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => { const r = clue.findIndex(row => row.some(v => v !== null && v > 0)); const c = clue[r].findIndex(v => v !== null && v > 0); const need = clue[r][c]!; const next = { ...e }; sides(r, c).filter(k => solution[k]).slice(0, need).forEach(k => { next[k] = 1 }); edit(next) }}>Meet a number</Chip>
          <Chip on={false} tone="coral" onClick={() => { const r = clue.findIndex(row => row.some(v => v !== null && v < 3)); const c = clue[r].findIndex(v => v !== null && v < 3); const next = { ...e }; sides(r, c).forEach(k => { next[k] = 1 }); edit(next) }}>Too many sides</Chip>
          <Chip on={false} tone="sun" onClick={() => { const next: Record<string, Ed> = {}; for (let c = 0; c < w; c++) { next[hk(0, c)] = 1; next[hk(h, c)] = 1 } for (let r = 0; r < h; r++) { next[vk(r, 0)] = 1; next[vk(r, w)] = 1 } edit(next) }}>Wrong loop</Chip>
          <Chip on={false} tone="violet" onClick={() => edit({ ...solution })}>Solve it</Chip>
        </div>
      </Card>
    </div>
  )
}

// ---------- pieces ----------

function Segment({ look, sk, x1, y1, x2, y2, bad }: { look: Look; sk: Skin; x1: number; y1: number; x2: number; y2: number; bad: boolean }) {
  const reduce = useReducedMotion()
  const grow = reduce ? false : { pathLength: 0 }
  const face = bad ? PALETTE.coral[0] : sk.line, side = bad ? PALETTE.coral[1] : sk.lineSide
  if (look === 'lights') {
    const n = 3
    return (
      <g>
        <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={sk.halo} strokeWidth={18} strokeLinecap="round" initial={grow} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
        <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={face} strokeWidth={sk.width} strokeLinecap="round" initial={grow} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
        {Array.from({ length: n }, (_, i) => {
          const t = (i + 1) / (n + 1)
          return <motion.circle key={i} cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={4.5} fill="#fff8dc"
            initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.05 + t * 0.06, type: 'spring', stiffness: 700, damping: 14 }}
            style={{ transformOrigin: `${x1 + (x2 - x1) * t}px ${y1 + (y2 - y1) * t}px` }} />
        })}
      </g>
    )
  }
  if (look === 'licorice') {
    return (
      <g>
        <motion.line x1={x1} y1={y1 + 3.5} x2={x2} y2={y2 + 3.5} stroke={side} strokeLinecap="round" initial={reduce ? false : { pathLength: 0, strokeWidth: 4 }} animate={{ pathLength: 1, strokeWidth: sk.width }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: { type: 'spring', stiffness: 600, damping: 12 } }} />
        <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={face} strokeLinecap="round" initial={reduce ? false : { pathLength: 0, strokeWidth: 4 }} animate={{ pathLength: 1, strokeWidth: sk.width }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: { type: 'spring', stiffness: 600, damping: 12 } }} />
        <motion.line x1={x1} y1={y1 - 2.5} x2={x2} y2={y2 - 2.5} stroke="rgba(255,255,255,.45)" strokeWidth={2.5} strokeLinecap="round" strokeDasharray="4 9" initial={grow} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
      </g>
    )
  }
  // fence: two planks that drop into place
  const nx = y2 - y1 ? 1 : 0, ny = x2 - x1 ? 1 : 0
  return (
    <motion.g initial={reduce ? false : { y: -10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 18 }}>
      {[-4, 4].map(o => (
        <g key={o}>
          <line x1={x1 + nx * o} y1={y1 + ny * o + 2.5} x2={x2 + nx * o} y2={y2 + ny * o + 2.5} stroke={side} strokeWidth={5} strokeLinecap="round" />
          <line x1={x1 + nx * o} y1={y1 + ny * o} x2={x2 + nx * o} y2={y2 + ny * o} stroke={face} strokeWidth={5} strokeLinecap="round" />
        </g>
      ))}
    </motion.g>
  )
}

function Dot({ look, sk, x, y, deg }: { look: Look; sk: Skin; x: number; y: number; deg: number }) {
  const bad = deg > 2
  const reduce = useReducedMotion()
  const pulse = bad && !reduce ? { scale: [1, 1.35, 1] } : { scale: 1 }
  const t = { duration: 0.6, repeat: bad && !reduce ? Infinity : 0 }
  if (look === 'fence') {
    return (
      <motion.g animate={pulse} transition={t} style={{ transformOrigin: `${x}px ${y}px` }}>
        <rect x={x - 6} y={y - 6} width={12} height={14} rx={3} fill={bad ? PALETTE.coral[1] : sk.dotSide} />
        <rect x={x - 6} y={y - 9} width={12} height={13} rx={3} fill={bad ? PALETTE.coral[0] : sk.dot} />
      </motion.g>
    )
  }
  const r = look === 'licorice' ? 6.5 : 5
  return (
    <motion.g animate={pulse} transition={t} style={{ transformOrigin: `${x}px ${y}px` }}>
      <circle cx={x} cy={y + 2} r={r} fill={bad ? PALETTE.coral[1] : sk.dotSide} />
      <circle cx={x} cy={y} r={r} fill={bad ? PALETTE.coral[0] : deg === 2 && look === 'lights' ? sk.line : sk.dot} />
    </motion.g>
  )
}

function Clue({ look, sk, x, y, v, state, inside }: { look: Look; sk: Skin; x: number; y: number; v: number; state: 'met' | 'over' | 'open'; inside: boolean }) {
  const d = useTheme() === 'dark'
  const reduce = useReducedMotion()
  const anim = reduce ? {} : state === 'met' ? { scale: [1, 1.3, 1] } : state === 'over' ? { x: [0, -4, 4, -3, 3, 0] } : {}
  const color = state === 'met' ? sk.met : state === 'over' ? sk.over : sk.clue
  let chip: ReactNode = null
  if (look === 'licorice') {
    const [face, side] = state === 'met' ? PALETTE.mint : state === 'over' ? PALETTE.coral : ['var(--color-soft)', 'var(--color-line)']
    chip = <><rect x={x - 16} y={y - 14} width={32} height={32} rx={10} fill={side} /><rect x={x - 16} y={y - 17} width={32} height={32} rx={10} fill={face} /></>
  } else if (look === 'fence') {
    chip = <><ellipse cx={x} cy={y + 4} rx={17} ry={13} fill={d ? '#0c0920' : '#b9b2d6'} /><ellipse cx={x} cy={y} rx={17} ry={13} fill={state === 'met' ? '#d3f8ea' : state === 'over' ? '#ffe1e1' : (d ? '#3a3070' : '#ffffff')} /></>
  }
  const textFill = look === 'licorice' ? (state === 'open' ? 'var(--color-ink)' : state === 'met' ? PALETTE.mint[2] : PALETTE.coral[2]) : look === 'fence' ? (state === 'met' ? '#138a66' : state === 'over' ? '#d64545' : (d ? '#f1ecff' : '#2a1f5c')) : inside ? '#4a2c00' : color
  return (
    <motion.g key={state} animate={anim} transition={{ duration: 0.3 }} style={{ transformOrigin: `${x}px ${y}px` }} pointerEvents="none">
      {chip}
      <text x={x} y={look === 'licorice' ? y - 1 : y} textAnchor="middle" dominantBaseline="central" className="num font-display" fontSize={look === 'lights' ? 30 : 24} fontWeight={700} fill={textFill}>{v}</text>
    </motion.g>
  )
}

function Ray({ r, c, w, e, sk, look }: { r: number; c: number; w: number; e: Record<string, Ed>; sk: Skin; look: Look }) {
  const reduce = useReducedMotion()
  const y = P + r * S + S / 2, x0 = P + c * S + S / 2, x1 = P + w * S + P - 4
  const hits = Array.from({ length: w - c }, (_, i) => c + 1 + i).filter(cc => e[vk(r, cc)] === 1)
  const inside = hits.length % 2 === 1
  const dur = 0.25 + hits.length * 0.22
  return (
    <motion.g initial={{ opacity: 1 }} exit={{ opacity: 0 }} pointerEvents="none">
      {look === 'fence'
        ? <motion.circle cx={x0} cy={y} r={9} fill={PALETTE.violet[0]} initial={reduce ? false : { cx: x0 }} animate={{ cx: x1 }} transition={{ duration: dur, ease: 'linear' }} />
        : <motion.line x1={x0} y1={y} x2={x1} y2={y} stroke={sk.ray} strokeWidth={4} strokeDasharray="2 7" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: dur, ease: 'linear' }} />}
      <circle cx={x0} cy={y} r={6} fill={sk.ray} />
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

function Flower({ x, y, delay, big }: { x: number; y: number; delay: number; big?: boolean }) {
  const reduce = useReducedMotion()
  const s = big ? 1.4 : 1
  return (
    <motion.g initial={reduce ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 14, delay }} style={{ transformOrigin: `${x}px ${y}px` }} pointerEvents="none">
      {[0, 72, 144, 216, 288].map(a => <circle key={a} cx={x + Math.cos((a * Math.PI) / 180) * 5 * s} cy={y + Math.sin((a * Math.PI) / 180) * 5 * s} r={3.6 * s} fill={big ? PALETTE.pink[0] : '#ffffff'} />)}
      <circle cx={x} cy={y} r={3 * s} fill={PALETTE.sun[0]} />
    </motion.g>
  )
}

function Grass({ w, h }: { w: number; h: number }) {
  const d = useTheme() === 'dark'
  const tufts: [number, number][] = []
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if ((r * 7 + c * 3) % 4 === 0) tufts.push([P + c * S + 14 + ((r * 13) % 30), P + r * S + 44])
  return <g pointerEvents="none">{tufts.map(([x, y], i) => <path key={i} d={`M${x} ${y}l-3 -7M${x} ${y}l0 -9M${x} ${y}l3 -7`} stroke={d ? '#2f5a24' : '#9fd47a'} strokeWidth={2} strokeLinecap="round" />)}</g>
}

/** Fence look: Pi's face hops into the middle of the pen after a solve. */
function PiInPen({ ins, ring, delay }: { ins: boolean[][]; ring: number[][]; delay: number }) {
  const reduce = useReducedMotion()
  let best: [number, number] = [0, 0], d = -1
  ring.forEach((row, r) => row.forEach((v, c) => { if (ins[r][c] && v > d) { d = v; best = [r, c] } }))
  const x = P + best[1] * S + S / 2, y = P + best[0] * S + S / 2
  return (
    <motion.g initial={reduce ? false : { y: -120, opacity: 0 }} animate={{ y: [-120, 0, -14, 0], opacity: 1 }} transition={{ delay, duration: 0.7, times: [0, 0.6, 0.8, 1] }} pointerEvents="none">
      <circle cx={x} cy={y + 2} r={17} fill={PALETTE.violet[1]} />
      <circle cx={x} cy={y} r={17} fill={PALETTE.violet[0]} />
      <circle cx={x - 6} cy={y - 3} r={2.6} fill="#fff" /><circle cx={x + 6} cy={y - 3} r={2.6} fill="#fff" />
      <path d={`M${x - 6} ${y + 5}q6 6 12 0`} stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" />
    </motion.g>
  )
}

/** How the Home card could look in each tone (the real card is built from games.ts). */
function HomeCards() {
  const tones = ['orange', 'sky', 'lime'] as const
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
      <p className="mt-2 text-sm font-semibold text-muted">Orange, sky or lime. Orange is only used by Nim among the puzzles, so it stands apart best.</p>
    </Card>
  )
}
