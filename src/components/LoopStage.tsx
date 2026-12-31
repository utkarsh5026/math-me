import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, type RefObject } from 'react'
import { check } from '../lib/loop'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { P, S } from './loopRope'
import { ABOVE, BELOW, LoopShow, SIDE, type Tell } from './loopShow'
import { mayPlay, useShow } from './show/stage'

/** Loop on a page: the canvas its show runs on, laid over the tray, and the sound of every moment. */

/** The board as the player has it: one mark for each gap, and the dot each piece of rope was drawn from. */
export interface Laid { marks: ArrayLike<number>; from?: ArrayLike<number> }

export function loopSounds(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'lay': sfx.loopDraw(e.n); buzz(8); break
    case 'up': sfx.loopErase(); break
    case 'cross': sfx.loopCross(); break
    case 'met': sfx.loopMet(e.streak); break
    case 'over': sfx.loopOver(); buzz(30); break
    case 'sour': sfx.loopSour(); buzz(80); break
    case 'spit': sfx.loopSpit(e.i); break
    case 'zip': sfx.loopZip(e.dur, e.lap > 0); break
    case 'hit': sfx.loopLift(); buzz(25); break
    case 'thud': sfx.loopScoop(e.stars); buzz(e.stars >= 3 ? 60 : 35); break
    case 'ring': sfx.loopRing(e.i); break
  }
}

/** Runs a show for a board. `start` is only looked at when the show is made: after that, hand every change to `show.current.sync`. */
export function useLoopShow(board: { w: number; h: number; clues: readonly (number | null)[] }, start: () => Laid, tell?: (e: Tell) => void, held?: RefObject<boolean>) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', show = useRef<LoopShow | null>(null), cv = useShow(show, held), hear = useRef(tell)
  useEffect(() => { hear.current = tell })
  useEffect(() => {
    const s = new LoopShow({ ...board, dark, calm, tell: e => hear.current?.(e) }), { marks, from } = start()
    s.begin(marks, from, check(board as Parameters<typeof check>[0], marks))
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  return { show, cv }
}

/** The show's canvas. It lies over a box of the board's shape and is bigger than it, so sweets can fly out over the frame. It never takes a tap. */
export function LoopCanvas({ cv, w, h }: { cv: RefObject<HTMLCanvasElement | null>; w: number; h: number }) {
  const VW = w * S + 2 * P, VH = h * S + 2 * P
  return <canvas ref={cv} aria-hidden className="pointer-events-none absolute z-10 max-w-none"
    style={{ left: `${(-SIDE / VW) * 100}%`, top: `${(-ABOVE / VH) * 100}%`, width: `${((VW + 2 * SIDE) / VW) * 100}%`, height: `${((VH + ABOVE + BELOW) / VH) * 100}%` }} />
}
