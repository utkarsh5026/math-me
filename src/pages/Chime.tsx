import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import ChimeStage, { ChimePicture, VOICE } from '../components/ChimeStage'
import { ChimeShow } from '../components/chimeShow'
import ChimeHowTo from '../components/ChimeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { makeCanvas } from '../components/show/stage'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi, type Base } from '../components/Mascot'
import { generate, grooveLine, LEVELS, levelKey, MAX_LOOPS, SPEC, xpFor, type Groove, type Level, type Slip } from '../lib/chime'
import { Beat } from '../lib/beat'
import { Round } from '../lib/chimeRound'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { heard } from '../lib/sound'

/**
 * Chime: Pi rings a short groove on 3 to 5 bells, twice, while a hand sweeps
 * round the tower's clock; then you ring it back on the beat, with up to three
 * loops. A right bell on its beat locks in and swings there by itself from then
 * on; anything else is a slip. The rules live in src/lib/chime.ts, the round in
 * chimeRound.ts, its clock in beat.ts and the tower in chimeShow.ts.
 */

const LEVEL_KEY = 'mathme:chime:level'
/** Keys 1 to 5 ring the bells. */
const BELL_KEYS = ['1', '2', '3', '4', '5']
const LEVEL_SUB: Record<Level, string> = { Learn: '3 bells, on the beat', Easy: '4 bells, some notes between the beats', Hard: '5 bells, faster, more between the beats' }

export default function ChimePage() {
  const [level, setLevel] = useState(() => loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS))
  const [run, setRun] = useState(0)
  const help = useHowTo('chime')
  const best = useData().best[levelKey(level)] ?? 0
  const pickLevel = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); setRun(r => r + 1) }
  return <>
    <Game key={`${level}:${run}`} level={level} onHelp={help.show} onNew={() => setRun(r => r + 1)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={pickLevel} newLabel="New groove" onNew={() => { markTried('chime'); setRun(r => r + 1) }}
        info={<span className="whitespace-nowrap">{LEVEL_SUB[level]} · best {best ? '★'.repeat(best) : '—'}</span>} />} />
    <AnimatePresence>{help.open && <ChimeHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** What to do about a slip. The bell and the wheel say it too. */
const ADVICE: Record<Slip, string> = { early: 'Too early. Wait for the mark.', late: 'Too late. A little sooner.', empty: 'No note there.', bell: 'There is a note, but on another bell.' }

function Game({ level, onNew, onHelp, picker }: { level: Level; onNew: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [groove] = useState<Groove>(() => generate(level))
  const [beat] = useState(() => new Beat(heard))
  const [show] = useState(() => new ChimeShow({ bells: groove.bells, now: () => beat.now(), calm: reduce, make: makeCanvas }))
  // The round tells the page about every change, and the page looks at it afresh.
  const changed = useRef<() => void>(() => {})
  const [round] = useState(() => new Round(groove, beat, show, VOICE, () => changed.current()))
  const { phase, locked, slips, won, said } = round, all = groove.notes.length
  const [end, setEnd] = useState<null | { reward: Reward; stars: number; isNew: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const rest: Base = phase === 'listen' ? 'memorize' : phase === 'play' ? 'focus' : 'idle'
  const [pi, react] = usePi(rest)
  useImmersive(phase !== 'ready' && phase !== 'done')
  const started = useRef(0), partied = useRef(false), timer = useRef(0)

  const finish = () => {
    const s = round.stars
    markTried('chime')
    const isNew = s > 0 && setBest(levelKey(level), s)
    const reward = completeOther('chime', {
      correct: s > 0 ? 1 : 0, attempted: 1, durationMs: performance.now() - started.current,
      score: s, xp: xpFor(level, s), tag: levelKey(level), ...(s ? { stars: s } : {}),
    })
    setEnd({ reward, stars: s, isNew })
    // The last chord rings out before the results.
    if (s > 0) timer.current = window.setTimeout(() => setCelebrate(true), reduce ? 500 : 1300)
    else react('encourage')
  }
  useEffect(() => {
    changed.current = () => {
      if (round.phase === 'win' && !partied.current) { partied.current = true; react('party') }
      if (round.phase === 'done' && !end) finish()
      redraw()
    }
  })
  useEffect(() => () => { round.stop(); clearTimeout(timer.current) }, [round])

  const start = () => { if (round.phase !== 'ready') return; started.current = performance.now(); round.start() }
  /** A finger that came down a moment before this ran is judged by when it came down. */
  const tap = (bell: number, at: number) => round.tap(bell, Math.min(0.1, Math.max(0, (performance.now() - at) / 1000)))

  // Keys 1 to 5 ring the bells; Enter or Space starts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || (e.target as Element).closest?.('input, textarea')) return
      const b = BELL_KEYS.indexOf(e.key)
      if (b >= 0 && b < groove.bells) { e.preventDefault(); tap(b, e.timeStamp); return }
      if ((e.key === 'Enter' || e.key === ' ') && round.phase === 'ready' && !(e.target as Element).closest?.('button')) { e.preventDefault(); start() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (end && celebrate) return (
    <Celebrate stars={end.stars} rang best={end.isNew} reward={end.reward} kicker={`${level.toUpperCase()} · GROOVE LOCKED`} mood={end.stars === 3 ? 'party' : 'proud'}
      headline={`${'★'.repeat(end.stars)}${'☆'.repeat(3 - end.stars)}`}
      sub={`All ${all} notes in loop ${(won ?? 0) + 1}${slips ? `, ${slips} slip${slips > 1 ? 's' : ''}` : ', no slips'}.${end.isNew ? ' A new best on this level.' : ''}`}
      onAgain={onNew} againLabel="New groove"
      tiles={<>
        <PopTile label="LOOP" tone="mint">{(won ?? 0) + 1}</PopTile>
        <PopTile label="SLIPS" tone="pink">{slips}</PopTile>
        <PopTile label="NOTES" tone="sky">{all}</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">The groove</h2>
        <ChimePicture groove={groove} />
        <p className="mt-3 font-semibold leading-relaxed text-body">{grooveLine(groove)}</p>
      </Card>
    </Celebrate>
  )

  const count = `${locked.length} of ${all} locked.`
  const msg = phase === 'ready' ? 'Pi rings a groove twice. Then you ring it back, each bell on its beat.'
    : phase === 'count' ? 'Get ready…'
      : phase === 'listen' ? 'Listen to Pi, and watch which bell swings over.'
        : phase === 'play' ? (said ? (said.good ? `${said.text} ${said.text.endsWith('!') ? '' : 'in. '}${count}` : ADVICE[said.why!]) : 'Your turn! Ring each bell on its beat.')
          : phase === 'win' || won !== null ? 'Every note is in. Once more, all together!'
            : `Out of loops: ${count} The pale notes are the ones you missed. Lock the big beats first.`
  const tone = phase === 'play' && said ? (said.good ? 'var(--color-mint-d)' : 'var(--color-bad)') : undefined

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chime" sub={<span className="short:hidden">Hear Pi's groove, ring it back on the beat.</span>} action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="mb-3 flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted" aria-label={round.loop ? `Loop ${round.loop} of ${MAX_LOOPS}` : undefined}>Loop
          {Array.from({ length: MAX_LOOPS }, (_, i) => (
            <motion.span key={i} animate={{ scale: phase === 'play' && i === round.loop - 1 ? 1.3 : 1 }} className="inline-block size-3 rounded-full"
              style={{ background: (phase === 'play' && i < round.loop) || ((phase === 'win' || phase === 'done') && i <= (won ?? MAX_LOOPS - 1)) ? 'var(--color-violet)' : 'var(--color-line)' }} />
          ))}
        </span>
        <span className="flex items-center gap-1 text-sm font-extrabold text-muted">Notes
          {groove.notes.map((_, i) => (
            <motion.span key={i} animate={{ scale: i < locked.length ? [1.6, 1] : 1 }} transition={{ duration: 0.25 }} className="inline-block size-2.5 rounded-full"
              style={{ background: i < locked.length ? 'var(--color-mint)' : 'var(--color-line)' }} />
          ))}
        </span>
        <span className="text-sm font-extrabold text-muted">Slips <b className="num font-display text-lg text-ink">{slips}</b></span>
      </div>

      <div className="relative">
        <ChimeStage show={show} round={round} onTap={tap} />
        {phase === 'ready' && <div className="pointer-events-none absolute inset-x-0 top-[74%] grid -translate-y-1/2 place-items-center"><Btn tone="mint" className="pointer-events-auto px-12 text-xl" silent onClick={start}>Play</Btn></div>}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <Mascot {...pi} size={52} />
        <p className="grid min-h-12 flex-1 items-center rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" style={{ color: tone }} aria-live="polite">{msg}</p>
      </div>

      <AnimatePresence>
        {phase === 'done' && end && end.stars === 0 && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-3">
            <Btn tone="mint" className="w-full" onClick={onNew}>New groove</Btn>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="mt-3 text-center text-xs font-bold text-muted">Keys 1 to {groove.bells} ring the bells. {SPEC[level].bpm} beats a minute; the bells swing on the beat and phones buzz to it, so you can play with the sound off. The sun goes down with your last loop.</p>

      <Strategy mode="chime">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't try to hold every note at once. While Pi plays, notice which bells land on the two bold marks: those are the big beats, and they're the easiest to hit. Lock them in loop 1, and they play along from then on, so loop 2 already sounds half finished.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then hear the rest as a couple of short bits ("two quick ones after the first beat") rather than seven loose notes. A note between the beats sits exactly halfway between two marks on the wheel.</p>
      </Strategy>
    </div>
  )
}
