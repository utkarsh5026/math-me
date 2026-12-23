import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, PALETTE, Pill, Ring, Segmented, type Tone } from '../components/ui'
import { Buddy, type BuddyMood } from '../components/CompassPieces'
import { Burst } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { CoinFace, Drawer, patienceColor } from '../components/ShopPieces'
import { best, COINS, greedy, patienceMs, wayText } from '../lib/shopkeeper'
import { comboMult } from '../lib/game'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: Shopkeeper customers with wishes. Three regulars each want their
 * change a certain way, so taking the biggest coin first stops working:
 *
 * - Pip the kid wants exactly N coins (N is above the fewest);
 * - Bea the bus rider needs three 2s in it;
 * - Mr Fuss won't take a 5.
 *
 * Three looks: Pockets (the customer fills the counter and the coins land in
 * what they hold), Bubble (today's counter with a picture bubble) and Slip (a
 * paper slip that ticks itself off). Playable, but nothing is saved.
 */

// ---------- the rules (move to src/lib/shopkeeper.ts when built) ----------

type Kind = 'kid' | 'rider' | 'fuss' | 'plain'
type Wish = { k: 'count'; n: number } | { k: 'have'; coin: number; n: number } | { k: 'no'; coin: number } | null
interface Cust { id: number; kind: Kind; change: number; bill: number; paid: number; wish: Wish }

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const count = (xs: readonly number[], v: number) => xs.filter(x => x === v).length

/** Every way to make `amount` with at most `max` everyday coins, biggest first. */
function ways(amount: number, max: number): number[][] {
  const out: number[][] = []
  const go = (k: number, left: number, got: number[]) => {
    if (left === 0) { out.push(got); return }
    if (k < 0) return
    for (let m = Math.min(max - got.length, Math.floor(left / COINS[k])); m >= 0; m--) go(k - 1, left - m * COINS[k], [...got, ...Array<number>(m).fill(COINS[k])])
  }
  go(COINS.length - 1, amount, [])
  return out
}

/** Whether these coins give the customer what they asked for (the total aside). */
function meets(w: Wish, given: readonly number[]): boolean {
  if (!w) return true
  if (w.k === 'count') return given.length === w.n
  if (w.k === 'have') return count(given, w.coin) >= w.n
  return !given.includes(w.coin)
}

/** The fewest-coin way that meets the wish, or null when none does. */
function bestFor(change: number, w: Wish): number[] | null {
  if (!w) return best(COINS, change)
  const fit = ways(change, 10).filter(x => meets(w, x))
  return fit.length ? fit.reduce((a, b) => (b.length < a.length ? b : a)) : null
}

const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)]

/** A customer whose wish can always be met, and never by biggest-first. */
function deal(kind: Kind, id: number, prev = 0): Cust {
  for (;;) {
    const change = 6 + Math.floor(Math.random() * 40)
    if (change === prev) continue
    const usual = greedy(COINS, change)
    const wish: Wish = kind === 'kid' ? { k: 'count', n: usual.length + 1 + Math.floor(Math.random() * 3) }
      : kind === 'rider' ? { k: 'have', coin: 2, n: 3 } : kind === 'fuss' ? { k: 'no', coin: 5 } : null
    if (wish?.k === 'count' && (wish.n > 6 || wish.n < 4)) continue
    if (wish && (meets(wish, usual) || !bestFor(change, wish))) continue
    const paid = pick([10, 20, 50].filter(n => n > change))
    return { id, kind, change, paid, bill: paid - change, wish }
  }
}

const LINE_UP: readonly Kind[] = ['kid', 'plain', 'rider', 'kid', 'fuss', 'plain', 'kid', 'rider']
const NAME: Record<Kind, string> = { kid: 'Pip', rider: 'Bea', fuss: 'Mr Fuss', plain: 'Customer' }
/** The wish in one plain line, shown in every look. */
const askText = (c: Cust) => !c.wish ? `Make ${c.change} in the fewest coins`
  : c.wish.k === 'count' ? `Make ${c.change} with exactly ${c.wish.n} coins`
  : c.wish.k === 'have' ? `Make ${c.change} with at least three 2s` : `Make ${c.change} without any 5s`

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(freq: number, at: number, dur: number, type: OscillatorType, vol: number, to = freq) {
  if (!getData().sound) return
  ctx ??= new AudioContext()
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at
  o.type = type
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02)
}
const snd = {
  /** A coin lands in a slot: a pluck that climbs with every slot filled. */
  slot(k: number) { note(392 * 2 ** ((k * 2) / 12), 0, 0.12, 'triangle', 0.12) },
  /** Pip's propeller lifts off. */
  whirr() { for (let k = 0; k < 7; k++) note(240 + k * 60, 0.35 + k * 0.09, 0.09, 'triangle', 0.07, 320 + k * 70) },
  /** Bea's bus: beep beep. */
  beep() { [0.35, 0.55].forEach(t => { note(466, t, 0.13, 'square', 0.035); note(587, t, 0.13, 'square', 0.03) }) },
  /** Mr Fuss's monocle pops out. */
  tink() { note(2300, 0, 0.09, 'sine', 0.08, 1500); note(1700, 0.13, 0.12, 'sine', 0.05, 1200) },
  /** "Not like that!" */
  nuh() { note(300, 0, 0.11, 'triangle', 0.12, 260); note(240, 0.14, 0.16, 'triangle', 0.12, 200) },
}

// ---------- the regulars ----------

type Mood = 'hello' | 'idle' | 'yum' | 'no' | 'shudder' | 'cheer' | 'worried' | 'gone'
const TONE: Record<Exclude<Kind, 'plain'>, Tone> = { kid: 'orange', rider: 'sky', fuss: 'lilac' }
const BUDDY_MOOD: Record<Mood, BuddyMood> = { hello: 'hello', idle: 'idle', yum: 'wow', no: 'worried', shudder: 'worried', cheer: 'cheer', worried: 'worried', gone: 'worried' }
/** How the whole body moves when something happens; each `beat` plays it again. */
const MOVE: Partial<Record<Mood, { x?: number[]; y?: number[]; rotate?: number[]; scaleX?: number[]; scaleY?: number[] }>> = {
  hello: { rotate: [0, -7, 6, -3, 0] },
  yum: { y: [0, -9, 0], scaleY: [1, 1.06, 0.95, 1], scaleX: [1, 0.96, 1.04, 1] },
  no: { x: [0, -8, 8, -7, 7, 0], rotate: [0, -4, 4, -3, 3, 0] },
  shudder: { x: [0, -4, 4, -4, 4, -3, 3, 0], scaleX: [1, 0.92, 1], y: [0, 4, 0] },
  cheer: { y: [0, -20, 0, -12, 0], scaleY: [0.92, 1.08, 0.93, 1.04, 1] },
}

/**
 * One regular: a round body like the other customers, with a face that says
 * more and a prop that joins in. `fill` (0 to 1) is how much of the wish is
 * met: Pip's propeller spins faster with it.
 */
function Regular({ kind, id, size, mood, beat, fill, still = false }: { kind: Kind; id: number; size: number; mood: Mood; beat: number; fill: number; still?: boolean }) {
  const move = still ? undefined : MOVE[mood]
  const body = kind === 'plain'
    ? <Buddy i={id} size={size} mood={BUDDY_MOOD[mood]} gaze={{ x: 0, y: 1 }} still={still} />
    : <Face kind={kind} size={size} mood={mood} fill={fill} still={still} />
  return (
    <motion.div key={`${mood}${beat}`} style={{ transformOrigin: '50% 95%' }} initial={false} animate={move ?? { y: 0 }} transition={{ duration: mood === 'cheer' ? 0.8 : 0.42 }}>
      {body}
    </motion.div>
  )
}

function Face({ kind, size, mood, fill, still }: { kind: Exclude<Kind, 'plain'>; size: number; mood: Mood; fill: number; still: boolean }) {
  const [face, side, ink] = PALETTE[TONE[kind]]
  const ln = { fill: 'none', stroke: ink, strokeWidth: 4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const shut = mood === 'shudder', smile = mood === 'cheer' || mood === 'hello'
  const look = mood === 'yum' || mood === 'idle' ? 4 : mood === 'gone' ? 5 : 0
  const r = mood === 'yum' ? 12 : mood === 'worried' ? 11 : 10
  const spin = mood === 'cheer' ? 0.16 : 1.6 - fill * 1.25
  return (
    <svg viewBox="-6 -22 112 124" width={size} height={size * (124 / 112)} className="overflow-visible" aria-hidden="true">
      <ellipse cx="50" cy="96" rx="28" ry="5" fill="#000" opacity=".22" />

      {/* what goes behind the head */}
      {kind === 'rider' && <path d="M20 78 q30 16 60 0 l3 9 q-33 17 -66 0z" fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth="2" />}
      <circle cx="50" cy="56" r="39" fill={side} />
      <circle cx="50" cy="52" r="39" fill={face} />
      <ellipse cx="33" cy="31" rx="11" ry="6" fill="#fff" opacity=".45" transform="rotate(-28 33 31)" />

      {/* hats */}
      {kind === 'kid' && (
        <g>
          <path d="M17 31Q18 -1 50 -1Q82 -1 83 31Q50 20 17 31z" fill={PALETTE.sky[0]} />
          <path d="M43 -0.5Q50 -1.5 57 -0.5Q63 11 62 24Q50 21.5 38 24Q37 11 43 -0.5z" fill={PALETTE.sun[0]} />
          <path d="M17 31Q50 20 83 31" fill="none" stroke={PALETTE.sky[1]} strokeWidth="3.5" strokeLinecap="round" />
          <path d="M50 -1V-11" stroke={PALETTE.coral[1]} strokeWidth="3.5" strokeLinecap="round" />
          <motion.g style={{ transformOrigin: '50px -12px' }} animate={still ? undefined : { scaleX: [1, -1, 1] }} transition={{ duration: spin, repeat: Infinity, ease: 'linear' }}>
            <ellipse cx="35" cy="-12" rx="15" ry="4.5" fill={PALETTE.coral[0]} /><ellipse cx="65" cy="-12" rx="15" ry="4.5" fill={PALETTE.mint[0]} />
          </motion.g>
          <circle cx="50" cy="-12" r="4" fill={PALETTE.sun[0]} />
        </g>
      )}
      {kind === 'rider' && (
        <g>
          <path d="M15 29 Q15 1 52 1 Q87 2 86 29 Q50 19 15 29z" fill={PALETTE.violet[0]} />
          <path d="M14 30 Q50 18 87 30 Q99 33 95 38 Q55 25 14 30z" fill={PALETTE.violet[1]} />
          <circle cx="50" cy="13" r="6.5" fill={PALETTE.sun[0]} /><path d="M46.5 11h7v4.5h-7z" fill={PALETTE.sun[2]} />
        </g>
      )}
      {kind === 'fuss' && (
        <motion.g style={{ transformOrigin: '80px 24px' }} animate={mood === 'cheer' && !still ? { rotate: [0, 24, 24, 0], y: [0, -7, -7, 0] } : { rotate: 0, y: 0 }} transition={{ duration: 0.9, times: [0, 0.25, 0.65, 1] }}>
          <path d="M28 21V-13Q50 -19 72 -13V21z" fill="#4b3a86" /><path d="M28 10h44v8H28z" fill={PALETTE.pink[0]} />
          <path d="M14 23Q50 11 86 23Q50 31 14 23z" fill="#3a2c6e" />
        </motion.g>
      )}

      {/* cheeks and freckles */}
      {(smile || mood === 'yum') && <><ellipse cx="23" cy="64" rx="7" ry="4.5" fill="#ff6b8b" opacity=".5" /><ellipse cx="77" cy="64" rx="7" ry="4.5" fill="#ff6b8b" opacity=".5" /></>}
      {mood === 'no' && kind === 'kid' && <><circle cx="23" cy="68" r="9" fill="#ff6b8b" opacity=".45" /><circle cx="77" cy="68" r="9" fill="#ff6b8b" opacity=".45" /></>}
      {kind === 'kid' && [22, 28, 72, 78].map((x, k) => <circle key={x} cx={x} cy={k % 2 ? 61 : 58} r="1.5" fill={side} />)}

      {/* eyes */}
      {smile ? <path d="M27 50q8 -11 17 0M56 50q8 -11 17 0" {...ln} />
        : shut ? <path d="M28 43l14 6l-14 6M72 43l-14 6l14 6" {...ln} />
        : (
          <motion.g style={{ transformOrigin: '50px 48px' }} animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }} transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.7 }}>
            {[36, 64].map(x => (
              <g key={x}>
                <circle cx={x} cy="48" r={r} fill="#fff" /><circle cx={x} cy={48 + look} r={mood === 'yum' ? 7 : 5.5} fill={ink} />
                <circle cx={x + 2} cy={46 + look} r="2.2" fill="#fff" />{mood === 'yum' && <circle cx={x - 2.5} cy={50.5 + look} r="1.2" fill="#fff" />}
              </g>
            ))}
          </motion.g>
        )}
      {/* brows */}
      {mood === 'no' && <path d="M25 33l17 6M75 33l-17 6" {...ln} />}
      {(mood === 'worried' || mood === 'gone') && <path d="M25 37l15 -5M75 37l-15 -5" {...ln} />}
      {kind === 'fuss' && mood === 'idle' && <path d="M27 36q8 -4 16 0M57 31q8 -5 16 0" {...ln} />}

      {/* Mr Fuss's monocle, which pops out at a 5 */}
      {kind === 'fuss' && (
        <motion.g animate={shut && !still ? { y: [0, -14, 30], x: [0, 8, 14], rotate: [0, 40, 80] } : { y: 0, x: 0, rotate: 0 }} transition={{ duration: 0.45 }} style={{ transformOrigin: '64px 48px' }}>
          <circle cx="64" cy="48" r="14" fill="#fff" fillOpacity={shut ? 0.5 : 0.12} stroke={PALETTE.sun[1]} strokeWidth="3" />
          <path d="M77 53q9 12 5 25" fill="none" stroke={PALETTE.sun[1]} strokeWidth="1.8" />
        </motion.g>
      )}

      {/* mouths */}
      {mood === 'cheer' ? <><path d="M35 65h30q-2 17 -15 17t-15 -17z" fill={ink} /><path d="M41 77q9 -6 18 0q-3 5 -9 5t-9 -5z" fill="#ff6b8b" /></>
        : mood === 'yum' ? <><path d="M40 65h20q-1 11 -10 11t-10 -11z" fill={ink} />{kind === 'kid' && <path d="M46 65h8v4.5h-8z" fill="#fff" />}</>
        : mood === 'hello' ? <><path d="M38 65q12 12 24 0" {...ln} />{kind === 'kid' && <path d="M46 70h8v5h-8z" fill="#fff" />}</>
        : mood === 'no' ? <path d="M41 73q9 -8 18 0" {...ln} />
        : shut ? <path d="M36 72q4 -6 8 0t8 0t8 0t5 -2" {...ln} />
        : mood === 'worried' || mood === 'gone' ? <ellipse cx="50" cy="72" rx="5.5" ry="4.5" fill={ink} />
        : <path d="M43 69q7 5 14 0" {...ln} />}
      {kind === 'fuss' && (
        <>
          <path d={smile ? 'M50 62q-9 -6 -17 0q-8 3 -11 -5q0 15 14 13q9 -1 14 -6q5 5 14 6q14 2 14 -13q-3 8 -11 5q-8 -6 -17 0z' : 'M50 62q-8 -6 -16 0q-6 6 -13 5q5 9 15 5q9 -2 14 -7q5 5 14 7q10 4 15 -5q-7 1 -13 -5q-8 -6 -16 0z'} fill="#4b3a86" />
          <path d="M50 92l-15 -8v16zM50 92l15 -8v16z" fill={PALETTE.pink[0]} stroke={PALETTE.pink[1]} strokeWidth="2" strokeLinejoin="round" /><circle cx="50" cy="92" r="4" fill={PALETTE.pink[1]} />
        </>
      )}
    </svg>
  )
}

// ---------- one shift, shared by the three looks ----------

interface TrayCoin { v: number; id: number }
type Phase = 'serve' | 'paid' | 'gone'
type Event = { mood: Mood; say: string | null; beat: number }

function useShift(clock: boolean) {
  const [idx, setIdx] = useState(0)
  const [cust, setCust] = useState<Cust>(() => deal('kid', 0))
  const [tray, setTray] = useState<TrayCoin[]>([])
  const [phase, setPhase] = useState<Phase>('serve')
  const [patience, setPatience] = useState(1)
  const [event, setEvent] = useState<Event>({ mood: 'hello', say: null, beat: 0 })
  const [bounce, setBounce] = useState<{ v: number; n: number } | null>(null)
  const [combo, setCombo] = useState(0)
  const [tips, setTips] = useState(0)
  const [gain, setGain] = useState(0)
  const ids = useRef(0), timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => clearTimers, [])

  const given = tray.map(c => c.v), total = sum(given)
  const fire = (mood: Mood, say: string | null = null) => setEvent(e => ({ mood, say, beat: e.beat + 1 }))
  // A reaction fades back to watching the coins.
  useEffect(() => {
    if (phase !== 'serve' || event.mood === 'idle') return
    const t = window.setTimeout(() => setEvent(e => ({ ...e, mood: 'idle', say: null })), event.say ? 1700 : 700)
    return () => clearTimeout(t)
  }, [event.beat, event.mood, event.say, phase])

  const par = bestFor(cust.change, cust.wish) ?? []
  useEffect(() => {
    if (!clock || phase !== 'serve') return
    const step = 100 / (patienceMs('Easy', par.length) + (cust.wish ? 8000 : 0))
    const t = window.setInterval(() => setPatience(p => Math.max(0, p - step)), 100)
    return () => clearInterval(t)
  }, [clock, phase, cust.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (patience === 0 && phase === 'serve') walkOff() }, [patience]) // eslint-disable-line react-hooks/exhaustive-deps

  function call(kind: Kind) {
    clearTimers()
    setIdx(i => i + 1)
    setCust(c => deal(kind, c.id + 1, c.change))
    setTray([]); setPhase('serve'); setPatience(1); setBounce(null); setGain(0); fire('hello')
  }
  const nextUp = () => call(LINE_UP[(idx + 1) % LINE_UP.length])

  function walkOff() {
    setPhase('gone'); setCombo(0); fire('gone', 'I can’t wait any longer!'); sfx.huff(); buzz(80)
    later(nextUp, 2300)
  }
  function serve(coins: readonly number[]) {
    const full = cust.wish?.k === 'count' || coins.length === par.length
    const run = full ? combo + 1 : 0, won = full ? (cust.wish ? 15 : 10) * comboMult(run) : 5
    setCombo(run); setGain(won); setTips(t => t + won); setPhase('paid')
    fire('cheer', full ? pick(['Perfect!', 'Just right!', 'Yes, thank you!']) : `Thanks! ${par.length} coins would do it.`)
    sfx.kaching(); buzz(25)
    if (full) later(() => sfx.par(), 200)
    if (cust.kind === 'kid') snd.whirr()
    if (cust.kind === 'rider') snd.beep()
    later(nextUp, 2700)
  }

  function refuse(v: number) { setBounce(b => ({ v, n: (b?.n ?? 0) + 1 })); buzz(15) }
  function give(v: number) {
    if (phase !== 'serve') return
    const w = cust.wish
    if (w?.k === 'no' && v === w.coin) { refuse(v); snd.tink(); fire('shudder', `Ugh, a ${v}!`); return }
    if (w?.k === 'count' && given.length >= w.n) { refuse(v); snd.nuh(); fire('no', 'No room! Take one back.'); return }
    if (total + v > cust.change) { refuse(v); sfx.bump(); return }
    const now = [...given, v]
    setTray(t => [...t, { v, id: ++ids.current }])
    sfx.clink(); snd.slot(now.length - 1)
    if (total + v < cust.change) {
      if (w?.k === 'count' && now.length === w.n) { fire('no', `Full, but that’s only ${total + v}!`); snd.nuh() } else fire('yum')
      return
    }
    if (meets(w, now)) { serve(now); return }
    snd.nuh()
    fire('no', w?.k === 'count' ? `Only ${now.length}? I want ${w.n}!` : 'Where are my three 2s?')
  }
  function take(id: number) { if (phase === 'serve') { setTray(t => t.filter(c => c.id !== id)); sfx.tap() } }
  /** Prototype only: puts a right answer in, coin by coin. */
  function solve() {
    if (phase !== 'serve' || !par.length) return
    setTray(par.slice(0, -1).map(v => ({ v, id: ++ids.current })))
    later(() => { setTray(par.map(v => ({ v, id: ++ids.current }))); serve(par) }, 500)
  }

  const w = cust.wish
  const fill = phase === 'paid' ? 1 : w?.k === 'count' ? Math.min(1, given.length / w.n) : w?.k === 'have' ? Math.min(1, count(given, w.coin) / w.n) : total / cust.change
  const mood: Mood = phase === 'paid' ? 'cheer' : phase === 'gone' ? 'gone' : event.mood === 'idle' && patience < 0.25 ? 'worried' : event.mood
  return { cust, tray, given, total, phase, patience, event, mood, bounce, combo, tips, gain, fill, par, call, give, take, solve, walkOff, clock, low: () => setPatience(0.24) }
}
type Shift = ReturnType<typeof useShift>

// ---------- shared pieces ----------

/** How each regular leaves: Pip flies off, Bea rides the bus, Mr Fuss strolls, a cross one trudges. */
function Walker({ s, children }: { s: Shift; children: ReactNode }) {
  const { phase, cust } = s
  const out = phase === 'gone' ? { x: [0, 0, -210], y: [0, 10, 14], opacity: [1, 1, 0], transition: { duration: 1.9, times: [0, 0.45, 1] } }
    : cust.kind === 'kid' ? { y: [0, 0, -40, -330], x: [0, 0, 14, -30], rotate: [0, 0, 8, -10], opacity: [1, 1, 1, 0], transition: { duration: 2.1, times: [0, 0.4, 0.6, 1] } }
    : { x: [0, 0, -230], opacity: [1, 1, 0], transition: { duration: 2.1, times: [0, 0.6, 1] } }
  return (
    <motion.div key={cust.id} className="relative" initial={{ x: 200, opacity: 0 }}
      animate={phase === 'serve' ? { x: 0, y: [0, -16, 0, -9, 0], opacity: 1, transition: { x: { type: 'spring', stiffness: 170, damping: 20 }, y: { duration: 0.7 }, opacity: { duration: 0.2 } } } : out}>
      {children}
      <AnimatePresence>
        {s.gain > 0 && (
          <motion.span key="tip" className="num pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 rounded-full bg-sun px-3 py-0.5 font-display text-xl font-bold text-deep shadow-[0_3px_0_#d99a00]"
            initial={{ y: 10, opacity: 0, scale: 0.5 }} animate={{ y: -30, opacity: [0, 1, 1, 0], scale: 1 }} transition={{ duration: 1.3 }}>+{s.gain}</motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** Bea's bus rolls by behind the counter as she's served. */
function Bus() {
  return (
    <motion.svg viewBox="0 0 150 74" className="pointer-events-none absolute bottom-3 left-0 z-10 w-40" initial={{ x: 420 }} animate={{ x: [420, 40, 40, -200] }} transition={{ duration: 2.3, times: [0, 0.42, 0.6, 1], ease: 'easeInOut' }} aria-hidden="true">
      <rect x="4" y="8" width="142" height="52" rx="12" fill={PALETTE.sun[1]} /><rect x="4" y="4" width="142" height="52" rx="12" fill={PALETTE.sun[0]} />
      {[14, 46, 78].map(x => <rect key={x} x={x + 6} y="13" width="25" height="18" rx="5" fill={PALETTE.sky[0]} />)}
      <rect x="117" y="13" width="20" height="36" rx="4" fill={PALETTE.coral[0]} />
      {[36, 104].map(x => <g key={x}><circle cx={x} cy="59" r="11" fill="#2a1f5c" /><circle cx={x} cy="59" r="4.5" fill="#fff" /></g>)}
    </motion.svg>
  )
}

/** The shop behind them: awning, wall and wooden counter top. */
function Scene({ s, children, height, top }: { s: Shift; children: ReactNode; height: number; top?: ReactNode }) {
  return (
    <div className="relative overflow-hidden rounded-3xl" style={{ background: 'light-dark(#fff3e0, #3a2a1c)', height }}>
      <div className="absolute inset-x-0 top-0 h-4" style={{ background: `repeating-linear-gradient(90deg, ${PALETTE.coral[0]} 0 22px, #fff 22px 44px)` }} />
      <div className="absolute inset-x-0 top-4 h-2" style={{ background: `radial-gradient(circle at 11px -2px, ${PALETTE.coral[0]} 9px, transparent 10px) 0 0 / 44px 8px repeat-x` }} />
      {top}
      {s.phase === 'paid' && s.cust.kind === 'rider' && <Bus key={s.cust.id} />}
      {children}
      <div className="absolute inset-x-0 bottom-0 h-4" style={{ background: 'light-dark(#d9a066, #6b4a2b)', boxShadow: 'inset 0 3px 0 light-dark(#e8b880, #7d5a37)' }} />
    </div>
  )
}

function Bill({ c }: { c: Cust }) {
  return (
    <motion.div key={c.id} className="rounded-2xl bg-card px-3 py-1.5 text-center shadow-[0_4px_0_var(--color-side)]" initial={{ scale: 0.4, opacity: 0, rotate: -8 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18, delay: 0.3 }}>
      <div className="text-xs font-extrabold text-muted">Bill <span className="num text-ink">{c.bill}</span>, pays <span className="num text-ink">{c.paid}</span></div>
      <div className="num font-display text-2xl font-bold leading-tight text-ink">Change {c.change}</div>
    </motion.div>
  )
}

/** What they say when a coin pleases or upsets them. */
function Speech({ s, className = '' }: { s: Shift; className?: string }) {
  return (
    <AnimatePresence>
      {s.event.say && (
        <motion.div key={s.event.beat} className={`absolute z-20 rounded-2xl bg-white px-3 py-1.5 font-display text-base font-bold text-deep shadow-[0_3px_0_#00000022] ${className}`}
          initial={{ scale: 0.4, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.7, opacity: 0 }} transition={{ type: 'spring', stiffness: 560, damping: 20 }} aria-live="polite">{s.event.say}</motion.div>
      )}
    </AnimatePresence>
  )
}

/** A hole that a coin drops into. `want` is the coin it's waiting for, when only one will do. */
function Slot({ coin, want, onTake, size = 40, hot }: { coin?: TrayCoin; want?: number; onTake: (id: number) => void; size?: number; hot?: boolean }) {
  return (
    <span className="relative grid shrink-0 place-items-center rounded-full" style={{ width: size + 6, height: size + 6, background: '#00000026', boxShadow: `inset 0 3px 0 #00000026${hot ? ', 0 0 0 3px #ffffffb0' : ''}` }}>
      {!coin && want ? <span className="opacity-35"><CoinFace v={want} size={size - 6} /></span> : null}
      <AnimatePresence>
        {coin && (
          <motion.button key={coin.id} type="button" aria-label={`Take back the ${coin.v}`} onClick={() => onTake(coin.id)} className="absolute"
            initial={{ y: 90, scale: 0.6, rotate: -160, opacity: 0 }} animate={{ y: 0, scale: 1, rotate: 0, opacity: 1 }} exit={{ y: 60, scale: 0.4, opacity: 0, transition: { duration: 0.16 } }} transition={{ type: 'spring', stiffness: 480, damping: 21 }}>
            <CoinFace v={coin.v} size={size} />
          </motion.button>
        )}
      </AnimatePresence>
    </span>
  )
}

/** The coins given so far, in the holes the wish asks for: N holes for Pip, three 2-holes first for Bea, a plain row for the rest. */
function Holes({ s, size = 40 }: { s: Shift; size?: number }) {
  const { tray, cust: { wish: w }, take } = s
  if (w?.k === 'count') return <div className="flex flex-wrap justify-center gap-1.5">{Array.from({ length: w.n }, (_, k) => <Slot key={k} coin={tray[k]} onTake={take} size={size} hot={k === tray.length && s.phase === 'serve'} />)}</div>
  const mine = w?.k === 'have' ? tray.filter(c => c.v === w.coin).slice(0, w.n) : []
  const rest = tray.filter(c => !mine.includes(c))
  return (
    <div className="flex min-h-[46px] flex-wrap items-center justify-center gap-1.5">
      {w?.k === 'have' && Array.from({ length: w.n }, (_, k) => <Slot key={`w${k}`} coin={mine[k]} want={w.coin} onTake={take} size={size} />)}
      {w?.k === 'have' && rest.length > 0 && <span className="h-8 w-0.5 rounded-full bg-black/20" />}
      {rest.map(c => <Slot key={c.id} coin={c} onTake={take} size={size} />)}
      {w?.k !== 'have' && rest.length === 0 && <span className="text-sm font-extrabold opacity-70">Tap coins below</span>}
    </div>
  )
}

/** The coin drawer; Mr Fuss's coin is greyed out with a line through it. */
function Coins({ s }: { s: Shift }) {
  const no = s.cust.wish?.k === 'no' ? s.cust.wish.coin : 0
  return (
    <div className="relative">
      <Drawer coins={COINS} moon={false} onTap={s.give} disabled={s.phase !== 'serve'} bounce={no && s.bounce?.v === no ? null : s.bounce} />
      {no > 0 && <p className="mt-1.5 text-center text-xs font-extrabold text-muted">No <span className="line-through">{no}</span>s for {NAME[s.cust.kind]} today</p>}
    </div>
  )
}

/** After serving: the usual answer crossed out beside the one that worked. */
function Reveal({ s }: { s: Shift }) {
  const usual = greedy(COINS, s.cust.change), wished = !!s.cust.wish
  const show = s.phase !== 'serve'
  const [face, side] = PALETTE[s.phase === 'gone' ? 'coral' : 'mint']
  return (
    <div className="mt-2 min-h-[74px]">
      <AnimatePresence mode="popLayout">
        {show ? (
          <motion.div key="r" className="relative rounded-3xl px-3 py-2 text-deep" style={{ background: face, boxShadow: `0 4px 0 ${side}` }} initial={{ scale: 0.6, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 18 }}>
            {s.phase === 'paid' && <span className="absolute left-1/2 top-1/2"><Burst color={PALETTE.sun[0]} r={70} n={12} /></span>}
            <div className="text-center font-display text-lg font-bold">{s.phase === 'gone' ? 'Walked off!' : wished ? `Just how ${NAME[s.cust.kind]} likes it!` : 'Fewest coins!'}</div>
            <div className="flex flex-wrap justify-center gap-x-4 text-sm font-extrabold">
              {wished && <span className="line-through opacity-65">Usual: {wayText(usual)}</span>}
              <span>{s.phase === 'gone' ? 'One way: ' : 'You: '}{wayText(s.phase === 'gone' ? s.par : [...s.given].sort((a, b) => b - a))}</span>
            </div>
          </motion.div>
        ) : (
          <motion.p key={`a${s.cust.id}`} className="pt-1 text-center font-display text-xl font-bold text-ink" initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>{askText(s.cust)}
            <span className="num block text-base font-extrabold text-muted">{s.total} of {s.cust.change} · {s.given.length} coin{s.given.length === 1 ? '' : 's'}</span></motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}

function Patience({ s, size, children }: { s: Shift; size: number; children: ReactNode }) {
  return s.clock ? <Ring value={s.phase === 'gone' ? 0 : s.patience} size={size} stroke={9} color={patienceColor(s.patience)} track="#0000001a">{children}</Ring> : <div className="grid place-items-center" style={{ width: size, height: size }}>{children}</div>
}

// ---------- look 1: Pockets ----------

/** The customer fills the counter, and the coins land in what they hold: Pip's pocket, Bea's ticket machine, Mr Fuss's silver tray. */
function Pockets({ s }: { s: Shift }) {
  const { cust } = s
  const held: Record<Kind, { bg: string; edge: string; ink: string; label: string }> = {
    kid: { bg: '#5b8def', edge: '#3b66bd', ink: '#ffffff', label: 'My pocket' },
    rider: { bg: PALETTE.lime[0], edge: PALETTE.lime[1], ink: PALETTE.lime[2], label: 'Bus tickets take 2s' },
    fuss: { bg: '#dfe3ee', edge: '#a9b1c6', ink: '#33305a', label: 'No 5s on my tray' },
    plain: { bg: PALETTE.sun[0], edge: PALETTE.sun[1], ink: PALETTE.sun[2], label: 'Change, please' },
  }
  const h = held[cust.kind]
  return (
    <>
      <Scene s={s} height={336} top={<div className="absolute right-2 top-8 z-10"><Bill c={cust} /></div>}>
        {s.clock && (
          <div className="absolute inset-x-3 top-[30px] h-2 max-w-[48%] overflow-hidden rounded-full bg-black/10" role="presentation">
            <div className="h-full rounded-full transition-[width] duration-100" style={{ width: `${(s.phase === 'gone' ? 0 : s.patience) * 100}%`, background: patienceColor(s.patience) }} />
          </div>
        )}
        <div className="absolute inset-x-0 bottom-3 flex justify-center">
          <Walker s={s}>
            <div className="relative flex w-[300px] flex-col items-center">
              <div className="relative z-0 -mb-9"><Regular kind={cust.kind} id={cust.id} size={176} mood={s.mood} beat={s.event.beat} fill={s.fill} /></div>
              <Speech s={s} className="-top-1 left-0 max-w-[60%]" />
              <motion.div className="relative z-10 w-full rounded-[26px] px-3 pb-3 pt-1.5 text-center" animate={s.event.mood === 'no' ? { x: [0, -7, 7, -4, 0] } : { x: 0 }} transition={{ duration: 0.35 }}
                style={{ background: h.bg, color: h.ink, boxShadow: `0 5px 0 ${h.edge}`, outline: cust.kind === 'kid' ? '2px dashed #ffffff90' : undefined, outlineOffset: -7 }}>
                <div className="mb-1 text-xs font-extrabold tracking-wide">{h.label}</div>
                <Holes s={s} size={cust.wish?.k === 'count' && cust.wish.n > 5 ? 34 : 38} />
              </motion.div>
            </div>
          </Walker>
        </div>
      </Scene>
      <Reveal s={s} />
      <Coins s={s} />
    </>
  )
}

// ---------- look 2: Bubble ----------

/** The wish as a picture: N empty coins, three 2s, or a crossed-out 5. */
function WishPic({ w }: { w: Wish }) {
  if (!w) return <span className="font-display text-base font-bold">Fewest coins, please!</span>
  if (w.k === 'count') return <span className="flex items-center gap-1"><span className="num font-display text-3xl font-bold">{w.n}</span><span className="flex flex-wrap gap-0.5">{Array.from({ length: w.n }, (_, k) => <span key={k} className="size-4 rounded-full border-[2.5px] border-[#4a2c00]" />)}</span></span>
  if (w.k === 'have') return <span className="flex gap-1">{Array.from({ length: w.n }, (_, k) => <CoinFace key={k} v={w.coin} size={32} />)}</span>
  return <span className="relative inline-grid place-items-center"><CoinFace v={w.coin} size={40} /><span className="absolute h-1.5 w-14 -rotate-45 rounded-full bg-coral" /></span>
}

/** Today's counter: the regular in their patience ring, their wish in a picture bubble, the tray below. */
function Bubble({ s }: { s: Shift }) {
  const { cust } = s
  return (
    <>
      <Scene s={s} height={222}>
        <div className="absolute inset-x-0 bottom-3 flex items-end justify-center gap-2 px-3">
          <Walker s={s}><Patience s={s} size={138}><div className="-mt-1"><Regular kind={cust.kind} id={cust.id} size={100} mood={s.mood} beat={s.event.beat} fill={s.fill} /></div></Patience></Walker>
          <div className="flex w-[150px] flex-col items-center gap-2 pb-2">
            <motion.div key={cust.id} className="relative w-full rounded-3xl bg-white px-3 py-2 text-deep shadow-[0_4px_0_#00000022]" initial={{ scale: 0, x: -30 }} animate={{ scale: 1, x: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18, delay: 0.45 }}>
              <span className="absolute -left-2 bottom-4 size-5 rotate-45 rounded-sm bg-white" />
              <span className="relative grid min-h-[42px] place-items-center text-center">{s.event.say ? <motion.span key={s.event.beat} className="font-display text-base font-bold leading-tight" initial={{ scale: 0.6 }} animate={{ scale: 1 }}>{s.event.say}</motion.span> : <WishPic w={cust.wish} />}</span>
            </motion.div>
            <Bill c={cust} />
          </div>
        </div>
      </Scene>
      <Reveal s={s} />
      <div className="mb-3 rounded-3xl bg-card px-3 py-3 text-ink shadow-[0_5px_0_var(--color-side)]"><Holes s={s} /></div>
      <Coins s={s} />
    </>
  )
}

// ---------- look 3: Slip ----------

function Line({ done, children }: { done: boolean; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b-2 border-dashed border-black/10 py-1.5 last:border-0">
      <span className="relative grid size-6 shrink-0 place-items-center rounded-md border-[2.5px] border-[#8a7a5c]">
        {done && <motion.span className="absolute text-mint-d" initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1.35, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}><Icon name="check" size={22} weight={4} /></motion.span>}
      </span>
      <span className="font-display text-base font-bold leading-tight">{children}</span>
    </div>
  )
}

/** The wish as a paper slip on the counter: one line for the total, one for the wish, and each ticks itself. */
function Slip({ s }: { s: Shift }) {
  const { cust, given, total } = s, w = cust.wish
  const wishDone = !!w && given.length > 0 && meets(w, given) && (w.k !== 'no' || total === cust.change)
  return (
    <>
      <Scene s={s} height={236}>
        <div className="absolute inset-x-0 bottom-3 flex items-end justify-center gap-3 px-3">
          <Walker s={s}><Patience s={s} size={122}><Regular kind={cust.kind} id={cust.id} size={88} mood={s.mood} beat={s.event.beat} fill={s.fill} /></Patience><Speech s={s} className="-top-3 left-0 w-max max-w-[210px]" /></Walker>
          <motion.div key={cust.id} className="relative mb-3 w-[162px] rounded-lg bg-[#fffdf4] px-3 pb-2 pt-4 text-deep shadow-[0_5px_0_#00000026]" initial={{ y: -150, rotate: 9 }} animate={{ y: 0, rotate: -2 }} transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.4 }}>
            <span className="absolute -top-2 left-1/2 h-4 w-12 -translate-x-1/2 rounded-md bg-sky" />
            <div className="num text-xs font-extrabold opacity-70">Bill {cust.bill}, pays {cust.paid}</div>
            <Line done={total === cust.change}>Change <span className="num">{cust.change}</span></Line>
            <Line done={w ? wishDone : s.phase === 'paid'}>{!w ? 'Fewest coins' : w.k === 'count' ? <>Exactly {w.n} coins</> : w.k === 'have' ? <>Three 2s in it</> : <>No 5s</>}</Line>
            {s.phase === 'paid' && <motion.span className="absolute inset-x-3 top-1/2 rounded-lg border-4 border-coral text-center font-display text-2xl font-bold text-[#d64545]" initial={{ scale: 2.6, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -14, opacity: 0.95 }} transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.25 }}>SERVED</motion.span>}
          </motion.div>
        </div>
      </Scene>
      <Reveal s={s} />
      <div className="mb-3 rounded-3xl bg-card px-3 py-3 text-ink shadow-[0_5px_0_var(--color-side)]"><Holes s={s} /></div>
      <Coins s={s} />
    </>
  )
}

// ---------- the page ----------

type Look = 'pockets' | 'bubble' | 'slip'
const NOTE: Record<Look, string> = {
  pockets: 'The customer fills the counter, and coins land in what they’re holding.',
  bubble: 'Today’s counter, with the wish as a picture in a speech bubble.',
  slip: 'The wish is a paper slip that ticks itself off as you go.',
}
const MOODS: readonly Mood[] = ['hello', 'idle', 'yum', 'no', 'shudder', 'cheer', 'worried']

export default function ShopWishesProto() {
  const [look, setLook] = useState<Look>('pockets')
  const [clock, setClock] = useState<'on' | 'off'>('on')
  const [faces, setFaces] = useState(false)
  const s = useShift(clock === 'on')
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Customers with wishes" sub="Shopkeeper prototype. Nothing is saved." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={setLook} options={[{ v: 'pockets', label: 'Pockets' }, { v: 'bubble', label: 'Bubble' }, { v: 'slip', label: 'Slip' }]} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{NOTE[look]}</p>

      <div className="mb-2 flex min-h-[40px] items-center justify-between">
        {s.combo > 0
          ? <motion.span key={s.combo} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="flex items-center gap-1 rounded-full bg-orange px-3 py-1.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d6702e]"><Icon name="flame" size={16} />{s.combo} in a row{comboMult(s.combo) > 1 ? ` · ×${comboMult(s.combo)}` : ''}</motion.span>
          : <span />}
        <Pill icon="coins" color="#d99a00"><span className="num">{s.tips}</span></Pill>
      </div>

      {look === 'pockets' ? <Pockets s={s} /> : look === 'bubble' ? <Bubble s={s} /> : <Slip s={s} />}

      <Card className="mt-6">
        <div className="mb-2 font-display text-base font-bold">Try things (prototype only)</div>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Btn tone="orange" onClick={() => s.call('kid')}>Call Pip</Btn>
          <Btn tone="sky" onClick={() => s.call('rider')}>Call Bea</Btn>
          <Btn tone="lilac" onClick={() => s.call('fuss')}>Call Mr Fuss</Btn>
          <Btn tone="sun" onClick={() => s.call('plain')}>No wish</Btn>
          <Btn tone="mint" onClick={s.solve}>Serve it right</Btn>
          <Btn tone="coral" onClick={() => { if (s.phase === 'serve') s.walkOff() }}>Walk off</Btn>
          <Btn tone="white" onClick={s.low} disabled={clock === 'off'}>Patience low</Btn>
          <Btn tone="white" onClick={() => setClock(c => (c === 'on' ? 'off' : 'on'))}>Clock is {clock}</Btn>
        </div>
        <Btn tone="white" className="mt-2 w-full text-sm" onClick={() => setFaces(f => !f)}>{faces ? 'Hide the faces' : 'Show every face'}</Btn>
        {faces && (
          <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4">
            {(['kid', 'rider', 'fuss'] as const).flatMap(k => MOODS.map(m => (
              <div key={k + m} className="text-center text-[11px] font-extrabold text-muted"><div className="grid place-items-center pt-2"><Regular kind={k} id={0} size={62} mood={m} beat={0} fill={0.5} /></div>{m}</div>
            )))}
          </div>
        )}
      </Card>
    </div>
  )
}
