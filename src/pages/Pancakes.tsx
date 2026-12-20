import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { flip, gapListFor, generate, generateOrder, levelKey, LEVELS, matches, ORDERS, ORDERS_KEY, RULES, settledFor, solveFor, starsFor, xpForBoard, xpForOrder, type Level } from '../lib/pancakes'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pancakes, the "Tap" design with the Cascade flip: press a pancake to lift it
 * and everything above it, slide to change, let go to flip. The flipped
 * pancakes hop over one at a time, each turning over once, a note higher each. A new flip never waits for the last one to finish.
 * A sorted stack gets syrup and butter. The logic, par and the gap count live
 * in src/lib/pancakes.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:pancakes:level'
/** The level bar: the three sorting levels, then Orders, where a customer's ticket sets the goal. */
const PICKS = [...LEVELS, 'Orders'] as const
type Pick = (typeof PICKS)[number]
/** What the page plays: a stack, its par and gaps, and the order it must end in (smallest on top unless a ticket says otherwise). */
interface Stack { stack: readonly number[]; par: number; gaps: number; ticket?: readonly number[] }
const dealFor = (l: Pick, avoid?: readonly number[]): Stack => (l === 'Orders' ? generateOrder(Math.random, avoid) : generate(l, Math.random, avoid))
/** Cascade timing: each pancake starts this long after the one above it, and takes HOP ms. */
const STEP = 55, HOP = 340
/** Symmetric top to bottom, so a pancake looks the same turned over. */
const BATTER = 'linear-gradient(to bottom,#c9822f 0,#e0a148 16%,#f9d27e 30%,#fbe0a0 50%,#f9d27e 70%,#e0a148 84%,#c9822f 100%)'

export default function Pancakes() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Pick>(LEVEL_KEY, 'Learn', PICKS)
    return { level: l, board: dealFor(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Pick, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: dealFor(l, e.board.stack), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = level === 'Orders' ? ORDERS : RULES[level]

  return (
    <Game key={round} board={board} level={level} table={n} kicker={`${level.toUpperCase()} · ${level === 'Orders' ? 'TABLE' : 'STACK'} ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('pancakes'); setRound(x => x + 1) }}
      picker={<LevelBar levels={PICKS} level={level} onLevel={l => deal(l, true)} newLabel={level === 'Orders' ? 'New order' : 'New stack'} onNew={() => { markTried('pancakes'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.n} pancakes · par {parRange(r.par)}</span>} />} />
  )
}

function Game({ board, level, table, kicker, onNext, onRestart, picker }: { board: Stack; level: Pick; table: number; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const reduce = useReducedMotion()
  // The order the stack must end in: the customer's ticket, or smallest on top.
  const goal = useMemo(() => board.ticket ?? board.stack.map((_, i) => i + 1), [board])
  const order = !!board.ticket
  useEffect(() => { if (order) sfx.ticketIn() }, [order])
  const [stack, setStack] = useState<number[]>(() => [...board.stack])
  const [hist, setHist] = useState<number[]>([])
  const [lift, setLiftNow] = useState<number | null>(null)
  // Right after a flip the lift drops at once (no easing), so it can't drag against the hop; previews ease again after that.
  const [snap, setSnap] = useState(false)
  const setLift = (k: number | null) => { if (k != null) setSnap(false); setLiftNow(k) }
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [sorted, setSorted] = useState(false)
  const [served, setServed] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const flips = hist.length, n = stack.length

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(flips > 0 && !celebrate)

  // The cascade: before a flip, note where each pancake is on screen; after the stack re-renders, each one hops from there.
  // A new flip never waits: it settles any hop still running and starts at once, so quick taps all count.
  const els = useRef(new Map<number, HTMLDivElement>())
  const box = useRef<HTMLDivElement>(null)
  const pending = useRef<null | { k: number; moved: number[]; was: Map<number, number> }>(null)
  const running = useRef<Animation[]>([])
  const settle = () => { running.current.forEach(a => a.cancel()); running.current = [] }
  useEffect(() => settle, [])
  const play = (el: HTMLElement | undefined, frames: Keyframe[], opts: KeyframeAnimationOptions) => {
    const a = el?.animate?.(frames, opts)
    if (a) running.current.push(a)
    return a
  }
  useLayoutEffect(() => {
    const p = pending.current
    pending.current = null
    if (!p) return
    const { k, moved, was } = p
    if (reduce) { sfx.flop(); return }
    moved.forEach((v, i) => {
      const el = els.current.get(v)
      if (!el) return
      // From where it was drawn (lifted, mid-hop or at rest) to its new place, turning over once on the way.
      const dy = (was.get(v) ?? el.offsetTop) - el.offsetTop, hop = 12 + (k - i) * 3
      const a = play(el, [
        { transform: `translateY(${dy}px) rotateX(0deg)` },
        { transform: `translateY(${dy / 2 - hop}px) rotateX(90deg)`, offset: 0.5 },
        { transform: 'translateY(0) rotateX(180deg)' },
      ], { duration: HOP, delay: i * STEP, easing: 'cubic-bezier(.33,.66,.4,1)', fill: 'backwards' })
      if (!a) return
      a.onfinish = () => {
        sfx.plink(i)
        play(el, [{ transform: 'scale(1.03,.93)' }, { transform: 'none' }], { duration: 140, easing: 'ease-out' })
        if (i !== k) return
        // The last one has landed: the stack below gives a small wobble and settles.
        sfx.flop(); buzz(15)
        stack.forEach((w, j) => {
          if (j <= k) return
          const r = 1 / (j - k), sgn = (j - k) % 2 ? 1 : -1
          play(els.current.get(w), [{ transform: 'none' }, { transform: `rotate(${sgn * r}deg)` }, { transform: 'none' }], { duration: 240, delay: (j - k) * 30, easing: 'ease-out' })
        })
      }
    })
  }, [stack])

  /** How long the cascade for a flip at k takes, so the end waits for the last pancake to land. */
  const cascadeMs = (k: number) => (reduce ? 0 : k * STEP + HOP + 60)

  function doFlip(k: number, undoing = false) {
    if (sorted) return
    setSnap(true); setLiftNow(null)
    if (k < 1) { sfx.bump(); buzz(30); react('oops'); setMsg('Flipping only the top pancake changes nothing. Slide lower.'); return }
    started.current ??= performance.now()
    // Where each pancake is drawn right now, relative to the stack, then stop any hop still running.
    const top0 = box.current?.getBoundingClientRect().top ?? 0, was = new Map<number, number>()
    els.current.forEach((el, v) => was.set(v, el.getBoundingClientRect().top - top0))
    settle()
    pending.current = { k, moved: stack.slice(0, k + 1), was }
    const next = flip(stack, k), closed = gapListFor(next, goal).length < gapListFor(stack, goal).length
    setStack(next); setMsg('')
    const nextFlips = undoing ? flips - 1 : flips + 1
    setHist(h => (undoing ? h.slice(0, -1) : [...h, k]))
    if (hint >= 1 && closed) later(() => sfx.brim(), cascadeMs(k))
    if (!undoing && matches(next, goal)) {
      setSorted(true)
      const stars = starsFor(nextFlips, board.par, hint >= 2)
      later(() => {
        setServed(true); react('party')
        if (order) { sfx.orderUp(); buzz(40) }
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('pancakes', { correct: 1, attempted: 1, durationMs: ms, score: nextFlips, xp: level === 'Orders' ? xpForOrder(stars) : xpForBoard(level as Level, stars), tag: level === 'Orders' ? ORDERS_KEY : levelKey(level as Level), stars, helped: hint >= 2, par: nextFlips <= board.par && hint < 2 })
        setWon({ reward, stars })
      }, cascadeMs(k))
      later(() => setCelebrate(true), cascadeMs(k) + (reduce ? 600 : 1900))
    } else if (!undoing && nextFlips === board.par) setMsg("That's par used up, and it isn't sorted yet. Undo, or finish it for fewer stars.")
  }

  const undo = () => {
    if (sorted || !hist.length) return
    sfx.tap(); doFlip(hist[hist.length - 1], true)
  }

  const nextHint = () => {
    if (sorted || !flips) return
    markTried('pancakes')
    if (hint === 0) { setHint(1); react('aha'); setMsg(order ? "Look for gaps (✕): two neighbours that aren't next to each other on the ticket. A flip only changes the pair at the spatula, so it closes at most one gap." : "Look for gaps (✕): two neighbours that aren't next in size. A flip only changes the pair at the spatula, so it closes at most one gap."); return }
    setHint(2); setMsg('Pi says: flip at the ringed pancake.')
  }
  const hintAt = useMemo(() => (hint >= 2 && !sorted ? solveFor(stack, goal)[0] ?? null : null), [hint, sorted, stack, goal])
  const gapSet = useMemo(() => new Set(hint >= 1 && !sorted ? gapListFor(stack, goal) : []), [hint, sorted, stack, goal])
  // On a ticket, the pancakes from the plate up that already match it get a tick, on the ticket and on the stack.
  const settled = order ? settledFor(stack, goal) : 0

  // A press on a pancake lifts it and everything above; sliding changes which; letting go flips, off the stack cancels.
  const held = useRef(false)
  // The spatula sits just under the lifted pancake.
  const shown = sorted ? null : lift
  const [spatTop, setSpatTop] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = shown != null && shown > 0 ? els.current.get(stack[shown]) : undefined
    setSpatTop(el ? el.offsetTop + el.offsetHeight + 1 : null)
  }, [shown, stack])

  // Keyboard: ↑ ↓ move the spatula, Enter or space flips there, Z undoes.
  const sel = useRef(1)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); sel.current = Math.min(n - 1, Math.max(1, sel.current + (e.key === 'ArrowDown' ? 1 : -1))); setLift(sel.current) }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); doFlip(lift ?? sel.current) }
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={order ? 'Order up!' : 'Breakfast is served!'}
      sub={flips <= board.par ? 'Right on par' : `Par is ${board.par}. Can you match it?`}
      onAgain={onNext} againLabel="Next stack"
      tiles={<>
        <PopTile label="FLIPS" tone="sun">{flips}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      <Floor board={board} order={order} />
    </Celebrate>
  )

  const at = (x: number, y: number) => {
    const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest?.('[data-i]') as HTMLElement | null
    return el ? +el.dataset.i! : null
  }
  const ph = n <= 5 ? 46 : n <= 7 ? 42 : 38

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pancakes" sub={order ? "Make the stack match the customer's ticket. Each flip turns over a pancake and every pancake above it." : 'Sort the stack, smallest on top. Each flip turns over a pancake and every pancake above it.'} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Flips <b className="num font-display text-lg text-ink">{flips}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{board.par}</b></span>
        <button type="button" aria-label="Restart this stack" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      {order && <Ticket ticket={goal} settled={settled} table={table} served={served} />}
      <div className="mt-3 flex justify-center py-3 select-none" style={{ touchAction: 'none' }}>
        <div ref={box} className="relative flex w-full max-w-[400px] flex-col items-center" style={{ perspective: 700 }}
          role="group" aria-label={`Stack of ${n} pancakes, from the top: ${stack.join(', ')}`}
          onPointerDown={e => {
            if (sorted) return
            const k = at(e.clientX, e.clientY); if (k == null) return
            held.current = true; e.currentTarget.setPointerCapture(e.pointerId); setLift(k)
          }}
          onPointerMove={e => {
            if (sorted) return
            if (held.current || e.pointerType === 'mouse') setLift(at(e.clientX, e.clientY))
          }}
          onPointerUp={e => {
            if (!held.current) return
            held.current = false
            const k = at(e.clientX, e.clientY)
            if (k == null) setLift(null); else doFlip(k)
          }}
          onPointerCancel={() => { held.current = false; setLift(null) }}
          onPointerLeave={e => { if (!held.current && e.pointerType === 'mouse') setLift(null) }}>
          {stack.map((v, i) => {
            const up = shown != null && shown > 0 && i <= shown
            return (
              <div key={v} ref={el => { if (el) els.current.set(v, el); else els.current.delete(v) }} data-i={i}
                className={`relative my-[3px] flex items-center justify-center rounded-full font-display text-lg font-bold text-[#5c3d00] ${i === 0 ? 'cursor-default' : 'cursor-pointer'} ${hintAt === i ? 'outline-4 outline-offset-3 outline-violet' : ''}`}
                style={{ width: `${34 + (66 * v) / n}%`, height: ph, background: BATTER, boxShadow: '0 2px 0 rgba(120,70,10,.25)', translate: up ? '0 -8px' : '0 0', filter: up ? 'brightness(1.07)' : undefined, willChange: 'transform', transition: snap ? 'none' : 'translate .15s, filter .15s' }}>
                {v}
                {order && i >= n - settled && <motion.span aria-hidden initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                  className="absolute -left-7 grid size-5 place-items-center rounded-full bg-mint text-xs font-extrabold text-deep">✓</motion.span>}
                {gapSet.has(i) && i < n - 1 && <span aria-hidden className="absolute -bottom-2.5 left-[calc(100%+6px)] font-extrabold text-coral">✕</span>}
                {served && i === 0 && <Syrup reduce={!!reduce} />}
              </div>
            )
          })}
          <div className="relative mt-1 h-4 w-full rounded-full bg-card shadow-[0_5px_0_var(--color-side)]">
            {gapSet.has(n - 1) && <span aria-hidden className="absolute -right-6 -top-3 font-extrabold text-coral">✕</span>}
          </div>
          {spatTop != null && <motion.div aria-hidden initial={reduce ? false : { x: '40%', opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 0.14 }}
            className="pointer-events-none absolute -left-[6%] -right-[6%] h-2 rounded-full transition-[top] duration-100 bg-violet shadow-[0_2px_0_#4a2fc4]" style={{ top: spatTop }} />}
        </div>
      </div>
      {gapSet.size > 0 && <p className="text-center text-sm font-bold text-coral">{gapSet.size} gap{gapSet.size > 1 ? 's' : ''} (✕): at least {gapSet.size} more flip{gapSet.size > 1 ? 's' : ''}.</p>}

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (sorted ? (order ? 'Order up! Just how they wanted it.' : 'Sorted! Breakfast is served.') : flips === 0 ? (order ? 'Make it look like the ticket. Press a pancake to lift it and everything above it, slide to change, let go to flip.' : 'Press a pancake to lift it and everything above it, slide to change, let go to flip.') : order ? 'Match the ticket, top to bottom. Ticks show what already matches, from the plate up.' : 'Smallest on top, biggest at the bottom.')}
        </p>
      </div>

      <AnimatePresence>
        {!sorted && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!flips} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!flips || hint >= 2} onClick={nextHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{!flips ? 'Hints after 1 flip' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
          </Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="pancakes">
        <p className="mt-2 font-semibold leading-relaxed text-body">Look at each pancake and the one under it (the plate counts as one bigger than the biggest pancake). When their sizes aren't next to each other, that's a gap. A sorted stack has no gaps.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A flip keeps every pair inside the flipped part (just turned round) and every pair below it. The only pair it changes is the one at the spatula. So one flip closes at most one gap, and a stack with 5 gaps needs at least 5 flips. Good flips close a gap: slide the spatula under the pancake that sits next in size to the one on top.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On an order ticket, swap "next in size" for "next on the ticket": number each pancake by its place on the ticket and it's the same puzzle, with the same floor.</p>
      </Strategy>
    </div>
  )
}

/** Syrup runs down the top pancake, then a pat of butter drops on. */
function Syrup({ reduce }: { reduce: boolean }) {
  const drips: [number, number][] = [[12, 22], [38, 34], [64, 18], [86, 28]]
  const t = (delay: number) => (reduce ? { duration: 0 } : { delay, duration: 0.6 })
  return (
    <span aria-hidden className="pointer-events-none absolute inset-x-[8%] -top-1 h-3">
      <motion.span initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 0.92 }} transition={t(0)} className="absolute inset-0 origin-top rounded-[10px] bg-[#8a3d12]" />
      {drips.map(([x, h], i) => (
        <motion.span key={x} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={t(0.3 + i * 0.12)} className="absolute top-1.5 w-[9px] origin-top rounded-b-lg bg-[#8a3d12]" style={{ left: `${x}%`, height: h }} />
      ))}
      <motion.span initial={reduce ? false : { y: -160, rotate: -20 }} animate={{ y: [-160, 0, -14, 0], rotate: [-20, 0, 4, 0] }} transition={reduce ? { duration: 0 } : { delay: 0.45, duration: 0.7, times: [0, 0.6, 0.78, 1] }}
        onAnimationComplete={() => { if (!reduce) sfx.flop() }}
        className="absolute -top-5 left-1/2 -ml-[15px] h-[18px] w-[30px] rounded-md bg-[#ffe680] shadow-[inset_0_-4px_0_#f2c94c]" />
    </span>
  )
}

/** The end-screen card that says why par can't be beaten: the gap count is a floor. */
function Floor({ board, order }: { board: Stack; order: boolean }) {
  const g = board.gaps
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Why {g} is a floor</h2>
      <p className="mt-1 font-semibold leading-relaxed text-body">
        This stack started with <b>{g}</b> gap{g === 1 ? '' : 's'}, {order ? "spots where neighbours aren't next to each other on the ticket (the plate counts as the place under its bottom pancake)" : "spots where neighbours aren't next in size (the plate counts as the biggest)"}. A flip only changes the pair at the spatula, so it closes at most one gap.{' '}
        {board.par > g ? `Here par is ${board.par}: sometimes no flip can close a gap, and you have to spend one setting up.` : 'Here par equals the gaps: every perfect flip closes one.'}
      </p>
    </Card>
  )
}

/** The customer's ticket, pinned above the stack: a little picture of the stack they want, top first, ticking off from the plate up. */
function Ticket({ ticket, settled, table, served }: { ticket: readonly number[]; settled: number; table: number; served: boolean }) {
  const reduce = useReducedMotion(), n = ticket.length
  return (
    <motion.div role="img" aria-label={`Order for table ${table}, top to bottom: ${ticket.join(', ')}`}
      initial={reduce ? false : { y: -40, rotate: -6, opacity: 0 }} animate={{ y: 0, rotate: served ? 2 : -2, opacity: 1, scale: served ? 1.04 : 1 }} transition={{ type: 'spring', stiffness: 380, damping: 20 }}
      className="relative mx-auto mt-4 w-[190px] rounded-xl bg-white px-3 pb-3 pt-4 text-[#3b2a10] shadow-[0_4px_0_rgba(0,0,0,.15)]">
      <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-10 -translate-x-1/2 rounded-sm bg-lilac shadow-[0_2px_0_#9a85e6]" />
      <div className="flex items-baseline justify-between font-display font-bold"><span className="text-sm">TABLE {table}</span><span className="text-xs opacity-60">top ↓</span></div>
      <div className="mt-1.5 flex flex-col items-center gap-[2px]">
        {ticket.map((v, i) => (
          <div key={v} className="relative flex w-full justify-center">
            <div className="flex items-center justify-center rounded-full font-display text-[11px] font-bold leading-none text-[#5c3d00]" style={{ width: `${34 + (66 * v) / n}%`, height: 14, background: BATTER }}>{v}</div>
            {i >= n - settled && <motion.span aria-hidden initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} className="absolute right-0 text-xs font-extrabold text-[#138a66]">✓</motion.span>}
          </div>
        ))}
        <div className="mt-0.5 h-1.5 w-full rounded-full bg-[#e8dcc8]" />
      </div>
      {served && <motion.span aria-hidden initial={reduce ? false : { scale: 2.4, opacity: 0, rotate: -24 }} animate={{ scale: 1, opacity: 1, rotate: -12 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}
        className="absolute left-1/2 top-1/2 -ml-[62px] -mt-4 w-[124px] rounded-lg border-4 border-mint bg-white/85 py-0.5 text-center font-display text-lg font-bold tracking-wide text-[#138a66]">ORDER UP!</motion.span>}
    </motion.div>
  )
}
