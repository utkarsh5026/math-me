import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card, PageTitle } from './ui'
import Celebrate, { blast, PopTile } from './Celebrate'
import { HowToBtn } from './HowTo'
import { Icon } from './icons'
import Mascot, { usePi } from './Mascot'
import OpenLateHowTo from './OpenLateHowTo'
import { ask, cap, HELP, HelperCard, HelperFace, Hearts, Queue, Sky, Slip, TillDrawer } from './OpenLatePieces'
import { Person, type ShopMood } from './ShopPeople'
import { ShopBar, Stage, type Arrival, type Flick, type TrayCoin } from './ShopPieces'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { loadPref, savePref } from '../lib/onboarding'
import {
  add, countOf, drawer, FIRST_DAY, HEARTS, LATE_KEY, makeDay, minus, newcomers, offers, orders, PIECES, SHELF, stock, TOOLS, toTill, ways, xpForRun,
  type Day, type Helper, type ShopPick, type Till, type Tool, type Turn,
} from '../lib/openLate'
import { completeOther } from '../lib/play'
import { changeOf, meets, NAME, refuses } from '../lib/shopkeeper'
import { buzz, sfx } from '../lib/sound'
import { getData, setBest } from '../lib/storage'

/**
 * Open late, Shopkeeper's run (docs/hooks/shopkeeper.md, shop-2), with the
 * Faces queue. The till isn't refilled until tomorrow and you can see everyone
 * waiting, so every coin you give is one somebody behind can't have. Three
 * hearts, harder days, a helper every night, and no clock. The rules, days
 * and helpers live in src/lib/openLate.ts.
 */

/** Its How to play opens by itself the first time Open late is picked. */
const HOWTO_KEY = 'mathme:shop:late:howto'

// ---------- a day ----------

/** A day being played: `first` numbers its customers across the run, so each keeps their own face. */
interface Played extends Day { first: number }

/** The day's number drops in over the counter, with whoever is new in town. */
function DayBanner({ day }: { day: number }) {
  const [on, setOn] = useState(true)
  useEffect(() => { const t = window.setTimeout(() => setOn(false), 1500); return () => clearTimeout(t) }, [])
  const fresh = newcomers(day).filter(k => k !== 'plain')
  return (
    <AnimatePresence>
      {on && (
        <motion.div className="pointer-events-none absolute inset-x-0 top-40 z-40 mx-auto w-fit rounded-3xl bg-sun px-7 py-4 text-center text-deep shadow-[0_6px_0_#d99a00]" initial={{ y: -160, scale: 0.4, rotate: -14, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: -2, opacity: 1 }} exit={{ y: -50, scale: 0.7, opacity: 0, transition: { duration: 0.2 } }} transition={{ type: 'spring', stiffness: 360, damping: 16 }}>
          <div className="font-display text-4xl font-bold leading-none">Day {day}</div>
          {day > 1 && fresh.length > 0 && (
            <motion.div className="mt-2" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 14, delay: 0.25 }}>
              <div className="flex justify-center gap-1">{fresh.map(k => <Person key={k} kind={k} id={0} size={62} mood="hello" />)}</div>
              <div className="font-display text-lg font-bold">{cap(fresh.map(k => NAME[k]).join(' and '))} {fresh.length > 1 || fresh[0] === 'twins' ? 'are' : 'is'} in town!</div>
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function DayPlay({ day, hearts, shelf, served, coach, onHeart, onDone, onQuit }: {
  day: Played; hearts: number; shelf: readonly Helper[]; served: number; coach: boolean
  onHeart: (d: number) => void; onDone: (day: Played, turns: Turn[]) => void; onQuit: () => void
}) {
  const [queue, setQueue] = useState(day.queue)
  const [till, setTill] = useState(day.till)
  const [i, setI] = useState(0)
  const [turns, setTurns] = useState<Turn[]>([])
  const [tray, setTray] = useState<TrayCoin[]>([])
  const [arrival, setArrival] = useState<Arrival>('serve')
  const [act, setAct] = useState<{ mood: ShopMood; say: string | null; beat: number }>({ mood: 'hello', say: null, beat: 0 })
  const [bounce, setBounce] = useState<{ v: number; n: number; why: string } | null>(null)
  const [flick, setFlick] = useState<Flick | null>(null)
  const [cutting, setCutting] = useState(false)
  const [visits, setVisits] = useState(0) // counts arrivals at the counter, the ones called back too
  const [used, setUsed] = useState<Record<Tool, number>>({ tea: 0, smash: 0, rewind: 0 })
  const [pi, react] = usePi(hearts === 1 ? 'nervous' : 'focus')
  useEffect(() => { sfx.lateOpen() }, [])
  const ids = useRef(0), timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const cust = queue[i], change = changeOf(cust), wish = cust.wish
  const given = tray.map(c => c.v), total = given.reduce((a, b) => a + b, 0), left = minus(till, toTill(given))
  const serving = arrival === 'serve'
  const stuck = useMemo(() => orders(queue).map(o => ways(o, till).length === 0), [queue, till])
  const shown = drawer(day.till)
  const feel = (mood: ShopMood, say: string | null = null) => setAct(a => ({ mood, say, beat: a.beat + 1 }))
  useEffect(() => {
    if (!serving || act.mood === 'idle') return
    const t = window.setTimeout(() => setAct(a => ({ ...a, mood: 'idle', say: null })), act.say ? 1700 : 650)
    return () => clearTimeout(t)
  }, [act, serving])
  // Somebody you can't serve any more says so as they reach the counter.
  useEffect(() => { if (serving && stuck[i]) { later(() => { sfx.lateWorry(); feel('worried', 'Oh no. Not enough coins!') }, 700) } }, [visits]) // eslint-disable-line react-hooks/exhaustive-deps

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
    const all = [...turns, { till, gave: g }]
    setTurns(all)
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
    if (after > before) later(() => { sfx.lateWorry(); react('oops') }, 420)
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
      const back = turns[i - 1].gave
      if (back) setTill(x => x.map((n, k) => n + back[k])); else onHeart(1)
      setTurns(g => g.slice(0, -1)); setTray([]); setI(i - 1); setVisits(n => n + 1); sfx.shopFly(); feel('hello', 'You called?')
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
    <div className="relative mx-auto max-w-md select-none">
      <DayBanner day={day.day} />
      <div className="mb-1.5 flex items-center justify-between">
        <span className="flex items-center font-display text-xl font-bold text-ink"><button type="button" onClick={onQuit} aria-label="Quit" className="-ml-2 grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>Day {day.day}</span>
        <Hearts n={hearts} />
        <span className="num text-sm font-extrabold text-muted">{served + turns.filter(t => t.gave).length} served</span>
      </div>
      <Queue people={people} />

      <div className="origin-top scale-[0.88]" style={{ marginBottom: -34, marginTop: 6 }}>
        <Stage idx={day.first + i} kind={cust.kind} wish={wish} big={cust.big} bill={cust.bill} paid={cust.paid} show coins={shown} moon={false} given={tray}
          night label={wish ? undefined : 'Any coins will do'} arrival={arrival} mood={act.mood} say={act.say} beat={act.beat} combo={turns.filter(t => t.gave).length} flick={flick} onTake={take} side={<Mascot {...pi} size={44} />} />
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

function Night({ day, turns, offer, shelf, hearts, onNext }: { day: Played; turns: Turn[]; offer: readonly Helper[]; shelf: readonly Helper[]; hearts: number; onNext: (h: Helper | null, out?: number) => void }) {
  const lost = turns.filter(t => !t.gave).length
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
      {lost > 0 && <Slip queue={day.queue} first={day.first} turns={turns} />}
    </div>
  )
}

// ---------- the page ----------

interface Run { hearts: number; shelf: Helper[]; served: number; lost: number; perfect: number; streak: number; longest: number; day: Played; t0: number; before: number }
interface Ended { day: Played; turns: Turn[]; offer: Helper[]; reward?: Reward }

export default function OpenLate({ onPick }: { onPick: (p: ShopPick) => void }) {
  const [phase, setPhase] = useState<'intro' | 'day' | 'night' | 'over'>('intro')
  const [run, setRun] = useState<Run | null>(null)
  const [ended, setEnded] = useState<Ended | null>(null)
  const [coach, setCoach] = useState(false)
  const [key, setKey] = useState(0)
  const [help, setHelp] = useState(() => loadPref<number>(HOWTO_KEY, 0, [0, 1]) === 0)
  const closeHelp = () => { setHelp(false); savePref(HOWTO_KEY, 1) }
  // A day ends on a timer, so it reads the run as it is then: the last heart may have just gone.
  const latest = useRef(run)
  latest.current = run
  useImmersive(phase !== 'intro')

  const open = (d: Day, first: number, shelf: Helper[]): Played => ({ ...d, till: stock(d.till, shelf), first })
  function start() {
    const before = getData().best[LATE_KEY] ?? 0, teach = before === 0
    setCoach(teach); setKey(k => k + 1)
    setRun({ hearts: HEARTS, shelf: [], served: 0, lost: 0, perfect: 0, streak: 0, longest: 0, day: open(teach ? FIRST_DAY : makeDay(1), 0, []), t0: performance.now(), before })
    setPhase('day')
  }
  function done(day: Played, turns: Turn[]) {
    const r = latest.current
    if (!r) return
    const lost = turns.filter(t => !t.gave).length
    let { streak, longest } = r
    for (const t of turns) { streak = t.gave ? streak + 1 : 0; longest = Math.max(longest, streak) }
    const next = { ...r, served: r.served + turns.length - lost, lost: r.lost + lost, perfect: r.perfect + (lost ? 0 : 1), streak, longest }
    setRun(next)
    if (r.hearts > 0) {
      setEnded({ day, turns, offer: offers(r.hearts, lost === 0) }); setPhase('night')
      if (!lost) { sfx.perfect(); blast(0.7) }
      return
    }
    setBest(LATE_KEY, day.day)
    const reward = completeOther('shop', {
      correct: next.served, attempted: next.served + next.lost, durationMs: Math.round(performance.now() - r.t0),
      score: day.day, xp: xpForRun(next.served, next.perfect), bestCombo: longest, tag: LATE_KEY,
    })
    setEnded({ day, turns, offer: [], reward }); setPhase('over')
  }
  function tomorrow(h: Helper | null, out?: number) {
    if (!run) return
    const shelf = h === null || h === 'heart' ? run.shelf : [...run.shelf.filter((_, k) => k !== out), h]
    const day = open(makeDay(run.day.day + 1, Math.random, shelf), run.day.first + run.day.queue.length, shelf)
    // Reached is reached: the day counts even if you stop here.
    setBest(LATE_KEY, day.day)
    setCoach(false); setKey(k => k + 1)
    setRun({ ...run, hearts: run.hearts + (h === 'heart' ? 1 : 0), shelf, day }); setPhase('day')
  }

  if (phase === 'day' && run) return <DayPlay key={key} day={run.day} hearts={run.hearts} shelf={run.shelf} served={run.served} coach={coach} onHeart={d => setRun(r => r && { ...r, hearts: r.hearts + d })} onDone={done} onQuit={() => setPhase('intro')} />
  if (phase === 'night' && run && ended) return <Night day={ended.day} turns={ended.turns} offer={ended.offer} shelf={run.shelf} hearts={run.hearts} onNext={tomorrow} />
  if (phase === 'over' && run && ended?.reward) {
    const day = ended.day.day, record = day > run.before
    return (
      <Celebrate best={record} over reward={ended.reward} mood={record ? 'starstruck' : 'encourage'} party={record} kicker={record ? 'NEW BEST!' : 'CLOSED FOR THE NIGHT'} headline={`Day ${day}`}
        sub={record && run.before > 0 ? `You beat your old best, day ${run.before}` : record ? 'Can you reach the next one?' : day === run.before ? 'Level with your best!' : `Your best is day ${run.before}`} onAgain={start} againLabel="Open again"
        tiles={<>
          <PopTile label="SERVED" tone="mint">{run.served}</PopTile>
          <PopTile label="PERFECT DAYS" tone="sun">{run.perfect}</PopTile>
          <PopTile label="IN A ROW" tone="pink">{run.longest}</PopTile>
        </>}>
        <Slip queue={ended.day.queue} first={ended.day.first} turns={ended.turns} />
      </Celebrate>
    )
  }
  const best = getData().best[LATE_KEY]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Shopkeeper" sub="Open late: the coins run out, so plan for the whole queue." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <ShopBar on="Late" onPick={onPick} />
      <div className="mt-4">
        <Sky>
          <div className="flex items-center gap-3 pr-10">
            <Mascot mood="greet" size={64} />
            <p className="font-display text-xl font-bold leading-tight">How many days can you keep the shop open?</p>
          </div>
        </Sky>
      </div>
      <Card className="mt-4">
        <ul className="grid gap-2 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="coins" size={20} /></span>The till isn’t refilled until tomorrow. Any coins will do, if the change is right.</li>
          <li className="flex items-center gap-2"><span className="text-violet"><Icon name="search" size={20} /></span>You see everyone waiting, so plan ahead.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={20} fill="currentColor" weight={0} /></span>Someone you can’t serve costs a heart. You have {HEARTS}.</li>
          <li className="flex items-center gap-2"><span className="text-sky-d"><Icon name="moon" size={20} /></span>Pick a helper each night. The days get harder.</li>
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={20} /></span>No clock, and every day can be served in full.</li>
        </ul>
      </Card>
      <div className="mt-4 flex justify-center">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Your best: {best ? `day ${best}` : '—'}</span>
      </div>
      <Btn tone="sun" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>OPEN SHOP</Btn>
      <AnimatePresence>{help && <OpenLateHowTo onClose={closeHelp} />}</AnimatePresence>
    </div>
  )
}
