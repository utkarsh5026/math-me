import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle } from './ui'
import { HoldBtn, LevelBar } from './PuzzleKit'
import Celebrate, { blast, Burst, PopTile } from './Celebrate'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Jug, Station } from './PourPieces'
import { Guest, guestName, Queue } from './CafePieces'
import CafeHowTo from './CafeHowTo'
import { HowToBtn } from './HowTo'
import { CAFE_LEVELS, CAFE_RULES, cafeStep, isServe, makeShift, piByOrder, sayMove, shiftKey, solveShift, START, xpForShift, type CafeLevel, type CafeMove, type CafeState, type Deal } from '../lib/pourCafe'
import { starsFor } from '../lib/pour'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pour's Café level (docs/hooks/pour.md, pour-1), the Counter look: customers
 * queue at the counter, each with an order on their cup. Pick a jug up and tap
 * the front customer to serve them; water stays in the jugs between orders.
 * The rules, par and shift generator live in src/lib/pourCafe.ts.
 */

const LEVEL_KEY = 'mathme:pour:cafe'
/** The Café's How to play opens by itself the first time the Café is picked. */
const HOWTO_KEY = 'mathme:pour:cafe:howto'

export default function PourCafe<P extends string>({ picks, onPick }: { picks: readonly P[]; onPick: (p: P) => void }) {
  const [run, setRun] = useState(() => {
    const level = loadPref<CafeLevel>(LEVEL_KEY, 'Easy', CAFE_LEVELS)
    return { level, deal: makeShift(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const [help, setHelp] = useState(() => loadPref<number>(HOWTO_KEY, 0, [0, 1]) === 0)
  const closeHelp = () => { setHelp(false); savePref(HOWTO_KEY, 1) }
  const deal = (level: CafeLevel, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(r => ({ level, deal: makeShift(level), n: fresh ? 1 : r.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, n } = run, r = CAFE_RULES[level]

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pour" sub="Serve every customer with the same two jugs." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <LevelBar levels={picks} level={'Café' as P} onLevel={onPick} className="mb-4" newLabel="New shift" onNew={() => deal(level, false)}
        info={<>
          {CAFE_LEVELS.map(l => <Chip key={l} on={l === level} onClick={() => deal(l, true)}>{l}</Chip>)}
          <span className="whitespace-nowrap">{r.orders} customers · Par {parRange(r.par)}</span>
        </>} />
      <Shift key={round} deal={run.deal} kicker={`CAFÉ · ${level.toUpperCase()} · SHIFT ${n}`} onNext={() => deal(level, false)} />
      <AnimatePresence>{help && <CafeHowTo onClose={closeHelp} />}</AnimatePresence>
    </div>
  )
}

type Phase = 'play' | 'end' | 'replay' | 'collect'
type Result = { moves: number; at: number[]; stars: number; helped: boolean; reward: Reward; newBest: boolean }
const JUG_HEIGHT = 170

function Shift({ deal, kicker, onNext }: { deal: Deal; kicker: string; onNext: () => void }) {
  const { shift, par, path, greedy } = deal, { caps, orders } = shift
  const unit = JUG_HEIGHT / Math.max(...caps)

  const [st, setSt] = useState<CafeState>(START)
  const [moves, setMoves] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [pouring, setPouring] = useState<number | null>(null)
  const [serving, setServing] = useState<number | null>(null)
  /** The customer just served, sipping at the counter; the line steps up once they leave. */
  const [happy, setHappy] = useState<number | null>(null)
  const [shown, setShown] = useState(0)
  const [cross, setCross] = useState(0)
  const [oops, setOops] = useState<{ i: number; n: number } | null>(null)
  const [nudge, setNudge] = useState(0)
  const [msg, setMsg] = useState('')
  const [phase, setPhase] = useState<Phase>('play')
  const [result, setResult] = useState<Result | null>(null)

  // The latest state and timers live in refs, so a delayed action never acts on stale values.
  const live = useRef({ st: START, moves: 0, at: [] as number[] })
  const helped = useRef(false)
  const replaying = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const marks = useRef(0)
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moves > 0 && phase === 'play')

  function reset() {
    timers.current.forEach(clearTimeout); timers.current = []
    live.current = { st: START, moves: 0, at: [] }
    setSt(START); setMoves(0); setSel(null); setPouring(null); setServing(null); setHappy(null); setShown(0); setCross(0); setMsg('')
  }

  function finish(count: number, at: number[]) {
    const stars = starsFor(count, par, helped.current), key = shiftKey(shift)
    const newBest = setBest(key, stars)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('pour', { correct: 1, attempted: 1, durationMs: ms, score: count, xp: xpForShift(stars), tag: key, stars, helped: helped.current, par: count <= par && !helped.current })
    setResult({ moves: count, at, stars, helped: helped.current, reward, newBest })
  }

  function act(m: CafeMove): boolean {
    const L = live.current
    const n = cafeStep(shift, L.st, m)
    if (!n) {
      if (L.st.served >= orders.length) return false
      sfx.wrong(); buzz(40)
      if (isServe(m)) {
        sfx.villager(L.st.served, false)
        const c = ++marks.current; setCross(c); later(() => setCross(x => (x === c ? 0 : x)), 800)
        setMsg(`${guestName(L.st.served)} wants ${orders[L.st.served]} L. That jug holds ${L.st.s[m.i]} L.`)
      } else {
        const w = ++marks.current; setOops({ i: m.i, n: w }); later(() => setOops(o => (o?.n === w ? null : o)), 700)
        setMsg(m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.')
      }
      return false
    }
    if (!replaying.current) started.current ??= performance.now()
    L.st = n
    setSt(n); setSel(null)
    if (isServe(m)) {
      const k = n.served - 1
      L.at = [...L.at, L.moves]
      if (!replaying.current) setMsg(`${guestName(k)}: “Thanks!”`)
      sfx.glug(); sfx.bell(); later(() => sfx.villager(k, true), 250)
      setServing(m.i); later(() => setServing(null), 450)
      setHappy(k); later(() => { setHappy(h => (h === k ? null : h)); setShown(k + 1) }, 900)
      if (n.served === orders.length) {
        const count = L.moves, at = L.at
        if (replaying.current) later(() => { replaying.current = false; setPhase('end') }, 1600)
        else later(() => { finish(count, at); setPhase('end') }, 1300)
      }
      return true
    }
    L.moves += 1
    setMoves(L.moves); if (!replaying.current) setMsg('')
    if (m.k === 'fill') sfx.fill()
    else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); sfx.swallow(); setPouring(m.i); later(() => setPouring(null), 450); if (n.s[1 - m.i] === caps[1 - m.i]) sfx.brim() }
    return true
  }

  const busy = phase !== 'play'
  const tapJug = (i: number) => {
    if (busy) return
    if (sel === null) { setSel(i); sfx.tap(); setMsg(`Tap the tap, the sink, the other jug, or ${guestName(live.current.st.served)} to serve.`) }
    else if (sel === i) putDown()
    else act({ k: 'pour', i: sel })
  }
  function putDown() { setSel(null); setMsg('') }
  const station = (k: 'fill' | 'empty') => {
    if (busy) return
    if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.'); return }
    act({ k, i: sel })
  }
  const tapGuest = (k: number) => {
    if (busy || happy !== null) return
    const front = live.current.st.served
    if (k !== front) { sfx.tap(); setMsg(`${guestName(front)} is first in line.`); return }
    if (sel === null) { sfx.tap(); setMsg(`Pick up the jug holding ${orders[front]} L, then tap ${guestName(front)}.`); return }
    act({ k: 'serve', i: sel })
  }
  useEffect(() => {
    if (sel === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') putDown() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel])

  /** Pi makes the next move of a shortest shift from here. Caps the stars at 2. */
  const piMove = () => {
    if (busy || happy !== null) return
    const m = solveShift(shift, live.current.st)?.path[0]
    if (!m) return
    markTried('pour'); helped.current = true
    act(m); setMsg(`Pi: ${sayMove(shift, m)}.`)
  }

  /** Pi plays the whole shift from empty jugs, a move every 0.7 s, then the receipt comes back. */
  function watchPi() {
    reset(); replaying.current = true; setPhase('replay')
    path.forEach((m, k) => later(() => act(m), 700 + k * 700))
  }

  const want = orders[st.served]
  const canServe = (i: number) => st.served < orders.length && happy === null && st.s[i] === want
  const mood = cross ? 'no' : canServe(0) || canServe(1) ? 'ready' : 'next'

  if (phase === 'collect' && result) return (
    <Celebrate reward={result.reward} kicker={kicker} mood={result.moves <= par && !result.helped ? 'party' : 'proud'}
      headline={result.moves <= par && !result.helped ? 'Perfect shift!' : 'Shift done!'}
      sub={result.newBest ? 'New best for this shift' : result.moves > par ? `Par is ${par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next shift"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{result.moves}</PopTile>
        <PopTile label="PAR" tone="sky">{par}</PopTile>
        <PopTile label="STARS" tone="orange">{result.stars}/3</PopTile>
      </>} />
  )

  if (phase === 'end' && result) return (
    <ShiftEnd orders={orders} caps={caps} result={result} par={par} greedy={greedy} pi={piByOrder(shift, path)}
      onCollect={() => setPhase('collect')} onWatch={watchPi} onAgain={() => { reset(); helped.current = false; started.current = null; setResult(null); setPhase('play') }} />
  )

  return (
    <div onClick={e => { if (sel !== null && !(e.target as Element).closest('button, a, input')) putDown() }}>
    <Card className="relative">
      <div className="flex items-center justify-between gap-2">
        <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Order {Math.min(st.served + 1, orders.length)} of {orders.length}</div>
        <div className="flex items-center gap-4 text-sm font-extrabold text-muted">
          <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{par}</b></span>
          <button type="button" aria-label="Restart this shift" disabled={busy} onClick={() => { sfx.tap(); markTried('pour'); reset() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
        </div>
      </div>

      <div className="mt-3">
        <Queue orders={orders} served={shown} happy={happy} moodOf={mood} onTap={tapGuest}
          look={sel === null ? 0 : sel === 0 ? -1 : 1} down={sel !== null} ring={sel !== null && !busy} />
      </div>

      <div className="mt-3 flex flex-col gap-3">
        <Station kind="faucet" active={sel !== null} nudge={nudge} onClick={() => station('fill')} />
        <div className="flex items-end justify-center gap-8" style={{ minHeight: JUG_HEIGHT + 30 }}>
          {caps.map((cap, i) => (
            <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i}
              aria-label={`${cap} litre jug holding ${st.s[i]} litres${sel === i ? ', picked up' : ''}${canServe(i) ? `, just right for ${guestName(st.served)}` : ''}`}
              className="flex flex-col items-center rounded-2xl p-1">
              <Jug cap={cap} amount={st.s[i]} unit={unit} lifted={sel === i} tilt={pouring === i ? (i === 0 ? 24 : -24) : serving === i ? -30 : 0}
                glow={canServe(i)} pulse={false} look={i === 0 ? 1 : -1} oops={oops?.i === i}
                flow={pouring === i || serving === i ? 'out' : pouring === 1 - i ? 'in' : null} />
              <span className="mt-1.5 text-center">
                <span className="num block font-display text-2xl font-bold leading-none">{st.s[i]} L</span>
                <span className="block text-sm font-bold text-muted">holds {cap}</span>
              </span>
            </button>
          ))}
        </div>
        <Station kind="sink" active={sel !== null} nudge={nudge} onClick={() => station('empty')} />
      </div>

      <p className="mt-3 min-h-6 text-center font-bold text-muted" aria-live="polite">
        {phase === 'replay' ? "Pi is playing the shift…" : msg || (moves === 0 && st.served === 0 ? `${guestName(0)} wants ${orders[0]} L. Water stays in the jugs between orders.` : '')}
      </p>

      {phase === 'play' && <div className="mt-3 flex">
        <HoldBtn onDone={piMove} disabled={moves < 1}>{moves < 1 ? 'Pi can help after 1 move' : 'Hold: Pi moves (max 2 stars)'}</HoldBtn>
      </div>}
    </Card>
    </div>
  )
}

/**
 * The end of a shift. The customers come back for a cheer: they jump in a wave
 * and raise their cups to each other. Then the till prints a receipt, order by
 * order, your moves against Pi's and what Pi kept in the jugs; the stars stamp
 * in, and the receipt gets its stamp: PERFECT SHIFT at par with no help.
 * About 4 s in all; with reduced motion it all simply appears.
 */
function ShiftEnd({ orders, caps, result, par, greedy, pi, onCollect, onWatch, onAgain }: {
  orders: number[]; caps: readonly number[]; result: Result; par: number; greedy: number; pi: { moves: number; left: readonly number[] }[]
  onCollect: () => void; onWatch: () => void; onAgain: () => void
}) {
  const still = !!useReducedMotion()
  const perfect = result.moves <= par && !result.helped
  const mine = result.at.map((v, k) => v - (k ? result.at[k - 1] : 0))
  // The beats of the scene, in seconds.
  const t = useMemo(() => {
    const row = (k: number) => 1.1 + k * 0.32
    const total = row(orders.length) + 0.1
    const star = (j: number) => total + 0.35 + j * 0.22
    const stamp = star(3) + 0.2
    return { row, total, star, stamp, buttons: stamp + 0.35, toast: 0.85 }
  }, [orders.length])
  const at = (s: number) => (still ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: { delay: s } })
  const [clink, setClink] = useState(false)

  useEffect(() => {
    if (still) { if (perfect) sfx.par(); else sfx.win(); return }
    const ids = [
      window.setTimeout(() => { sfx.brim(); setClink(true) }, t.toast * 1000),
      ...orders.map((_, k) => window.setTimeout(() => sfx.plink(k), t.row(k) * 1000)),
      ...Array.from({ length: result.stars }, (_, j) => window.setTimeout(() => sfx.reach(), t.star(j) * 1000)),
      window.setTimeout(() => { sfx.thud(); if (perfect) { sfx.par(); blast(0.7) } }, t.stamp * 1000),
    ]
    return () => ids.forEach(clearTimeout)
  }, [still, perfect, orders, result.stars, t])

  const mid = (orders.length - 1) / 2
  return (
    <Card className="overflow-hidden text-center">
      <motion.div initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 320, damping: 15 }}>
        <h2 className="font-display text-3xl font-bold">{perfect ? 'Perfect shift!' : 'Shift done!'}</h2>
        <p className="font-semibold text-muted">{orders.length} happy customers</p>
      </motion.div>

      {/* the crowd: a jumping wave, then cups raised to the middle */}
      <div className="relative mx-auto mt-2 flex items-end justify-center gap-1">
        {orders.map((o, k) => (
          <motion.div key={k} initial={still ? false : { y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.1 + k * 0.08 }}>
            <Guest k={k} order={o} mood="cheer" size={52} full delay={0.4 + k * 0.12} toast={clink ? (k < mid ? 1 : k > mid ? -1 : 0) : 0} />
          </motion.div>
        ))}
        {clink && !still && <span className="pointer-events-none absolute left-1/2 top-[52%]"><Burst color="#ffc83d" r={44} n={10} /></span>}
      </div>

      {/* the receipt */}
      <motion.div className="relative mx-auto mt-3 max-w-sm text-left" initial={still ? false : { clipPath: 'inset(0 0 100% 0)' }}
        animate={{ clipPath: 'inset(0 0 0% 0)', x: still ? 0 : [0, 0, -4, 4, -2, 0] }}
        transition={{ clipPath: { delay: 0.9, duration: t.total - 0.6, ease: 'linear' }, x: { delay: t.stamp, duration: 0.3 } }}>
        <div className="rounded-t-xl bg-soft px-3 pb-2 pt-3">
          <p className="text-center text-xs font-extrabold tracking-[0.25em] text-muted">PI'S CAFÉ · RECEIPT</p>
          <div className="my-2 border-t-2 border-dashed border-line" />
          <div className="grid gap-1.5">
            {orders.map((o, k) => {
              const kept = pi[k].left.map((v, j) => (v ? `${v} L in the ${caps[j]} L jug` : '')).filter(Boolean).join(' and ')
              const extra = mine[k] - pi[k].moves
              return (
                <motion.div key={k} {...at(t.row(k))} className="flex items-center gap-2">
                  <Guest k={k} order={o} mood="yum" size={24} full />
                  <span className="min-w-0 flex-1 text-sm font-bold leading-tight">
                    {guestName(k)}, {o} L
                    {kept && <span className="block text-xs font-semibold text-muted">Pi kept {kept}</span>}
                  </span>
                  <span className={`num text-sm font-extrabold ${extra > 0 ? 'text-coral' : ''}`}>You {mine[k]}</span>
                  <span className="num rounded-full bg-sky px-2 text-sm font-extrabold text-deep">Pi {pi[k].moves}</span>
                </motion.div>
              )
            })}
          </div>
          <div className="my-2 border-t-2 border-dashed border-line" />
          <motion.div {...at(t.total)} className="flex items-center justify-between font-display text-lg font-bold">
            <span>Total</span>
            <span className="num">{result.moves} moves <span className="text-muted">· par {par}</span></span>
          </motion.div>
          <div className="mt-1 flex justify-center gap-1.5" aria-label={`${result.stars} of 3 stars`}>
            {[0, 1, 2].map(j => (
              <motion.span key={j} initial={still ? false : { scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 12, delay: j < result.stars ? t.star(j) : t.star(2) }}
                className={j < result.stars ? 'text-[#ffc83d]' : 'text-line'}>
                <Icon name="star" size={30} />
              </motion.span>
            ))}
          </div>
          <motion.p {...at(t.star(2) + 0.1)} className="mt-1 text-center text-sm font-semibold text-muted">
            One order at a time takes <b className="num text-ink">{greedy}</b> moves. Pi plans ahead: <b className="num text-ink">{par}</b>.
          </motion.p>
        </div>
        <div aria-hidden style={{ height: 8, background: 'linear-gradient(135deg, var(--color-soft) 50%, transparent 50%) 0 0/14px 14px repeat-x, linear-gradient(-135deg, var(--color-soft) 50%, transparent 50%) 0 0/14px 14px repeat-x' }} />

        {/* the stamp */}
        <motion.div initial={still ? false : { scale: 2.6, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 0.92, rotate: -12 }}
          transition={{ type: 'spring', stiffness: 700, damping: 20, delay: t.stamp }}
          className="pointer-events-none absolute right-2 top-10 rounded-xl border-4 px-2 py-0.5 font-display text-lg font-bold tracking-wider"
          style={{ color: perfect ? '#138a66' : '#7b61ff', borderColor: perfect ? '#22c493' : '#7b61ff', background: 'color-mix(in srgb, var(--color-card) 70%, transparent)' }}>
          {perfect ? 'PERFECT SHIFT' : result.helped ? 'PI HELPED' : 'SHIFT DONE'}
        </motion.div>
      </motion.div>

      <motion.div {...at(still ? 0 : t.buttons)} className="mt-4 grid gap-2.5">
        <div className="flex items-center justify-center gap-2"><Mascot mood={perfect ? 'party' : 'proud'} size={44} /><span className="font-bold text-muted">{perfect ? 'Pi is impressed.' : `Par is ${par}. Watch how Pi plans it.`}</span></div>
        <Btn tone="mint" onClick={onCollect}>Collect stars</Btn>
        <div className="grid grid-cols-2 gap-2.5">
          <Btn tone="white" depth={5} onClick={onWatch}>Watch Pi's shift</Btn>
          <Btn tone="white" depth={5} onClick={onAgain}>Try again</Btn>
        </div>
      </motion.div>
    </Card>
  )
}
