import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { BellRow, BELL_KEYS, ChimeWheel, type Ring, type RingKind } from '../components/ChimePieces'
import ChimeHowTo from '../components/ChimeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi, type Base } from '../components/Mascot'
import {
  COUNT_IN, DOWNBEATS, generate, grooveLine, judge, LEVELS, levelKey, LISTEN_LOOPS, MAX_LOOPS, noteAt, SLIP_TEXT, SPEC, stars as starsFor, stepMs, STEPS,
  xpFor, type Groove, type Level,
} from '../lib/chime'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Chime, in the Beat wheel look: Pi plays a short groove on 3 to 5 bells,
 * twice, while a hand sweeps round a music-box dial; then you play it back on
 * the beat, with up to three loops. A right bell on its beat locks in and
 * plays along from then on; anything else is a slip. The rules live in
 * src/lib/chime.ts; the wheel and bells in src/components/ChimePieces.tsx.
 */

const LEVEL_KEY = 'mathme:chime:level'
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

type Phase = 'ready' | 'count' | 'listen' | 'play' | 'win' | 'done'

/** The timeline in steps from the first count-in tick: count-in, Pi's two passes, then your loops. */
const LISTEN_AT = COUNT_IN, PLAY_AT = COUNT_IN + LISTEN_LOOPS * STEPS, END_AT = PLAY_AT + MAX_LOOPS * STEPS
const isDown = (k: number) => (DOWNBEATS as readonly number[]).includes(k)

function Game({ level, onNew, onHelp, picker }: { level: Level; onNew: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = useReducedMotion()
  const [groove] = useState<Groove>(() => generate(level))
  const ms = stepMs(groove.bpm)
  const [phase, setPhaseState] = useState<Phase>('ready')
  const [pos, setPos] = useState<number | null>(null)
  const [pegs, setPegs] = useState<number[]>([])
  const [locked, setLocked] = useState<number[]>([])
  const [slips, setSlips] = useState(0)
  const [rings, setRings] = useState<Ring[]>(() => Array.from({ length: groove.bells }, () => ({ n: 0, kind: 'ring' as const })))
  const [grade, setGrade] = useState<{ n: number; text: string; good: boolean } | null>(null)
  const [end, setEnd] = useState<null | { reward: Reward; stars: number; wonLoop: number | null; isNew: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const rest: Base = phase === 'listen' ? 'memorize' : phase === 'play' ? 'focus' : 'idle'
  const [pi, react] = usePi(rest)
  useImmersive(phase !== 'ready' && phase !== 'done')

  const t0 = useRef(0), raf = useRef(0), lastStep = useRef(-1), endAt = useRef(Infinity)
  const phaseRef = useRef<Phase>('ready'), lockedRef = useRef<number[]>([]), slipsRef = useRef(0), wonRef = useRef<number | null>(null)
  const started = useRef(0)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, wait: number) => { timers.current.push(window.setTimeout(fn, wait)) }
  useEffect(() => () => { cancelAnimationFrame(raf.current); timers.current.forEach(clearTimeout) }, [])

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p) }
  const strike = useCallback((bell: number, kind: RingKind) => setRings(rs => rs.map((r, i) => (i === bell ? { n: r.n + 1, kind } : r))), [])

  const finish = () => {
    cancelAnimationFrame(raf.current)
    setPhase('done'); setPos(null)
    const wonLoop = wonRef.current, s = starsFor(wonLoop, slipsRef.current)
    markTried('chime')
    const isNew = s > 0 && setBest(levelKey(level), s)
    const reward = completeOther('chime', {
      correct: s > 0 ? 1 : 0, attempted: 1, durationMs: performance.now() - started.current,
      score: s, xp: xpFor(level, s), tag: levelKey(level), ...(s ? { stars: s } : {}),
    })
    setEnd({ reward, stars: s, wonLoop, isNew })
    if (s > 0) later(() => setCelebrate(true), reduce ? 400 : 900)
    else react('encourage')
  }

  // One frame of the clock: move the hand, and on each new step tick, ring Pi's notes or the ones you've locked.
  const frame = () => {
    const g = (performance.now() - t0.current) / ms
    setPos(Math.max(0, g))
    const s = Math.floor(g)
    if (s > lastStep.current && s >= 0) {
      lastStep.current = s
      const k = s % STEPS
      if (s < LISTEN_AT) {
        if (s === 0) setPhase('count')
        if (k % 2 === 0) { sfx.chimeTick(isDown(k)); if (isDown(k)) buzz(15) }
      } else if (s < PLAY_AT) {
        if (s === LISTEN_AT) setPhase('listen')
        if (isDown(k)) sfx.chimeTick(k === 0)
        if (k === 0) setPegs([])
        const i = noteAt(groove, k)
        if (i >= 0) { sfx.chimeBell(groove.notes[i].bell); strike(groove.notes[i].bell, 'ring'); setPegs(p => [...p, i]) }
      } else {
        if (s === PLAY_AT) { setPhase('play'); setPegs([]) }
        if (phaseRef.current === 'play' && s >= END_AT) { sfx.chimeOut(); finish(); return }
        if (phaseRef.current === 'win' && s >= endAt.current) { finish(); return }
        if (k === 0 && s > PLAY_AT && phaseRef.current === 'play') sfx.chimeLap()
        // The metronome keeps the beat for you, and a buzz on the big beats when the sound is off.
        if (isDown(k)) { sfx.chimeTick(k === 0); buzz(k === 0 ? 20 : 12) }
        const i = noteAt(groove, k)
        if (i >= 0 && lockedRef.current.includes(i)) { sfx.chimeBell(groove.notes[i].bell); strike(groove.notes[i].bell, 'ring') }
      }
    }
    raf.current = requestAnimationFrame(frame)
  }

  const start = () => {
    if (phaseRef.current !== 'ready') return
    started.current = performance.now()
    t0.current = performance.now() + 300
    lastStep.current = -1
    raf.current = requestAnimationFrame(frame)
  }

  const tap = (bell: number) => {
    if (bell >= groove.bells) return
    sfx.chimeBell(bell, true)
    if (phaseRef.current !== 'play') { strike(bell, 'ring'); return }
    const r = judge(groove, lockedRef.current, bell, performance.now() - t0.current - PLAY_AT * ms)
    if (r.k === 'lock') {
      const next = [...lockedRef.current, r.note]
      lockedRef.current = next; setLocked(next)
      sfx.chimeLock(); strike(bell, 'lock'); buzz(10)
      setGrade(gr => ({ n: (gr?.n ?? 0) + 1, text: r.spot ? 'Spot on!' : 'Locked', good: true }))
      if (next.length === groove.notes.length) {
        const g = (performance.now() - t0.current) / ms, near = Math.round(g)
        wonRef.current = Math.min(MAX_LOOPS - 1, Math.max(0, Math.floor((near - PLAY_AT) / STEPS)))
        setPhase('win'); react('party'); sfx.chimeFull(groove.bells)
        // The finished groove plays one whole lap before the results.
        endAt.current = (Math.floor(near / STEPS) + 2) * STEPS
      }
    } else if (r.k === 'slip') {
      slipsRef.current += 1; setSlips(slipsRef.current)
      sfx.chimeSlip(); strike(bell, 'slip'); buzz(30)
      setGrade(gr => ({ n: (gr?.n ?? 0) + 1, text: SLIP_TEXT[r.why], good: false }))
    } else strike(bell, 'ring')
  }

  // Keys 1 to 5 ring the bells; Enter or Space starts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || (e.target as Element).closest?.('input, textarea')) return
      const b = BELL_KEYS.indexOf(e.key)
      if (b >= 0 && phaseRef.current !== 'ready' && phaseRef.current !== 'done') { e.preventDefault(); tap(b); return }
      if ((e.key === 'Enter' || e.key === ' ') && phaseRef.current === 'ready' && !(e.target as Element).closest?.('button')) { e.preventDefault(); start() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const loop = pos === null ? 0 : Math.min(MAX_LOOPS, Math.max(1, Math.floor((pos - PLAY_AT) / STEPS) + 1))
  const countLeft = pos === null ? 4 : 4 - Math.floor(Math.max(0, pos) / 2)

  if (end && celebrate) return (
    <Celebrate stars={end.stars} rang best={end.isNew} perfect={end.stars === 3} reward={end.reward} kicker={`${level.toUpperCase()} · GROOVE LOCKED`} mood={end.stars === 3 ? 'party' : 'proud'}
      headline={`${'★'.repeat(end.stars)}${'☆'.repeat(3 - end.stars)}`}
      sub={`All ${groove.notes.length} notes in loop ${(end.wonLoop ?? 0) + 1}${slips ? `, ${slips} slip${slips > 1 ? 's' : ''}` : ', no slips'}.${end.isNew ? ' A new best on this level.' : ''}`}
      onAgain={onNew} againLabel="New groove"
      tiles={<>
        <PopTile label="LOOP" tone="mint">{(end.wonLoop ?? 0) + 1}</PopTile>
        <PopTile label="SLIPS" tone="pink">{slips}</PopTile>
        <PopTile label="NOTES" tone="sky">{groove.notes.length}</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">The groove</h2>
        <div className="mx-auto mt-2 max-w-[220px]"><ChimeWheel groove={groove} pos={null} all still /></div>
        <p className="mt-2 font-semibold leading-relaxed text-body">{grooveLine(groove)}</p>
      </Card>
    </Celebrate>
  )

  const msg = phase === 'ready' ? `${LEVEL_SUB[level]}. Pi plays a groove twice; then play it back on the beat.`
    : phase === 'count' ? 'Get ready…'
      : phase === 'listen' ? 'Listen to Pi. Watch where the notes fall.'
        : phase === 'play' ? (locked.length === 0 ? 'Your turn! Tap each bell on its beat.' : `${locked.length} of ${groove.notes.length} locked.`)
          : phase === 'win' ? 'Groove complete!'
            : `Out of loops: ${locked.length} of ${groove.notes.length} locked. Listen again and lock the big beats first.`

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chime" sub="Hear Pi's groove, play it back on the beat." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="flex items-center gap-1.5 text-sm font-extrabold text-muted" aria-label={phase === 'play' ? `Loop ${loop} of ${MAX_LOOPS}` : undefined}>Loop
          {Array.from({ length: MAX_LOOPS }, (_, i) => (
            <motion.span key={i} animate={{ scale: phase === 'play' && i === loop - 1 ? 1.3 : 1 }} className="inline-block size-3 rounded-full"
              style={{ background: (phase === 'play' && i < loop) || ((phase === 'win' || phase === 'done') && i <= (wonRef.current ?? MAX_LOOPS - 1)) ? 'var(--color-violet)' : 'var(--color-line)' }} />
          ))}
        </span>
        <span className="flex items-center gap-1 text-sm font-extrabold text-muted">Notes
          {groove.notes.map((_, i) => (
            <motion.span key={i} animate={{ scale: locked.includes(i) ? [1.6, 1] : 1 }} transition={{ duration: 0.25 }} className="inline-block size-2.5 rounded-full"
              style={{ background: locked.includes(i) ? 'var(--color-mint)' : 'var(--color-line)' }} />
          ))}
        </span>
        <span className="text-sm font-extrabold text-muted">Slips <b className="num font-display text-lg text-ink">{slips}</b></span>
      </div>

      <div className="mt-3 rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
        <ChimeWheel groove={groove} pos={phase === 'ready' || phase === 'done' ? null : pos} pegs={pegs} locked={locked} all={phase === 'done' && !end?.stars}
          centre={phase === 'count' ? Math.max(1, countLeft) : phase === 'play' ? loop : undefined} />
        <BellRow bells={groove.bells} rings={rings} onTap={tap} active={phase !== 'ready' && phase !== 'done'} />
        <div className="mt-1 h-7 text-center" aria-live="polite">
          <AnimatePresence mode="popLayout">
            {grade && phase === 'play' && (
              <motion.span key={grade.n} initial={reduce ? { opacity: 0 } : { y: 8, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                className="inline-block font-display text-lg font-bold" style={{ color: grade.good ? 'var(--color-mint-d)' : 'var(--color-bad)' }}>{grade.text}</motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'ready' && <Btn tone="mint" className="mt-4 w-full" silent onClick={start}>Play</Btn>}

      <AnimatePresence>
        {phase === 'done' && end && end.stars === 0 && (
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
            <Card className="text-center">
              <div className="text-xs font-extrabold tracking-wider text-muted">NOTES LOCKED</div>
              <div className="num font-display text-5xl font-bold">{locked.length}/{groove.notes.length}</div>
              <p className="font-bold text-muted">The whole groove is on the wheel now. Lock the notes on the bold marks first, then fill in between.</p>
              <Btn tone="mint" className="mt-3 w-full" onClick={onNew}>New groove</Btn>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <p className="mt-3 text-center text-xs font-bold text-muted">Keys 1 to {groove.bells} ring the bells. {SPEC[level].bpm} beats a minute; the beat shows on the wheel and buzzes on phones, so you can play with the sound off.</p>

      <Strategy mode="chime">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't try to hold every note at once. While Pi plays, notice which bells land on the two bold marks: those are the big beats, and they're the easiest to hit. Lock them in loop 1, and they play along from then on, so loop 2 already sounds half finished.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then hear the rest as a couple of short bits ("two quick ones after the first beat") rather than seven loose notes. A note between the beats sits exactly halfway between two marks on the wheel.</p>
      </Strategy>
    </div>
  )
}
