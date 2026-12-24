import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import { blast, Burst } from '../components/Celebrate'
import { Icon, type IconName } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { Person, type ShopMood } from '../components/ShopPeople'
import { askText, CoinFace, Stage, type Arrival, type Flick, type TrayCoin } from '../components/ShopPieces'
import { changeOf, COINS, meets, NAME, refuses, type Customer, type Wish } from '../lib/shopkeeper'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import {
  add, countOf, FIRST_DAY, GIVES, HEARTS, makeDay, minus, offers, orders, PIECES, SHELF, slip, stock, TILL_COINS, toCoins, TOOLS, toTill, ways,
  type Day, type Helper, type Till, type Tool, type Turn,
} from './openLate'

/**
 * Prototype: Shopkeeper's Open late. The till isn't refilled until tomorrow
 * and you can see the whole queue, so every coin you give is one somebody
 * behind can't have. Three hearts, harder days, and a helper every night.
 * The rules are in openLate.ts; nothing is saved.
 *
 * Two looks for the queue: Faces (everyone waits in a row, holding up their
 * number) and Tickets (order slips pinned to a string of lights).
 */

type Look = 'faces' | 'tickets'
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** Everyday customers have no name of their own here. */
const who = (c: Customer) => (c.kind === 'plain' ? 'this customer' : NAME[c.kind])
const ask = (wish: Wish | null, change: number) => (wish ? askText(wish, change) : `Make ${change} with any coins`)

const HELP: Record<Helper, { name: string; text: string; icon?: IconName }> = {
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

function HelperFace({ h, size = 40 }: { h: Helper; size?: number }) {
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

interface Waiting { c: Customer; id: number; now: boolean; stuck: boolean }

function Queue({ look, people }: { look: Look; people: Waiting[] }) {
  return (
    <div className={`relative flex justify-center ${look === 'tickets' ? 'gap-1.5 pt-3' : 'gap-1'}`} style={{ minHeight: 98 }} aria-label="The queue">
      {look === 'tickets' && <span className="absolute inset-x-2 top-2 h-0.5 rounded-full bg-lilac-d/60" />}
      <AnimatePresence mode="popLayout">
        {people.map(({ c, id, now, stuck }) => {
          const label = `${cap(who(c))}: ${ask(c.wish, changeOf(c))}${stuck ? '. Can’t be made any more' : ''}`
          return look === 'tickets' ? (
            <motion.div key={id} layout role="img" aria-label={label} className="relative min-w-0 max-w-[58px] flex-1 origin-top rounded-b-lg px-1 pb-1.5 pt-2 text-center text-deep" style={{ background: stuck ? '#ffc9c9' : now ? PALETTE.sun[0] : '#fff8e6', boxShadow: '0 3px 0 #00000026' }}
              initial={{ y: -60, opacity: 0, rotate: 12 }} animate={{ y: now ? 5 : 0, opacity: 1, rotate: stuck ? [0, -9, 9, -5, 5, 0] : now ? 0 : [-2, 2, -2] }} exit={{ y: 90, opacity: 0, rotate: 30, transition: { duration: 0.35 } }}
              transition={{ rotate: stuck ? { duration: 0.5 } : { duration: 3 + (id % 3) * 0.6, repeat: now ? 0 : Infinity, ease: 'easeInOut' }, default: { type: 'spring', stiffness: 380, damping: 22 } }}>
              <span className="absolute -top-1.5 left-1/2 h-3.5 w-2 -translate-x-1/2 rounded-sm bg-coral shadow-[0_2px_0_#d64545]" />
              <div className="num font-display text-xl font-bold leading-none">{changeOf(c)}</div>
              <div className="mt-1.5 grid h-[18px] place-items-center"><WishBit wish={c.wish} /></div>
              <div className="mt-0.5 grid place-items-center"><Person kind={c.kind} id={id} size={24} mood={stuck ? 'worried' : 'idle'} still /></div>
            </motion.div>
          ) : (
            <motion.div key={id} layout role="img" aria-label={label} className="relative min-w-0 max-w-[58px] flex-1 text-center" initial={{ x: 80, opacity: 0 }} animate={{ x: 0, y: now ? -2 : 0, opacity: 1 }} exit={{ y: 60, scale: 0.6, opacity: 0, transition: { duration: 0.3 } }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
              <motion.div className="mx-auto rounded-xl px-0.5 py-1 text-deep" animate={stuck ? { x: [0, -5, 5, -3, 3, 0] } : { x: 0 }} transition={{ duration: 0.4 }}
                style={{ background: stuck ? '#ffc9c9' : now ? PALETTE.sun[0] : '#fff', boxShadow: '0 3px 0 #00000026' }}>
                <div className="num font-display text-lg font-bold leading-none">{changeOf(c)}</div>
                <div className="mt-0.5 grid h-[18px] place-items-center"><WishBit wish={c.wish} /></div>
              </motion.div>
              <div className="-mt-0.5 grid place-items-center"><Person kind={c.kind} id={id} size={42} mood={stuck ? 'worried' : 'idle'} /></div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

// ---------- the till ----------

/** The drawer, with how many of each coin are left. */
function TillDrawer({ show, till, onTap, disabled, bounce, no, cutting }: {
  show: readonly number[]; till: Till; onTap: (v: number) => void; disabled: boolean; bounce: { v: number; n: number; why: string } | null; no?: number; cutting: boolean
}) {
  const size = show.length > 6 ? 36 : 48
  return (
    <div className={`flex justify-center rounded-3xl px-2 pb-4 pt-4 ${show.length > 6 ? 'gap-1' : 'gap-2.5'}`} style={{ background: cutting ? `${PALETTE.orange[0]}66` : 'var(--color-soft)' }}>
      {show.map(v => {
        const n = countOf(till, v), hit = bounce?.v === v, off = cutting ? !PIECES[v] || n === 0 : n === 0
        return (
          <motion.button key={v} type="button" aria-label={`Give a ${v} coin, ${n} left`} disabled={disabled} onClick={() => onTap(v)} whileTap={disabled ? undefined : { y: 5, scale: 0.92 }}
            transition={{ type: 'spring', stiffness: 700, damping: 28 }} className="relative disabled:opacity-60">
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

function Hearts({ n }: { n: number }) {
  return (
    <span className="flex gap-1" role="img" aria-label={`${n} of ${HEARTS} hearts`}>
      {Array.from({ length: HEARTS }, (_, k) => (
        <motion.span key={`${k}${k < n}`} initial={{ scale: k < n ? 0.3 : 1.7, rotate: k < n ? 0 : -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 12 }} className={k < n ? 'text-coral' : 'text-line'}><Icon name="heart" size={24} fill="currentColor" weight={0} /></motion.span>
      ))}
    </span>
  )
}

// ---------- the reveal ----------

function CoinRow({ label, xs, out }: { label: string; xs: readonly number[]; out?: boolean }) {
  return (
    <div className={`relative flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-bold ${out ? 'bg-white/45' : 'bg-white/80'}`}>
      <span className="w-20 shrink-0 text-left">{label}</span>
      <span className="flex flex-wrap gap-1">{xs.map((v, k) => <motion.span key={k} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + k * 0.05, type: 'spring', stiffness: 500, damping: 16 }}><CoinFace v={v} size={xs.length > 7 ? 21 : 26} /></motion.span>)}</span>
      {out && <motion.span className="absolute left-1 top-1/2 h-[3px] rounded-full bg-coral" initial={{ width: 0 }} animate={{ width: 'calc(100% - 8px)' }} transition={{ delay: 0.7, duration: 0.25 }} />}
    </div>
  )
}

/** Where the day slipped, and the coins that would have kept everyone happy. */
function Slip({ day, gave }: { day: Played; gave: readonly Turn[] }) {
  const s = useMemo(() => slip(orders(day.queue), gave), [day, gave])
  if (!s) return null
  const at = day.queue[s.at]
  // Who went without because of it: the first one sent away whose change really couldn't be made.
  const lost = day.queue.find((_, i) => i > s.at && gave[i] && !gave[i].gave && ways(orders(day.queue)[i], gave[i].till).length === 0)
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
      <Card tone="lilac" className="mt-3 text-deep">
        <div className="flex items-center gap-3">
          <Person kind={at.kind} id={day.first + s.at} size={54} mood="idle" still />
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

// ---------- a day ----------

/** A day being played: `first` numbers its customers across the run, so each keeps their own face. */
interface Played extends Day { first: number }

function DayPlay({ day, look, hearts, shelf, served, coach, onHeart, onDone }: {
  day: Played; look: Look; hearts: number; shelf: readonly Helper[]; served: number; coach: boolean
  onHeart: (d: number) => void; onDone: (day: Played, gave: Turn[]) => void
}) {
  const [queue, setQueue] = useState(day.queue)
  const [till, setTill] = useState(day.till)
  const [i, setI] = useState(0)
  const [gave, setGave] = useState<Turn[]>([])
  const [tray, setTray] = useState<TrayCoin[]>([])
  const [arrival, setArrival] = useState<Arrival>('serve')
  const [act, setAct] = useState<{ mood: ShopMood; say: string | null; beat: number }>({ mood: 'hello', say: null, beat: 0 })
  const [bounce, setBounce] = useState<{ v: number; n: number; why: string } | null>(null)
  const [flick, setFlick] = useState<Flick | null>(null)
  const [cutting, setCutting] = useState(false)
  const [visits, setVisits] = useState(0) // counts arrivals at the counter, the ones called back too
  const [used, setUsed] = useState<Record<Tool, number>>({ tea: 0, smash: 0, rewind: 0 })
  const [pi, react] = usePi('focus')
  const ids = useRef(0), timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const cust = queue[i], change = changeOf(cust), wish = cust.wish
  const given = tray.map(c => c.v), total = given.reduce((a, b) => a + b, 0), left = minus(till, toTill(given))
  const serving = arrival === 'serve'
  const stuck = useMemo(() => orders(queue).map(o => ways(o, till).length === 0), [queue, till])
  const shown = TILL_COINS.filter(c => COINS.includes(c) ? c < 50 || countOf(day.till, 50) > 0 : countOf(day.till, c) > 0)
  const feel = (mood: ShopMood, say: string | null = null) => setAct(a => ({ mood, say, beat: a.beat + 1 }))
  useEffect(() => {
    if (!serving || act.mood === 'idle') return
    const t = window.setTimeout(() => setAct(a => ({ ...a, mood: 'idle', say: null })), act.say ? 1700 : 650)
    return () => clearTimeout(t)
  }, [act, serving])
  // Somebody you can't serve any more says so as they reach the counter.
  useEffect(() => { if (serving && stuck[i]) { later(() => { sfx.shopNo(); feel('worried', 'Oh no. Not enough coins!') }, 700) } }, [visits]) // eslint-disable-line react-hooks/exhaustive-deps

  const refuse = (v: number, why: string) => { setBounce(b => ({ v, n: (b?.n ?? 0) + 1, why })); buzz(15) }
  function give(v: number) {
    if (!serving) return
    if (cutting) { cutCoin(v); return }
    if (countOf(left, v) === 0) { refuse(v, 'none left!'); sfx.bump(); return }
    const bat = () => setFlick(f => ({ v, n: (f?.n ?? 0) + 1 }))
    if (v === refuses(wish)) { refuse(v, 'no thanks!'); bat(); sfx.shopMonocle(); feel('shudder', `Not a ${v}!`); return }
    if (wish?.k === 'count' && given.length >= wish.n) { refuse(v, 'no room!'); bat(); sfx.shopNo(); feel('no', 'No room! Take one back.'); return }
    if (total + v > change) { refuse(v, 'too much!'); sfx.bump(); return }
    setTray(t => [...t, { v, id: ++ids.current }]); sfx.shopSlot(given.length); feel('yum')
  }
  const take = (id: number) => { if (serving) { setTray(t => t.filter(c => c.id !== id)); sfx.tap() } }

  function finish(g: Till | null) {
    const all = [...gave, { till, gave: g }]
    setGave(all)
    const over = g === null && hearts <= 1
    later(() => {
      if (over || i + 1 >= queue.length) { onDone({ ...day, queue }, all); return }
      setTray([]); setBounce(null); setFlick(null); setI(i + 1); setVisits(n => n + 1); setArrival('serve'); feel('hello')
    }, g ? 1650 : 1900)
  }
  function handOver() {
    if (!serving || total !== change) return
    if (!meets(wish, given)) {
      sfx.shopNo(); buzz(30)
      feel('no', wish?.k === 'count' ? `I want ${wish.n} coins!` : wish?.k === 'have' ? `Where are my ${wish.coin}s?` : wish?.k === 'kinds' ? `I want ${wish.n} different coins!` : 'Hey! That’s not equal!')
      return
    }
    const g = toTill(given), rest = minus(till, g)
    // Whoever can't be made any more from what's left starts to worry, right as the coins go.
    const before = stuck.filter((x, k) => k > i && x).length, after = orders(queue).filter((o, k) => k > i && ways(o, rest).length === 0).length
    setTill(rest); setArrival('paid'); feel('cheer'); sfx.kaching(); buzz(25)
    if (after > before) later(() => { sfx.shopNo(); react('oops') }, 420)
    else later(() => { sfx.par(); react('cheer') }, 220)
    if (cust.kind === 'kid' || cust.kind === 'magpie') sfx.shopFly()
    if (cust.kind === 'rider') sfx.shopBus()
    if (cust.kind === 'twins') sfx.shopTwins()
    if (cust.kind === 'queen') sfx.shopRoyal()
    finish(g)
  }
  function sendAway() {
    if (!serving) return
    setTray([]); setCutting(false); setArrival('gone'); feel('gone', 'I’ll go somewhere else!')
    onHeart(-1); sfx.huff(); react('oops'); buzz(80)
    finish(null)
  }

  const charges = (t: Tool) => shelf.filter(h => h === t).length - used[t]
  const spend = (t: Tool) => setUsed(u => ({ ...u, [t]: u[t] + 1 }))
  const canUse = (t: Tool) => serving && charges(t) > 0 && (t === 'tea' ? wish !== null : t === 'rewind' ? i > 0 : true)
  function useTool(t: Tool) {
    if (!canUse(t)) return
    if (t === 'tea') { spend(t); setTray([]); setQueue(q => q.map((c, k) => (k === i ? { ...c, wish: null } : c))); sfx.combo(); feel('hello', 'Mmm, tea. Any coins will do!') }
    if (t === 'smash') { setCutting(x => !x); setTray([]); sfx.tap() }
    if (t === 'rewind') {
      spend(t)
      const back = gave[i - 1].gave
      if (back) setTill(x => x.map((n, k) => n + back[k])); else onHeart(1)
      setGave(g => g.slice(0, -1)); setTray([]); setI(i - 1); setVisits(n => n + 1); sfx.shopFly(); feel('hello', 'You called?')
    }
  }
  function cutCoin(v: number) {
    if (!PIECES[v]) { refuse(v, 'too small!'); return }
    if (countOf(till, v) === 0) { refuse(v, 'none left!'); return }
    spend('smash'); setCutting(false); sfx.combo(); buzz(30)
    setTill(t => PIECES[v].reduce((x, p) => add(x, p), add(t, v, -1)))
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = Number(e.key)
      if (Number.isInteger(k) && k >= 1 && k <= shown.length) give(shown[k - 1])
      else if (e.key === 'Backspace' && tray.length) take(tray[tray.length - 1].id)
      else if (e.key === 'Enter') { e.preventDefault(); handOver() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const ready = serving && total === change && meets(wish, given)
  const cant = serving && stuck[i]
  // Once a customer is paid, the row moves up; until then they stand first in it.
  const people = queue.map((c, k) => ({ c, id: day.first + k, now: k === i, stuck: k > i && stuck[k] })).filter((_, k) => k >= i && !(k === i && !serving))
  const tools = TOOLS.filter(t => shelf.includes(t))
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="font-display text-xl font-bold text-ink">Day {day.day}</span>
        <Hearts n={hearts} />
        <span className="num text-sm font-extrabold text-muted">{served + gave.filter(t => t.gave).length} served</span>
      </div>
      <Queue look={look} people={people} />

      <div className={`late origin-top scale-[0.88] ${wish ? '' : 'late-any'}`} style={{ marginBottom: -34, marginTop: 6 }}>
        <Stage idx={day.first + i} kind={cust.kind} wish={wish} big={cust.big} bill={cust.bill} paid={cust.paid} show coins={shown} moon={false} given={tray}
          patience={1} arrival={arrival} mood={act.mood} say={act.say} beat={act.beat} combo={gave.filter(t => t.gave).length} flick={flick} onTake={take} side={<Mascot {...pi} size={44} />} />
      </div>

      <div className="grid min-h-[44px] content-center text-center">
        {cutting ? <p className="font-display text-lg font-bold text-orange-d">Tap a coin to cut it</p>
          : cant ? <p className="font-display text-lg font-bold text-bad">You can’t make {change} {wish ? 'that way ' : ''}any more</p>
          : <p className="font-display text-lg font-bold leading-tight text-ink">{ask(wish, change)}</p>}
        {coach && i === 0 && serving && <p className="text-sm font-bold text-muted">Look down the queue first. Who else needs your only 1?</p>}
      </div>

      <TillDrawer show={shown} till={left} onTap={give} disabled={!serving} bounce={bounce} no={refuses(wish)} cutting={cutting} />

      <div className="mt-3 flex gap-2">
        {tools.map(t => (
          <button key={t} type="button" onClick={() => useTool(t)} disabled={!canUse(t)} aria-label={`${HELP[t].name}: ${HELP[t].text}`} className="relative grid place-items-center rounded-2xl bg-card px-2 shadow-[0_4px_0_var(--color-side)] disabled:opacity-40">
            <HelperFace h={t} size={32} />{charges(t) > 1 && <span className="num absolute -right-1 -top-1 rounded-full bg-sun px-1.5 text-xs font-extrabold text-deep">{charges(t)}</span>}
          </button>
        ))}
        <Btn tone={cant ? 'coral' : 'white'} className="!px-3 !text-base" onClick={sendAway} disabled={!serving} aria-label="Send them away, for one heart">
          <span className="flex items-center gap-1.5 whitespace-nowrap">Send away <span className={cant ? '' : 'text-coral'}><Icon name="heart" size={17} fill="currentColor" weight={0} /></span></span>
        </Btn>
        <motion.div className="flex-1" animate={ready ? { scale: [1, 1.04, 1] } : { scale: 1 }} transition={ready ? { duration: 0.8, repeat: Infinity } : undefined}>
          <Btn tone="mint" className="w-full !px-2" onClick={handOver} disabled={!serving || total !== change}>Hand over</Btn>
        </motion.div>
      </div>
    </div>
  )
}

// ---------- the night ----------

function Sky({ children }: { children: ReactNode }) {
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

function HelperCard({ h, k = 0, onPick, on }: { h: Helper; k?: number; onPick: () => void; on?: boolean }) {
  return (
    <motion.button type="button" onClick={onPick} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left text-deep" style={{ background: on ? PALETTE.sun[0] : '#fff8e6', boxShadow: '0 4px 0 #120c38' }}
      initial={{ y: 40, opacity: 0, rotate: k % 2 ? 3 : -3 }} animate={{ y: 0, opacity: 1, rotate: 0 }} whileTap={{ y: 3, scale: 0.98 }} transition={{ type: 'spring', stiffness: 380, damping: 18, delay: 0.15 + k * 0.09 }}>
      <HelperFace h={h} /><span><span className="block font-display text-lg font-bold leading-tight">{HELP[h].name}</span><span className="block text-sm font-bold opacity-80">{HELP[h].text}</span></span>
    </motion.button>
  )
}

function Night({ day, gave, offer, shelf, hearts, onNext }: { day: Played; gave: Turn[]; offer: Helper[]; shelf: Helper[]; hearts: number; onNext: (h: Helper | null, out?: number) => void }) {
  const lost = gave.filter(t => !t.gave).length
  const [swap, setSwap] = useState<Helper | null>(null)
  const take = (h: Helper) => {
    sfx.chest()
    if (h !== 'heart' && shelf.length >= SHELF) setSwap(h); else onNext(h)
  }
  return (
    <div className="mx-auto max-w-md">
      <Sky>
        <div className="flex items-center gap-3 pr-10">
          <Mascot mood={lost ? 'encourage' : 'party'} size={64} />
          <div>
            <h2 className="font-display text-2xl font-bold leading-tight">{lost ? `Day ${day.day} is over` : 'Everyone served!'}</h2>
            <Hearts n={hearts} />
          </div>
        </div>
        {swap ? (
          <>
            <p className="mt-4 font-display text-lg font-bold">Your shelf is full. Who makes room for {HELP[swap].name.toLowerCase()}?</p>
            <div className="mt-2 grid gap-2.5">{shelf.map((h, k) => <HelperCard key={`${k}${h}`} h={h} k={k} onPick={() => onNext(swap, k)} />)}</div>
            <button type="button" className="mt-3 w-full text-center font-extrabold underline" onClick={() => setSwap(null)}>Back</button>
          </>
        ) : (
          <>
            <p className="mt-4 font-display text-lg font-bold">Pick a helper for tomorrow</p>
            <div className="mt-2 grid gap-2.5">{offer.map((h, k) => <HelperCard key={h} h={h} k={k} onPick={() => take(h)} />)}</div>
            <button type="button" className="mt-3 w-full text-center font-extrabold underline" onClick={() => onNext(null)}>No, thanks</button>
          </>
        )}
        {shelf.length > 0 && !swap && <div className="mt-3 flex items-center gap-2 text-sm font-extrabold">On your shelf {shelf.map((h, k) => <HelperFace key={k} h={h} size={26} />)}</div>}
      </Sky>
      {lost > 0 && <Slip day={day} gave={gave} />}
    </div>
  )
}

// ---------- the page ----------

/** Stage as it is, with this mode's differences: no patience, a night sky, and plain customers who take any coins. */
const CSS = `
.late [aria-label="Patience"] { display: none }
.late > div > div:first-child { background: linear-gradient(#1d1650, #57439f) !important }
.late-any .font-display.text-sm { font-size: 0 }
.late-any .font-display.text-sm::before { content: "Any coins will do"; font-size: 0.875rem }
`
let bestDay = 0 // this visit only: a prototype saves nothing
let taught = false

interface Run { hearts: number; shelf: Helper[]; served: number; perfect: number; day: Played }

export default function OpenLate() {
  const [look, setLook] = useState<Look>('faces')
  const [phase, setPhase] = useState<'intro' | 'day' | 'night' | 'over'>('intro')
  const [run, setRun] = useState<Run | null>(null)
  const [last, setLast] = useState<{ day: Played; gave: Turn[]; offer: Helper[]; record: boolean } | null>(null)
  const [coach, setCoach] = useState(false)
  const [key, setKey] = useState(0)
  const latest = useRef(run)
  latest.current = run
  useImmersive(phase !== 'intro')
  const open = (d: Day, first: number, shelf: Helper[]): Played => ({ ...d, till: stock(d.till, shelf), first })

  function start() {
    const teach = !taught
    taught = true
    setCoach(teach); setKey(k => k + 1)
    setRun({ hearts: HEARTS, shelf: [], served: 0, perfect: 0, day: open(teach ? FIRST_DAY : makeDay(1), 0, []) }); setPhase('day')
  }
  /** Called from a timer, so the run is read fresh: the last heart may have just gone. */
  function done(day: Played, gave: Turn[]) {
    const run = latest.current
    if (!run) return
    const lost = gave.filter(t => !t.gave).length, dead = run.hearts <= 0
    const next = { ...run, served: run.served + gave.length - lost, perfect: run.perfect + (lost ? 0 : 1) }
    const record = dead && day.day > bestDay
    if (dead) bestDay = Math.max(bestDay, day.day)
    setRun(next); setLast({ day, gave, offer: offers(run.hearts, lost === 0), record }); setPhase(dead ? 'over' : 'night')
    if (dead) sfx.huff()
    else if (!lost) { sfx.win(); blast(0.7) }
  }
  function tomorrow(h: Helper | null, out?: number) {
    if (!run) return
    const shelf = h === null || h === 'heart' ? run.shelf : [...run.shelf.filter((_, k) => k !== out), h]
    const day = open(makeDay(run.day.day + 1, Math.random, shelf), run.day.first + run.day.queue.length, shelf)
    setCoach(false); setKey(k => k + 1)
    setRun({ ...run, hearts: run.hearts + (h === 'heart' ? 1 : 0), shelf, day }); setPhase('day')
  }
  const styles = <style>{CSS}</style>
  const looks = <Segmented value={look} onChange={setLook} options={[{ v: 'faces', label: 'Faces' }, { v: 'tickets', label: 'Tickets' }]} />

  if (phase === 'day' && run) return <>{styles}<DayPlay key={key} day={run.day} look={look} hearts={run.hearts} shelf={run.shelf} served={run.served} coach={coach} onHeart={d => setRun(r => r && { ...r, hearts: r.hearts + d })} onDone={done} /><div className="mx-auto mt-5 max-w-md">{looks}</div></>
  if (phase === 'night' && run && last) return <Night day={last.day} gave={last.gave} offer={last.offer} shelf={run.shelf} hearts={run.hearts} onNext={tomorrow} />
  if (phase === 'over' && run && last) return (
    <div className="mx-auto max-w-md">
      <Sky>
        <div className="text-center">
          <Mascot mood={last.record ? 'proud' : 'encourage'} size={86} className="mx-auto" />
          <div className="mt-1 text-sm font-extrabold tracking-wide text-sun">{last.record ? 'YOUR BEST SO FAR!' : `BEST: DAY ${bestDay}`}</div>
          <motion.h2 className="relative font-display text-4xl font-bold" initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 13 }}>You reached day {last.day.day}{last.record && <span className="absolute left-1/2 top-1/2"><Burst color={PALETTE.sun[0]} r={110} n={16} /></span>}</motion.h2>
          <p className="mt-1 font-bold">{run.served} served · {run.perfect} perfect {run.perfect === 1 ? 'day' : 'days'}</p>
        </div>
        <Btn tone="sun" className="mt-4 w-full text-xl" onClick={start} autoFocus>Open again</Btn>
      </Sky>
      <Slip day={last.day} gave={last.gave} />
    </div>
  )
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Open late" sub="Shopkeeper, but the coins run out." back="/lab" />
      <Sky>
        <p className="max-w-[80%] font-display text-xl font-bold leading-tight">How many days can you keep the shop open?</p>
        <div className="mt-3 rounded-2xl bg-white/12 p-3">
          <p className="text-sm font-bold">You have one <b>1</b>, some <b>2</b>s and a <b>5</b>. First in the queue needs <b>6</b>, and the next needs <b>3</b>.</p>
          <div className="mt-2 grid gap-1.5 text-deep"><CoinRow label="6 as" xs={[5, 1]} out /><CoinRow label="6 as" xs={[2, 2, 2]} /></div>
          <p className="mt-2 text-sm font-bold">5 + 1 uses your only 1, so nobody can make the 3.</p>
        </div>
      </Sky>
      <Card className="mt-4">
        <ul className="grid gap-2 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="coins" size={20} /></span>The till isn’t refilled until tomorrow. Any right change will do.</li>
          <li className="flex items-center gap-2"><span className="text-violet"><Icon name="search" size={20} /></span>You see the whole queue, so plan ahead.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={20} fill="currentColor" weight={0} /></span>Can’t serve someone? That’s a heart. You have {HEARTS}.</li>
          <li className="flex items-center gap-2"><span className="text-sky-d"><Icon name="moon" size={20} /></span>Pick a helper each night. Days get harder.</li>
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={20} /></span>No clock, and everyone can always be served.</li>
        </ul>
      </Card>
      <p className="mb-1.5 mt-4 text-center text-sm font-extrabold text-muted">How the queue looks</p>
      {looks}
      <Btn tone="sun" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>OPEN THE SHOP</Btn>
    </div>
  )
}
