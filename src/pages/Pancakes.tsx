import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import PancakesHowTo from '../components/PancakesHowTo'
import { BATTER, restLine } from '../components/PancakesPieces'
import PancakeStage from '../components/PancakeStage'
import type { Aids, PancakeShow, Tell } from '../components/pancakeShow'
import { gapListFor, generate, generateOrder, levelKey, LEVELS, ORDERS, ORDERS_KEY, RULES, settledFor, solveFor, starsFor, topNeighbours, xpForBoard, xpForOrder, type Level } from '../lib/pancakes'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Pancakes: press a pancake to lift it and everything above it, slide to
 * change, let go to flip. The stack is thick and soft and Pi rides on top of
 * it: PancakeStage.tsx runs that show, this page keeps the score. A new flip
 * never waits for the last one to land. The logic, par and the gap count live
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

export default function Pancakes() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Pick>(LEVEL_KEY, 'Learn', PICKS)
    return { level: l, board: dealFor(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  // A stack you have just seen skips its entrance.
  const [quick, setQuick] = useState(false)
  const again = () => { setQuick(true); setRound(x => x + 1) }
  const deal = (l: Pick, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: dealFor(l, e.board.stack), n: fresh ? 1 : e.n + 1 }))
    setQuick(false); setRound(r => r + 1)
  }
  const { level, board, n } = run, r = level === 'Orders' ? ORDERS : RULES[level]
  const help = useHowTo('pancakes')
  const retry = useRetry(board, again)

  return (
    <>
      <Game key={round} board={board} level={level} table={n} kicker={`${level.toUpperCase()} · ${level === 'Orders' ? 'TABLE' : 'STACK'} ${n}`} onNext={() => deal(level, false)} onHelp={help.show}
        onRestart={() => { markTried('pancakes'); again() }} retry={retry} quick={quick} paused={help.open}
        picker={<LevelBar levels={PICKS} level={level} onLevel={l => deal(l, true)} newLabel={level === 'Orders' ? 'New order' : 'New stack'} onNew={() => { markTried('pancakes'); deal(level, false) }}
          info={<span className="whitespace-nowrap">{r.n} pancakes · par {parRange(r.par)}</span>} />} />
      <AnimatePresence>{help.open && <PancakesHowTo onClose={help.close} />}</AnimatePresence>
    </>
  )
}

function Game({ board, level, table, kicker, quick, paused, onNext, onRestart, retry, onHelp, picker }: { board: Stack; level: Pick; table: number; kicker: string; quick: boolean; paused: boolean; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode }) {
  // The order the stack must end in: the customer's ticket, or smallest on top.
  const goal = useMemo(() => board.ticket ?? board.stack.map((_, i) => i + 1), [board])
  const order = !!board.ticket
  useEffect(() => { if (order) sfx.ticketIn() }, [order])
  const show = useRef<PancakeShow | null>(null)
  const [{ stack, flips }, setNow] = useState<{ stack: readonly number[]; flips: number }>(() => ({ stack: board.stack, flips: 0 }))
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [sorted, setSorted] = useState(false)
  const [served, setServed] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const n = stack.length
  const started = useRef<number | null>(null)
  useImmersive(flips > 0 && !celebrate)

  const starsAt = (f: number) => starsFor(f, board.par, gaveMove(hint))
  function finish(f: number) {
    const ms = started.current === null ? 0 : performance.now() - started.current, stars = starsAt(f)
    const reward = completeOther('pancakes', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: f, xp: level === 'Orders' ? xpForOrder(stars) : xpForBoard(level as Level, stars), tag: level === 'Orders' ? ORDERS_KEY : levelKey(level as Level), stars, helped: gaveMove(hint), par: f <= board.par && !gaveMove(hint) })
    setWon({ reward, stars })
  }

  /** A gap closed by the flip in the air: it dings when it lands. */
  const closed = useRef(false)
  /** The show reports each moment as it happens on screen. */
  const tell = (e: Tell) => {
    const s = show.current
    if (!s) return
    if (e.k === 'throw') {
      started.current ??= performance.now()
      closed.current = hint >= 1 && gapListFor(s.stack, goal).length < gapListFor(stack, goal).length
      setNow({ stack: [...s.stack], flips: s.hist.length }); setMsg('')
      // The win counts from the flip itself, so leaving during the show keeps it.
      if (s.state === 'sorted') { setSorted(true); finish(s.hist.length) }
    } else if (e.k === 'slam') { if (closed.current) sfx.brim(); closed.current = false }
    else if (e.k === 'silly') setMsg('Flipping only the top pancake changes nothing. Slide lower.')
    else if (e.k === 'spent') setMsg("That's par used up, and it isn't sorted yet. Undo, or finish it for fewer stars.")
    else if (e.k === 'sorted') { setServed(true); if (order) sfx.orderUp() }
    else if (e.k === 'done') setCelebrate(true)
  }
  const lift = (k: number | null) => show.current?.lift(k)
  const doFlip = (k: number) => { sel.current = Math.max(1, k); show.current?.go(k) }
  const undo = () => { if (show.current?.undo()) sfx.tap() }

  const nextHint = () => {
    if (sorted || !flips || hint >= HINT_STEPS) return
    markTried('pancakes'); show.current?.nod()
    if (hint === 0) { setHint(1); setMsg(order ? "Look for gaps (✕): two neighbours that aren't next to each other on the ticket. A flip only changes the pair at the spatula, so it closes at most one gap." : "Look for gaps (✕): two neighbours that aren't next in size. A flip only changes the pair at the spatula, so it closes at most one gap."); return }
    if (hint === 1) {
      const { at, closes } = topNeighbours(stack, goal)
      setHint(2)
      setMsg(closes ? `Look at the top pancake. ${at.length > 1 ? 'Its neighbours are' : 'Its neighbour is'} ringed with dots: a flip that lands it there can close a gap.`
        : "The top pancake can't close a gap from here, wherever it lands. You need a set-up flip first: which pancake would you like on top?")
      return
    }
    setHint(3); setMsg('Pi says: flip at the ringed pancake.')
  }
  const hintAt = useMemo(() => (gaveMove(hint) && !sorted ? solveFor(stack, goal)[0] ?? null : null), [hint, sorted, stack, goal])
  const gapSet = useMemo(() => new Set(hint >= 1 && !sorted ? gapListFor(stack, goal) : []), [hint, sorted, stack, goal])
  // The second hint: where the top pancake's neighbours are (the plate is position n). Shown only while landing there can close a gap.
  const homes = useMemo(() => { const t = topNeighbours(stack, goal); return new Set(hint === 2 && !sorted && t.closes ? t.at : []) }, [hint, sorted, stack, goal])
  // On a ticket, the pancakes from the plate up that already match it get a tick, on the ticket and on the stack.
  const settled = order ? settledFor(stack, goal) : 0
  const aids = useMemo<Aids>(() => ({ gaps: gapSet, homes, ring: hintAt, settled }), [gapSet, homes, hintAt, settled])

  // Keyboard: ↑ ↓ move the spatula, Enter or space flips there, Z undoes.
  const sel = useRef(1)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); sel.current = Math.min(n - 1, Math.max(1, sel.current + (e.key === 'ArrowDown' ? 1 : -1))); lift(sel.current) }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (served) setCelebrate(true); else doFlip(sel.current) }
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker}
      headline={order ? 'Order up!' : 'Breakfast is served!'}
      sub={flips <= board.par ? 'Right on par' : `Par is ${board.par}. Can you match it?`}
      onAgain={onNext} againLabel="Next stack"
      {...parResult({ moves: flips, par: board.par, stars: won.stars, xp: level === 'Orders' ? xpForOrder(won.stars) : xpForBoard(level, won.stars), unit: 'flip' }, retry, 'Retry this stack')}
      tiles={<>
        <PopTile label="FLIPS" tone="sun">{flips}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      <Floor board={board} order={order} />
    </Celebrate>
  )

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pancakes" sub={order ? "Make the stack match the customer's ticket, in as few flips as you can." : 'Sort the stack, smallest on top, in as few flips as you can.'} action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Flips <b className="num font-display text-lg text-ink">{flips}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{board.par}</b></span>
        <button type="button" aria-label="Restart this stack" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      {order && <Ticket ticket={goal} settled={settled} table={table} served={served} />}
      <div className="mt-3">
        <PancakeStage show={show} start={board.stack} goal={goal} par={board.par} stack={stack} quick={quick} held={paused} aids={aids} stars={starsAt} onTell={tell} onLift={lift} onFlip={doFlip} onDone={() => { if (served) setCelebrate(true) }} />
      </div>
      {gapSet.size > 0 && <p className="mt-3 text-center text-sm font-bold text-coral">{gapSet.size} gap{gapSet.size > 1 ? 's' : ''} (✕): at least {gapSet.size} more flip{gapSet.size > 1 ? 's' : ''}.</p>}

      <p className="mt-4 min-h-12 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
        {msg || (!order ? restLine(sorted, flips) : sorted ? 'Order up! Just how they wanted it.' : flips === 0 ? 'Make it look like the ticket. Press a pancake to lift it and everything above it, slide to change, let go to flip.' : 'Match the ticket, top to bottom. Ticks show what already matches, from the plate up.')}
      </p>

      <AnimatePresence>
        {!sorted && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!flips} onClick={undo}>Undo</Btn>
          <HintBtn step={hint} ready={flips > 0} unit="flip" onHint={nextHint} />
        </motion.div>}
      </AnimatePresence>
      {/* The party never holds anyone up: this, a tap on the stack or Enter goes straight to the results. */}
      {served && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-4">
        <Btn tone="white" depth={5} className="w-full px-3 text-base" onClick={() => setCelebrate(true)}>See my stars</Btn>
      </motion.div>}

      <Strategy mode="pancakes">
        <p className="mt-2 font-semibold leading-relaxed text-body">Look at each pancake and the one under it (the plate counts as one bigger than the biggest pancake). When their sizes aren't next to each other, that's a gap. A sorted stack has no gaps.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A flip keeps every pair inside the flipped part (just turned round) and every pair below it. The only pair it changes is the one at the spatula. So one flip closes at most one gap, and a stack with 5 gaps needs at least 5 flips. Good flips close a gap: slide the spatula under the pancake that sits next in size to the one on top.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On an order ticket, swap "next in size" for "next on the ticket": number each pancake by its place on the ticket and it's the same puzzle, with the same floor.</p>
      </Strategy>
    </div>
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
