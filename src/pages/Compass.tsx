import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, PALETTE } from '../components/ui'
import { Icon } from '../components/icons'
import { LevelBar } from '../components/PuzzleKit'
import { PiSays } from '../components/KeysPieces'
import { BUDDY, Dome, MoveCard } from '../components/CompassPieces'
import CompassHowTo from '../components/CompassHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { judge, LEVEL, levelKey, LEVELS, makeSky, MOVES, RUN, skyLine, starsFor, toggle, xpForRun, type Cell, type Level, type Sky } from '../lib/compass'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Compass, in the Dome look: round buddies sit on a patch of night sky. Study
 * them and plant one pin; the lights go out and the whole dome turns (or flips
 * over for a mirror) with the pin riding along; then tap the squares where the
 * buddies are now and light them up. A run is five skies, scored by buddies
 * found. The rules live in src/lib/compass.ts; the dome and buddies in
 * src/components/CompassPieces.tsx.
 */

const LEVEL_KEY = 'mathme:compass:level'
const INFO: Record<Level, string> = { Easy: '4×4 · quarter turns', Normal: '5×5 · turns and mirrors', Hard: '6×6 · every turn and mirror' }

export default function Compass() {
  const [level, setLevel] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [run, setRun] = useState(1)
  const help = useHowTo('compass')
  const start = (l: Level) => { savePref(LEVEL_KEY, l); setLevel(l); setRun(r => r + 1) }

  return <>
    <Game key={`${level}:${run}`} level={level} onHelp={help.show} onAgain={() => start(level)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={start} newLabel="New run" tone="lilac"
        onNew={() => { markTried('compass'); start(level) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
    <AnimatePresence>{help.open && <CompassHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'study' | 'out' | 'turn' | 'recall' | 'reveal' | 'replay'

/** The five skies of a run: how many were found in each so far. */
function Pips({ found, of }: { found: number[]; of: number }) {
  return (
    <div className="flex gap-1">
      {Array.from({ length: RUN }, (_, i) => {
        const f = found[i], full = f === of
        return <motion.span key={i} initial={false} animate={{ scale: f === undefined ? 1 : [1.5, 1] }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}
          className="grid h-6 min-w-6 place-items-center rounded-full px-1 text-[11px] font-extrabold num"
          style={{ background: f === undefined ? 'var(--color-soft)' : full ? PALETTE.sun[0] : PALETTE.lilac[0], color: f === undefined ? 'var(--color-muted)' : PALETTE.sun[2], boxShadow: f === undefined ? undefined : `0 2px 0 ${full ? PALETTE.sun[1] : PALETTE.lilac[1]}` }}>
          {f === undefined ? i + 1 : full ? '★' : f}</motion.span>
      })}
    </div>
  )
}

function Game({ level, onAgain, onHelp, picker }: { level: Level; onAgain: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const { count } = LEVEL[level]
  const [k, setK] = useState(0)
  const [sky, setSky] = useState<Sky>(() => makeSky(level))
  const [phase, setPhase] = useState<Phase>('study')
  const [pin, setPin] = useState<Cell | null>(null)
  const [taps, setTaps] = useState<Cell[]>([])
  const [turned, setTurned] = useState(false)
  const [snap, setSnap] = useState(false)
  const [found, setFound] = useState<number[]>([])
  const [line, setLine] = useState<ReactNode>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; placed: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'recall' ? 'think' : 'idle')
  useImmersive(!celebrate)

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, reduce ? Math.min(ms, 200) : ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const startedAt = useRef(Date.now())

  // Each new sky: the buddies pop up one by one, each with its own note.
  useEffect(() => { sky.buddies.forEach((_, i) => later(() => sfx.compassHello(i), 90 + i * 100)) }, [sky])

  const result = judge(sky, taps)
  const m = MOVES[sky.move]

  const tapCell = (c: Cell) => {
    if (phase === 'study') {
      setPin(c); sfx.compassPin(); buzz(12)
      setLine(sky.buddies.some(b => b[0] === c[0] && b[1] === c[1]) ? 'Pin in! The buddies are watching it. Turn the sky when you have the shape.' : 'Pin in. Turn the sky when you have the shape.')
      return
    }
    if (phase !== 'recall') return
    sfx.tap(); buzz(6)
    const next = toggle(taps, c, count)
    setTaps(next)
    setLine(next.length === count ? 'That\'s one square for each buddy. Light them up!' : `${next.length} of ${count}.`)
  }

  const turn = () => {
    if (phase !== 'study' || !pin) return
    setPhase('out'); sfx.compassSleep(count); buzz(15); setLine('Lights out… the buddies doze off.')
    later(() => {
      setPhase('turn'); setTurned(true); sfx.compassTurn(m.mirror); react('aha')
      setLine(m.mirror ? 'The sky flips over like a mirror!' : 'The sky turns, and your pin rides along.')
      later(() => { setPhase('recall'); setLine(`Tap the ${count} squares where the buddies are now.`) }, 1150)
    }, 650)
  }

  const check = () => {
    if (phase !== 'recall' || taps.length < count) return
    setPhase('reveal')
    const r = judge(sky, taps)
    r.found.forEach((_, i) => later(() => sfx.compassFound(i), 60 + i * 120))
    if (r.missed.length) later(() => sfx.compassMiss(), 420 + r.found.length * 120)
    later(() => {
      if (r.placed === r.of) { sfx.win(); react('party'); blast(0.25); buzz(30) } else if (r.placed * 2 >= r.of) react('encourage'); else react('oops')
    }, 200 + r.found.length * 120)
    if (r.missed.length) markTried('compass')
    setFound(f => [...f, r.placed])
    setLine(skyLine(r.placed, r.of))
  }

  /** Play the move again with the buddies awake, so you can see where each one rode to. */
  const replay = () => {
    if (phase !== 'reveal') return
    setPhase('replay'); setSnap(true); setTurned(false)
    later(() => setSnap(false), 60)
    later(() => { setTurned(true); sfx.compassTurn(m.mirror) }, 600)
    later(() => setPhase('reveal'), 1800)
  }

  const finish = () => {
    const placed = found.reduce((a, b) => a + b, 0), missed = RUN * count - placed
    const stars = starsFor(missed)
    const reward = completeOther('compass', {
      correct: placed, attempted: RUN * count, durationMs: Date.now() - startedAt.current, score: placed, xp: xpForRun(level, stars), tag: levelKey(level), stars, helped: false,
    })
    setWon({ reward, stars, placed }); react('party')
    later(() => setCelebrate(true), 500)
  }

  const next = () => {
    if (k + 1 >= RUN) { finish(); return }
    timers.current.forEach(clearTimeout); timers.current = []
    setK(k + 1); setSky(makeSky(level)); setPhase('study'); setPin(null); setTaps([]); setTurned(false); setSnap(true); setLine(null)
    later(() => setSnap(false), 60)
  }

  if (won && celebrate) {
    const total = RUN * count
    return (
      <Celebrate stars={won.stars} perfect={won.stars === 3} reward={won.reward} kicker={`${level.toUpperCase()} · COMPASS`} mood={won.stars === 3 ? 'starstruck' : 'party'}
        headline={won.placed === total ? 'Every buddy found!' : `${won.placed} of ${total} found`}
        sub={won.placed === total ? 'Five skies, not one buddy lost.' : 'Miss two or fewer in a run for 2 stars, none for 3.'}
        onAgain={onAgain} againLabel="New run"
        tiles={<>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
          <PopTile label="FOUND" tone="mint">{won.placed}</PopTile>
          <PopTile label="MISSED" tone="pink">{total - won.placed}</PopTile>
        </>} />
    )
  }

  const show = phase === 'study' ? 'awake' : phase === 'out' ? 'sleepy' : phase === 'reveal' || phase === 'replay' ? (phase === 'replay' ? 'awake' : 'reveal') : 'none'
  const dark = phase === 'out' || phase === 'turn' || phase === 'recall'
  const party = phase === 'reveal' && result.placed === result.of
  const msg = line ?? (pin ? 'Turn the sky when you have the shape.' : k === 0
    ? <>Study the {count} buddies, then tap a square to plant your <b className="text-ink">pin</b>. Inside the group works best.</>
    : `Sky ${k + 1} of ${RUN}. Plant your pin.`)

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Compass" sub="Plant a pin, watch the sky turn, find the buddies." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Sky <b className="num font-display text-lg text-ink">{Math.min(k + 1, RUN)}</b>/{RUN}</span>
        <Pips found={found} of={count} />
        <span className="text-sm font-extrabold text-muted">Found <b className="num font-display text-lg text-ink">{found.reduce((a, b) => a + b, 0)}</b></span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <MoveCard move={sky.move} go={turned} still={reduce || snap} />
        <AnimatePresence>
          {phase === 'recall' && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="flex shrink-0 items-center gap-1 rounded-full bg-soft px-3 py-1 font-display font-bold text-ink">
              {Array.from({ length: count }, (_, i) => (
                <motion.span key={i} className="size-3 rounded-full" initial={false}
                  animate={{ scale: i < taps.length ? [1.5, 1] : 1, background: i < taps.length ? PALETTE[BUDDY[i % BUDDY.length].tone][0] : 'var(--color-line)' }} />
              ))}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-4">
        <Dome size={Math.min(340, typeof window === 'undefined' ? 340 : window.innerWidth - 40)} snap={snap} still={reduce} onTap={tapCell}
          v={{ n: sky.n, buddies: sky.buddies, move: sky.move, show, pin, taps, turned, dark, party }} />
      </div>

      <div className="mt-4"><PiSays pi={pi}>{msg}</PiSays></div>

      <div className="mt-3 flex min-h-14 flex-wrap items-center gap-2">
        {phase === 'study' && <Btn tone="violet" className="flex-1 text-xl" disabled={!pin} onClick={turn}>{pin ? 'Turn the sky' : 'Plant your pin first'}</Btn>}
        {phase === 'recall' && <Btn tone="mint" className="flex-1 text-xl" disabled={taps.length < count} onClick={check}>
          {taps.length < count ? `Tap ${count - taps.length} more` : 'Light them up'}</Btn>}
        {(phase === 'reveal' || phase === 'replay') && <>
          <Chip on={phase === 'replay'} onClick={replay}><Icon name="refresh" size={16} /> Show the move</Chip>
          {!won && <Btn tone="sun" className="flex-1 text-xl" onClick={next}>{k + 1 >= RUN ? 'Finish the run' : 'Next sky'}</Btn>}
        </>}
      </div>

      <Strategy mode="compass">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't try to remember every buddy on its own. Plant the pin inside the biggest group and remember the group as one shape around the pin: "one to its right, one below". After the move, the pin shows where that shape went, and you only have to turn the shape.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A stray far from the group is the one to give a little extra thought: say where it is from the pin, like "three squares down". Turns keep a shape's handedness; a mirror flips it, so a buddy on the pin's left ends up on its right.</p>
      </Strategy>
    </div>
  )
}
