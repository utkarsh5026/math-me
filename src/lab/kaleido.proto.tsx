import { useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, Tile } from '../components/ui'
import Mascot from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { seeded, type Rng } from '../lib/rng'

/**
 * Prototype: Kaleido. Draw straight strokes on a triangle dot grid; mirrors
 * copy each stroke round the centre into a snowflake. Match Pi's snowflake in
 * as few strokes as you can.
 *
 * Throwaway lab code: the geometry below is a quick sketch of what will live
 * in src/lib/kaleido.ts (with tests) once a direction is approved.
 *
 * Par = the number of groups of target lines that the target's own mirrors map
 * onto each other. Picking fewer mirrors than the target has still works but
 * costs strokes; picking mirrors it doesn't have makes red extra lines.
 */

// ---------- geometry (triangle lattice, axial coords) ----------
type P = [number, number]
const R = 3
const H = Math.sqrt(3) / 2
const xy = ([a, b]: P): [number, number] => [a + b / 2, -b * H]
const inHex = ([a, b]: P) => Math.abs(a) <= R && Math.abs(b) <= R && Math.abs(a + b) <= R
const DOTS: P[] = []
for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) if (inHex([a, b])) DOTS.push([a, b])
const DIRS: P[] = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]

type G = (p: P) => P
const rot: G = ([a, b]) => [-b, a + b]
const refl: G = ([a, b]) => [a + b, -b]
const pow = (k: number): G => p => { let q = p; for (let i = 0; i < k; i++) q = rot(q); return q }
const rr = (k: number): G => p => pow(k)(refl(p))

type Sym = 'd6' | 'd3' | 'c6' | 'c3' | 'd1'
const GROUPS: Record<Sym, G[]> = {
  d6: [0, 1, 2, 3, 4, 5].flatMap(k => [pow(k), rr(k)]),
  d3: [0, 2, 4].flatMap(k => [pow(k), rr(k)]),
  c6: [0, 1, 2, 3, 4, 5].map(pow),
  c3: [0, 2, 4].map(pow),
  d1: [pow(0), refl],
}
const SYM_LABEL: Record<Sym, string> = { d6: '6 mirrors', d3: '3 mirrors', c6: 'Spin 6', c3: 'Spin 3', d1: '1 mirror' }
/** Mirror lines (as angles in degrees) drawn for each choice. */
const MIRRORS: Record<Sym, number[]> = { d6: [0, 30, 60, 90, 120, 150], d3: [0, 60, 120], c6: [], c3: [], d1: [0] }
const SPOKES: Record<Sym, number> = { d6: 0, d3: 0, c6: 6, c3: 3, d1: 0 }

const ek = (p: P, q: P) => { const s = `${p[0]},${p[1]}`, t = `${q[0]},${q[1]}`; return s < t ? `${s}|${t}` : `${t}|${s}` }
const parse = (k: string) => k.split('|').map(s => s.split(',').map(Number) as P) as [P, P]

/** The unit edges a straight stroke from p covers, n steps along d. */
function segEdges(p: P, d: P, n: number): string[] {
  const out: string[] = []
  for (let i = 0; i < n; i++) out.push(ek([p[0] + d[0] * i, p[1] + d[1] * i], [p[0] + d[0] * (i + 1), p[1] + d[1] * (i + 1)]))
  return out
}
const imageEdge = (g: G, k: string) => { const [p, q] = parse(k); return ek(g(p), g(q)) }
function orbitEdges(edges: string[], sym: Sym): string[] {
  const s = new Set<string>()
  for (const g of GROUPS[sym]) for (const e of edges) s.add(imageEdge(g, e))
  return [...s]
}

/** Maximal straight runs of the target, each as a sorted list of edges. */
function maxLines(target: Set<string>): string[][] {
  const seen = new Set<string>(), lines: string[][] = []
  for (const e of target) {
    if (seen.has(e)) continue
    const [p, q] = parse(e), d: P = [q[0] - p[0], q[1] - p[1]]
    let s = p
    while (target.has(ek([s[0] - d[0], s[1] - d[1]], s))) s = [s[0] - d[0], s[1] - d[1]]
    const line: string[] = []
    let c = s
    while (target.has(ek(c, [c[0] + d[0], c[1] + d[1]]))) { line.push(ek(c, [c[0] + d[0], c[1] + d[1]])); c = [c[0] + d[0], c[1] + d[1]] }
    line.forEach(x => seen.add(x))
    lines.push(line.sort())
  }
  return lines
}
/** Groups of maximal lines that the mirrors map onto each other. */
function lineOrbits(target: Set<string>, sym: Sym): string[][][] {
  const lines = maxLines(target), key = (l: string[]) => [...l].sort().join(' ')
  const byKey = new Map(lines.map(l => [key(l), l])), done = new Set<string>(), out: string[][][] = []
  for (const l of lines) {
    if (done.has(key(l))) continue
    const orb: string[][] = []
    for (const g of GROUPS[sym]) { const k = key(l.map(e => imageEdge(g, e))); if (!done.has(k) && byKey.has(k)) { done.add(k); orb.push(byKey.get(k)!) } }
    out.push(orb)
  }
  return out
}
const keeps = (target: Set<string>, sym: Sym) => GROUPS[sym].every(g => [...target].every(e => target.has(imageEdge(g, e))))
const ALL: Sym[] = ['d6', 'd3', 'c6', 'c3', 'd1']
const ORDER: Record<Sym, number> = { d6: 12, d3: 6, c6: 6, c3: 3, d1: 2 }
/** The target's real symmetry among the choices (largest that keeps it) and par under it. */
function bestSym(target: Set<string>): Sym { return ALL.filter(s => keeps(target, s)).sort((a, b) => ORDER[b] - ORDER[a])[0] }

function makeTarget(rng: Rng, sym: Sym, strokes: number): Set<string> {
  for (;;) {
    const e: string[] = []
    for (let i = 0; i < strokes; i++) {
      const p = DOTS[Math.floor(rng() * DOTS.length)], d = DIRS[Math.floor(rng() * 6)]
      let n = 1 + Math.floor(rng() * 3)
      while (n > 0 && !inHex([p[0] + d[0] * n, p[1] + d[1] * n])) n--
      if (n > 0) e.push(...segEdges(p, d, n))
    }
    const t = new Set(orbitEdges(e, sym))
    if (bestSym(t) === sym && t.size >= 12) return t
  }
}

// ---------- sample boards ----------
type Level = 'Learn' | 'Medium' | 'Hard'
const BOARDS: Record<Level, { sym: Sym; seed: number; strokes: number; ghost: boolean; pick: boolean }> = {
  Learn: { sym: 'd6', seed: 4, strokes: 2, ghost: true, pick: false },
  Medium: { sym: 'd3', seed: 11, strokes: 3, ghost: true, pick: true },
  Hard: { sym: 'c6', seed: 7, strokes: 3, ghost: false, pick: true },
}

// ---------- proposed sounds (move into sfx when built) ----------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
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
const snd = {
  /** A stroke lands: one bell per copy, 22 ms apart, up a pentatonic scale (E6 G6 A6 B6 D7 E7), so 6 mirrors sound richer than 1. */
  mirror(copies: number) { [1319, 1568, 1760, 1976, 2349, 2637].slice(0, Math.max(1, Math.min(6, copies))).forEach((f, i) => tone(f, i * 0.022, 0.16, 'sine', 0.06)) },
  /** An extra (red) line appears: a soft low sine dropping a fourth, quieter than `wrong`. */
  snag() { tone(330, 0, 0.16, 'sine', 0.1, 247) },
  /** Mirrors chosen: a glass swish, a quick triangle glide up. */
  swish() { tone(600, 0, 0.18, 'triangle', 0.07, 1400) },
  /** Solved: the reused `par` fanfare, then a shimmer as the flake turns. */
  solve() { [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.05, 0.14, 'triangle', 0.12)); [2093, 2349, 2637, 3136].forEach((f, i) => tone(f, 0.25 + i * 0.06, 0.25, 'sine', 0.04)) },
  tap() { tone(880, 0, 0.04, 'sine', 0.05) },
}

// ---------- looks ----------
type Look = 'A' | 'B' | 'C'
const ORBIT_TONES = ['violet', 'pink', 'mint', 'sun', 'sky', 'orange', 'lime', 'coral'] as const
const SKIN = {
  A: { bg: 'var(--color-soft)', dot: 'var(--color-line)', ink: PALETTE.violet[0], ghost: PALETTE.lilac[0], mirror: 'var(--color-lilac-d)', bad: PALETTE.coral[0] },
  B: { bg: '#241d52', dot: '#4a3f8a', ink: '', ghost: '#3a3070', mirror: '#5a4fa0', bad: PALETTE.coral[0] },
  C: { bg: 'var(--color-card)', dot: 'var(--color-line)', ink: PALETTE.sky[1], ghost: '', mirror: 'var(--color-lilac-d)', bad: PALETTE.coral[0] },
}

type Stroke = { edges: string[]; copies: string[]; id: number }

function Flake({ look, target, strokes, sym, ghost, drag, reveal, size = 330, onDown, onMove, onUp, svgRef }: {
  look: Look; target: Set<string>; strokes: Stroke[]; sym: Sym; ghost: boolean; drag: string[] | null; reveal: string[][][] | null; size?: number
  onDown?: (e: React.PointerEvent) => void; onMove?: (e: React.PointerEvent) => void; onUp?: () => void; svgRef?: React.Ref<SVGSVGElement>
}) {
  const s = SKIN[look], reduce = useReducedMotion()
  const span = R + 0.6
  const line = (k: string, color: string, w: number, extra: Record<string, unknown> = {}) => {
    const [p, q] = parse(k), [x1, y1] = xy(p), [x2, y2] = xy(q)
    return <line key={k + color} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={w} strokeLinecap="round" {...extra} />
  }
  const drawn = new Set(strokes.flatMap(t => t.copies))
  const extras = [...drawn].filter(e => !target.has(e))
  const orbitColor = new Map<string, string>()
  reveal?.forEach((orb, i) => orb.forEach(l => l.forEach(e => orbitColor.set(e, PALETTE[ORBIT_TONES[i % ORBIT_TONES.length]][0]))))
  const strokeColor = (i: number) => look === 'B' ? PALETTE[ORBIT_TONES[i % ORBIT_TONES.length]][0] : s.ink

  return (
    <svg ref={svgRef} viewBox={`${-span} ${-span} ${span * 2} ${span * 2}`} width="100%" style={{ maxWidth: size, touchAction: 'none' }}
      className="mx-auto block select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="0.08" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
      </defs>
      <polygon points={[0, 60, 120, 180, 240, 300].map(a => `${Math.cos(a * Math.PI / 180) * (R + 0.45)},${Math.sin(a * Math.PI / 180) * (R + 0.45)}`).join(' ')} fill={s.bg} stroke={look === 'C' ? 'var(--color-line)' : 'none'} strokeWidth={0.06} strokeLinejoin="round" />
      {/* mirror lines sweep in when the choice changes */}
      <g key={sym}>
        {MIRRORS[sym].map((a, i) => (
          <motion.g key={a} initial={reduce ? false : { rotate: 0, opacity: 0 }} animate={{ rotate: -a, opacity: 0.9 }} transition={{ type: 'spring', stiffness: 260, damping: 24, delay: i * 0.03 }}>
            <circle r={R + 0.4} fill="none" />
            <line x1={-R - 0.3} y1={0} x2={R + 0.3} y2={0} stroke={s.mirror} strokeWidth={0.04} strokeDasharray="0.12 0.1" />
          </motion.g>
        ))}
        {Array.from({ length: SPOKES[sym] }, (_, i) => (
          <motion.g key={i} initial={reduce ? false : { rotate: 0, opacity: 0 }} animate={{ rotate: -(360 / SPOKES[sym]) * i - 15, opacity: 0.9 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
            <circle r={R + 0.4} fill="none" />
            <path d={`M 0.5 0 L ${R + 0.3} 0`} stroke={s.mirror} strokeWidth={0.04} strokeDasharray="0.06 0.12" fill="none" />
          </motion.g>
        ))}
        {SPOKES[sym] > 0 && <motion.circle r={0.5} fill="none" stroke={s.mirror} strokeWidth={0.04} strokeDasharray="0.1 0.1" animate={reduce ? {} : { rotate: 360 }} transition={{ duration: 6, repeat: Infinity, ease: 'linear' }} />}
      </g>
      {ghost && [...target].map(k => line(k, s.ghost, 0.16, { opacity: look === 'B' ? 1 : 0.7 }))}
      {/* the snowflake (spins once on a solve) */}
      <motion.g animate={reveal && !reduce ? { rotate: 360 } : { rotate: 0 }} transition={{ duration: 0.7, ease: [0.3, 0.7, 0.2, 1] }}>
        <circle r={R + 0.4} fill="none" />
        {strokes.map((t, i) => (
          <g key={t.id} filter={look === 'B' ? 'url(#glow)' : undefined}>
            {t.copies.map(k => {
              const [p, q] = parse(k), [x1, y1] = xy(p), [x2, y2] = xy(q)
              const c = orbitColor.get(k) ?? (target.has(k) ? strokeColor(i) : s.bad)
              return <motion.line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={0.14} strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ duration: 0.18, delay: t.edges.includes(k) ? 0 : 0.05 }} />
            })}
          </g>
        ))}
        {extras.map(k => {
          const [p, q] = parse(k), [x1, y1] = xy(p), [x2, y2] = xy(q)
          return <motion.line key={'x' + k} x1={x1} y1={y1} x2={x2} y2={y2} stroke={s.bad} strokeWidth={0.2} strokeLinecap="round"
            animate={reduce ? { opacity: 0.9 } : { opacity: [1, 0.35, 1] }} transition={{ duration: 0.6, repeat: reduce ? 0 : 2 }} />
        })}
      </motion.g>
      {drag && drag.map(k => line(k, look === 'B' ? '#fff' : s.ink, 0.1, { opacity: 0.55, strokeDasharray: '0.1 0.08' }))}
      {DOTS.map(p => { const [x, y] = xy(p); return <circle key={p.join()} cx={x} cy={y} r={p[0] === 0 && p[1] === 0 ? 0.11 : 0.07} fill={p[0] === 0 && p[1] === 0 ? (look === 'B' ? PALETTE.sun[0] : PALETTE.violet[0]) : s.dot} /> })}
    </svg>
  )
}

function MirrorPicker({ sym, onPick, look }: { sym: Sym; onPick: (s: Sym) => void; look: Look }) {
  const icon = (s: Sym) => (
    <svg viewBox="-1.2 -1.2 2.4 2.4" width={26} height={26} aria-hidden>
      <circle r={1} fill="none" stroke="currentColor" strokeOpacity={0.35} strokeWidth={0.12} />
      {MIRRORS[s].map(a => <line key={a} x1={-1} y1={0} x2={1} y2={0} transform={`rotate(${-a})`} stroke="currentColor" strokeWidth={0.14} strokeLinecap="round" />)}
      {Array.from({ length: SPOKES[s] }, (_, i) => <path key={i} d="M 0.15 0 Q 0.6 -0.35 1 -0.1" transform={`rotate(${-(360 / SPOKES[s]) * i})`} fill="none" stroke="currentColor" strokeWidth={0.14} strokeLinecap="round" />)}
    </svg>
  )
  if (look === 'C') return (
    <div className="grid grid-cols-5 gap-2">
      {ALL.map(s => (
        <Btn key={s} tone={s === sym ? 'violet' : 'white'} depth={s === sym ? 3 : 5} className="flex flex-col items-center gap-0.5 !px-1 py-2 text-[11px]" onClick={() => onPick(s)}>
          {icon(s)}<span className="leading-tight">{SYM_LABEL[s]}</span>
        </Btn>
      ))}
    </div>
  )
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {ALL.map(s => <Chip key={s} on={s === sym} onClick={() => onPick(s)}><span className="flex items-center gap-1">{icon(s)}{SYM_LABEL[s]}</span></Chip>)}
    </div>
  )
}

function Play({ look, level }: { look: Look; level: Level }) {
  const cfg = BOARDS[level]
  const target = useMemo(() => makeTarget(seeded(cfg.seed), cfg.sym, cfg.strokes), [cfg])
  const real = useMemo(() => bestSym(target), [target])
  const par = useMemo(() => lineOrbits(target, real).length, [target, real])
  const [sym, setSym] = useState<Sym>(cfg.pick ? 'd1' : 'd6')
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [drag, setDrag] = useState<{ from: P; edges: string[] } | null>(null)
  const [reveal, setReveal] = useState<string[][][] | null>(null)
  const [pi, setPi] = useState<'focus' | 'cheer' | 'oops' | 'think' | 'party'>('focus')
  const svg = useRef<SVGSVGElement>(null)
  const id = useRef(0)

  const drawn = new Set(strokes.flatMap(t => t.copies))
  const extras = [...drawn].filter(e => !target.has(e)).length
  const solved = extras === 0 && [...target].every(e => drawn.has(e))
  const atPar = solved && strokes.length <= par

  const toLattice = (e: React.PointerEvent): [number, number] => {
    const r = svg.current!.getBoundingClientRect(), span = R + 0.6
    const x = ((e.clientX - r.left) / r.width) * span * 2 - span, y = ((e.clientY - r.top) / r.height) * span * 2 - span
    return [x, y]
  }
  const nearest = ([x, y]: [number, number]) => DOTS.reduce((b, p) => { const [px, py] = xy(p), [bx, by] = xy(b); return (px - x) ** 2 + (py - y) ** 2 < (bx - x) ** 2 + (by - y) ** 2 ? p : b })
  const down = (e: React.PointerEvent) => { if (solved) return; (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ from: nearest(toLattice(e)), edges: [] }) }
  const move = (e: React.PointerEvent) => {
    if (!drag) return
    const [x, y] = toLattice(e), [fx, fy] = xy(drag.from)
    let best: string[] = [], bestOff = Infinity
    for (const d of DIRS) {
      const [dx, dy] = xy(d), t = (x - fx) * dx + (y - fy) * dy
      if (t < 0.5) continue
      let n = Math.round(t)
      while (n > 0 && !inHex([drag.from[0] + d[0] * n, drag.from[1] + d[1] * n])) n--
      const off = Math.abs((x - fx) * dy - (y - fy) * dx)
      if (n > 0 && off < bestOff) { bestOff = off; best = segEdges(drag.from, d, n) }
    }
    setDrag({ ...drag, edges: best })
  }
  const up = () => {
    if (!drag) return
    if (drag.edges.length) {
      const copies = orbitEdges(drag.edges, sym)
      const next = [...strokes, { edges: drag.edges, copies, id: id.current++ }]
      setStrokes(next)
      const bad = copies.some(e => !target.has(e))
      if (bad) { snd.snag(); setPi('oops') } else { snd.mirror(GROUPS[sym].length / (MIRRORS[sym].length ? 2 : 1)); setPi('focus') }
      const d2 = new Set(next.flatMap(t => t.copies))
      if (!bad && [...target].every(e => d2.has(e)) && [...d2].every(e => target.has(e))) finish(next.length)
    }
    setDrag(null)
  }
  const finish = (n: number) => {
    setTimeout(() => { snd.solve(); setReveal(lineOrbits(target, real)); setPi(n <= par ? 'party' : 'cheer'); if (n <= par) blast(0.8) }, 200)
  }
  const reset = () => { setStrokes([]); setReveal(null); setPi('focus') }
  const pick = (s: Sym) => { snd.swish(); setSym(s); reset() }
  const solveDemo = () => {
    const orbs = lineOrbits(target, real)
    setSym(real)
    setStrokes(orbs.map(o => ({ edges: o[0], copies: orbitEdges(o[0], real), id: id.current++ })))
    finish(orbs.length)
  }
  const extraDemo = () => {
    const free = DOTS.flatMap(p => DIRS.slice(0, 3).map(d => segEdges(p, d, 1)[0])).find(e => { const [, q] = parse(e); return inHex(q) && !target.has(e) })
    if (!free) return
    setStrokes(s => [...s, { edges: [free], copies: orbitEdges([free], sym), id: id.current++ }]); snd.snag(); setPi('oops')
  }

  const board = <Flake look={look} target={target} strokes={strokes} sym={sym} ghost={cfg.ghost && look !== 'C'} drag={drag?.edges ?? null} reveal={reveal}
    svgRef={svg} onDown={down} onMove={move} onUp={up} />

  const stats = (
    <div className="mb-3 grid grid-cols-3 gap-3">
      <Tile label="STROKES" tone="sun">{strokes.length}</Tile>
      <Tile label="PAR" tone="mint">{par}</Tile>
      <Tile label="BEST" tone="orange">–</Tile>
    </div>
  )

  const status = (
    <AnimatePresence mode="wait">
      {solved ? (
        <motion.div key="won" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          className="rounded-2xl px-4 py-3 text-center font-display text-lg font-bold text-deep" style={{ background: atPar ? PALETTE.mint[0] : PALETTE.sun[0], boxShadow: `0 4px 0 ${atPar ? PALETTE.mint[1] : PALETTE.sun[1]}` }}>
          {atPar ? `At par! ${'★'.repeat(3)}` : `Matched in ${strokes.length}. Par is ${par}.`}
          <div className="font-body text-sm font-bold">Same colour = one stroke. {SYM_LABEL[real]} was the real symmetry.</div>
        </motion.div>
      ) : extras > 0 ? (
        <motion.div key="bad" initial={{ x: -8 }} animate={{ x: [8, -6, 4, 0] }} transition={{ duration: 0.3 }} className="rounded-2xl bg-coral-l px-4 py-2.5 text-center text-sm font-bold text-bad">
          {extras} extra line{extras > 1 ? 's' : ''}: the mirrors made lines Pi's snowflake doesn't have. Undo, or try other mirrors.
        </motion.div>
      ) : (
        <motion.div key="hint" className="px-2 text-center text-sm font-bold text-muted">Drag between dots to draw. Every line copies round the mirrors.</motion.div>
      )}
    </AnimatePresence>
  )

  const controls = (
    <div className="mt-3 grid grid-cols-2 gap-3">
      <Btn tone="white" onClick={() => { setStrokes(s => s.slice(0, -1)); setReveal(null); snd.tap() }} disabled={!strokes.length || solved}>Undo</Btn>
      <Btn tone="violet" onClick={reset}>Restart</Btn>
    </div>
  )

  return (
    <div>
      {look === 'C' && (
        <div className="mb-3 flex items-center gap-3">
          <Card className="w-36 shrink-0 p-2">
            <div className="mb-1 text-center text-[11px] font-extrabold tracking-wider text-muted">PI'S SNOWFLAKE</div>
            <Flake look="C" target={target} strokes={[{ edges: [], copies: [...target], id: -1 }]} sym="d6" ghost={false} drag={null} reveal={null} size={130} />
          </Card>
          <div className="flex-1">{stats}<Mascot mood={pi} size={64} /></div>
        </div>
      )}
      {look !== 'C' && <div className="flex items-end gap-2"><div className="flex-1">{stats}</div></div>}
      {cfg.pick && <div className="mb-3"><MirrorPicker sym={sym} onPick={pick} look={look} /></div>}
      <Card className={`relative p-3 ${look === 'B' ? '!bg-[#1a1438]' : ''}`}>
        {look !== 'C' && <div className="absolute right-2 top-2 z-10"><Mascot mood={pi} size={56} /></div>}
        {board}
      </Card>
      <div className="mt-3">{status}</div>
      {controls}
      <Card className="mt-5 p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">PROTOTYPE: TRIGGER EVERY MOMENT</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="sky" depth={4} className="px-3 py-1.5 text-sm" onClick={() => snd.mirror(1)}>Stroke, 1 mirror</Btn>
          <Btn tone="sky" depth={4} className="px-3 py-1.5 text-sm" onClick={() => snd.mirror(6)}>Stroke, 6 mirrors</Btn>
          <Btn tone="coral" depth={4} className="px-3 py-1.5 text-sm" onClick={extraDemo}>Extra line</Btn>
          <Btn tone="lilac" depth={4} className="px-3 py-1.5 text-sm" onClick={() => pick(sym === 'd6' ? 'c6' : 'd6')}>Change mirrors</Btn>
          <Btn tone="mint" depth={4} className="px-3 py-1.5 text-sm" onClick={solveDemo}>Solve at par</Btn>
        </div>
      </Card>
    </div>
  )
}

const NOTES: Record<Look, ReactNode> = {
  A: <><b>A · Paper snowflake</b> (calm). A soft paper hexagon, Pi's snowflake as a faint lilac ghost you trace, your strokes in violet ink. Mirrors as chips. The ghost goes away on Hard.</>,
  B: <><b>B · Stained glass</b> (loud). A night panel like Glow's board; each stroke and its copies glow in their own candy colour, filling dim channels. The solve lights each group of matching lines.</>,
  C: <><b>C · Look and copy</b> (hardest feel). No ghost: Pi's snowflake sits in a small card and you copy it onto an empty board. Mirrors as big candy buttons with little mirror icons.</>,
}

export default function KaleidoProto() {
  const [look, setLook] = useState<Look>('A')
  const [level, setLevel] = useState<Level>('Learn')
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Kaleido" back="/lab" sub="Draw a line and the mirrors copy it round. Match Pi's snowflake in as few lines as you can." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'A', label: 'A Paper' }, { v: 'B', label: 'B Glass' }, { v: 'C', label: 'C Copy' }]} />
        <Segmented value={level} onChange={setLevel} options={[{ v: 'Learn', label: 'Learn' }, { v: 'Medium', label: 'Medium' }, { v: 'Hard', label: 'Hard' }]} />
      </div>
      <p className="mb-4 text-sm font-semibold text-body">{NOTES[look]} <span className="text-muted">Learn: 6 mirrors fixed. Medium: pick the mirrors (this one has 3). Hard: no ghost, and it's a pinwheel with no mirrors at all.</span></p>
      <Play key={look + level} look={look} level={level} />
    </div>
  )
}
