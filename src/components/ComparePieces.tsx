import { useEffect, type ComponentProps } from 'react'
import { animate, AnimatePresence, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import Mascot from './Mascot'
import { tipMotion, type Pair } from '../lib/compare'

/**
 * Bigger's scales: Balance's orange plank on a violet post, with the two sums
 * in pans hanging from its ends and Pi standing on the middle. The page says
 * what happened (`Tip`), and the scales act it out: they tip toward the side
 * that really was heavier, as far and as fast as the gap deserves, hang a moment
 * on a close call, and swing back level. Nothing here waits: the next pair drops
 * into the pans at once, and the whole left or right half takes the tap, so a
 * pan moving under your finger never costs a point.
 */

export type PanSide = 'left' | 'right'

/** One answer for the scales to act out. A new `id` starts a new tip. */
export interface Tip {
  id: number
  /** The side that really is heavier. */
  heavy: PanSide
  /** Whether the tap picked it. */
  ok: boolean
  /** How far apart the sides were, 0 to 1 (`tipOf`). */
  tip: number
  /** Close enough to hang (`isClose`). */
  close: boolean
}

const PAN: Record<PanSide, { bg: string; side: string }> = {
  left: { bg: 'bg-sky', side: '#2a9fd6' },
  right: { bg: 'bg-pink', side: '#d65a8a' },
}

/** How a pan's old weight leaves when the next pair drops in: the winner's sinks, the loser's pops off the top, and after a wrong tap both just go. */
type Leave = 'sink' | 'pop' | 'go'
const leaveOf = (side: PanSide, tip?: Tip | null): Leave => (!tip ? 'go' : !tip.ok ? 'go' : side === tip.heavy ? 'sink' : 'pop')

const weight = {
  enter: { y: -46, opacity: 0, scale: 0.85 },
  sit: { y: 0, opacity: 1, scale: 1, rotate: 0 },
  leave: (how: Leave) => how === 'pop' ? { y: -90, opacity: 0, scale: 0.6, rotate: 24, transition: { duration: 0.3, ease: 'easeOut' as const } }
    : how === 'sink' ? { y: 26, opacity: 0, scale: 0.9, transition: { duration: 0.2 } }
    : { opacity: 0, scale: 0.9, transition: { duration: 0.15 } },
}

/** One pan: three strings from the hook on the plank's end and a bowl holding the sum. It stays upright while the plank turns. */
function Pan({ side, text, leave, counter, bump }: { side: PanSide; text: string; leave: Leave; counter: ReturnType<typeof useMotionValue<number>>; bump: ReturnType<typeof useMotionValue<number>> }) {
  return (
    <motion.div className="absolute top-full flex w-[56.25%] flex-col items-center" style={{ left: side === 'left' ? '-28.125%' : '71.875%', rotate: counter, originY: 0, y: bump }}>
      <svg viewBox="0 0 100 34" className="h-[34px] w-[80%]" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 0L4 34M50 0V34M50 0L96 34" stroke="var(--color-muted)" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" />
        <circle cx="50" cy="2" r="3" fill="var(--color-muted)" />
      </svg>
      <div className={`num relative grid h-[76px] w-full place-items-center overflow-visible rounded-b-[36px] rounded-t-lg ${PAN[side].bg}`}
        style={{ boxShadow: `0 7px 0 ${PAN[side].side}` }}>
        <AnimatePresence initial={false} custom={leave} mode="popLayout">
          <motion.span key={text} custom={leave} variants={weight} initial="enter" animate="sit" exit="leave"
            transition={{ type: 'spring', stiffness: 700, damping: 32 }}
            className={`whitespace-nowrap px-1 font-bold text-white ${text.length > 8 ? 'text-lg sm:text-2xl' : 'text-[22px] sm:text-3xl'}`}>{text}</motion.span>
        </AnimatePresence>
      </div>
    </motion.div>
  )
}

/**
 * The scales. Give `onPick` to make the two halves tappable; leave it out for a
 * still picture (the start screen). `pi` is Pi's mood from `usePi`.
 */
export function Scales({ pair, tip, onPick, pi }: { pair: Pair; tip?: Tip | null; onPick?: (side: PanSide) => void; pi?: ComponentProps<typeof Mascot> }) {
  const reduce = useReducedMotion()
  const rot = useMotionValue(0), slide = useMotionValue(0)
  const bumpL = useMotionValue(0), bumpR = useMotionValue(0)
  const counter = useTransform(rot, r => -r)

  useEffect(() => {
    if (!tip) return
    const m = tipMotion(tip.tip, tip.close)
    const dir = tip.heavy === 'right' ? 1 : -1
    const to = dir * m.angle, px = dir * (22 + 62 * tip.tip)
    const back = () => {
      animate(rot, 0, reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 220, damping: 15 })
      animate(slide, 0, reduce ? { duration: 0.15 } : { type: 'spring', stiffness: 200, damping: 18 })
    }
    if (reduce) {
      animate(rot, to, { duration: 0.12 }); animate(slide, px, { duration: 0.12 })
      const t = window.setTimeout(back, (m.land + m.hold) * 1000)
      return () => clearTimeout(t)
    }
    // A clear gap slams: it speeds up on the way down and overshoots a touch. A small one creeps.
    const slam = tip.tip > 0.5
    if (slam) animate(rot, [rot.get(), to * 1.1, to], { duration: m.land + 0.12, times: [0, m.land / (m.land + 0.12), 1], ease: ['easeIn', 'easeOut'] })
    else animate(rot, to, { duration: m.land, ease: tip.close ? 'easeInOut' : 'easeOut' })
    animate(slide, px, { duration: m.land + 0.1, ease: 'easeIn' })
    const timers = [window.setTimeout(back, (m.land + m.hold) * 1000)]
    if (slam) timers.push(window.setTimeout(() => animate(tip.heavy === 'left' ? bumpL : bumpR, [0, 3 + 7 * tip.tip, 0], { duration: 0.22 }), m.land * 1000))
    return () => timers.forEach(clearTimeout)
    // A new tip is a new id; the rest of `tip` comes with it.
  }, [tip?.id, reduce])

  return (
    <div className="relative mx-auto h-[258px] w-full max-w-[560px] select-none">
      {/* The post and its foot. */}
      <div className="absolute bottom-2 left-1/2 top-[78px] w-3.5 -translate-x-1/2 rounded-full bg-violet" />
      <div className="absolute bottom-0 left-1/2 h-4 w-24 -translate-x-1/2 rounded-full bg-violet shadow-[0_3px_0_var(--color-violet-d)]" />
      {/* The plank, turning about the top of the post, with the pans hung from its ends and Pi on top. */}
      <motion.div className="absolute left-[18%] top-[72px] h-3.5 w-[64%] rounded-full" style={{ rotate: rot, background: 'linear-gradient(#ffa76b, #d6702e)', boxShadow: '0 3px 0 rgba(0,0,0,.15)' }}>
        <div className="absolute left-1/2 top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#d6702e] bg-[#ffd75e]" />
        <Pan side="left" text={pair.left.text} leave={leaveOf('left', tip)} counter={counter} bump={bumpL} />
        <Pan side="right" text={pair.right.text} leave={leaveOf('right', tip)} counter={counter} bump={bumpR} />
        {pi && (
          <motion.div className="pointer-events-none absolute bottom-full left-1/2 -ml-[26px] -mb-1" style={{ x: slide }}>
            <Mascot {...pi} size={52} />
          </motion.div>
        )}
      </motion.div>
      {onPick && (['left', 'right'] as const).map(side => (
        <button key={side} type="button" data-testid={`pick-${side}`} onClick={() => onPick(side)}
          aria-label={`${side === 'left' ? 'Left' : 'Right'} pan: ${pair[side].text}`}
          className={`absolute inset-y-0 w-1/2 rounded-3xl outline-offset-[-4px] focus-visible:outline-4 focus-visible:outline-violet ${side === 'left' ? 'left-0' : 'right-0'}`} />
      ))}
      <p className="sr-only" aria-live="polite">{tip ? `${tip.ok ? 'Right' : 'Wrong'}: the ${tip.heavy} side was heavier${tip.close ? ', by a hair' : ''}.` : ''}</p>
    </div>
  )
}
