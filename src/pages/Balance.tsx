import { useEffect, useRef, useState, type ReactNode } from 'react'
import { LayoutGroup, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { type Mood } from '../components/Mascot'
import {
  accuse, bestKey, canWeigh, capacity, coachPlace, coinCount, LEVEL, LEVELS, OUTS, piPick, sides, splitOf, startHyps, statusOf, suspectsOf, xpForWin,
  type Hyp, type Level, type Out, type Place, type Side,
} from '../lib/balance'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Balance, direction C of the Balance prototypes ("seesaw paths"): find Pi's
 * fake coin with a few weighings. Coin critters sit on a playground seesaw.
 * Before you weigh, three paths show how many cases each result would leave,
 * and Pi always takes the biggest, so the aim is to make the three paths even.
 * The rules, Pi's choice and the exact solver live in src/lib/balance.ts.
 */

type Phase = 'weigh' | 'deciding' | 'accuse' | 'won' | 'lost'
const PI_DECIDE_MS = 800
const OUT_TEXT: Record<Out, string> = { 1: 'The left end went down.', 0: 'It stayed even.', [-1]: 'The right end went down.' } as Record<Out, string>
const PATH_LABEL: Record<Out, string> = { 1: 'left down', 0: 'even', [-1]: 'right down' } as Record<Out, string>
const PICK = '#7b61ff', WRONG = '#ff6b6b'

export default function Balance() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0
  const { suspects, weighs, either, spare } = LEVEL[level]

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Balance" sub="Pi hid one fake coin. Weigh coins on the seesaw to find it. Pi doesn't choose the fake until it has to, so plan for every result." />
      <div className="mb-2 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); setRound(r => r + 1) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <p className="mb-4 text-center text-sm font-bold text-muted">
        {suspects} coins · {weighs} weighings · {either ? 'heavier or lighter' : 'heavier'}{spare ? ' · plus 1 coin known to be real' : ''}
      </p>
      <Round key={`${level}-${round}`} level={level} streak={streak} best={best}
        onResult={won => setStreak(s => (won ? s + 1 : 0))} onNext={() => setRound(r => r + 1)} />

      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every weighing has three results: left down, even, right down. Pi always shows the one that leaves the most possible fakes, so a weighing is only as good as its biggest path.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">With 2 weighings left you can tell apart at most 3 × 3 = 9 cases, with 3 at most 27. So split the cases as evenly as you can into three paths. That's why 10 coins can't be done in 2 weighings, and why 12 coins that may be heavy or light (24 cases) just fit in 3.</p>
      </Card>
    </div>
  )
}

function Round({ level, streak, best, onResult, onNext }: {
  level: Level; streak: number; best: number; onResult: (won: boolean) => void; onNext: () => void
}) {
  const { suspects, weighs, either } = LEVEL[level]
  const total = coinCount(level)
  const [hyps, setHyps] = useState<Hyp[]>(() => startHyps(level))
  const [place, setPlace] = useState<Place>(() => Array(total).fill(null))
  const [log, setLog] = useState<Out[]>([])
  const [phase, setPhase] = useState<Phase>('weigh')
  const [tilt, setTilt] = useState<Out>(0)
  const [chosen, setChosen] = useState<Out | null>(null)
  const [bounce, setBounce] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [reveal, setReveal] = useState<Hyp | null>(null)
  const [mood, setMood] = useState<Mood>('happy')
  const [said, setSaid] = useState(either
    ? `I hid one fake coin. It's heavier or lighter, and I won't say which. You have ${weighs} weighings.`
    : `I hid one fake coin, and it's heavier. You have ${weighs} weighings.`)
  const [hint, setHint] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const coached = useRef(false)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive((log.length > 0 || place.some(Boolean)) && !celebrate)

  const { L, R } = sides(place)
  const left = weighs - log.length
  const ready = phase === 'weigh' && canWeigh(place)
  const accusing = phase === 'accuse'
  const isSpare = (c: number) => c >= suspects
  /** What a path counts: suspects when the fake is always heavy, else cases (a coin and a direction). */
  const count = (hs: readonly Hyp[]) => (either ? hs.length : suspectsOf(hs).length)
  const unit = (n: number) => (either ? `${n} ${n === 1 ? 'possibility' : 'possibilities'}` : `${n} ${n === 1 ? 'suspect' : 'suspects'}`)

  const move = (c: number, next: (s: Side | null) => Side | null) => {
    started.current ??= performance.now()
    setTilt(0); setChosen(null)
    setPlace(p => p.map((s, i) => (i === c ? next(s) : s)))
    sfx.clink()
  }

  /** Tray → left end → right end → tray. While naming the fake, a tap picks a coin instead. */
  function tap(c: number) {
    if (accusing) { if (!isSpare(c)) { setPicked(c); sfx.tap() } return }
    if (phase !== 'weigh') return
    move(c, s => (s === null ? 'L' : s === 'L' ? 'R' : null))
  }

  const clear = () => { if (phase === 'weigh' && place.some(Boolean)) { setTilt(0); setChosen(null); setPlace(Array(total).fill(null)); sfx.retract() } }

  function weigh() {
    if (!ready) return
    setPhase('deciding'); setMood('think'); setSaid('Hmm… which way should it go?'); setChosen(null); sfx.creak()
    later(() => {
      const out = piPick(hyps, place)
      const next = splitOf(hyps, place)[out]
      const done = log.length + 1 >= weighs || next.length <= 1
      setHyps(next); setTilt(out); setChosen(out); setLog(l => [...l, out]); setHint(0)
      sfx.clunk(out === 0)
      if (out !== 0) { setBounce(b => b + 1); later(() => sfx.boing(), 120) }
      setMood(next.length === 1 ? 'sad' : 'happy')
      if (done) { setPhase('accuse'); setSaid(`${OUT_TEXT[out]} ${unit(count(next))} left. Which coin is the fake? Tap it.`) }
      else { setPhase('weigh'); setSaid(`${OUT_TEXT[out]} ${unit(count(next))} left.`) }
    }, PI_DECIDE_MS)
  }

  function finish() {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('balance', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: coached.current })
  }

  function name(d: 1 | -1) {
    if (picked === null) return
    const r = accuse(hyps, picked, d)
    if (r.ok) {
      setPhase('won'); setMood('wow'); setSaid(`Caught! Coin ${picked + 1} is the ${d === 1 ? 'heavy' : 'light'} fake.`); sfx.win()
      later(finish, 500)
      later(() => setCelebrate(true), 1300)
    } else {
      setReveal(r.other); setPhase('lost'); setMood('cheer'); sfx.piWins(); buzz(60); onResult(false)
      setSaid(r.other
        ? `Ha! It could be coin ${r.other.c + 1}${either ? `, ${r.other.d === 1 ? 'heavy' : 'light'}` : ''}. The weighings didn't rule it out, so that's my fake.`
        : 'Not this time.')
    }
  }

  const startAccuse = () => { if (phase === 'weigh') { setPhase('accuse'); setSaid('Which coin is the fake? Tap it.') } }

  /** Hints in steps: first how to look at it, then how many coins, then the weighing itself. */
  function coach() {
    coached.current = true
    if (hyps.length <= 1) { setSaid('You already know which coin it is. Tap "I know the fake".'); return }
    const plan = coachPlace(hyps, total, left)
    if (!plan) { setSaid(`No weighing is safe from here: ${unit(count(hyps))} is more than ${left} weighing${left === 1 ? '' : 's'} can always split. Do your best!`); return }
    const step = Math.min(hint + 1, 3)
    setHint(step)
    const each = sides(plan).L.length
    const on = plan.flatMap((p, c) => (p ? [c] : []))
    const kind = (c: number) => { const s = statusOf(hyps, c); return s.heavy && s.light ? 'u' : s.heavy ? 'h' : s.light ? 'l' : 'g' }
    const uses = new Set(on.map(kind))
    const extra = uses.has('h') && uses.has('l') ? ', and mix coins that could only be heavy with ones that could only be light'
      : uses.has('g') ? ', and use a coin you know is real to make the numbers match' : ''
    if (step === 1) setSaid(left === 1
      ? "Pi coaches: I'll show whichever path is biggest, and this is your last weighing. So every path has to end with 1 at most."
      : `Pi coaches: I'll show whichever path is biggest. After this you'll have ${left - 1} weighing${left - 1 === 1 ? '' : 's'}, enough to sort out ${unit(capacity(left - 1))}, so keep every path at ${capacity(left - 1)} or fewer.`)
    else if (step === 2) setSaid(`Pi coaches: try ${each} coin${each === 1 ? '' : 's'} on each end${extra}.`)
    else { setTilt(0); setChosen(null); setPlace(plan); sfx.clink(); setSaid('Pi coaches: like this. Now weigh it.') }
  }

  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood="beaten" party kicker={`${level.toUpperCase()} · BALANCE`} headline="You found the fake!"
      sub={won.newBest ? 'New best streak' : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={onNext} againLabel="Next coins"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="WEIGHINGS" tone="orange">{log.length}</PopTile>
      </>} />
  )

  const split = splitOf(hyps, place)
  const most = Math.max(...OUTS.map(o => count(split[o])))
  const whole = Math.max(1, count(hyps))
  const angle = phase === 'deciding' ? 0 : tilt * -9
  const showPaths = phase === 'weigh' || phase === 'deciding' || (phase === 'accuse' && chosen !== null)

  const end = (side: Side) => {
    const ids = side === 'L' ? L : R
    const up = (side === 'L' && tilt === -1) || (side === 'R' && tilt === 1)
    return (
      <div className={`absolute bottom-[14px] flex w-[124px] flex-wrap-reverse justify-center gap-0.5 ${side === 'L' ? 'left-0' : 'right-0'}`}>
        {ids.map((c, i) => (
          <motion.button key={`${c}-${up ? bounce : 0}`} layoutId={`coin-${c}`} type="button" onClick={() => tap(c)} disabled={phase !== 'weigh' && phase !== 'accuse'}
            aria-label={`Coin ${isSpare(c) ? 'R, known real' : c + 1}, on the ${side === 'L' ? 'left' : 'right'} end`} className="disabled:cursor-default"
            animate={up && phase !== 'deciding' ? { y: [0, -34, 0, -10, 0] } : { y: 0 }}
            transition={up ? { duration: 0.7, delay: i * 0.04 } : { type: 'spring', stiffness: 400, damping: 22 }}>
            <Critter label={isSpare(c) ? 'R' : c + 1} silver={isSpare(c)} size={28} ring={picked === c ? PICK : reveal?.c === c ? WRONG : undefined} />
          </motion.button>
        ))}
      </div>
    )
  }

  return (
    <Card>
      <LayoutGroup>
        <div className="flex items-center gap-3">
          <motion.div animate={phase === 'deciding' ? { rotate: [0, -6, 6, 0] } : { rotate: 0 }} transition={{ duration: 0.6, repeat: phase === 'deciding' ? Infinity : 0 }}>
            <Mascot mood={mood} size={64} />
          </motion.div>
          <div className="flex-1 rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
        </div>
        <div className="mt-3 flex justify-center gap-5 text-sm font-extrabold text-muted">
          <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
          <span>Best <b className="num font-display text-lg text-ink">{best}</b></span>
          <span>Weighings left <b className="num font-display text-lg text-ink">{left}</b></span>
        </div>

        <div className="relative mx-auto mt-3 h-[150px] w-[320px] max-w-full">
          <motion.div className="absolute bottom-[26px] left-0 h-[120px] w-full" style={{ originY: 1 }}
            animate={phase === 'deciding' ? { rotate: [0, -3, 3, -1, 0] } : { rotate: angle }}
            transition={phase === 'deciding' ? { duration: PI_DECIDE_MS / 1000 } : { type: 'spring', stiffness: 140, damping: 11 }}>
            {end('L')}{end('R')}
            <div className="absolute bottom-0 h-3.5 w-full rounded-full" style={{ background: 'linear-gradient(#ffa76b, #d6702e)', boxShadow: '0 3px 0 rgba(0,0,0,.15)' }} />
          </motion.div>
          <div className="absolute bottom-0 left-1/2 h-0 w-0 -translate-x-1/2" style={{ borderLeft: '22px solid transparent', borderRight: '22px solid transparent', borderBottom: '30px solid var(--color-violet)' }} />
        </div>

        <div className="mt-1 rounded-2xl bg-soft p-2.5">
          <div className="mb-1.5 flex justify-between px-1 text-xs font-extrabold text-muted">
            <span>Coin tray</span>
            {phase === 'weigh' && place.some(Boolean) && <button type="button" className="underline" onClick={clear}>Clear the seesaw</button>}
          </div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {Array.from({ length: total }, (_, c) => {
              const s = statusOf(hyps, c), real = !s.heavy && !s.light && !isSpare(c)
              const mark = !isSpare(c) && either && log.length > 0 && (s.heavy !== s.light) ? (s.heavy ? '↑' : '↓') : null
              return place[c] !== null ? <span key={c} className="size-[34px] rounded-full border-2 border-dashed border-line" /> : (
                <div key={c} className="relative">
                  <motion.button layoutId={`coin-${c}`} type="button" onClick={() => tap(c)} disabled={phase === 'deciding' || phase === 'won' || phase === 'lost'}
                    aria-label={`Coin ${isSpare(c) ? 'R, known real' : c + 1}${real ? ', ruled out' : mark === '↑' ? ', could only be heavy' : mark === '↓' ? ', could only be light' : ''}`}
                    className="disabled:cursor-default" transition={{ type: 'spring', stiffness: 400, damping: 22 }} whileTap={{ scale: 0.9 }}>
                    <Critter label={isSpare(c) ? 'R' : c + 1} silver={isSpare(c)} dim={real && !accusing}
                      ring={picked === c ? PICK : reveal?.c === c ? WRONG : undefined} />
                  </motion.button>
                  {mark && <span className="pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 text-[11px] font-black text-orange-d">{mark}</span>}
                </div>
              )
            })}
          </div>
        </div>

        <p className="mt-2 min-h-5 text-center text-sm font-bold text-muted">
          {phase === 'weigh' && !ready && (L.length !== R.length
            ? `Both ends need the same number of coins (${L.length} vs ${R.length}).`
            : 'Tap a coin to put it on the seesaw: once for left, twice for right.')}
          {accusing && picked === null && 'Tap the coin you think is fake.'}
        </p>

        {showPaths && (
          <div className="mt-1">
            <div className="mb-1.5 text-center text-xs font-extrabold tracking-wider text-muted">
              {ready || phase === 'deciding' ? 'IF YOU WEIGH THIS, PI PICKS THE BIGGEST PATH' : 'THE THREE PATHS'}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {OUTS.map(o => {
                const k = ready || phase === 'deciding' ? count(split[o]) : null
                const isMost = k !== null && k === most && most > 0
                const hit = chosen === o && phase !== 'deciding'
                return (
                  <motion.div key={o} animate={hit ? { scale: [1, 1.08, 1] } : { scale: 1 }}
                    className="flex flex-col items-center gap-1 rounded-2xl bg-card p-2 text-center"
                    style={{ boxShadow: hit ? `0 0 0 3px ${PICK}, 0 4px 0 var(--color-side)` : '0 4px 0 var(--color-side)' }}>
                    <span className="text-violet"><TiltIcon out={o} size={30} /></span>
                    <span className="text-[11px] font-extrabold text-muted">{PATH_LABEL[o]}</span>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-line">
                      <motion.div className="h-full rounded-full" style={{ background: isMost ? PICK : '#c9b8ff' }} animate={{ width: `${((k ?? 0) / whole) * 100}%` }} />
                    </div>
                    <span className="num font-display text-xl font-bold">{k ?? '–'}</span>
                    {isMost && <span className="text-[10px] font-black text-violet">Pi's pick</span>}
                  </motion.div>
                )
              })}
            </div>
          </div>
        )}
      </LayoutGroup>

      {(phase === 'weigh' || phase === 'deciding') && (
        <>
          <div className="mt-4 flex gap-3">
            <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={startAccuse} disabled={phase !== 'weigh'}>I know the fake</Btn>
            <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={weigh} disabled={!ready}>Weigh ({left} left)</Btn>
          </div>
          <div className="mt-3 flex"><HoldBtn onDone={coach} disabled={phase !== 'weigh'}>{hint === 0 ? 'Hold: Pi coaches' : hint < 3 ? 'Hold: another hint' : 'Hold: show it again'}</HoldBtn></div>
        </>
      )}

      {accusing && picked !== null && (
        <div className="mt-4 flex flex-wrap justify-center gap-3">
          {either
            ? <><Btn tone="orange" depth={5} className="px-4 text-base" onClick={() => name(1)}>Coin {picked + 1} is heavy</Btn>
                <Btn tone="sky" depth={5} className="px-4 text-base" onClick={() => name(-1)}>Coin {picked + 1} is light</Btn></>
            : <Btn tone="orange" depth={5} className="px-4 text-base" onClick={() => name(1)}>Coin {picked + 1} is the fake</Btn>}
        </div>
      )}

      {phase === 'lost' && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 flex justify-center">
          <Btn onClick={onNext}>Rematch</Btn>
        </motion.div>
      )}
    </Card>
  )
}

/** A coin with two eyes. The known-real spare is silver and marked R. */
function Critter({ label, size = 34, ring, dim, silver }: { label: number | string; size?: number; ring?: string; dim?: boolean; silver?: boolean }) {
  return (
    <span className="relative block" style={{ width: size, height: size, opacity: dim ? 0.4 : 1, transition: 'opacity .3s' }}>
      <span className="num grid size-full place-items-center rounded-full font-display font-bold"
        style={{ fontSize: size * 0.42, color: silver ? '#3a4150' : '#5c3d00',
          background: silver ? 'radial-gradient(circle at 35% 30%, #ffffff 0 14%, #d9dee8 15% 60%, #a3acbd 61%)' : 'radial-gradient(circle at 35% 30%, #fff3c4 0 14%, #ffd75e 15% 60%, #e9ab14 61%)',
          boxShadow: `${ring ? `0 0 0 3px ${ring}, ` : ''}inset 0 -3px 0 rgba(0,0,0,.18), 0 2px 0 rgba(0,0,0,.12)` }}>
{label}
      </span>
      <span className="absolute left-[24%] top-[16%] size-1.5 rounded-full bg-deep" /><span className="absolute right-[24%] top-[16%] size-1.5 rounded-full bg-deep" />
    </span>
  )
}

/** A tiny seesaw showing one result. */
function TiltIcon({ out, size = 28 }: { out: Out; size?: number }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" aria-hidden="true">
      <path d="M20 26V8" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <g transform={`rotate(${out * -16} 20 8)`}><path d="M4 8h32" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /><circle cx="4" cy="12" r="3.5" fill="currentColor" /><circle cx="36" cy="12" r="3.5" fill="currentColor" /></g>
    </svg>
  )
}

/** Press and hold, so coaching (which costs the clean-win bonus) is never taken by accident. */
function HoldBtn({ onDone, disabled, children }: { onDone: () => void; disabled?: boolean; children: ReactNode }) {
  const [held, setHeld] = useState(false)
  const t = useRef<number | undefined>(undefined)
  const start = () => { if (disabled) return; setHeld(true); t.current = window.setTimeout(() => { setHeld(false); onDone() }, 800) }
  const stop = () => { setHeld(false); clearTimeout(t.current) }
  return (
    <button type="button" disabled={disabled} onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}
      onKeyDown={e => { if ((e.key === ' ' || e.key === 'Enter') && !held) { e.preventDefault(); start() } }} onKeyUp={stop}
      className="relative min-h-11 flex-1 touch-none overflow-hidden rounded-2xl bg-sun px-3 py-2.5 font-display font-bold text-deep shadow-[0_5px_0_#d99a00] disabled:opacity-50">
      <motion.span className="absolute inset-y-0 left-0 bg-white/50" initial={false} animate={{ width: held ? '100%' : '0%' }} transition={{ duration: held ? 0.8 : 0.1, ease: 'linear' }} />
      <span className="relative">{children}</span>
    </button>
  )
}
