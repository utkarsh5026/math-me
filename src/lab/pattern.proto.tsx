import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Pattern prototype (design stage only, see .claude/commands/prototype-mode.md).
 *
 * Cells light up on a grid for a moment, then go dark; tap the ones that lit.
 * Every clear adds a cell (and the grid grows from 4×4 up to 7×7); one wrong
 * cell ends the run, and the score is the biggest pattern you cleared. Later
 * levels hide a structure in the pattern: a mirror, a turn, a knight's path or
 * one shape stamped a few times. After every clear or miss that structure is
 * drawn over the grid, so "it's a mirror" can turn 12 cells into one idea.
 *
 * Three looks to compare, same rules in each:
 * - Tiles: chunky candy tiles that pop up in sun when lit and press down mint
 *   when you find them. Calm and familiar.
 * - Stars: a night sky of dim dots; the pattern twinkles, and each star you
 *   find joins a constellation line. Magical and quiet.
 * - Pads: a light-up music pad; every pad plays its own note, so the pattern
 *   is a little tune you can hear as well as see. Loud and playful.
 *
 * Fake data only: nothing here writes to storage or awards anything. The
 * pattern grammar below is a prototype copy; the real one moves to
 * src/lib/pattern.ts with tests once a look is picked.
 */

// ---------- rules (prototype copy) ----------

type Look = 'tiles' | 'stars' | 'pads'
type Level = 'Learn' | 'Mirror' | 'Turn' | 'Mix'
type Phase = 'ready' | 'show' | 'recall' | 'clear' | 'over'
type Axis = 'v' | 'h' | 'd' | 'a'
type Shape =
  | { k: 'random' }
  | { k: 'mirror'; axis: Axis }
  | { k: 'turn'; order: 2 | 4 }
  | { k: 'knight'; path: number[] }
  | { k: 'repeat'; copies: number[][] }
type Pattern = { n: number; cells: number[]; shape: Shape }

const LEVELS: Level[] = ['Learn', 'Mirror', 'Turn', 'Mix']
const LEVEL_SUB: Record<Level, string> = { Learn: 'Random cells', Mirror: 'Mirror images', Turn: 'Turned shapes', Mix: 'Paths and repeats too' }

const rnd = (k: number) => Math.floor(Math.random() * k)
const pick = <T,>(a: readonly T[]) => a[rnd(a.length)]
/** Grid size for a target pattern size: small patterns on 4×4, up to 7×7. */
const gridFor = (k: number) => (k <= 4 ? 4 : k <= 7 ? 5 : k <= 11 ? 6 : 7)
/** How long the pattern stays lit, in ms. */
const studyMs = (k: number) => 900 + 160 * k

const rc = (i: number, n: number) => [Math.floor(i / n), i % n] as const
const at = (r: number, c: number, n: number) => r * n + c
function mirror(i: number, n: number, axis: Axis) {
  const [r, c] = rc(i, n)
  return axis === 'v' ? at(r, n - 1 - c, n) : axis === 'h' ? at(n - 1 - r, c, n) : axis === 'd' ? at(c, r, n) : at(n - 1 - c, n - 1 - r, n)
}
const turn90 = (i: number, n: number) => { const [r, c] = rc(i, n); return at(c, n - 1 - r, n) }

/** Add whole orbits (a cell and its images) until the pattern reaches about k cells. */
function grow(n: number, k: number, orbit: (i: number) => number[]) {
  const set = new Set<number>()
  for (let tries = 0; set.size < k && tries < 400; tries++) {
    const o = [...new Set(orbit(rnd(n * n)))]
    // whole orbits only, so a turned pattern can land up to 3 cells past k
    if (o.some(x => set.has(x)) || (o.length === 1 && set.size + 1 > k)) continue
    o.forEach(x => set.add(x))
  }
  return [...set]
}

function knightPath(n: number, k: number): number[] {
  const jumps = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]
  for (let tries = 0; tries < 200; tries++) {
    const path = [rnd(n * n)]
    while (path.length < k) {
      const [r, c] = rc(path[path.length - 1], n)
      const next = jumps.map(([dr, dc]) => [r + dr, c + dc]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n).map(([a, b]) => at(a, b, n)).filter(x => !path.includes(x))
      if (!next.length) break
      path.push(pick(next))
    }
    if (path.length === k) return path
  }
  return [0]
}

function repeated(n: number, k: number): number[][] {
  const size = k >= 12 ? 4 : k >= 8 ? 3 : 2
  const shapes = size === 2 ? [[[0, 0], [0, 1]], [[0, 0], [1, 0]], [[0, 0], [1, 1]]]
    : size === 3 ? [[[0, 0], [0, 1], [1, 0]], [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 0], [1, 1]], [[0, 1], [1, 0], [1, 2]]]
    : [[[0, 0], [0, 1], [1, 0], [1, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 0], [1, 1], [1, 2]], [[0, 0], [0, 1], [1, 1], [1, 2]], [[0, 0], [1, 1], [0, 2], [2, 0]]]
  const shape = pick(shapes)
  const h = Math.max(...shape.map(p => p[0])) + 1, w = Math.max(...shape.map(p => p[1])) + 1
  // as many copies as reach about k cells; fewer if they won't fit apart
  for (let copies = Math.max(2, Math.round(k / size)); copies >= 2; copies--) {
    for (let tries = 0; tries < 300; tries++) {
      const used = new Set<number>(), out: number[][] = []
      for (let t = 0; t < 80 && out.length < copies; t++) {
        const r0 = rnd(n - h + 1), c0 = rnd(n - w + 1), cells = shape.map(([r, c]) => at(r0 + r, c0 + c, n))
        // copies don't touch, so each one reads as its own stamp
        const near = cells.flatMap(x => { const [r, c] = rc(x, n); return [-1, 0, 1].flatMap(dr => [-1, 0, 1].map(dc => [r + dr, c + dc])) })
          .filter(([r, c]) => r >= 0 && c >= 0 && r < n && c < n).map(([r, c]) => at(r, c, n))
        if (near.some(x => used.has(x))) continue
        cells.forEach(x => used.add(x)); out.push(cells)
      }
      if (out.length === copies) return out
    }
  }
  return [shape.map(([r, c]) => at(r, c, n))]
}

function generate(level: Level, k: number): Pattern {
  const n = gridFor(k)
  const kind = level === 'Learn' ? 'random' : level === 'Mirror' ? 'mirror' : level === 'Turn' ? 'turn' : pick(['mirror', 'turn', 'knight', 'repeat'] as const)
  if (kind === 'mirror') {
    const axis = pick<Axis>(k < 6 ? ['v', 'h'] : ['v', 'h', 'd', 'a'])
    return { n, cells: grow(n, k, i => [i, mirror(i, n, axis)]), shape: { k: 'mirror', axis } }
  }
  if (kind === 'turn') {
    const order = k >= 8 ? 4 : 2
    return { n, cells: grow(n, k, i => order === 2 ? [i, turn90(turn90(i, n), n)] : [i, turn90(i, n), turn90(turn90(i, n), n), turn90(turn90(turn90(i, n), n), n)]), shape: { k: 'turn', order } }
  }
  if (kind === 'knight') { const path = knightPath(n, Math.min(k, n * 2)); return { n, cells: path, shape: { k: 'knight', path } } }
  if (kind === 'repeat') { const copies = repeated(n, k); return { n, cells: copies.flat(), shape: { k: 'repeat', copies } } }
  const set = new Set<number>(); while (set.size < k) set.add(rnd(n * n))
  return { n, cells: [...set], shape: { k: 'random' } }
}

const caption = (s: Shape, size: number) =>
  s.k === 'mirror' ? `A mirror: remember one half, and the other half comes free.`
  : s.k === 'turn' ? (s.order === 4 ? 'It turns four ways: one quarter is the whole pattern.' : 'Half a turn: each cell has a twin on the far side.')
  : s.k === 'knight' ? `A knight's path: ${size} jumps, like the chess piece.`
  : s.k === 'repeat' ? `One little shape, stamped ${s.copies.length} times.`
  : 'No hidden shape here: just memory.'

// ---------- proposed sounds (move into sfx once built) ----------

let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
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
const PENTA = [0, 2, 4, 7, 9]

const snd = {
  /** Tiles: one cell lights, a soft bell (two sines a fifth apart), a little higher per cell. */
  glow(i = 0) { if (!on()) return; const f = 784 * Math.pow(2, (i % 8) / 24); tone(f, 0, 0.18, 'sine', 0.06); tone(f * 1.5, 0.015, 0.2, 'sine', 0.035) },
  /** Stars: one star twinkles, a tiny high glint with a slight random pitch. */
  twinkle() { if (!on()) return; tone(1500 + Math.random() * 500, 0, 0.12, 'sine', 0.045, 2200); tone(3000, 0.04, 0.06, 'sine', 0.015) },
  /** Pads: the note of one pad. Pentatonic, rising to the right and up the grid, so every pattern is a short tune. */
  note(r: number, c: number, n: number) { if (!on()) return; const p = c + (n - 1 - r), s = PENTA[p % 5] + 12 * Math.floor(p / 5); tone(220 * Math.pow(2, s / 12), 0, 0.26, 'triangle', 0.11) },
  /** All looks: the pattern goes dark, a soft falling breath. */
  hush() { if (!on()) return; tone(700, 0, 0.22, 'sine', 0.05, 330) },
  /** A clear: a bright arpeggio that starts a semitone higher each round, so a long run climbs. */
  clear(round = 0) { if (!on()) return; const b = 523 * Math.pow(2, Math.min(round, 12) / 12); [1, 1.25, 1.5, 2].forEach((m, i) => tone(b * m, i * 0.06, 0.18, 'triangle', 0.11)) },
  /** The structure is drawn over the grid: a shimmer sweeping up with a sparkle on top. */
  shimmer() { if (!on()) return; tone(600, 0, 0.38, 'sine', 0.06, 1500); tone(1975, 0.32, 0.18, 'sine', 0.05) },
}

/** One candy tone per row for the Pads look. */
const ROW_TONES: Tone[] = ['pink', 'orange', 'sun', 'lime', 'mint', 'sky', 'lilac']

// ---------- page ----------

export default function PatternProto() {
  const [look, setLook] = useState<Look>('tiles')
  const [level, setLevel] = useState<Level>('Mirror')
  const [startK, setStartK] = useState(3)
  const [run, setRun] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pattern" sub="Prototype. Cells light up; tap them back." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={look} onChange={setLook} options={[{ v: 'tiles', label: 'Tiles' }, { v: 'stars', label: 'Stars' }, { v: 'pads', label: 'Pads' }]} />
      </div>
      <div className="mb-2 flex flex-wrap items-center justify-center gap-2">
        {LEVELS.map(l => <Chip key={l} on={level === l} tone="sky" onClick={() => { setLevel(l); setRun(r => r + 1) }}>{l}</Chip>)}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-muted">
        <span>Demo: start at</span>
        {[3, 6, 10].map(k => <Chip key={k} on={startK === k} tone="lilac" onClick={() => { setStartK(k); setRun(r => r + 1) }}>{k} cells</Chip>)}
      </div>
      <Game key={`${look}:${level}:${startK}:${run}`} look={look} level={level} startK={startK} onRestart={() => setRun(r => r + 1)} />
    </div>
  )
}

function Game({ look, level, startK, onRestart }: { look: Look; level: Level; startK: number; onRestart: () => void }) {
  const reduce = useReducedMotion()
  const [k, setK] = useState(startK)
  const [pat, setPat] = useState<Pattern>(() => generate(level, startK))
  const [phase, setPhase] = useState<Phase>('ready')
  const [found, setFound] = useState<number[]>([])
  const [wrong, setWrong] = useState<number | null>(null)
  /** Size of the biggest pattern cleared in this run (the score). */
  const [score, setScore] = useState(0)
  const [best, setBest] = useState(0)
  const [newBest, setNewBest] = useState(false)
  const [round, setRound] = useState(0)
  const [pi, react] = usePi(phase === 'show' ? 'memorize' : phase === 'recall' ? 'focus' : 'idle')
  const size = pat.cells.length, n = pat.n
  const inPat = useMemo(() => new Set(pat.cells), [pat])

  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  const lightSound = (cells: number[], p: Pattern) => cells.forEach((x, i) => later(() => {
    if (look === 'pads') { const [r, c] = rc(x, p.n); snd.note(r, c, p.n) } else if (look === 'stars') snd.twinkle(); else snd.glow(i)
  }, (look === 'pads' ? 90 : 45) * i))

  const show = (p: Pattern) => {
    setPat(p); setFound([]); setWrong(null); setPhase('show')
    // Pads light in reading order so the tune plays left to right; the others light in a quick scatter.
    const order = look === 'pads' ? [...p.cells].sort((a, b) => (a % p.n) - (b % p.n) || a - b) : p.cells
    lightSound(order, p)
    later(() => { snd.hush(); setPhase('recall') }, studyMs(p.cells.length) + (look === 'pads' ? 90 * p.cells.length : 0))
  }
  const start = () => { if (phase === 'ready') show(pat) }

  const tap = (x: number) => {
    if (phase !== 'recall' || found.includes(x)) return
    if (look === 'pads') { const [r, c] = rc(x, n); snd.note(r, c, n) }
    if (!inPat.has(x)) {
      setWrong(x); setPhase('over'); sfx.womp(); react('oops'); buzz(40)
      later(() => snd.shimmer(), 500)
      if (score > best) { setBest(score); setNewBest(true) }
      return
    }
    buzz(8)
    const f = [...found, x]
    setFound(f)
    if (look !== 'pads') sfx.plink(f.length - 1)
    if (f.length === size) {
      setPhase('clear'); setScore(size); setRound(r => r + 1)
      later(() => { snd.clear(round); react(size >= 8 ? 'impressed' : 'correct'); if (size >= 10) blast(0.4) }, 120)
      if (pat.shape.k !== 'random') later(() => snd.shimmer(), 380)
      later(() => { const nk = k + 1; setK(nk); show(generate(level, nk)) }, reduce ? 1300 : 2100)
    }
  }

  /** Demo: Pi taps back every cell still to find. */
  const piTaps = () => {
    if (phase !== 'recall') return
    pat.cells.filter(x => !found.includes(x)).forEach((x, i) => later(() => tapRef.current(x), 160 * (i + 1)))
  }
  const tapRef = useRef(tap); tapRef.current = tap

  const overlay = phase === 'clear' || phase === 'over'
  const msg = phase === 'ready' ? `${LEVEL_SUB[level]}. The cells light up for a moment: remember them, then tap them back.`
    : phase === 'show' ? 'Remember the lit cells.'
    : phase === 'recall' ? (found.length === 0 ? `Tap the ${size} cells that lit up.` : `${found.length} of ${size}.`)
    : phase === 'clear' ? caption(pat.shape, size)
    : "That one got away. Here's the shape it hid."

  const boardProps: BoardProps = { pat, phase, found, wrong, onTap: tap, overlay, reduce: !!reduce }

  return (
    <>
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Cells <b className="num font-display text-lg text-ink">{size}</b></span>
        <span className="text-sm font-extrabold text-muted">Score <b className="num font-display text-lg text-ink">{score}</b></span>
        <span className="text-sm font-extrabold text-muted">Best <b className="num font-display text-lg text-ink">{best}</b></span>
      </div>
      {/* the study bar drains while the pattern is lit */}
      <div className="mx-4 mt-2 h-1.5 overflow-hidden rounded-full bg-soft">
        {phase === 'show' && <motion.div key={pat.cells.join()} className="h-full origin-left rounded-full bg-sun" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }}
          transition={{ duration: (studyMs(size) + (look === 'pads' ? 90 * size : 0)) / 1000, ease: 'linear' }} />}
      </div>

      <div className="mt-3">
        {look === 'tiles' ? <Tiles {...boardProps} /> : look === 'stars' ? <Stars {...boardProps} /> : <Pads {...boardProps} />}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'ready' && <Btn tone="violet" className="mt-4 w-full" onClick={start}>Show me</Btn>}

      <AnimatePresence>
        {phase === 'over' && <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26, delay: reduce ? 0 : 0.9 }} className="mt-4">
          <Card className="text-center">
            <div className="text-xs font-extrabold tracking-wider text-muted">LONGEST PATTERN</div>
            <div className="num font-display text-5xl font-bold">{score}</div>
            <p className="font-bold text-muted">{score === 0 ? 'Every run starts at 3 cells.' : `cells${newBest ? ' · a new best!' : ''}`}</p>
            <p className="mt-2 font-semibold text-body">{caption(pat.shape, size)}</p>
            <Btn tone="violet" className="mt-3 w-full" onClick={onRestart}>Play again</Btn>
          </Card>
        </motion.div>}
      </AnimatePresence>

      {phase === 'recall' && <div className="mt-6 flex justify-center"><Chip on={false} tone="lilac" onClick={piTaps}>Demo: Pi taps it back</Chip></div>}
      <p className="mt-3 text-center text-xs font-bold text-muted">Taps can go in any order. One wrong cell ends the run.</p>
    </>
  )
}

// ---------- shared board pieces ----------

type BoardProps = { pat: Pattern; phase: Phase; found: number[]; wrong: number | null; onTap: (x: number) => void; overlay: boolean; reduce: boolean }

/** What a cell is showing right now. */
function cellState(x: number, { pat, phase, found, wrong }: BoardProps): 'off' | 'lit' | 'found' | 'missed' | 'wrong' {
  if (x === wrong) return 'wrong'
  if (found.includes(x)) return 'found'
  const inPat = pat.cells.includes(x)
  if (phase === 'show' && inPat) return 'lit'
  if (phase === 'over' && inPat) return 'missed'
  return 'off'
}

/**
 * The structure drawn over the grid after a clear or a miss, in grid units
 * (each cell is 1×1): a mirror line, the turn centre with an arrow, the
 * knight's path, or a box round each copy of the repeated shape.
 */
function StructureLayer({ pat, color, reduce }: { pat: Pattern; color: string; reduce: boolean }) {
  const { n, shape } = pat
  const draw = reduce ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.55, delay: 0.25, ease: 'easeOut' as const } }
  const ctr = (i: number) => { const [r, c] = rc(i, n); return [c + 0.5, r + 0.5] as const }
  const stroke = { stroke: color, strokeWidth: 0.09, strokeLinecap: 'round' as const, fill: 'none' }
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${n} ${n}`}>
      {shape.k === 'mirror' && (() => {
        const [x1, y1, x2, y2] = shape.axis === 'v' ? [n / 2, 0.1, n / 2, n - 0.1] : shape.axis === 'h' ? [0.1, n / 2, n - 0.1, n / 2] : shape.axis === 'd' ? [0.1, 0.1, n - 0.1, n - 0.1] : [n - 0.1, 0.1, 0.1, n - 0.1]
        return <motion.line x1={x1} y1={y1} x2={x2} y2={y2} {...stroke} strokeDasharray="0.25 0.18" {...draw} />
      })()}
      {shape.k === 'turn' && <>
        <motion.circle cx={n / 2} cy={n / 2} r={0.14} fill={color} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 }} />
        <motion.path d={`M ${n / 2 + 0.9} ${n / 2} A 0.9 0.9 0 1 1 ${n / 2} ${n / 2 - 0.9}`} {...stroke} {...draw} />
        <motion.path d={`M ${n / 2 - 0.15} ${n / 2 - 1.1} L ${n / 2} ${n / 2 - 0.9} L ${n / 2 - 0.2} ${n / 2 - 0.72}`} {...stroke} {...draw} />
        {pat.cells.map(i => { const [x, y] = ctr(i); return <motion.line key={i} x1={n / 2} y1={n / 2} x2={x} y2={y} stroke={color} strokeWidth={0.035} strokeDasharray="0.08 0.1" {...draw} /> })}
      </>}
      {shape.k === 'knight' && <motion.polyline points={shape.path.map(i => ctr(i).join(',')).join(' ')} {...stroke} strokeLinejoin="round" {...draw} />}
      {shape.k === 'repeat' && shape.copies.map((cp, j) => {
        const rs = cp.map(i => rc(i, n)[0]), cs = cp.map(i => rc(i, n)[1])
        const x = Math.min(...cs) + 0.04, y = Math.min(...rs) + 0.04, w = Math.max(...cs) - Math.min(...cs) + 0.92, h = Math.max(...rs) - Math.min(...rs) + 0.92
        return <motion.rect key={j} x={x} y={y} width={w} height={h} rx={0.22} {...stroke} strokeWidth={0.07} strokeDasharray="0.2 0.14"
          {...(reduce ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.45, delay: 0.25 + j * 0.15 } })} />
      })}
    </svg>
  )
}

/** A grid of square cells with no gaps, so the overlay's grid units line up exactly. */
function Grid({ n, children, className = '', style }: { n: number; children: (x: number) => ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`relative mx-auto grid aspect-square w-full max-w-[360px] ${className}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, ...style }}>
      {Array.from({ length: n * n }, (_, x) => children(x))}
    </div>
  )
}

const shake = { x: [0, -5, 5, -3, 3, 0], transition: { duration: 0.36 } }

// ---------- A · Tiles ----------

function Tiles(p: BoardProps) {
  const { pat, phase, onTap, overlay, reduce } = p
  const n = pat.n
  return (
    <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="relative mx-auto aspect-square w-full max-w-[360px]">
      <Grid n={n} className="absolute inset-0">
        {x => {
          const s = cellState(x, p), [r, c] = rc(x, n)
          const [face, side] = s === 'lit' ? PALETTE.sun : s === 'found' ? PALETTE.mint : s === 'wrong' ? PALETTE.coral : ['var(--color-soft)', 'var(--color-side)']
          const up = s === 'lit' || (phase === 'clear' && s === 'found')
          return (
            <div key={x} className="p-[5%]">
              <motion.button type="button" aria-label={`Row ${r + 1}, column ${c + 1}`} disabled={phase !== 'recall'} onClick={() => onTap(x)}
                className="relative h-full w-full rounded-[22%] disabled:cursor-default"
                style={{ background: face, boxShadow: up ? `0 5px 0 ${side}, 0 0 18px ${s === 'lit' ? '#ffc83d88' : '#22c49366'}` : `0 4px 0 ${side}` }}
                initial={false}
                animate={s === 'wrong' && !reduce ? shake
                  : phase === 'clear' && s === 'found' && !reduce ? { y: [0, -10, 0], transition: { delay: (r + c) * 0.04, duration: 0.34 } }
                  : { y: up ? -3 : 0, scale: s === 'lit' && !reduce ? 1.05 : 1 }}
                whileTap={phase === 'recall' ? { y: 3, boxShadow: `0 1px 0 ${side}` } : undefined}
                transition={{ type: 'spring', stiffness: 600, damping: 24, delay: s === 'lit' && !reduce ? pat.cells.indexOf(x) * 0.045 : 0 }}>
                {s === 'missed' && <span className="absolute inset-[8%] rounded-[22%] border-[3px] border-dashed border-sun" />}
              </motion.button>
            </div>
          )
        }}
      </Grid>
      {overlay && <StructureLayer pat={pat} color="#7b61ff" reduce={reduce} />}
      </div>
    </div>
  )
}

// ---------- B · Stars ----------

function Stars(p: BoardProps) {
  const { pat, phase, found, onTap, overlay, reduce } = p
  const n = pat.n
  const ctr = (i: number) => { const [r, c] = rc(i, n); return [c + 0.5, r + 0.5] as const }
  // Each star you find links to the nearest star already found, so the constellation grows as you tap.
  const links = found.slice(1).map((x, j) => {
    const prev = found.slice(0, j + 1), [ax, ay] = ctr(x)
    const near = prev.reduce((b, y) => { const [bx, by] = ctr(b), [yx, yy] = ctr(y); return Math.hypot(yx - ax, yy - ay) < Math.hypot(bx - ax, by - ay) ? y : b })
    return [x, near] as const
  })
  return (
    <div className="relative overflow-hidden rounded-3xl p-3" style={{ background: 'radial-gradient(circle at 30% 20%,#3a2f7a,#1a1240 70%)', boxShadow: '0 5px 0 #0e0a26' }}>
      {/* a few fixed background specks so the sky never looks empty */}
      <div aria-hidden className="absolute inset-0 opacity-50" style={{ background: 'radial-gradient(circle,#ffffff 1px,transparent 1.5px) 0 0/37px 41px, radial-gradient(circle,#c9b8ff 1px,transparent 1.5px) 18px 22px/53px 47px' }} />
      <div className="relative mx-auto aspect-square w-full max-w-[360px]">
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${n} ${n}`}>
          {links.map(([a, b]) => { const [x1, y1] = ctr(a), [x2, y2] = ctr(b); return (
            <motion.line key={`${a}-${b}`} x1={x2} y1={y2} x2={x1} y2={y1} stroke={phase === 'clear' ? '#ffc83d' : '#c9b8ff'} strokeWidth={0.05} strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />
          ) })}
        </svg>
        <Grid n={n} className="absolute inset-0">
          {x => {
            const s = cellState(x, p), [r, c] = rc(x, n)
            const bright = s === 'lit' || s === 'found'
            const col = s === 'lit' ? '#ffe08a' : s === 'found' ? (phase === 'clear' ? '#ffc83d' : '#ffffff') : s === 'wrong' ? '#ff6b6b' : '#8f86c9'
            return (
              <button key={x} type="button" aria-label={`Row ${r + 1}, column ${c + 1}`} disabled={phase !== 'recall'} onClick={() => onTap(x)}
                className="group relative grid place-items-center disabled:cursor-default">
                <motion.svg viewBox="-1 -1 2 2" className="w-[70%]" initial={false}
                  animate={s === 'wrong' && !reduce ? { ...shake, scale: 0.9 } : { scale: bright ? 1 : s === 'missed' ? 0.75 : 0.32, rotate: bright && !reduce ? 45 : 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 18, delay: s === 'lit' && !reduce ? pat.cells.indexOf(x) * 0.045 : 0 }}
                  style={{ filter: bright ? `drop-shadow(0 0 6px ${col})` : undefined }}>
                  {bright || s === 'wrong'
                    ? <path d="M0 -1 Q0.12 -0.12 1 0 Q0.12 0.12 0 1 Q-0.12 0.12 -1 0 Q-0.12 -0.12 0 -1Z" fill={col} />
                    : <circle r={0.45} fill={col} className="transition-opacity group-hover:opacity-100" opacity={0.7} />}
                  {s === 'missed' && <circle r={0.85} fill="none" stroke="#ffc83d" strokeWidth={0.12} strokeDasharray="0.3 0.2" />}
                </motion.svg>
              </button>
            )
          }}
        </Grid>
        {overlay && <StructureLayer pat={pat} color="#6fd3ff" reduce={reduce} />}
      </div>
    </div>
  )
}

// ---------- C · Pads ----------

function Pads(p: BoardProps) {
  const { pat, phase, onTap, overlay, reduce } = p
  const n = pat.n
  // Pads light one after another in the tune's order, so each one stays lit from its note until the pattern hides.
  const order = useMemo(() => [...pat.cells].sort((a, b) => (a % n) - (b % n) || a - b), [pat, n])
  return (
    <div className="rounded-3xl p-3" style={{ background: '#2a1f5c', boxShadow: '0 5px 0 #1a1240' }}>
      <div className="relative mx-auto aspect-square w-full max-w-[360px]">
        <Grid n={n} className="absolute inset-0">
          {x => {
            const s = cellState(x, p), [r, c] = rc(x, n)
            const [face, side] = s === 'wrong' ? PALETTE.coral : PALETTE[ROW_TONES[r]]
            const lit = s === 'lit' || s === 'found'
            return (
              <div key={x} className="p-[6%]">
                <motion.button type="button" aria-label={`Row ${r + 1}, column ${c + 1}`} disabled={phase !== 'recall'} onClick={() => onTap(x)}
                  className="relative h-full w-full rounded-[18%] disabled:cursor-default"
                  initial={false}
                  animate={s === 'wrong' && !reduce ? { ...shake, opacity: 1 }
                    : phase === 'clear' && s === 'found' && !reduce ? { scale: [1, 1.14, 1], opacity: 1, transition: { delay: order.indexOf(x) * 0.05, duration: 0.3 } }
                    : { opacity: lit || s === 'wrong' ? 1 : 0.28, scale: 1 }}
                  whileTap={phase === 'recall' ? { scale: 0.9, opacity: 1 } : undefined}
                  transition={{ duration: 0.12, delay: s === 'lit' && !reduce ? order.indexOf(x) * 0.09 : 0 }}
                  style={{ background: face, boxShadow: lit ? `0 4px 0 ${side}, 0 0 22px ${face}` : `0 4px 0 ${side}` }}>
                  {lit && <span aria-hidden className="absolute inset-[18%] rounded-[30%] bg-white/45 blur-[3px]" />}
                  {s === 'missed' && <span className="absolute inset-[6%] rounded-[18%] border-[3px] border-dashed border-white" />}
                </motion.button>
              </div>
            )
          }}
        </Grid>
        {overlay && <StructureLayer pat={pat} color="#ffffff" reduce={reduce} />}
      </div>
    </div>
  )
}
