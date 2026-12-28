import { useEffect, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Pal } from './Pal'
import { tipMotion, type Pair } from '../lib/compare'

/**
 * Bigger's seesaw (Kirti picked "Seesaw pals" from the lab): two pals sit on
 * Balance's orange plank over a violet wedge, each holding up a sign with a
 * sum. The page says what happened (`Tip`) and the seesaw acts it out: it tips
 * toward the side that really was heavier, as far and as fast as the gap
 * deserves, and swings back level. On a clear right answer the light pal is
 * flung into the air and drops back; on a close call it hangs a moment.
 *
 * Nothing waits: the next pair drops onto the signs at once, and the whole left
 * or right half takes the tap, so a pal moving under your finger never costs a
 * point.
 */

export type PanSide = 'left' | 'right'

/** One answer for the seesaw to act out. A new `id` starts a new tip. */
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

/** True while the seesaw is down for `tip`: the landing plus the hold. */
function useDown(tip: Tip | null | undefined) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    if (!tip) return
    setDown(true)
    const m = tipMotion(tip.tip, tip.close)
    const t = window.setTimeout(() => setDown(false), (m.land + m.hold) * 1000)
    return () => clearTimeout(t)
  }, [tip])
  return down
}

const BACK = { type: 'spring' as const, stiffness: 220, damping: 15 }
/** A clear gap speeds up on the way down (a slam), a small one eases in (a creep). */
const falling = (t: Tip) => ({ duration: tipMotion(t.tip, t.close).land, ease: t.tip > 0.5 ? ('easeIn' as const) : ('easeOut' as const) })
/** The light pal is flung on a clear right answer. */
const flung = (side: PanSide, tip: Tip | null | undefined) => !!tip && tip.ok && tip.tip > 0.5 && side !== tip.heavy

/** A sum on a sign, dropping in when the pair changes. */
function Sum({ text }: { text: string }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={text} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0, transition: { duration: 0.12 } }}
        transition={{ type: 'spring', stiffness: 700, damping: 32 }}
        className={`num block whitespace-nowrap font-bold ${text.length > 8 ? 'text-base sm:text-xl' : 'text-xl sm:text-2xl'}`}>{text}</motion.span>
    </AnimatePresence>
  )
}

/**
 * The seesaw. Give `onPick` to make the two halves tappable; leave it out for a
 * still picture (the start screen).
 */
export function Seesaw({ pair, tip, onPick }: { pair: Pair; tip?: Tip | null; onPick?: (side: PanSide) => void }) {
  const reduce = useReducedMotion()
  const down = useDown(tip)
  const m = tip ? tipMotion(tip.tip, tip.close) : null
  const angle = down && tip && m ? (tip.heavy === 'right' ? 1 : -1) * m.angle * 1.2 : 0
  const move = down && tip ? (reduce ? { duration: 0.12 } : falling(tip)) : reduce ? { duration: 0.15 } : BACK

  return (
    <div className="relative mx-auto h-[270px] w-full max-w-[520px] select-none">
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2" style={{ borderLeft: '30px solid transparent', borderRight: '30px solid transparent', borderBottom: '46px solid var(--color-violet)' }} />
      <motion.div className="absolute bottom-[44px] left-[6%] h-4 w-[88%] rounded-full" style={{ background: 'linear-gradient(#ffa76b, #d6702e)', boxShadow: '0 3px 0 rgba(0,0,0,.15)' }}
        animate={{ rotate: angle }} transition={move}>
        {(['left', 'right'] as const).map(side => {
          const fly = down && flung(side, tip) && !reduce
          return (
            <motion.div key={side} className={`absolute bottom-full flex w-[42%] flex-col items-center ${side === 'left' ? 'left-0' : 'right-0'}`}
              animate={{ rotate: -angle, y: fly ? [0, -80, 0] : 0 }}
              transition={fly ? { y: { duration: 0.7, times: [0, 0.4, 1], ease: ['easeOut', 'easeIn'] }, rotate: move } : move}>
              <div className={`mb-1 rounded-2xl border-4 bg-card px-2 py-1.5 text-ink shadow-[0_4px_0_var(--color-side)] ${side === 'left' ? 'border-sky' : 'border-pink'}`}><Sum text={pair[side].text} /></div>
              <div className="h-6 w-0.5 bg-muted" />
              <Pal to={side === 'left' ? 'bigger-lefty' : 'bigger-righty'} tone={side === 'left' ? 'sky' : 'pink'} size={64}
                mood={!down || !tip ? 'awake' : flung(side, tip) ? 'fall' : side === tip.heavy ? 'found' : 'look'} />
            </motion.div>
          )
        })}
      </motion.div>
      {onPick && (['left', 'right'] as const).map(side => (
        <button key={side} type="button" data-testid={`pick-${side}`} onClick={() => onPick(side)}
          aria-label={`${side === 'left' ? 'Left' : 'Right'} side: ${pair[side].text}`}
          className={`absolute inset-y-0 z-10 w-1/2 rounded-3xl outline-offset-[-4px] focus-visible:outline-4 focus-visible:outline-violet ${side === 'left' ? 'left-0' : 'right-0'}`} />
      ))}
      <p className="sr-only" aria-live="polite">{tip ? `${tip.ok ? 'Right' : 'Wrong'}: the ${tip.heavy} side was heavier${tip.close ? ', by a hair' : ''}.` : ''}</p>
    </div>
  )
}
