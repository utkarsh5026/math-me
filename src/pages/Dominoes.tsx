import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { DominoStill, Tally } from '../components/DominoesPieces'
import DominoStage, { FRESH, type Now } from '../components/DominoStage'
import { LINE_MAX, piBehind, type DominoShow, type Tell } from '../components/dominoShow'
import DominoesHowTo from '../components/DominoesHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import {
  bestKey, deal, judge, levelKey, LEVELS, lineOn, missWords, proofWords, RULES, squares, starsForBoard, xpForBoard,
  type Deal, type Level, type Verdict,
} from '../lib/dominoes'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import { dayKey, formatMs } from '../lib/dates'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Dominoes: cover every square of a board with holes using dominoes, or
 * prove it can't be done by marking the area that can't be covered. The
 * rules live in src/lib/dominoes.ts; the tray, the dominoes and
 * the big run at the end in src/components/dominoShow.ts.
 */

/** The new best has a sound of its own; the chain has already said the rest. */
const VOICE = { best: sfx.dominoBest }

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:dominoes:level'

export default function Dominoes() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, deal: deal(l), n: 1, round: 0 }
  })
  const help = useHowTo('dominoes')
  const next = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(r => ({ level: l, deal: deal(l), n: fresh ? 1 : r.n + 1, round: r.round + 1 }))
  }
  const { level, n, round } = run
  const R = RULES[level]
  return <>
    <Game key={round} d={run.deal} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} paused={help.open} onNext={() => next(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} onNew={() => { markTried('dominoes'); next(level, false) }}
        info={<span className="whitespace-nowrap">{R.w}×{R.h} · {R.holes} holes · some can't be done</span>} />} />
    <AnimatePresence>{help.open && <DominoesHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'play' | 'mark' | 'proving' | 'won' | 'proved'
type Won = { reward: Reward; stars: number; ms: number; best: number | undefined; record: boolean }

function Game({ d, level, kicker, onNext, onHelp, paused, picker }: { d: Deal; level: Level; kicker: string; onNext: () => void; onHelp: () => void; paused: boolean; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const { board } = d
  const best = useData().best[bestKey(level)]
  const show = useRef<DominoShow | null>(null)
  /** How many stand behind the tray: today's, from the boards before this one. */
  const [line] = useState(() => Math.min(LINE_MAX, lineOn(getData().sessions, dayKey())))
  const [at, setAt] = useState<Now>(FRESH)
  const [phase, setPhase] = useState<Phase>('play')
  const [misses, setMisses] = useState(0)
  const [verdict, setVerdict] = useState<(Verdict & { whole: boolean }) | null>(null)
  const [count, setCount] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  const [won, setWon] = useState<Won | null>(null)
  const [celebrate, setCelebrate] = useState(false)
  const started = useRef<number | null>(null)
  const [now, setNow] = useState(0)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const elapsed = () => (started.current === null ? 0 : performance.now() - started.current)
  const begin = () => { if (started.current === null) started.current = performance.now() }
  useImmersive((at.laid.length > 0 || at.held !== null || phase !== 'play') && !celebrate)

  // The clock starts on the first touch and ticks once a second while playing.
  useEffect(() => {
    if (phase !== 'play' && phase !== 'mark') return
    const id = window.setInterval(() => setNow(elapsed()), 1000)
    return () => clearInterval(id)
  }, [phase])

  const total = useMemo(() => squares(board).length, [board])
  const left = total - at.laid.length * 2
  const stars = starsForBoard(misses)

  /** Every moment of the tray, told by the show; the rules have already been asked. */
  const onTell = (e: Tell) => {
    if (show.current) setAt(show.current.now())
    switch (e.k) {
      case 'stand': case 'drop': begin(); setNote(null); break
      case 'covered': covered(); break
      case 'count': setCount(e.n); break
      case 'done': timer.current = window.setTimeout(() => setCelebrate(true), reduce ? 900 : 1300); break
      case 'verdict':
        if (!verdict) break
        if (e.proves) { proved(verdict); break }
        setMisses(m => m + 1); markTried('dominoes')
        setPhase('play'); setVerdict(null); setCount(0); setNote(missWords(verdict))
    }
  }

  /** Covered: the result is kept at once, so leaving in the middle of the show loses nothing. */
  const covered = () => {
    const ms = Math.round(elapsed())
    setPhase('won'); setNow(ms)
    const record = setBest(bestKey(level), ms, true)
    const reward = completeOther('dominoes', { correct: 1, attempted: 1, durationMs: ms, score: total / 2, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: misses > 0 })
    setWon({ reward, stars, ms, best, record })
  }

  const claim = () => { begin(); setPhase('mark'); setNote(null); show.current?.claim(); if (show.current) setAt(show.current.now()) }

  /** Checks the marked area: the tray paints the colours, lights the area, and counts the bigger colour against its partners. */
  const check = () => {
    const s = show.current, v = s && judge(board, s.marked)
    if (!v) return
    setVerdict({ ...v, whole: squares(board).every(i => s.marked.has(i)) }); setPhase('proving'); setCount(0)
    s.prove(v)
  }
  const proved = (v: Verdict) => {
    const ms = Math.round(elapsed())
    setPhase('proved'); setNow(ms)
    const reward = completeOther('dominoes', { correct: 1, attempted: 1, durationMs: ms, score: v.many.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, proved: true, helped: misses > 0 })
    setWon({ reward, stars, ms, best: undefined, record: false })
    timer.current = window.setTimeout(() => setCelebrate(true), reduce ? 900 : 2400)
  }

  if (won && celebrate) {
    if (phase === 'proved' && verdict) return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} headline="Proved it!" mood="proud" party
        sub="This board can't be covered, and you showed why."
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label={verdict.dark ? 'DARK' : 'LIGHT'} tone="orange">{verdict.many.length}</PopTile>
          <PopTile label="PARTNERS" tone="sun">{verdict.few.length}</PopTile>
          <PopTile label="STARS" tone="sky">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Why it can't be done</h2>
          <div className="mx-auto mt-2 w-44"><DominoStill board={board} pose={{ proof: verdict }} label={`${verdict.many.length} squares of one colour tied to ${verdict.few.length} partners`} /></div>
          <p className="mt-2 font-semibold leading-relaxed text-body">{proofWords({ kind: verdict.whole && d.proof?.kind === 'count' ? 'count' : undefined, ...verdict })}</p>
        </Card>
      </Celebrate>
    )
    return (
      <Celebrate stars={won.stars} rang best={won.record && won.best !== undefined} voice={VOICE} reward={won.reward} kicker={kicker} headline="Covered!"
        sub={won.record && won.best !== undefined ? `New best time on ${level}!` : won.best !== undefined ? `Best on ${level}: ${formatMs(won.best)}` : misses ? `Max ${won.stars} stars after a wrong area.` : `First ${level} board done!`}
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
          <PopTile label="DOMINOES" tone="lilac">{at.laid.length}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <div className="mx-auto w-44"><DominoStill board={board} pose={{ laid: at.laid, painted: true }} label="The covered tray in chessboard colours" /></div>
          <p className="mt-2 font-semibold leading-relaxed text-body">
            Every domino sits on one dark and one light square: {at.laid.length} of each.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const msg = phase === 'won' ? (at.state === 'done' ? 'Covered! Every domino sits on one dark and one light square.' : `Covered! Here go ${line + at.laid.length} dominoes. Tap to skip.`)
    : phase === 'proved' && verdict ? `Proved it! ${proofWords({ kind: verdict.whole && d.proof?.kind === 'count' ? 'count' : undefined, ...verdict })}`
    : phase === 'proving' ? 'Let\'s colour it like a chessboard and count…'
    : phase === 'mark' ? 'Mark squares that can\'t all be covered, then Check.'
    : note ?? (at.stuck ? 'That square has no partner left. Tap a domino to lift it.'
      : at.laid.length === 0 ? 'Drag across two squares to lay a domino.'
      : left <= 4 ? 'Nearly there!' : 'Fill the tight corners first.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Dominoes" sub="Cover it all, or prove you can't." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Left <b className={`num font-display text-lg ${left ? 'text-ink' : 'text-mint-d'}`}>{left}</b></span>
        <span className="text-sm font-extrabold text-muted">Stars <motion.b key={misses} initial={misses && !reduce ? { scale: 1.8, rotate: -12 } : false} animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 14 }} className={`num inline-block font-display text-lg ${misses ? 'text-coral' : 'text-ink'}`}>{stars}</motion.b></span>
        <span className="text-sm font-extrabold text-muted">Time <b className="num font-display text-lg text-ink">{clock(now)}</b></span>
      </div>

      <DominoStage show={show} board={board} line={line} held={paused} now={at} full={stars === 3} onTell={onTell} onDone={() => { if (won) setCelebrate(true) }} />

      <div className="mt-3 flex items-center gap-2">
        {!piBehind(board) && <Mascot mood={phase === 'won' ? 'party' : phase === 'proved' ? 'proud' : phase === 'mark' ? 'aha' : at.stuck || note ? 'oops' : 'think'} size={42} />}
        <p className={`grid min-h-10 flex-1 place-items-center rounded-2xl bg-soft px-3 py-1.5 text-center text-[15px] font-bold ${note && phase === 'play' ? 'text-bad' : ''}`} aria-live="polite">{msg}</p>
      </div>

      {verdict && count > 0 && (phase === 'proving' || phase === 'proved') && <div className="mt-3">
        <Tally many={Math.min(count, verdict.many.length)} few={Math.min(count, verdict.few.length)} dark={verdict.dark} whole={verdict.whole} />
      </div>}

      {phase === 'play' && <div className="mt-3 grid grid-cols-2 gap-3">
        <CantBtn onClick={claim} />
        <Btn tone="white" depth={5} className="px-2 text-base" disabled={!at.laid.length} onClick={() => show.current?.clear()}>Clear</Btn>
      </div>}
      {phase === 'mark' && <div className="mt-3 grid grid-cols-3 gap-2">
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { setPhase('play'); show.current?.back() }}>Back</Btn>
        <Btn tone="sky" depth={5} className="px-2 text-base" onClick={() => show.current?.markAll()}>Whole board</Btn>
        <Btn tone="coral" depth={5} className="px-2 text-base" disabled={!at.marked} onClick={check}>Check</Btn>
      </div>}

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: Tab to the tray, arrows to move, Enter stands a domino up; Enter on a neighbour lays it</p>

      <Strategy mode="dominoes">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start where squares have the fewest neighbours: a square with only one free neighbour has only one domino that can cover it, so lay that one first, and look again. When every square has a choice, picture what each choice leaves behind before you lay it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Why some can't be done: colour the board like a chessboard. Two squares side by side are always different colours, so every domino covers exactly one dark and one light square. A board with more dark squares than light can never be covered. Even with equal counts, look for a group of dark squares that only touch a few light ones: if 4 dark squares can only reach 3 light partners, one of them is always left over. That counting test is Hall's theorem, and it is exact: a board can be covered unless some group like that exists.</p>
      </Strategy>
    </div>
  )
}

const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
