import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, PiWay, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import KitchenHowTo from '../components/KitchenHowTo'
import KitchenStage from '../components/KitchenStage'
import { Clocks, Count, Ticket, Why } from '../components/KitchenPieces'
import type { KitchenScene, Tell } from '../components/kitchenScene'
import { painter } from '../components/show/solid3d'
import {
  busiest, busyAt, canSend, clock, FOOD, generate, LEVELS, levelKey, nextOf, RULES, sendable, solve, START, starsFor, STATION_NAME, wait, xpForBoard, type Board, type Level, type State, type Station,
} from '../lib/kitchen'
import { CAPPED_STARS, gaveMove, HINT_STEPS } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Kitchen: several dishes, one knife, one pan, one oven. Send each dish to its
 * next station and have dinner ready as early as it can be. The rules, par and
 * the dealer are in src/lib/kitchen.ts; the kitchen itself is
 * src/components/kitchenScene.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:kitchen:level'
const min = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`

export default function Kitchen() {
  const [run, setRun] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level, board: generate(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(e => ({ level, board: generate(level), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, R = RULES[level], help = useHowTo('kitchen'), retry = useRetry(board, () => setRound(r => r + 1))

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · KITCHEN ${n}`} paused={help.open} onHelp={help.show} onNext={() => deal(level, false)} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('kitchen'); deal(level, false) }} newLabel="New kitchen" tone="orange"
        info={<span className="whitespace-nowrap">{R.dishes.join(' or ')} dishes{R.impossible ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <KitchenHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

interface End { t: number | null; stars: number; reward: Reward }

/** Whether this browser shows the solid kitchen: only that one can be thrown in and turned. */
const isSolid = () => !!painter()

function Game({ board: b, kicker, paused, onHelp, onNext, retry, picker }: { board: Board; kicker: string; paused: boolean; onHelp: () => void; onNext: () => void; retry: Retry; picker: ReactNode }) {
  const show = useRef<KitchenScene | null>(null), [solid] = useState(isSolid)
  // The page's copy of what the show knows, taken each time the show says something has changed.
  const [st, setSt] = useState<{ state: State; moves: number }>({ state: START, moves: 0 }), [now, setNow] = useState(0), [moving, setMoving] = useState(false)
  const [phase, setPhase] = useState<'play' | 'served' | 'cant'>('play')
  const [msg, setMsg] = useState(''), [said, setSaid] = useState('')
  const [hint, setHint] = useState(0), [glow, setGlow] = useState<Station | null>(null), [point, setPoint] = useState<number | 'wait' | null>(null)
  const [tried, setTried] = useState(false), [wrongClaim, setWrongClaim] = useState(false)
  const [end, setEnd] = useState<End | null>(null), [celebrate, setCelebrate] = useState(false), [looked, setLooked] = useState(false)
  const begun = useRef<number | null>(null)

  const { state } = st, live = phase === 'play', capped = gaveMove(hint) || wrongClaim || retry.seen, level = RULES[b.level], top = busiest(b)
  // Hidden while "Can't be done" is still an answer: a missing par would give an impossible kitchen away.
  const showPar = !level.impossible || wrongClaim || phase === 'served' || retry.stars !== null

  // The kitchen only moves up the page if its buttons would be cut off, so a quick second tap still lands where it was aimed.
  const head = useRef<HTMLDivElement>(null), foot = useRef<HTMLDivElement>(null), busy = (tried || !live) && !celebrate
  useImmersive(busy)
  useEffect(() => { if (busy && (foot.current?.getBoundingClientRect().bottom ?? 0) > window.innerHeight) head.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [busy])
  // The proof is on the table, so the table has to be in view.
  useEffect(() => { if (phase === 'cant') head.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, [phase])

  const finish = useCallback((t: number | null) => {
    const ms = begun.current === null ? 0 : performance.now() - begun.current, stars = starsFor(b, t, capped)
    // A kitchen that couldn't be done was missed, however fast the cooking: that is no solve.
    const missed = b.par === null && t !== null
    const how = t === null ? { proved: true } : b.par !== null ? { par: t === b.par && !capped } : {}
    setEnd({ t, stars, reward: completeOther('kitchen', { paid: retry.paid, correct: missed ? 0 : 1, attempted: 1, durationMs: ms, score: t ?? 0, xp: missed ? 0 : xpForBoard(b.level, stars), tag: levelKey(b.level), stars: missed ? undefined : stars, helped: capped, ...how }) })
  }, [b, capped, retry.paid])

  const onTell = (e: Tell) => {
    const s = show.current
    if (!s) return
    const name = 'd' in e ? FOOD[b.dishes[e.d]].name : ''
    switch (e.k) {
      case 'send': case 'wait':
        begun.current ??= performance.now()
        setSt({ state: s.state, moves: s.hist.length }); setMoving(s.moving); setTried(true); setMsg(''); setGlow(null); setPoint(null)
        setSaid(e.k === 'send' ? `${name} to the ${STATION_NAME[e.m]}.` : 'Waiting.'); break
      case 'undo': setSt({ state: s.state, moves: s.hist.length }); setMoving(false); setMsg(''); setGlow(null); setPoint(null); setSaid(`Taken back. It is ${clock(b, s.state.t)}.`); break
      case 'busy': setMsg(`The ${STATION_NAME[e.m]} is busy for ${min(e.left)} more.`); break
      case 'wrong': { const m = nextOf(b, s.state.log, e.d); if (m !== undefined) setMsg(`Not the ${STATION_NAME[e.m]} yet: the ${STATION_NAME[m]} is next. Its ticket goes left to right.`); break }
      case 'poke': onStation(e.m); break
      case 'cooking': setMsg(`${name}: ${min(e.left)} left at the ${STATION_NAME[e.m]}.`); break
      case 'ready': setMsg(`${name}: all done.`); break
      case 'minute': setNow(e.t); break
      case 'rest': setMoving(false); setNow(s.now); setSaid(`It is ${clock(b, s.now)}. ${sendable(b, s.state).map(d => FOOD[b.dishes[d]].name).join(', ')} can go.`); break
      case 'served': setMoving(false); setPhase('served'); finish(s.state.t); break
      case 'done': setCelebrate(true); break
    }
  }
  const onStation = (m: Station) => { const j = busyAt(state.log, m, state.t); if (!live) return; setMsg(j ? `The ${STATION_NAME[m]} has the ${FOOD[b.dishes[j.d]].name.toLowerCase()} for ${min(j.to - state.t)} more.` : `The ${STATION_NAME[m]} is free. Tap a dish to send it.`) }
  const undo = () => { if (live) show.current?.undo() }
  const letRun = () => { if (live) show.current?.wait() }

  const claimCant = () => {
    if (!live || moving) return
    markTried('kitchen'); setPoint(null)
    if (b.par === null) { setPhase('cant'); setMsg(''); setGlow(show.current?.flat ? top : null); show.current?.proof(); sfx.kitchenServed(true); buzz(60); return }
    sfx.wrong(); buzz(80); setWrongClaim(true); setGlow(null)
    const best = solve(b, state).end
    setMsg(best <= b.time ? `It can be done: from here, by ${clock(b, best)}. Max ${CAPPED_STARS} stars now.` : `It can be done from the start. Undo a few steps and look again. Max ${CAPPED_STARS} stars now.`)
  }
  const nextHint = () => {
    if (!live || moving || !tried || hint >= HINT_STEPS) return
    markTried('kitchen')
    const h = hint + 1
    setHint(h)
    if (h === 1) { setMsg('A dish can only go on when its next station is free. So who else will need the station you are about to use?'); return }
    if (h === 2) { setGlow(top); setMsg(`The ${STATION_NAME[top]} has the most to do. Try to have a dish waiting whenever it is free.`); return }
    if (b.par === null) { setGlow(top); setMsg(`No order is ready by 7:00. Add up the minutes at the ${STATION_NAME[top]}.`); return }
    const { first, end: best } = solve(b, state), lost = best > b.par ? ` From here the best is ${clock(b, best)}, so an earlier step cost time.` : ''
    setGlow(null); setPoint(first)
    setMsg((first === 'wait' ? 'Wait, even though something is free.' : `Send the ${FOOD[b.dishes[first!]].name.toLowerCase()}.`) + lost)
  }

  // 1 to 4 send a dish, W waits, Z takes a step back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || !live || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase(), d = Number(k) - 1
      if (k === 'z') undo(); else if (k === 'w') letRun(); else if (d >= 0 && d < b.dishes.length) show.current?.tap(d)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (end && celebrate) {
    const { t, stars, reward } = end, missed = b.par === null && t !== null, late = t !== null && t > b.time
    const res = t === null || missed ? {} : parResult({ moves: t, par: b.par, stars, xp: xpForBoard(b.level, stars), unit: 'minute', seen: looked }, retry, 'Retry this kitchen')
    // Minutes say little on their own: the sheet talks about the clock.
    const sub = t === null ? 'You counted the minutes.' : missed ? "This one couldn't be done." : t === b.par ? res.sub ?? 'As early as it can be' : `Ready at ${clock(b, t)}. Par is ${clock(b, b.par!)}.`
    return (
      <Celebrate stars={missed ? 0 : stars} rang={phase !== 'cant'} perfect={false} reward={reward} kicker={kicker} mood={stars === 3 && !missed ? 'party' : late ? 'shrug' : 'proud'} party={!late && stars === 3}
        headline={t === null ? "Can't be done!" : late ? 'Dinner was late' : 'Dinner is served!'} onAgain={onNext} againLabel="Next kitchen" {...res} {...(late ? { headline: 'Dinner was late' } : {})} sub={sub}
        tiles={<>
          <PopTile label="READY" tone="orange">{t === null ? '–' : clock(b, t)}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par === null ? '–' : clock(b, b.par)}</PopTile>
          <PopTile label="STARS" tone="sun">{missed ? 0 : stars}/3</PopTile>
        </>}>
        {b.par === null ? <Card className="text-left"><h2 className="font-display text-xl font-bold">How can you be sure?</h2><Count kitchen={b} /></Card> : <>
          <Why kitchen={b} log={state.log} title="What each station did" />
          {t !== null && t > b.par && <PiWay hidden={!!res.onRetry && !looked && !retry.seen} onShow={() => { sfx.tap(); setLooked(true) }}><Why kitchen={b} log={solve(b).log} title={`Pi's way: ready at ${clock(b, b.par)}`} /></PiWay>}
        </>}
      </Celebrate>
    )
  }

  const next = live && !moving ? wait(b, state) : null, line = moving ? 'Cooking…' : !state.log.length ? `Tap a dish${solid ? ', or throw it at' : ' to send it to'} its first station.` : 'Who goes next?'
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Kitchen" sub="Have every dish ready by 7:00." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={head} className="scroll-mt-2"><Clocks kitchen={b} now={now} best={showPar && b.par !== null ? clock(b, b.par) : '?'} /></div>
      <KitchenStage show={show} board={b} state={state} now={now} held={paused} glow={glow} said={said} onTell={onTell} onStation={onStation} />
      <div className="mx-auto mt-2.5 grid max-w-[min(440px,54svh)] gap-1.5" style={{ gridTemplateColumns: `repeat(${b.dishes.length}, 1fr)` }}>
        {b.dishes.map((f, d) => (
          <motion.div key={f} animate={point === d ? { y: [0, -7, 0] } : { y: 0 }} transition={point === d ? { duration: 0.7, repeat: Infinity } : undefined}>
            <Ticket kitchen={b} d={d} log={state.log} now={now} ready={live && !moving && canSend(b, state, d)} lit={glow} off={!live} onClick={() => show.current?.tap(d)} />
          </motion.div>
        ))}
      </div>

      {phase !== 'cant' && <div className="mx-auto mt-2 flex min-h-14 max-w-[430px] items-center gap-2">
        <Mascot mood={end ? (end.t! > b.time ? 'oops' : 'party') : msg ? 'think' : 'focus'} size={44} />
        <p className="flex-1 text-[15px] font-bold leading-snug" aria-live="polite">{end ? `Ready at ${clock(b, end.t!)}.` : msg || line}</p>
        {live && <Btn tone="white" depth={4} silent disabled={!st.moves} onClick={undo} className="shrink-0 !px-4 !py-2 text-base">Undo</Btn>}
      </div>}
      {phase === 'cant' && (
        <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
          <Card className="mt-4">
            <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
            <Count kitchen={b} />
            <div className="mt-4 text-center"><Btn onClick={() => { finish(null); setCelebrate(true) }} className="min-w-48">Collect stars</Btn></div>
          </Card>
        </motion.div>
      )}
      {live && <div className="mx-auto mt-1 grid max-w-[430px] grid-cols-2 gap-x-3 gap-y-2.5">
        <Btn tone="sun" depth={5} silent disabled={!next} onClick={letRun} className={`!py-2.5 text-base ${point === 'wait' ? 'outline-4 outline-violet' : ''}`}>{next ? `Wait ${next.t - state.t} min` : 'Wait'}</Btn>
        <HintBtn step={hint} ready={tried} unit="step" onHint={nextHint} disabled={moving} />
        {level.impossible > 0 && <CantBtn onClick={claimCant} disabled={wrongClaim || moving} className="col-span-2 !py-2.5" />}
      </div>}
      {capped && live && <p className="mt-2 text-center text-sm font-semibold text-muted">Up to {CAPPED_STARS} stars in this kitchen now.</p>}
      <div ref={foot} />
      <p className="mt-4 text-center text-sm font-semibold text-muted">Tap a dish or its ticket{solid && ', or grab the dish and throw it. Drag sideways to look round'}. The clock only runs when nothing can go, or when you tap Wait. Tap the kitchen to hurry it.</p>

      <Strategy mode="kitchen">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start by adding up each station. If the knife has 18 minutes of work, dinner takes at least 18 minutes, because it can only chop one dish at a time. The station with the biggest sum is the <b>bottleneck</b>.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A minute the bottleneck stands idle is gone for good. A minute any other station stands idle may cost nothing. So plan backwards from the bottleneck: which dish must be ready for it, and when?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The start and the end matter too. The bottleneck can't begin until some dish reaches it, and after its last dish there may be more to do elsewhere. Send first a dish that gets there soon. Send last a dish with little left to do afterwards.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Sometimes a free station should wait. If you start a long job now, a dish that is ready in one minute gets stuck behind it. Letting that one through first can be worth the minute.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Factories, hospitals and computers face the same puzzle every day. It is called job-shop scheduling, and with many jobs nobody knows a quick way to always find the best order.</p>
      </Strategy>
    </div>
  )
}
