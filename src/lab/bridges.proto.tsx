import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast, PopTile } from '../components/Celebrate'
import { CantBtn, HintBtn } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'

/**
 * Bridges prototype (ROADMAP Phase 8, row 14: Hashiwokakero). Nothing is saved,
 * no XP. Drag from an island towards a neighbour to lay a bridge, again for a
 * second, again to clear it. Fixed boards, each checked by an exact solver to
 * have one answer; on Medium and Hard, only "all in one group" makes it unique.
 *
 * Three looks: Islands (plank bridges on a sea), Buddies (each number is how
 * many hands to hold; joined groups share a colour) and Lights (power runs from
 * one plug, so only what is linked to it lights up).
 */

type BoardId = 'easy' | 'medium' | 'hard' | 'odd'
type Isle = readonly [r: number, c: number, n: number]
interface Spec { label: string; w: number; h: number; isles: Isle[]; answer: number[] | null; trap: number }
const MED: Isle[] = [[0, 0, 3], [0, 5, 1], [1, 2, 2], [1, 4, 4], [1, 6, 4], [2, 0, 4], [4, 4, 2], [4, 6, 3], [6, 0, 3], [6, 2, 2], [6, 4, 1], [6, 6, 1]]
const BOARDS: Record<BoardId, Spec> = {
  easy: { label: 'Easy', w: 6, h: 6, isles: [[0, 0, 1], [0, 3, 2], [2, 0, 1], [2, 3, 4], [2, 5, 3], [5, 2, 2], [5, 5, 3]], answer: [1, 0, 1, 1, 2, 1, 2], trap: 1 },
  medium: { label: 'Medium', w: 7, h: 7, isles: MED, answer: [1, 2, 1, 1, 2, 1, 2, 2, 0, 1, 1, 1, 0, 0], trap: 3 },
  hard: {
    label: 'Hard', w: 7, h: 9, trap: 16, answer: [0, 1, 1, 1, 2, 2, 0, 2, 1, 1, 1, 1, 2, 0, 1, 2, 1, 1, 2, 2],
    isles: [[0, 2, 1], [0, 4, 2], [0, 6, 3], [1, 0, 2], [2, 4, 1], [3, 0, 5], [3, 2, 5], [3, 6, 4], [4, 3, 2], [4, 5, 3], [5, 1, 2], [6, 2, 2], [6, 5, 2], [7, 1, 3], [7, 3, 3], [7, 6, 3], [8, 0, 3], [8, 4, 2]],
  },
  odd: { label: 'Odd one', w: 7, h: 7, isles: MED.map((x, i) => (i ? x : [0, 0, 4] as const)), answer: null, trap: 3 },
}

// ---------- rules (the real mode moves these to src/lib/bridges.ts with tests) ----------

type Edge = readonly [a: number, b: number]
/** Every pair of islands that can see each other along a row or column. */
function edgesOf(isles: Isle[]): Edge[] {
  const out: Edge[] = []
  isles.forEach(([r, c], i) => {
    for (const [dr, dc] of [[0, 1], [1, 0]]) for (let k = 1; k < 12; k++) {
      const j = isles.findIndex(x => x[0] === r + dr * k && x[1] === c + dc * k)
      if (j >= 0) { out.push([i, j]); break }
    }
  })
  return out
}
const flat = (I: Isle[], [a, b]: Edge) => I[a][0] === I[b][0]
function cross(I: Isle[], e: Edge, f: Edge) {
  if (flat(I, e) === flat(I, f)) return false
  const [p, q] = flat(I, e) ? e : f, [u, d] = flat(I, e) ? f : e
  return I[p][1] < I[u][1] && I[u][1] < I[q][1] && I[u][0] < I[p][0] && I[p][0] < I[d][0]
}
const degree = (E: Edge[], v: number[], i: number) => E.reduce((s, [a, b], e) => s + (a === i || b === i ? v[e] : 0), 0)
/** For each island, the lowest-numbered island it is joined to. */
function groupsOf(n: number, E: Edge[], v: number[]) {
  const g = Array.from({ length: n }, (_, i) => i)
  for (let go = true; go;) {
    go = false
    E.forEach(([a, b], e) => { if (v[e] && g[a] !== g[b]) { g[a] = g[b] = Math.min(g[a], g[b]); go = true } })
  }
  return g
}

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(f: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** A bridge lands: three quick wooden knocks running across, higher for the second bridge. */
const planks = (k: number) => { for (let i = 0; i < 3; i++) note((k === 2 ? 440 : 330) + i * 55, i * 0.04, 0.05, 'triangle', 0.12, 220) }
/** An island has all its bridges: a two-note chime that climbs a scale as more are done. */
const done = (k: number) => { const f = 523 * 2 ** ([0, 2, 4, 7, 9][k % 5] / 12 + Math.floor(k / 5) / 2); note(f, 0.08, 0.12, 'triangle', 0.11); note(f * 1.5, 0.15, 0.16, 'sine', 0.08) }
/** A group is cut off: a foghorn, two low sagging notes. */
const foghorn = () => { note(196, 0, 0.22, 'triangle', 0.16, 185); note(147, 0.24, 0.36, 'triangle', 0.16, 131) }

// ---------- one game, shared by the three looks ----------

type End = null | 'won' | 'proved'

function useGame(id: BoardId) {
  const spec = BOARDS[id], I = spec.isles
  const E = useMemo(() => edgesOf(I), [I])
  const reduce = !!useReducedMotion()
  const [v, setV] = useState<number[]>(() => E.map(() => 0))
  const [from, setFrom] = useState<number[]>(() => E.map(e => e[0]))
  const [hist, setHist] = useState<number[][]>([])
  const [strands, setStrands] = useState(0)
  const [hint, setHint] = useState(0)
  const [claimed, setClaimed] = useState(false)
  const [end, setEnd] = useState<End>(null)
  const [msg, setMsg] = useState('Drag from one to the next.')
  const [shake, setShake] = useState<{ isles: number[]; edge: number; n: number }>({ isles: [], edge: -1, n: 0 })
  const [secs, setSecs] = useState(0)
  const [pi, react] = usePi('focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => { if (end) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [end])

  const deg = I.map((_, i) => degree(E, v, i))
  const grp = groupsOf(I.length, E, v)
  /** Groups whose numbers are all met while others are still outside: they can never join up. */
  const shut = (w: number[]) => {
    const g = groupsOf(I.length, E, w)
    return [...new Set(g)].filter(k => g.some(x => x !== k) && g.every((x, i) => x !== k || degree(E, w, i) === I[i][2]))
  }
  const stranded = shut(v)
  /** Islands in walking order from the first, for the winning wave. */
  const order = useMemo(() => {
    const q = [0]
    for (let k = 0; k < q.length; k++) E.forEach(([a, b], e) => { if (!v[e]) return; const o = a === q[k] ? b : b === q[k] ? a : -1; if (o >= 0 && !q.includes(o)) q.push(o) })
    return q
  }, [E, v])

  const put = (next: number[], quiet = false) => {
    setHist(h => [...h, v]); setV(next)
    const met = I.map((x, i) => degree(E, next, i) === x[2]), before = I.map((x, i) => deg[i] === x[2])
    if (met.some((m, i) => m && !before[i])) done(met.filter(Boolean).length - 1)
    if (met.every(Boolean) && new Set(groupsOf(I.length, E, next)).size === 1) {
      setEnd('won'); react('party'); buzz(30); setMsg('All linked up!')
      for (let i = 0; i < Math.min(I.length, 12); i++) later(() => sfx.plink(i), reduce ? 0 : 250 + i * 70)
      later(() => { sfx.win(); blast(0.8) }, reduce ? 0 : 300 + I.length * 70)
      return
    }
    if (shut(next).some(k => !stranded.includes(k)) && !quiet) {
      setStrands(s => s + 1); foghorn(); buzz(60); react('oops'); setMsg('Cut off! That group is full, and others are still outside.')
    }
  }
  const bump = (isles: number[], edge: number, text: string) => { sfx.bump(); buzz(20); setShake(s => ({ isles, edge, n: s.n + 1 })); setMsg(text) }
  /** Lay one more bridge on gap e, or clear it when no more fit. */
  const toggle = (e: number, start = E[e][0]) => {
    if (end) return
    const blocker = E.findIndex((f, k) => v[k] > 0 && cross(I, E[e], f))
    if (blocker >= 0) { bump([], blocker, 'Bridges can’t cross.'); return }
    const full = E[e].filter(i => deg[i] >= I[i][2])
    if (v[e] === 0 && full.length) { bump(full, -1, full.length > 1 ? 'Both are full.' : 'That one is full.'); return }
    const next = [...v], x = v[e] === 2 || full.length ? 0 : v[e] + 1
    next[e] = x
    setFrom(f => f.map((y, k) => (k === e ? start : y))); setMsg('')
    if (x) { planks(x); buzz(8) } else sfx.retract()
    put(next)
  }
  const toward = (i: number, dr: number, dc: number) => {
    const e = E.findIndex(([a, b]) => { const o = a === i ? b : b === i ? a : -1; return o >= 0 && Math.sign(I[o][0] - I[i][0]) === dr && Math.sign(I[o][1] - I[i][1]) === dc })
    if (e >= 0) toggle(e, i)
    else if (!end) bump([i], -1, 'Nothing that way.')
    return e
  }
  const undo = () => { if (!hist.length || end) return; sfx.retract(); setV(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg('') }
  const wrongAt = spec.answer ? spec.answer.findIndex((x, e) => x !== v[e]) : -1
  const takeHint = () => {
    const s = hint + 1
    setHint(s)
    if (s === 1) setMsg('Compare each number with the most its neighbours could give: 2 bridges each.')
    else if (s === 2) setMsg('Look at the ones that wobble.')
    else if (spec.answer && wrongAt >= 0) {
      const next = v.map((x, e) => (e === wrongAt ? spec.answer![e] : cross(I, E[e], E[wrongAt]) && spec.answer![wrongAt] ? 0 : x))
      planks(2); setMsg('One gap put right. Max 2 stars now.'); put(next, true)
    } else setMsg('Add up all the numbers. Max 2 stars now.')
    if (s === 2) setShake(x => ({ isles: wrongAt >= 0 ? [...E[wrongAt]] : [0], edge: -1, n: x.n + 1 }))
  }
  const cant = () => {
    if (end) return
    if (!spec.answer) { setEnd('proved'); react('impressed'); setMsg('You proved it!'); return }
    setClaimed(true); sfx.wrong(); buzz(60); react('shrug'); setMsg('It can be done! Max 2 stars now.')
  }
  const set = (next: number[]) => { setHist(h => [...h, v]); setV(next) }
  const layNext = () => { if (spec.answer && wrongAt >= 0 && !end) { planks(spec.answer[wrongAt] || 1); put(v.map((x, e) => (e === wrongAt ? spec.answer![e] : x)), true) } }
  const nearly = () => { if (spec.answer && !end) { const last = spec.answer.length - 1 - [...spec.answer].reverse().findIndex(x => x > 0); set(spec.answer.map((x, e) => (e === last ? x - 1 : x))) } }
  const strand = () => {
    if (end) return
    const t = spec.trap
    planks(2); put(E.map((_, e) => (e === t ? I[E[t][0]][2] : 0)))
  }
  const cap = claimed || hint >= 3 ? 2 : 3
  const stars = Math.max(1, Math.min(cap, 3 - strands))
  return { spec, I, E, v, from, deg, grp, stranded, order, strands, stars, hint, takeHint, claimed, end, msg, shake, secs, pi, toggle, toward, undo, hist, cant, layNext, nearly, strand, reduce }
}
type Game = ReturnType<typeof useGame>

// ---------- the board ----------

type Look = 'isles' | 'buddies' | 'lights'
const S = 48
const px = (k: number) => k * S + S / 2
const TONES: Tone[] = ['mint', 'pink', 'sky', 'orange', 'lime', 'lilac', 'sun', 'coral']
const INK = '#2a1f5c'

/** A colour for every joined group, never the same for two groups while colours last. */
function toneOf(g: Game): Map<number, Tone> {
  const m = new Map<number, Tone>()
  for (const k of new Set(g.grp)) {
    if (g.grp.filter(x => x === k).length < 2) continue
    let t = k % TONES.length
    for (let i = 0; i < TONES.length && [...m.values()].includes(TONES[t]); i++) t = (t + 1) % TONES.length
    m.set(k, TONES[t])
  }
  return m
}

function Board({ g, look }: { g: Game; look: Look }) {
  const { I, E, v, spec } = g
  const dark = useTheme() === 'dark'
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ i: number; x: number; y: number; dx: number; dy: number } | null>(null)
  const tones = toneOf(g)
  const plug = I.reduce((b, x, i) => (x[2] > I[b][2] ? i : b), 0)
  const at = (e: PointerEvent) => { const b = svg.current!.getBoundingClientRect(), k = (spec.w * S + 12) / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k] }
  const down = (i: number) => (e: PointerEvent) => { if (g.end) return; const [x, y] = at(e); svg.current!.setPointerCapture(e.pointerId); setDrag({ i, x, y, dx: 0, dy: 0 }) }
  const move = (e: PointerEvent) => { if (!drag) return; const [x, y] = at(e); setDrag({ ...drag, dx: x - drag.x, dy: y - drag.y }) }
  const up = () => {
    if (!drag) return
    const { i, dx, dy } = drag
    setDrag(null)
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return
    if (Math.abs(dx) > Math.abs(dy)) g.toward(i, 0, Math.sign(dx)); else g.toward(i, Math.sign(dy), 0)
  }
  const keys = (i: number) => (e: KeyboardEvent) => {
    const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key]
    if (d) { e.preventDefault(); g.toward(i, d[0], d[1]) }
  }
  const bg = look === 'lights' ? '#1a1438' : look === 'isles' ? (dark ? '#143a5c' : '#bdeaff') : 'var(--color-card)'
  const side = look === 'lights' ? '#0c0920' : look === 'isles' ? (dark ? '#0a2138' : '#2a9fd6') : 'var(--color-side)'
  const pullX = drag && Math.abs(drag.dx) > Math.abs(drag.dy)
  return (
    <div className="relative rounded-3xl p-2" style={{ background: bg, boxShadow: `0 6px 0 ${side}` }}>
      <svg ref={svg} viewBox={`-6 -10 ${spec.w * S + 12} ${spec.h * S + 14}`} className="block w-full touch-none select-none overflow-visible" onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
        role="group" aria-label="Bridges board. Focus a number and press an arrow key to lay a bridge that way.">
        {look === 'isles' && I.map(([r, c], i) => <circle key={i} cx={px(c)} cy={px(r) + 2} r={24} fill="#fff" opacity={dark ? 0.1 : 0.55} />)}
        {/* where a bridge could go, and the tap area for it */}
        {E.map((e, k) => {
          const [a, b] = e.map(i => I[i]), h = flat(I, e)
          return <g key={k} onClick={() => g.toggle(k)} style={{ cursor: 'pointer' }}>
            <line x1={px(a[1])} y1={px(a[0])} x2={px(b[1])} y2={px(b[0])} stroke={dark || look === 'lights' ? '#fff' : INK} strokeOpacity={dark || look === 'lights' ? 0.2 : 0.14} strokeWidth={3} strokeDasharray="1 8" strokeLinecap="round" />
            <rect x={px(a[1]) + (h ? 20 : -14)} y={px(a[0]) + (h ? -14 : 20)} width={h ? (b[1] - a[1]) * S - 40 : 28} height={h ? 28 : (b[0] - a[0]) * S - 40} fill="transparent" />
          </g>
        })}
        <AnimatePresence>
          {E.map((e, k) => v[k] > 0 && (
            <motion.g key={k} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} onClick={() => g.toggle(k)} style={{ cursor: 'pointer' }}>
              <Span g={g} e={k} look={look} tone={tones.get(g.grp[e[0]]) ?? 'mint'} live={g.grp[e[0]] === g.grp[plug]} />
            </motion.g>
          ))}
        </AnimatePresence>
        {drag && Math.max(Math.abs(drag.dx), Math.abs(drag.dy)) > 6 && (
          <line x1={px(I[drag.i][1])} y1={px(I[drag.i][0])} x2={px(I[drag.i][1]) + (pullX ? drag.dx : 0)} y2={px(I[drag.i][0]) + (pullX ? 0 : drag.dy)} stroke="#7b61ff" strokeWidth={8} strokeLinecap="round" opacity={0.6} />
        )}
        {I.map(([r, c, n], i) => {
          const full = g.deg[i] === n, cut = g.stranded.includes(g.grp[i]), hit = g.shake.isles.includes(i)
          return (
            <g key={i} transform={`translate(${px(c)} ${px(r)})`} onPointerDown={down(i)} onKeyDown={keys(i)} tabIndex={0} role="button" aria-label={`${n}, has ${g.deg[i]}${full ? ', full' : ''}`} style={{ cursor: 'grab', outlineOffset: -2 }}>
              <circle r={24} fill="transparent" />
              <motion.g key={hit ? `s${g.shake.n}` : g.end ?? 'p'} initial={false}
                animate={hit ? { x: [0, -5, 5, -3, 0] } : g.end === 'won' ? { y: [0, -12, 0] } : { x: 0 }}
                transition={hit ? { duration: 0.3 } : { duration: 0.35, delay: g.reduce ? 0 : 0.25 + g.order.indexOf(i) * 0.07 }}>
                {cut && <motion.circle r={23} fill="none" stroke="#ff6b6b" strokeWidth={3} strokeDasharray="6 5" initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} />}
                <Piece look={look} n={n} got={g.deg[i]} cut={cut} won={g.end === 'won'} tone={tones.get(g.grp[i])} live={g.grp[i] === g.grp[plug]} plug={i === plug} />
              </motion.g>
            </g>
          )
        })}
        {look === 'isles' && g.end === 'won' && !g.reduce && <Walker g={g} />}
      </svg>
    </div>
  )
}

/** One or two bridges over gap e, growing from the island the drag started at. */
function Span({ g, e, look, tone, live }: { g: Game; e: number; look: Look; tone: Tone; live: boolean }) {
  const { I, E, v, from } = g
  const h = flat(I, E[e]), start = I[from[e]], stop = I[E[e][0] === from[e] ? E[e][1] : E[e][0]]
  const len = (Math.abs(stop[0] - start[0]) + Math.abs(stop[1] - start[1])) * S
  const turn = h ? (stop[1] > start[1] ? 0 : 180) : stop[0] > start[0] ? 90 : -90
  const hit = g.shake.edge === e
  const n = Math.max(3, Math.round((len - 38) / 8))
  return (
    <motion.g key={hit ? g.shake.n : 0} initial={false} animate={hit ? { x: [0, -4, 4, -2, 0] } : { x: 0 }} transition={{ duration: 0.3 }}>
      <g transform={`translate(${px(start[1])} ${px(start[0])}) rotate(${turn})`}>
        {(v[e] === 2 ? [-7, 7] : [0]).map((y, k) => look === 'isles' ? (
          <g key={k}>
            <motion.line x1={16} x2={len - 16} y1={y} y2={y} stroke="#8a3f12" strokeWidth={v[e] === 2 ? 7 : 8} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18 }} />
            {Array.from({ length: n }, (_, j) => (
              <motion.rect key={j} x={19 + j * ((len - 38) / n) + 1} width={(len - 38) / n - 2} y={y - 5} height={10} rx={2} fill={hit ? PALETTE.coral[0] : PALETTE.orange[0]}
                initial={{ opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: j * 0.018, type: 'spring', stiffness: 700, damping: 18 }} />
            ))}
          </g>
        ) : look === 'buddies' ? (
          <g key={k}>
            <motion.path d={`M14 ${y} Q${len / 4} ${y + 5} ${len / 2} ${y} T${len - 14} ${y}`} fill="none" stroke={PALETTE[hit ? 'coral' : tone][1]} strokeWidth={6} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} />
            <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.12, type: 'spring', stiffness: 600, damping: 12 }}>
              <circle cx={len / 2 - 3} cy={y} r={5} fill={PALETTE[tone][0]} stroke={PALETTE[tone][1]} strokeWidth={1.5} /><circle cx={len / 2 + 3} cy={y} r={5} fill={PALETTE[tone][0]} stroke={PALETTE[tone][1]} strokeWidth={1.5} />
            </motion.g>
          </g>
        ) : (
          <g key={k}>
            {live && <line x1={16} x2={len - 16} y1={y} y2={y} stroke="#ffc83d" strokeOpacity={0.25} strokeWidth={12} strokeLinecap="round" />}
            <motion.line x1={16} x2={len - 16} y1={y} y2={y} stroke={hit ? PALETTE.coral[0] : live ? '#ffc83d' : '#6b5fa3'} strokeWidth={5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18 }} />
            {live && !g.reduce && <motion.circle cy={y} r={2.6} fill="#fff" animate={{ cx: [18, len - 18] }} transition={{ duration: len / 90, repeat: Infinity, ease: 'linear' }} />}
          </g>
        ))}
      </g>
    </motion.g>
  )
}

/** Dots round the rim, one per bridge wanted; filled as they land. */
const Rim = ({ n, got, on, off }: { n: number; got: number; on: string; off: string }) => <>{Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2
  return <motion.circle key={i} cx={Math.cos(a) * 15.5} cy={Math.sin(a) * 15.5} initial={false} animate={{ r: i < got ? 2.7 : 1.9 }} fill={i < got ? on : off} />
})}</>

function Piece({ look, n, got, cut, won, tone, live, plug }: { look: Look; n: number; got: number; cut: boolean; won: boolean; tone?: Tone; live: boolean; plug: boolean }) {
  const full = got === n
  const num = (fill: string, y = 6, size = 18) => <text y={y} textAnchor="middle" fontSize={size} fontWeight={700} fill={fill} className="num pointer-events-none">{n}</text>
  if (look === 'isles') {
    const [face, side] = PALETTE[full ? 'mint' : 'sun']
    return <>
      <circle cy={4} r={20} fill={side} /><circle r={20} fill={face} />
      <Rim n={n} got={got} on={INK} off="rgb(42 31 92 / .28)" />
      {num(INK)}
      {full && (
        <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 11 }} style={{ transformOrigin: '15px -10px' }}>
          <path d="M15 -9 Q17 -16 15 -21" stroke="#8a3f12" strokeWidth={3} fill="none" strokeLinecap="round" />
          <path d="M15 -21 q-8 -4 -10 2 M15 -21 q8 -4 10 2 M15 -21 q-3 -8 -8 -6 M15 -21 q3 -8 8 -6" stroke="#138a66" strokeWidth={3.2} fill="none" strokeLinecap="round" />
        </motion.g>
      )}
    </>
  }
  if (look === 'buddies') {
    const [face, side] = PALETTE[tone ?? 'lilac']
    const spare = n - got
    return <>
      {Array.from({ length: spare }, (_, i) => {
        const a = -Math.PI / 2 + (i - (spare - 1) / 2) * 0.62
        return <circle key={i} cx={Math.cos(a) * 22} cy={Math.sin(a) * 22} r={3.4} fill={face} stroke={side} strokeWidth={1.5} />
      })}
      <circle cy={3.5} r={18.5} fill={side} /><circle r={18.5} fill={face} />
      <circle cx={-6} cy={-7} r={2.2} fill={INK} /><circle cx={6} cy={-7} r={2.2} fill={INK} />
      <path d={cut ? 'M-3 -1 Q0 -4 3 -1' : full || won ? 'M-5 -4 Q0 2 5 -4' : 'M-3 -3 L3 -3'} stroke={INK} strokeWidth={2} fill="none" strokeLinecap="round" />
      {num(INK, 14, 16)}
    </>
  }
  return <>
    {live && <circle r={26} fill="#ffc83d" opacity={0.22} />}
    <rect x={-18} y={-14} width={36} height={35} rx={8} fill={live ? '#d99a00' : '#0c0920'} /><rect x={-18} y={-18} width={36} height={35} rx={8} fill={live ? '#ffc83d' : '#3a3070'} />
    <text y={5} textAnchor="middle" fontSize={18} fontWeight={700} fill={live ? '#4a2c00' : '#f1ecff'} className="num pointer-events-none">{n}</text>
    {Array.from({ length: n }, (_, i) => <circle key={i} cx={(i - (n - 1) / 2) * Math.min(5.4, 32 / n)} cy={11.5} r={1.9} fill={i < got ? (live ? '#4a2c00' : '#f1ecff') : live ? '#d99a00' : '#6b5fa3'} />)}
    {plug && <path d="M2 -29 l-7 9 h5 l-2 7 8 -10 h-5 z" fill="#fff" stroke="#d99a00" strokeWidth={1.2} strokeLinejoin="round" />}
    {full && !plug && <circle cx={15} cy={-16} r={4.5} fill="#22c493" />}
  </>
}

/** Pi's token strolls over every bridge once the board is solved. */
function Walker({ g }: { g: Game }) {
  const path = useMemo(() => {
    const seen = new Set<number>(), out: number[] = []
    const go = (i: number) => { seen.add(i); out.push(i); g.E.forEach(([a, b], e) => { const o = a === i ? b : b === i ? a : -1; if (o >= 0 && g.v[e] && !seen.has(o)) { go(o); out.push(i) } }) }
    go(0)
    return out.slice(0, out.lastIndexOf([...seen].pop()!) + 1)
  }, [g.E, g.v])
  return (
    <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1, x: path.map(i => px(g.I[i][1])), y: path.map(i => px(g.I[i][0])) }} transition={{ duration: path.length * 0.22, delay: 0.5 + g.I.length * 0.07, ease: 'linear', opacity: { duration: 0.1, delay: 0.5 + g.I.length * 0.07 } }}>
      <circle r={13} fill="#7b61ff" stroke="#fff" strokeWidth={2.5} /><text y={6} textAnchor="middle" fontSize={18} fontWeight={700} fill="#fff">π</text>
    </motion.g>
  )
}

/** Why an odd total can't be done: pair the ends up, two to a bridge, and one is left. */
function OddProof({ g, look }: { g: Game; look: Look }) {
  const total = g.I.reduce((s, x) => s + x[2], 0), pairs = Math.floor(total / 2), step = g.reduce ? 0 : 0.06
  const word = look === 'buddies' ? 'hands' : 'ends', join = look === 'buddies' ? 'handshake' : look === 'lights' ? 'wire' : 'bridge'
  useEffect(() => {
    const t = Array.from({ length: pairs }, (_, i) => window.setTimeout(() => sfx.tick(), i * step * 1000))
    t.push(window.setTimeout(() => sfx.odd(), pairs * step * 1000 + 250))
    return () => t.forEach(clearTimeout)
  }, [pairs, step])
  return (
    <Card>
      <p className="mb-3 text-center font-display text-lg font-bold">{g.I.map(x => x[2]).join(' + ')} = {total}</p>
      <div className="flex flex-wrap justify-center gap-2">
        {Array.from({ length: pairs }, (_, i) => (
          <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * step, type: 'spring', stiffness: 600, damping: 16 }} className="flex items-center">
            <i className="size-4 rounded-full bg-mint" /><i className="h-1.5 w-3 bg-mint-d" /><i className="size-4 rounded-full bg-mint" />
          </motion.span>
        ))}
        <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1.2], rotate: [0, -20, 20, 0] }} transition={{ delay: pairs * step + 0.25, duration: 0.45 }} className="ml-1 size-4 rounded-full bg-coral" />
      </div>
      <p className="mt-3 text-center font-semibold text-body">Every {join} uses 2 {word}. With {total} {word}, one is always left over.</p>
    </Card>
  )
}

// ---------- the page ----------

const LOOKS: { v: Look; label: string }[] = [{ v: 'isles', label: 'A Islands' }, { v: 'buddies', label: 'B Buddies' }, { v: 'lights', label: 'C Lights' }]
const HOME: Record<Look, { title: string; sub: string; tone: Tone }> = {
  isles: { title: 'Bridges', sub: 'Link every island', tone: 'mint' },
  buddies: { title: 'Bridges', sub: 'A hand for everyone', tone: 'lilac' },
  lights: { title: 'Bridges', sub: 'Wire up the whole town', tone: 'sun' },
}

export default function BridgesProto() {
  const [look, setLook] = useState<Look>('isles')
  const [id, setId] = useState<BoardId>('easy')
  const [n, setN] = useState(0)
  return (
    <div>
      <PageTitle title="Bridges" back="/lab" sub="Prototype: three looks, same rules" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
      <div className="mb-4 flex justify-center"><Segmented value={id} onChange={x => { setId(x); setN(k => k + 1) }} options={(Object.keys(BOARDS) as BoardId[]).map(v => ({ v, label: BOARDS[v].label }))} /></div>
      <Play key={`${id}${n}`} id={id} look={look} onNew={() => setN(k => k + 1)} />
    </div>
  )
}

function Play({ id, look, onNew }: { id: BoardId; look: Look; onNew: () => void }) {
  const g = useGame(id)
  const home = HOME[look], [face, side, ink] = PALETTE[home.tone]
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <Mascot {...g.pi} size={64} />
        <div className="min-h-12 flex-1 rounded-2xl bg-card px-4 py-3 font-bold shadow-[0_4px_0_var(--color-side)]" aria-live="polite">{g.msg || 'Hmm, what must be true?'}</div>
        <div className="flex" aria-label={`${g.stars} stars still possible`}>{[0, 1, 2].map(i => (
          <motion.span key={i} animate={{ scale: i < g.stars ? 1 : 0.75 }}><Icon name="star" size={20} className={i < g.stars ? 'text-sun' : 'text-line'} fill="currentColor" /></motion.span>))}</div>
      </div>
      <Board g={g} look={look} />
      {!g.end && (
        <div className="grid grid-cols-3 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!g.hist.length} onClick={g.undo} silent>Undo</Btn>
          <HintBtn step={g.hint} ready={g.hist.length > 0} unit="bridge" onHint={g.takeHint} />
          <CantBtn onClick={g.cant} disabled={g.claimed} />
        </div>
      )}
      {g.end === 'proved' && <OddProof g={g} look={look} />}
      {g.end && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: g.reduce ? 0 : 1 }} className="grid gap-4">
          <div className="grid grid-cols-3 gap-3">
            <PopTile label="TIME" tone="sky">{Math.floor(g.secs / 60)}:{String(g.secs % 60).padStart(2, '0')}</PopTile>
            <PopTile label="CUT OFF" tone="pink">{g.strands}</PopTile>
            <PopTile label="STARS" tone="sun">{g.stars}/3</PopTile>
          </div>
          <Btn tone="mint" onClick={onNew}>Next board</Btn>
        </motion.div>
      )}
      <Card>
        <p className="mb-3 text-sm font-extrabold text-muted">Lab controls (not in the real mode)</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={g.layNext}>Lay next</Chip>
          <Chip on={false} onClick={g.nearly}>Nearly done</Chip>
          <Chip on={false} onClick={g.strand}>Cut off a group</Chip>
          <Chip on={false} onClick={onNew}>Restart</Chip>
        </div>
        <p className="mb-3 mt-4 text-sm font-extrabold text-muted">New sounds</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => planks(1)}>Bridge</Chip>
          <Chip on={false} onClick={() => planks(2)}>Second bridge</Chip>
          <Chip on={false} onClick={() => [0, 1, 2, 3, 4].forEach(k => setTimeout(() => done(k), k * 250))}>Number full ×5</Chip>
          <Chip on={false} onClick={foghorn}>Cut off</Chip>
        </div>
      </Card>
      <div>
        <p className="mb-2 text-sm font-extrabold text-muted">Home card</p>
        <div className="flex items-center gap-4 rounded-3xl p-4" style={{ background: face, color: ink, boxShadow: `0 6px 0 ${side}` }}>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40">
            <svg viewBox="0 0 24 24" width={36} height={36} fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true"><circle cx={5} cy={6} r={3} /><circle cx={19} cy={6} r={3} /><circle cx={5} cy={19} r={3} /><path d="M8 5h8M8 7.5h8M5 9v7" /></svg>
          </span>
          <span className="flex flex-col"><span className="font-display text-2xl font-bold leading-tight">{home.title}</span><span className="text-sm font-bold opacity-80">{home.sub}</span></span>
        </div>
      </div>
    </div>
  )
}
