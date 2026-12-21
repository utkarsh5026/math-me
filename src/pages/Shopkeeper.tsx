import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Btn, Card, Chip, PageTitle, Pill, type Tone } from '../components/ui'
import Celebrate, { PopTile, blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import type { BuddyMood } from '../components/CompassPieces'
import { HowToBtn, useHowTo } from '../components/HowTo'
import ShopHowTo from '../components/ShopHowTo'
import { CoinFace, Counter, Drawer, Outcome, ShiftDots, Tray, type Arrival, type TrayCoin } from '../components/ShopPieces'
import {
  bestKey, changeOf, coinsFor, deal, fits, isTrap, judge, keepsCombo, LEVELS, levelTag, MOON_SETS, par, patienceMs, points, SHIFT, SHOP,
  SPECS, WRONG_COST, xpFor, type Level, type Verdict,
} from '../lib/shopkeeper'
import { comboMult, type Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Shopkeeper (Training): customers bring a bill and pay with a note; give the
 * change in as few coins as you can before their patience runs out. Par is
 * the fewest coins, from an exact solver. The Moon market's made-up coins
 * make biggest-coin-first lose, and the reveal shows both ways. Rules, par
 * and dealing live in src/lib/shopkeeper.ts; the counter, tray and drawer in
 * src/components/ShopPieces.tsx.
 */

const LEVEL_KEY = 'mathme:shop:level'
const BLURB: Record<Level, string> = {
  Easy: 'Everyday coins, and the change is shown. Fewest coins wins.',
  Medium: 'Bigger notes, and no change shown: work out paid − bill, then hand it over.',
  Hard: 'Made-up moon coins, where grabbing the biggest coin first can lose.',
}
const TIP: Record<Level, string> = {
  Easy: 'With everyday coins the biggest coin that fits is always right: 13 is 10 + 2 + 1.',
  Medium: 'Count up from the bill: 37 to 40 is 3, and 40 to 50 is 10, so the change is 13.',
  Hard: 'With odd coins, biggest-first can lose: 6 is 3 + 3, not 4 + 1 + 1. Try the coin below the biggest too.',
}

interface Final { points: number; atPar: number; over: number; gone: number; traps: number; best: number; xp: number; wrong: number }

function Play({ level, onEnd, onQuit }: { level: Level; onEnd: (f: Final) => void; onQuit: () => void }) {
  const show = SPECS[level].show
  const [coins] = useState(() => coinsFor(level))
  const moon = MOON_SETS.includes(coins)
  const [cust, setCust] = useState(() => deal(level, coins))
  const [idx, setIdx] = useState(0)
  const [tray, setTray] = useState<TrayCoin[]>([])
  const [arrival, setArrival] = useState<Arrival>('serve')
  const [patience, setPatience] = useState(1)
  const [done, setDone] = useState<Verdict[]>([])
  const [outcome, setOutcome] = useState<{ v: Verdict; gain: number; given: number } | null>(null)
  const [bounce, setBounce] = useState<{ v: number; n: number } | null>(null)
  const [shake, setShake] = useState(0)
  const [flash, setFlash] = useState<{ id: number; text: string; tone: Tone } | null>(null)
  const [bump, setBump] = useState(0)
  // The shift's tally lives in a ref so timers and key handlers always see the latest.
  const s = useRef({ combo: 0, best: 0, points: 0, atPar: 0, over: 0, gone: 0, traps: 0, xp: 0, wrong: 0, t: performance.now(), ids: 0, over_: false })
  const [pi, react] = usePi(arrival === 'serve' && patience < 0.25 ? 'nervous' : 'focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const say = (text: string, tone: Tone, ms = 1500) => { const id = Date.now(); setFlash({ id, text, tone }); later(() => setFlash(f => (f?.id === id ? null : f)), ms) }

  const change = changeOf(cust)
  const parCoins = par(coins, change)
  const given = tray.map(c => c.v)
  const serving = arrival === 'serve'

  // Patience drains while you serve; at zero the customer walks off.
  useEffect(() => {
    if (!serving) return
    const step = 100 / patienceMs(level, parCoins)
    const t = window.setInterval(() => setPatience(p => Math.max(0, p - step)), 100)
    return () => clearInterval(t)
  }, [serving, idx]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (serving && patience === 0) settle('gone', given) }, [patience]) // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    const r = s.current
    if (idx + 1 >= SHIFT) {
      r.over_ = true
      sfx.win(); react('party'); blast(0.8)
      later(() => onEnd({ points: r.points, atPar: r.atPar, over: r.over, gone: r.gone, traps: r.traps, best: r.best, xp: r.xp, wrong: r.wrong }), 900)
      return
    }
    setTray([]); setOutcome(null); setBounce(null); setPatience(1); setArrival('serve')
    setIdx(i => i + 1)
    setCust(c => deal(level, coins, changeOf(c)))
    r.t = performance.now()
  }

  /** A customer is done: score it, play its moment, then the next one walks in. */
  function settle(v: Verdict, coinsGiven: number[]) {
    const r = s.current
    const trap = isTrap(coins, change)
    const before = comboMult(r.combo)
    r.combo = keepsCombo(v) ? r.combo + 1 : 0
    r.best = Math.max(r.best, r.combo)
    const gain = points(v, r.combo, trap)
    r.points += gain; r.xp += xpFor(v, r.combo, performance.now() - r.t)
    setOutcome({ v, gain, given: coinsGiven.length }); setDone(d => [...d, v]); setArrival(v === 'gone' ? 'gone' : 'paid')
    if (gain) setBump(b => b + 1)
    if (v === 'gone') {
      r.gone++
      sfx.huff(); react('oops'); buzz(80)
    } else {
      sfx.kaching(); buzz(25)
      if (v === 'par') {
        r.atPar++
        if (trap) r.traps++
        later(() => { sfx.par(); react(trap ? 'aha' : 'cheer') }, 220)
        if (comboMult(r.combo) > before) later(() => { sfx.combo(); say(`Combo ×${comboMult(r.combo)}`, 'sun') }, 500)
      } else { r.over++; react('encourage') }
    }
    later(next, v === 'par' ? (trap ? 2600 : 1700) : 2500)
  }

  function give(v: number) {
    if (!serving || s.current.over_) return
    if (show && !fits(change, given, v)) { setBounce(b => ({ v, n: (b?.n ?? 0) + 1 })); sfx.bump(); buzz(15); return }
    const coinsNow = [...given, v]
    setTray(t => [...t, { v, id: ++s.current.ids }]); sfx.clink()
    if (show) { const verdict = judge(coins, change, coinsNow); if (verdict) settle(verdict, coinsNow) }
  }
  function take(id: number) { if (serving) { setTray(t => t.filter(c => c.id !== id)); sfx.tap() } }
  /** The Market only: you say when the change is ready. */
  function handOver() {
    if (!serving || show || tray.length === 0) return
    const verdict = judge(coins, change, given)
    if (verdict) { settle(verdict, given); return }
    const r = s.current
    r.wrong++; r.combo = 0
    setShake(x => x + 1); setTray([]); setPatience(p => Math.max(0.02, p - WRONG_COST))
    sfx.wrong(); react('shrug'); buzz(80)
    say(`${given.reduce((a, b) => a + b, 0)} isn’t the change. Check paid − bill!`, 'coral', 1900)
  }

  // Keyboard: 1 to n gives that coin (smallest first), Backspace takes the last back, Enter hands over.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!serving) return
      const k = Number(e.key)
      if (Number.isInteger(k) && k >= 1 && k <= coins.length) give(coins[k - 1])
      else if (e.key === 'Backspace' && tray.length) take(tray[tray.length - 1].id)
      else if (e.key === 'Enter') { e.preventDefault(); handOver() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const r = s.current
  const mult = comboMult(r.combo)
  const mood: BuddyMood = arrival === 'paid' ? (outcome?.v === 'par' ? 'cheer' : 'hello') : arrival === 'gone' ? 'worried'
    : patience < 0.3 ? 'worried' : patience > 0.9 ? 'hello' : 'idle'
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-2 flex items-center justify-between gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <AnimatePresence mode="popLayout">
          {r.combo > 0 && (
            <motion.div key={mult} initial={{ scale: 0.4, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}
              className="flex items-center gap-1 rounded-full bg-orange px-3 py-1.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d6702e]">
              <Icon name="flame" size={16} />{r.combo} in a row{mult > 1 ? ` · ×${mult}` : ''}
            </motion.div>
          )}
        </AnimatePresence>
        <motion.div key={bump} initial={bump ? { scale: 1.35, rotate: -6 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}>
          <Pill icon="coins" color="#d99a00"><span className="num">{r.points}</span></Pill>
        </motion.div>
      </div>
      <div className="mb-2"><ShiftDots done={done} total={SHIFT} /></div>

      <Counter idx={idx} mood={mood} patience={patience} bill={cust.bill} paid={cust.paid} show={show} arrival={arrival}
        waiting={SHIFT - idx - 1} tip={arrival === 'paid' ? outcome?.gain : undefined} hearts={outcome?.v === 'par'}
        side={<Mascot {...pi} size={48} combo={mult} />} />

      <div className="relative mt-2 min-h-[64px]">
        <AnimatePresence mode="popLayout">
          {flash ? (
            <motion.div key={`f${flash.id}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
              <Card tone={flash.tone} className="!py-2 text-center font-display text-lg font-bold">{flash.text}</Card>
            </motion.div>
          ) : outcome ? (
            <motion.div key={`o${idx}`} exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}>
              <Outcome verdict={outcome.v} coins={coins} change={change} given={outcome.given} moon={moon} gain={outcome.gain} />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="mt-2"><Tray given={tray} moon={moon} change={change} show={show} handing={arrival === 'paid'} onTake={take} shake={shake} /></div>
      <div className="mt-3"><Drawer coins={coins} moon={moon} onTap={give} disabled={!serving} bounce={bounce} keys /></div>
      {!show && (
        <Btn tone="mint" className="mt-3 w-full" onClick={handOver} disabled={!serving || tray.length === 0}>Hand over</Btn>
      )}
    </div>
  )
}

export default function Shopkeeper() {
  const help = useHowTo('shop')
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
    const reward = completeOther('shop', {
      correct: f.atPar, attempted: SHIFT + f.wrong, durationMs: Math.round(performance.now() - t0.current),
      score: f.points, xp: f.xp, bestCombo: f.best, tag: levelTag(level),
    })
    setOut({ f, reward, record, level }); setPhase('done')
  }

  if (phase === 'play') return <Play key={runKey} level={level} onEnd={end} onQuit={() => setPhase('intro')} />

  if (phase === 'done' && out) {
    const { f } = out
    return (
      <Celebrate reward={out.reward} mood={out.record ? 'starstruck' : f.atPar >= 8 ? 'party' : f.atPar >= 5 ? 'proud' : 'encourage'} party={out.record || f.atPar === SHIFT}
        kicker={out.record ? 'NEW BEST!' : 'SHIFT OVER!'} headline={`${f.points.toLocaleString()} in tips`}
        sub={`${SHOP[out.level]} · best ${(getData().best[bestKey(out.level)] ?? f.points).toLocaleString()}`} onAgain={start} againLabel="Next shift"
        tiles={<>
          <PopTile label="FEWEST COINS" tone="mint">{f.atPar}/{SHIFT}</PopTile>
          <PopTile label="BEST COMBO" tone="pink">{f.best}</PopTile>
          {out.level === 'Hard' ? <PopTile label="TRAPS BEATEN" tone="sky">{f.traps}</PopTile> : <PopTile label="WALKED OFF" tone="orange">{f.gone}</PopTile>}
        </>}>
        <p className="text-center text-sm font-bold text-muted">{TIP[out.level]}</p>
      </Celebrate>
    )
  }

  const best = getData().best[bestKey(level)]
  const preview = level === 'Hard' ? MOON_SETS[0] : [1, 2, 5, 10, 20, 50]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Shopkeeper" sub="Give the change in the fewest coins. Practises money sums, and spotting when biggest-first fails." action={<HowToBtn onClick={help.show} />} />
      <div className="flex flex-wrap gap-2">
        {LEVELS.map(l => <Chip key={l} tone="sun" on={l === level} onClick={() => setLevel(l)}>{SHOP[l]}</Chip>)}
      </div>
      <Card className="mt-4 flex items-center gap-3">
        <Mascot mood="greet" size={64} />
        <div>
          <div className="font-display text-lg font-bold">{SHOP[level]}</div>
          <p className="text-sm font-semibold text-body">{BLURB[level]}</p>
        </div>
      </Card>
      <Card className="mt-4">
        <div className="flex flex-wrap justify-center gap-2">
          {preview.map((v, k) => (
            <motion.span key={`${level}${v}`} initial={{ y: -20, opacity: 0, rotate: -20 }} animate={{ y: 0, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 16, delay: k * 0.05 }}>
              <CoinFace v={v} moon={level === 'Hard'} size={40} />
            </motion.span>
          ))}
        </div>
        <ul className="mt-3 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Tap coins until the change is exact.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Fewest coins is par: full tips and a combo.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={18} /></span>Out of patience, they walk off with no tip.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="coins" size={18} /></span>{SHIFT} customers a shift.</li>
        </ul>
      </Card>
      <div className="mt-4 flex justify-center">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best at the {SHOP[level]}: {best ? best.toLocaleString() : '—'}</span>
      </div>
      <Btn tone="sun" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>OPEN SHOP</Btn>
      <AnimatePresence>{help.open && <ShopHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
