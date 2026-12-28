import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Btn, Card, PageTitle, PALETTE } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Strategy from '../components/Strategy'
import { HowToBtn, useHowTo } from '../components/HowTo'
import LoopHowTo from '../components/LoopHowTo'
import {
  Candy, Cross, edgeXY, Gumball, Gumdrop, HintGap, hintText, mid, P, RAINBOW, Ray, ROPE, Rope, S, SOUR, SprinklePuff, Sweet, Tray, viewW, xy, YUM, YumWord,
  type Hint, type HintStep, type SweetState,
} from '../components/LoopPieces'
import {
  check, CROSS, crossings, edgeCount, edgeEnds, generate, hEdge, levelKey, LEVELS, LINE, nextStep, rings, starsFor, UNKNOWN, vEdge, xpForBoard,
  type Board, type Check, type Level,
} from '../lib/loop'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'
import { buzz, sfx } from '../lib/sound'

/**
 * Loop (Slitherlink): draw one closed loop along the dots; each number counts
 * how many of its four sides the loop uses. Every board has exactly one
 * answer. The board maker, the solvers and the scoring live in
 * src/lib/loop.ts; the candy shop pieces in components/LoopPieces.tsx.
 *
 * Drag from gumdrop to gumdrop to lay strawberry licorice (drag back to take it
 * up), or tap a gap: rope, ✕, empty. A closed loop that's wrong turns sour and
 * costs a star. The hint's last step does a move for you and caps the stars
 * at 2.
 */

const LEVEL_KEY = 'mathme:loop:level'

export default function Loop() {
  const shared = useShared('loop')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, board: shared.board, n: 1 }
    const level = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level, board: generate(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(e => ({ level, board: generate(level), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run
  const help = useHowTo('loop')
  const shown = board.clues.filter(v => v !== null).length

  return <>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} onNext={shared?.leave ?? (() => deal(level, false))}
      picker={shared?.strip ?? <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} tone="pink" onNew={() => deal(level, false)}
        info={<span>{board.w}×{board.h} · {shown} sweets · one answer{level === 'Hard' ? '' : ', no guessing needed'}</span>} />} />
    <AnimatePresence>{help.open && <LoopHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Moment = 'met' | 'over' | 'crowd' | 'sour' | 'won' | null
interface Snap { marks: Int8Array; from: Int16Array }
type Yum = { cell: number; word: string; id: number }
type Puff = { x: number; y: number; id: number }

function Game({ board: b, level, kicker, onNext, onHelp, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const shared = useShared('loop')
  const { w, h, clues } = b
  const E = edgeCount(w, h)
  const dark = useTheme() === 'dark'
  const reduce = useReducedMotion()
  const ring = useMemo(() => rings(w, h, b.inside), [b, w, h])
  const maxRing = Math.max(0, ...ring)
  const candies = b.inside.filter(Boolean).length

  // Lines and ✕s, plus the dot each line was drawn from (so it grows the right way).
  const [snap, setSnap] = useState<Snap>(() => ({ marks: new Int8Array(E), from: new Int16Array(E).fill(-1) }))
  const [hist, setHist] = useState<Snap[]>([])
  const { marks } = snap
  const info = useMemo(() => check(b, marks), [b, marks])
  const solved = info.solved

  const [sours, setSours] = useState(0)
  const [hint, setHint] = useState<Hint | null>(null)
  const [hintCap, setHintCap] = useState(false)
  const [streak, setStreak] = useState(0)
  const [best, setBestRun] = useState(0)
  const [moment, setMoment] = useState<{ m: Moment; n: number }>({ m: null, n: 0 })
  const fire = (m: Moment) => setMoment(x => ({ m, n: x.n + 1 }))
  const [note, setNote] = useState<string | null>(null)
  const [yums, setYums] = useState<Yum[]>([])
  const [puffs, setPuffs] = useState<Puff[]>([])
  const ids = useRef(0)
  const [ray, setRay] = useState<{ r: number; c: number; n: number } | null>(null)
  const [acted, setActed] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const shake = useAnimationControls()
  const started = useRef(Date.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(acted && !celebrate)

  const lap = reduce ? 0 : Math.min(1.6, 0.5 + info.path.length * 0.035)
  const jarDone = lap + 0.3 + maxRing * 0.14
  const sour = moment.m === 'sour' && info.closed && !solved

  // ----- editing -----
  const lines = (m: ArrayLike<number>) => { let k = 0; for (let e = 0; e < E; e++) if (m[e] === LINE) k++; return k }
  function puff(r: number, c: number) {
    if (reduce) return
    const id = ++ids.current, [x, y] = xy(r, c)
    setPuffs(ps => [...ps.slice(-6), { x, y, id }])
    later(() => setPuffs(ps => ps.filter(p => p.id !== id)), 600)
  }
  /** Is a hint's move still waiting to be made on these marks? */
  const open = (s: HintStep, m: ArrayLike<number>) =>
    s.kind === 'rule' ? s.step.edges.some(e => m[e] === UNKNOWN)
      : s.kind === 'wrong' ? m[s.edge] === (s.was === 'line' ? LINE : CROSS)
      : m[s.edge] === UNKNOWN
  function commit(next: Snap, base: Snap = snap, byHint = false) {
    setHist(hs => [...hs.slice(-60), base])
    setSnap(next)
    setRay(null)
    setActed(true)
    if (!byHint) setHint(x => (x && x.level < 3 && open(x.step, next.marks) ? x : null))
  }
  /** Set edge e, with its sound; a new line remembers the dot it came from. */
  function put(s: Snap, e: number, v: number, from = -1) {
    s.marks[e] = v
    s.from[e] = v === LINE ? from : -1
    if (v === LINE) {
      sfx.loopDraw(lines(s.marks))
      const [a, z] = edgeEnds(w, h, e), far = from === a[0] * (w + 1) + a[1] ? z : a
      puff(far[0], far[1])
    } else if (v === CROSS) sfx.loopCross()
    else sfx.loopErase()
  }
  const copy = (s: Snap): Snap => ({ marks: new Int8Array(s.marks), from: new Int16Array(s.from) })

  // ----- reactions to each change -----
  const prev = useRef<Check>(info)
  useEffect(() => {
    const was = prev.current
    prev.current = info
    if (solved && !was.solved) { win(); return }
    if (info.closed && !was.closed && !solved) {
      sfx.loopSour(); buzz(80); setSours(s => s + 1); setStreak(0); fire('sour')
      if (!reduce) void shake.start({ scaleX: [1, 1.04, 0.97, 1.02, 1], scaleY: [1, 0.95, 1.03, 0.98, 1], transition: { duration: 0.5 } })
      return
    }
    const met: number[] = []
    let over = false
    clues.forEach((v, i) => {
      if (v === null) return
      const a = was.count[i], z = info.count[i]
      if (z === v && a !== v) met.push(i)
      if (z > v && a <= v) over = true
    })
    const crowd = info.deg.some((x, i) => x > 2 && was.deg[i] <= 2)
    if (over || crowd) { sfx.loopOver(); buzz(30); setStreak(0); fire(crowd ? 'crowd' : 'over'); return }
    if (met.length) {
      const s = streak + met.length
      setStreak(s); setBestRun(x => Math.max(x, s)); sfx.loopMet(s); fire('met')
      const add = met.map((cell, k) => ({ cell, word: YUM[(s + k) % YUM.length], id: ++ids.current }))
      setYums(ys => [...ys, ...add])
      later(() => setYums(ys => ys.filter(y => !add.some(a => a.id === y.id))), 1000)
    }
  }, [info]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const m = moment.m
    if (m === 'sour') { react('oops'); setNote(sours === 1 ? "Sour! That's a loop, but some sweets disagree. A sour loop costs a star." : 'Sour again. Check each sweet against its sides.') }
    if (m === 'over') { react('oops'); setNote('That sweet has too many sides now.') }
    if (m === 'crowd') { react('oops'); setNote('A gumdrop can only hold two ropes: one in, one out.') }
    if (m === 'met') { setNote(null); if (streak >= 3 && streak % 3 === 0) react('cheer') }
    if (m === 'won') { later(() => react('party'), lap * 1000); setNote(null) }
  }, [moment.n]) // eslint-disable-line react-hooks/exhaustive-deps

  function win() {
    sfx.loopZip(lap); buzz(40); fire('won'); setHint(null)
    later(() => blast(1), lap * 1000)
    for (let i = 0; i <= maxRing; i++) later(() => sfx.loopRing(i), (lap + 0.15 + i * 0.14) * 1000)
    const stars = starsFor(sours, hintCap)
    const tag = levelKey(level)
    const newBest = setBest(tag, stars)
    const ms = Date.now() - started.current
    const reward = completeOther('loop', {
      paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(level, stars),
      bestCombo: best, tag, stars, helped: hintCap,
    })
    shared?.finish({ stars, ms }, xpForBoard(level, stars))
    setWon({ reward, stars, newBest })
  }

  // ----- hints: a nudge, then what to look at, then the move itself (max 2 stars) -----
  function askHint() {
    if (solved) return
    markTried('loop')
    if (hint && hint.level < 3 && open(hint.step, marks)) {
      const lv = (hint.level + 1) as 2 | 3
      if (lv === 3) { setHintCap(true); doHint(hint.step) }
      setHint({ step: hint.step, level: lv })
      return
    }
    let step: HintStep | null = null
    for (let e = 0; e < E && !step; e++) {
      if (marks[e] === LINE && !b.loop[e]) step = { kind: 'wrong', edge: e, was: 'line' }
      else if (marks[e] === CROSS && b.loop[e]) step = { kind: 'wrong', edge: e, was: 'cross' }
    }
    if (!step) { const s = nextStep(b, marks, true); if (s) step = { kind: 'rule', step: s } }
    if (!step) {
      const e = b.loop.findIndex((on, k) => on && marks[k] === UNKNOWN)
      const f = e >= 0 ? e : b.loop.findIndex((_, k) => marks[k] === UNKNOWN)
      if (f >= 0) step = { kind: 'reveal', edge: f, line: b.loop[f] }
    }
    if (step) { setNote(null); setHint({ step, level: 1 }) }
  }
  function doHint(s: HintStep) {
    const next = copy(snap)
    const near = (e: number) => { const [a] = edgeEnds(w, h, e); return a[0] * (w + 1) + a[1] }
    if (s.kind === 'rule') s.step.edges.forEach(e => { if (next.marks[e] === UNKNOWN) put(next, e, s.step.mark, near(e)) })
    else if (s.kind === 'wrong') put(next, s.edge, s.was === 'line' ? UNKNOWN : LINE, near(s.edge))
    else put(next, s.edge, s.line ? LINE : CROSS, near(s.edge))
    commit(next, snap, true)
  }

  // ----- pointer: drag from dot to dot, or tap a gap to cycle -----
  const svg = useRef<SVGSVGElement>(null)
  const drag = useRef<{ dot: [number, number] | null; tap: number | null; moved: boolean; base: Snap; cur: Snap } | null>(null)
  const VW = viewW(w), VH = h * S + 2 * P
  const toGrid = (ev: RPointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const vx = ((ev.clientX - r.left) / r.width) * VW, vy = ((ev.clientY - r.top) / r.height) * VH
    return [(vy - P) / S, (vx - P) / S] as const
  }
  const inDots = (r: number, c: number) => r >= 0 && r <= h && c >= 0 && c <= w
  function nearestEdge(gr: number, gc: number): number | null {
    const hr = Math.round(gr), hc = Math.floor(gc), vc = Math.round(gc), vr = Math.floor(gr)
    const dh = Math.abs(gr - hr), dv = Math.abs(gc - vc)
    const okH = hr >= 0 && hr <= h && hc >= 0 && hc < w, okV = vc >= 0 && vc <= w && vr >= 0 && vr < h
    if (okH && (!okV || dh <= dv)) return dh < 0.45 ? hEdge(w, hr, hc) : null
    if (okV) return dv < 0.45 ? vEdge(w, h, vr, vc) : null
    return null
  }
  function down(ev: RPointerEvent) {
    if (solved) return
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const [gr, gc] = toGrid(ev)
    const dr = Math.round(gr), dc = Math.round(gc)
    const onDot = inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3
    drag.current = { dot: onDot ? [dr, dc] : null, tap: onDot ? null : nearestEdge(gr, gc), moved: false, base: snap, cur: snap }
  }
  function move(ev: RPointerEvent) {
    const dg = drag.current
    if (!dg) return
    const [gr, gc] = toGrid(ev)
    const dr = Math.round(gr), dc = Math.round(gc)
    if (!dg.dot) {
      // A tap that wanders onto a dot becomes a drag from there.
      if (inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3) { dg.dot = [dr, dc]; dg.tap = null }
      return
    }
    if (!inDots(dr, dc) || Math.hypot(gr - dr, gc - dc) > 0.36) return
    const [r0, c0] = dg.dot
    if (Math.abs(dr - r0) + Math.abs(dc - c0) !== 1) return
    const e = dr === r0 ? hEdge(w, r0, Math.min(c0, dc)) : vEdge(w, h, Math.min(r0, dr), c0)
    const next = copy(dg.cur)
    put(next, e, next.marks[e] === LINE ? UNKNOWN : LINE, r0 * (w + 1) + c0)
    if (!dg.moved) { setHist(hs => [...hs.slice(-60), dg.base]); setActed(true) }
    dg.moved = true; dg.cur = next; dg.dot = [dr, dc]
    setSnap(next); setRay(null)
    setHint(x => (x && x.level < 3 && open(x.step, next.marks) ? x : null))
  }
  function up() {
    const dg = drag.current
    drag.current = null
    if (!dg || dg.moved || dg.tap === null) return
    const e = dg.tap, cur = marks[e]
    const next = copy(snap)
    const [a] = edgeEnds(w, h, e)
    put(next, e, cur === UNKNOWN ? LINE : cur === LINE ? CROSS : UNKNOWN, a[0] * (w + 1) + a[1])
    commit(next)
  }
  function undo() {
    if (!hist.length) return
    setSnap(hist[hist.length - 1]); setHist(hs => hs.slice(0, -1)); setRay(null); sfx.loopErase()
  }
  function clear() {
    if (!marks.some(v => v !== UNKNOWN)) return
    sfx.loopErase(); commit({ marks: new Int8Array(E), from: new Int16Array(E).fill(-1) })
  }

  function tapCell(r: number, c: number) {
    if (!solved) return
    sfx.loopPop()
    const n = crossings(w, h, marks, r, c).length
    setRay(x => ({ r, c, n: (x?.n ?? 0) + 1 }))
    for (let i = 0; i < n; i++) later(() => sfx.loopHop(i), 250 + i * 220)
    later(() => sfx.loopVerdict(n % 2 === 1), 300 + n * 220)
  }

  if (won && celebrate) return (
    <Celebrate rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="One sweet loop!"
      sub={won.newBest ? `New best on ${level}` : sours ? 'Can you close one without a sour loop?' : 'Not a single sour loop'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="CANDIES" tone="pink">{candies}</PopTile>
        <PopTile label="SOUR" tone="mint">{sours}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  // ----- what the hint points at -----
  const glowCells = new Set<number>(), glowDots = new Set<number>()
  let gaps: { e: number; mark: 'line' | 'cross' | 'remove' }[] = []
  if (hint && hint.level === 2) {
    const s = hint.step
    if (s.kind === 'rule') {
      const y = s.step.why
      if ('cell' in y && y.cell !== null) glowCells.add(y.cell)
      if ('dot' in y && y.dot !== null) glowDots.add(y.dot)
      if (y.kind === 'early' || y.kind === 'try') gaps = [{ e: y.edge, mark: s.step.mark === LINE ? 'line' : 'cross' }]
    } else if (s.kind === 'wrong') gaps = [{ e: s.edge, mark: s.was === 'line' ? 'remove' : 'line' }]
    else gaps = [{ e: s.edge, mark: s.line ? 'line' : 'cross' }]
  }

  const happy = clues.filter((v, i) => v !== null && info.count[i] === v).length
  const total = clues.filter(v => v !== null).length
  const stars = starsFor(sours, hintCap)
  const message = solved ? 'Sweet! One loop, every number happy.'
    : hint ? hintText(hint, i => clues[i])
    : note ?? 'Drag from gumdrop to gumdrop to lay rope, and back to take it up. Tap a gap for rope, then ✕, then empty.'

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Loop" sub="Draw one loop. Each number counts its sides." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="mb-2 mt-1 flex items-center justify-between gap-2 text-sm font-bold text-muted">
        <span aria-live="polite"><motion.span key={happy} className="num inline-block text-ink" initial={reduce || !happy ? false : { scale: 1.6 }} animate={{ scale: 1 }}>{happy}</motion.span>/{total} sweets happy</span>
        <span className="flex items-center gap-0.5" aria-label={`Worth ${stars} stars so far`}>
          {[0, 1, 2].map(s => <Icon key={s} name="star" size={18} className={s < stars ? 'text-sun' : 'text-line'} fill="currentColor" />)}
        </span>
        <button type="button" aria-label="Clear the board" onClick={clear} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="relative mx-auto w-full max-w-[440px]">
        <AnimatePresence>{streak >= 2 && !solved && <motion.span key={streak} className="absolute -top-4 right-0 z-10 rounded-full px-2.5 py-0.5 font-display text-sm font-bold"
          style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 3px 0 ${PALETTE.mint[1]}` }}
          initial={reduce ? false : { scale: 0, rotate: -15, y: 8 }} animate={{ scale: reduce ? 1 : [0, 1.4, 1], rotate: 0, y: 0 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.35 }}>
          {streak} sweets in a row
        </motion.span>}</AnimatePresence>
        <motion.div animate={shake}>
          <Tray dark={dark}>
            <svg ref={svg} viewBox={`0 0 ${VW} ${VH}`} className="block w-full touch-none select-none" role="img" aria-label={`Loop board, ${w} by ${h}`}
              onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}>
              {/* the candy jar: the inside fills ring by ring after a solve */}
              {solved && b.inside.map((isIn, i) => {
                if (!isIn) return null
                const r = Math.floor(i / w), c = i % w, [x, y] = mid(r, c)
                return <Candy key={`in${i}`} x={x} y={y} kind={(r * 3 + c * 5) % 4} color={RAINBOW[(r + c * 2) % RAINBOW.length]}
                  delay={lap + 0.12 + ring[i] * 0.14} bump={ray && ray.r === r && ray.c === c ? ray.n : 0} />
              })}

              {/* tap targets for the ray, after a solve */}
              {solved && b.inside.map((_, i) => {
                const r = Math.floor(i / w), c = i % w
                return <rect key={`t${i}`} x={P + c * S} y={P + r * S} width={S} height={S} fill="transparent" style={{ cursor: 'pointer' }} onPointerDown={ev => { ev.stopPropagation(); tapCell(r, c) }} />
              })}

              {gaps.map(g => <HintGap key={`g${g.e}`} {...edgeXY(w, h, g.e)} mark={g.mark} />)}

              {Array.from(marks, (v, e) => {
                if (v !== CROSS) return null
                const { x1, y1, x2, y2 } = edgeXY(w, h, e)
                return <Cross key={`x${e}`} x={(x1 + x2) / 2} y={(y1 + y2) / 2} dark={dark} />
              })}

              <motion.g animate={sour && !reduce ? { y: [0, -3, 2, -1, 0] } : { y: 0 }} transition={{ duration: 0.45 }}>
                {Array.from(marks, (v, e) => {
                  if (v !== LINE) return null
                  const [a, z] = edgeEnds(w, h, e), from = snap.from[e]
                  const o = from === z[0] * (w + 1) + z[1] ? z : a, far = o === a ? z : a
                  const [x1, y1] = xy(o[0], o[1]), [x2, y2] = xy(far[0], far[1])
                  return <Rope key={`l${e}`} x1={x1} y1={y1} x2={x2} y2={y2} col={sour ? SOUR : ROPE} />
                })}
              </motion.g>

              {solved && !reduce && info.path.length > 0 && <Gumball path={info.path} lap={lap} />}

              {info.deg.map((deg, i) => {
                const r = Math.floor(i / (w + 1)), c = i % (w + 1), [x, y] = xy(r, c)
                return <Gumdrop key={`d${i}`} x={x} y={y} deg={deg} col={deg ? (sour ? SOUR : ROPE) : null} dark={dark} glow={glowDots.has(i)} />
              })}

              {puffs.map(p => <SprinklePuff key={p.id} x={p.x} y={p.y} seed={p.id} />)}

              {clues.map((v, i) => {
                if (v === null) return null
                const r = Math.floor(i / w), c = i % w, [x, y] = mid(r, c), k = info.count[i]
                const state: SweetState = k === v ? 'met' : k > v ? 'over' : 'open'
                return <Sweet key={`c${i}`} x={x} y={y} v={v} state={state} dark={dark} hidden={solved && b.inside[i]} glow={glowCells.has(i)} />
              })}

              <AnimatePresence>
                {yums.map(y => { const [x, yy] = mid(Math.floor(y.cell / w), y.cell % w); return <YumWord key={y.id} x={x} y={yy - S / 2 + 6} word={y.word} /> })}
              </AnimatePresence>

              <AnimatePresence>{ray && <Ray key={`ray${ray.n}`} r={ray.r} c={ray.c} w={w} h={h} marks={marks} />}</AnimatePresence>
            </svg>
          </Tray>
        </motion.div>
      </div>

      <AnimatePresence>
        {solved && (
          <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: reduce ? 0 : jarDone }}
            className="mx-auto mt-3 w-fit rounded-full px-4 py-1.5 font-display text-lg font-bold" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 4px 0 ${PALETTE.sun[1]}` }}>
            You boxed in {candies} {candies === 1 ? 'candy' : 'candies'}!
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-3 flex items-start gap-3">
        <Mascot {...pi} size={72} />
        <div className="min-h-[72px] flex-1" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.p key={message} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className={hint && !solved ? 'rounded-2xl bg-sun/30 p-3 text-sm font-semibold text-body'
                : note || solved ? 'rounded-2xl bg-card p-3 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]'
                : 'p-3 text-sm font-semibold text-muted'}>
              {message}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      {!solved ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Btn tone="white" depth={5} className="px-4 text-base" disabled={!hist.length} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-4 text-base" onClick={clear}>Clear</Btn>
          <HoldBtn onDone={askHint}>{hint && hint.level < 3 && open(hint.step, marks) ? (hint.level === 2 ? 'Hold: do it (max 2 stars)' : 'Hold: show me where') : 'Hold for a hint'}</HoldBtn>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : jarDone + 0.3, type: 'spring', stiffness: 400, damping: 26 }}>
          <Card className="mt-3 text-center">
            <p className="font-display text-2xl font-bold text-ink">One loop, every sweet happy!</p>
            <div className="my-2 flex justify-center gap-1">{[0, 1, 2].map(s => (
              <motion.span key={s} initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: reduce ? 0 : jarDone + 0.5 + s * 0.15, type: 'spring', stiffness: 500, damping: 14 }}>
                <Icon name="star" size={34} className={s < (won?.stars ?? stars) ? 'text-sun' : 'text-line'} fill="currentColor" />
              </motion.span>))}</div>
            <p className="mb-3 text-sm font-semibold text-muted">
              {sours} sour {sours === 1 ? 'loop' : 'loops'} · best run {best}{hintCap ? ' · hint used' : ''}. Tap any candy: count the ropes between it and the edge. Odd means inside.
            </p>
            <Btn tone="pink" onClick={() => setCelebrate(true)}>Collect stars</Btn>
          </Card>
        </motion.div>
      )}

      <Strategy mode="loop">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start with the sure things. A 0 gets ✕ on all four sides. A 3 in a corner of the board uses both of its outside edges. Two 3s side by side share a rope between them, and their far sides too.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then follow the gumdrops: each one has either no rope or exactly two. A gumdrop with one rope and one open side must carry on through it, and one with a single open side can't be used at all. If you're stuck, picture a rope on a gap and follow it; if a sweet breaks, it's a ✕.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Why does it work? Any square is inside the loop exactly when a straight line from it to the edge crosses the rope an odd number of times. Solve a board, then tap a candy to see it.</p>
      </Strategy>
    </div>
  )
}

