import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Btn, Card, Chip, CountUp, PageTitle, Pill, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Celebrate, { PopTile, blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CheckoutHowTo from '../components/CheckoutHowTo'
import { Board, ProofCard, Tray, type Thrown } from '../components/CheckoutPieces'
import {
  bestKey, bustWhy, canFinish, CLAIM_PENALTY, deal, judge, keepsCombo, LEVELS, levelTag, par, parseDart, points, routeText,
  RUN_SECONDS, SPECS, spotOf, VISIT, xpFor, type Level, type Verdict,
} from '../lib/checkout'
import { comboMult, type Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Checkout (Training): darts. Each card is a score; throw darts at the board
 * to bring it down to exactly 0, finishing on a double, in as few darts as
 * you can. Par is the fewest darts possible. On Hard some cards can't be
 * finished in three darts, and spotting one (with the proof to see why)
 * scores too. Rules, par and the proof live in src/lib/checkout.ts; the
 * board, tray and proof card in src/components/CheckoutPieces.tsx.
 */

const LEVEL_KEY = 'mathme:checkout:level'
const BLURB: Record<Level, string> = {
  Easy: 'Scores up to 60: one or two darts, ending on a double.',
  Medium: 'Scores 61 to 120: set up a double with your first darts.',
  Hard: 'Scores 100 to 170. Some can’t be done in three: spot them.',
}

interface Outcome { head: string; sub: string; tone: Tone; gain?: number }
interface Final { points: number; outs: number; atPar: number; proved: number; cards: number; best: number; xp: number; wrong: number }

const sum = (t: readonly Thrown[]) => t.reduce((a, b) => a + b.d.v, 0)

function Play({ level, onEnd, onQuit }: { level: Level; onEnd: (f: Final) => void; onQuit: () => void }) {
  const reduce = useReducedMotion()
  const cant = SPECS[level].cant
  const [card, setCard] = useState(() => deal(level))
  const [thrown, setThrown] = useState<Thrown[]>([])
  const [phase, setPhase] = useState<'aim' | 'result' | 'proof'>('aim')
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [claimed, setClaimed] = useState(false)
  const [time, setTime] = useState(RUN_SECONDS)
  const [shake, setShake] = useState(0)
  const [typed, setTyped] = useState('')
  const [flash, setFlash] = useState<{ id: number; text: string; tone: Tone } | null>(null)
  const [, redraw] = useState(0)
  // The run's tally lives in a ref so timers and key handlers always see the latest.
  const s = useRef({ combo: 0, best: 0, points: 0, outs: 0, atPar: 0, proved: 0, cards: 0, xp: 0, wrong: 0, last: performance.now(), over: false })
  const [pi, react] = usePi(time <= 10 ? 'nervous' : 'focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const say = (text: string, tone: Tone, ms = 1400) => { const id = Date.now(); setFlash({ id, text, tone }); later(() => setFlash(f => (f?.id === id ? null : f)), ms) }

  const left = card - sum(thrown)
  const live = phase === 'aim' && thrown.length < VISIT

  function next() {
    if (s.current.over) return
    setThrown([]); setOutcome(null); setClaimed(false); setTyped(''); setPhase('aim')
    setCard(c => deal(level, c))
  }

  // The clock runs while you play; it stops while a proof is on screen, so reading why costs nothing.
  useEffect(() => {
    if (phase === 'proof') return
    const t = window.setInterval(() => setTime(x => Math.max(0, x - 1)), 1000)
    return () => clearInterval(t)
  }, [phase])
  useEffect(() => {
    if (s.current.over) return
    if (time === 0) {
      s.current.over = true
      const r = s.current
      // Time running out isn't a win: the results screen celebrates a new best.
      sfx.roundOver(); react(r.points > 0 ? 'proud' : 'encourage')
      later(() => onEnd({ points: r.points, outs: r.outs, atPar: r.atPar, proved: r.proved, cards: r.cards, best: r.best, xp: r.xp, wrong: r.wrong }), 900)
    } else if (time <= 10) sfx.tick(1)
  }, [time]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A card is settled: score it, play its moment, then deal the next. */
  function settle(v: Verdict | 'proof', darts: Thrown[]) {
    const r = s.current
    r.cards++
    const before = comboMult(r.combo)
    r.combo = keepsCombo(v) ? r.combo + 1 : 0
    r.best = Math.max(r.best, r.combo)
    const gain = points(v, card, r.combo)
    const now = performance.now()
    r.points += gain; r.xp += xpFor(v, r.combo, now - r.last); r.last = now
    const way = routeText(card), p = par(card), labels = darts.map(t => t.d.label).join(' ')
    if (v === 'par') {
      r.outs++; r.atPar++
      setOutcome({ head: 'Checkout!', sub: `${labels} · par ${p}`, tone: 'mint', gain })
      sfx.oche(); react('cheer'); buzz(30)
      if (comboMult(r.combo) > before) { sfx.combo(); say(`Combo ×${comboMult(r.combo)}`, 'sun') }
      if (!reduce) blast(0.25)
    } else if (v === 'over') {
      r.outs++
      setOutcome({ head: `Out in ${darts.length}`, sub: `Par was ${p}: ${way}`, tone: 'sky', gain })
      sfx.correct(0); react('encourage')
    } else if (v === 'bust') {
      setOutcome({ head: 'Bust!', sub: `${bustWhy(card, darts.map(t => t.d))}. Pi’s way: ${way}`, tone: 'coral' })
      sfx.bust(); react('oops'); buzz(80); setShake(x => x + 1)
    } else if (v === 'noout') {
      setOutcome({ head: 'No checkout', sub: `${card - sum(darts)} left. Pi’s way: ${way}`, tone: 'orange' })
      sfx.womp(); react('oops')
    } else {
      r.proved++
      setOutcome({ head: 'Proved!', sub: `No three darts finish ${card}`, tone: 'mint', gain })
      sfx.proved(); react('aha'); buzz(30)
      if (comboMult(r.combo) > before) { sfx.combo(); say(`Combo ×${comboMult(r.combo)}`, 'sun') }
      setPhase('proof'); redraw(x => x + 1)
      return
    }
    setPhase('result'); redraw(x => x + 1)
    later(next, v === 'par' ? 1400 : 2600)
  }

  function land(t: Thrown) {
    if (!live || s.current.over) return
    const darts = [...thrown, t]
    setThrown(darts)
    sfx.dart(t.d.ring); buzz(10)
    const v = judge(card, darts.map(x => x.d))
    if (v) settle(v, darts)
  }

  function claim() {
    if (phase !== 'aim' || claimed || thrown.length > 0 || s.current.over) return
    if (!canFinish(card)) { settle('proof', []); return }
    s.current.combo = 0; s.current.wrong++
    setClaimed(true); setTime(x => Math.max(0, x - CLAIM_PENALTY)); redraw(x => x + 1)
    sfx.wrong(); react('shrug'); buzz(80)
    say(`It can be done in ${par(card)} darts. −${CLAIM_PENALTY} seconds, combo lost`, 'coral', 2200)
  }

  // Keyboard: type a dart (t20, d16, 25, bull) and press Enter to throw it.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'proof' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); return }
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

  const r = s.current
  const mult = comboMult(r.combo)
  const bust = outcome?.tone === 'coral'
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <motion.div animate={time <= 10 && !reduce ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.5, repeat: time <= 10 && !reduce ? Infinity : 0 }}>
          <Pill icon="timer" color={time <= 10 ? '#d64545' : 'var(--color-ink)'}><span className="num">{time}s</span></Pill>
        </motion.div>
        <AnimatePresence mode="popLayout">
          {r.combo > 0 && (
            <motion.div key={mult} initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="rounded-full bg-sun px-3 py-1.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d99a00]">
              {r.combo} in a row{mult > 1 ? ` · ×${mult}` : ''}
            </motion.div>
          )}
        </AnimatePresence>
        <Pill icon="star" color="#d99a00"><span className="num">{r.points}</span></Pill>
      </div>

      <Card className="relative flex items-center gap-3 !p-4">
        <Mascot {...pi} size={68} combo={mult} />
        <div className="min-w-0 flex-1 text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">{thrown.length ? `FROM ${card} · LEFT` : 'LEFT'}</div>
          <motion.div key={`${r.cards}:${shake}`} animate={shake && bust && !reduce ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.35 }}
            className="num font-display text-6xl font-bold leading-none" aria-live="polite">
            {bust && !reduce
              ? <CountUp key="back" from={Math.max(left, 0)} to={card} duration={0.45} />
              : <CountUp key={`${r.cards}:${left}`} from={left + (thrown.at(-1)?.d.v ?? 0)} to={left} duration={reduce ? 0 : 0.35} />}
          </motion.div>
        </div>
        <div className="flex w-14 flex-col items-center text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">PAR</div>
          {/* On Hard par stays hidden while you aim: a missing par would give away a card with no checkout. */}
          <div className="num font-display text-2xl font-bold">{cant && phase === 'aim' ? '?' : canFinish(card) ? par(card) : '—'}</div>
        </div>
      </Card>

      <div className="mt-3"><Tray darts={thrown.map(t => t.d)} /></div>

      <div className="relative mt-2 min-h-14">
        <AnimatePresence mode="popLayout">
          {(outcome && phase !== 'proof') || flash ? (
            <motion.div key={flash ? `f${flash.id}` : `o${r.cards}`} initial={{ scale: 0.6, opacity: 0, y: 6 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }} aria-live="polite">
              {flash
                ? <Card tone={flash.tone} className="!py-2 text-center font-display text-lg font-bold">{flash.text}</Card>
                : <Card tone={outcome!.tone} className="!py-2 text-center">
                    <div className="font-display text-xl font-bold">{outcome!.head}{outcome!.gain ? <span className="num ml-2 text-base">+{outcome!.gain}</span> : null}</div>
                    <div className="text-sm font-bold opacity-80">{outcome!.sub}</div>
                  </Card>}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {phase === 'proof'
        ? <>
            <Card tone="mint" className="!py-2 text-center">
              <div className="font-display text-xl font-bold">Proved!{outcome?.gain ? <span className="num ml-2 text-base">+{outcome.gain}</span> : null}</div>
            </Card>
            <ProofCard score={card} />
            <Btn tone="violet" className="mt-3 w-full" onClick={next} autoFocus>Next card</Btn>
          </>
        : <Board thrown={thrown} onThrow={land} disabled={!live} />}

      {cant && phase !== 'proof' && (
        <div className="mt-3 flex justify-center"><CantBtn className="w-full max-w-xs" disabled={!live || thrown.length > 0 || claimed} onClick={claim} /></div>
      )}

      <div className="mt-2 h-6 text-center text-xs font-bold text-muted">
        {typed ? <span className="num rounded-full bg-card px-2 py-0.5 text-ink">{typed.toUpperCase()}… (Enter throws)</span>
          : phase === 'aim' ? 'Press to aim, let go to throw. Or type t20, d16, bull.' : ''}
      </div>
    </div>
  )
}

export default function Checkout() {
  const help = useHowTo('checkout')
  const [level, setLevelState] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [runKey, setRunKey] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; record: boolean; level: Level } | null>(null)
  const t0 = useRef(0)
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
        <Board thrown={[]} small still />
        <ul className="mt-3 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Reach exactly 0, and the last dart must be a double.</li>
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
