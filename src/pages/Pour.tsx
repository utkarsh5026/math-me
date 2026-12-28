import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { amounts, bestKey, capsOf, describe, gcdOf, generate, hasTarget, into, lastPour, LEVELS, pairReasons, RULES, solve, starsFor, step, targetOf, xpForBoard, type Board, type LastPour, type Level, type Move } from '../lib/pour'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { Jug, Station } from '../components/PourPieces'
import PourHowTo from '../components/PourHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import PourCafe from '../components/PourCafe'
import PourGolf from '../components/PourGolf'

/**
 * Pour, direction A ("tap to pour"): tap a jug to lift it, then tap where its
 * water goes: the tap above, the sink below, or another jug. Trio plays the
 * same way with three jugs. The logic, par and hints live in src/lib/pour.ts.
 * The Café level, a shift of customers, is src/components/PourCafe.tsx, and
 * Golf, today's nine-hole course, is src/components/PourGolf.tsx.
 */

type End = null | 'won' | 'cant'
const JUG_HEIGHT = 200
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:pour:level'

/**
 * Pour's levels, then the Café (src/components/PourCafe.tsx), a whole shift of
 * customers with the same two jugs, and Golf (src/components/PourGolf.tsx),
 * today's course of nine boards scored against par.
 */
type Pick = Level | 'Café' | 'Golf'
type Extra = Exclude<Pick, Level>
const PICKS: readonly Pick[] = [...LEVELS, 'Café', 'Golf']
const isLevel = (p: Pick): p is Level => p !== 'Café' && p !== 'Golf'

export default function Pour() {
  const shared = useShared('pour')
  /** The Café or Golf when one of them is open, else null for an ordinary level. */
  const [extra, setExtra] = useState<Extra | null>(() => { if (shared) return null; const p = loadPref<Pick>(LEVEL_KEY, 'Learn', PICKS); return isLevel(p) ? null : p })
  // The level, the board being played and how many boards this run has dealt.
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, board: shared.board, n: 1 }
    const p = loadPref<Pick>(LEVEL_KEY, 'Learn', PICKS), l = isLevel(p) ? p : 'Learn'
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const pick = (p: Pick) => {
    if (!isLevel(p)) { savePref(LEVEL_KEY, p); setExtra(p) }
    else { setExtra(null); deal(p, true) }
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('pour')
  const retry = useRetry(board, () => setRound(x => x + 1))

  if (extra === 'Café') return <PourCafe picks={PICKS} onPick={pick} />
  if (extra === 'Golf') return <PourGolf picks={PICKS} onPick={pick} />
  return <>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onNext={shared?.leave ?? (() => deal(level, false))} onHelp={help.show}
      onRestart={() => { markTried('pour'); setRound(x => x + 1) }} retry={retry}
      picker={shared?.strip ?? <LevelBar levels={PICKS} level={level as Pick} onLevel={pick} className="mb-4" onNew={() => { deal(level, false) }}
        info={<span className="whitespace-nowrap">{level === 'Trio' ? 'Three jugs · ' : ''}Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <PourHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Game({ board, level, kicker, onNext, onRestart, retry, onHelp, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode }) {
  const caps = useMemo(() => capsOf(board), [board]), target = targetOf(board), empty = caps.map(() => 0)
  const shared = useShared('pour')
  const parMoves = useMemo(() => solve(caps, caps.map(() => 0), target)?.length ?? null, [caps, target])
  const unit = JUG_HEIGHT / Math.max(...caps)
  /** Three jugs sit closer together and a little narrower, so they fit a phone. */
  const trio = caps.length === 3

  const [s, setS] = useState<number[]>(empty)
  const [moves, setMoves] = useState(0)
  const [made, setMade] = useState<number[]>([])
  const [sel, setSel] = useState<number | null>(null)
  /** The jug pouring and the jug it pours into, while the pour animates. */
  const [pouring, setPouring] = useState<{ from: number; to: number } | null>(null)
  const [nudge, setNudge] = useState(0)
  /** The jug that just tried a move it can't make winces for a moment; `n` restarts the wince on a repeat. */
  const [oops, setOops] = useState<{ i: number; n: number } | null>(null)
  const [hint, setHint] = useState(0)
  /** Hint 2: the pour that would make the target, kept as it was when asked for. */
  const [ending, setEnding] = useState<LastPour | null>(null)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEndState] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  // Timers and the latest state live in refs, so a delayed action never acts on stale values.
  const live = useRef<number[]>(empty)
  const endRef = useRef<End>(null)
  const movesRef = useRef(0)
  /** Pi made a move, or a wrong "Can't be done": either caps the stars at 2. */
  const cappedRef = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const winces = useRef(0)
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const setEnd = (e: End) => { endRef.current = e; setEndState(e) }
  useImmersive(moves > 0 && !celebrate)

  /** `par`: matched the fewest moves with no help. `proved`: called an impossible board correctly. */
  function finish(stars: number, score: number, how: { par?: boolean; proved?: boolean }) {
    const key = bestKey(board)
    const newBest = setBest(key, stars)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('pour', { paid: shared ? shared.paid : retry.paid, correct: 1, attempted: 1, durationMs: ms, score, xp: xpForBoard(level, stars), tag: key, stars, helped: cappedRef.current, ...how })
    shared?.finish({ stars, ms, ...(how.proved ? { proved: true } : { moves: score }) }, xpForBoard(level, stars))
    setWon({ reward, stars, newBest })
  }

  function act(m: Move): boolean {
    if (endRef.current) return false
    const n = step(caps, live.current, m)
    if (!n) {
      sfx.wrong(); buzz(40)
      const w = ++winces.current
      setOops({ i: m.i, n: w }); later(() => setOops(o => (o?.n === w ? null : o)), 700)
      setMsg(m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.')
      return false
    }
    started.current ??= performance.now()
    live.current = n
    const count = movesRef.current + 1
    movesRef.current = count
    setS(n); setMoves(count); setSel(null); setMsg('')
    setMade(prev => [...new Set([...prev, ...n.filter(v => v > 0)])])
    if (m.k === 'fill') sfx.fill()
    else if (m.k === 'empty') sfx.empty()
    else { const to = into(m); sfx.glug(); sfx.swallow(); setPouring({ from: m.i, to }); later(() => setPouring(null), 450); if (n[to] === caps[to]) sfx.brim() }
    if (hasTarget(n, target)) {
      endRef.current = 'won'
      const stars = starsFor(count, parMoves, cappedRef.current)
      const par = parMoves !== null && count <= parMoves && !cappedRef.current
      later(() => { setEnd('won'); finish(stars, count, { par }) }, 500)
      // Let the jug glow first, like Slide's victory wave. On Trio the bridges reveal plays instead, and the player moves on with "Collect stars".
      if (!trio) later(() => setCelebrate(true), 1400)
    }
    return true
  }

  const tapJug = (i: number) => {
    if (end) return
    if (sel === null) { setSel(i); sfx.tap(); setMsg(`Now tap the tap, the sink or ${trio ? 'another' : 'the other'} jug. Tap it again to put it down.`) }
    else if (sel === i) putDown()
    else act({ k: 'pour', i: sel, j: i })
  }
  /** Put a lifted jug back down: tap it again, tap anywhere that isn't a control, or press Escape. */
  function putDown() { setSel(null); setMsg('') }
  useEffect(() => {
    if (sel === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') putDown() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel])
  const station = (k: 'fill' | 'empty') => {
    if (end) return
    if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.'); return }
    act({ k, i: sel })
  }

  /** Right: the gcd reveal. Wrong: the board carries on with the stars capped, as in every puzzle. */
  const claimCant = () => {
    if (endRef.current || wrongClaim) return
    markTried('pour')
    if (parMoves === null) { setEnd('cant'); sfx.correct(); finish(starsFor(0, null, cappedRef.current), movesRef.current, { proved: true }) }
    else {
      sfx.wrong(); buzz(60); setWrongClaim(true); cappedRef.current = true; setSel(null)
      setMsg(wrongClaimMsg(solve(caps, live.current, target)?.length ?? null, 'move'))
    }
  }
  const piMove = () => {
    const m = solve(caps, live.current, target)?.[0]
    // Asking is what costs, even when Pi has no move to make: that answer gives the board away.
    cappedRef.current = true
    if (!m) { setMsg("No move gets there from here. Maybe it can't be done?"); return }
    act(m); setMsg(`Pi: ${describe(caps, m)}.`)
  }

  /** 1: the amounts made so far. 2: the last pour, to work backwards from. 3 (and again after that): Pi makes a move. */
  const nextHint = () => {
    if (endRef.current || !movesRef.current) return
    markTried('pour')
    if (hint === 0) { setHint(1); setMsg('Look at the amounts you can make. What do they have in common?') }
    else if (hint === 1) { setHint(2); setEnding(lastPour(caps, live.current, target)); setMsg('Work backwards: what would the jugs hold just before the end?') }
    else { setHint(HINT_STEPS); piMove() }
  }
  const g = gcdOf(caps)
  // On a level with impossible boards a number here would say this one can be done, so par waits for the end (as in Glow), a wrong claim or a retry.
  const hidePar = RULES[level].impossible > 0 && !end && !wrongClaim && retry.stars === null

  if (won && celebrate) return (
    <Celebrate perfect={won.stars === 3} reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : `${target} ${target === 1 ? 'litre' : 'litres'}!`}
      sub={end === 'cant' ? `Every amount is a multiple of ${g}, so ${target} never comes up.` : won.newBest ? 'New best for this board' : parMoves !== null && moves > parMoves ? `Par is ${parMoves}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      {...parResult({ moves, par: parMoves, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'move' }, retry)}
      tiles={<>
        <PopTile label="MOVES" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{parMoves ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  return (
    <div className="mx-auto max-w-xl" onClick={e => { if (sel !== null && !(e.target as Element).closest('button, a, input')) putDown() }}>
      <PageTitle title="Pour" sub={`Make the exact amount in ${trio ? 'any' : 'either'} jug.`} action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <Card className="relative">
        <div className="flex items-center justify-between gap-2">
          <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
          <div className="flex items-center gap-4 text-sm font-extrabold text-muted">
            <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{hidePar ? '?' : parMoves ?? '–'}</b></span>
            <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <Station kind="faucet" active={sel !== null} nudge={nudge} onClick={() => station('fill')} />
          <div className={`flex items-end justify-center ${trio ? 'gap-3' : 'gap-8'}`} style={{ minHeight: JUG_HEIGHT + 30 }}>
            {caps.map((_, i) => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i}
                aria-label={`${caps[i]} litre jug holding ${s[i]} litres${sel === i ? ', picked up' : ''}`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={caps[i]} amount={s[i]} unit={unit} width={trio ? 72 : 84} lifted={sel === i} tilt={pouring?.from === i ? (pouring.to > i ? 24 : -24) : 0}
                  glow={end === 'won' && (trio || s[i] === target)} pulse={false} look={i === 0 ? 1 : i === caps.length - 1 ? -1 : 0}
                  flow={pouring?.from === i ? 'out' : pouring?.to === i ? 'in' : null} oops={oops?.i === i}
                  end={end === 'won' ? (s[i] === target ? 'won' : 'cheer') : null} />
                <span className="mt-1.5 text-center">
                  <span className="num block font-display text-2xl font-bold leading-none">{s[i]} L</span>
                  <span className="block text-sm font-bold text-muted">holds {caps[i]}</span>
                </span>
              </button>
            ))}
          </div>
          {trio && end === 'won' && <Bridges caps={caps} target={target} />}
          {!(trio && end === 'won') && <Station kind="sink" active={sel !== null} nudge={nudge} onClick={() => station('empty')} />}
        </div>

        <p className="mt-3 min-h-6 text-center font-bold text-muted" aria-live="polite">{msg || (moves === 0 ? 'Tap a jug to pick it up.' : '')}</p>

        {trio && end === 'won' && won && <Btn tone="mint" onClick={() => setCelebrate(true)} className="mt-3 w-full">Collect stars</Btn>}

        {!end && <div className="mt-3 grid gap-3">
          {hint >= 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-sm font-bold text-muted">Made so far:</span>
              {made.length ? [...made].sort((a, b) => a - b).map(v => <span key={v} className="num rounded-full border-2 border-line bg-soft px-2.5 text-sm font-bold">{v} L</span>) : <span className="text-sm font-bold text-muted">nothing yet</span>}
            </div>
          )}
          {ending && (
            <p className="rounded-2xl bg-soft px-3 py-2 text-center text-[15px] font-bold">
              With {ending.from} L in the {caps[ending.i]} L jug and {ending.to} L in the {caps[ending.j]} L jug, one pour would leave {target} L. Can you get there?
            </p>
          )}
          <div className="flex gap-3">
            <HintBtn className="min-w-0 flex-1" step={hint} ready={moves > 0} unit="move" onHint={nextHint} again="Hold: Pi moves (max 2 stars)" />
            <CantBtn className="min-w-0 flex-1" disabled={wrongClaim} onClick={claimCant} />
          </div>
        </div>}

        <AnimatePresence>
          {end === 'cant' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-3xl p-5 text-center" style={{ background: 'color-mix(in srgb, var(--color-card) 94%, transparent)' }}>
              <motion.div initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="flex flex-col items-center">
                <Mascot mood="aha" size={76} />
                <h2 className="mt-1 font-display text-2xl font-bold">Right, it can't be done</h2>
                <p className="mb-3 max-w-[30ch] font-semibold text-muted">{trio ? 'All three jugs' : 'Both jugs'} come in {g}-litre steps, so every pour does too. Here is every amount you could ever make:</p>
                <Ladder caps={caps} target={target} />
                <Btn onClick={() => setCelebrate(true)} className="mt-4 min-w-48">Collect stars</Btn>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      <Strategy mode="pour">
        <p className="mt-2 font-semibold leading-relaxed text-body">Only three things ever happen: a jug becomes full, a jug becomes empty, or water moves until one of those is true. So pick one direction (keep filling the small jug and pouring it into the big one, emptying the big one when it's full) and watch which amounts appear.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every amount you can make is a multiple of the largest number that divides both jugs. With 6 and 10 litres that's 2, so 5 can never appear. When you spot that, press "Can't be done".</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">With three jugs it's the largest number that divides all three. Careful: two jugs can be stuck where three are not. Pairs of 6, 10 and 15 litres go up in 2s, 3s and 5s, yet together they go up in 1s.</p>
      </Strategy>
    </div>
  )
}

/** Every amount the jugs can ever hold, with the target shown where it would have been. */
function Ladder({ caps, target }: { caps: number[]; target: number }) {
  const rungs = [...new Set([...amounts(...caps), target])].sort((a, b) => a - b)
  return (
    <div className="mx-auto flex w-48 flex-col-reverse gap-1">
      {rungs.map((v, k) => (
        <motion.div key={v} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.15 }}
          className="num flex justify-between rounded-xl px-3 py-0.5 font-display font-semibold"
          style={v === target ? { background: '#ff6b6b26', border: '2px dashed #ff6b6b' } : { background: '#22c49326' }}>
          <span>{v} L</span><span className="text-sm">{v === target ? 'never' : 'yes'}</span>
        </motion.div>
      ))}
    </div>
  )
}

/** Bridges layout: three jugs 72 px wide in buttons with 4 px padding, 12 px apart (the `gap-3` row above). */
const CELL = 72 + 8 + 12

/**
 * After a Trio solve, on the board itself: why it took all three jugs. An arc
 * draws under each pair of jugs with the reason that pair was stuck on its own
 * ("only 2s": its gcd; "14 won't fit": too small), one after another, then the
 * badge for all three lands with the trio chord. About 1.4 s in all; with
 * reduced motion the arcs and labels simply appear.
 */
function Bridges({ caps, target }: { caps: number[]; target: number }) {
  const rows = pairReasons(caps, target)
  const order: [number, number][] = [[0, 1], [1, 2], [0, 2]]
  const x = (i: number) => i * CELL + (CELL - 12) / 2, top = 8
  const depth = (i: number, j: number) => (j - i === 2 ? 70 : 26)
  const land = 0.3 + order.length * 0.35
  useEffect(() => { const t = setTimeout(() => sfx.trio(), land * 1000); return () => clearTimeout(t) }, [land])
  return (
    <div className="relative mx-auto" style={{ width: CELL * 3 - 12, height: 136 }} aria-live="polite">
      <svg className="absolute inset-0 overflow-visible" width="100%" height="136" aria-hidden>
        {order.map(([i, j], k) => (
          <motion.path key={k} d={`M ${x(i)} ${top} Q ${(x(i) + x(j)) / 2} ${top + depth(i, j) * 2} ${x(j)} ${top}`} fill="none" stroke="#ff6b6b" strokeWidth={4} strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.3 + k * 0.35, duration: 0.3 }} />
        ))}
      </svg>
      {order.map(([i, j], k) => {
        const r = rows.find(q => q.pair[0] === caps[i] && q.pair[1] === caps[j])!
        return (
          <motion.span key={k} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.5 + k * 0.35, type: 'spring', stiffness: 500, damping: 20 }}
            aria-label={`${caps[i]} and ${caps[j]} litres: ${r.why === 'step' ? `only multiples of ${r.g}` : `${target} won't fit`}`}
            className="num absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 bg-card px-2 text-sm font-bold text-ink"
            style={{ left: (x(i) + x(j)) / 2, top: top + depth(i, j), borderColor: '#ff6b6b' }}>{r.why === 'step' ? `only ${r.g}s` : `${target} won't fit`}</motion.span>
        )
      })}
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: land, type: 'spring', stiffness: 400, damping: 16 }}
        className="num absolute bottom-0 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-mint px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#138a66]">
        All three: steps of {gcdOf(caps)} → {target} L
      </motion.div>
    </div>
  )
}
