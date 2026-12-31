import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react'
import { Btn, Card, PageTitle, PALETTE } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Strategy from '../components/Strategy'
import { HowToBtn, useHowTo } from '../components/HowTo'
import LoopHowTo from '../components/LoopHowTo'
import { edgeXY, HintGap, HintRing, hintText, mid, Ray, Tray, viewW, xy, YUM, YumWord, type Hint, type HintStep } from '../components/LoopPieces'
import { P, S } from '../components/loopRope'
import { LoopCanvas, loopSounds, useLoopShow } from '../components/LoopStage'
import type { Tell } from '../components/loopShow'
import {
  check, CROSS, crossings, edgeCount, edgeEnds, generate, hEdge, levelKey, LEVELS, LINE, nextStep, starsFor, UNKNOWN, vEdge, xpForBoard,
  type Board, type Check, type Level,
} from '../lib/loop'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'

/**
 * Loop (Slitherlink): draw one closed loop along the dots; each number counts
 * how many of its four sides the loop uses. Every board has exactly one
 * answer. The board maker, the solvers and the scoring live in
 * src/lib/loop.ts; the show in components/loopShow.ts.
 *
 * Drag from gumdrop to gumdrop to lay strawberry licorice (drag back to take it
 * up), or tap a gap: rope, ✕, empty. On the keyboard the arrows walk from
 * gumdrop to gumdrop, Space takes the rope along and X marks a ✕. A closed
 * loop that's wrong turns sour and costs a star. One that's right is scooped
 * up off the tray. The hint's last step does a move for you and caps the stars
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
  const paused = useRef(false)
  useEffect(() => { paused.current = help.open })
  const shown = board.clues.filter(v => v !== null).length

  return <>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} paused={paused} onNext={shared?.leave ?? (() => deal(level, false))}
      picker={shared?.strip ?? <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} tone="pink" onNew={() => deal(level, false)}
        info={<span>{board.w}×{board.h} · {shown} sweets · one answer{level === 'Hard' ? '' : ', no guessing needed'}</span>} />} />
    <AnimatePresence>{help.open && <LoopHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Moment = 'met' | 'over' | 'crowd' | 'sour' | 'won' | null
interface Snap { marks: Int8Array; from: Int16Array }
/** Where the keyboard stands, and what it has in hand. */
type Keys = { r: number; c: number; hand: 'rope' | 'cross' | null }
type Yum = { cell: number; word: string; id: number }

function Game({ board: b, level, kicker, onNext, onHelp, paused, picker }: {
  paused: RefObject<boolean>; board: Board; level: Level; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const shared = useShared('loop')
  const { w, h, clues } = b
  const E = edgeCount(w, h)
  const dark = useTheme() === 'dark'
  const reduce = useReducedMotion()
  const candies = b.inside.filter(Boolean).length

  // Lines and ✕s, plus the dot each line was drawn from (so it grows the right way).
  const blank = (): Snap => ({ marks: new Int8Array(E), from: new Int16Array(E).fill(-1) })
  const [snap, setSnap] = useState<Snap>(blank)
  const [hist, setHist] = useState<Snap[]>([])
  const { marks } = snap
  const [info, setInfo] = useState<Check>(() => check(b, marks))
  const solved = info.solved

  // The tally lives in a ref, so moves that come faster than the page draws are all counted. `tally` is the copy on screen.
  const [tally, setTally] = useState({ sours: 0, streak: 0, best: 0, capped: false })
  const count = useRef(tally)
  const add = (x: Partial<typeof tally>) => { count.current = { ...count.current, ...x }; setTally(count.current) }
  const { sours, streak, best, capped: hintCap } = tally
  const [hint, setHint] = useState<Hint | null>(null)
  const [moment, setMoment] = useState<{ m: Moment; n: number }>({ m: null, n: 0 })
  const fire = (m: Moment) => setMoment(x => ({ m, n: x.n + 1 }))
  const [note, setNote] = useState<string | null>(null)
  const [yums, setYums] = useState<Yum[]>([])
  const ids = useRef(0)
  const [ray, setRay] = useState<{ r: number; c: number; n: number } | null>(null)
  const [acted, setActed] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  /** The scoop has been shown to the end. */
  const [scooped, setScooped] = useState(false)
  const [pi, react] = usePi('focus')
  const started = useRef(Date.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(acted && !celebrate)

  const { show, cv } = useLoopShow(b, () => prev.current, (e: Tell) => {
    loopSounds(e)
    if (e.k === (reduce ? 'hit' : 'thud')) { react('party'); if (e.stars >= 3) blast(1) }
    if (e.k === 'done') setScooped(true)
  }, paused)

  // ----- editing -----
  /** Is a hint's move still waiting to be made on these marks? */
  const open = (s: HintStep, m: ArrayLike<number>) =>
    s.kind === 'rule' ? s.step.edges.some(e => m[e] === UNKNOWN)
      : s.kind === 'wrong' ? m[s.edge] === (s.was === 'line' ? LINE : CROSS)
      : m[s.edge] === UNKNOWN
  function commit(next: Snap, byHint = false) {
    const base = prev.current
    setHist(hs => [...hs.slice(-60), base])
    setActed(true)
    lay(next)
    if (!byHint) setHint(x => (x && x.level < 3 && open(x.step, next.marks) ? x : null))
  }
  /** Set edge e; a new line remembers the dot it came from. */
  function put(s: Snap, e: number, v: number, from = -1) { s.marks[e] = v; s.from[e] = v === LINE ? from : -1 }
  const copy = (s: Snap): Snap => ({ marks: new Int8Array(s.marks), from: new Int16Array(s.from) })

  // ----- every change: ask the rules, tell the show, then the tally and the words -----
  const prev = useRef<Snap & { info: Check }>({ ...snap, info })
  function lay(next: Snap) {
    const was = prev.current.info, now = check(b, next.marks)
    prev.current = { ...next, info: now }
    setSnap(next); setInfo(now); setRay(null)
    show.current?.sync(next.marks, next.from, now, starsFor(count.current.sours, count.current.capped))
    if (now.solved && !was.solved) { win(); return }
    if (now.closed && !was.closed) { add({ sours: count.current.sours + 1, streak: 0 }); fire('sour'); return }
    const met: number[] = []
    let over = false
    clues.forEach((v, i) => {
      if (v === null) return
      const a = was.count[i], z = now.count[i]
      if (z === v && a !== v) met.push(i)
      if (z > v && a <= v) over = true
    })
    const crowd = now.deg.some((x, i) => x > 2 && was.deg[i] <= 2)
    if (over || crowd) { add({ streak: 0 }); fire(crowd ? 'crowd' : 'over'); return }
    if (met.length) {
      const n = count.current.streak + met.length
      add({ streak: n, best: Math.max(count.current.best, n) }); fire('met')
      const said = met.map((cell, k) => ({ cell, word: YUM[(n + k) % YUM.length], id: ++ids.current }))
      setYums(ys => [...ys, ...said])
      later(() => setYums(ys => ys.filter(y => !said.some(a => a.id === y.id))), 1000)
    }
  }

  useEffect(() => {
    const m = moment.m
    if (m === 'sour') { react('oops'); setNote(sours === 1 ? "Sour! That's a loop, but some sweets disagree. A sour loop costs a star." : 'Sour again. Check each sweet against its sides.') }
    if (m === 'over') { react('oops'); setNote('That sweet has too many sides now.') }
    if (m === 'crowd') { react('oops'); setNote('A gumdrop can only hold two ropes: one in, one out.') }
    if (m === 'met') { setNote(null); if (streak >= 3 && streak % 3 === 0) react('cheer') }
    if (m === 'won') setNote(null)
  }, [moment.n]) // eslint-disable-line react-hooks/exhaustive-deps

  function win() {
    const { sours, best, capped } = count.current, stars = starsFor(sours, capped)
    fire('won'); setHint(null)
    const tag = levelKey(level)
    const newBest = setBest(tag, stars)
    const ms = Date.now() - started.current
    const reward = completeOther('loop', {
      paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(level, stars),
      bestCombo: best, tag, stars, helped: capped,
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
      if (lv === 3) { add({ capped: true }); doHint(hint.step) }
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
    const next = copy(prev.current)
    const near = (e: number) => { const [a] = edgeEnds(w, h, e); return a[0] * (w + 1) + a[1] }
    if (s.kind === 'rule') s.step.edges.forEach(e => { if (next.marks[e] === UNKNOWN) put(next, e, s.step.mark, near(e)) })
    else if (s.kind === 'wrong') put(next, s.edge, s.was === 'line' ? UNKNOWN : LINE, near(s.edge))
    else put(next, s.edge, s.line ? LINE : CROSS, near(s.edge))
    commit(next, true)
  }

  // ----- pointer: drag from dot to dot, or tap a gap to cycle -----
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dot: [number, number] | null; tap: number | null; moved: boolean; base: Snap; cur: Snap } | null>(null)
  const VW = viewW(w), VH = h * S + 2 * P
  const toGrid = (ev: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const vx = ((ev.clientX - r.left) / r.width) * VW, vy = ((ev.clientY - r.top) / r.height) * VH
    if (show.current) show.current.finger = { x: vx, y: vy }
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
    const [gr, gc] = toGrid(ev)
    setKeys(null)
    if (solved) { if (scooped) tapCell(Math.floor(gr), Math.floor(gc)); else show.current?.hurry(); return }
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const dr = Math.round(gr), dc = Math.round(gc)
    const onDot = inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3
    drag.current = { dot: onDot ? [dr, dc] : null, tap: onDot ? null : nearestEdge(gr, gc), moved: false, base: prev.current, cur: prev.current }
  }
  function move(ev: RPointerEvent) {
    const dg = drag.current, [gr, gc] = toGrid(ev)
    if (!dg) return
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
    lay(next)
    if (prev.current.info.solved) drag.current = null
    setHint(x => (x && x.level < 3 && open(x.step, next.marks) ? x : null))
  }
  function up(ev: RPointerEvent) {
    const dg = drag.current
    drag.current = null
    if (ev.pointerType !== 'mouse') away()
    if (!dg || dg.moved || dg.tap === null) return
    const e = dg.tap, cur = marks[e]
    const next = copy(prev.current)
    const [a] = edgeEnds(w, h, e)
    put(next, e, cur === UNKNOWN ? LINE : cur === LINE ? CROSS : UNKNOWN, a[0] * (w + 1) + a[1])
    commit(next)
  }
  const away = () => { if (show.current) show.current.finger = null }
  function undo() {
    if (!hist.length || solved) return
    setHist(hs => hs.slice(0, -1)); lay(hist[hist.length - 1])
  }
  function clear() {
    if (solved || !marks.some(v => v !== UNKNOWN)) return
    commit(blank())
  }

  // ----- keyboard: a finger that walks from gumdrop to gumdrop -----
  const [keys, setKeys] = useState<Keys | null>(null)
  const [said, setSaid] = useState('')
  useEffect(() => { if (show.current) show.current.cursor = keys && { dot: keys.r * (w + 1) + keys.c, holds: keys.hand === 'rope', cross: keys.hand === 'cross' } })
  const where = (r: number, c: number) => `Row ${r + 1}, column ${c + 1}`
  function key(ev: RKeyboardEvent) {
    if (solved || ev.metaKey || ev.ctrlKey || ev.altKey) return
    const at = keys ?? { r: 0, c: 0, hand: null }, k = ev.key.toLowerCase()
    const way = { arrowup: [-1, 0], arrowdown: [1, 0], arrowleft: [0, -1], arrowright: [0, 1] }[k]
    if (way) {
      ev.preventDefault()
      const r = at.r + way[0], c = at.c + way[1]
      if (!inDots(r, c)) { setSaid('The edge of the board.'); return }
      if (!at.hand) { setKeys({ ...at, r, c }); setSaid(`${where(r, c)}.`); return }
      const e = r === at.r ? hEdge(w, r, Math.min(c, at.c)) : vEdge(w, h, Math.min(r, at.r), c), was = prev.current.marks[e], next = copy(prev.current)
      const v = at.hand === 'rope' ? (was === LINE ? UNKNOWN : LINE) : was === CROSS ? UNKNOWN : CROSS
      put(next, e, v, at.r * (w + 1) + at.c); commit(next)
      // A ✕ is marked from where you stand. The rope comes along.
      if (at.hand === 'rope') setKeys({ ...at, r, c }); else setKeys({ ...at, hand: null })
      setSaid(`${v === LINE ? 'Rope to' : v === CROSS ? '✕ towards' : 'Cleared to'} ${where(r, c).toLowerCase()}.`)
    } else if (k === ' ' || k === 'enter') { ev.preventDefault(); const hand = at.hand === 'rope' ? null : 'rope'; setKeys({ ...at, hand }); setSaid(hand ? 'Rope in hand.' : 'Let go of the rope.') }
    else if (k === 'x') { const hand = at.hand === 'cross' ? null : 'cross'; setKeys({ ...at, hand }); setSaid(hand ? 'Press an arrow to mark that side ✕.' : 'No ✕.') }
    else if (k === 'z' || k === 'backspace') { ev.preventDefault(); undo(); setSaid('Undone.') }
    else if (k === 'escape' && at.hand) setKeys({ ...at, hand: null })
  }

  function tapCell(r: number, c: number) {
    if (r < 0 || r >= h || c < 0 || c >= w) return
    show.current?.tap(r, c)
    sfx.loopPop()
    const n = crossings(w, h, marks, r, c).length
    setRay(x => ({ r, c, n: (x?.n ?? 0) + 1 }))
    for (let i = 0; i < n; i++) later(() => sfx.loopHop(i), 250 + i * 220)
    later(() => sfx.loopVerdict(n % 2 === 1), 300 + n * 220)
  }

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="One sweet loop!"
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

      <div className="relative mx-auto w-full max-w-[max(260px,min(440px,52svh))]">
        <AnimatePresence>{streak >= 2 && !solved && <motion.span key={streak} className="absolute -top-4 right-0 z-10 rounded-full px-2.5 py-0.5 font-display text-sm font-bold"
          style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 3px 0 ${PALETTE.mint[1]}` }}
          initial={reduce ? false : { scale: 0, rotate: -15, y: 8 }} animate={{ scale: reduce ? 1 : [0, 1.4, 1], rotate: 0, y: 0 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.35 }}>
          {streak} sweets in a row
        </motion.span>}</AnimatePresence>
        <Tray dark={dark}>
          <div ref={box} tabIndex={0} role="application" aria-label={`Loop board, ${w} by ${h}. ${happy} of ${total} sweets happy.`} aria-describedby="loop-keys"
            className="relative w-full touch-none select-none rounded-[20px]" style={{ aspectRatio: `${VW} / ${VH}`, cursor: solved ? 'pointer' : undefined }}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; away() }} onPointerLeave={ev => { if (ev.pointerType === 'mouse') away() }}
            onKeyDown={key} onFocus={ev => { if (!solved && ev.currentTarget.matches(':focus-visible')) setKeys(k => k ?? { r: 0, c: 0, hand: null }) }} onBlur={() => setKeys(null)}>
            {/* under the canvas: the ring round what a hint means */}
            <svg viewBox={`0 0 ${VW} ${VH}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
              {[...glowCells].map(i => { const [x, y] = mid(Math.floor(i / w), i % w); return <HintRing key={`c${i}`} x={x} y={y - 1.5} /> })}
              {[...glowDots].map(i => { const [x, y] = xy(Math.floor(i / (w + 1)), i % (w + 1)); return <HintRing key={`d${i}`} x={x} y={y} r={13} /> })}
            </svg>
            <LoopCanvas cv={cv} w={w} h={h} />
            {/* over it: gaps a hint points at, Yum!, and the ray after a solve */}
            <svg viewBox={`0 0 ${VW} ${VH}`} className="pointer-events-none absolute inset-0 z-20 size-full" aria-hidden>
              {gaps.map(g => <HintGap key={`g${g.e}`} {...edgeXY(w, h, g.e)} mark={g.mark} />)}
              <AnimatePresence>
                {yums.map(y => { const [x, yy] = mid(Math.floor(y.cell / w), y.cell % w); return <YumWord key={y.id} x={x} y={yy - S / 2 + 6} word={y.word} /> })}
              </AnimatePresence>
              <AnimatePresence>{ray && <Ray key={`ray${ray.n}`} r={ray.r} c={ray.c} w={w} h={h} marks={marks} />}</AnimatePresence>
            </svg>
          </div>
        </Tray>
        <p id="loop-keys" className={keys ? 'mt-3 text-center text-sm font-semibold text-muted' : 'sr-only'}>Arrows move from gumdrop to gumdrop. Space takes the rope along, and again lets go. X, then an arrow, marks a ✕. Z undoes.</p>
        <span className="sr-only" aria-live="polite">{said}</span>
      </div>

      <AnimatePresence>
        {scooped && (
          <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}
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
        // It holds its place from the start, so nothing jumps while the scoop plays.
        <motion.div inert={!scooped} initial={{ opacity: 0, y: 20 }} animate={scooped ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }} transition={{ delay: reduce || !scooped ? 0 : 0.3, type: 'spring', stiffness: 400, damping: 26 }}>
          <Card className="mt-3 text-center">
            <p className="font-display text-2xl font-bold text-ink">One loop, every sweet happy!</p>
            <div className="my-2 flex justify-center gap-1">{[0, 1, 2].map(s => (
              <motion.span key={s} initial={reduce ? false : { scale: 0, rotate: -30 }} animate={scooped || reduce ? { scale: 1, rotate: 0 } : { scale: 0, rotate: -30 }} transition={{ delay: reduce ? 0 : 0.5 + s * 0.15, type: 'spring', stiffness: 500, damping: 14 }}>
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

