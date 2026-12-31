import { useRef, type RefObject } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { BuddyFace } from './buddies/Buddy'
import type { Face } from './buddies/faces'
import type { Frac } from '../lib/target'
import { lumpText, needleAt, type Choice, type Lump, type TargetHand } from '../lib/targetHand'

/**
 * Make 24's flat pieces: the lumps on their board, Pi's scale, and the ways
 * two numbers can go together. The page plays on these where the 3D table
 * (targetShow.ts) can't be shown or isn't there yet, and How to play always does.
 */

/** The four flavours, by place on the board. */
export const TINTS = ['#8fd3ff', '#ff9fc0', '#ffd873', '#93e0b6'] as const
const GOLD = [1, 203 / 255, 125 / 255] as const
/** The colour of dough with these numbers in it, red, green and blue from 0 to 1. One number keeps its flavour; the more that's kneaded in, the more golden, so nothing goes grey. */
export function golden(from: readonly number[], colours: readonly (readonly [number, number, number])[]): [number, number, number] {
  const n = from.length, k = [0, 0, 0.6, 0.76, 0.92][n], at = (i: 0 | 1 | 2) => (colours.reduce((s, c) => s + c[i], 0) / n) * (1 - k) + GOLD[i] * k
  return [at(0), at(1), at(2)]
}
const hex = (s: string) => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255) as [number, number, number]
const css = (from: readonly number[]) => `rgb(${golden(from, from.map(k => hex(TINTS[k]))).map(x => Math.round(x * 255)).join(' ')})`

/** A number as big as fits, a fraction as one over the other. */
function Num({ v, size }: { v: Frac; size: number }) {
  const top = lumpText([v[0], 1]), long = Math.max(top.length, v[1] === 1 ? 0 : String(v[1]).length)
  if (v[1] === 1) return <span style={{ fontSize: `${size * Math.min(0.5, 1.25 / long)}rem` }}>{top}</span>
  return <span className="grid justify-items-center leading-none" style={{ fontSize: `${size * Math.min(0.33, 0.95 / long)}rem` }}><span className="border-b-4 border-deep px-1 pb-0.5">{top}</span><span className="pt-1">{v[1]}</span></span>
}
const ball = (from: readonly number[], size: number) => ({ width: `${size}rem`, height: `${size}rem`, background: css(from), boxShadow: 'inset 0 -0.4rem 0 rgb(42 31 92 / .13), 0 4px 0 rgb(42 31 92 / .16)' })

/** Pi's scale: a pan, and a needle that points straight up at 24. */
function Scale({ value, from, still, gone }: { value: Frac | null; from: readonly number[]; still: boolean; /** It has jumped off again: 24! */ gone: boolean }) {
  const turn = needleAt(value ?? [0, 1])
  return (
    <div className="relative grid h-full w-32 place-items-center" aria-hidden>
      <svg viewBox="0 0 120 88" className="h-full w-full overflow-visible">
        <rect x="20" y="80" width="80" height="8" rx="4" fill="#d65a8a" />
        <circle cx="60" cy="46" r="38" fill="#ff8fb8" /><circle cx="60" cy="46" r="31" fill="#fff" />
        <text x="60" y="30" textAnchor="middle" className="num" fontSize="13" fontWeight="700" fill="#2a1f5c">24</text>
        <motion.g initial={false} animate={{ rotate: turn }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 70, damping: 7 }}>
          {/* It turns around the middle of what's in here, so this keeps that at the middle of the dial. */}
          <circle cx="60" cy="46" r="31" fill="none" />
          <path d="M57 48 L60 34 L63 48 Z" fill="#7b61ff" /><circle cx="60" cy="46" r="5" fill="#7b61ff" />
        </motion.g>
      </svg>
      <AnimatePresence>
        {value && !gone && <motion.span key="on" className="num absolute left-full top-1/2 -ml-1 -mt-9 grid place-items-center rounded-full font-bold text-deep" style={ball(from, 4.5)}
          initial={still ? false : { y: 90, scale: 0.6 }} animate={{ y: 0, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}><Num v={value} size={4.5} /></motion.span>}
      </AnimatePresence>
    </div>
  )
}

const SPOT = [[25, 27], [75, 27], [25, 75], [75, 75]] as const
/** The whole table, flat. Without `onDrop` nothing can be carried. The buttons are for fingers; keys and screen readers have their own in TargetTable.tsx. */
export function FlatTable({ hand, feel, still, unit = 5, onTap, onDrop, aim }: {
  hand: TargetHand; feel: Face; still: boolean; /** A single number, in rem. */ unit?: number
  onTap: (id: number) => void; onDrop?: (id: number, on: number | null) => void; aim?: (id: number) => (el: HTMLElement | null) => void
}) {
  const box = useRef<HTMLDivElement>(null), els = useRef(new Map<number, HTMLElement>()), dragged = useRef(false), { ask, last, proved } = hand
  const won = feel === 'party' && last
  const under = (id: number, x: number, y: number) => {
    let best: number | null = null, near = 1e9
    for (const [k, el] of els.current) { if (k === id) continue; const r = el.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if (d < r.width * 1.05 && d < near) { near = d; best = k } }
    return best
  }
  return (
    <div className="flex h-full flex-col rounded-[28px] bg-soft p-2">
      <div className="flex h-20 shrink-0 items-center gap-2 pl-2"><BuddyFace who="pi" feel={feel} size={72} /><Scale value={proved ?? last?.value ?? null} gone={!!won} from={last?.from ?? [0, 1, 2, 3]} still={still} /></div>
      <div ref={box} className="relative min-h-0 flex-1">
        {won && <Rang l={won} still={still} />}
        <AnimatePresence>
          {(last || proved ? [] : hand.lumps).map(l => <Ball key={l.id} l={l} hand={hand} unit={unit} still={still} box={box} carry={!!onDrop}
            ref={el => { if (el) els.current.set(l.id, el); else els.current.delete(l.id); aim?.(l.id)(el) }} z={ask?.a === l ? 4 : undefined}
            onStart={() => { dragged.current = true }} onEnd={(x, y) => { onDrop?.(l.id, under(l.id, x, y)); window.setTimeout(() => { dragged.current = false }, 0) }}
            onTap={() => { if (!dragged.current) onTap(l.id) }} />)}
        </AnimatePresence>
      </div>
    </div>
  )
}
/** 24! It jumps down off the scale and dances to the bell, which strikes every 0.41 s, in front of turning rays. */
function Rang({ l, still }: { l: Lump; still: boolean }) {
  const s = 8, beat = { duration: 0.41 * 3, times: [0, 1 / 6, 1 / 3, 1 / 2, 2 / 3, 5 / 6, 1], ease: 'easeInOut' as const }
  return (
    <div className="absolute inset-0 grid place-items-center overflow-hidden rounded-3xl" aria-hidden>
      <motion.div className="absolute size-[60rem] rounded-full" style={{ background: 'repeating-conic-gradient(rgb(255 200 61 / .55) 0 12deg, transparent 12deg 30deg)', maskImage: 'radial-gradient(circle, #000 0, transparent 32%)' }}
        initial={still ? false : { scale: 0 }} animate={still ? { scale: 1 } : { scale: 1, rotate: 60 }} transition={{ scale: { duration: 0.35, ease: 'easeOut' }, rotate: { duration: 8, ease: 'linear' } }} />
      <motion.span className="num relative grid place-items-center rounded-full font-bold text-deep" style={{ ...ball(l.from, s), background: '#ffc93a' }}
        initial={still ? false : { scale: 0.4, y: -90 }} animate={still ? {} : { scale: 1, y: [-90, -40, 0, -26, 0, -12, 0], scaleY: [1, 1.12, 0.8, 1.08, 0.88, 1.03, 1], rotate: [0, -9, 0, 8, 0, -4, 0] }} transition={{ ...beat, scale: { duration: 0.2 } }}><Num v={l.value} size={s} /></motion.span>
    </div>
  )
}
function Ball({ l, hand, unit, still, box, carry, ref, z, onStart, onEnd, onTap }: {
  l: Lump; hand: TargetHand; unit: number; still: boolean; box: RefObject<HTMLDivElement | null>; carry: boolean; ref: (el: HTMLButtonElement | null) => void; z?: number
  onStart: () => void; onEnd: (x: number, y: number) => void; onTap: () => void
}) {
  const { ask, picked, focus } = hand, s = unit * Math.cbrt(l.from.length), on = ask?.a === l ? ask.b : null, to = SPOT[on?.slot ?? l.slot], left = to[0] + (on ? (SPOT[l.slot][0] < to[0] ? -1 : 1) * 15 : 0), up = picked === l.id
  return (
    <motion.button ref={ref} type="button" tabIndex={-1} aria-hidden drag={carry} dragSnapToOrigin dragElastic={0.6} dragConstraints={box} whileDrag={{ scale: 1.08, zIndex: 5 }}
      onDragStart={onStart} onDragEnd={(_, i) => { onEnd(i.point.x - window.scrollX, i.point.y - window.scrollY) }} onClick={onTap}
      initial={still ? false : { scale: 0.4 }} animate={{ scale: up ? 1.08 : 1, left: `${left}%`, top: `${to[1]}%` }} exit={{ scale: 0, opacity: 0, transition: { duration: still ? 0 : 0.1 } }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 17 }}
      className="num absolute grid touch-none place-items-center rounded-full font-bold text-deep"
      style={{ ...ball(l.from, s), marginLeft: `${-s / 2}rem`, marginTop: `${-s / 2}rem`, zIndex: z, outline: up || focus === l.id ? '4px solid var(--color-violet)' : undefined, outlineOffset: 2 }}>
      <Num v={l.value} size={s} />
    </motion.button>
  )
}

/** The ways two numbers can go together, without the answers: working those out is the game. */
export function Ways({ choices, onPick, aim, small }: { choices: readonly Choice[]; onPick: (c: Choice) => void; aim?: (c: Choice) => (el: HTMLElement | null) => void; small?: boolean }) {
  return (
    <div role="group" aria-label="How do they go together?" className={`grid gap-2 ${choices.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {choices.map(c => <motion.button key={c.label} ref={aim?.(c)} type="button" whileTap={{ y: 4 }} onClick={() => { onPick(c) }}
        className={`num whitespace-nowrap rounded-2xl bg-lilac px-1 font-bold text-deep shadow-[0_4px_0_#9a85e6] ${small ? 'h-11' : 'h-12'} ${c.label.length > 11 ? 'text-sm' : 'text-xl'}`}>{c.label}</motion.button>)}
    </div>
  )
}
/** What's been joined so far. */
export const Past = ({ lines }: { lines: readonly string[] }) => (
  <div className="flex flex-wrap content-start justify-center gap-2">{lines.map((s, i) => <span key={i} className="num rounded-xl bg-soft px-3 py-1.5 text-lg font-bold text-body">{s}</span>)}</div>
)
