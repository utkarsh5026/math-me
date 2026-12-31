import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { NOTE_GAP, PadBoard } from '../components/PatternPieces'
import PatternHowTo from '../components/PatternHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { generate, levelKey, LEVELS, MAX_SIZE, rcOf, sizeFor, START, structureLine, studyMs, tapResult, tuneOrder, xpForRun, type Level, type Pattern } from '../lib/pattern'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Pattern's old light-up pads, kept behind a link on Pattern's page (the Band,
 * src/pages/Pattern.tsx, is the game now): pads on a music pad light up for a moment, each
 * with its own note, then go dark; tap the ones that lit, in any order. Every
 * clear adds a pad (and the grid grows); one wrong pad ends the run, and the
 * score is the longest pattern cleared. Past Learn, each pattern hides a
 * shape (a mirror, a turn, a knight's path, a repeat), drawn over the pads
 * after every clear or miss. The rules live in src/lib/pattern.ts; the pad in
 * src/components/PatternPieces.tsx.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:pattern:level'
const LEVEL_SUB: Record<Level, string> = { Learn: 'Random pads', Mirror: 'Every pattern is a mirror image', Turn: 'Every pattern looks the same turned', Mix: 'Mirrors, turns, knight paths and repeats' }

export default function PatternClassic({ onBack }: { onBack: () => void }) {
  const [level, setLevel] = useState(() => loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS))
  const [run, setRun] = useState(0)
  const help = useHowTo('pattern')
  const best = useData().best[levelKey(level)] ?? 0
  const pickLevel = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); setRun(r => r + 1) }

  return <>
    <Game key={`${level}:${run}`} level={level} onHelp={help.show} onAgain={() => setRun(r => r + 1)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={pickLevel} newLabel="New run" onNew={() => { markTried('pattern'); setRun(r => r + 1) }}
        info={<span className="whitespace-nowrap">{LEVEL_SUB[level]} · best {best || '—'}</span>} />} />
    <button type="button" onClick={() => { sfx.tap(); onBack() }} className="mt-6 w-full text-center text-sm font-extrabold text-muted underline decoration-2 underline-offset-4">Back to the band</button>
    <AnimatePresence>{help.open && <PatternHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'ready' | 'show' | 'recall' | 'clear' | 'over'

function Game({ level, onAgain, onHelp, picker }: { level: Level; onAgain: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = useReducedMotion()
  const [pat, setPat] = useState<Pattern>(() => generate(level, START))
  const [phase, setPhase] = useState<Phase>('ready')
  const [found, setFound] = useState<number[]>([])
  const [wrong, setWrong] = useState<number | null>(null)
  /** Patterns cleared in this run; the next one has sizeFor(cleared) pads. */
  const [cleared, setCleared] = useState(0)
  const [end, setEnd] = useState<null | { reward: Reward; longest: number; isNew: boolean; topped: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(phase === 'show' ? 'memorize' : phase === 'recall' ? 'focus' : 'idle')
  const size = pat.cells.length, n = pat.n
  const longest = cleared ? sizeFor(cleared - 1) : 0
  /** The best on this level when the run started, so the end screen can say whether it was beaten. */
  const [bestBefore] = useState(() => getData().best[levelKey(level)] ?? 0)
  useImmersive(phase !== 'ready' && phase !== 'over')

  const startedAt = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  /** How long a pattern is up: every pad lights in turn, then it stays for the study time. */
  const upMs = (p: Pattern) => NOTE_GAP * p.cells.length + studyMs(p.cells.length)

  const show = (p: Pattern) => {
    setPat(p); setFound([]); setWrong(null); setPhase('show')
    tuneOrder(p).forEach((x, i) => later(() => { const [r, c] = rcOf(x, p.n); sfx.patternNote(r, c, p.n) }, NOTE_GAP * i))
    later(() => { sfx.patternHush(); setPhase('recall') }, upMs(p))
  }
  const start = () => { if (phase !== 'ready') return; startedAt.current = performance.now(); show(pat) }

  const finish = (longestNow: number, clearedNow: number, topped: boolean) => {
    const isNew = longestNow > 0 && setBest(levelKey(level), longestNow)
    const reward = completeOther('pattern', {
      correct: clearedNow, attempted: clearedNow + (topped ? 0 : 1), durationMs: performance.now() - startedAt.current,
      score: longestNow, xp: xpForRun(level, longestNow), tag: levelKey(level),
    })
    setEnd({ reward, longest: longestNow, isNew, topped })
    // A run that cleared something goes on to the results once the hidden shape has been seen.
    if (longestNow > 0) later(() => setCelebrate(true), topped ? (reduce ? 900 : 1800) : (reduce ? 1600 : 2800))
  }

  const tap = (x: number) => {
    if (phase !== 'recall') return
    const res = tapResult(pat, found, x)
    if (res === 'again') return
    const [r, c] = rcOf(x, n)
    sfx.patternNote(r, c, n)
    if (res === 'wrong') {
      setWrong(x); setPhase('over'); buzz(40); react('oops')
      later(() => sfx.womp(), 120)
      if (pat.shape.k !== 'random') later(() => sfx.patternShimmer(), 650)
      markTried('pattern')
      finish(longest, cleared, false)
      return
    }
    buzz(8)
    setFound(f => [...f, x])
    if (res === 'clear') {
      const nowCleared = cleared + 1
      setPhase('clear'); setCleared(nowCleared)
      later(() => { sfx.patternClear(cleared); react(size >= 10 ? 'impressed' : size >= 6 ? 'cheer' : 'correct'); if (size >= 10) blast(0.4) }, 120)
      if (pat.shape.k !== 'random') later(() => sfx.patternShimmer(), 380)
      if (size >= MAX_SIZE) { finish(size, nowCleared, true); return }
      later(() => show(generate(level, sizeFor(nowCleared), Math.random, n)), reduce ? 1300 : 2100)
    }
  }

  // Keyboard: Enter or Space starts a run; the pads themselves are buttons, so Tab and Enter tap them.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if ((e.key === 'Enter' || e.key === ' ') && phase === 'ready') { e.preventDefault(); start() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (end && celebrate) return (
    <Celebrate best={end.isNew} reward={end.reward} kicker={`${level.toUpperCase()} · LONGEST PATTERN`} mood={end.isNew || end.topped ? 'party' : 'proud'}
      headline={end.topped ? `All ${MAX_SIZE}!` : `${end.longest} pads`}
      sub={end.topped ? 'You cleared the biggest pattern there is.' : end.isNew ? 'A new best on this level.' : `Your best here is ${Math.max(bestBefore, end.longest)}.`}
      onAgain={onAgain} againLabel="Play again"
      tiles={<>
        <PopTile label="LONGEST" tone="pink">{end.longest}</PopTile>
        <PopTile label="CLEARED" tone="sky">{cleared}</PopTile>
        <PopTile label="BEST" tone="sun">{Math.max(bestBefore, end.longest)}</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">{end.topped ? 'The last pattern' : 'The one that got away'}</h2>
        <div className="mx-auto mt-2 max-w-[240px]">
          <PadBoard pat={pat} found={found} wrong={wrong} missed shape still />
        </div>
        <p className="mt-2 font-semibold leading-relaxed text-body">{structureLine(pat.shape, size)}</p>
      </Card>
    </Celebrate>
  )

  const over = phase === 'over'
  const msg = phase === 'ready' ? `${LEVEL_SUB[level]}. The pads light up and sing for a moment: remember them, then tap them back.`
    : phase === 'show' ? 'Remember the lit pads.'
    : phase === 'recall' ? (found.length === 0 ? `Tap the ${size} pads that lit up, in any order.` : `${found.length} of ${size}.`)
    : phase === 'clear' ? (pat.shape.k === 'random' ? (size >= MAX_SIZE ? 'All of them!' : 'Got them all. One more pad next time.') : structureLine(pat.shape, size))
    : pat.shape.k === 'random' ? 'That one was not in the pattern. The dashed pads are the ones you missed.' : `That one was not in it. ${structureLine(pat.shape, size)}`

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Light-up pads" sub="Pads light up and sing. Tap them back." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Pads <b className="num font-display text-lg text-ink">{size}</b></span>
        <span className="text-sm font-extrabold text-muted">Longest <b className="num font-display text-lg text-ink">{longest}</b></span>
        <span className="text-sm font-extrabold text-muted">Best <b className="num font-display text-lg text-ink">{Math.max(bestBefore, end?.longest ?? 0)}</b></span>
      </div>
      {/* The study bar drains while the pattern is up. */}
      <div className="mx-4 mt-2 h-1.5 overflow-hidden rounded-full bg-soft">
        {phase === 'show' && <motion.div key={pat.cells.join()} className="h-full origin-left rounded-full bg-sun" initial={{ scaleX: 1 }} animate={{ scaleX: 0 }}
          transition={{ duration: upMs(pat) / 1000, ease: 'linear' }} />}
      </div>

      <div className="mt-3">
        <PadBoard pat={pat} lit={phase === 'show'} found={found} wrong={wrong} missed={over} cheer={phase === 'clear'}
          shape={phase === 'clear' || over} active={phase === 'recall'} onTap={tap} />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'ready' && <Btn tone="violet" className="mt-4 w-full" silent onClick={start}>Show me</Btn>}

      <AnimatePresence>
        {over && end && end.longest === 0 && <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26, delay: reduce ? 0 : 0.9 }} className="mt-4">
          <Card className="text-center">
            <div className="text-xs font-extrabold tracking-wider text-muted">LONGEST PATTERN</div>
            <div className="num font-display text-5xl font-bold">0</div>
            <p className="font-bold text-muted">Every run starts at {START} pads. Take your time: there's no clock on the tapping.</p>
            <Btn tone="violet" className="mt-3 w-full" onClick={onAgain}>Play again</Btn>
          </Card>
        </motion.div>}
      </AnimatePresence>

      <p className="mt-3 text-center text-xs font-bold text-muted">Tap in any order. One wrong pad ends the run.</p>

      <Strategy mode="pattern">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't hold every pad on its own. Look for the shape first: if the pattern is a mirror, you only need one half, and the line tells you the rest. A quarter turn is even better: one corner is the whole pattern.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On Mix, ask "what kind is it?" while it's lit. A knight's path is one start and a string of L-shaped jumps; a repeat is one little shape and where its copies sit. One idea plus a few pads is far easier to keep than twelve loose pads. Listening helps too: the notes rise to the right and up, so a pattern is also a tune.</p>
      </Strategy>
    </div>
  )
}

