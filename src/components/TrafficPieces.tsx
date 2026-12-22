import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import type { Aim } from './HowTo'
import { EXIT_ROW, N, RUSH_START, RUSH_TOP, type Car } from '../lib/traffic'

/**
 * Traffic's pieces: a car or truck in the app's candy style, and the lot they
 * stand in (a 6 × 6 board with a gap in the right wall where your row
 * leaves, or a marked bay and no gap in Park it). The page and the How to play
 * sheet both draw with them.
 */

const TONES: Tone[] = ['sun', 'sky', 'mint', 'lilac', 'pink', 'lime', 'orange']
/** Your car is always coral; trucks are violet, sky or mint; cars take the rest of the palette in turn. */
export const toneOf = (i: number, c: Car): Tone => (i === 0 ? 'coral' : c.len === 3 ? (['violet', 'sky', 'mint'] as Tone[])[i % 3] : TONES[i % TONES.length])

/** One car or truck: face, darker side, windscreen at the front and a rear window; a truck gets a cab line instead. Yours says YOU. */
export function CarBody({ c, tone, you }: { c: Car; tone: Tone; you: boolean }) {
  const [face, side] = PALETTE[tone]
  const h = c.dir === 'h'
  const glass = 'rgb(255 255 255 / .55)'
  return (
    <div className="relative size-full rounded-xl" style={{ background: face, boxShadow: `inset 0 -4px 0 ${side}` }}>
      <div className="absolute rounded-md" style={h ? { right: '14%', top: '18%', bottom: '24%', width: c.len === 3 ? '9%' : '14%', background: glass } : { bottom: '14%', left: '18%', right: '18%', height: c.len === 3 ? '9%' : '14%', background: glass }} />
      {c.len === 2 && <div className="absolute rounded-md" style={h ? { left: '14%', top: '22%', bottom: '28%', width: '10%', background: glass } : { top: '14%', left: '22%', right: '22%', height: '10%', background: glass }} />}
      {c.len === 3 && <div className="absolute" style={h ? { right: '32%', top: '10%', bottom: '14%', width: 3, background: side, opacity: 0.6 } : { bottom: '32%', left: '10%', right: '10%', height: 3, background: side, opacity: 0.6 }} />}
      {you && <div className="absolute inset-0 grid place-items-center"><span className="font-display text-xs font-bold" style={{ color: PALETTE.coral[2] }}>YOU</span></div>}
    </div>
  )
}

/** A ring round a car: `first` on your road, `second` in the way of one that is, `hint` the car to move next. */
export type Glow = 'first' | 'second' | 'hint' | null
const GLOW: Record<Exclude<Glow, null>, string> = { first: '#ffa76b', second: '#c9b8ff', hint: '#22c493' }

export type CarTarget = `c${number}`

/** Park it's bay: its place on your car's lane, and whether your car has stopped in it. */
export interface Bay { at: number; parked: boolean }
/** The car another one just knocked into, and which way it was pushed; `n` counts knocks, so two in a row both show. */
export interface Knock { car: number; x: number; y: number; n: number }

/**
 * The bay, painted on the ground so other cars drive over it: the two cells
 * your car has to fill, marked P, on a round plate that turns slowly. Once
 * your car is in, it goes green and spins up for the show lift.
 */
function BayMark({ left, top, width, height, cs, parked, still }: { left: number; top: number; width: number; height: number; cs: number; parked: boolean; still: boolean }) {
  const color = PALETTE[parked ? 'mint' : 'coral'][0], r = cs * 0.98
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden>
      <motion.div key={parked ? 'fast' : 'slow'} className="absolute rounded-full" initial={{ rotate: 0 }} style={{ left: left + width / 2 - r, top: top + height / 2 - r, width: 2 * r, height: 2 * r, border: `4px dashed ${color}`, background: `${color}1f` }}
        animate={still ? { rotate: 0 } : { rotate: 360 }} transition={still ? { duration: 0 } : { duration: parked ? 2 : 14, repeat: Infinity, ease: 'linear' }} />
      <div className="absolute grid place-items-center rounded-xl font-display font-bold" style={{ left, top, width, height, border: `3px solid ${color}`, background: `${color}33`, color, fontSize: cs * 0.6 }}>P</div>
    </div>
  )
}

export function Lot({ cars, pos, exited, bay, knock, glow, ghost, onGhost, drag, onDown, onKey, aim, size, still }: {
  cars: readonly Car[]; pos: readonly number[]
  /** Your car has driven out: it carries on through the gap and fades. */
  exited?: boolean
  /** Park it: the bay your car has to stop in. A lot with a bay has no exit. */
  bay?: Bay
  /** Park it: the car just knocked into gives a little shove. */
  knock?: Knock | null
  glow?: (i: number) => Glow
  /** A dashed outline of where a car should go (the last hint); tap it to slide the car there. */
  ghost?: { car: number; at: number } | null
  onGhost?: (car: number, at: number) => void
  /** The car being dragged and how far it has been pulled, in pixels. */
  drag?: { car: number; px: number } | null
  onDown?: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
  onKey?: (i: number, e: KeyboardEvent<HTMLButtonElement>) => void
  aim?: Aim<CarTarget>
  size: number
  /** No springs: for reduced motion and the How to play still frame. */
  still?: boolean
}) {
  const cs = size / N, pad = 3
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 34 }
  const box = (c: Car, p: number) => {
    const h = c.dir === 'h'
    return { left: (h ? p : c.lane) * cs + pad, top: (h ? c.lane : p) * cs + pad, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad }
  }
  return (
    <div className="relative mx-auto" style={{ width: size + (bay ? 12 : 28), height: size + 12 }} role="group" aria-label={`Parking lot, ${cars.length} cars. ${bay ? bayWords(cars[0], bay.at) : 'The exit is on the right of your row.'}`}>
      <div className="absolute rounded-3xl bg-soft" style={{ left: 0, top: 0, width: size + 12, height: size + 12, boxShadow: '0 5px 0 var(--color-side)' }} />
      {!bay && <>
        <div className="absolute bg-soft" style={{ left: size + 4, top: 6 + EXIT_ROW * cs + 4, width: 10, height: cs - 8 }} />
        <div className="absolute font-display text-sm font-bold text-mint-d" style={{ left: size + 13, top: 6 + EXIT_ROW * cs + cs / 2 - 10 }} aria-hidden>›</div>
      </>}
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {Array.from({ length: N * N }, (_, k) => (
          <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: (k % N) * cs + cs / 2 - 3, top: Math.floor(k / N) * cs + cs / 2 - 3 }} />
        ))}
        {bay && <BayMark {...box(cars[0], bay.at)} cs={cs} parked={bay.parked} still={!!still} />}
        {ghost && (
          <button type="button" aria-label="Slide it here" onClick={() => onGhost?.(ghost.car, ghost.at)}
            className="absolute rounded-xl border-2 border-dashed"
            style={{ ...box(cars[ghost.car], ghost.at), borderColor: PALETTE[toneOf(ghost.car, cars[ghost.car])][1], background: `${PALETTE[toneOf(ghost.car, cars[ghost.car])][0]}33` }} />
        )}
        {cars.map((c, i) => {
          const h = c.dir === 'h', off = drag?.car === i ? drag.px : 0, out = i === 0 && exited
          const b = box(c, pos[i])
          const g = glow?.(i) ?? null
          return (
            <motion.button key={i} type="button" ref={aim?.(`c${i}`)}
              aria-label={i === 0 ? `Your car, slides ${h ? 'left and right' : 'up and down'}` : `${c.len === 3 ? 'Truck' : 'Car'} ${i}, slides ${h ? 'left and right' : 'up and down'}`}
              onPointerDown={onDown ? e => onDown(i, e) : undefined} onKeyDown={onKey ? e => onKey(i, e) : undefined}
              className="absolute touch-none select-none p-0 focus-visible:outline-3 focus-visible:outline-violet"
              initial={false}
              animate={{ x: b.left + (h ? off : 0) + (out ? 2.6 * cs : 0), y: b.top + (h ? 0 : off), opacity: out ? 0 : 1 }}
              transition={drag?.car === i ? { duration: 0 } : out ? { duration: still ? 0 : 0.45, ease: [0.5, 0, 0.9, 0.6] } : spring}
              style={{ left: 0, top: 0, width: b.width, height: b.height, cursor: onDown ? 'grab' : 'default', zIndex: i === 0 ? 3 : 2,
                filter: g ? `drop-shadow(0 0 6px ${GLOW[g]})` : undefined }}>
              {bay
                ? <ShowCar i={i} parked={bay.parked} knock={knock?.car === i ? knock : null} still={!!still}><CarBody c={c} tone={toneOf(i, c)} you={i === 0} /></ShowCar>
                : <CarBody c={c} tone={toneOf(i, c)} you={i === 0} />}
              {g && <span className="pointer-events-none absolute -inset-1 rounded-2xl border-3" style={{ borderColor: GLOW[g], borderStyle: g === 'second' ? 'dashed' : 'solid' }} />}
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

/** Where the bay is, in words. */
const bayWords = (you: Car, at: number) =>
  you.dir === 'h' ? `Your bay is in row ${you.lane + 1}, columns ${at + 1} and ${at + 2}.` : `Your bay is in column ${you.lane + 1}, rows ${at + 1} and ${at + 2}.`

/** How long the show lift takes: up, once round, and down. */
export const LIFT_S = 1.5

/**
 * A car in a Park it lot. Knocked into, it gives a quick shove. Once yours is
 * parked, the plate lifts it, turns it once and sets it down, while the others
 * hop and hoot one after another.
 */
function ShowCar({ i, parked, knock, still, children }: { i: number; parked: boolean; knock: Knock | null; still: boolean; children: ReactNode }) {
  const mine = i === 0
  return (
    // A new key per moment, so a finished turn never unwinds.
    <motion.div key={still ? 'still' : parked ? 'show' : knock ? `k${knock.n}` : 'rest'} className="size-full rounded-xl" initial={false}
      animate={still ? undefined
        : parked ? (mine
          ? { scale: [1, 1.28, 1.28, 1], rotate: [0, 0, 360, 360], boxShadow: ['0 0px 0px rgb(0 0 0 / 0)', '0 14px 22px rgb(0 0 0 / .35)', '0 14px 22px rgb(0 0 0 / .35)', '0 0px 0px rgb(0 0 0 / 0)'] }
          : { y: [0, -7, 0], rotate: [0, i % 2 ? 4 : -4, 0] })
        : knock ? { x: [0, knock.x * 5, 0], y: [0, knock.y * 5, 0] } : undefined}
      transition={parked ? (mine ? { duration: LIFT_S, times: [0, 0.2, 0.8, 1], ease: 'easeInOut' } : { duration: 0.32, delay: 0.5 + (i % 5) * 0.12, repeat: 1 }) : { duration: 0.2 }}>
      {children}
    </motion.div>
  )
}

/** The lot's side in pixels: as wide as its box allows (less room for the exit arrow), up to `max`. */
export function useLotSize(max: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(max)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.min(max, Math.floor(e.contentRect.width) - 30)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [max])
  return [ref, w] as const
}

/**
 * Rush hour's road: one marker per lot with its par, a tick on each lot
 * cleared at par, your car on the lot you're on (coral when that lot ended the
 * run) and a trophy at your best run. It shows the last three lots cleared and
 * the next ones, so the climb in par is always in view. `start` is the first
 * lot's par (the How to play sheet starts lower).
 */
export function RushRoad({ cleared, best, missed = false, start = RUSH_START, still = false }: { cleared: number; best: number; missed?: boolean; start?: number; still?: boolean }) {
  const first = Math.max(0, cleared - 3), shown = Array.from({ length: 6 }, (_, k) => first + k)
  const parAt = (i: number) => Math.min(start + i, RUSH_TOP)
  const [coral, coralSide] = PALETTE.coral
  return (
    <div className="rounded-3xl bg-card px-3 pb-2 pt-3 shadow-[0_5px_0_var(--color-side)]" role="group"
      aria-label={`Rush hour: ${cleared} ${cleared === 1 ? 'lot' : 'lots'} at par in a row, best ${Math.max(best, cleared)}. ${missed ? 'Run over' : `This lot is par ${parAt(cleared)}`}.`}>
      <div className="relative flex items-end justify-between" aria-hidden>
        <div className="absolute inset-x-1 bottom-[18px] h-1.5 rounded-full bg-line" />
        {shown.map(i => {
          const done = i < cleared, here = i === cleared, flag = !here && i === best - 1 && best > 0
          return (
            <div key={i} className="relative z-10 flex w-11 flex-col items-center">
              <div className="grid h-7 place-items-center">
                {here && <motion.div layoutId="rush-car" transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30 }}
                  className="h-5 w-9 rounded-md" style={{ background: coral, boxShadow: `inset 0 -3px 0 ${coralSide}` }} />}
                {flag && <span className="text-lilac-d"><Icon name="trophy" size={20} /></span>}
              </div>
              <motion.div initial={false} animate={{ scale: here ? 1.12 : 1 }} transition={still ? { duration: 0 } : undefined}
                className={`num grid size-9 place-items-center rounded-xl font-display text-sm font-bold ${here && missed ? 'bg-coral text-white' : done ? 'bg-mint text-deep' : here ? 'bg-sun text-deep' : 'bg-soft text-muted'}`}>
                {done ? <Icon name="check" size={16} /> : parAt(i)}
              </motion.div>
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between px-1 text-xs font-extrabold text-muted">
        <span>{cleared} at par in a row</span><span>best {Math.max(best, cleared)}</span>
      </div>
    </div>
  )
}
