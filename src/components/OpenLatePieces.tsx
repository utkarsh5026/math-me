import { AnimatePresence, motion } from 'motion/react'
import { useMemo, type ReactNode, type Ref } from 'react'
import { Card, PALETTE } from './ui'
import { Icon, type IconName } from './icons'
import { Person } from './ShopPeople'
import { askText, CoinFace } from './ShopPieces'
import { changeOf, NAME, type Customer, type Kind, type Wish } from '../lib/shopkeeper'
import { countOf, GIVES, HEARTS, orders, PIECES, slip, toCoins, ways, type Helper, type Till, type Turn } from '../lib/openLate'

/**
 * Open late's pieces, shared by the page (OpenLate.tsx) and its How to play:
 * the queue holding up their numbers, the till that counts its coins, the
 * hearts, the night sky and its helpers, and the card that shows where a day
 * slipped. The counter itself is Shopkeeper's Stage.
 */

/** "the Queen" at the start of a sentence. */
export const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** Plain customers have no name of their own here. */
export const who = (kind: Kind) => (kind === 'plain' ? 'this customer' : NAME[kind])
/** What to do for this customer, in one line. Here a plain customer takes any coins. */
export const ask = (wish: Wish | null, change: number) => (wish ? askText(wish, change) : `Make ${change} with any coins`)

/** Each helper's name, what it does, and its icon (coins are drawn as themselves). */
export const HELP: Record<Helper, { name: string; text: string; icon?: IconName }> = {
  ones: { name: 'A spare 1', text: 'One more 1 in the till, every day' },
  twos: { name: 'A spare 2', text: 'One more 2 in the till, every day' },
  fives: { name: 'A spare 5', text: 'One more 5 in the till, every day' },
  tens: { name: 'A spare 10', text: 'One more 10 in the till, every day' },
  three: { name: 'An odd 3', text: 'A 3 coin in the till, every day' },
  four: { name: 'An odd 4', text: 'A 4 coin in the till, every day' },
  tea: { name: 'Pot of tea', text: 'Once a day, a customer forgets their wish', icon: 'jug' },
  smash: { name: 'Coin cutter', text: 'Once a day, cut a coin into smaller ones', icon: 'scissors' },
  rewind: { name: 'Come back!', text: 'Once a day, call the last customer back', icon: 'refresh' },
  heart: { name: 'A heart', text: 'Get one lost heart back', icon: 'heart' },
}

/** A helper as a round token. */
export function HelperFace({ h, size = 40 }: { h: Helper; size?: number }) {
  const coin = GIVES[h]?.[0]
  if (coin) return <CoinFace v={coin} size={size} />
  const [bg, side] = PALETTE[h === 'heart' ? 'coral' : h === 'tea' ? 'mint' : h === 'smash' ? 'orange' : 'sky']
  return <span className="grid shrink-0 place-items-center rounded-full text-white" style={{ width: size, height: size, background: bg, boxShadow: `0 3px 0 ${side}` }}><Icon name={HELP[h].icon!} size={size * 0.55} weight={2.8} fill={h === 'heart' ? 'currentColor' : 'none'} /></span>
}

// ---------- the queue ----------

/** A wish in a glance: the coins it needs, one crossed out, or a couple of words. */
function WishBit({ wish }: { wish: Wish | null }) {
  const word = (t: ReactNode) => <span className="whitespace-nowrap text-[11px] font-extrabold leading-none">{t}</span>
  const crossed = (v: number) => (
    <span className="relative inline-block"><span className="block opacity-60 grayscale"><CoinFace v={v} size={17} /></span><span className="absolute left-[-10%] top-1/2 h-[3px] w-[120%] -rotate-45 rounded-full bg-coral" /></span>
  )
  if (!wish) return word('any coins')
  if (wish.k === 'have') return <span className="flex -space-x-1">{Array.from({ length: wish.n }, (_, k) => <CoinFace key={k} v={wish.coin} size={17} />)}</span>
  if (wish.k === 'no') return crossed(wish.coin)
  if (wish.k === 'pairs') return word('2 piles')
  if (wish.k === 'kinds') return word(`${wish.n} kinds`)
  if (wish.no === undefined) return word(`${wish.n} coins`)
  return <span className="flex items-center gap-0.5">{word(wish.n)}<Icon name="coins" size={13} />{crossed(wish.no)}</span>
}

/** Somebody in the queue: `now` is being served, `stuck` can't be served from what's left. */
export interface Waiting { c: Pick<Customer, 'bill' | 'paid' | 'kind' | 'wish'>; id: number; now: boolean; stuck: boolean }

/** Everyone waiting in a row, holding up their number and their wish. Whoever can't be served any more turns red and worries. */
export function Queue({ people, still = false }: { people: readonly Waiting[]; still?: boolean }) {
  return (
    <div className="relative flex justify-center gap-1" style={{ minHeight: 98 }}>
      <AnimatePresence mode="popLayout">
        {people.map(({ c, id, now, stuck }) => (
          <motion.div key={id} layout={!still} role="img" aria-label={`${cap(who(c.kind))}: ${ask(c.wish, changeOf(c))}${stuck ? '. Can’t be made any more' : ''}`} className="relative min-w-0 max-w-[58px] flex-1 text-center"
            initial={still ? false : { x: 80, opacity: 0 }} animate={{ x: 0, y: now ? -2 : 0, opacity: 1 }} exit={{ y: 60, scale: 0.6, opacity: 0, transition: { duration: 0.3 } }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
            <motion.div className="mx-auto rounded-xl px-0.5 py-1 text-deep" animate={stuck && !still ? { x: [0, -5, 5, -3, 3, 0], scale: [1, 1.12, 1] } : { x: 0, scale: 1 }} transition={{ duration: 0.45 }}
              style={{ background: stuck ? '#ffc9c9' : now ? PALETTE.sun[0] : '#fff', boxShadow: '0 3px 0 #00000026' }}>
              <div className="num font-display text-lg font-bold leading-none">{changeOf(c)}</div>
              <div className="mt-0.5 grid h-[18px] place-items-center"><WishBit wish={c.wish} /></div>
            </motion.div>
            <div className="-mt-0.5 grid place-items-center"><Person kind={c.kind} id={id} size={42} mood={stuck ? 'worried' : 'idle'} still={still} /></div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

// ---------- the till ----------

/** The drawer, with how many of each coin are left. The coins rattle in when the day starts. */
export function TillDrawer({ show, till, onTap, disabled, bounce, no, cutting = false, aim, still = false }: {
  show: readonly number[]; till: Till; onTap: (v: number) => void; disabled: boolean; bounce: { v: number; n: number; why: string } | null; no?: number; cutting?: boolean; aim?: (v: number) => Ref<HTMLButtonElement>; still?: boolean
}) {
  const size = show.length > 6 ? 36 : 48
  return (
    <div className={`flex justify-center rounded-3xl px-2 pb-4 pt-4 ${show.length > 6 ? 'gap-1' : 'gap-2.5'}`} style={{ background: cutting ? `${PALETTE.orange[0]}66` : 'var(--color-soft)' }}>
      {show.map((v, k) => {
        const n = countOf(till, v), hit = bounce?.v === v, off = cutting ? !PIECES[v] || n === 0 : n === 0
        return (
          <motion.button key={v} ref={aim?.(v)} type="button" initial={still ? false : { y: -46, opacity: 0, rotate: -40 }} animate={{ y: 0, opacity: 1, rotate: 0 }} aria-label={`Give a ${v} coin, ${n} left`} disabled={disabled} onClick={() => onTap(v)} whileTap={disabled ? undefined : { y: 5, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 520, damping: 20, delay: still ? 0 : k * 0.05 }} className="relative disabled:opacity-60">
            <motion.span key={hit ? bounce.n : 0} className="relative block" animate={hit ? { x: [0, -8, 8, -5, 5, 0] } : cutting && !off ? { rotate: [-4, 4, -4] } : { x: 0 }} transition={cutting && !hit ? { duration: 0.4, repeat: Infinity } : { duration: 0.32 }}>
              {/* the pile under the top coin */}
              {n > 2 && <span className="absolute left-0 top-[7px] opacity-60"><CoinFace v={v} size={size} /></span>}
              {n > 1 && <span className="absolute left-0 top-[4px] opacity-80"><CoinFace v={v} size={size} /></span>}
              <span className={`relative block ${off ? 'opacity-25 grayscale' : v === no ? 'opacity-45 grayscale' : ''}`}><CoinFace v={v} size={size} /></span>
              {v === no && n > 0 && <span className="absolute left-[-6%] top-1/2 h-1.5 w-[112%] -rotate-45 rounded-full bg-coral" />}
            </motion.span>
            <motion.span key={`n${n}`} initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}
              className={`num absolute -bottom-2.5 -right-1.5 z-10 rounded-full px-1.5 text-xs font-extrabold shadow-[0_2px_0_#00000022] ${n === 0 ? 'bg-coral text-white' : n === 1 ? 'bg-sun text-deep' : 'bg-white text-deep'}`}>×{n}</motion.span>
            <AnimatePresence>
              {hit && <motion.span key={bounce.n} className="pointer-events-none absolute -top-6 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-coral px-2 py-0.5 text-xs font-extrabold text-white" initial={{ opacity: 0, y: 6, scale: 0.6 }} animate={{ opacity: [0, 1, 1, 0], y: -4, scale: 1 }} transition={{ duration: 1 }}>{bounce.why}</motion.span>}
            </AnimatePresence>
          </motion.button>
        )
      })}
    </div>
  )
}

/** Hearts left. One that goes swells and drops grey; one that comes back pops in. */
export function Hearts({ n }: { n: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`${n} of ${HEARTS} hearts`}>
      {Array.from({ length: HEARTS }, (_, k) => (
        <motion.span key={`${k}${k < n}`} initial={{ scale: k < n ? 0.3 : 1.7, rotate: k < n ? 0 : -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 12 }} className={k < n ? 'text-coral' : 'text-muted opacity-40'}><Icon name="heart" size={24} fill="currentColor" weight={0} /></motion.span>
      ))}
    </span>
  )
}

// ---------- the reveal ----------

/** A row of coins with a label, struck out when it was the wrong way. */
export function CoinRow({ label, xs, out }: { label: string; xs: readonly number[]; out?: boolean }) {
  return (
    <div className={`relative flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold ${out ? 'bg-white/45' : 'bg-white/80'}`}>
      <span className="w-20 shrink-0 text-left">{label}</span>
      <span className="flex flex-wrap gap-1">{xs.map((v, k) => <motion.span key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + k * 0.05, type: 'spring', stiffness: 500, damping: 16 }}><CoinFace v={v} size={xs.length > 7 ? 21 : 26} /></motion.span>)}</span>
      {out && <motion.span className="absolute left-1 top-1/2 h-[3px] rounded-full bg-coral" initial={{ width: 0 }} animate={{ width: 'calc(100% - 8px)' }} transition={{ delay: 0.7, duration: 0.25 }} />}
    </div>
  )
}

/** Where the day slipped, and the coins that would have kept everyone happy. */
export function Slip({ queue, first, turns }: { queue: readonly Customer[]; first: number; turns: readonly Turn[] }) {
  const s = useMemo(() => slip(orders(queue), turns), [queue, turns])
  if (!s) return null
  const at = queue[s.at]
  // Who went without because of it: the first one sent away whose change really couldn't be made.
  const lost = queue.find((_, i) => i > s.at && turns[i] && !turns[i].gave && ways(orders(queue)[i], turns[i].till).length === 0)
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
      <Card tone="lilac" className="mt-3 text-deep">
        <div className="flex items-center gap-3">
          <Person kind={at.kind} id={first + s.at} size={54} mood="idle" still />
          <div className="text-left">
            <div className="font-display text-lg font-bold leading-tight">It slipped at {at.kind === 'plain' ? `customer ${s.at + 1}` : NAME[at.kind]}</div>
            <p className="text-sm font-bold">{ask(at.wish, changeOf(at))}.</p>
          </div>
        </div>
        <div className="mt-2 grid gap-1.5">
          {s.yours && <CoinRow label="You gave" xs={toCoins(s.yours)} out />}
          <CoinRow label="Better" xs={toCoins(s.better)} />
        </div>
        <p className="mt-2 text-sm font-bold">{s.yours && lost ? `Yours left no way to make ${changeOf(lost)} for ${lost.kind === 'plain' ? 'a customer behind' : NAME[lost.kind]}. ` : ''}With the better one, everybody in the queue could be served.</p>
      </Card>
    </motion.div>
  )
}

// ---------- the night ----------

/** The night outside: a card of sky with a moon coming up. */
export function Sky({ children }: { children: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-3xl px-4 pb-5 pt-5 text-white" style={{ background: 'linear-gradient(#1d1650, #4a3a9c)', boxShadow: '0 5px 0 #120c38' }}>
      {Array.from({ length: 18 }, (_, k) => (
        <motion.span key={k} className="absolute size-1 rounded-full bg-white" style={{ left: `${(k * 37) % 97}%`, top: `${(k * 23) % 60}%` }} animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 1.6 + (k % 4) * 0.5, repeat: Infinity, delay: k * 0.13 }} />
      ))}
      <motion.span className="absolute right-5 top-4 text-sun" initial={{ y: 50, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 120, damping: 14 }}><Icon name="moon" size={38} fill="currentColor" weight={0} /></motion.span>
      <div className="relative">{children}</div>
    </div>
  )
}

/** One helper to pick. */
export function HelperCard({ h, k = 0, onPick, on = false, aim, still = false }: { h: Helper; k?: number; onPick: () => void; on?: boolean; aim?: Ref<HTMLButtonElement>; still?: boolean }) {
  return (
    <motion.button ref={aim} type="button" onClick={onPick} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-deep" style={{ background: on ? PALETTE.sun[0] : '#fff8e6', boxShadow: '0 4px 0 #120c38' }}
      initial={still ? false : { y: 40, opacity: 0, rotate: k % 2 ? 3 : -3 }} animate={{ y: 0, opacity: 1, rotate: 0 }} whileTap={{ y: 3, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.15 + k * 0.09 }}>
      <HelperFace h={h} /><span><span className="block font-display text-lg font-bold leading-tight">{HELP[h].name}</span><span className="block text-sm font-bold opacity-80">{HELP[h].text}</span></span>
    </motion.button>
  )
}

