import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BalanceHowTo from '../components/BalanceHowTo'
import BalancePlan from '../components/BalancePlan'
import BalanceStage from '../components/BalanceStage'
import { PathCard } from '../components/BalancePieces'
import type { BalanceShow } from '../components/balanceShow'
import {
  accuse, bestKey, canWeigh, capacity, coachPlace, coinCount, LEVEL, LEVELS, OUT_TEXT, OUTS, piLine, piPick, planTree, sides, splitOf, startHyps, statusOf, suspectsOf, xpForWin,
  type Hyp, type Level, type Out, type Place, type PlanNode, type Play, type Side,
} from '../lib/balance'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

/**
 * Balance: find Pi's fake coin with a few weighings. Pi is the scales, a tray
 * in each hand, and decides which one drops (src/components/balanceShow.ts).
 * Before you weigh, three paths show how many cases each result would leave,
 * and Pi always takes the biggest, so the aim is to make the three paths even.
 * The rules, Pi's choice and the exact solver live in src/lib/balance.ts.
 */

type Phase = 'weigh' | 'deciding' | 'accuse' | 'won' | 'lost'

export default function Balance() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0
  const help = useHowTo('balance')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Balance" sub={`Which coin is fake? Streak ${streak}, best ${best}`} action={<HowToBtn onClick={help.show} />} />
      <div className="mb-3 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); setRound(r => r + 1) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Round key={`${level}-${round}`} level={level} streak={streak} best={best} paused={help.open}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('balance') }} onNext={() => setRound(r => r + 1)} />

      <Strategy mode="balance">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every weighing has three results: left down, even, right down. Pi always shows the one that leaves the most possible fakes, so a weighing is only as good as its biggest path.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">With 2 weighings left you can tell apart at most 3 × 3 = 9 cases, with 3 at most 27. So split the cases as evenly as you can into three paths. That's why 10 coins can't be done in 2 weighings, and why 12 coins that may be heavy or light (24 cases) just fit in 3.</p>
      </Strategy>
      <AnimatePresence>{help.open && <BalanceHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

/** A move made while Pi decides. It is kept, and played as soon as the trays have dropped. */
type Move = { c: number; to?: Side | null }

function Round({ level, streak, best, paused, onResult, onNext }: {
  level: Level; streak: number; best: number; paused: boolean; onResult: (won: boolean) => void; onNext: () => void
}) {
  const { suspects, spare, weighs, either } = LEVEL[level]
  const total = coinCount(level)
  const show = useRef<BalanceShow | null>(null)
  const [hyps, setHyps] = useState<Hyp[]>(() => startHyps(level))
  const [place, setPlace] = useState<Place>(() => Array(total).fill(null))
  const [used, setUsed] = useState(0)
  const [phase, setPhase] = useState<Phase>('weigh')
  /** The result the trays show, or null once coins have moved again. */
  const [tilt, setTilt] = useState<Out | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [said, setSaid] = useState(`I hid one fake coin${either ? ", heavier or lighter" : ", and it's heavier"}. You have ${weighs} weighings.${spare ? ' R is a real one.' : ''}`)
  const [hint, setHint] = useState(0)
  /** Pi's line about the result it just picked (hooks balance-2). `n` replays the entrance. */
  const [quip, setQuip] = useState<{ text: string; n: number } | null>(null)
  const quips = useRef<string[]>([])
  const reduce = useReducedMotion()
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean; plan: PlanNode }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [waiting, setWaiting] = useState<readonly Move[]>([])
  const coached = useRef(false)
  /** The weighings made and what Pi showed, for the plan tree after a win. */
  const plays = useRef<Play[]>([])
  const started = useRef<number | null>(null)
  useImmersive((used > 0 || place.some(Boolean)) && !celebrate)

  const { L, R } = sides(place)
  const left = weighs - used
  const isSpare = (c: number) => c >= suspects
  const tag = (c: number) => (isSpare(c) ? 'R' : `${c + 1}`)
  /** What a path counts: suspects when the fake is always heavy, else cases (a coin and a direction). */
  const count = (hs: readonly Hyp[]) => (either ? hs.length : suspectsOf(hs).length)
  const unit = (n: number) => (either ? `${n} ${n === 1 ? 'possibility' : 'possibilities'}` : `${n} ${n === 1 ? 'suspect' : 'suspects'}`)
  /** On the heavy-or-light levels, a coin that could only be one of them gets an arrow. */
  const markOf = (hs: readonly Hyp[], c: number) => { const s = statusOf(hs, c); return either && s.heavy !== s.light ? (s.heavy ? '↑' : '↓') : null }
  const real = (hs: readonly Hyp[], c: number) => { const s = statusOf(hs, c); return !s.heavy && !s.light }

  const pick = (c: number | null) => { setSel(c); show.current?.select(c) }
  const moveTo = (next: Place) => {
    started.current ??= performance.now()
    pick(null); setTilt(null); setPlace(next); show.current?.put(next)
  }
  /** Put a coin on a tray, or back in line (null). */
  function put(c: number, s: Side | null) {
    if (phase === 'deciding') { setWaiting(w => [...w, { c, to: s }]); show.current?.hurry(); return }
    if (phase !== 'weigh') return
    if (place[c] === s) { pick(null); show.current?.drop(c); return }
    moveTo(place.map((x, i) => (i === c ? s : x)))
  }
  /** A tap picks a coin up; then tap a tray (or anyone on it) to put it there. While naming the fake, a tap picks the fake. */
  function tap(c: number) {
    if (phase === 'deciding') { setWaiting(w => [...w, { c }]); show.current?.hurry(); return }
    if (phase === 'accuse') {
      if (isSpare(c)) { show.current?.refuse(false); setQuip(null); setSaid('That one is real, and we both know it. Tap another coin.') } else { setPicked(c); show.current?.choose(c) }
      return
    }
    if (phase !== 'weigh') return
    if (sel !== null && sel !== c && place[c] !== null && place[c] !== place[sel]) put(sel, place[c])
    else pick(sel === c ? null : c)
  }
  // Moves made while Pi was deciding are played in order, one a render, once coins can move again.
  useEffect(() => {
    if (!waiting.length || phase === 'deciding') return
    const [m, ...rest] = waiting
    setWaiting(phase === 'weigh' ? rest : [])
    if (phase === 'weigh') { if (m.to === undefined) tap(m.c); else put(m.c, m.to) }
  })

  function weigh() {
    if (phase === 'deciding') { show.current?.hurry(); return }
    if (phase !== 'weigh') return
    if (!canWeigh(place)) {
      const d = L.length - R.length
      show.current?.refuse(); setQuip(null)
      setSaid(d ? `Not yet: my ${d > 0 ? 'left' : 'right'} tray has ${Math.abs(d)} more. Make them match.` : 'My trays are empty. Put the same number of coins on each.')
      return
    }
    // The rules decide first; the show only stages the answer, and the words wait for it to land.
    const out = piPick(hyps, place), next = splitOf(hyps, place)[out], cornered = next.length <= 1
    const freed = Array.from({ length: suspects }, (_, c) => c).filter(c => real(next, c) && !real(hyps, c))
    plays.current.push({ place, out })
    pick(null); setPhase('deciding'); setTilt(null); setQuip(null); setSaid('Hmm… which way should it go?')
    show.current?.weigh(out, freed, () => {
      const line = piLine(out, cornered, quips.current), done = used + 1 >= weighs || cornered
      quips.current.push(line.text)
      setHyps(next); setTilt(out); setUsed(used + 1); setHint(0); setPhase(done ? 'accuse' : 'weigh')
      setQuip({ text: line.text, n: used + 1 }); setSaid(`${OUT_TEXT[out]} ${unit(count(next))} left.${done ? ' Which coin is the fake? Tap it.' : ''}`)
      show.current?.setMarks(Array.from({ length: total }, (_, c) => markOf(next, c)))
      if (cornered) show.current?.sulk()
    })
  }

  function name(d: 1 | -1) {
    if (picked === null || phase !== 'accuse') return
    const r = accuse(hyps, picked, d)
    setQuip(null)
    if (r.ok) {
      // The win counts at once, so leaving during the show keeps it.
      const nextStreak = streak + 1, newBest = setBest(bestKey(level), nextStreak), ms = started.current === null ? 0 : performance.now() - started.current
      const reward = completeOther('balance', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, coached.current), tag: bestKey(level), helped: coached.current })
      onResult(true)
      setWon({ reward, streak: nextStreak, newBest, coached: coached.current, plan: planTree(level, plays.current) })
      setPhase('won'); setSaid(`Caught! Coin ${picked + 1} is the ${d === 1 ? 'heavy fake: solid lead' : 'light fake: hollow inside'}.`)
      show.current?.catchIt(picked, d, !coached.current, () => setCelebrate(true))
    } else {
      setPhase('lost'); onResult(false); show.current?.tooEarly(r.other?.c ?? null)
      setSaid(r.other
        ? `Ha! It could be coin ${r.other.c + 1}${either ? `, ${r.other.d === 1 ? 'heavy' : 'light'}` : ''}. The weighings didn't rule it out, so that's my fake.`
        : 'Not this time.')
    }
  }

  const startAccuse = () => { if (phase === 'weigh') { pick(null); setQuip(null); setPhase('accuse'); setSaid('Which coin is the fake? Tap it.') } }

  /** Hints in steps: first how to look at it, then how many coins, then the weighing itself. */
  function coach() {
    coached.current = true
    setQuip(null)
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
    else if (step === 2) setSaid(`Pi coaches: try ${each} coin${each === 1 ? '' : 's'} on each tray${extra}.`)
    else { moveTo(plan); setSaid('Pi coaches: like this. Now weigh it.') }
  }

  if (won && celebrate) return (
    <Celebrate rang reward={won.reward} mood="beaten" party kicker={`${level.toUpperCase()} · BALANCE`} headline="You found the fake!"
      sub={won.newBest ? 'New best streak' : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={onNext} againLabel="Next coins"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="WEIGHINGS" tone="orange">{used}</PopTile>
      </>}>
      <BalancePlan root={won.plan} level={level} />
    </Celebrate>
  )

  const split = splitOf(hyps, place)
  const most = Math.max(...OUTS.map(o => count(split[o])))
  const whole = Math.max(1, count(hyps))
  const ready = phase === 'deciding' || (phase === 'weigh' && canWeigh(place))
  const on = L.length + R.length, diff = L.length - R.length

  return (
    <div>
      <div className="grid min-h-[56px] place-content-center rounded-2xl bg-card px-3 py-1.5 text-center font-bold leading-snug shadow-[0_4px_0_var(--color-side)]" aria-live="polite">
        <AnimatePresence initial={false}>
          {quip && (
            <motion.span key={quip.n} className="block font-display text-[17px] leading-snug text-violet-d"
              initial={reduce ? false : { opacity: 0, scale: 0.6, y: 6, rotate: -4 }} animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 16 }}>
              {quip.text}
            </motion.span>
          )}
        </AnimatePresence>
        <span className={quip ? 'block text-sm text-body' : 'text-[15px]'}>{said}</span>
      </div>

      <div className="relative mt-3">
        <BalanceStage show={show} place={place} spare={spare} tilt={phase === 'deciding' ? 0 : tilt} sel={sel} picked={picked} moving={phase === 'weigh'} over={phase === 'won' || phase === 'lost'} held={paused}
          tag={tag} note={c => { const m = markOf(hyps, c); return isSpare(c) ? ', known to be real' : real(hyps, c) ? ', ruled out' : m === '↑' ? ', could only be heavy' : m === '↓' ? ', could only be light' : '' }}
          onTap={tap} onPut={put} onDone={() => { if (won) setCelebrate(true) }} />
        {phase === 'weigh' && tilt === null && sel === null && (
          <span className={`pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-1 text-xs font-extrabold ${on === 0 ? 'bg-card text-muted' : diff ? 'bg-orange text-[#5c2400]' : 'bg-mint text-[#06392b]'}`}>
            {on === 0 ? 'Drag coins onto my trays, or tap one' : diff ? `${diff > 0 ? 'Left' : 'Right'} has ${Math.abs(diff)} more` : `${L.length} v ${R.length}: ready to weigh`}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label={ready ? 'If you weigh this, Pi picks the biggest path' : 'The three paths'}>
        {OUTS.map(o => {
          const k = ready ? count(split[o]) : null
          return <PathCard key={o} out={o} k={k} whole={whole} isMost={k !== null && k === most && most > 0} hit={tilt === o && phase !== 'deciding'} />
        })}
      </div>

      <div className="mt-3 flex min-h-[54px] gap-3">
        {(phase === 'weigh' || phase === 'deciding') && <>
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap !px-1 text-[15px]" onClick={startAccuse} disabled={phase !== 'weigh'}>I know the fake</Btn>
          <Btn silent tone="violet" depth={5} className={`flex-1 whitespace-nowrap !px-1 text-[15px] ${ready ? '' : 'opacity-60'}`} onClick={weigh}>Weigh ({left} left)</Btn>
        </>}
        {phase === 'accuse' && picked !== null && (either
          ? <><Btn silent tone="orange" depth={5} className="flex-1 px-2 text-base" onClick={() => name(1)}>Coin {picked + 1} is heavy</Btn>
              <Btn silent tone="sky" depth={5} className="flex-1 px-2 text-base" onClick={() => name(-1)}>Coin {picked + 1} is light</Btn></>
          : <Btn silent tone="orange" depth={5} className="flex-1 px-2 text-base" onClick={() => name(1)}>Coin {picked + 1} is the fake</Btn>)}
        {phase === 'won' && <Btn tone="white" depth={5} className="flex-1 text-base" onClick={() => setCelebrate(true)}>See my plan</Btn>}
        {phase === 'lost' && <Btn depth={5} className="flex-1 text-base" onClick={onNext}>Rematch</Btn>}
      </div>
      {(phase === 'weigh' || phase === 'deciding') && <div className="mt-3 flex"><HoldBtn onDone={coach} disabled={phase !== 'weigh'}>{hint === 0 ? 'Hold: Pi coaches' : hint < 3 ? 'Hold: another hint' : 'Hold: show it again'}</HoldBtn></div>}
    </div>
  )
}
