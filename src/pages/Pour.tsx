import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HoldBtn, LevelBar } from '../components/PuzzleKit'
import { parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { amounts, bestKey, capsOf, describe, gcdOf, generate, hasTarget, into, LEVELS, pairReasons, RULES, solve, starsFor, step, targetOf, xpForBoard, type Board, type Level, type Move } from '../lib/pour'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pour, direction A ("tap to pour"): tap a jug to lift it, then tap where its
 * water goes: the tap above, the sink below, or another jug. Trio plays the
 * same way with three jugs. The logic, par and hints live in src/lib/pour.ts.
 */

type End = null | 'won' | 'cant'
const WATER = 'linear-gradient(#8fe0ff, #2a9fd6)'
const JUG_HEIGHT = 200
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:pour:level'

export default function Pour() {
  // The level, the board being played and how many boards this run has dealt.
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]

  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('pour'); setRound(x => x + 1) }}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} className="mb-4" onNew={() => { deal(level, false) }}
        info={<span className="whitespace-nowrap">{level === 'Trio' ? 'Three jugs · ' : ''}Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
  )
}

function Game({ board, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const caps = useMemo(() => capsOf(board), [board]), target = targetOf(board), empty = caps.map(() => 0)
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
  const [hint, setHint] = useState(0)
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
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const setEnd = (e: End) => { endRef.current = e; setEndState(e) }
  useImmersive(moves > 0 && !celebrate)

  /** `par`: matched the fewest moves with no help. `proved`: called an impossible board correctly. */
  function finish(stars: number, score: number, how: { par?: boolean; proved?: boolean }) {
    const key = bestKey(board)
    const newBest = setBest(key, stars)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('pour', { correct: 1, attempted: 1, durationMs: ms, score, xp: xpForBoard(level, stars), tag: key, stars, helped: cappedRef.current, ...how })
    setWon({ reward, stars, newBest })
  }

  function act(m: Move): boolean {
    if (endRef.current) return false
    const n = step(caps, live.current, m)
    if (!n) {
      sfx.wrong(); buzz(40)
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
    else { const to = into(m); sfx.glug(); setPouring({ from: m.i, to }); later(() => setPouring(null), 450); if (n[to] === caps[to]) sfx.brim() }
    if (hasTarget(n, target)) {
      endRef.current = 'won'
      const stars = starsFor(count, parMoves, cappedRef.current)
      const par = parMoves !== null && count <= parMoves && !cappedRef.current
      later(() => { setEnd('won'); finish(stars, count, { par }) }, 500)
      later(() => setCelebrate(true), 1400) // let the jug glow first, like Slide's victory wave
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
    if (!m) { setMsg("No move gets there from here. Maybe it can't be done?"); return }
    cappedRef.current = true; act(m); setMsg(`Pi: ${describe(caps, m)}.`)
  }

  const next = hint >= 2 && !end ? solve(caps, s, target)?.[0] ?? null : null
  const pulse = (i: number) => !!next && sel === null && (next.i === i || (next.k === 'pour' && into(next) === i))
  const g = gcdOf(caps)

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : `${target} litres!`}
      sub={end === 'cant' ? `Every amount is a multiple of ${g}, so ${target} never comes up.` : won.newBest ? 'New best for this board' : parMoves !== null && moves > parMoves ? `Par is ${parMoves}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{parMoves ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      {trio && end === 'won' && <TrioWhy caps={caps} target={target} />}
    </Celebrate>
  )

  return (
    <div className="mx-auto max-w-xl" onClick={e => { if (sel !== null && !(e.target as Element).closest('button, a, input')) putDown() }}>
      <PageTitle title="Pour" sub={`Make the exact amount in ${trio ? 'any' : 'either'} jug. Fill from the tap, empty into the sink, or pour one jug into another. Some boards can't be done.`} />
      {picker}
      <Card className="relative">
        <div className="flex items-center justify-between gap-2">
          <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
          <div className="flex items-center gap-4 text-sm font-extrabold text-muted">
            <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{parMoves ?? '?'}</b></span>
            <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          <Station kind="faucet" active={sel !== null || next?.k === 'fill'} nudge={nudge} onClick={() => station('fill')} />
          <div className={`flex items-end justify-center ${trio ? 'gap-3' : 'gap-8'}`} style={{ minHeight: JUG_HEIGHT + 30 }}>
            {caps.map((_, i) => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i}
                aria-label={`${caps[i]} litre jug holding ${s[i]} litres${sel === i ? ', picked up' : ''}`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={caps[i]} amount={s[i]} unit={unit} width={trio ? 72 : 84} lifted={sel === i} tilt={pouring?.from === i ? (pouring.to > i ? 24 : -24) : 0}
                  glow={end === 'won' && s[i] === target} pulse={pulse(i)} />
                <span className="mt-1.5 text-center">
                  <span className="num block font-display text-2xl font-bold leading-none">{s[i]} L</span>
                  <span className="block text-sm font-bold text-muted">holds {caps[i]}</span>
                </span>
              </button>
            ))}
          </div>
          <Station kind="sink" active={sel !== null || next?.k === 'empty'} nudge={nudge} onClick={() => station('empty')} />
        </div>

        <p className="mt-3 min-h-6 text-center font-bold text-muted" aria-live="polite">{msg || (moves === 0 ? 'Tap a jug to pick it up.' : '')}</p>

        {!end && <div className="mt-3 grid gap-3">
          {hint >= 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="text-sm font-bold text-muted">Made so far:</span>
              {made.length ? [...made].sort((a, b) => a - b).map(v => <span key={v} className="num rounded-full border-2 border-line bg-soft px-2.5 text-sm font-bold">{v} L</span>) : <span className="text-sm font-bold text-muted">nothing yet</span>}
            </div>
          )}
          <div className="flex gap-3">
            {hint < 2
              ? <Btn tone="white" depth={5} className="min-w-0 flex-1 px-3 text-base leading-tight" disabled={moves < 1} onClick={() => { markTried('pour'); setHint(h => h + 1); if (hint === 1) setMsg('Pi points at the next step.') }}>
                  <Icon name="lightbulb" size={18} className="mr-1 inline" />{moves < 1 ? 'Hints after 1 move' : `Hint ${hint + 1}`}
                </Btn>
              : <HoldBtn onDone={piMove}>Hold: Pi moves (max 2 stars)</HoldBtn>}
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

/** A glass jug. Its height is its capacity; the water springs to its new level. */
function Jug({ cap, amount, unit, width, lifted, tilt, glow, pulse }: { cap: number; amount: number; unit: number; width: number; lifted: boolean; tilt: number; glow: boolean; pulse: boolean }) {
  return (
    <motion.span
      animate={pulse ? { y: [0, -8, 0], rotate: 0 } : { y: lifted ? -12 : 0, rotate: tilt }}
      transition={pulse ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative block overflow-hidden rounded-b-[26px] rounded-t-md border-4 border-t-0"
      style={{ width, height: cap * unit, borderColor: glow ? '#22c493' : lifted || pulse ? '#7b61ff' : 'var(--color-lilac-d)', background: 'color-mix(in srgb, var(--color-card) 65%, transparent)', boxShadow: glow ? '0 0 0 5px #22c49355' : lifted ? '0 0 0 4px #7b61ff40' : undefined }}>
      <motion.span className="absolute inset-x-0 bottom-0 block" initial={false} animate={{ height: amount * unit }} transition={{ type: 'spring', stiffness: 220, damping: 22 }} style={{ background: WATER }}>
        {amount > 0 && <span className="absolute -top-1.5 left-[-10%] right-[-10%] block h-3 rounded-[50%] bg-[#bdeeff]" />}
      </motion.span>
      <span className="absolute inset-y-1 left-2.5 block w-2.5 rounded-lg bg-white/40" />
    </motion.span>
  )
}

function Station({ kind, active, nudge, onClick }: { kind: 'faucet' | 'sink'; active: boolean; nudge: number; onClick: () => void }) {
  return (
    <motion.button key={nudge} type="button" onClick={onClick} initial={nudge ? { x: 0 } : false} animate={nudge ? { x: [0, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.3 }}
      className="mx-auto flex min-h-11 items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-2 font-display font-semibold"
      style={{ background: active ? '#7b61ff22' : 'var(--color-soft)', borderColor: active ? '#7b61ff' : 'var(--color-line)', color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}>
      <Icon name={kind} />{kind === 'faucet' ? 'Tap: fill' : 'Sink: empty'}
    </motion.button>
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

/**
 * After a Trio solve: why it took all three jugs. Each pair is shown with the
 * reason it was stuck on its own (its gcd, or too small to hold the target),
 * then all three together.
 */
function TrioWhy({ caps, target }: { caps: number[]; target: number }) {
  const rows = pairReasons(caps, target)
  return (
    <div className="rounded-3xl border-2 border-line bg-card p-4">
      <div className="text-center font-display text-lg font-bold">Why it took all three</div>
      <div className="mt-2 grid gap-1.5">
        {rows.map((r, k) => (
          <motion.div key={r.pair.join()} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.2 + k * 0.2 }}
            className="num flex items-center justify-between gap-3 rounded-xl px-3 py-1 font-semibold" style={{ background: '#ff6b6b1f' }}>
            <span className="font-display">{r.pair[0]} L + {r.pair[1]} L</span>
            <span className="text-sm text-muted">{r.why === 'step' ? `only ${r.g}s, never ${target}` : `${target} won't fit`}</span>
          </motion.div>
        ))}
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 1.2 + rows.length * 0.2, type: 'spring', stiffness: 400, damping: 18 }}
          className="num flex items-center justify-between gap-3 rounded-xl px-3 py-1 font-semibold" style={{ background: '#22c49326' }}>
          <span className="font-display">All three</span>
          <span className="text-sm text-muted">steps of {gcdOf(caps)}: {target} L!</span>
        </motion.div>
      </div>
    </div>
  )
}
