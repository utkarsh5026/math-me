import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { FOLD_MS, LAST_ONE, Options, Pips, sayFor, Stage, TURN_MS } from '../components/FoldPieces'
import { PiSays } from '../components/KeysPieces'
import FoldHowTo from '../components/FoldHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { lastNet, levelKey, LEVELS, makeRound, reveal, RUN, starsFor, tally, xpForRun, type Level, type Round } from '../lib/fold'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Fold: a run of six cubes. Each shows a cube with its front, top and right
 * faces, and a few flat nets. Tap the net that folds into that cube: it folds
 * up in 3D and turns to match. A wrong net folds too, and the fold shows why:
 * two of the colours land on opposite faces, or it comes out the mirror way
 * round, or (on Hard) a symbol sits by the wrong edge. It's crossed out and
 * you pick again. Once only one net is left it has to be the one, so the game
 * ticks it and folds it by itself. Stars count the wrong nets over the run.
 *
 * Every round has exactly one net that works and wrong nets that fail for the
 * reasons the level promises. The rules and the round maker live in
 * src/lib/fold.ts; the nets, the folding cube and the stage in
 * src/components/FoldPieces.tsx.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:fold:level'

const INFO: Record<Level, string> = {
  Easy: '3 nets · colours only',
  Normal: '3 nets · watch for mirrors',
  Hard: '4 nets · symbols too',
}

export default function Fold() {
  const [level, setLevel] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [run, setRun] = useState(1)
  const help = useHowTo('fold')
  const start = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); setRun(r => r + 1) }

  return <>
    <Game key={`${level}:${run}`} level={level} onHelp={help.show} onAgain={() => start(level)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={start} newLabel="New run" tone="violet"
        onNew={() => { markTried('fold'); start(level) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
    <AnimatePresence>{help.open && <FoldHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

const PRE_MS = 140
/** How long the last wrong net stays up, so you can see why it failed, before the one that's left folds by itself. */
const WHY_MS = 2400
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Game({ level, onAgain, onHelp, picker }: { level: Level; onAgain: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduced = !!useReducedMotion()
  const [k, setK] = useState(0)
  const [round, setRound] = useState<Round>(() => makeRound(level))
  const [picked, setPicked] = useState<number | null>(null)
  const [phase, setPhase] = useState<0 | 1 | 2>(0)
  const [foldKey, setFoldKey] = useState(0)
  const [crossed, setCrossed] = useState<number[]>([])
  const [solved, setSolved] = useState(false)
  // Set once every other net is crossed out: the game shows this cube's net itself.
  const [shown, setShown] = useState(false)
  const [shownTotal, setShownTotal] = useState(0)
  const [busy, setBusy] = useState(false)
  const [misses, setMisses] = useState<number[]>([])
  const [said, setSaid] = useState<ReactNode>(null)
  const [secs, setSecs] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(won ? 'idle' : 'think')
  useImmersive(!celebrate)

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const startedAt = useRef(Date.now())
  useEffect(() => { if (won) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [won])

  const missTotal = misses.reduce((t, x) => t + (x ?? 0), 0)

  /** Fold net i on the stage, then turn it to match the cube. */
  const foldUp = (i: number, line: string, then: () => void) => {
    const fold = reduced ? 0 : FOLD_MS, turn = reduced ? 0 : TURN_MS
    setPicked(i); setPhase(0); setFoldKey(f => f + 1); setSaid(line); sfx.flip()
    later(() => { setPhase(1); sfx.foldCrease(5) }, PRE_MS)
    later(() => sfx.snap(), PRE_MS + Math.max(0, fold - 60))
    later(() => { setPhase(2); sfx.swish(true) }, PRE_MS + fold + 120)
    later(then, PRE_MS + fold + 120 + turn + 60)
  }

  const pick = (i: number) => {
    if (busy || solved || crossed.includes(i)) return
    const r = reveal(round.options[i], round.view)
    setBusy(true); buzz(8)
    foldUp(i, 'Folding…', () => {
      setSaid(sayFor(r)); setBusy(false)
      if (r.why === 'ok') {
        setSolved(true); react('party'); sfx.correct(k)
        return
      }
      const out = [...crossed, i], last = lastNet(round.options.length, out)
      setCrossed(out); react('oops'); sfx.wrong(); buzz(40); markTried('fold')
      setMisses(m => { const n = m.slice(); n[k] = (n[k] ?? 0) + 1; return n })
      if (last === null) return
      // Nothing left to choose: tick the last net now, and fold it once there's been time to read why this one failed.
      setSolved(true); setShown(true); setShownTotal(n => n + 1); setSaid(<>{sayFor(r)} <b className="text-ink">{LAST_ONE.left}</b></>)
      later(() => { react('aha'); foldUp(last, LAST_ONE.folding, () => { setSaid(LAST_ONE.done); sfx.clunk(true) }) }, WHY_MS)
    })
  }

  const finish = () => {
    const stars = starsFor(missTotal)
    const reward = completeOther('fold', {
      ...tally(missTotal, shownTotal), durationMs: Date.now() - startedAt.current, score: stars, xp: xpForRun(level, stars), tag: levelKey(level), stars, helped: false,
    })
    setWon({ reward, stars }); react('party')
    later(() => { sfx.tada(); blast(missTotal === 0 ? 0.9 : 0.5) }, 200)
    later(() => setCelebrate(true), 900)
  }

  const next = () => {
    // Moving on before the last net has folded skips the rest of it.
    timers.current.forEach(clearTimeout); timers.current = []
    if (k + 1 >= RUN) { finish(); return }
    setK(k + 1); setRound(makeRound(level)); setPicked(null); setPhase(0); setCrossed([]); setSolved(false); setShown(false); setSaid(null)
  }

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={`${level.toUpperCase()} · FOLD`} mood={won.stars === 3 ? 'starstruck' : 'party'}
      headline={shownTotal === 0 ? `${RUN} cubes folded!` : `You folded ${RUN - shownTotal} of ${RUN}`}
      sub={missTotal === 0 ? 'Every one on the first try' : `${missTotal} wrong ${missTotal === 1 ? 'net' : 'nets'} on the way${shownTotal ? `, and Pi showed you ${shownTotal === 1 ? 'one cube' : `${shownTotal} cubes`}` : ''}. A clean run gets 3 stars.`}
      onAgain={onAgain} againLabel="New run"
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="MISSES" tone="sun">{missTotal}</PopTile>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
      </>} />
  )

  const prompt = level === 'Hard'
    ? <>Which net folds into this cube? Check the colours, then the <b className="text-ink">symbols</b>.</>
    : <>Which net folds into this cube?</>

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Fold" sub="Pick the net that folds into the cube, then watch it fold." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="num text-sm font-extrabold text-muted">Time <b className="font-display text-lg text-ink">{mmss(secs)}</b></span>
        <Pips k={won ? RUN : k} total={RUN} misses={misses} />
        <span className="text-sm font-extrabold text-muted">Misses <b className="num font-display text-lg text-ink">{missTotal}</b></span>
      </div>

      <div className="mt-3"><PiSays pi={pi}>{said ?? prompt}</PiSays></div>

      <div className="mt-3">
        <Stage view={round.view} answer={round.options[round.answer]} turn={round.turn.q} pick={picked === null ? null : round.options[picked]} phase={phase} foldKey={foldKey} shown={shown && picked === round.answer} />
      </div>
      <div className="mt-3">
        <Options nets={round.options} picked={picked} crossed={crossed} solved={solved} shown={shown} answer={round.answer} onPick={pick} />
      </div>

      <div className="mt-4 min-h-14">
        <AnimatePresence>
          {solved && !won && (
            <motion.div initial={reduced ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
              <Btn tone="mint" className="w-full text-xl" onClick={next}>{k + 1 >= RUN ? 'Finish the run' : 'Next cube'}</Btn>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Strategy mode="fold">
        <p className="mt-2 font-semibold leading-relaxed text-body">Two squares with exactly one square between them in a straight row always land on opposite sides. If two colours you can see do that, cross the net out without folding it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">For the rest, pick the square you want in front and fold the net in your head around it: the square above it becomes the top, the one to its right becomes the right. Then check the corner goes the same way round.</p>
      </Strategy>
    </div>
  )
}
