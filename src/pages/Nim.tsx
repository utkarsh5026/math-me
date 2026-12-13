import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LayoutGroup, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { type Mood } from '../components/Mascot'
import { bestKey, columns, deal, heapOf, isCold, isEmpty, LEVEL, LEVELS, moundRows, moundSpot, piMove, winningMoves, xpForWin, type Level } from '../lib/nim'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Nim, direction C of the Corner prototypes: a duel against Pi with heaps of
 * candies. Tap a candy to take it and every candy above it. Whoever takes
 * the last candy wins. The logic and Pi's play live in src/lib/nim.ts.
 *
 * The look is direction A of the Nim piles prototypes: wrapped sweets heaped
 * in brick-pattern mounds on plates. Hover or focus a candy and everything a
 * tap would take lifts together. What you take arcs down into your bowl;
 * Pi first lights up what it is about to take, then it floats up into Pi's
 * bowl. Each candy keeps an id so motion can fly it from mound to bowl.
 */

type Phase = 'ask' | 'you' | 'pi' | 'won' | 'lost'
type Who = 'you' | 'pi'
const PI_THINK_MS = 700
/** How long Pi's pick stays lit before the candies leave, so you always see Pi's move. */
const PI_AIM_MS = 520
const SWEET = ['#ff8fb8', '#ffa76b', '#6fd3ff', '#b8f28c']
const sweetOf = (id: string) => SWEET[Number(id.split('-')[0]) % SWEET.length]
const RING: Record<Who, string> = { you: '#ffc83d', pi: '#7b61ff' }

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
  // Every candy gets an id (`heap-index`) so it can fly from its mound to a bowl.
  const [heaps, setHeaps] = useState<string[][]>(() => deal(level, tricky).map((n, h) => Array.from({ length: n }, (_, i) => `${h}-${i}`)))
  const [tray, setTray] = useState<Record<Who, string[]>>({ you: [], pi: [] })
  const [batch, setBatch] = useState<string[]>([])
  const [taking, setTaking] = useState<{ heap: number; from: number; who: Who } | null>(null)
  const [hover, setHover] = useState<{ heap: number; from: number } | null>(null)
  const [popped, setPopped] = useState(-1)
  const [phase, setPhase] = useState<Phase>(tricky ? 'ask' : 'you')
  const [mood, setMood] = useState<Mood>('happy')
  const [said, setSaid] = useState(tricky ? 'Who should start this one?' : 'Your move. Tap a candy to take it and the ones above it.')
  const [bits, setBits] = useState(false)
  const [coach, setCoach] = useState<[number, number] | null>(null)
  const [moveCount, setMoveCount] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moveCount > 0 && !celebrate)

  const sizes = heaps.map(h => h.length)

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('nim', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  /** Light up the candies first, then move them into the taker's bowl a moment later. */
  function take(heap: number, from: number, who: Who, cur: string[][]) {
    const gone = cur[heap].slice(from)
    setTaking({ heap, from, who }); setHover(null)
    later(() => {
      const next = cur.map((h, i) => (i === heap ? h.slice(0, from) : h))
      const left = next.map(h => h.length)
      setHeaps(next); setBatch(gone); setTray(t => ({ ...t, [who]: [...t[who], ...gone] })); setTaking(null); setPopped(heap)
      sfx.take(gone.length); sfx.swish(who === 'pi')
      if (who === 'you') {
        if (isEmpty(left)) {
          setPhase('won'); setMood('wow'); setSaid('You took the last candy!'); sfx.win()
          later(finish, 500)
          later(() => setCelebrate(true), 1300)
          return
        }
        if (isCold(left)) { setMood('sad'); sfx.gulp() }
        later(() => piTurn(next), 350)
      } else if (isEmpty(left)) {
        setPhase('lost'); setMood('cheer'); setSaid('Pi took the last candy!'); sfx.piWins(); buzz(60); setBits(true); onResult(false)
      } else if (isCold(left)) { setPhase('you'); setMood('happy'); setSaid('Your move.') }
      else { setPhase('you'); setMood('sad'); setSaid('Pi looks worried. Your move.') }
    }, who === 'pi' ? PI_AIM_MS : 40)
  }

  function piTurn(cur: string[][]) {
    setPhase('pi'); setMood('think'); setSaid('Pi is thinking…')
    later(() => {
      const from = cur.map(h => h.length)
      const to = piMove(from, slip)
      if (!to) return
      const heap = heapOf(from, to)
      const n = from[heap] - to[heap]
      setSaid(`Pi takes ${n} from heap ${heap + 1}.`); sfx.aim()
      take(heap, to[heap], 'pi', cur)
    }, PI_THINK_MS)
  }

  const tap = (heap: number, from: number) => {
    if (phase !== 'you' || taking) return
    started.current ??= performance.now()
    setPhase('pi'); setCoach(null); setMoveCount(c => c + 1)
    take(heap, from, 'you', heaps)
  }

  const doCoach = () => {
    const m = winningMoves(sizes)[0]
    coached.current = true
    if (!m) { setCoach(null); setSaid('No move wins from here. Take one candy and hope Pi slips.'); return }
    const i = heapOf(sizes, m)
    setCoach([i, m[i]])
    setSaid(`Pi coaches: tap the glowing candy to leave ${m[i]} in that heap.`)
  }

  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood="beaten" party kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Pi!"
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
  // Four heaps get smaller candies so the row still fits a phone.
  const size = heaps.length > 3 ? 24 : 30
  const rise = size * 0.78
  const moundHeight = (moundRows(max) - 1) * rise + size + 8
  /** What lights up: Pi's (or your) take while it happens, else the hover preview on your turn. */
  const lit = (heap: number, i: number) => taking
    ? taking.heap === heap && i >= taking.from
    : phase === 'you' && !!hover && hover.heap === heap && i >= hover.from
  const thinking = phase === 'pi' && !taking

  return (
    <Card>
      <LayoutGroup>
        <div className="flex items-center gap-3">
          <motion.div animate={thinking ? { rotate: [0, -6, 6, 0] } : { rotate: 0 }} transition={{ duration: PI_THINK_MS / 1000, repeat: thinking ? Infinity : 0 }}>
            <Mascot mood={mood} size={64} />
          </motion.div>
          <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <div className="flex flex-1 justify-center gap-5 text-sm font-extrabold text-muted">
            <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
            <span>Best <b className="num font-display text-lg text-ink">{best}</b></span>
          </div>
          <div className="w-1/2"><Bowl ids={tray.pi} label="Pi's bowl" batch={batch} size={size} /></div>
        </div>

        <div className={`mt-4 flex items-end justify-center ${heaps.length > 3 ? 'gap-3' : 'gap-5'}`}>
          {heaps.map((h, hi) => (
            <div key={hi} onMouseLeave={() => setHover(null)}>
              <div className="relative mx-auto" style={{ width: size * 3, height: moundHeight }}>
                {h.map((id, i) => {
                  const spot = moundSpot(i), on = lit(hi, i), who = taking?.who ?? 'you'
                  const glow = !!coach && coach[0] === hi && coach[1] === i
                  return (
                    <motion.button key={id} layoutId={id} type="button" disabled={phase !== 'you'}
                      aria-label={`Heap ${hi + 1}: take ${h.length - i} ${h.length - i === 1 ? 'candy' : 'candies'}, leaving ${i}`}
                      onMouseEnter={() => setHover({ heap: hi, from: i })} onFocus={() => setHover({ heap: hi, from: i })} onBlur={() => setHover(null)}
                      onClick={() => tap(hi, i)}
                      className="absolute disabled:cursor-default" style={{ left: spot.half * size / 2, bottom: spot.row * rise, zIndex: i }}
                      animate={{ y: on ? -6 : 0, rotate: on && taking?.who === 'pi' ? [0, -8, 8, 0] : 0, scale: glow ? [1, 1.12, 1] : 1 }}
                      transition={glow ? { scale: { duration: 0.8, repeat: Infinity }, default: { type: 'spring', stiffness: 400, damping: 20 } } : { type: 'spring', stiffness: 400, damping: 20 }}>
                      <Sweet color={SWEET[hi % SWEET.length]} size={size} ring={on ? RING[who] : glow ? RING.you : null} />
                    </motion.button>
                  )
                })}
              </div>
              <div className="mx-auto h-2 rounded-full bg-line" style={{ width: size * 3.4 }} />
              <motion.span key={`${hi}-${h.length}`} initial={popped === hi ? { scale: 1.5, color: '#7b61ff' } : false} animate={{ scale: 1, color: 'var(--color-ink)' }}
                transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="num mt-1 block text-center font-display text-2xl font-bold">{h.length}</motion.span>
            </div>
          ))}
        </div>

        <div className="mt-3 w-1/2"><Bowl ids={tray.you} label="Your bowl" batch={batch} size={size} /></div>
      </LayoutGroup>

      {bits && (
        <div className="mt-4 rounded-2xl bg-soft p-3">
          <p className="mb-2 text-center text-sm font-bold text-muted">Each heap split into {cols.join('s, ')}s. Pi always leaves an even count in every column.</p>
          <table className="num mx-auto font-display font-bold">
            <thead><tr><th className="px-2 text-muted">heap</th>{cols.map(c => <th key={c} className="px-3 text-muted">{c}</th>)}</tr></thead>
            <tbody>
              {sizes.map((h, i) => <tr key={i}><td className="px-2 text-center">{h}</td>{cols.map(c => <td key={c} className="px-3 text-center">{h & c ? '●' : '·'}</td>)}</tr>)}
              <tr className="border-t-2 border-line">
                <td className="px-2 text-center text-muted">count</td>
                {cols.map(c => { const k = sizes.filter(h => h & c).length; return <td key={c} className="px-3 text-center" style={{ color: k % 2 ? '#ff6b6b' : '#22c493' }}>{k}</td> })}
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

/** A wrapped sweet: a round candy with a shine and a twist of wrapper on each side. */
function Sweet({ color, size, ring }: { color: string; size: number; ring: string | null }) {
  const end = { borderTop: `${size * 0.2}px solid transparent`, borderBottom: `${size * 0.2}px solid transparent` }
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <span className="absolute top-1/2 -translate-y-1/2" style={{ ...end, left: -size * 0.18, borderRight: `${size * 0.26}px solid ${color}` }} />
      <span className="absolute top-1/2 -translate-y-1/2" style={{ ...end, right: -size * 0.18, borderLeft: `${size * 0.26}px solid ${color}` }} />
      <span className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #ffffffcc 0 18%, ${color} 19%)`, boxShadow: ring ? `0 0 0 3px ${ring}` : 'inset 0 -3px 0 rgba(0,0,0,0.15)' }} />
    </span>
  )
}

/** Where taken candies land. The latest batch arrives one after another. */
function Bowl({ ids, label, batch, size }: { ids: string[]; label: string; batch: string[]; size: number }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-line px-2 py-1.5">
      <div className="mb-1 flex justify-between text-xs font-extrabold text-muted"><span>{label}</span><span className="num">{ids.length}</span></div>
      <div className="flex min-h-6 flex-wrap gap-1 pl-1">
        {ids.map(id => {
          const k = batch.indexOf(id)
          return (
            <motion.span key={id} layoutId={id} transition={{ type: 'spring', stiffness: 220, damping: 20, delay: k >= 0 ? k * 0.06 : 0 }}>
              <Sweet color={sweetOf(id)} size={size * 0.55} ring={null} />
            </motion.span>
          )
        })}
      </div>
    </div>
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
