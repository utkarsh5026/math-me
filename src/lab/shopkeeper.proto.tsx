import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Pill, Ring, Segmented, Tile, type Tone } from '../components/ui'
import { Buddy, type BuddyMood } from '../components/CompassPieces'
import { Burst } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Shopkeeper prototype (ROADMAP, Training: arcade modes, row 5). Fake data only:
 * nothing is saved, no XP. Customers bring a bill and pay; you hand back the
 * change in as few coins as you can. A coin that would go over the change
 * bounces back, so you can't overpay; the exact total hands over by itself.
 * Moon market uses made-up coins (1, 3, 4) where biggest-coin-first loses.
 *
 * Three looks: Counter (one customer, a patience ring), Queue (a line that
 * walks up, a faster clock and a combo) and Beat Pi (no clock: Pi serves the
 * same customer by grabbing the biggest coin each time, and you try to beat it).
 */

// ---------- maths (the real mode moves this to src/lib/shopkeeper.ts with tests) ----------

/** Fewest coins for `amt`, biggest first. Coins always include 1, so there is always a way. */
function best(coins: readonly number[], amt: number): number[] {
  const dp = Array<number>(amt + 1).fill(Infinity), from = Array<number>(amt + 1).fill(0)
  dp[0] = 0
  for (let a = 1; a <= amt; a++) for (const c of coins) if (c <= a && dp[a - c] + 1 < dp[a]) { dp[a] = dp[a - c] + 1; from[a] = c }
  const out: number[] = []
  for (let a = amt; a > 0; a -= from[a]) out.push(from[a])
  return out.sort((x, y) => y - x)
}
/** Biggest coin that still fits, every time. */
function greedy(coins: readonly number[], amt: number): number[] {
  const out: number[] = []
  for (const c of [...coins].sort((x, y) => y - x)) while (amt >= c) { out.push(c); amt -= c }
  return out
}
const plus = (xs: readonly number[]) => xs.join(' + ')

// ---------- fake shops and customers ----------

type ShopId = 'corner' | 'moon'
const SHOPS: Record<ShopId, { name: string; coins: number[]; moon: boolean; queue: { bill: number; paid: number }[] }> = {
  corner: {
    name: 'Corner shop', coins: [1, 2, 5, 10, 20, 50], moon: false,
    queue: [{ bill: 37, paid: 50 }, { bill: 64, paid: 100 }, { bill: 12, paid: 20 }, { bill: 88, paid: 100 }, { bill: 23, paid: 50 }, { bill: 7, paid: 10 }],
  },
  moon: {
    name: 'Moon market', coins: [1, 3, 4], moon: true,
    queue: [{ bill: 4, paid: 10 }, { bill: 2, paid: 10 }, { bill: 10, paid: 20 }, { bill: 1, paid: 10 }, { bill: 8, paid: 20 }, { bill: 14, paid: 20 }],
  },
}
const COIN_TONE: Record<number, Tone> = { 1: 'orange', 2: 'coral', 3: 'lilac', 4: 'sky', 5: 'sun', 10: 'mint', 20: 'sky', 50: 'violet' }

// ---------- proposed new sound: the till's ka-ching (moves into sfx when built) ----------

let ctx: AudioContext | null = null
function note(f: number, start: number, dur: number, type: OscillatorType, vol: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** Two square ticks (the drawer), then a bright bell (C6 + G6). */
const kaching = () => { note(2600, 0, 0.03, 'square', 0.03); note(2200, 0.05, 0.03, 'square', 0.03); note(1046, 0.1, 0.4, 'triangle', 0.13); note(1568, 0.1, 0.5, 'sine', 0.07) }
/** A customer giving up: a falling sigh (A4 down to D4). */
const huff = () => { note(440, 0, 0.12, 'sine', 0.1); note(294, 0.1, 0.25, 'sine', 0.1) }

// ---------- one shift ----------

type Phase = 'serve' | 'paid' | 'gone' | 'done'
interface Coin { v: number; id: number }
interface Tally { served: number; atPar: number; gone: number; tips: number; beatGreedy: number; beatPi: number }
const fresh = (): Tally => ({ served: 0, atPar: 0, gone: 0, tips: 0, beatGreedy: 0, beatPi: 0 })

function useShift(shopId: ShopId, seconds: number | null, showChange: boolean, autoNext: boolean) {
  const shop = SHOPS[shopId]
  const [i, setI] = useState(0)
  const [tray, setTray] = useState<Coin[]>([])
  const [phase, setPhase] = useState<Phase>('serve')
  const [patience, setPatience] = useState(1)
  const [combo, setCombo] = useState(0)
  const [tally, setTally] = useState<Tally>(fresh)
  const [bounce, setBounce] = useState<{ v: number; n: number } | null>(null)
  const [shake, setShake] = useState(0)
  const ids = useRef(0)
  const timer = useRef(0)
  const cust = shop.queue[i]
  const change = cust ? cust.paid - cust.bill : 0
  const par = best(shop.coins, change)
  const greedyWay = greedy(shop.coins, change)
  const given = tray.reduce((a, c) => a + c.v, 0)

  const next = () => {
    clearTimeout(timer.current)
    setTray([]); setPatience(1); setBounce(null)
    if (i + 1 >= shop.queue.length) { setPhase('done'); sfx.win() } else { setI(i + 1); setPhase('serve') }
  }
  const restart = () => { clearTimeout(timer.current); setI(0); setTray([]); setPatience(1); setPhase('serve'); setCombo(0); setTally(fresh()) }
  useEffect(restart, [shopId]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), [])

  // Patience drains while you serve; at zero the customer walks off.
  useEffect(() => {
    if (seconds === null || phase !== 'serve') return
    const t = window.setInterval(() => setPatience(p => Math.max(0, p - 0.1 / seconds)), 100)
    return () => clearInterval(t)
  }, [seconds, phase, i])
  useEffect(() => {
    if (patience > 0 || phase !== 'serve') return
    setPhase('gone'); setCombo(0); setTally(t => ({ ...t, gone: t.gone + 1 })); huff(); buzz(80)
    timer.current = window.setTimeout(next, 1400)
  }, [patience]) // eslint-disable-line react-hooks/exhaustive-deps

  const pay = (coins: Coin[]) => {
    const n = coins.length, atPar = n === par.length
    const beat = atPar && greedyWay.length > par.length
    setPhase('paid'); kaching()
    if (atPar) window.setTimeout(() => sfx.par(), 250)
    setCombo(c => (atPar ? c + 1 : 0))
    setTally(t => ({ ...t, served: t.served + 1, atPar: t.atPar + (atPar ? 1 : 0), tips: t.tips + (atPar ? 3 + combo : 1), beatGreedy: t.beatGreedy + (beat ? 1 : 0), beatPi: t.beatPi + (n < greedyWay.length ? 1 : 0) }))
    if (autoNext) timer.current = window.setTimeout(next, 1900)
  }

  const add = (v: number) => {
    if (phase !== 'serve') return
    if (showChange && given + v > change) { setBounce(b => ({ v, n: (b?.n ?? 0) + 1 })); sfx.bump(); return }
    const coins = [...tray, { v, id: ++ids.current }]
    setTray(coins); sfx.clink()
    if (showChange && given + v === change) pay(coins)
  }
  const take = (id: number) => { if (phase === 'serve') { setTray(t => t.filter(c => c.id !== id)); sfx.tap() } }
  /** Only when the change is hidden: you say when you're done. */
  const handOver = () => {
    if (phase !== 'serve' || tray.length === 0) return
    if (given === change) pay(tray)
    else { setShake(s => s + 1); sfx.wrong(); buzz(60); setTray([]); setPatience(p => Math.max(0.05, p - 0.2)); setCombo(0) }
  }

  return { shop, i, cust, change, par, greedyWay, tray, given, phase, patience, combo, tally, bounce, shake, add, take, handOver, next, restart, outOfPatience: () => setPatience(0.02) }
}
type Shift = ReturnType<typeof useShift>

// ---------- pieces ----------

function CoinFace({ v, moon, size = 54 }: { v: number; moon: boolean; size?: number }) {
  const [face, side, ink] = PALETTE[COIN_TONE[v] ?? 'sun']
  return (
    <div className="relative grid shrink-0 place-items-center rounded-full font-display font-bold num"
      style={{ width: size, height: size, background: face, color: ink, boxShadow: `0 ${size / 12}px 0 ${side}`, fontSize: size * 0.4 }}>
      <div className="absolute inset-[12%] rounded-full border-2 border-dashed opacity-40" style={{ borderColor: ink }} />
      {moon && <span className="absolute top-[8%] opacity-70"><Icon name="moon" size={size * 0.2} /></span>}
      <span className="relative">{v}</span>
    </div>
  )
}

/** The coin drawer: tap a coin to put it in the change tray. A coin that would overpay shakes and says so. */
function Drawer({ s }: { s: Shift }) {
  return (
    <div className="flex flex-wrap justify-center gap-2.5 rounded-3xl bg-soft p-3">
      {s.shop.coins.map(v => (
        <motion.button key={v} type="button" aria-label={`Coin ${v}`} onClick={() => s.add(v)} disabled={s.phase !== 'serve'}
          whileTap={{ y: 4, scale: 0.95 }} className="relative disabled:opacity-60">
          {/* keyed by the bounce count, so each refused coin shakes again */}
          <motion.div key={s.bounce?.v === v ? s.bounce.n : 0} animate={s.bounce?.v === v ? { x: [0, -8, 8, -5, 0] } : { x: 0 }} transition={{ duration: 0.3 }}>
            <CoinFace v={v} moon={s.shop.moon} />
          </motion.div>
          <AnimatePresence>
            {s.bounce?.v === v && (
              <motion.span key={s.bounce.n} className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-coral px-2 py-0.5 text-xs font-extrabold text-white"
                initial={{ opacity: 0, y: 4 }} animate={{ opacity: [0, 1, 1, 0], y: -6 }} transition={{ duration: 0.9 }}>too much</motion.span>
            )}
          </AnimatePresence>
        </motion.button>
      ))}
    </div>
  )
}

/** The change tray: coins you've given so far, tap one to take it back. Flies up to the customer when paid. */
function Tray({ s, showChange }: { s: Shift; showChange: boolean }) {
  const paid = s.phase === 'paid'
  return (
    <motion.div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]" animate={{ x: s.shake ? [0, -10, 10, -6, 0] : 0 }} key={s.shake} transition={{ duration: 0.3 }}>
      <div className="mb-2 flex items-center justify-between text-sm font-extrabold text-muted">
        <span>Your change</span>
        <span className="num">{s.given}{showChange ? ` of ${s.change}` : ''} · {s.tray.length} coin{s.tray.length === 1 ? '' : 's'}</span>
      </div>
      {showChange && (
        <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-soft">
          <motion.div className="h-full rounded-full bg-mint" animate={{ width: `${(s.given / Math.max(1, s.change)) * 100}%` }} transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
        </div>
      )}
      <div className="flex min-h-[58px] flex-wrap items-center gap-1.5">
        <AnimatePresence>
          {s.tray.map((c, k) => (
            <motion.button key={c.id} layout type="button" onClick={() => s.take(c.id)} aria-label={`Take back ${c.v}`}
              initial={{ y: -36, scale: 0.6, opacity: 0 }}
              animate={paid ? { y: -150, scale: 0.7, opacity: 0, transition: { delay: k * 0.05, duration: 0.45 } } : { y: 0, scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}>
              <CoinFace v={c.v} moon={s.shop.moon} size={44} />
            </motion.button>
          ))}
        </AnimatePresence>
        {s.tray.length === 0 && <span className="font-semibold text-muted">Tap coins to give change</span>}
      </div>
    </motion.div>
  )
}

/** What the customer brings: the bill and what they hand you. */
function Bubble({ s, showChange }: { s: Shift; showChange: boolean }) {
  if (!s.cust) return null
  return (
    <motion.div key={s.i} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22, delay: 0.15 }}
      className="relative rounded-2xl bg-card px-3.5 py-2 text-center shadow-[0_4px_0_var(--color-side)]">
      <div className="text-xs font-extrabold tracking-wider text-muted">BILL</div>
      <div className="num font-display text-2xl font-bold leading-none">{s.cust.bill}</div>
      <div className="mt-1 text-xs font-extrabold text-muted">pays <span className="num text-ink">{s.cust.paid}</span></div>
      {showChange && <div className="mt-1 rounded-lg bg-mint/25 px-2 text-xs font-extrabold text-ink">change <span className="num">{s.change}</span></div>}
    </motion.div>
  )
}

function moodOf(s: Shift, clock: boolean): BuddyMood {
  if (s.phase === 'paid') return s.tray.length === s.par.length ? 'cheer' : 'hello'
  if (s.phase === 'gone') return 'worried'
  if (!clock) return 'idle'
  if (s.patience < 0.3) return 'worried'
  return s.patience > 0.85 ? 'hello' : 'idle'
}
const ringColor = (p: number) => (p > 0.5 ? PALETTE.mint[0] : p > 0.25 ? PALETTE.sun[0] : PALETTE.coral[0])

/** After a hand-over: coins against par, and when biggest-first would lose, both ways side by side. */
function Verdict({ s }: { s: Shift }) {
  if (s.phase !== 'paid' && s.phase !== 'gone') return null
  if (s.phase === 'gone') return <Card tone="coral" className="text-center"><div className="font-display text-xl font-bold">Walked off</div><div className="text-sm font-semibold">Best was {plus(s.par)}</div></Card>
  const n = s.tray.length, atPar = n === s.par.length, trap = s.greedyWay.length > s.par.length
  return (
    <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }}>
      <Card tone={atPar ? 'mint' : 'sun'} className="relative py-3 text-center">
        {atPar && <div className="absolute left-1/2 top-2"><Burst color={PALETTE.sun[0]} /></div>}
        <div className="font-display text-xl font-bold">{atPar ? (trap ? 'Smarter than biggest-first!' : 'Fewest coins!') : `${n} coins, par ${s.par.length}`}</div>
        {trap && (
          <div className="mt-2 grid gap-1 text-sm font-bold">
            <div className="rounded-xl bg-white/45 px-2 py-1"><span className="line-through decoration-2">Biggest first: {plus(s.greedyWay)}</span> ({s.greedyWay.length})</div>
            <div className="rounded-xl bg-white/70 px-2 py-1">Best: {plus(s.par)} ({s.par.length})</div>
          </div>
        )}
        {!atPar && !trap && <div className="text-sm font-semibold">Best was {plus(s.par)}</div>}
      </Card>
    </motion.div>
  )
}

function Done({ s, rival }: { s: Shift; rival: boolean }) {
  const t = s.tally
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-center gap-3"><Mascot mood="party" size={88} /><div className="font-display text-2xl font-bold">Shift over!</div></div>
      <div className="grid grid-cols-2 gap-3">
        <Tile label="SERVED" tone="mint">{t.served}</Tile>
        <Tile label="FEWEST COINS" tone="sun">{t.atPar}</Tile>
        {rival ? <Tile label="BEAT PI" tone="violet">{t.beatPi}</Tile> : <Tile label="WALKED OFF" tone="coral">{t.gone}</Tile>}
        <Tile label="TIPS" tone="sky">{t.tips}</Tile>
      </div>
      {t.beatGreedy > 0 && <p className="text-center font-semibold text-muted">You beat biggest-first {t.beatGreedy} time{t.beatGreedy === 1 ? '' : 's'}.</p>}
      <Btn tone="violet" onClick={s.restart}>New shift</Btn>
    </div>
  )
}

// ---------- A: Counter ----------

function Counter({ s, showChange }: { s: Shift; showChange: boolean }) {
  if (s.phase === 'done') return <Done s={s} rival={false} />
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <Pill icon="coins" color={PALETTE.sun[1]}>{s.tally.tips}</Pill>
        <span className="font-display font-bold text-muted">Customer {s.i + 1} of {s.shop.queue.length}</span>
        <Pill icon="flame" color={PALETTE.orange[1]}>×{s.combo}</Pill>
      </div>
      <div className="relative flex items-end justify-center gap-4 rounded-3xl px-3 pb-0 pt-4" style={{ background: 'light-dark(#fff3e0, #3a2a1c)' }}>
        {/* the queue peeking in behind */}
        <div className="absolute right-3 top-3 flex gap-1 opacity-80">
          {s.shop.queue.slice(s.i + 1, s.i + 3).map((_, k) => <Buddy key={s.i + 1 + k} i={s.i + 1 + k} size={34} mood="idle" />)}
        </div>
        <AnimatePresence mode="popLayout">
          <motion.div key={s.i} initial={{ x: 160, opacity: 0 }} animate={s.phase === 'gone' ? { x: -200, opacity: 0, transition: { delay: 0.5, duration: 0.6 } } : { x: 0, opacity: 1 }}
            exit={{ x: -160, opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}>
            <Ring value={s.patience} size={136} stroke={9} color={ringColor(s.patience)} track="#0000001f">
              <Buddy i={s.i} size={104} mood={moodOf(s, true)} />
            </Ring>
          </motion.div>
        </AnimatePresence>
        <div className="mb-6"><Bubble s={s} showChange={showChange} /></div>
        <div className="absolute inset-x-0 bottom-0 h-3 rounded-b-3xl" style={{ background: 'light-dark(#d9a066, #6b4a2b)' }} />
      </div>
      <Verdict s={s} />
      <Tray s={s} showChange={showChange} />
      <Drawer s={s} />
      {!showChange && <Btn tone="mint" onClick={s.handOver} disabled={s.phase !== 'serve' || s.tray.length === 0}>Hand over</Btn>}
    </div>
  )
}

// ---------- B: Queue ----------

function Queue({ s, showChange }: { s: Shift; showChange: boolean }) {
  if (s.phase === 'done') return <Done s={s} rival={false} />
  const line = s.shop.queue.map((_, k) => k).slice(s.i, s.i + 4)
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <Pill icon="coins" color={PALETTE.sun[1]}>{s.tally.tips}</Pill>
        <AnimatePresence mode="popLayout">
          {s.combo >= 2 && (
            <motion.div key={s.combo} initial={{ scale: 0.4, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}
              className="rounded-full bg-orange px-3 py-1 font-display font-bold text-deep shadow-[0_3px_0_#d6702e]">Combo ×{s.combo}</motion.div>
          )}
        </AnimatePresence>
        <Pill icon="heart" color={PALETTE.coral[1]}>{3 - Math.min(3, s.tally.gone)}</Pill>
      </div>
      <div className="relative h-44 overflow-hidden rounded-3xl bg-sky/25">
        <div className="absolute inset-x-0 bottom-0 h-6 bg-sky/40" />
        <div className="absolute bottom-4 left-3 flex items-end gap-3">
          {line.map((k, pos) => (
            <motion.div key={k} layout initial={{ x: 300 }} animate={pos === 0 && s.phase === 'gone' ? { y: 60, opacity: 0, transition: { delay: 0.4 } } : { x: 0, y: 0, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 22 }} className="flex flex-col items-center">
              {pos === 0 && <div className="mb-1"><Bubble s={s} showChange={showChange} /></div>}
              <Buddy i={k} size={pos === 0 ? 76 : 48} mood={pos === 0 ? moodOf(s, true) : 'idle'} />
              {pos === 0 && (
                <div className="mt-1 h-2 w-16 overflow-hidden rounded-full bg-card">
                  <motion.div className="h-full rounded-full" style={{ background: ringColor(s.patience) }} animate={{ width: `${s.patience * 100}%` }} transition={{ duration: 0.1 }} />
                </div>
              )}
            </motion.div>
          ))}
        </div>
      </div>
      <Verdict s={s} />
      <Tray s={s} showChange={showChange} />
      <Drawer s={s} />
      {!showChange && <Btn tone="mint" onClick={s.handOver} disabled={s.phase !== 'serve' || s.tray.length === 0}>Hand over</Btn>}
    </div>
  )
}

// ---------- C: Beat Pi ----------

function Rival({ s, showChange }: { s: Shift; showChange: boolean }) {
  const [pi, react] = usePi('smug')
  const [piShown, setPiShown] = useState(0)
  // Once you've paid, Pi serves the same customer its way: biggest coin first, one coin at a time.
  useEffect(() => {
    setPiShown(0)
    if (s.phase !== 'paid') return
    const ts = s.greedyWay.map((_, k) => window.setTimeout(() => { setPiShown(k + 1); sfx.clink() }, 450 + k * 380))
    ts.push(window.setTimeout(() => {
      const you = s.tray.length, them = s.greedyWay.length
      react(you < them ? 'oops' : you > them ? 'proud' : 'shrug')
      if (you < them) sfx.found()
    }, 450 + s.greedyWay.length * 380 + 200))
    return () => ts.forEach(clearTimeout)
  }, [s.phase, s.i]) // eslint-disable-line react-hooks/exhaustive-deps
  if (s.phase === 'done') return <Done s={s} rival />
  const piDone = s.phase === 'paid' && piShown === s.greedyWay.length
  const you = s.tray.length, them = s.greedyWay.length
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between">
        <Pill icon="star" color={PALETTE.sun[1]}>{s.tally.atPar}</Pill>
        <span className="font-display font-bold text-muted">Customer {s.i + 1} of {s.shop.queue.length}</span>
        <Pill icon="crown" color={PALETTE.violet[0]}>{s.tally.beatPi}</Pill>
      </div>
      <div className="flex items-end justify-center gap-4">
        <Buddy i={s.i} size={92} mood={moodOf(s, false)} />
        <Bubble s={s} showChange={showChange} />
      </div>
      <div className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-3xl bg-lilac/30 p-3">
        <div>
          <div className="mb-1 text-sm font-extrabold text-muted">Pi's till: always the biggest coin</div>
          <div className="flex min-h-[46px] flex-wrap gap-1.5">
            {s.greedyWay.slice(0, piShown).map((v, k) => (
              <motion.div key={k} initial={{ y: -30, scale: 0.6 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                <CoinFace v={v} moon={s.shop.moon} size={40} />
              </motion.div>
            ))}
            {s.phase === 'serve' && <span className="self-center font-semibold text-muted">Pi waits for you…</span>}
          </div>
        </div>
        <Mascot {...pi} size={70} />
      </div>
      <AnimatePresence>
        {piDone && (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}>
            <Card tone={you < them ? 'mint' : you === them ? 'sky' : 'sun'} className="py-3 text-center">
              <div className="font-display text-xl font-bold">{you < them ? `You ${you}, Pi ${them}. You win!` : you === them ? `${you} each. A tie.` : `Pi ${them}, you ${you}.`}</div>
              <div className="text-sm font-semibold">{you === s.par.length ? 'Fewest coins possible.' : `Fewest possible: ${plus(s.par)}`}</div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
      <Tray s={s} showChange={showChange} />
      <Drawer s={s} />
      {!showChange && s.phase === 'serve' && <Btn tone="mint" onClick={s.handOver} disabled={s.tray.length === 0}>Hand over</Btn>}
      {piDone && <Btn tone="violet" onClick={s.next}>Next customer</Btn>}
    </div>
  )
}

// ---------- page ----------

type Look = 'counter' | 'queue' | 'rival'

export default function ShopkeeperProto() {
  const [look, setLook] = useState<Look>('counter')
  const [shop, setShop] = useState<ShopId>('corner')
  const [showChange, setShowChange] = useState(true)
  const seconds = look === 'counter' ? 15 : look === 'queue' ? 9 : null
  const s = useShift(shop, seconds, showChange, look !== 'rival')
  useEffect(s.restart, [look, showChange]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Shopkeeper" sub="Give the change in as few coins as you can." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'counter', label: 'Counter' }, { v: 'queue', label: 'Queue' }, { v: 'rival', label: 'Beat Pi' }]} />
        <Segmented value={shop} onChange={setShop} options={[{ v: 'corner', label: 'Corner shop' }, { v: 'moon', label: 'Moon market' }]} />
      </div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">
        {look === 'counter' ? 'One customer at a time. The ring is their patience (15 s).'
          : look === 'queue' ? 'A line walks up. Faster patience (9 s), a combo, 3 hearts.'
          : 'No clock. Pi serves the same customer by grabbing the biggest coin. Beat Pi.'}
        {shop === 'moon' && ' Moon coins are 1, 3 and 4: biggest-first can lose.'}
      </p>

      {look === 'counter' && <Counter s={s} showChange={showChange} />}
      {look === 'queue' && <Queue s={s} showChange={showChange} />}
      {look === 'rival' && <Rival s={s} showChange={showChange} />}

      <div className="mt-6 rounded-3xl border-2 border-dashed border-line p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">LAB CONTROLS</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={showChange} onClick={() => setShowChange(v => !v)}>Show the change</Chip>
          <Chip on={false} onClick={s.outOfPatience}>Run out of patience</Chip>
          <Chip on={false} onClick={s.next}>Skip customer</Chip>
          <Chip on={false} onClick={kaching}>Play ka-ching</Chip>
          <Chip on={false} onClick={huff}>Play huff</Chip>
        </div>
        <p className="mt-2 text-xs font-semibold text-muted">With the change hidden you work out paid − bill yourself and press Hand over; a wrong total sends the coins back and costs patience.</p>
      </div>
    </div>
  )
}
