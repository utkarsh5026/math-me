import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { PancakeShow, showHeight, type Aids, type Tell } from './pancakeShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** Pancakes on a page: the canvas a show runs on, presses turned into lifts and flips, and the sound of every moment. */

/** What each moment sounds and feels like. */
export function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'deal': sfx.pancakeDeal(e.i); break
    case 'slide': sfx.pancakeSlide(); break
    case 'slap': sfx.pancakeSlap(); break
    case 'throw': sfx.pancakeThrow(e.load); break
    case 'slam': sfx.pancakeSlam(e.load); buzz(Math.round(10 + 40 * e.load)); break
    case 'plop': sfx.pancakePlop(e.load); break
    case 'home': sfx.pancakeHome(); buzz(35); break
    case 'silly': sfx.pancakeSilly(); buzz(30); break
    case 'spent': sfx.pancakeSpent(); break
    case 'sorted': case 'done': break
    case 'count': sfx.pancakeCount(e.i); buzz(8); break
    case 'leap': sfx.pancakeLeap(); buzz(25); break
    case 'bop': sfx.pancakeBop(e.i); buzz(12); break
    case 'berry': sfx.pancakeBerry(e.i); break
    case 'cherry': sfx.pancakeCherry(); buzz(60); break
    case 'yum': sfx.pancakeYum(); break
    case 'fall': sfx.pancakeFall(); break
    case 'butter': sfx.pancakeButter(); buzz(60); break
    case 'syrup': sfx.pancakeSyrup(); break
    case 'yawn': sfx.rollYawn(); break
  }
}

export default function PancakeStage({ show, start, goal, par, stack, quick, held, aids, stars, onTell, onLift, onFlip, onDone }: {
  /** Filled with the running show, so the page can flip and undo. */
  show: RefObject<PancakeShow | null>
  /** The stack as dealt, the order it must end in, and the stack now, for the words a screen reader hears. */
  start: readonly number[]; goal: readonly number[]; par: number; stack: readonly number[]
  quick: boolean; held: boolean; aids: Aids | null
  stars: (flips: number) => number
  onTell: (e: Tell) => void
  /** A pancake is pressed (or let go of, with null), and a flip is made. */
  onLift: (k: number | null) => void; onFlip: (k: number) => void
  /** A tap once it is served. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', n = start.length
  // Settled when the stack comes up: a later render must never start it over.
  const [skip] = useState(quick)
  const hold = useRef(held), tell = useRef(onTell), worth = useRef(stars)
  useEffect(() => { hold.current = held; tell.current = onTell; worth.current = stars })
  const cv = useShow(show, hold)

  useEffect(() => {
    const s = new PancakeShow({ stack: start, goal, par, quick: skip, calm, dark, make: makeCanvas, stars: f => worth.current(f), tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a stack.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, goal, par, skip, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current?.setAids(aids) }, [show, aids])

  // A press on a pancake lifts it and everything above; sliding changes which; letting go flips, off the stack cancels.
  const pressed = useRef(false)
  const row = (e: { clientX: number; clientY: number }) => { const r = cv.current?.getBoundingClientRect(); return (r && show.current?.rowAt(e.clientX - r.left, e.clientY - r.top)) ?? null }
  const live = () => show.current?.state === 'play'

  return (<>
    <canvas ref={cv} role="img" aria-label={`Stack of ${n} pancakes, from the top: ${stack.join(', ')}`}
      className="mx-auto block w-full max-w-[min(430px,50svh)] cursor-pointer select-none rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000, n)}`, touchAction: 'none' }}
      onPointerDown={e => {
        if (!live()) { onDone(); return }
        const k = row(e)
        if (k === null) return
        pressed.current = true; e.currentTarget.setPointerCapture(e.pointerId); onLift(k)
      }}
      onPointerMove={e => { if (live() && (pressed.current || e.pointerType === 'mouse')) onLift(row(e)) }}
      onPointerUp={e => {
        if (!pressed.current) return
        pressed.current = false
        const k = row(e)
        if (k === null) onLift(null); else onFlip(k)
      }}
      onPointerCancel={() => { pressed.current = false; onLift(null) }}
      onPointerLeave={e => { if (!pressed.current && e.pointerType === 'mouse') onLift(null) }} />
    <p className="sr-only" aria-live="polite">{`From the top: ${stack.join(', ')}`}</p>
  </>)
}
