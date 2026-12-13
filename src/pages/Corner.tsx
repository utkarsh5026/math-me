import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { bestKey, coldSquares, deal, distance, isCold, isCorner, LEVEL, LEVELS, moves, piMove, winningMoves, xpForWin, type Level, type Pos } from '../lib/corner'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Corner, direction A ("queen board"): a duel against Pi. Tap the queen to
 * lift it and see its rails, then tap a square on a rail to slide it there.
 * Whoever lands in the corner wins. The logic and Pi's play live in
 * src/lib/corner.ts.
 */

type Phase = 'ask' | 'you' | 'pi' | 'won' | 'lost'
const PI_THINK_MS = 750

export default function Corner() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [tricky, setTricky] = useState(false)
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0

  const next = (t = false) => { setTricky(t); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Corner" sub="A duel against Pi. Take turns sliding the queen left, down or diagonally down-left. Whoever lands it in the corner wins." />
      <div className="mb-4 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next() }} options={LEVELS.map(l => ({ v: l, label: `${l} ${LEVEL[l].n}×${LEVEL[l].n}` }))} />
      </div>
      <Duel key={`${level}-${round}`} level={level} tricky={tricky} streak={streak} best={best}
        onResult={won => setStreak(s => (won ? s + 1 : 0))} onNext={() => next()} onTricky={() => next(true)} />

      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Work backwards from the corner. A square right next to it is a gift to whoever moves next. So which squares can only move onto gifts? Those are the squares to hand to Pi.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Lose a duel and Pi will show you every one of those squares on the board. Look at how they line up: the gaps grow by one each time.</p>
      </Card>
    </div>
  )
}

function Duel({ level, tricky, streak, best, onResult, onNext, onTricky }: {
  level: Level; tricky: boolean; streak: number; best: number
  onResult: (won: boolean) => void; onNext: () => void; onTricky: () => void
}) {
  const { n, slip } = LEVEL[level]
  const cell = Math.min(40, Math.floor(320 / n))
  const [pos, setPos] = useState<Pos>(() => deal(n, tricky))
  const [phase, setPhase] = useState<Phase>(tricky ? 'ask' : 'you')
  const [mood, setMood] = useState<Mood>('happy')
  const [said, setSaid] = useState(tricky ? 'Who should start this one?' : 'Your move. Tap the queen.')
  const [lifted, setLifted] = useState(false)
  const [beat, setBeat] = useState<Pos[]>([])
  const [showBeat, setShowBeat] = useState(false)
  const [coach, setCoach] = useState<Pos | null>(null)
  const [why, setWhy] = useState(false)
  const [moveCount, setMoveCount] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moveCount > 0 && !celebrate)

  const targets = useMemo(() => new Set(moves(pos).map(p => p.join())), [pos])
  const gold = useMemo(() => coldSquares(n), [n])

  /** One plink per square the queen passes, rising as it goes. */
  const glide = (from: Pos, to: Pos) => { for (let i = 0; i < Math.min(distance(from, to), 10); i++) later(() => sfx.plink(i), i * 45) }

  function piTurn(from: Pos) {
    setPhase('pi'); setMood('think'); setSaid('Pi is thinking…'); setLifted(false)
    later(() => {
      const to = piMove(from, slip)
      if (!to) return
      glide(from, to); setPos(to)
      if (isCold(to)) setBeat(b => [...b, to])
      if (isCorner(to)) {
        setPhase('lost'); setMood('cheer'); setSaid('Pi got there first!'); sfx.piWins(); buzz(60); onResult(false)
      } else if (isCold(to)) { setPhase('you'); setMood('happy'); setSaid('Your move.') }
      else { setPhase('you'); setMood('sad'); setSaid('Pi looks worried. Your move.') }
    }, PI_THINK_MS)
  }

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('corner', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level) })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  function play(to: Pos) {
    started.current ??= performance.now()
    glide(pos, to); setPos(to); setLifted(false); setCoach(null); setMoveCount(c => c + 1)
    if (isCorner(to)) {
      setPhase('won'); setMood('wow'); setSaid('You won!'); sfx.win()
      later(finish, 500)
      later(() => setCelebrate(true), 1300) // let the queen land in the corner first
      return
    }
    if (isCold(to)) { setMood('sad'); sfx.gulp() }
    piTurn(to)
  }

  const tap = (p: Pos) => {
    if (phase !== 'you') return
    if (p[0] === pos[0] && p[1] === pos[1]) { setLifted(l => !l); sfx.tap(); return }
    if (!targets.has(p.join())) {
      sfx.wrong(); buzz(30)
      setSaid(lifted ? 'The queen only slides left, down or diagonally down-left.' : 'Tap the queen first.')
      return
    }
    play(p)
  }

  const doCoach = () => {
    const m = winningMoves(pos)[0] ?? null
    coached.current = true
    setCoach(m); setLifted(true)
    setSaid(m ? 'Pi coaches: the gold dot is the square to hand over.' : "No square wins from here. Take a small step and hope Pi slips.")
  }

  const showWhy = () => { setWhy(true); gold.forEach((_, i) => later(() => sfx.plink(Math.min(i, 12)), i * 120)) }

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

      <div className="relative mx-auto mt-3 overflow-hidden rounded-2xl border-4 border-lilac-d" style={{ width: cell * n + 8, height: cell * n + 8 }}>
        <div className="grid" style={{ gridTemplateColumns: `repeat(${n}, ${cell}px)` }}>
          {Array.from({ length: n * n }, (_, i) => {
            const cx = i % n, cy = n - 1 - Math.floor(i / n)
            const key = `${cx},${cy}`
            const queen = cx === pos[0] && cy === pos[1]
            const rail = lifted && phase === 'you' && targets.has(key)
            const beaten = showBeat && beat.some(b => b[0] === cx && b[1] === cy)
            const gi = why ? gold.findIndex(p => p[0] === cx && p[1] === cy) : -1
            return (
              <button key={key} type="button" onClick={() => tap([cx, cy])} tabIndex={queen || rail ? 0 : -1}
                aria-label={queen ? `Queen, ${cx} across and ${cy} up from the corner${lifted ? ', lifted' : ''}` : `${cx} across, ${cy} up${rail ? ', the queen can slide here' : ''}`}
                className="relative grid place-items-center" style={{ width: cell, height: cell, background: (cx + cy) % 2 ? 'var(--color-card)' : 'color-mix(in srgb, var(--color-lilac) 45%, var(--color-card))' }}>
                {cx === 0 && cy === 0 && <Icon name="target" size={cell * 0.6} className="text-mint" />}
                {rail && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute size-1/3 rounded-full" style={{ background: coach && coach[0] === cx && coach[1] === cy ? '#ffc83d' : '#7b61ff99' }} />}
                {beaten && <span className="absolute size-1/4 rounded-full bg-sun/70" />}
                {gi >= 0 && <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: gi * 0.12, type: 'spring', stiffness: 500, damping: 20 }} className="absolute inset-1 rounded-lg bg-sun/80" />}
              </button>
            )
          })}
        </div>
        <motion.div className="pointer-events-none absolute grid place-items-center" initial={false}
          animate={{ left: pos[0] * cell + 4, top: (n - 1 - pos[1]) * cell + 4, scale: lifted ? 1.15 : 1 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }}
          style={{ width: cell, height: cell }}>
          <span className="grid place-items-center rounded-full bg-sun text-[#4a2c00] shadow-[0_3px_0_#d99a00]" style={{ width: cell * 0.82, height: cell * 0.82 }}><Icon name="crown" size={cell * 0.55} /></span>
        </motion.div>
      </div>

      {phase === 'ask' && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={() => { setPhase('you'); setSaid('Your move. Tap the queen.') }}>I'll start</Btn>
          <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={() => { started.current ??= performance.now(); piTurn(pos) }}>You start, Pi</Btn>
        </div>
      )}

      {playing && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-3 text-base" onClick={() => setShowBeat(b => !b)}>{showBeat ? 'Hide' : 'Show'} Pi's squares ({beat.length})</Btn>
          <HoldBtn onDone={doCoach}>Hold: Pi coaches</HoldBtn>
        </div>
      )}

      {why && <p className="mt-3 text-center font-bold">Gold squares can't reach each other, and every other square can reach one. Land on gold and Pi can never win.</p>}

      {(phase === 'lost' || phase === 'won') && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 flex flex-wrap items-center justify-center gap-3">
          {phase === 'lost' && !why && <Btn tone="sun" onClick={showWhy}>Show me why</Btn>}
          {phase === 'lost' && <Btn onClick={onNext}>Rematch</Btn>}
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
