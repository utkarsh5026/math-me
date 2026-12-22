import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode, Ref } from 'react'
import { PALETTE, Ring, type Tone } from './ui'
import { Buddy, type BuddyMood } from './CompassPieces'
import { Burst } from './Celebrate'
import { Icon } from './icons'
import { best, greedy, isTrap, wayText, type Verdict } from '../lib/shopkeeper'

/**
 * Shopkeeper's pieces, shared by the page and its How to play: candy coins,
 * the coin drawer, the change tray, the shop counter with its customer (one
 * of Compass's round buddies, with a patience ring) and the card that says
 * how a hand-over went, with biggest-first crossed out when it would lose.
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

/** The coin drawer: tap a coin to put it in the tray. A coin that would give too much shakes and says so. */
export function Drawer({ coins, moon, onTap, disabled, bounce, aim, keys = false }: {
  coins: readonly number[]; moon: boolean; onTap: (v: number) => void; disabled?: boolean
  bounce?: { v: number; n: number } | null; aim?: (v: number) => Ref<HTMLButtonElement>; keys?: boolean
}) {
  const size = coins.length > 4 ? 52 : 62
  return (
    <div className="flex flex-wrap justify-center gap-2.5 rounded-3xl bg-soft px-2 pb-3 pt-4">
      {coins.map((v, k) => {
        const hit = bounce?.v === v
        return (
          <motion.button key={v} ref={aim?.(v)} type="button" aria-label={`Give a ${v} coin`} onClick={() => onTap(v)} disabled={disabled}
            whileTap={disabled ? undefined : { y: 5, scale: 0.92 }} whileHover={disabled ? undefined : { y: -3 }}
            transition={{ type: 'spring', stiffness: 700, damping: 28 }} className="relative disabled:opacity-60">
            {/* keyed by the bounce count, so a coin refused twice shakes twice */}
            <motion.span key={hit ? bounce!.n : 0} className="block" animate={hit ? { x: [0, -9, 9, -6, 6, 0], rotate: [0, -8, 8, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
              <CoinFace v={v} moon={moon} size={size} />
            </motion.span>
            {keys && <span className="num absolute -bottom-1 -right-1 grid size-5 place-items-center rounded-full bg-card text-[10px] font-extrabold text-muted shadow-[0_2px_0_var(--color-side)]">{k + 1}</span>}
            <AnimatePresence>
              {hit && (
                <motion.span key={bounce!.n} className="pointer-events-none absolute -top-6 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-coral px-2 py-0.5 text-xs font-extrabold text-white"
                  initial={{ opacity: 0, y: 6, scale: 0.6 }} animate={{ opacity: [0, 1, 1, 0], y: -4, scale: 1 }} transition={{ duration: 1 }}>too much!</motion.span>
              )}
            </AnimatePresence>
          </motion.button>
        )
      })}
    </div>
  )
}

export interface TrayCoin { v: number; id: number }

/**
 * The change tray: the coins given so far and their total (against the
 * change, where it's shown). Coins drop in from the drawer with a spin; tap
 * one to take it back. When the change is handed over they fly up to the
 * customer one after another.
 */
export function Tray({ given, moon, change, show, handing, onTake, shake = 0, still = false }: {
  given: readonly TrayCoin[]; moon: boolean; change: number; show: boolean; handing: boolean
  onTake?: (id: number) => void; shake?: number; still?: boolean
}) {
  const total = given.reduce((a, c) => a + c.v, 0)
  const exact = show && total === change
  return (
    <motion.div key={shake} className="rounded-3xl bg-card px-3 pb-3 pt-2.5 shadow-[0_5px_0_var(--color-side)]"
      animate={shake ? { x: [0, -12, 12, -7, 7, 0] } : { x: 0 }} transition={{ duration: 0.35 }}>
      <div className="mb-1.5 flex items-center justify-between text-sm font-extrabold text-muted">
        <span>Your change</span>
        <span className="num">
          <motion.span key={total} className="inline-block font-display text-lg text-ink" initial={still ? false : { scale: 1.5, y: -4 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>{total}</motion.span>
          {show ? <> of {change}</> : null} · {given.length} coin{given.length === 1 ? '' : 's'}
        </span>
      </div>
      {show && (
        <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-soft">
          <motion.div className="h-full rounded-full" initial={false}
            animate={{ width: `${Math.min(1, total / Math.max(1, change)) * 100}%`, background: exact ? PALETTE.sun[0] : PALETTE.mint[0] }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }} />
        </div>
      )}
      <div className="flex min-h-[50px] flex-wrap items-center gap-1.5">
        <AnimatePresence>
          {given.map((c, k) => (
            <motion.button key={c.id} layout type="button" onClick={() => onTake?.(c.id)} aria-label={`Take back the ${c.v}`} disabled={handing}
              initial={still ? false : { y: 70, scale: 0.5, rotateY: 180, opacity: 0 }}
              animate={handing && !still
                ? { y: -190, x: -20, scale: 0.6, rotate: 30, opacity: 0, transition: { delay: 0.05 + k * 0.07, duration: 0.5, ease: [0.4, 0, 0.6, 1] } }
                : { y: 0, scale: 1, rotateY: 0, opacity: 1 }}
              exit={{ scale: 0.3, opacity: 0, y: 40, transition: { duration: 0.18 } }}
              transition={{ type: 'spring', stiffness: 520, damping: 22 }}>
              <CoinFace v={c.v} moon={moon} size={44} />
            </motion.button>
          ))}
        </AnimatePresence>
        {given.length === 0 && <span className="text-sm font-semibold text-muted">Tap coins below to give change</span>}
      </div>
    </motion.div>
  )
}

/** Patience colour: mint, then sun, then coral. */
export const patienceColor = (p: number) => (p > 0.5 ? PALETTE.mint[0] : p > 0.25 ? PALETTE.sun[0] : PALETTE.coral[0])

export type Arrival = 'serve' | 'paid' | 'gone'

/**
 * The shop counter: a striped awning, the customer hopping in from the right
 * inside their patience ring, the bill they bring, the next customers peeking
 * in, and a wooden counter top. A happy customer hops off to the left; one
 * who ran out of patience slumps and trudges away. `side` sits on the
 * counter (Pi, the shopkeeper).
 */
export function Counter({ idx, mood, patience, bill, paid, show, arrival, waiting, tip, hearts = false, still = false, side }: {
  idx: number; mood: BuddyMood; patience: number; bill: number; paid: number; show: boolean; arrival: Arrival
  waiting: number; tip?: number; hearts?: boolean; still?: boolean; side?: ReactNode
}) {
  const low = arrival === 'serve' && patience < 0.25
  const out = arrival === 'paid'
    ? { x: [0, 0, -60, -130, -210], y: [0, 0, -14, 0, -10], opacity: [1, 1, 1, 1, 0], transition: { duration: 1.1, times: [0, 0.45, 0.65, 0.82, 1] } }
    : { x: [0, 0, -190], y: [0, 16, 22], rotate: [0, -10, -6], opacity: [1, 1, 0], transition: { duration: 1.3, times: [0, 0.3, 1] } }
  return (
    <div className="relative overflow-hidden rounded-3xl pt-5" style={{ background: 'light-dark(#fff3e0, #3a2a1c)', minHeight: 196 }}>
      {/* awning */}
      <div className="absolute inset-x-0 top-0 h-4" style={{ background: `repeating-linear-gradient(90deg, ${PALETTE.coral[0]} 0 22px, #fff 22px 44px)` }} />
      <div className="absolute inset-x-0 top-4 h-2" style={{ background: `radial-gradient(circle at 11px -2px, ${PALETTE.coral[0]} 9px, transparent 10px) 0 0 / 44px 8px repeat-x` }} />

      {/* the next customers, peeking in */}
      <div className="absolute right-2 top-8 flex items-end gap-1">
        <AnimatePresence>
          {Array.from({ length: Math.min(2, waiting) }, (_, k) => (
            <motion.div key={idx + 1 + k} layout initial={still ? false : { x: 60, opacity: 0 }} animate={{ x: 0, opacity: 0.85 }} exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 24 }}>
              <Buddy i={idx + 1 + k} size={k === 0 ? 36 : 30} mood={low ? 'worried' : 'idle'} still={still} />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="relative flex items-end justify-center gap-3 px-3">
        <motion.div key={idx} className="relative"
          initial={still ? false : { x: 190, y: 0, opacity: 0 }}
          animate={arrival === 'serve' ? { x: 0, y: [0, -14, 0, -9, 0], opacity: 1, transition: { x: { type: 'spring', stiffness: 170, damping: 20 }, y: { duration: 0.7, times: [0, 0.25, 0.5, 0.75, 1] }, opacity: { duration: 0.2 } } } : still ? { x: 0, opacity: 1 } : out}>
          <motion.div animate={low && !still ? { x: [0, -3, 3, -2, 0] } : { x: 0 }} transition={low ? { duration: 0.4, repeat: Infinity, repeatDelay: 0.5 } : undefined}>
            <Ring value={arrival === 'serve' ? patience : arrival === 'paid' ? 1 : 0} size={132} stroke={9} color={patienceColor(arrival === 'paid' ? 1 : patience)} track="#0000001a">
              <Buddy i={idx} size={100} mood={mood} still={still} />
            </Ring>
          </motion.div>
          <AnimatePresence>
            {low && (
              <motion.span key="hurry" className="absolute -right-1 top-1 grid size-8 place-items-center rounded-full bg-coral font-display text-xl font-bold text-white shadow-[0_3px_0_#d64545]"
                initial={{ scale: 0, rotate: -30 }} animate={{ scale: [0, 1.3, 1], rotate: 0 }} exit={{ scale: 0 }} transition={{ duration: 0.35 }}>!</motion.span>
            )}
          </AnimatePresence>
          {hearts && !still && [0, 1, 2].map(k => (
            <motion.span key={`h${idx}-${k}`} className="pointer-events-none absolute left-1/2 top-6 text-pink" initial={{ y: 0, x: 0, opacity: 0, scale: 0.4 }}
              animate={{ y: -70 - k * 12, x: (k - 1) * 34, opacity: [0, 1, 0], scale: 1.1 }} transition={{ duration: 1, delay: k * 0.09 }}>
              <Icon name="heart" size={22} fill="currentColor" weight={0} />
            </motion.span>
          ))}
          <AnimatePresence>
            {tip ? (
              <motion.span key={`tip${idx}`} className="num pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-full bg-sun px-2.5 py-0.5 font-display text-lg font-bold text-deep shadow-[0_3px_0_#d99a00]"
                initial={{ y: 10, opacity: 0, scale: 0.5 }} animate={{ y: -34, opacity: [0, 1, 1, 0], scale: 1 }} transition={{ duration: 1.3, times: [0, 0.2, 0.7, 1] }}>+{tip}</motion.span>
            ) : null}
          </AnimatePresence>
        </motion.div>

        <motion.div key={`b${idx}`} className="mb-7 rounded-2xl bg-card px-3.5 py-2 text-center shadow-[0_4px_0_var(--color-side)]"
          initial={still ? false : { scale: 0.4, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: arrival === 'serve' ? 1 : 0.55, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 18, delay: still ? 0 : 0.35 }}>
          <div className="text-[10px] font-extrabold tracking-widest text-muted">BILL</div>
          <div className="num font-display text-3xl font-bold leading-none">{bill}</div>
          <div className="mt-1 flex items-center justify-center gap-1 text-xs font-extrabold text-muted">pays
            <span className="num rounded-md px-1.5 py-0.5 font-display text-sm text-deep" style={{ background: '#bfe9a8', boxShadow: '0 2px 0 #7cc24a' }}>{paid}</span>
          </div>
          <div className="num mt-1 rounded-lg px-2 py-0.5 text-xs font-extrabold text-ink" style={{ background: show ? 'color-mix(in srgb, var(--color-mint) 25%, transparent)' : 'var(--color-soft)' }}>
            change {show ? paid - bill : '?'}
          </div>
        </motion.div>
      </div>

      {side && <div className="absolute bottom-3 left-2">{side}</div>}
      <div className="relative h-4 rounded-b-3xl" style={{ background: 'light-dark(#d9a066, #6b4a2b)', boxShadow: 'inset 0 3px 0 light-dark(#e8b880, #7d5a37)' }} />
    </div>
  )
}

/** A short row of small coins, for the reveal. */
function Coins({ xs, moon }: { xs: readonly number[]; moon: boolean }) {
  return <span className="flex flex-wrap items-center gap-1">{xs.map((v, k) => <CoinFace key={k} v={v} moon={moon} size={26} />)}</span>
}

/**
 * How a customer went: fewest coins (with biggest-first crossed out when it
 * would have lost), over par with the fewest way, or walked off.
 */
export function Outcome({ verdict, coins, change, given, moon, gain, still = false }: {
  verdict: Verdict; coins: readonly number[]; change: number; given: number; moon: boolean; gain?: number; still?: boolean
}) {
  const fewest = best(coins, change), trap = isTrap(coins, change)
  const tone: Tone = verdict === 'par' ? 'mint' : verdict === 'over' ? 'sun' : 'coral'
  const [face, side] = PALETTE[tone]
  const head = verdict === 'par' ? (trap ? 'Smarter than biggest-first!' : 'Fewest coins!') : verdict === 'over' ? `${given} coins, par ${fewest.length}` : 'Walked off!'
  return (
    <motion.div className="relative rounded-3xl px-3 py-2.5 text-center text-deep" style={{ background: face, boxShadow: `0 5px 0 ${side}` }}
      initial={still ? false : { scale: 0.6, rotate: verdict === 'par' ? -6 : 0, opacity: 0, y: 8 }} animate={{ scale: 1, rotate: 0, opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 520, damping: 16 }} aria-live="polite">
      {verdict === 'par' && !still && <span className="absolute left-1/2 top-1/2"><Burst color={PALETTE.sun[0]} r={60} n={12} /></span>}
      <div className="font-display text-xl font-bold leading-tight">{head}{gain ? <span className="num ml-2 text-base">+{gain}</span> : null}</div>
      {trap ? (
        <div className="mt-1.5 grid gap-1 text-left text-sm font-bold">
          <div className="relative flex items-center gap-2 rounded-xl bg-white/45 px-2 py-1">
            <span className="w-24 shrink-0">Biggest first</span><Coins xs={greedy(coins, change)} moon={moon} />
            <motion.span className="absolute left-1 top-1/2 h-[3px] rounded-full bg-coral" initial={still ? false : { width: 0 }} animate={{ width: 'calc(100% - 8px)' }} transition={{ delay: 0.35, duration: 0.35 }} />
          </div>
          <motion.div className="flex items-center gap-2 rounded-xl bg-white/75 px-2 py-1" initial={still ? false : { x: -16, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: 0.6, type: 'spring', stiffness: 400, damping: 20 }}>
            <span className="w-24 shrink-0">Fewest</span><Coins xs={fewest} moon={moon} />
          </motion.div>
        </div>
      ) : verdict !== 'par' ? (
        <div className="mt-1 flex items-center justify-center gap-2 text-sm font-bold"><span>Fewest: {wayText(fewest)}</span></div>
      ) : null}
    </motion.div>
  )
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
