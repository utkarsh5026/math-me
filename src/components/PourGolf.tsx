import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from './ui'
import { HoldBtn } from './PuzzleKit'
import Celebrate, { blast, Burst, PopTile } from './Celebrate'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Jug, Station } from './PourPieces'
import { CourseMap, Cup, Fairway, ScoreStamp } from './GolfPieces'
import GolfHowTo from './GolfHowTo'
import { HowToBtn } from './HowTo'
import { capsOf, hasTarget, into, solve, starsFor, step, targetOf, xpForBoard, type Move } from '../lib/pour'
import {
  counts, course, coursePar, holeKey, holeScore, HOLES, mergeRewards, nextHole, parseProgress, record, replay, roundTotal,
  shareLine, totalLabel, type Card as Scores, type Hole, type Progress,
} from '../lib/pourGolf'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { dayKey } from '../lib/dates'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pour's Golf level (docs/hooks/pour.md, pour-2), the Course look: today's
 * course is nine ordinary Pour boards, the same for everyone on the same day.
 * Every move is a stroke and each hole is scored against its exact par, so a
 * perfect round is E (even). A course map shows the nine flags and the ball
 * rolls to the next one after each hole; a fairway bar shows strokes against
 * the flag at par. The first round of the day is the scored one (XP per hole,
 * as a normal board); after that the course can be played again for
 * practice. A round in progress is saved, so leaving the page loses nothing.
 * The course and scoring live in src/lib/pourGolf.ts.
 */

/** Today's round in progress and the day's scored card. */
const PROGRESS_KEY = 'mathme:pour:golf'
/** Golf's How to play opens by itself the first time Golf is picked. */
const HOWTO_KEY = 'mathme:pour:golf:howto'

function load(day: string): Progress {
  try { return parseProgress(localStorage.getItem(PROGRESS_KEY), day) } catch { return parseProgress(null, day) }
}
function save(p: Progress) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify(p)) } catch { /* storage disabled: the round lasts this visit */ }
}

const oversOf = (holes: readonly Hole[], card: Scores) => card.map((v, i) => (v === null ? null : holeScore(v, holes[i].par)))

export default function PourGolf<P extends string>({ picks, onPick }: { picks: readonly P[]; onPick: (p: P) => void }) {
  const day = useMemo(() => dayKey(), [])
  const holes = useMemo(() => course(day), [day])
  const [prog, setProg] = useState(() => load(day))
  /** The hole on screen. It stays on a finished hole until the player walks to the next tee. */
  const [showing, setShowing] = useState(() => nextHole(load(day).card))
  /** Rewards from the scored holes played this visit, added up at the round's end. */
  const [rewards, setRewards] = useState<Reward[]>([])
  const [collect, setCollect] = useState(false)
  const [round, setRound] = useState(0)
  const [help, setHelp] = useState(() => loadPref<number>(HOWTO_KEY, 0, [0, 1]) === 0)
  const closeHelp = () => { setHelp(false); savePref(HOWTO_KEY, 1) }
  // The hole-out lands after an animation, so it reads the latest progress from a ref, not from the render that started it.
  const latest = useRef(prog)
  const update = (p: Progress) => { latest.current = p; save(p); setProg(p) }

  const holed = (i: number, strokes: number, helped: boolean, ms: number) => {
    const prog = latest.current
    if (counts(prog)) {
      const h = holes[i], stars = starsFor(strokes, h.par, helped)
      const reward = completeOther('pour', { correct: 1, attempted: 1, durationMs: ms, score: strokes, xp: xpForBoard(h.level, stars), tag: holeKey(day, i), stars, helped, par: strokes <= h.par && !helped })
      setRewards(r => [...r, reward])
    } else markTried('pour')
    update(record(prog, i, strokes))
  }
  const walk = () => { setShowing(s => Math.min(s + 1, HOLES)); setRound(r => r + 1) }
  const again = () => { const p = replay(latest.current); update(p); setShowing(0); setRewards([]); setCollect(false); setRound(r => r + 1) }

  const practice = prog.practice
  const merged = useMemo(() => mergeRewards(rewards), [rewards])
  const parSum = coursePar(holes)
  const atEnd = showing >= HOLES

  if (collect && merged) return (
    <Celebrate reward={merged} kicker={`POUR GOLF · ${day}`} mood={roundTotal(holes, prog.scored ?? prog.card) === 0 ? 'party' : 'proud'}
      headline={totalLabel(roundTotal(holes, prog.scored ?? prog.card))} sub="Today's round is on the card. A new course comes tomorrow."
      onAgain={() => { setCollect(false); setRewards([]) }} againLabel="Back to the card"
      tiles={<>
        <PopTile label="STROKES" tone="sun">{(prog.scored ?? []).reduce((a, v) => a + v, 0)}</PopTile>
        <PopTile label="PAR" tone="sky">{parSum}</PopTile>
        <PopTile label="PARS" tone="mint">{oversOf(holes, prog.scored ?? prog.card).filter(v => v === 0).length}/{HOLES}</PopTile>
      </>} />
  )

  const overs = oversOf(holes, prog.card)
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pour" sub="Today's course: nine holes, and every move is a stroke." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <div className="mb-2 flex justify-center"><Segmented value={'Golf' as P} onChange={onPick} options={picks.map(l => ({ v: l, label: l }))} /></div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-muted">
        <span className="whitespace-nowrap">9 holes · Course par {parSum}</span>
        {prog.scored && <span className="whitespace-nowrap">Today's score: {totalLabel(roundTotal(holes, prog.scored))}</span>}
        {practice && <span className="whitespace-nowrap rounded-full bg-lilac px-2 text-deep">Practice round</span>}
      </div>

      {atEnd
        ? <RoundEnd holes={holes} card={prog.card as number[]} scored={prog.scored} practice={practice} day={day}
            canCollect={!!merged && !practice} onCollect={() => setCollect(true)} onAgain={again} />
        : <HolePlay key={round} hole={holes[showing]} n={showing} overs={overs} practice={practice}
            onHoled={(s, helped, ms) => holed(showing, s, helped, ms)} onNext={walk} />}

      <AnimatePresence>{help && <GolfHowTo onClose={closeHelp} />}</AnimatePresence>
    </div>
  )
}

// ---------- one hole ----------

const JUG_HEIGHT = 160

function HolePlay({ hole, n, overs, practice, onHoled, onNext }: {
  hole: Hole; n: number; overs: (number | null)[]; practice: boolean
  onHoled: (strokes: number, helped: boolean, ms: number) => void; onNext: () => void
}) {
  const { board, par: p, level } = hole
  const caps = useMemo(() => capsOf(board), [board]), target = targetOf(board)
  const unit = JUG_HEIGHT / Math.max(...caps), trio = caps.length === 3

  const [s, setS] = useState<number[]>(caps.map(() => 0))
  const [moves, setMoves] = useState(0)
  const [penalty, setPenalty] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [pouring, setPouring] = useState<{ from: number; to: number } | null>(null)
  const [oops, setOops] = useState<{ i: number; n: number } | null>(null)
  const [nudge, setNudge] = useState(0)
  const [hint, setHint] = useState(false)
  const [msg, setMsg] = useState('')
  /** 'glow' while the target jug shines, 'cup' once the ball drops. */
  const [stage, setStage] = useState<null | 'glow' | 'cup'>(null)
  const [final, setFinal] = useState(0)
  const live = useRef(s), over = useRef(false), timers = useRef<number[]>([]), winces = useRef(0)
  const started = useRef<number | null>(null), helped = useRef(false), count = useRef({ moves: 0, penalty: 0 })
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const strokes = stage === 'cup' ? final : moves + penalty
  useImmersive(strokes > 0 && stage === null)

  function act(m: Move, pi = false) {
    if (over.current) return
    const nx = step(caps, live.current, m)
    if (!nx) {
      sfx.wrong(); buzz(40)
      const w = ++winces.current; setOops({ i: m.i, n: w }); later(() => setOops(o => (o?.n === w ? null : o)), 700)
      setMsg(m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.')
      return
    }
    started.current ??= performance.now()
    live.current = nx; setS(nx); setSel(null); setMsg(pi ? 'Pi played that one: +1 penalty stroke.' : '')
    const c = count.current
    c.moves += 1; if (pi) c.penalty += 1
    setMoves(c.moves); setPenalty(c.penalty)
    if (m.k === 'fill') sfx.fill(); else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); sfx.swallow(); setPouring({ from: m.i, to: into(m) }); later(() => setPouring(null), 450); if (nx[into(m)] === caps[into(m)]) sfx.brim() }
    if (hasTarget(nx, target)) {
      over.current = true
      const total = c.moves + c.penalty, ms = performance.now() - (started.current ?? performance.now())
      setFinal(total); setStage('glow')
      later(() => {
        setStage('cup'); sfx.cup(); onHoled(total, helped.current, ms)
        if (total <= p) later(() => { sfx.par(); blast(0.35) }, 350)
      }, 700)
    }
  }
  const tapJug = (i: number) => {
    if (stage) return
    if (sel === null) { setSel(i); sfx.tap(); setMsg('Now tap the tap, the sink or the other jug.') }
    else if (sel === i) { setSel(null); setMsg('') }
    else act({ k: 'pour', i: sel, j: i })
  }
  const station = (k: 'fill' | 'empty') => {
    if (stage) return
    if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.'); return }
    act({ k, i: sel })
  }
  const piMove = () => {
    if (stage) return
    const m = solve(caps, live.current, target)?.[0]
    if (!m) return
    helped.current = true; act(m, true)
  }
  const restart = () => {
    if (stage) return
    sfx.tap(); live.current = caps.map(() => 0); setS(live.current); setSel(null)
    setMsg('Jugs back to empty. Your strokes stay on the card.')
  }
  useEffect(() => {
    if (sel === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setMsg('') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel])

  const next = hint && !stage ? solve(caps, s, target)?.[0] ?? null : null
  const d = holeScore(strokes, p)
  return (
    <div onClick={e => { if (sel !== null && !(e.target as Element).closest('button')) { setSel(null); setMsg('') } }}>
      <CourseMap overs={overs} current={n} />
      <Card className="relative mt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold tracking-wide text-muted">HOLE {n + 1} · {level.toUpperCase()}{n === HOLES - 1 ? ' · SIGNATURE' : ''}{practice ? ' · PRACTICE' : ''}</div>
            <div className="mt-0.5 inline-block rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
          </div>
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            <span>Strokes <motion.b key={strokes} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="num inline-block font-display text-lg text-ink">{strokes}</motion.b></span>
            <span>Par <b className="num font-display text-lg text-ink">{p}</b></span>
            <button type="button" aria-label="Restart the hole (strokes stay)" disabled={!!stage} onClick={restart} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
          </div>
        </div>
        <Fairway strokes={strokes} par={p} />

        <div className="mt-3 flex flex-col gap-3">
          <Station kind="faucet" active={sel !== null || next?.k === 'fill'} nudge={nudge} onClick={() => station('fill')} />
          <div className={`flex items-end justify-center ${trio ? 'gap-3' : 'gap-8'}`} style={{ minHeight: JUG_HEIGHT + 30 }}>
            {caps.map((c, i) => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i}
                aria-label={`${c} litre jug holding ${s[i]} litres${sel === i ? ', picked up' : ''}`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={c} amount={s[i]} unit={unit} width={trio ? 68 : 80} lifted={sel === i} tilt={pouring?.from === i ? (pouring.to > i ? 24 : -24) : 0}
                  glow={!!stage && s[i] === target} pulse={!!next && sel === null && (next.i === i || (next.k === 'pour' && into(next) === i))}
                  look={i === 0 ? 1 : i === caps.length - 1 ? -1 : 0} flow={pouring?.from === i ? 'out' : pouring?.to === i ? 'in' : null} oops={oops?.i === i}
                  end={stage ? (s[i] === target ? 'won' : 'cheer') : null} />
                <span className="num mt-1 font-display text-xl font-bold leading-none">{s[i]} L</span>
                <span className="text-sm font-bold text-muted">holds {c}</span>
              </button>
            ))}
          </div>
          <Station kind="sink" active={sel !== null || next?.k === 'empty'} nudge={nudge} onClick={() => station('empty')} />
        </div>

        <p className="mt-2 min-h-6 text-center font-bold text-muted" aria-live="polite">
          {msg || (strokes === 0 ? `Make ${target} L in any jug. Tap a jug, then the tap, the sink or the other jug.` : '')}
        </p>

        {!stage && <div className="mt-2 flex gap-3">
          {!hint
            ? <Btn tone="white" depth={5} className="min-w-0 flex-1 px-3 text-base" disabled={strokes < 1} onClick={() => { setHint(true); setMsg('The glowing pieces show the next move. Free.') }}>
                <Icon name="lightbulb" size={18} className="mr-1 inline" />{strokes < 1 ? 'Hint after 1 stroke' : 'Hint (free)'}
              </Btn>
            : <HoldBtn onDone={piMove}>Hold: Pi plays it (+1 stroke)</HoldBtn>}
        </div>}

        <AnimatePresence>
          {stage === 'cup' && <HoleOut strokes={strokes} par={p} last={n === HOLES - 1} onNext={onNext} />}
        </AnimatePresence>
        {stage === 'cup' && d === 0 && <span className="pointer-events-none absolute left-1/2 top-1/2"><Burst color="#22c493" r={70} n={14} /></span>}
      </Card>
    </div>
  )
}

/** The hole-out moment: the ball drops into the cup, the hole's score stamps in, and one button walks on. */
function HoleOut({ strokes, par: p, last, onNext }: { strokes: number; par: number; last: boolean; onNext: () => void }) {
  const d = holeScore(strokes, p)
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-3xl p-5 text-center" style={{ background: 'color-mix(in srgb, var(--color-card) 92%, transparent)' }}>
      <Cup over={d} />
      <ScoreStamp over={d} />
      <p className="mt-2 font-semibold text-muted">{strokes} {strokes === 1 ? 'stroke' : 'strokes'} · par {p}{d === 0 ? '. Perfect hole.' : '.'}</p>
      <Btn tone="mint" className="mt-3 min-w-48" onClick={onNext} autoFocus>{last ? 'See your card' : 'Walk to the next tee'}</Btn>
    </motion.div>
  )
}

// ---------- the end of the round ----------

function RoundEnd({ holes, card, scored, practice, day, canCollect, onCollect, onAgain }: {
  holes: Hole[]; card: number[]; scored: number[] | null; practice: boolean; day: string
  canCollect: boolean; onCollect: () => void; onAgain: () => void
}) {
  const still = !!useReducedMotion()
  const overs = card.map((v, i) => holeScore(v, holes[i].par))
  const sum = overs.reduce((a, v) => a + v, 0), parSum = coursePar(holes)
  const pars = overs.filter(v => v === 0).length, bogeys = overs.filter(v => v === 1).length, worse = overs.length - pars - bogeys
  const today = scored ?? card
  const line = shareLine(day, holes, today)
  const [copied, setCopied] = useState<null | 'ok' | 'no'>(null)
  const played = useRef(false)
  useEffect(() => {
    if (played.current) return
    played.current = true
    if (sum === 0) { sfx.levelUp(); if (!still) blast(1.2) } else sfx.win()
  }, [sum, still])
  const copy = async () => {
    try { await navigator.clipboard.writeText(line); setCopied('ok') } catch { setCopied('no') }
  }
  return (
    <Card className="flex flex-col items-center text-center">
      <motion.div initial={still ? false : { y: 30, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 13 }}>
        <Mascot mood={sum === 0 ? 'party' : sum <= 3 ? 'proud' : 'encourage'} size={96} loop={sum === 0} />
      </motion.div>
      <div className="text-xs font-extrabold tracking-wide text-muted">{practice ? 'PRACTICE ROUND' : "TODAY'S ROUND"}</div>
      <motion.div initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 400, damping: 14 }}
        className="num font-display text-6xl font-bold" style={{ color: sum === 0 ? '#22c493' : 'var(--color-ink)' }}>{totalLabel(sum)}</motion.div>
      <p className="font-bold text-muted">{sum === 0 ? 'A perfect round: par on every hole.' : `${parSum + sum} strokes on a par ${parSum} course.`}</p>
      <p className="mb-3 text-sm font-bold text-muted">{pars} par · {bogeys} bogey · {worse} worse</p>
      <div className="w-full"><CourseMap overs={overs} current={HOLES} /></div>
      {practice && scored && <p className="mt-2 text-sm font-bold text-muted">Practice doesn't change today's score: {totalLabel(roundTotal(holes, scored))}.</p>}

      <div className="mt-4 w-full rounded-2xl border-2 border-dashed border-line bg-soft p-3">
        <pre className="whitespace-pre-wrap font-display text-sm font-bold text-ink">{line}</pre>
        <Btn tone="white" depth={4} className="mt-2 px-4 text-base" onClick={copy}>{copied === 'ok' ? 'Copied' : 'Copy to share'}</Btn>
        {copied === 'no' && <p className="mt-1 text-sm font-bold text-muted">Couldn't copy here. Select the text above instead.</p>}
      </div>
      <div className="mt-4 grid w-full gap-2.5">
        {canCollect && <Btn tone="mint" onClick={onCollect}>Collect XP</Btn>}
        <Btn tone="white" depth={5} onClick={onAgain}>Play the course again (practice)</Btn>
        <p className="text-sm font-bold text-muted">A new course comes tomorrow.</p>
      </div>
    </Card>
  )
}
