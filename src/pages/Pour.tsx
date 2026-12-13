import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { amounts, BOARDS, bestKey, describe, ENDLESS, ENDLESS_LEVELS, gcd, generate, hasTarget, LEVELS, PACKS, solve, starsFor, step, xpForBoard, type Board, type EndlessLevel, type Level, type Move, type Pack, type Pair } from '../lib/pour'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pour, direction A ("tap to pour"): tap a jug to lift it, then tap where its
 * water goes: the tap above, the sink below, or the other jug. The logic,
 * par and hints live in src/lib/pour.ts.
 */

type End = null | 'won' | 'cant' | 'can'
const WATER = 'linear-gradient(#8fe0ff, #2a9fd6)'
const JUG_HEIGHT = 200
/** A first visit opens on Classic's Learn boards; after that, the last pack and Endless level picked. */
const PACK_KEY = 'mathme:pour:pack'
const ENDLESS_KEY = 'mathme:pour:endless'

export default function Pour() {
  const d = useData()
  const [pack, setPackState] = useState<Pack>(() => loadPref(PACK_KEY, 'Classic', PACKS))
  const setPack = (p: Pack) => { setPackState(p); savePref(PACK_KEY, p); setRound(r => r + 1) }
  const [round, setRound] = useState(0)

  // Classic: a level and a board in it.
  const [level, setLevel] = useState<Level>('Learn')
  const [idx, setIdx] = useState(0)
  const nextClassic = () => {
    if (idx + 1 < BOARDS[level].length) setIdx(idx + 1)
    else { const l = LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]; setLevel(l); setIdx(0) }
    setRound(r => r + 1)
  }

  // Endless: a level, the board being played and how many boards this run has dealt.
  const [endless, setEndless] = useState(() => {
    const l = loadPref<EndlessLevel>(ENDLESS_KEY, 'Easy', ENDLESS_LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const deal = (l: EndlessLevel, fresh: boolean) => {
    savePref(ENDLESS_KEY, l)
    setEndless(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }

  const header = <div className="mb-3 flex justify-center"><Segmented value={pack} onChange={setPack} options={PACKS.map(p => ({ v: p, label: p }))} /></div>
  const restart = () => { markTried('pour'); setRound(r => r + 1) }

  if (pack === 'Endless') {
    const { level: el, board, n } = endless, r = ENDLESS[el]
    return (
      <Game key={`endless-${round}`} board={board} level={el} kicker={`ENDLESS · ${el.toUpperCase()} · BOARD ${n}`} onNext={() => deal(el, false)} onRestart={restart}
        picker={<>
          {header}
          <div className="mb-2 flex justify-center"><Segmented value={el} onChange={l => deal(l, true)} options={ENDLESS_LEVELS.map(l => ({ v: l, label: l }))} /></div>
          <div className="mb-4 flex items-center justify-center gap-3 text-sm font-bold text-muted">
            <span className="whitespace-nowrap">Par {r.par[1] === Infinity ? `${r.par[0]}+` : `${r.par[0]}–${r.par[1]}`} · some can't be done</span>
            <Chip on={false} tone="sky" onClick={() => { sfx.tap(); deal(el, false) }}><span className="whitespace-nowrap">New board</span></Chip>
          </div>
        </>} />
    )
  }

  return (
    <Game key={`${level}-${idx}-${round}`} board={BOARDS[level][idx]} level={level} kicker={`${level.toUpperCase()} · BOARD ${idx + 1}`} onNext={nextClassic} onRestart={restart}
      picker={<>
        {header}
        <div className="mb-3 flex justify-center"><Segmented value={level} onChange={l => { setLevel(l); setIdx(0) }} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
        <div className="mb-4 flex flex-wrap justify-center gap-2">
          {BOARDS[level].map((b, k) => {
            const stars = d.best[bestKey(b)] ?? 0
            return (
              <Chip key={k} on={k === idx} tone="sky" onClick={() => { setIdx(k); setRound(r => r + 1) }}>
                <span className="flex flex-col items-center leading-tight">
                  <span>{b[0]} & {b[1]} → {b[2]}</span>
                  <span className="text-xs tracking-widest" aria-label={`${stars} of 3 stars`}>{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</span>
                </span>
              </Chip>
            )
          })}
        </div>
      </>} />
  )
}

function Game({ board, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const caps: Pair = [board[0], board[1]], target = board[2]
  const parMoves = useMemo(() => solve([board[0], board[1]], [0, 0], board[2])?.length ?? null, [board])
  const unit = JUG_HEIGHT / Math.max(...caps)

  const [s, setS] = useState<Pair>([0, 0])
  const [moves, setMoves] = useState(0)
  const [made, setMade] = useState<number[]>([])
  const [sel, setSel] = useState<0 | 1 | null>(null)
  const [pouring, setPouring] = useState<number | null>(null)
  const [nudge, setNudge] = useState(0)
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [end, setEndState] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  // Timers and the latest state live in refs, so a replay ("Show me") never acts on stale values.
  const live = useRef<Pair>([0, 0])
  const endRef = useRef<End>(null)
  const movesRef = useRef(0)
  const helpedRef = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const setEnd = (e: End) => { endRef.current = e; setEndState(e) }
  useImmersive(moves > 0 && !celebrate)

  /** `par`: matched the fewest moves without Pi's help. `proved`: called an impossible board correctly. */
  function finish(stars: number, score: number, how: { par?: boolean; proved?: boolean }) {
    const key = bestKey(board)
    const newBest = setBest(key, stars)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('pour', { correct: 1, attempted: 1, durationMs: ms, score, xp: xpForBoard(level, stars), tag: key, stars, ...how })
    setWon({ reward, stars, newBest })
  }

  function act(m: Move, replay = false): boolean {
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
    setS(n); setMoves(count); setSel(null); if (!replay) setMsg('')
    setMade(prev => [...new Set([...prev, ...n.filter(v => v > 0)])])
    if (m.k === 'fill') sfx.fill()
    else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); setPouring(m.i); later(() => setPouring(null), 450); if (n[1 - m.i] === caps[1 - m.i]) sfx.brim() }
    if (hasTarget(n, target)) {
      endRef.current = 'won'
      if (replay) { later(() => setEnd('can'), 600); return true } // a replay shows the way but earns nothing
      const stars = starsFor(count, parMoves, helpedRef.current)
      const par = parMoves !== null && count <= parMoves && !helpedRef.current
      later(() => { setEnd('won'); finish(stars, count, { par }) }, 500)
      later(() => setCelebrate(true), 1400) // let the jug glow first, like Slide's victory wave
    }
    return true
  }

  const tapJug = (i: 0 | 1) => {
    if (end) return
    if (sel === null) { setSel(i); sfx.tap(); setMsg('Now tap the tap, the sink or the other jug. Tap it again to put it down.') }
    else if (sel === i) putDown()
    else act({ k: 'pour', i: sel })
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

  const claimCant = () => {
    if (endRef.current) return
    if (parMoves === null) { setEnd('cant'); sfx.correct(); finish(3, movesRef.current, { proved: true }) } else { setEnd('can'); sfx.wrong(); buzz(60) }
  }
  const piMove = () => {
    const m = solve(caps, live.current, target)?.[0]
    if (!m) { setMsg("No move gets there from here. Maybe it can't be done?"); return }
    helpedRef.current = true; act(m); setMsg(`Pi: ${describe(caps, m)}.`)
  }
  /** "Show me": replay a shortest solution from empty jugs, one move every 0.8 s. */
  const showMe = () => {
    const path = solve(caps, [0, 0], target)
    if (!path) return
    timers.current.forEach(clearTimeout); timers.current = []
    live.current = [0, 0]; endRef.current = null; movesRef.current = 0
    setS([0, 0]); setMade([]); setSel(null); setEndState(null)
    path.forEach((m, k) => later(() => { act(m, true); setMsg(`Watch: ${describe(caps, m)}.`) }, 500 + k * 800))
    setMoves(0)
  }

  const next = hint >= 2 && !end ? solve(caps, s, target)?.[0] ?? null : null
  const pulse = (i: number) => !!next && sel === null && (next.i === i || (next.k === 'pour' && 1 - next.i === i))

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : `${target} litres!`}
      sub={end === 'cant' ? `Every amount is a multiple of ${gcd(...caps)}, so ${target} never comes up.` : won.newBest ? 'New best for this board' : parMoves !== null && moves > parMoves ? `Par is ${parMoves}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{parMoves ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  return (
    <div className="mx-auto max-w-xl" onClick={e => { if (sel !== null && !(e.target as Element).closest('button, a, input')) putDown() }}>
      <PageTitle title="Pour" sub="Make the exact amount in either jug. Fill from the tap, empty into the sink, or pour one jug into the other. Some boards can't be done." />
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
          <div className="flex items-end justify-center gap-8" style={{ minHeight: JUG_HEIGHT + 30 }}>
            {([0, 1] as const).map(i => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i}
                aria-label={`${caps[i]} litre jug holding ${s[i]} litres${sel === i ? ', picked up' : ''}`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={caps[i]} amount={s[i]} unit={unit} lifted={sel === i} tilt={pouring === i ? (i === 0 ? 24 : -24) : 0}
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
            <Btn tone="coral" depth={5} className="min-w-0 flex-1 px-3 text-base leading-tight" onClick={claimCant}>Can't be done</Btn>
          </div>
        </div>}

        <AnimatePresence>
          {(end === 'cant' || end === 'can') && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-3xl p-5 text-center" style={{ background: 'color-mix(in srgb, var(--color-card) 94%, transparent)' }}>
              <motion.div initial={{ scale: 0.85, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="flex flex-col items-center">
                {end === 'cant' ? <>
                  <Mascot mood="aha" size={76} />
                  <h2 className="mt-1 font-display text-2xl font-bold">Right, it can't be done</h2>
                  <p className="mb-3 max-w-[30ch] font-semibold text-muted">Both jugs come in {gcd(...caps)}-litre steps, so every pour does too. Here is every amount you could ever make:</p>
                  <Ladder caps={caps} target={target} />
                  <Btn onClick={() => setCelebrate(true)} className="mt-4 min-w-48">Collect stars</Btn>
                </> : <>
                  <Mascot mood="explain" size={76} />
                  <h2 className="mt-1 font-display text-2xl font-bold">It can be done</h2>
                  <p className="mb-4 max-w-[30ch] font-semibold text-muted">This one takes {parMoves} moves. Pi can show you the shortest way.</p>
                  <Btn tone="sun" onClick={showMe} className="mb-3 min-w-48">Show me</Btn>
                  <Btn onClick={onNext} className="min-w-48">Next board</Btn>
                </>}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      <Strategy mode="pour">
        <p className="mt-2 font-semibold leading-relaxed text-body">Only three things ever happen: a jug becomes full, a jug becomes empty, or water moves until one of those is true. So pick one direction (keep filling the small jug and pouring it into the big one, emptying the big one when it's full) and watch which amounts appear.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every amount you can make is a multiple of the largest number that divides both jugs. With 6 and 10 litres that's 2, so 5 can never appear. When you spot that, press "Can't be done".</p>
      </Strategy>
    </div>
  )
}

/** A glass jug. Its height is its capacity; the water springs to its new level. */
function Jug({ cap, amount, unit, lifted, tilt, glow, pulse }: { cap: number; amount: number; unit: number; lifted: boolean; tilt: number; glow: boolean; pulse: boolean }) {
  return (
    <motion.span
      animate={pulse ? { y: [0, -8, 0], rotate: 0 } : { y: lifted ? -12 : 0, rotate: tilt }}
      transition={pulse ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative block overflow-hidden rounded-b-[26px] rounded-t-md border-4 border-t-0"
      style={{ width: 84, height: cap * unit, borderColor: glow ? '#22c493' : lifted || pulse ? '#7b61ff' : 'var(--color-lilac-d)', background: 'color-mix(in srgb, var(--color-card) 65%, transparent)', boxShadow: glow ? '0 0 0 5px #22c49355' : lifted ? '0 0 0 4px #7b61ff40' : undefined }}>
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

/** Press and hold, so a hint that costs a star is never taken by accident. */
function HoldBtn({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  const [held, setHeld] = useState(false)
  const t = useRef<number | undefined>(undefined)
  const start = () => { setHeld(true); t.current = window.setTimeout(() => { setHeld(false); onDone() }, 800) }
  const stop = () => { setHeld(false); clearTimeout(t.current) }
  return (
    <button type="button" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !held) { e.preventDefault(); start() } }} onKeyUp={stop}
      className="relative min-h-11 flex-1 touch-none overflow-hidden rounded-2xl bg-sun px-3 py-2.5 font-display font-bold text-deep shadow-[0_5px_0_#d99a00]">
      <motion.span className="absolute inset-y-0 left-0 bg-white/50" initial={false} animate={{ width: held ? '100%' : '0%' }} transition={{ duration: held ? 0.8 : 0.1, ease: 'linear' }} />
      <span className="relative">{children}</span>
    </button>
  )
}

/** Every amount the two jugs can ever hold, with the target shown where it would have been. */
function Ladder({ caps, target }: { caps: Pair; target: number }) {
  const rungs = [...new Set([...amounts(caps[0], caps[1]), target])].sort((a, b) => a - b)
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
