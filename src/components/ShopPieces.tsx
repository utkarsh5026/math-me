import { AnimatePresence, motion, type TargetAndTransition } from 'motion/react'
import { useRef, type ReactNode, type Ref } from 'react'
import { Chip, PALETTE, type Tone } from './ui'
import { BUDDY } from './CompassPieces'
import { Bus, Person, type ShopMood } from './ShopPeople'
import { Burst } from './Celebrate'
import { Icon } from './icons'
import { PICKS, type ShopPick } from '../lib/openLate'
import { best, greedy, isTrap, SHOP, wayText, wishWay, type Kind, type Verdict, type Wish } from '../lib/shopkeeper'

/**
 * Shopkeeper's pieces, shared by the page and its How to play: candy coins,
 * the coin drawer, the shop counter where the customer (src/components/ShopPeople.tsx)
 * holds the slots the coins drop into, and the card that says how a hand-over
 * went, with biggest-first crossed out when it would lose.
 */

/** A coin's colour by its value; made-up Moon coins get their own. */
const COIN_TONE: Record<number, Tone> = { 1: 'orange', 2: 'coral', 3: 'lilac', 4: 'sky', 5: 'sun', 6: 'pink', 7: 'lime', 9: 'violet', 10: 'mint', 20: 'sky', 50: 'violet' }

export function CoinFace({ v, moon = false, size = 54 }: { v: number; moon?: boolean; size?: number }) {
  const [face, side, ink] = PALETTE[COIN_TONE[v] ?? 'sun']
  return (
    <span className="num relative grid shrink-0 place-items-center rounded-full font-display font-bold leading-none"
      style={{ width: size, height: size, background: face, color: ink, boxShadow: `0 ${Math.max(2, size / 12)}px 0 ${side}`, fontSize: size * 0.4 }}>
      <span className="absolute inset-[12%] rounded-full border-2 border-dashed opacity-40" style={{ borderColor: ink }} />
      <span className="absolute left-[22%] top-[14%] h-[18%] w-[26%] -rotate-[25deg] rounded-full bg-white/45" />
      {moon && <span className="absolute top-[7%] opacity-70"><Icon name="moon" size={Math.round(size * 0.22)} /></span>}
      <span className="relative">{v}</span>
    </span>
  )
}

/** The coin drawer: tap a coin to give it. A coin that can't go in shakes and says why; one the customer won't take (`no`) is greyed and crossed out. */
export function Drawer({ coins, moon, onTap, disabled, bounce, aim, keys = false, no }: {
  coins: readonly number[]; moon: boolean; onTap: (v: number) => void; disabled?: boolean
  bounce?: { v: number; n: number; why?: string } | null; aim?: (v: number) => Ref<HTMLButtonElement>; keys?: boolean; no?: number
}) {
  const size = coins.length > 4 ? 52 : 62
  return (
    <div className="flex flex-wrap justify-center gap-2.5 rounded-3xl bg-soft px-2 pb-3 pt-4">
      {coins.map((v, k) => {
        const hit = bounce?.v === v
        return (
          <motion.button key={v} ref={aim?.(v)} type="button" aria-label={`Give a ${v} coin${v === no ? ' (they won’t take it)' : ''}`} onClick={() => onTap(v)} disabled={disabled}
            whileTap={disabled ? undefined : { y: 5, scale: 0.92 }} whileHover={disabled ? undefined : { y: -3 }}
            transition={{ type: 'spring', stiffness: 700, damping: 28 }} className="relative disabled:opacity-60">
            {/* keyed by the bounce count, so a coin refused twice shakes twice */}
            <motion.span key={hit ? bounce!.n : 0} className="block" animate={hit ? { x: [0, -9, 9, -6, 6, 0], rotate: [0, -8, 8, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
              <span className={v === no ? 'block opacity-40 grayscale' : 'block'}><CoinFace v={v} moon={moon} size={size} /></span>
              {v === no && <motion.span className="absolute left-[-6%] top-1/2 h-1.5 w-[112%] rounded-full bg-coral" initial={{ scaleX: 0, rotate: -45 }} animate={{ scaleX: 1, rotate: -45 }} transition={{ delay: 0.5, duration: 0.2 }} />}
            </motion.span>
            {keys && <span className="num absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-card text-[10px] font-extrabold text-muted shadow-[0_2px_0_var(--color-side)]">{k + 1}</span>}
            <AnimatePresence>
              {hit && (
                <motion.span key={bounce!.n} className="pointer-events-none absolute -top-6 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-coral px-2 py-0.5 text-xs font-extrabold text-white"
                  initial={{ opacity: 0, y: 6, scale: 0.6 }} animate={{ opacity: [0, 1, 1, 0], y: -4, scale: 1 }} transition={{ duration: 1 }}>{bounce!.why ?? 'too much!'}</motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )
      })}
    </div>
  )
}

export interface TrayCoin { v: number; id: number }

/** Patience colour: mint, then sun, then coral. */
export const patienceColor = (p: number) => (p > 0.5 ? PALETTE.mint[0] : p > 0.25 ? PALETTE.sun[0] : PALETTE.coral[0])

export type Arrival = 'serve' | 'paid' | 'gone'
/** A coin the customer wouldn't take, batted back out. `n` counts them, so each one flies. */
export interface Flick { v: number; n: number }

/** What each customer holds the coins in, and what's written on it. */
const HELD: Record<Kind, { bg: string; edge: string; ink: string; skin: string }> = {
  kid: { bg: '#5b8def', edge: '#3b66bd', ink: '#ffffff', skin: PALETTE.orange[0] },
  rider: { bg: PALETTE.lime[0], edge: PALETTE.lime[1], ink: PALETTE.lime[2], skin: PALETTE.sky[0] },
  fuss: { bg: '#dfe3ee', edge: '#a9b1c6', ink: '#33305a', skin: '#ffffff' },
  nana: { bg: '#a35bc4', edge: '#76389a', ink: '#ffffff', skin: PALETTE.mint[0] },
  twins: { bg: '#ffd9a8', edge: '#e0a25e', ink: '#5c2f00', skin: PALETTE.lime[0] },
  magpie: { bg: '#9c6b43', edge: '#6f4828', ink: '#ffffff', skin: PALETTE.violet[0] },
  queen: { bg: '#b3264f', edge: '#7d1335', ink: '#ffffff', skin: PALETTE.pink[0] },
  plain: { bg: PALETTE.sun[0], edge: PALETTE.sun[1], ink: PALETTE.sun[2], skin: '' },
}
const COUNT_WORD: Record<number, string> = { 2: 'two', 3: 'three', 4: 'four' }
function labelOf(w: Wish | null): string {
  if (!w) return 'Fewest coins, please'
  if (w.k === 'count') return w.no ? `${w.n} coins, no ${w.no}s!` : `Exactly ${w.n} coins!`
  if (w.k === 'have') return `${w.n} × ${w.coin}, please`
  if (w.k === 'kinds') return `${w.n} different coins!`
  return w.k === 'pairs' ? 'Same for both!' : `No ${w.coin}s, thank you`
}

/** What to do for this customer, in one plain line. The Market keeps the change to itself. */
export function askText(wish: Wish | null, change: number | null): string {
  const make = change === null ? 'Give the change' : `Make ${change}`
  if (!wish) return `${make} in the fewest coins`
  if (wish.k === 'count') return `${make} with exactly ${wish.n} coins${wish.no ? `, no ${wish.no}s` : ''}`
  if (wish.k === 'have') return `${make} with at least ${COUNT_WORD[wish.n] ?? wish.n} ${wish.coin}s`
  if (wish.k === 'kinds') return `${make} with at least ${wish.n} different coins`
  return wish.k === 'pairs' ? `${make} in two equal piles` : `${make} without any ${wish.coin}s`
}

/** How each customer leaves when they're happy: Pip flies off, Bea hops on her bus, Mr Fuss struts, Nana Jo
 * potters off, the twins cartwheel, Maggie flaps away, the Queen bows and glides, and the rest bounce. */
const LEAVE: Record<Kind, TargetAndTransition> = {
  kid: { y: [0, 0, 12, -70, -430], x: [0, 0, 0, 22, -34], rotate: [0, 0, 0, 9, -14], opacity: [1, 1, 1, 1, 0], transition: { duration: 2.1, times: [0, 0.38, 0.46, 0.66, 1] } },
  rider: { y: [0, 0, -46, -20], scale: [1, 1, 0.75, 0.3], opacity: [1, 1, 1, 0], transition: { duration: 1.65, times: [0, 0.66, 0.84, 1] } },
  fuss: { x: [0, 0, -50, -100, -160, -300], y: [0, 0, -14, 0, -14, 0], rotate: [0, 0, -5, 4, -5, 4], opacity: [1, 1, 1, 1, 1, 0], transition: { duration: 2.1, times: [0, 0.5, 0.62, 0.74, 0.86, 1] } },
  nana: { x: [0, 0, -40, -80, -130, -290], rotate: [0, 0, -3, 3, -3, 2], opacity: [1, 1, 1, 1, 1, 0], transition: { duration: 2.2, times: [0, 0.42, 0.55, 0.68, 0.8, 1] } },
  twins: { x: [0, 0, -60, -300], y: [0, 0, -70, 0], rotate: [0, 0, -120, -360], opacity: [1, 1, 1, 0], transition: { duration: 1.9, times: [0, 0.5, 0.7, 1] } },
  magpie: { x: [0, 0, 10, -60, -280], y: [0, 0, 14, -110, -330], rotate: [0, 0, 4, -10, -18], opacity: [1, 1, 1, 1, 0], transition: { duration: 2, times: [0, 0.4, 0.48, 0.7, 1] } },
  queen: { scaleY: [1, 1, 0.86, 1, 1, 1], y: [0, 0, 14, 0, 0, 0], x: [0, 0, 0, 0, -20, -300], opacity: [1, 1, 1, 1, 1, 0], transition: { duration: 2.3, times: [0, 0.36, 0.5, 0.6, 0.66, 1] } },
  plain: { x: [0, 0, -70, -150, -290], y: [0, 0, -24, 0, -16], opacity: [1, 1, 1, 1, 0], transition: { duration: 1.35, times: [0, 0.45, 0.65, 0.82, 1] } },
}
/** Out of patience: a stamp of the foot, then a trudge away. */
const STORM: TargetAndTransition = { x: [0, 0, 0, 0, -110, -290], y: [0, -10, 0, 0, 8, 12], rotate: [0, 4, 0, 0, -7, -5], opacity: [1, 1, 1, 1, 1, 0], transition: { duration: 1.9, times: [0, 0.1, 0.18, 0.4, 0.7, 1] } }

/** A hole a coin drops into: the coin arcs up from the drawer and lands with a ring. `want` shows the only coin that will do. */
function Slot({ coin, want, onTake, size, hot, moon, dx, locked, still }: {
  coin?: TrayCoin; want?: number; onTake?: (id: number) => void; size: number; hot?: boolean; moon: boolean; dx: (v: number) => number; locked: boolean; still: boolean
}) {
  return (
    <span className="relative grid shrink-0 place-items-center rounded-full" style={{ width: size + 6, height: size + 6, background: '#00000026', boxShadow: 'inset 0 3px 0 #00000026' }}>
      {hot && <motion.span className="absolute inset-0 rounded-full border-[3px] border-white/80" animate={still ? undefined : { scale: [1, 1.1, 1], opacity: [0.9, 0.4, 0.9] }} transition={{ duration: 1, repeat: Infinity }} />}
      {!coin && want ? <span className="opacity-35"><CoinFace v={want} moon={moon} size={size - 6} /></span> : null}
      <AnimatePresence>
        {coin && (
          <motion.button key={coin.id} type="button" aria-label={`Take back the ${coin.v}`} onClick={() => onTake?.(coin.id)} disabled={locked} className="absolute z-10"
            initial={still ? false : { x: dx(coin.v), y: 170, scale: 1.25, rotate: -220 }}
            animate={{ x: 0, y: [170, -34, 0], scale: [1.25, 1.12, 1], rotate: 0 }}
            exit={{ y: 120, scale: 0.5, rotate: 160, opacity: 0, transition: { duration: 0.22, ease: 'easeIn' } }}
            transition={still ? { duration: 0 } : { duration: 0.36, x: { duration: 0.36, ease: 'easeOut' }, y: { duration: 0.36, times: [0, 0.66, 1], ease: ['easeOut', 'easeIn'] } }}>
            <CoinFace v={coin.v} moon={moon} size={size} />
          </motion.button>
        )}
      </AnimatePresence>
      {coin && !still && (
        <motion.span key={`r${coin.id}`} className="pointer-events-none absolute inset-0 rounded-full border-[3px] border-white" initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1.75, opacity: [0, 0.95, 0] }} transition={{ delay: 0.33, duration: 0.32 }} />
      )}
    </span>
  )
}

/** Where the stars are at night, in % of the counter. */
const NIGHT_STARS = [[8, 34], [17, 52], [27, 30], [38, 44], [71, 48], [82, 60], [91, 44], [12, 70], [88, 74]] as const

/** Little lights under the awning: one comes on for each customer in a row. */
function Lights({ on, still }: { on: number; still: boolean }) {
  return (
    <div className="absolute inset-x-3 top-[25px] z-0 flex justify-between" aria-hidden="true">
      {Array.from({ length: 10 }, (_, k) => {
        const lit = k < on, c = PALETTE[(['sun', 'pink', 'mint', 'sky'] as const)[k % 4]][0]
        return (
          <motion.span key={`${k}${lit}`} className="block size-2 rounded-full" style={{ background: lit ? c : '#00000022', boxShadow: lit ? `0 0 8px 2px ${c}` : undefined }}
            initial={still || !lit ? false : { scale: 2.4 }} animate={lit && !still ? { scale: 1, opacity: [1, 0.65, 1] } : { scale: 1 }}
            transition={{ scale: { type: 'spring', stiffness: 400, damping: 12 }, opacity: { duration: 1.2, repeat: Infinity, delay: k * 0.1 } }} />
        )
      })}
    </div>
  )
}

/**
 * The shop counter. The customer fills it and holds what the coins drop into:
 * Pip's pocket has a hole for every coin he wants, Bea's ticket machine three
 * holes for 2s, Mr Fuss a silver tray, Maggie's nest a hole for each new
 * coin, and the twins two bowls where every coin waits for its match. They hop in from the right, watch
 * every coin land, and leave in their own way. `side` is Pi, the shopkeeper.
 * Open late has no `patience`, a `night` sky, and its own `label` for customers
 * who will take any coins.
 */
export function Stage({ idx, kind, wish, big = false, bill, paid, show, coins, moon, given, patience, arrival, mood, say = null, beat = 0, combo = 0, tip, flick = null, shake = 0, onTake, still = false, side, night = false, label }: {
  idx: number; kind: Kind; wish: Wish | null; big?: boolean; bill: number; paid: number; show: boolean; coins: readonly number[]; moon: boolean
  given: readonly TrayCoin[]; patience?: number; arrival: Arrival; mood: ShopMood; say?: string | null; beat?: number; combo?: number; tip?: number
  flick?: Flick | null; shake?: number; onTake?: (id: number) => void; still?: boolean; side?: ReactNode; night?: boolean; label?: string
}) {
  const h = HELD[kind], change = paid - bill, serving = arrival === 'serve'
  const total = given.reduce((a, c) => a + c.v, 0)
  // The holes the wish asks for. A coin keeps its hole until it's taken back, so the others stay put.
  const inHole = useRef(new Map<number, TrayCoin>()).current
  const wanted = wish?.k === 'count' || wish?.k === 'have' || wish?.k === 'kinds' ? wish.n : 0
  for (const [k, c] of inHole) if (k >= wanted || !given.includes(c)) { const same = given.find(g => g.id === c.id && g.v === c.v); if (same && k < wanted) inHole.set(k, same); else inHole.delete(k) }
  const suits = (c: TrayCoin) => wish?.k === 'count' || (wish?.k === 'have' && c.v === wish.coin) || (wish?.k === 'kinds' && ![...inHole.values()].some(o => o.v === c.v))
  for (const c of given) if (![...inHole.values()].includes(c) && suits(c)) {
    const free = Array.from({ length: wanted }, (_, k) => k).find(k => !inHole.has(k))
    if (free !== undefined) inHole.set(free, c)
  }
  const holesFull = inHole.size, nextHole = Array.from({ length: wanted }, (_, k) => k).find(k => !inHole.has(k))
  const rest = given.filter(c => ![...inHole.values()].includes(c))
  // The twins' coins, matched up: a coin takes the empty place next to its double, or starts a new pair.
  const pairs = useRef<{ v: number; at: [TrayCoin | undefined, TrayCoin | undefined] }[]>([])
  if (wish?.k === 'pairs') {
    const list = pairs.current.map(p => ({ v: p.v, at: p.at.map(c => given.find(g => g.id === c?.id && g.v === p.v)) as [TrayCoin | undefined, TrayCoin | undefined] })).filter(p => p.at[0] || p.at[1])
    for (const c of given) if (!list.some(p => p.at.includes(c))) {
      const open = list.find(p => p.v === c.v && (!p.at[0] || !p.at[1]))
      if (open) open.at[open.at[0] ? 1 : 0] = c
      else list.push({ v: c.v, at: [c, undefined] })
    }
    pairs.current = list
  } else pairs.current = []
  const fill = arrival === 'paid' ? 1 : wanted ? holesFull / wanted : show ? total / change : 0
  const low = serving && patience !== undefined && patience < 0.25
  const holes = wanted + rest.length
  const size = wish?.k === 'pairs' ? (pairs.current.length > 3 ? 22 : 30) : holes > 6 ? 26 : holes > 5 ? 32 : 38
  // Coins fly from roughly where they sit in the drawer, and the customer's eyes follow the last one.
  const dx = (v: number) => (coins.indexOf(v) - (coins.length - 1) / 2) * 44
  const last = given[given.length - 1], lastHole = [...inHole].find(([, c]) => c === last)?.[0]
  const gaze = !last ? 0 : wish?.k === 'count' && lastHole !== undefined && wish.n > 1 ? (lastHole / (wish.n - 1)) * 2 - 1 : Math.max(-1, Math.min(1, (given.length - 3) / 3))
  const slot = { onTake, size, moon, dx, locked: !serving, still }
  const party = mood === 'cheer'
  return (
    <div className="relative" style={{ clipPath: 'inset(-90px 0 -320px 0)' }}>
      {/* the shop: wall, sunrays for a happy customer, a warm glow as patience runs out, awning, counter top */}
      <div className="absolute inset-0 overflow-hidden rounded-3xl" style={{ background: night ? 'linear-gradient(#1d1650, #57439f)' : 'light-dark(#fff3e0, #3a2a1c)' }}>
        {night && NIGHT_STARS.map(([x, y], k) => <motion.span key={k} className="absolute size-1 rounded-full bg-white" style={{ left: `${x}%`, top: `${y}%` }} animate={still ? undefined : { opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.8 + (k % 3) * 0.6, repeat: Infinity, delay: k * 0.17 }} />)}
        <AnimatePresence>
          {party && !still && (
            <motion.div key="rays" className="absolute left-1/2 top-[45%] size-[560px]" style={{ marginLeft: -280, marginTop: -280, background: `repeating-conic-gradient(${PALETTE.sun[0]}66 0 12deg, transparent 12deg 24deg)`, maskImage: 'radial-gradient(circle, #000 20%, transparent 66%)', WebkitMaskImage: 'radial-gradient(circle, #000 20%, transparent 66%)' }}
              initial={{ opacity: 0, scale: 0.4, rotate: 0 }} animate={{ opacity: 1, scale: 1, rotate: 60 }} exit={{ opacity: 0 }} transition={{ opacity: { duration: 0.2 }, scale: { duration: 0.35 }, rotate: { duration: 2.6, ease: 'linear' } }} />
          )}
          {low && !still && <motion.div key="low" className="absolute inset-0" style={{ background: `radial-gradient(circle, transparent 40%, ${PALETTE.coral[0]}88)` }} initial={{ opacity: 0 }} animate={{ opacity: [0.2, 0.9, 0.2] }} exit={{ opacity: 0 }} transition={{ duration: 0.8, repeat: Infinity }} />}
        </AnimatePresence>
        <div className="absolute inset-x-0 top-0 h-4" style={{ background: `repeating-linear-gradient(90deg, ${PALETTE.coral[0]} 0 22px, #fff 22px 44px)` }} />
        <div className="absolute inset-x-0 top-4 h-2" style={{ background: `radial-gradient(circle at 11px -2px, ${PALETTE.coral[0]} 9px, transparent 10px) 0 0 / 44px 8px repeat-x` }} />
        <Lights on={combo} still={still} />
        <div className="absolute inset-x-0 bottom-0 h-4" style={{ background: 'light-dark(#d9a066, #6b4a2b)', boxShadow: 'inset 0 3px 0 light-dark(#e8b880, #7d5a37)' }} />
      </div>

      {/* Pi and the patience bar */}
      {side && <div className="absolute left-1.5 top-9 z-10">{side}</div>}
      {patience !== undefined && <motion.div className="absolute left-14 top-10 z-10 h-3 w-[132px] overflow-hidden rounded-full bg-black/15" role="img" aria-label="Patience" animate={low && !still ? { x: [0, -2, 2, -2, 0] } : { x: 0 }} transition={low ? { duration: 0.3, repeat: Infinity } : undefined}>
        <div className="h-full rounded-full transition-[width,background-color] duration-100" style={{ width: `${(arrival === 'gone' ? 0 : arrival === 'paid' ? 1 : patience) * 100}%`, background: patienceColor(arrival === 'paid' ? 1 : patience) }} />
      </motion.div>}

      <motion.div key={`b${idx}`} className="absolute right-2 top-9 z-20 rounded-2xl bg-card px-3 py-1.5 text-center shadow-[0_4px_0_var(--color-side)]"
        initial={still ? false : { scale: 0.3, opacity: 0, rotate: 14, y: -30 }} animate={{ scale: 1, opacity: serving ? 1 : 0.55, rotate: 0, y: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 17, delay: still ? 0 : 0.35 }}>
        {big && <motion.span className="absolute -left-3 -top-3 whitespace-nowrap rounded-full bg-coral px-2 py-0.5 font-display text-xs font-bold text-white shadow-[0_2px_0_#d64545]" style={{ rotate: -7 }} initial={still ? false : { scale: 0 }} animate={still ? { scale: 1 } : { scale: [0, 1.35, 1, 1.1, 1] }} transition={{ duration: 0.7, delay: 0.6 }}>Big order!</motion.span>}
        <div className="text-[11px] font-extrabold text-muted">Bill <span className="num text-ink">{bill}</span>, pays <span className="num rounded px-1 text-deep" style={{ background: '#bfe9a8' }}>{paid}</span></div>
        <div className="num font-display text-xl font-bold leading-tight text-ink">{show ? `Change ${change}` : 'Change ?'}</div>
      </motion.div>

      {party && kind === 'rider' && !still && <Bus key={idx} />}

      <div className="relative flex items-end justify-center pb-3 pt-14" style={{ minHeight: 306 }}>
        <motion.div key={idx} className="relative flex w-[300px] flex-col items-center" initial={still ? false : { x: 280, opacity: 0 }}
          animate={still ? { x: 0, opacity: 1 } : serving ? { x: 0, y: [0, -26, 0, -14, 0], rotate: [0, -5, 0, -3, 0], opacity: 1, transition: { x: { type: 'spring', stiffness: 150, damping: 19 }, y: { duration: 0.62 }, rotate: { duration: 0.62 }, opacity: { duration: 0.15 } } } : arrival === 'paid' ? LEAVE[party ? kind : 'plain'] : STORM}>
          <div className="relative -mb-6">
            <Person kind={kind} id={idx} size={kind === 'plain' ? 138 : 152} mood={mood} beat={beat} fill={fill} gaze={gaze} still={still} />
            {party && !still && [0, 1, 2, 3, 4].map(k => (
              <motion.span key={`h${k}`} className="pointer-events-none absolute left-1/2 top-8 text-pink" initial={{ y: 0, x: -11, opacity: 0, scale: 0.3 }}
                animate={{ y: -58 - (k % 2) * 26, x: -11 + (k - 2) * 38, opacity: [0, 1, 1, 0], scale: 1.15, rotate: (k - 2) * 14 }} transition={{ duration: 1, delay: k * 0.06 }}><Icon name="heart" size={22} fill="currentColor" weight={0} /></motion.span>
            ))}
            {arrival === 'gone' && !still && (
              <motion.svg viewBox="0 0 80 50" className="absolute -top-5 left-1/2 w-24" style={{ marginLeft: -48 }} initial={{ scale: 0, y: 14 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 13 }} aria-hidden="true">
                <motion.path d="M40 30l-7 11h7l-5 9l14 -14h-7l5 -6z" fill={PALETTE.sun[0]} animate={{ opacity: [0, 1, 0, 1, 0] }} transition={{ duration: 0.9, repeat: Infinity }} />
                <path d="M20 34a12 12 0 0 1 2 -23a17 17 0 0 1 32 -2a13 13 0 0 1 7 25z" fill="#6b6487" />
              </motion.svg>
            )}
            {/* dust as they land */}
            {!still && [-1, 1].map(d => <motion.span key={`d${d}`} className="pointer-events-none absolute bottom-6 left-1/2 h-4 w-7 rounded-full bg-black/15" initial={{ x: -14, scale: 0.3, opacity: 0 }} animate={{ x: -14 + d * 82, scale: 1.3, opacity: [0, 0, 0.8, 0] }} transition={{ duration: 0.75, times: [0, 0.4, 0.5, 1] }} />)}
          </div>
          <AnimatePresence>
            {say && (
              <motion.div key={beat} className="absolute left-0 top-0 z-30 max-w-[62%] rounded-2xl bg-white px-3 py-1.5 font-display text-base font-bold leading-tight text-deep shadow-[0_3px_0_#00000022]" initial={still ? false : { scale: 0.3, opacity: 0, y: 14 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ type: 'spring', stiffness: 560, damping: 17 }} aria-live="polite">{say}</motion.div>
            )}
          </AnimatePresence>

          {/* what they hold; it dips as each coin lands */}
          <motion.div key={`k${shake}`} className="relative z-10 w-full" animate={shake && !still ? { x: [0, -12, 12, -7, 7, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
            <motion.div key={given.length} className="relative rounded-[26px] px-3 pb-3 pt-2" style={{ background: h.bg, color: h.ink, boxShadow: `0 5px 0 ${h.edge}`, outline: kind === 'kid' ? '2px dashed #ffffff90' : kind === 'queen' ? `2px solid ${PALETTE.sun[0]}` : undefined, outlineOffset: -7, transformOrigin: '50% 100%' }}
              animate={still || given.length === 0 ? undefined : { scaleY: [1, 1, 0.93, 1.03, 1], scaleX: [1, 1, 1.02, 0.995, 1] }} transition={{ duration: 0.55, times: [0, 0.55, 0.7, 0.85, 1] }}>
              {kind === 'fuss' && !still && <motion.span className="pointer-events-none absolute inset-y-2 w-6 -skew-x-12 rounded bg-white/60" initial={{ left: '6%', opacity: 0 }} animate={{ left: ['6%', '88%'], opacity: [0, 0.8, 0] }} transition={{ duration: 0.9, delay: 0.7 }} />}
              <div className="mb-1 flex items-center justify-between gap-2 px-1 font-extrabold">
                <span className="font-display text-sm font-bold">{label ?? labelOf(wish)}</span>
                <span className="num whitespace-nowrap text-xs opacity-80"><motion.span key={total} className="inline-block" initial={still ? false : { scale: 1.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14, delay: 0.25 }}>{total}</motion.span>{show ? ` of ${change}` : ''} · {given.length} coin{given.length === 1 ? '' : 's'}</span>
              </div>
              <div className="flex min-h-[44px] flex-wrap items-center justify-center gap-1.5">
                {Array.from({ length: wanted }, (_, k) => <Slot key={`w${k}`} coin={inHole.get(k)} want={wish?.k === 'have' ? wish.coin : undefined} hot={serving && k === nextHole} {...slot} />)}
                {wanted > 0 && rest.length > 0 && <span className="h-8 w-0.5 rounded-full bg-black/20" />}
                {wish?.k === 'pairs' ? [0, 1].map(side => (
                  <span key={side} className="flex min-h-[44px] flex-1 flex-wrap items-center justify-center gap-1 rounded-2xl bg-black/10 px-1 py-1">
                    {pairs.current.map((p, k) => <Slot key={k} coin={p.at[side]} want={p.v} hot={serving && !p.at[side]} {...slot} />)}
                    {pairs.current.length === 0 && <span className="text-xs font-extrabold opacity-60">{side ? 'Dash' : 'Dot'}</span>}
                  </span>
                )) : rest.map(c => <Slot key={c.id} coin={c} {...slot} />)}
                {wanted === 0 && rest.length === 0 && wish?.k !== 'pairs' && <span className="text-sm font-extrabold opacity-70">Tap coins below</span>}
              </div>
              {kind === 'rider' && party && !still && [0, 1, 2].map(k => <motion.span key={`t${k}`} className="pointer-events-none absolute left-1/2 top-0 h-5 w-9 rounded bg-white shadow-[0_2px_0_#00000022]" initial={{ x: -18, y: 0, opacity: 0 }} animate={{ x: -18 + (k - 1) * 70, y: -66 - k * 8, rotate: (k - 1) * 40, opacity: [0, 1, 1, 0] }} transition={{ duration: 0.8, delay: 0.1 + k * 0.06 }} />)}
            </motion.div>
            {/* hands on the edge; they clap at the end */}
            {[-1, 1].map(d => (
              <motion.span key={`${d}${mood === 'yum' ? beat : ''}`} className="pointer-events-none absolute -top-4 left-1/2 h-6 w-8 rounded-full border-b-[3px] border-black/15" style={{ background: kind === 'plain' ? PALETTE[BUDDY[idx % BUDDY.length].tone][0] : h.skin, marginLeft: -16 }}
                initial={{ x: d * 104, y: 0 }} animate={still ? { x: d * 104 } : party ? { x: [d * 104, d * 16, d * 44, d * 16, d * 44, d * 104], y: [0, -34, -30, -34, -30, 0] } : mood === 'yum' ? { x: d * 104, y: [0, -7, 0] } : low ? { x: d * 104, y: [0, -5, 0] } : { x: d * 104, y: 0 }}
                transition={party ? { duration: 0.8 } : { duration: 0.28, repeat: low ? Infinity : 0 }} />
            ))}
          </motion.div>
          <AnimatePresence>
            {tip ? <motion.span key={`tip${idx}`} className="num pointer-events-none absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-full bg-sun px-3 py-0.5 font-display text-2xl font-bold text-deep shadow-[0_3px_0_#d99a00]" initial={{ y: 20, opacity: 0, scale: 0.3 }} animate={{ y: -34, opacity: [0, 1, 1, 0], scale: [0.3, 1.25, 1, 1] }} transition={{ duration: 1.3, times: [0, 0.2, 0.7, 1] }}>+{tip}</motion.span> : null}
          </AnimatePresence>
        </motion.div>

        {/* a coin they won't take, batted back out */}
        {flick && !still && (
          <motion.span key={`f${flick.n}`} className="pointer-events-none absolute bottom-0 left-1/2 z-30" style={{ marginLeft: -22 }} initial={{ x: dx(flick.v), y: 60, opacity: 1, rotate: 0 }}
            animate={{ x: [dx(flick.v), 0, (dx(flick.v) < 0 ? -1 : 1) * 210], y: [60, -120, 30], rotate: [0, -180, 640], opacity: [1, 1, 0] }} transition={{ duration: 0.62, times: [0, 0.4, 1], ease: ['easeOut', 'easeIn'] }}><CoinFace v={flick.v} moon={moon} size={44} /></motion.span>
        )}
      </div>
    </div>
  )
}

/** A short row of small coins, for the reveal; they pop in one after another. */
function Coins({ xs, moon, still }: { xs: readonly number[]; moon: boolean; still: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-1">{xs.map((v, k) => (
      <motion.span key={k} initial={still ? false : { scale: 0, rotate: -120 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 16, delay: 0.55 + k * 0.05 }}><CoinFace v={v} moon={moon} size={xs.length > 6 ? 21 : 25} /></motion.span>
    ))}</span>
  )
}

/**
 * How a customer went: when biggest-first would have lost (a trap, or a wish
 * it doesn't meet) it's crossed out above the way that works.
 */
export function Outcome({ verdict, coins, change, given, wish = null, name = '', moon, gain, still = false }: {
  verdict: Verdict; coins: readonly number[]; change: number; given: readonly number[]; wish?: Wish | null; name?: string; moon: boolean; gain?: number; still?: boolean
}) {
  const way = wishWay(coins, change, wish) ?? best(coins, change), loses = !!wish || isTrap(coins, change)
  const tone: Tone = verdict === 'par' ? 'mint' : verdict === 'over' ? 'sun' : 'coral'
  const [face, side] = PALETTE[tone]
  const head = verdict === 'gone' ? 'Walked off!' : verdict === 'over' ? `${given.length} coins, par ${way.length}` : wish ? `Just how ${name} ${wish.k === 'pairs' ? 'like' : 'likes'} it!` : loses ? 'Smarter than biggest-first!' : 'Fewest coins!'
  // A wish can have more than one right answer: show the player theirs.
  const shown = verdict === 'par' ? [...given].sort((a, b) => b - a) : way
  return (
    <motion.div className="relative rounded-3xl px-3 py-2.5 text-center text-deep" style={{ background: face, boxShadow: `0 5px 0 ${side}` }}
      initial={still ? false : { scale: 0.6, rotate: verdict === 'par' ? -6 : 0, opacity: 0, y: 8 }} animate={{ scale: 1, rotate: 0, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 520, damping: 16 }} aria-live="polite">
      {verdict === 'par' && !still && <span className="absolute left-1/2 top-1/2"><Burst color={PALETTE.sun[0]} r={loses ? 90 : 60} n={loses ? 16 : 12} /></span>}
      <div className="font-display text-xl font-bold leading-tight">{head}{gain ? <span className="num ml-2 text-base">+{gain}</span> : null}</div>
      {loses ? (
        <div className="mt-1.5 grid gap-1 text-left text-sm font-bold">
          <div className="relative flex items-center gap-2 rounded-xl bg-white/45 px-2 py-1">
            <span className="w-24 shrink-0">Biggest first</span><Coins xs={greedy(coins, change)} moon={moon} still />
            <motion.span className="absolute left-1 top-1/2 h-[3px] rounded-full bg-coral" initial={still ? false : { width: 0 }} animate={{ width: 'calc(100% - 8px)' }} transition={{ delay: 0.35, duration: 0.25 }} />
          </div>
          <motion.div className="flex items-center gap-2 rounded-xl bg-white/75 px-2 py-1" initial={still ? false : { x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.45, type: 'spring', stiffness: 400, damping: 20 }}>
            <span className="w-24 shrink-0">{verdict === 'par' && wish ? 'You' : wish ? 'One way' : 'Fewest'}</span><Coins xs={shown} moon={moon} still={still} />
          </motion.div>
        </div>
      ) : verdict !== 'par' ? (
        <div className="mt-1 flex items-center justify-center gap-2 text-sm font-bold"><span>Fewest: {wayText(way)}</span></div>
      ) : null}
    </motion.div>
  )
}

/** Shopkeeper's level bar: the three shops, then Open late. */
export function ShopBar({ on, onPick }: { on: ShopPick; onPick: (p: ShopPick) => void }) {
  return <div className="flex flex-wrap gap-2">{PICKS.map(p => <Chip key={p} tone={p === 'Late' ? 'violet' : 'sun'} on={p === on} onClick={() => onPick(p)}>{p === 'Late' ? 'Open late' : SHOP[p]}</Chip>)}</div>
}

/** The shift so far: a dot per customer, coloured by how they went. */
export function ShiftDots({ done, total }: { done: readonly Verdict[]; total: number }) {
  const tone: Record<Verdict, string> = { par: PALETTE.mint[0], over: PALETTE.sun[0], gone: PALETTE.coral[0] }
  return (
    <div className="flex items-center justify-center gap-1.5" aria-label={`Customer ${Math.min(done.length + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, k) => (
        <motion.span key={k} className="block size-2.5 rounded-full" initial={false}
          animate={{ background: k < done.length ? tone[done[k]] : 'var(--color-line)', scale: k === done.length ? 1.45 : 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 18 }} />
      ))}
    </div>
  )
}
