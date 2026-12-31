import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import PancakeView, { PancakeKeys, type Touch } from './PancakeView'
import { PancakeShow, type Aids, type Tell } from './pancakeShow'
import { makeCanvas, mayPlay } from './show/stage'
import { matches } from '../lib/pancakes'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** Pancakes on a page: the show, its picture (PancakeView.tsx), presses turned into lifts and flips, and the sound of every moment. */

/** What each moment sounds and feels like. */
function play(e: Tell) {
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
    case 'tuck': sfx.pancakeTuck(e.i); buzz(6); break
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
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const tell = useRef(onTell), worth = useRef(stars)
  useEffect(() => { tell.current = onTell; worth.current = stars })
  // Settled when the stack comes up: a later render must never start it over. The theme and the motion setting are handed over below.
  const [game] = useState(() => new PancakeShow({ stack: start, goal, par, quick, calm, dark, make: makeCanvas, stars: f => worth.current(f), tell: e => { play(e); tell.current(e) } }))
  useEffect(() => { show.current = game; return () => { if (show.current === game) show.current = null } }, [show, game])
  useEffect(() => { game.setLook(dark, calm) }, [game, dark, calm])
  useEffect(() => { game.setAids(aids) }, [game, aids])

  // A press on a pancake lifts it and everything above; sliding changes which; letting go flips, off the stack cancels.
  const pressed = useRef(false), live = () => game.state === 'play'
  const touch: Touch = {
    down: k => { if (!live()) onDone(); else if (k !== null) { pressed.current = true; onLift(k) } },
    move: k => { if (live()) onLift(k) },
    up: k => { if (!pressed.current) return; pressed.current = false; if (k === null) onLift(null); else onFlip(k) },
    off: () => { pressed.current = false; onLift(null) },
  }
  const sorted = matches(stack, goal)

  return (<>
    <PancakeView game={game} held={held} touch={touch} className="mx-auto w-full max-w-[min(460px,60svh)] shadow-[0_6px_0_var(--color-side)]">
      {!sorted && <PancakeKeys stack={stack} onLift={onLift} onFlip={onFlip} />}
    </PancakeView>
    <p className="sr-only" aria-live="polite">{`From the top: ${stack.join(', ')}`}</p>
  </>)
}
