import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { FilmSet, FilmStrips, SHAPE } from '../components/PastMePieces'
import PastMeHowTo from '../components/PastMeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import {
  advise, dest, flood, generate, levelKey, LEVELS, play, record, RULES, shutDoor, starsFor, stuckGates, WAIT, xpForBoard, type Board, type Level,
} from '../lib/pastme'
import { CAPPED_STARS, gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Past Me, the Film design: you are Pi on a film set. Walk, rewind, then walk
 * again while your earlier takes repeat themselves and hold the doors. Each
 * self is a strip of film under one playhead, so time can be dragged and any
 * take recorded again. The rules, par and the room maker live in
 * src/lib/pastme.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:pastme:level'

export default function PastMe() {
  const [run, setRun] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level, board: generate(level), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(e => ({ level, board: generate(level, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, R = RULES[level]
  const help = useHowTo('pastme')
  const retry = useRetry(board, () => setRound(r => r + 1))

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · ROOM ${n}`} paused={help.open} onHelp={help.show} onNext={() => deal(level, false)} retry={retry}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('pastme'); deal(level, false) }} newLabel="New room" tone="orange"
        info={<span className="whitespace-nowrap">{R.selves} of you · par {parRange(R.par)}{R.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <PastMeHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Plan = { walks: number[][]; cur: number; t: number }
/** play: you act. watch: this take plays back. rewind: everyone walks backwards. won, then final: the whole plan replays. cant: the reveal. */
type Phase = 'play' | 'watch' | 'rewind' | 'won' | 'final' | 'cant'
const EMPTY: Plan = { walks: [[]], cur: 0, t: 0 }
/** Milliseconds per turn when the film plays by itself. */
const FRAME = 170

function Game({ board: b, kicker, paused, onHelp, onNext, retry, picker }: { board: Board; kicker: string; paused: boolean; onHelp: () => void; onNext: () => void; retry: Retry; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [plan, setPlan] = useState<Plan>(EMPTY)
  const [hist, setHist] = useState<Plan[]>([])
  const [phase, setPhase] = useState<Phase>('play')
  const [msg, setMsg] = useState('')
  const [rattle, setRattle] = useState<{ cell: number; id: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [advice, setAdvice] = useState<ReturnType<typeof advise> | null>(null)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [turns, setTurns] = useState(0)
  const [spread, setSpread] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const started = useRef<number | null>(null)

  const { walks, cur, t } = plan
  const span = Math.max(t, ...walks.map(w => w.length))
  const rep = useMemo(() => play(b, walks, span), [b, walks, span])
  const now = rep.at.slice(0, cur + 1).map(a => a[t]), me = now[cur]
  const held = b.gates.map(g => now.includes(g.pad)), heldKey = held.join()
  const rounds = useMemo(() => flood(b), [b])
  const live = phase === 'play' || phase === 'watch'
  const capped = gaveMove(hint) || wrongClaim
  const showPar = RULES[b.level].impossible === 0 || wrongClaim || phase === 'won' || phase === 'final'

  // Once you move, the tab bar goes and the board scrolls up, so the set, the film and the keys share one screen.
  // It stays that way for the room, so an undo back to turn 0 doesn't drop the tab bar onto the buttons.
  const top = useRef<HTMLDivElement>(null), [under, setUnder] = useState(false), busy = (under || phase === 'cant') && !celebrate
  useImmersive(busy)
  useEffect(() => { if (busy) top.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }) }, [busy, reduce])

  // Doors speak when they change.
  const was = useRef(heldKey)
  useEffect(() => {
    if (heldKey === was.current) return
    const old = was.current.split(',')
    was.current = heldKey
    if (phase === 'rewind' || (t === 0 && phase === 'final')) return
    if (heldKey.split(',').some((h, i) => h === 'true' && old[i] !== 'true')) sfx.pastOpen(); else sfx.pastShut()
  }, [heldKey, phase, t])

  const finish = useCallback((score: number, stars: number, how: { par?: boolean; proved?: boolean }) => {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('pastme', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }, [b.level, capped, retry.paid])

  // Out!
  useEffect(() => {
    if (me !== b.exit || !live) return
    setTurns(t); setPhase('won'); setMsg(''); setAdvice(null)
    sfx.pastOut(cur + 1); buzz(60)
    if (!reduce) blast(0.7)
    finish(t, starsFor(t, b.par, capped), { par: b.par !== null && t <= b.par && !capped })
  }, [me, live, b, t, cur, reduce, capped, finish])

  // Everything that moves by itself.
  useEffect(() => {
    let id = 0
    const go = (ms: number, f: () => void) => { id = window.setTimeout(f, ms) }
    const turn = (d: number) => setPlan(p => ({ ...p, t: p.t + d }))
    if (phase === 'rewind') {
      if (t > 0 && !reduce) go(Math.min(40, 380 / span), () => turn(-1))
      else go(0, () => { setPlan(p => ({ walks: p.walks[p.cur + 1] ? p.walks : [...p.walks, []], cur: p.cur + 1, t: 0 })); setPhase('play') })
    } else if (phase === 'watch') {
      if (t < walks[cur].length) go(FRAME, () => turn(1)); else go(0, () => setPhase('play'))
    } else if (phase === 'won') go(900, () => { setPlan(p => ({ ...p, t: 0 })); setPhase('final') })
    else if (phase === 'final') {
      if (t < turns) go(t === 0 ? 450 : FRAME, () => turn(1)); else go(900, () => setCelebrate(true))
    } else if (phase === 'cant' && spread < rounds.length) go(spread ? 800 : 200, () => { sfx.pastSpread(spread); setSpread(k => k + 1) })
    return () => clearTimeout(id)
  }, [phase, t, span, walks, cur, turns, reduce, spread, rounds.length])

  const save = () => { setHist(h => [...h, plan]); setAdvice(null) }

  const move = (m: number) => {
    if (!live) return
    setPhase('play')
    const to = dest(b, me, m)
    if (to === null) { sfx.bump(); buzz(8); return }
    const g = shutDoor(b, me, to, now.slice(0, cur))
    if (g >= 0) {
      sfx.pastLocked(); buzz(12); setRattle(r => ({ cell: to, id: (r?.id ?? 0) + 1 }))
      setMsg(`Shut. An earlier you has to be on the ${SHAPE[g]} pad${cur ? ' right now' : ''}.`)
      return
    }
    started.current ??= performance.now(); setUnder(true)
    save(); setMsg(''); sfx.pastStep(cur + 1)
    setPlan({ walks: walks.map((w, i) => (i === cur ? record(w, rep.jam[cur], t, m) : w)), cur, t: t + 1 })
  }
  const undo = () => {
    if (!live || !hist.length) return
    sfx.tap(); setPhase('play'); setPlan(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg(''); setAdvice(null)
  }
  const canRewind = live && cur + 1 < b.selves && walks[cur].length > 0
  const rewind = () => { if (!canRewind) return; save(); sfx.pastRewind(); buzz(20); setMsg(''); setPhase('rewind') }
  const scrub = (x: number) => {
    const v = Math.max(0, Math.min(span, x))
    if (!live || v === t) return
    setPhase('play'); sfx.tap(); setAdvice(null); setPlan(p => ({ ...p, t: v }))
  }
  const pick = (i: number) => {
    if (!live || i >= walks.length || i === cur) return
    save(); sfx.tap(); setPhase('play'); setPlan(p => ({ ...p, cur: i, t: 0 }))
    setMsg(i < walks.length - 1 ? `Take ${i + 1} again. Drag to where it should change, then step to record over the rest.` : '')
  }
  const watch = () => { if (!live) return; sfx.tap(); setAdvice(null); setPlan(p => ({ ...p, t: 0 })); setPhase('watch') }
  const restart = () => { sfx.tap(); markTried('pastme'); setPlan(EMPTY); setHist([]); setPhase('play'); setMsg(''); setAdvice(null); was.current = b.gates.map(() => false).join() }

  const claimCant = () => {
    if (!live) return
    markTried('pastme'); setAdvice(null)
    if (b.par === null) { setPhase('cant'); setMsg(''); sfx.correct(3); return }
    sfx.wrong(); buzz(80); setPhase('play'); setWrongClaim(true)
    setMsg(`It can be done, in ${b.par} turns. Max ${CAPPED_STARS} stars now.`)
  }

  const nextHint = () => {
    if (!live || (!hist.length && !hint) || hint >= HINT_STEPS) return
    markTried('pastme'); setPhase('play')
    const h = hint + 1
    setHint(h)
    if (h === 1) { setMsg('Work backwards from OUT. Which door comes last on the way there, and who will be standing on its pad?'); return }
    if (h === 2) { setMsg('Green is everywhere you can stand before any door opens. The first job is on a ringed pad.'); return }
    if (b.par === null) { setMsg('No step gets anyone out of here. Look at which pad is out of reach, and why.'); return }
    const a = advise(b, walks, cur, t)
    setAdvice(a)
    setMsg(a.do === 'move' ? (a.move === WAIT ? 'Wait here for a turn.' : 'The green arrow is the best next step.')
      : a.do === 'rewind' ? 'This take has done its job. Rewind now.'
        : a.self === cur ? 'This take has gone wrong. Drag back or undo, and try another way.' : `Take ${a.self + 1} can't help enough. Tap its face and record it again.`)
  }

  // Keyboard: arrows step, space waits, Z undoes, R rewinds, comma and full stop move through time.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target as Element, k = e.key.toLowerCase()
      const d = ({ arrowup: 0, arrowright: 1, arrowdown: 2, arrowleft: 3 } as Record<string, number>)[k]
      if (d !== undefined) {
        e.preventDefault()
        // On the film itself, left and right move the playhead.
        if (el.closest?.('[role=slider]') && d % 2) scrub(t + (d === 1 ? 1 : -1)); else move(d)
      } else if (k === ' ' && !el.closest?.('button, a')) { e.preventDefault(); move(WAIT) }
      else if (k === 'z') undo()
      else if (k === 'r') rewind()
      else if (k === ',') scrub(t - 1)
      else if (k === '.') scrub(t + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const proved = phase === 'cant'
    return (
      <Celebrate stars={won.stars} rang={!proved} perfect={won.stars === 3} reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'party' : 'proud'} headline={proved ? "Can't be done!" : 'You got you out!'}
        sub={proved ? 'Not even with a hundred of you.' : b.par !== null && turns > b.par ? `Par is ${b.par}. Who was waiting too long?` : 'Right on par'}
        onAgain={onNext} againLabel="Next room"
        {...parResult({ moves: turns, par: b.par, stars: won.stars, xp: xpForBoard(b.level, won.stars), unit: 'turn' }, retry, 'Retry this room')}
        tiles={<>
          <PopTile label="TURNS" tone="orange">{proved ? '–' : turns}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">{proved ? 'How can you be sure?' : `Why ${b.selves === 2 ? 'two' : 'three'} of you?`}</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">
            {proved
              ? 'Give yourself the best chance: leave a self on every pad anyone can reach, for good. Those doors are now always open. If OUT is still cut off, no timing and no extra selves can help, because the only pads left are behind doors that need them.'
              : `A door is open only while its pad is held, so whoever goes through needs somebody else on the pad at that moment. One self fewer can't manage it here. Every self moves in the same turn, so what costs you is not the number of walks but the longest wait. Par is ${b.par}: the computer tried every place all of you could be.`}
          </p>
        </Card>
      </Celebrate>
    )
  }

  const next = cur + 1, line = msg || (phase === 'won' || phase === 'final' ? 'And now, all of you together!'
    : phase === 'rewind' ? 'Back to the start…'
      : t === 0 && cur === 0 ? `Reach OUT. There can be ${b.selves} of you.`
        : t === 0 ? `Take ${next}. Your earlier ${cur === 1 ? 'self walks' : 'selves walk'} again as you move.`
          : next === b.selves ? 'This is your last take. Make for OUT.' : 'Park somewhere useful, then tap Next take.')
  const shown = phase === 'cant' ? rounds.slice(0, spread) : hint >= 2 && live ? rounds.slice(0, 1) : []
  const stuck = phase === 'cant' && spread >= rounds.length ? stuckGates(b) : []
  const lit = new Set(shown.flat())
  const arrow = live && advice?.do === 'move' ? dest(b, me, advice.move) : null
  const showing = phase === 'won' || phase === 'final'

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Past Me" sub="Get out with help from your earlier takes." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={top} className="mb-2 flex scroll-mt-2 items-center justify-between rounded-3xl bg-card px-4 py-1.5 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Take <b className="num text-lg text-ink">{cur + 1}/{b.selves}</b></span>
        <span className="text-sm font-extrabold text-muted">Turn <b className={`num text-lg ${showPar && b.par !== null && t > b.par ? 'text-bad' : 'text-ink'}`}>{t}</b></span>
        {/* Hidden while "Can't be done" is still an answer: a missing par would give an impossible room away. */}
        <span className="text-sm font-extrabold text-muted">Par <b className="num text-lg text-ink">{showPar ? b.par : '?'}</b></span>
        <button type="button" aria-label="Start this room again" disabled={!live} onClick={restart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-50"><Icon name="refresh" size={20} /></button>
      </div>

      <FilmSet room={b} now={now} open={phase === 'cant' ? b.gates.map(g => lit.has(g.pad)) : held} out={showing && t === turns} burst={phase === 'won'}
        rounds={shown} stuck={stuck} ring={hint >= 2 && live ? b.gates.flatMap((g, i) => (rounds[0].includes(g.pad) ? [i] : [])) : []}
        arrow={arrow} rattle={rattle} rewinding={phase === 'rewind'} hideSelves={phase === 'cant'} reduce={reduce}
        label={`${b.n} by ${b.n} film set. Take ${cur + 1} of ${b.selves}, turn ${t}. You are in row ${Math.floor(me / b.n) + 1}, column ${(me % b.n) + 1}.`}
        onSwipe={move} onTap={c => { const m = [0, 1, 2, 3, WAIT].find(x => dest(b, me, x) === c); if (m !== undefined) move(m) }} />

      {phase !== 'cant' && <p className="mx-auto mt-2.5 grid min-h-11 max-w-[400px] place-items-center px-2 text-center text-[15px] font-bold leading-snug" aria-live="polite">{line}</p>}

      {phase === 'cant'
        ? spread >= rounds.length && <Proof shapes={stuck.map(i => SHAPE[i])} onCollect={() => { finish(0, starsFor(0, null, capped), { proved: true }); setCelebrate(true) }} />
        : <>
          <FilmStrips room={b} walks={walks} rep={rep} cur={cur} t={t} span={span} reduce={reduce} onScrub={scrub} onPick={pick} glow={advice?.do === 'redo' ? advice.self : null} />
          {showing
            ? <Btn tone="white" className="mx-auto mt-5 block" onClick={() => setCelebrate(true)}>Skip</Btn>
            : <div className="mt-3 flex items-center gap-4">
              <div className="grid shrink-0 grid-cols-3 gap-1.5">
                <span /><Arrow d={0} onClick={() => move(0)} disabled={!live} /><span />
                <Arrow d={3} onClick={() => move(3)} disabled={!live} />
                <Btn tone="white" depth={4} silent disabled={!live} onClick={() => move(WAIT)} className="grid size-12 place-items-center !p-0 text-sm">Wait</Btn>
                <Arrow d={1} onClick={() => move(1)} disabled={!live} />
                <span /><Arrow d={2} onClick={() => move(2)} disabled={!live} /><span />
              </div>
              <div className="grid min-w-0 flex-1 content-center gap-2">
                <Btn tone="sun" depth={5} silent disabled={!canRewind} onClick={rewind} className={`!px-2 py-3 text-base leading-tight ${advice?.do === 'rewind' ? 'outline-4 outline-mint' : ''}`}>◀◀ Next take</Btn>
                <div className="grid grid-cols-2 gap-2">
                  <Btn tone="white" depth={4} silent disabled={!live || !hist.length} onClick={undo} className="!px-1 py-2 text-sm">Undo</Btn>
                  <Btn tone="white" depth={4} silent disabled={!live || !walks[cur].length} onClick={watch} className="!px-1 py-2 text-sm">Play</Btn>
                </div>
              </div>
            </div>}
          {!showing && <div className="mt-3 grid grid-cols-2 gap-3">
            <HintBtn step={hint} ready={hist.length > 0} unit="turn" onHint={nextHint} disabled={!live} className={RULES[b.level].impossible ? '' : 'col-span-2'} />
            {RULES[b.level].impossible > 0 && <CantBtn onClick={claimCant} disabled={!live || wrongClaim} />}
          </div>}
        </>}
      <p className="mt-4 text-center text-sm font-semibold text-muted">Swipe or tap a square next to you to step. Drag the film to move through time, or tap a face to record that take again.</p>

      <Strategy mode="pastme">
        <p className="mt-2 font-semibold leading-relaxed text-body">Think backwards. To reach OUT you go through a last door, so somebody must be standing on its pad at that moment. That somebody can only be an earlier you. How did they get there? If that took a door too, someone even earlier was holding it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then think about when. Everyone moves in the same turn, so waiting is the only waste. A self can hold one pad, slip off as you clear the door, and be on the next pad as you arrive. Line up the coloured frames on the film: a door's colour on an early strip has to cover the turn you step into that door.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Can it be done at all? Pretend you have as many selves as you like and leave one on every pad you can reach. If a pad you need is still behind its own door, or two pads are behind each other's, nothing will ever open them.</p>
      </Strategy>
    </div>
  )
}

function Proof({ shapes, onCollect }: { shapes: string[]; onCollect: () => void }) {
  return (
    <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
      <Card className="mt-4 text-center">
        <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
        <p className="mx-auto mt-2 max-w-[40ch] font-semibold leading-relaxed text-body">
          The colour is everywhere anyone could ever stand. Each time it reaches a pad, a self can wait there, that door opens, and it spreads on. It stops here: {shapes.length === 1
            ? <>the <b>{shapes[0]}</b> pad is behind its own door.</>
            : <>the <b>{shapes.join(' and ')}</b> pads are behind doors that only they can open.</>}
        </p>
        <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
      </Card>
    </motion.div>
  )
}

function Arrow({ d, onClick, disabled }: { d: number; onClick: () => void; disabled: boolean }) {
  return (
    <Btn tone="orange" depth={4} silent disabled={disabled} onClick={onClick} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]} className="grid size-12 place-items-center !p-0">
      <svg viewBox="0 0 24 24" width="22" height="22" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
}
