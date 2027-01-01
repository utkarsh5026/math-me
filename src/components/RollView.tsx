import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useBuddies } from './buddies/useBuddies'
import { bubbleAt, SHAPE } from './rollPlace'
import { showHeight, squareSpot, type RollShow } from './rollShow'
import { useShow } from './show/stage'
import type { Said } from './useRollTalk'
import type { Dir } from '../lib/roll'
import { useTheme } from '../lib/theme'
import bin from './rollBasket.bin?url'
import felt from './roll-felt.webp'

/** The 3D basket's own code, models and felt, fetched with Pi the first time somebody plays. */
const basket = async () => { const [m] = await Promise.all([import('./rollBasket'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('rollFelt', felt)]))]); return m }
/** How long an empty window seat is shown while the basket is fetched. After that you can play the flat one until it comes. */
const WAIT_MS = 1500
/** The flat picture is a little lower than the basket's, and sits in the middle of it. */
const FLAT = showHeight(1000) / 1000, PAD = (SHAPE - FLAT) / 2
export const flatSpot = (n: number, cell: number) => { const p = squareSpot(n, cell); return { left: p.left, top: `${((PAD + (parseFloat(p.top) / 100) * FLAT) / SHAPE) * 100}%` } }

/** Which way a press at a point of the page would roll. */
export type Finder = (x: number, y: number) => Dir | null

/**
 * A running RollShow as a picture: the 3D sewing basket (rollBasket.ts), or the
 * flat box where 3D can't be shown and while the basket is on its way. The game
 * under it is the same, so one can take over from the other in the middle of a
 * roll. The page and How to play both use it. `said` is what Pi is saying, and
 * follows it about.
 */
export default function RollView({ game, held = false, said = null, find, children }: { game: RollShow; held?: boolean; said?: Said | null; find?: RefObject<Finder | null>; /** What lies over the picture, which is either the 3D one or not. */ children?: (solid: boolean) => ReactNode }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', [late, setLate] = useState(false), now = useRef(game), stand = useRef<RollShow | null>(null), still = useRef(held), bubble = useRef<HTMLParagraphElement>(null)
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.RollBasket(now.current), { now: true, dark, held, also: basket }), flat = !live && (failed || late)
  const plain = useShow(stand, still)
  useLayoutEffect(() => { now.current = game; still.current = held; stand.current = flat ? game : null })
  useEffect(() => { show?.take(game) }, [show, game])
  useEffect(() => { if (flat) game.setLook(dark, calm || !!game.o.pose) }, [flat, game, dark, calm])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  useEffect(() => { show?.say(said?.feel ?? null) }, [show, said])
  useEffect(() => {
    if (!find) return
    find.current = (x, y) => { const cv = live ? canvas.current : plain.current, r = cv?.getBoundingClientRect(); return !r ? null : live ? show?.dirAt(x - r.left, y - r.top) ?? null : game.dirAt(x - r.left, y - r.top) }
  }, [find, live, show, game, canvas, plain])
  // The bubble goes where Pi goes, but never over the die, the gold or the mirror while there is another place for it.
  useLayoutEffect(() => {
    if (!show) return
    const place = () => { const b = bubble.current, cv = canvas.current; if (!b || !cv) return; const { head, feet, keep } = show.bubble(), at = bubbleAt(head, feet, b.offsetWidth, b.offsetHeight, keep, cv.clientWidth, cv.clientHeight); b.style.left = `${at.left}px`; b.style.top = `${at.top}px`; b.style.transformOrigin = `${Math.round(head.x - at.left)}px ${at.below ? 0 : 100}%` }
    place(); show.onFrame = place
    return () => { show.onFrame = null }
  }, [show, said, canvas])
  return (
    <div className="relative w-full overflow-hidden rounded-3xl" style={{ aspectRatio: 1 / SHAPE, background: flat ? (dark ? '#3f1f2f' : '#f9c1ab') : dark ? '#7d6a5e' : '#e9dcc6' }}>
      {flat && <canvas ref={plain} aria-hidden className="absolute inset-x-0 w-full" style={{ top: `${(PAD / SHAPE) * 100}%`, aspectRatio: 1 / FLAT }} />}
      {/* The canvas stays put under the flat one, unseen, so the basket can take over whenever it comes. */}
      {!failed && <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />}
      <AnimatePresence>
        {said && live && (
          <motion.p ref={bubble} key={said.id} aria-hidden initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 480, damping: 20 }}
            className="pointer-events-none absolute z-10 w-max rounded-2xl bg-white px-2.5 py-1 font-display text-[15px] font-bold leading-tight text-[#2a1f5c] shadow-[0_3px_0_#0003]">{said.text}</motion.p>
        )}
      </AnimatePresence>
      {children?.(live)}
    </div>
  )
}
