import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { type Mood } from '../components/Mascot'
import { bestKey, columns, deal, heapOf, isCold, isEmpty, LEVEL, LEVELS, piMove, taken, winningMoves, xpForWin, type Level } from '../lib/nim'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Nim, direction C of the Corner prototypes: a duel against Pi with heaps of
 * candies. Tap a candy to take it and every candy above it. Whoever takes
 * the last candy wins. The logic and Pi's play live in src/lib/nim.ts.
 */

type Phase = 'ask' | 'you' | 'pi' | 'won' | 'lost'
const PI_THINK_MS = 750
const CANDY = ['#ffa76b', '#b8f28c', '#c9b8ff', '#6fd3ff']

export default function Nim() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [tricky, setTricky] = useState(false)
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0

  const next = (t = false) => { setTricky(t); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Nim" sub="A duel against Pi. Take turns taking candies from one heap, as many as you like. Whoever takes the last candy wins." />
      <div className="mb-4 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next() }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Duel key={`${level}-${round}`} level={level} tricky={tricky} streak={streak} best={best}
        onResult={won => setStreak(s => (won ? s + 1 : 0))} onNext={() => next()} onTricky={() => next(true)} />

      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Start small. With two heaps, copying Pi wins: keep the heaps equal and Pi always has to break them. So what is the "equal" for three heaps?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Split every heap into 8s, 4s, 2s and 1s, the way you'd write it in binary. Look at the 8-4-2-1 view after Pi moves: Pi always leaves an even number in every column.</p>
      </Card>
    </div>
  )
}

function Duel({ level, tricky, streak, best, onResult, onNext, onTricky }: {
  level: Level; tricky: boolean; streak: number; best: number
  onResult: (won: boolean) => void; onNext: () => void; onTricky: () => void
}) {
  const { slip, max } = LEVEL[level]
  const [heaps, setHeaps] = useState<number[]>(() => deal(level, tricky))
  const [phase, setPhase] = useState<Phase>(tricky ? 'ask' : 'you')
  const [mood, setMood] = useState<Mood>('happy')
  const [said, setSaid] = useState(tricky ? 'Who should start this one?' : 'Your move. Tap a candy to take it and the ones above it.')
  const [bits, setBits] = useState(false)
  const [coach, setCoach] = useState<[number, number] | null>(null)
  const [lastPi, setLastPi] = useState<number | null>(null)
  const [moveCount, setMoveCount] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moveCount > 0 && !celebrate)

  function piTurn(from: number[]) {
    setPhase('pi'); setMood('think'); setSaid('Pi is thinking…')
    later(() => {
      const to = piMove(from, slip)
      if (!to) return
      sfx.take(taken(from, to)); setHeaps(to); setLastPi(heapOf(from, to))
      if (isEmpty(to)) {
        setPhase('lost'); setMood('cheer'); setSaid('Pi took the last candy!'); sfx.piWins(); buzz(60); setBits(true); onResult(false)
      } else if (isCold(to)) { setPhase('you'); setMood('happy'); setSaid('Your move.') }
      else { setPhase('you'); setMood('sad'); setSaid('Pi looks worried. Your move.') }
    }, PI_THINK_MS)
  }

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('nim', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level) })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  const take = (heap: number, leave: number) => {
    if (phase !== 'you') return
    started.current ??= performance.now()
    const to = heaps.map((v, i) => (i === heap ? leave : v))
    sfx.take(heaps[heap] - leave); setHeaps(to); setCoach(null); setLastPi(null); setMoveCount(c => c + 1)
    if (isEmpty(to)) {
      setPhase('won'); setMood('wow'); setSaid('You took the last candy!'); sfx.win()
      later(finish, 500)
      later(() => setCelebrate(true), 1300)
      return
    }
    if (isCold(to)) { setMood('sad'); sfx.gulp() }
    piTurn(to)
  }

  const doCoach = () => {
    const m = winningMoves(heaps)[0]
    coached.current = true
    if (!m) { setCoach(null); setSaid('No move wins from here. Take one candy and hope Pi slips.'); return }
    const i = heapOf(heaps, m)
    setCoach([i, m[i]])
    setSaid(`Pi coaches: tap the glowing candy to leave ${m[i]} in that heap.`)
  }

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Pi!"
      sub={won.newBest ? 'New best streak' : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={onNext} againLabel="Next duel"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="MOVES" tone="orange">{moveCount}</PopTile>
      </>} />
  )

  const playing = phase === 'you' || phase === 'pi'
  const cols = columns(max)
  return (
    <Card>
      <div className="flex items-center gap-3">
        <motion.div animate={phase === 'pi' ? { rotate: [0, -6, 6, 0] } : { rotate: 0 }} transition={{ duration: PI_THINK_MS / 1000, repeat: phase === 'pi' ? Infinity : 0 }}>
          <Mascot mood={mood} size={64} />
        </motion.div>
        <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
      </div>
      <div className="mt-3 flex justify-center gap-5 text-sm font-extrabold text-muted">
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
        <span>Best <b className="num font-display text-lg text-ink">{best}</b></span>
      </div>

      <div className="mt-4 flex items-end justify-center gap-4 sm:gap-6">
        {heaps.map((h, hi) => (
          <div key={hi} className="flex flex-col items-center">
            <div className="flex flex-col-reverse items-center gap-1" style={{ minHeight: max * 32 }}>
              <AnimatePresence initial={false}>
                {Array.from({ length: h }, (_, i) => {
                  const glow = coach && coach[0] === hi && coach[1] === i
                  return (
                    <motion.button key={i} type="button" disabled={phase !== 'you'} onClick={() => take(hi, i)}
                      initial={{ scale: 0 }} animate={glow ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                      transition={glow ? { duration: 0.8, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
                      exit={{ y: -40, opacity: 0, scale: 0.6, transition: { duration: 0.25 } }}
                      whileHover={phase === 'you' ? { y: -2 } : undefined}
                      aria-label={`Heap ${hi + 1}: take ${h - i} ${h - i === 1 ? 'candy' : 'candies'}, leaving ${i}`}
                      className="h-7 w-12 rounded-full sm:w-14"
                      style={{ background: CANDY[hi % CANDY.length], boxShadow: glow ? '0 0 0 4px #ffc83d, 0 3px 0 rgba(0,0,0,0.18)' : '0 3px 0 rgba(0,0,0,0.18)' }} />
                  )
                })}
              </AnimatePresence>
            </div>
            <motion.span key={`${h}-${lastPi === hi}`} initial={lastPi === hi ? { scale: 1.4 } : false} animate={{ scale: 1 }}
              className="num mt-2 font-display text-2xl font-bold">{h}</motion.span>
          </div>
        ))}
      </div>

      {bits && (
        <div className="mt-4 rounded-2xl bg-soft p-3">
          <p className="mb-2 text-center text-sm font-bold text-muted">Each heap split into {cols.join('s, ')}s. Pi always leaves an even count in every column.</p>
          <table className="num mx-auto font-display font-bold">
            <thead><tr><th className="px-2 text-muted">heap</th>{cols.map(c => <th key={c} className="px-3 text-muted">{c}</th>)}</tr></thead>
            <tbody>
              {heaps.map((h, i) => <tr key={i}><td className="px-2 text-center">{h}</td>{cols.map(c => <td key={c} className="px-3 text-center">{h & c ? '●' : '·'}</td>)}</tr>)}
              <tr className="border-t-2 border-line">
                <td className="px-2 text-center text-muted">count</td>
                {cols.map(c => { const k = heaps.filter(h => h & c).length; return <td key={c} className="px-3 text-center" style={{ color: k % 2 ? '#ff6b6b' : '#22c493' }}>{k}</td> })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {phase === 'ask' && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={() => { setPhase('you'); setSaid('Your move. Tap a candy to take it and the ones above it.') }}>I'll start</Btn>
          <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={() => { started.current ??= performance.now(); piTurn(heaps) }}>You start, Pi</Btn>
        </div>
      )}

      {playing && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-3 text-base" onClick={() => setBits(b => !b)}>{bits ? 'Hide' : 'Show'} 8-4-2-1 view</Btn>
          <HoldBtn onDone={doCoach}>Hold: Pi coaches</HoldBtn>
        </div>
      )}

      {phase === 'lost' && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 flex justify-center">
          <Btn onClick={onNext}>Rematch</Btn>
        </motion.div>
      )}

      {/* Only before the first move or after a loss, so a duel that's going badly can't be swapped away to keep a streak. */}
      {(phase === 'lost' || (moveCount === 0 && (phase === 'you' || phase === 'ask'))) && (
        <div className="mt-3 text-center">
          <button type="button" className="min-h-11 text-sm font-bold text-muted underline" onClick={onTricky}>Deal a tricky start</button>
        </div>
      )}
    </Card>
  )
}

/** Press and hold, so coaching (which costs the clean-win bonus) is never taken by accident. */
function HoldBtn({ onDone, children }: { onDone: () => void; children: ReactNode }) {
  const [held, setHeld] = useState(false)
  const t = useRef<number | undefined>(undefined)
  const start = () => { setHeld(true); t.current = window.setTimeout(() => { setHeld(false); onDone() }, 800) }
  const stop = () => { setHeld(false); clearTimeout(t.current) }
  return (
    <button type="button" onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !held) { e.preventDefault(); start() } }} onKeyUp={stop}
      className="relative min-h-11 flex-1 touch-none overflow-hidden rounded-2xl bg-sun px-3 py-2.5 font-display font-bold text-deep shadow-[0_5px_0_#d99a00]">
      <motion.span className="absolute inset-y-0 left-0 bg-white/50" initial={false} animate={{ width: held ? '100%' : '0%' }} transition={{ duration: held ? 0.8 : 0.1, ease: 'linear' }} />
      <span className="relative">{children}</span>
    </button>
  )
}
