import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import { HowToBtn } from '../components/HowTo'
import HexHowTo from '../components/HexHowTo'
import { HexBoard, RaceMeter } from '../components/HexPieces'
import { Icon } from '../components/icons'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Buddy from '../components/buddies/Buddy'
import type { Feel } from '../components/buddies/body'
import { boardLabel, chain, coachMove, empty, FULL_KEY, LADDER, levelKey, PI, piMove, race, startStep, TOP, TOP_KEY, winner, xpForWin, YOU, type Cell, type Who } from '../lib/hex'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Hex's plain boards, as the game began (the Race look): a duel against Ip on a board of
 * hexagons. You are yellow and link top to bottom, Ip is purple and links
 * left to right, and you always go first. Dashed outlines show your shortest
 * way through, and a meter counts how many more hexes each side needs.
 *
 * One win unlocks the next board, one size bigger, where Ip slips less;
 * after 7×7 comes Ip at full strength. A loss replays the same board. The
 * rules and Ip live in src/lib/hex.ts.
 */

type Phase = 'you' | 'pi' | 'won' | 'lost'
const PI_THINK_MS = 600
/** How long Ip's hex stays lit before it lands, so you always see Ip's move. */
const PI_AIM_MS = 420
/** How long the winning chain glows before the celebration. */
const GLOW_MS = 1500

export default function HexClassic({ onBack }: { onBack: () => void }) {
  const d = useData()
  const [help, setHelp] = useState(false)
  const top = startStep(d.best[TOP_KEY])
  const [step, setStep] = useState(top)
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)

  const go = (s: number) => { setStep(s); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <button type="button" onClick={onBack} className="mb-1 inline-flex items-center gap-1 rounded-xl py-1 pr-2 text-sm font-extrabold text-muted hover:text-ink"><Icon name="back" size={18} />Back to the rivals</button>
      <PageTitle back={false} title="Hex, plain boards" sub="Just you and Ip. Link your yellow top and bottom before Ip links its purple left and right." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-1.5" role="group" aria-label="Boards">
        {LADDER.map((_, k) => (
          <Chip key={k} on={k === step} tone="sun" onClick={() => { if (k <= top && k !== step) { setStreak(0); go(k) } }}>
            <span className={k > top ? 'opacity-40' : ''} aria-label={k > top ? `${boardLabel(k)}, locked` : undefined}>{boardLabel(k)}</span>
          </Chip>
        ))}
      </div>
      <Duel key={`${step}-${round}`} step={step} streak={streak} best={d.best[FULL_KEY] ?? 0}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('hex') }}
        onNext={() => go(Math.min(step + 1, TOP))} onAgain={() => go(step)} />

      <Strategy mode="hex">
        <p className="mt-2 font-semibold leading-relaxed text-body">Two of your hexes with two empty hexes between them make a <b>bridge</b>. If Ip takes one gap, take the other and they stay linked. Bridges cross the board almost twice as fast as a straight line.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Blocking right next to Ip rarely works on a big board: Ip just steps round. Block a little ahead of Ip's chain, with a hex that is also part of your own.</p>
      </Strategy>

      <AnimatePresence>{help && <HexHowTo onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}

function Duel({ step, streak, best, onResult, onNext, onAgain }: {
  step: number; streak: number; best: number
  onResult: (won: boolean) => void; onNext: () => void; onAgain: () => void
}) {
  const { n, slip, wild, name } = LADDER[step]
  const [cells, setCells] = useState<Cell[]>(() => empty(n))
  const [phase, setPhase] = useState<Phase>('you')
  const [aiming, setAiming] = useState<number | null>(null)
  const [tip, setTip] = useState<number | null>(null)
  const [moves, setMoves] = useState(0)
  const [mood, setMood] = useState<Feel>('hello')
  const [said, setSaid] = useState(step === TOP ? 'Full strength: Ip plays its best every move.' : step === 0 ? 'You go first. Tap any hexagon.' : `${name} board, ${n}×${n}. You go first.`)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; unlocked: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moves > 0 && !celebrate)

  const you = race(n, cells, YOU), them = race(n, cells, PI)
  const done = phase === 'won' || phase === 'lost'

  function finish() {
    const nextStreak = streak + 1
    const unlocked = step < TOP && setBest(TOP_KEY, step + 1)
    if (step === TOP) setBest(FULL_KEY, nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('hex', { correct: 1, attempted: 1, durationMs: ms, score: n, xp: xpForWin(step, coached.current), tag: levelKey(step), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, unlocked, coached: coached.current })
  }

  function piTurn(cur: Cell[]) {
    setPhase('pi'); setMood(m => (m === 'shock' ? m : 'think')); setSaid('Ip is thinking…')
    later(() => {
      const m = piMove(n, cur, { slip, wild }, Math.random)
      setAiming(m); sfx.aim()
      later(() => {
        const next = cur.slice(); next[m] = PI
        setCells(next); setAiming(null); sfx.hexPiPlace()
        if (winner(n, next) === PI) {
          setPhase('lost'); setSaid('Ip linked left to right!'); setMood('gloat'); sfx.piWins(); buzz(60); onResult(false)
          return
        }
        setPhase('you'); setMood(race(n, next, PI).need === 1 ? 'plot' : 'wait')
        if (race(n, next, PI).need === 1) setSaid('Careful: Ip needs just one more hex.')
        else if (race(n, next, YOU).need > race(n, cur, YOU).need) setSaid('Ip cut your way through. Find another.')
        else setSaid('Your move.')
      }, PI_AIM_MS)
    }, PI_THINK_MS)
  }

  function tap(i: number) {
    if (phase !== 'you' || cells[i] !== 0) return
    started.current ??= performance.now()
    const next = cells.slice(); next[i] = YOU
    setCells(next); setMoves(m => m + 1); setTip(null); sfx.hexPlace()
    if (winner(n, next) === YOU) {
      setPhase('won'); setSaid('You linked top to bottom!'); setMood('fume')
      later(() => sfx.ripple(chain(n, next, YOU).length), 120)
      later(finish, 500)
      later(() => setCelebrate(true), GLOW_MS)
      return
    }
    if (race(n, next, PI).need > race(n, cells, PI).need) setMood('shock'); else setMood('think')
    piTurn(next)
  }

  const doCoach = () => {
    coached.current = true
    setTip(coachMove(n, cells))
    setSaid('Pi coaches: the glowing hex is where Pi would play in your place.')
  }

  if (won && celebrate) return (
    <Celebrate beatIp reward={won.reward} mood="party" kicker={`${boardLabel(step).toUpperCase()} · DUEL`} headline="You beat Ip!"
      sub={won.unlocked ? `${step + 1 === TOP ? 'Ip at full strength' : `The ${boardLabel(step + 1)} board`} is unlocked` : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={step < TOP ? onNext : onAgain} againLabel={step < TOP ? 'Next board' : 'Play again'}
      tiles={<>
        <PopTile label="BOARD" tone="sun">{n}×{n}</PopTile>
        <PopTile label="MOVES" tone="orange">{moves}</PopTile>
        <PopTile label={step === TOP ? 'BEST' : 'STREAK'} tone="sky">{step === TOP ? Math.max(best, won.streak) : won.streak}</PopTile>
      </>} />
  )

  const winWho: Who | null = phase === 'won' ? YOU : phase === 'lost' ? PI : null
  return (
    <Card>
      <div className="flex items-center gap-3">
        <Buddy who="ip" feel={mood} crown={phase === 'lost'} back="#7c56bd" className="size-24 rounded-3xl" />
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
      </div>
      <div className="mt-2 flex justify-center gap-5 text-sm font-extrabold text-muted">
        <span>{step === TOP ? 'Full strength' : `Board ${step + 1} of ${TOP}`}</span>
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
      </div>
      <div className="mt-3">
        <HexBoard n={n} cells={cells} onTap={phase === 'you' ? tap : undefined} aiming={aiming} tip={done ? null : tip}
          chainOf={winWho ? chain(n, cells, winWho) : []} chainWho={winWho ?? YOU}
          route={done ? [] : you.route.filter(i => cells[i] === 0)} />
      </div>
      {!done && <RaceMeter you={you.need} pi={them.need} n={n} />}

      <AnimatePresence>
        {phase === 'lost' && (
          <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
            <Card tone="lilac" className="p-4 text-center">
              <div className="font-display text-2xl font-bold">Ip got through</div>
              <p className="mt-1 font-semibold">Tip: two of your hexes with two empty hexes between them can't be cut. If Ip takes one gap, take the other.</p>
              <Btn tone="violet" className="mt-3 w-full" onClick={onAgain}>Try again</Btn>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {!done && (
        <div className="mt-4 flex gap-3">
          <HoldBtn onDone={doCoach} disabled={phase !== 'you'}>Hold: Pi coaches</HoldBtn>
        </div>
      )}
    </Card>
  )
}
