import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Btn, Card, Chip, PageTitle, Pill, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CheckoutHowTo from '../components/CheckoutHowTo'
import { LiftPicture, ProofCard } from '../components/CheckoutPieces'
import CheckoutStage from '../components/CheckoutStage'
import type { CheckoutShow, Hit, Tell } from '../components/checkoutShow'
import {
  bestKey, bustWhy, canFinish, CLAIM_PENALTY, deal, judge, keepsCombo, LEVELS, levelTag, par, parseDart, points, routeText,
  RUN_SECONDS, SPECS, spotOf, VISIT, xpFor, type Dart, type Level, type Verdict,
} from '../lib/checkout'
import { comboMult, type Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Checkout (Training): darts. Each card is a score, and the score is a height:
 * Pi is in a lift that many points up. Throw darts to bring it down to exactly
 * 0, where a locked gate opens for a double, in as few darts as you can. Par is
 * the fewest darts possible. On Hard some cards can't be finished in three
 * darts, and spotting one (with the proof to see why) scores too. Rules, par
 * and the proof live in src/lib/checkout.ts. The house, the lift and the darts
 * are src/components/checkoutShow.ts, which stages each throw after this page
 * has scored it, so the clock never waits for the show.
 */

const LEVEL_KEY = 'mathme:checkout:level'
const BLURB: Record<Level, string> = {
  Easy: 'Scores up to 60: one or two darts, ending on a double.',
  Medium: 'Scores 61 to 120: set up a double with your first darts.',
  Hard: 'Scores 100 to 170. Some can’t be done in three: spot them.',
}

interface Outcome { head: string; sub: string; tone: Tone; gain?: number }
interface Final { points: number; outs: number; atPar: number; proved: number; cards: number; best: number; xp: number; wrong: number }

const sum = (t: readonly Dart[]) => t.reduce((a, b) => a + b.v, 0)
/** The moments a card's ending can be read on the lift: only then does the page say it in words. */
const ENDS: ReadonlySet<Tell['k']> = new Set(['home', 'boing', 'locked', 'short', 'empty'])
/** How long the lift hangs between floors before the proof comes up (ms). */
const STUCK_MS = 1000

function Play({ level, onEnd, onQuit }: { level: Level; onEnd: (f: Final) => void; onQuit: () => void }) {
  const reduce = useReducedMotion()
  const cant = SPECS[level].cant
  const show = useRef<CheckoutShow | null>(null)
  const [card, setCard] = useState(() => deal(level))
  const [thrown, setThrown] = useState<Dart[]>([])
  const [phase, setPhase] = useState<'aim' | 'result' | 'proof'>('aim')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  /** The ending has been seen, so its words may come up. */
  const [told, setTold] = useState(false)
  const [proofUp, setProofUp] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const [time, setTime] = useState(RUN_SECONDS)
  const [typed, setTyped] = useState('')
  const [flash, setFlash] = useState<{ id: number; text: string } | null>(null)
  // The run's tally lives in a ref so timers and key handlers always see the latest. What is on screen follows once the lift has told it.
  const s = useRef({ combo: 0, best: 0, points: 0, outs: 0, atPar: 0, proved: 0, cards: 0, xp: 0, wrong: 0, last: performance.now(), over: false })
  const [tally, setTally] = useState({ points: 0, combo: 0 }), heard = useRef(1)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const say = (text: string, ms: number) => { const id = Date.now(); setFlash({ id, text }); later(() => setFlash(f => (f?.id === id ? null : f)), ms) }

  const left = card - sum(thrown)
  const live = phase === 'aim' && thrown.length < VISIT

  /** The points and the combo catch up with the run. */
  function reveal() {
    const { points, combo } = s.current
    setTold(true)
    setTally({ points, combo })
    if (comboMult(combo) > heard.current) sfx.combo()
    heard.current = comboMult(combo)
  }
  function next() {
    if (s.current.over) return
    const c = deal(level, card)
    show.current?.next(c)
    setCard(c); setThrown([]); setOutcome(null); setTold(false); setProofUp(false); setClaimed(false); setTyped(''); setPhase('aim')
  }

  // The clock runs while you play; it stops while a proof is on screen, so reading why costs nothing.
  useEffect(() => {
    if (phase === 'proof') return
    const t = window.setInterval(() => setTime(x => Math.max(0, x - 1)), 1000)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => {
    if (show.current) show.current.nervous = time <= 10
    if (s.current.over) return
    if (time === 0) {
      s.current.over = true
      const r = s.current
      // Time running out isn't a win: the results screen celebrates a new best.
      sfx.roundOver()
      later(() => onEnd({ points: r.points, outs: r.outs, atPar: r.atPar, proved: r.proved, cards: r.cards, best: r.best, xp: r.xp, wrong: r.wrong }), 900)
    } else if (time <= 10) sfx.tick(1)
  }, [time]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A card is settled: score it at once, then deal the next when its moment has played. */
  function settle(v: Verdict | 'proof', darts: Dart[]) {
    const r = s.current
    r.cards++
    r.combo = keepsCombo(v) ? r.combo + 1 : 0
    r.best = Math.max(r.best, r.combo)
    const gain = points(v, card, r.combo)
    const now = performance.now()
    r.points += gain; r.xp += xpFor(v, r.combo, now - r.last); r.last = now
    const way = routeText(card), p = par(card), labels = darts.map(d => d.label).join(' ')
    if (v === 'proof') {
      r.proved++
      setOutcome({ head: 'Proved!', sub: `No three darts finish ${card}`, tone: 'mint', gain })
      setPhase('proof'); later(() => setProofUp(true), STUCK_MS)
      return
    }
    if (v === 'par') { r.outs++; r.atPar++; setOutcome({ head: 'Checkout!', sub: `${labels} · par ${p}`, tone: 'mint', gain }) }
    else if (v === 'over') { r.outs++; setOutcome({ head: `Out in ${darts.length}`, sub: `Par was ${p}: ${way}`, tone: 'sky', gain }) }
    else if (v === 'bust') setOutcome({ head: 'Bust!', sub: `${bustWhy(card, darts)}. Pi’s way: ${way}`, tone: 'coral' })
    else setOutcome({ head: 'No checkout', sub: `${card - sum(darts)} left. Pi’s way: ${way}`, tone: 'orange' })
    setPhase('result')
    later(next, v === 'par' ? 1400 : 2600)
  }

  function land(h: Hit) {
    if (!live || s.current.over) return
    const darts = [...thrown, h.d]
    setThrown(darts)
    show.current?.throwAt(h)
    const v = judge(card, darts)
    if (v) settle(v, darts)
  }

  function claim() {
    if (phase !== 'aim' || claimed || thrown.length > 0 || s.current.over) return
    if (!canFinish(card)) { show.current?.prove(); settle('proof', []); return }
    s.current.combo = 0; s.current.wrong++
    setClaimed(true); setTime(x => Math.max(0, x - CLAIM_PENALTY)); reveal()
    show.current?.nope()
    say(`It can be done in ${par(card)} darts. −${CLAIM_PENALTY} seconds, combo lost`, 2200)
  }

  // Keyboard: type a dart (t20, d16, 25, bull) and press Enter to throw it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'proof' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (proofUp) next(); return }
      if (!live) return
      if (e.key === 'Enter') {
        const d = parseDart(typed)
        if (d) { const [x, y] = spotOf(d); land({ d, x, y }) } else if (typed) sfx.bump()
        setTyped('')
      } else if (e.key === 'Backspace') setTyped(x => x.slice(0, -1))
      else if (e.key === 'Escape') setTyped('')
      else if (/^[0-9a-zA-Z]$/.test(e.key)) setTyped(x => (x + e.key).slice(-4))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const mult = comboMult(tally.combo)
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <motion.div animate={time <= 10 && !reduce ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.5, repeat: time <= 10 && !reduce ? Infinity : 0 }}>
          <Pill icon="timer" color={time <= 10 ? '#d64545' : 'var(--color-ink)'}><span className="num">{time}s</span></Pill>
        </motion.div>
        <AnimatePresence mode="popLayout">
          {tally.combo > 0 && (
            <motion.div key={mult} initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="rounded-full bg-sun px-3 py-1.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d99a00]">
              {tally.combo} in a row{mult > 1 ? ` · ×${mult}` : ''}
            </motion.div>
          )}
        </AnimatePresence>
        <Pill icon="star" color="#d99a00"><span className="num">{tally.points}</span></Pill>
      </div>

      <CheckoutStage show={show} level={level} card={card} left={left} thrown={thrown.length} hidden={proofUp} onThrow={land}
        onTell={e => { if (ENDS.has(e.k) || e.k === 'proved') reveal() }} />

      {proofUp
        ? <>
            <Card tone="mint" className="!py-2 text-center">
              <div className="font-display text-xl font-bold">Proved!{outcome?.gain ? <span className="num ml-2 text-base">+{outcome.gain}</span> : null}</div>
            </Card>
            <ProofCard score={card} />
            <Btn tone="violet" className="mt-3 w-full" onClick={next} autoFocus>Next card</Btn>
          </>
        : (
          // One place for everything said during a card, so the page fits a phone: the ending, the button on Hard, or how to throw.
          <div className="mt-3 flex min-h-14 items-center justify-center">
            {flash
              ? <div className="w-full" aria-live="polite"><Card tone="coral" className="!py-2 text-center font-display text-lg font-bold leading-tight">{flash.text}</Card></div>
              : outcome && told && phase === 'result'
                ? <motion.div className="w-full" initial={{ scale: 0.6, opacity: 0, y: 6 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} aria-live="polite">
                    <Card tone={outcome.tone} className="!py-2 text-center">
                      <div className="font-display text-xl font-bold leading-tight">{outcome.head}{outcome.gain ? <span className="num ml-2 text-base">+{outcome.gain}</span> : null}</div>
                      <div className="text-sm font-bold opacity-80">{outcome.sub}</div>
                    </Card>
                  </motion.div>
                : typed ? <span className="num rounded-full bg-card px-3 py-1 text-sm font-bold">{typed.toUpperCase()}… (Enter throws)</span>
                : cant ? <CantBtn className="w-full max-w-xs" disabled={!live || thrown.length > 0 || claimed} onClick={claim} />
                : phase === 'aim' ? <span className="text-center text-xs font-bold text-muted">Press to aim, let go to throw. Or type t20, d16, bull.</span> : null}
          </div>
        )}
    </div>
  )
}

export default function Checkout() {
  const help = useHowTo('checkout')
  const [level, setLevelState] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [runKey, setRunKey] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; record: boolean; level: Level } | null>(null)
  const t0 = useRef(0), held = useRef(false)
  useEffect(() => { held.current = help.open }, [help.open])
  useImmersive(phase !== 'intro')

  const setLevel = (l: Level) => { setLevelState(l); savePref(LEVEL_KEY, l) }
  const start = () => { t0.current = performance.now(); setRunKey(k => k + 1); setPhase('play') }
  const end = (f: Final) => {
    const record = f.points > 0 && setBest(bestKey(level), f.points)
    const reward = completeOther('checkout', {
      correct: f.atPar + f.proved, attempted: f.cards + f.wrong, durationMs: Math.round(performance.now() - t0.current),
      score: f.points, xp: f.xp, bestCombo: f.best, tag: levelTag(level),
    })
    setOut({ f, reward, record, level }); setPhase('done')
  }

  if (phase === 'play') return <Play key={runKey} level={level} onEnd={end} onQuit={() => setPhase('intro')} />

  if (phase === 'done' && out) {
    const { f } = out
    const cant = SPECS[out.level].cant
    return (
      <Celebrate best={out.record} reward={out.reward} mood={out.record ? 'starstruck' : f.atPar >= 5 ? 'party' : f.atPar >= 2 ? 'proud' : 'encourage'} party={out.record}
        kicker={out.record ? 'NEW BEST!' : 'TIME!'} headline={`${f.points.toLocaleString()} points`}
        sub={`${out.level} · best ${(getData().best[bestKey(out.level)] ?? f.points).toLocaleString()}`} onAgain={start}
        tiles={<>
          <PopTile label="CHECKOUTS" tone="mint">{f.outs}</PopTile>
          <PopTile label="AT PAR" tone="sun">{f.atPar}</PopTile>
          <PopTile label="BEST COMBO" tone="pink">{f.best}</PopTile>
          {cant && <PopTile label="PROVED" tone="sky">{f.proved}</PopTile>}
        </>}>
        <p className="text-center text-sm font-bold text-muted">
          {out.level === 'Easy' ? 'A checkout ends on a double, so any even score up to 40 is one dart: 36 is D18, 22 is D11.'
            : out.level === 'Medium' ? 'Pros leave 32 or 40 when they can: miss into the single and you still have a double left.'
            : 'Above 120, two darts can’t set up a double, so 159 and 162 to 169 (but not 164 or 167) have no checkout.'}
        </p>
      </Celebrate>
    )
  }

  const best = getData().best[bestKey(level)]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Checkout" sub="Darts down to exactly 0, finishing on a double. Practises subtraction and planning backwards." action={<HowToBtn onClick={help.show} />} />
      <div className="flex flex-wrap gap-2">
        {LEVELS.map(l => <Chip key={l} tone="coral" on={l === level} onClick={() => setLevel(l)}>{l}</Chip>)}
      </div>
      <Card className="mt-4 flex items-center gap-3">
        <Mascot mood="think" size={64} />
        <div>
          <div className="font-display text-lg font-bold">{level}</div>
          <p className="text-sm font-semibold text-body">{BLURB[level]}</p>
        </div>
      </Card>
      <Card className="mt-4">
        <LiftPicture held={held} />
        <ul className="mt-3 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Bring Pi down to exactly 0. Every dart sinks the lift by its points.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="lock" size={18} /></span>Only a double, the gold ring, opens the gate.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Finish at par for the full card. Over par scores half.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="x" size={18} /></span>Below 0, or 1 left, is a bust: nothing scores.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="timer" size={18} /></span>{RUN_SECONDS} seconds. Checkouts at par in a row build a combo.</li>
        </ul>
      </Card>
      <div className="mt-4 flex justify-center">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best on {level}: {best ? best.toLocaleString() : '—'}</span>
      </div>
      <Btn tone="coral" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <AnimatePresence>{help.open && <CheckoutHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
