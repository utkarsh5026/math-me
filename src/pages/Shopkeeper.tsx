import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Btn, Card, PageTitle, Pill, type Tone } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import type { ShopMood } from '../components/ShopPeople'
import { HowToBtn, useHowTo } from '../components/HowTo'
import OpenLate from '../components/OpenLate'
import ShopHowTo from '../components/ShopHowTo'
import { askText, CoinFace, Drawer, Outcome, ShiftDots, ShopBar, Stage, type Arrival, type Flick, type TrayCoin } from '../components/ShopPieces'
import {
  bestKey, BIG_SPOTS, changeOf, coinsFor, deal, fits, isTrap, judge, keepsCombo, levelTag, lineUp, meets, MOON_SETS, NAME, patienceMs, points, refuses, SHIFT, SHOP,
  SPECS, WISH_SPOTS, wishWay, WRONG_COST, xpFor, type Level, type Verdict,
} from '../lib/shopkeeper'
import { PICKS, type ShopPick } from '../lib/openLate'
import { comboMult, type Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Shopkeeper (Training): customers bring a bill and pay with a note; give the
 * change in as few coins as you can before their patience runs out. Par is
 * the fewest coins, from an exact solver. Most customers in the Corner shop
 * and the Market have a wish (exactly 5 coins, three 2s, two equal piles), every
 * third order is a big one (change over 100 with everyday coins), and the Moon
 * market's made-up coins make biggest-coin-first lose; the reveal shows both
 * ways. Rules, par and dealing live in src/lib/shopkeeper.ts; the counter and
 * drawer in src/components/ShopPieces.tsx, the customers in ShopPeople.tsx.
 * Open late, a run where the coins run out, is src/components/OpenLate.tsx.
 */

const LEVEL_KEY = 'mathme:shop:level'
const BLURB: Record<Level, string> = {
  Easy: 'Everyday coins, the change is shown, and most customers have a wish. Big orders go past 100.',
  Medium: 'Bigger notes, wishes, and no change shown: work out paid − bill, then hand it over. Big orders go past 100.',
  Hard: 'Made-up moon coins, where grabbing the biggest coin first can lose. Some orders are big.',
}
const TIP: Record<Level, string> = {
  Easy: 'Need more coins? Break one you have: a 10 is 5 + 5, and a 5 is 2 + 2 + 1.',
  Medium: 'Count up from the bill: 37 to 40 is 3, and 40 to 50 is 10, so the change is 13.',
  Hard: 'With odd coins, biggest-first can lose: 6 is 3 + 3, not 4 + 1 + 1. Try the coin below the biggest too.',
}

interface Final { points: number; atPar: number; over: number; gone: number; traps: number; wishes: number; best: number; xp: number; wrong: number }

function Play({ level, onEnd, onQuit }: { level: Level; onEnd: (f: Final) => void; onQuit: () => void }) {
  const show = SPECS[level].show
  const [coins] = useState(() => coinsFor(level))
  const moon = MOON_SETS.includes(coins)
  const [line] = useState(() => lineUp(level))
  const [cust, setCust] = useState(() => deal(level, coins, 0, Math.random, line[0], BIG_SPOTS.includes(0)))
  const [idx, setIdx] = useState(0)
  const [tray, setTray] = useState<TrayCoin[]>([])
  const [arrival, setArrival] = useState<Arrival>('serve')
  const [patience, setPatience] = useState(1)
  const [done, setDone] = useState<Verdict[]>([])
  const [outcome, setOutcome] = useState<{ v: Verdict; gain: number; given: number[] } | null>(null)
  const [bounce, setBounce] = useState<{ v: number; n: number; why?: string } | null>(null)
  const [flick, setFlick] = useState<Flick | null>(null)
  /** The customer's face and words; `beat` replays the same reaction. */
  const [act, setAct] = useState<{ mood: ShopMood; say: string | null; beat: number }>({ mood: 'hello', say: null, beat: 0 })
  const [shake, setShake] = useState(0)
  const [flash, setFlash] = useState<{ id: number; text: string; tone: Tone } | null>(null)
  const [bump, setBump] = useState(0)
  // The shift's tally lives in a ref so timers and key handlers always see the latest.
  const s = useRef({ combo: 0, best: 0, points: 0, atPar: 0, over: 0, gone: 0, traps: 0, wishes: 0, xp: 0, wrong: 0, t: performance.now(), ids: 0, over_: false })
  const [pi, react] = usePi(arrival === 'serve' && patience < 0.25 ? 'nervous' : 'focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const say = (text: string, tone: Tone, ms = 1500) => { const id = Date.now(); setFlash({ id, text, tone }); later(() => setFlash(f => (f?.id === id ? null : f)), ms) }

  const change = changeOf(cust), wish = cust.wish
  const parCoins = wishWay(coins, change, wish)!.length
  const given = tray.map(c => c.v)
  const serving = arrival === 'serve'
  const feel = (mood: ShopMood, words: string | null = null) => setAct(a => ({ mood, say: words, beat: a.beat + 1 }))
  // A reaction fades back to watching the coins.
  useEffect(() => {
    if (!serving || act.mood === 'idle') return
    const t = window.setTimeout(() => setAct(a => ({ ...a, mood: 'idle', say: null })), act.say ? 1700 : 650)
    return () => clearTimeout(t)
  }, [act, serving])

  // Patience drains while you serve; at zero the customer walks off.
  useEffect(() => {
    if (!serving) return
    const step = 100 / patienceMs(level, parCoins, !!wish, cust.big)
    const t = window.setInterval(() => setPatience(p => Math.max(0, p - step)), 100)
    return () => clearInterval(t)
  }, [serving, idx]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (serving && patience === 0) settle('gone', given) }, [patience]) // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    const r = s.current
    if (idx + 1 >= SHIFT) {
      r.over_ = true
      // The shift ends however it went: the results screen celebrates a new best or a perfect shift.
      sfx.roundOver(); react(r.points > 0 ? 'proud' : 'encourage')
      later(() => onEnd({ points: r.points, atPar: r.atPar, over: r.over, gone: r.gone, traps: r.traps, wishes: r.wishes, best: r.best, xp: r.xp, wrong: r.wrong }), 900)
      return
    }
    setTray([]); setOutcome(null); setBounce(null); setFlick(null); setPatience(1); setArrival('serve'); feel('hello')
    setIdx(i => i + 1)
    setCust(c => deal(level, coins, changeOf(c), Math.random, line[idx + 1], BIG_SPOTS.includes(idx + 1)))
    r.t = performance.now()
  }

  /** A customer is done: score it, play its moment, then the next one walks in. */
  function settle(v: Verdict, coinsGiven: number[]) {
    const r = s.current
    const trap = isTrap(coins, change)
    const before = comboMult(r.combo)
    r.combo = keepsCombo(v) ? r.combo + 1 : 0
    r.best = Math.max(r.best, r.combo)
    const gain = points(v, r.combo, trap || !!wish, cust.big)
    r.points += gain; r.xp += xpFor(v, r.combo, performance.now() - r.t)
    setOutcome({ v, gain, given: coinsGiven }); setDone(d => [...d, v]); setArrival(v === 'gone' ? 'gone' : 'paid')
    if (gain) setBump(b => b + 1)
    if (v === 'gone') {
      r.gone++
      feel('gone', 'I can’t wait any longer!')
      sfx.huff(); react('oops'); buzz(80)
    } else {
      sfx.kaching(); buzz(25)
      if (v === 'par') {
        r.atPar++
        if (trap) r.traps++
        if (wish) r.wishes++
        feel('cheer')
        if (cust.kind === 'kid' || cust.kind === 'magpie') sfx.shopFly()
        if (cust.kind === 'twins') sfx.shopTwins()
        if (cust.kind === 'queen') sfx.shopRoyal()
        if (cust.kind === 'rider') sfx.shopBus()
        later(() => { sfx.par(); react(trap || wish ? 'aha' : 'cheer') }, 220)
        // The card that shows both ways stays up for a wish or a trap, so there the combo only sounds (its pill and the lights grow too).
        if (comboMult(r.combo) > before) later(() => { sfx.combo(); if (!trap && !wish) say(`Combo ×${comboMult(r.combo)}`, 'sun') }, 500)
      } else { r.over++; feel('hello', 'Thanks! That’s a lot of coins.'); react('encourage') }
    }
    later(next, v === 'par' ? (trap || wish ? 2700 : 1700) : 2500)
  }

  /** The right total, but not how they want it: they say what's missing, and the coins stay so you can swap some. */
  function notLikeThat(n: number) {
    if (!wish) return
    sfx.shopNo(); buzz(30)
    const no = refuses(wish)
    feel('no', no !== undefined && given.includes(no) ? `Not with a ${no}!` : wish.k === 'count' ? `Only ${n}? I want ${wish.n}!` : wish.k === 'have' ? `Where are my ${wish.coin}s?`
      : wish.k === 'kinds' ? `I want ${wish.n} different coins!` : 'Hey! That’s not equal!')
  }
  function refuse(v: number, why?: string) { setBounce(b => ({ v, n: (b?.n ?? 0) + 1, why })); buzz(15) }
  function give(v: number) {
    if (!serving || s.current.over_) return
    const bat = () => setFlick(f => ({ v, n: (f?.n ?? 0) + 1 }))
    if (v === refuses(wish)) { refuse(v, 'no thanks!'); bat(); sfx.shopMonocle(); feel('shudder', cust.kind === 'queen' ? `A ${v}? How common!` : `Ugh, a ${v}!`); return }
    if (wish?.k === 'count' && given.length >= wish.n) { refuse(v, 'no room!'); bat(); sfx.shopNo(); feel('no', 'No room! Take one back.'); return }
    if (show && !fits(change, given, v)) { refuse(v); sfx.bump(); return }
    const coinsNow = [...given, v], total = coinsNow.reduce((a, b) => a + b, 0)
    setTray(t => [...t, { v, id: ++s.current.ids }]); sfx.shopSlot(coinsNow.length - 1)
    feel('yum')
    if (!show) return
    const verdict = judge(coins, change, coinsNow, wish)
    if (verdict) settle(verdict, coinsNow)
    else if (total === change) notLikeThat(coinsNow.length)
    else if (wish?.k === 'count' && coinsNow.length === wish.n) { sfx.shopNo(); feel('no', `Full, but that’s only ${total}!`) }
  }
  function take(id: number) { if (serving) { setTray(t => t.filter(c => c.id !== id)); sfx.tap() } }
  /** The Market only: you say when the change is ready. */
  function handOver() {
    if (!serving || show || tray.length === 0) return
    const verdict = judge(coins, change, given, wish)
    if (verdict) { settle(verdict, given); return }
    if (!meets(wish, given) && given.reduce((a, b) => a + b, 0) === change) { notLikeThat(given.length); return }
    const r = s.current
    r.wrong++; r.combo = 0
    setShake(x => x + 1); setTray([]); setPatience(p => Math.max(0.02, p - WRONG_COST))
    sfx.wrong(); react('shrug'); feel('no'); buzz(80)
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
  const mood: ShopMood = serving && act.mood === 'idle' && patience < 0.25 ? 'worried' : act.mood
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

      <Stage idx={idx} kind={cust.kind} wish={wish} big={cust.big} bill={cust.bill} paid={cust.paid} show={show} coins={coins} moon={moon} given={tray}
        patience={patience} arrival={arrival} mood={mood} say={act.say} beat={act.beat} combo={r.combo} tip={arrival === 'paid' ? outcome?.gain : undefined}
        flick={flick} shake={shake} onTake={take} side={<Mascot {...pi} size={44} combo={mult} />} />

      <div className="relative mt-2 grid min-h-[56px] content-center">
        <AnimatePresence mode="popLayout">
          {flash ? (
            <motion.div key={`f${flash.id}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
              <Card tone={flash.tone} className="!py-2 text-center font-display text-lg font-bold">{flash.text}</Card>
            </motion.div>
          ) : outcome ? (
            // over the drawer, so nothing moves under your thumb
            <motion.div key={`o${idx}`} className="absolute inset-x-0 top-0 z-20" exit={{ opacity: 0, y: -8, transition: { duration: 0.12 } }}>
              <Outcome verdict={outcome.v} coins={coins} change={change} given={outcome.given} wish={wish} name={NAME[cust.kind]} moon={moon} gain={outcome.gain} />
            </motion.div>
          ) : (
            <motion.p key={`a${idx}`} className="text-center font-display text-xl font-bold leading-tight text-ink" initial={{ opacity: 0, y: 10, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.25 }}>{askText(wish, show ? change : null)}</motion.p>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-2"><Drawer key={idx} coins={coins} moon={moon} onTap={give} disabled={!serving} bounce={bounce} keys no={refuses(wish)} /></div>
      {!show && (
        <Btn tone="mint" className="mt-3 w-full" onClick={handOver} disabled={!serving || tray.length === 0}>Hand over</Btn>
      )}
    </div>
  )
}

/** Shopkeeper's three shops, and Open late beside them. */
export default function Shopkeeper() {
  const [pick, setPick] = useState<ShopPick>(() => loadPref<ShopPick>(LEVEL_KEY, 'Easy', PICKS))
  const choose = (p: ShopPick) => { setPick(p); savePref(LEVEL_KEY, p) }
  return pick === 'Late' ? <OpenLate onPick={choose} /> : <Shops level={pick} onPick={choose} />
}

function Shops({ level, onPick }: { level: Level; onPick: (p: ShopPick) => void }) {
  const help = useHowTo('shop')
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [runKey, setRunKey] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; record: boolean; level: Level } | null>(null)
  const t0 = useRef(0)
  useImmersive(phase !== 'intro')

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
      <Celebrate best={out.record} perfect={f.atPar === SHIFT} reward={out.reward} mood={out.record ? 'starstruck' : f.atPar >= 8 ? 'party' : f.atPar >= 5 ? 'proud' : 'encourage'} party={out.record || f.atPar === SHIFT}
        kicker={out.record ? 'NEW BEST!' : 'SHIFT OVER!'} headline={`${f.points.toLocaleString()} in tips`}
        sub={`${SHOP[out.level]} · best ${(getData().best[bestKey(out.level)] ?? f.points).toLocaleString()}`} onAgain={start} againLabel="Next shift"
        tiles={<>
          <PopTile label="FEWEST COINS" tone="mint">{f.atPar}/{SHIFT}</PopTile>
          <PopTile label="BEST COMBO" tone="pink">{f.best}</PopTile>
          {out.level === 'Hard' ? <PopTile label="TRAPS BEATEN" tone="sky">{f.traps}</PopTile> : <PopTile label="WISHES MET" tone="sky">{f.wishes}/{WISH_SPOTS.length}</PopTile>}
        </>}>
        <p className="text-center text-sm font-bold text-muted">{TIP[out.level]}</p>
      </Celebrate>
    )
  }

  const best = getData().best[bestKey(level)]
  const preview = level === 'Hard' ? MOON_SETS[0] : [1, 2, 5, 10, 20, 50]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Shopkeeper" sub="Give the change in the fewest coins. Practises money sums, and finding another way when biggest-first fails." action={<HowToBtn onClick={help.show} />} />
      <ShopBar on={level} onPick={onPick} />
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
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Tap coins until the change is exact. Tap one again to take it back.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Fewest coins is par: full tips and a combo.</li>
          {level !== 'Hard' && <li className="flex items-center gap-2"><span className="text-pink"><Icon name="spark" size={18} /></span>Some customers have a wish. Meet it for a bigger tip.</li>}
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={18} /></span>Out of patience, they walk off with no tip.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="coins" size={18} /></span>{SHIFT} customers a shift. The {BIG_SPOTS.length} big orders tip more.</li>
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
