import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { useTheme } from '../lib/theme'
import { useShow } from './show/stage'
import { TrainShow, type Tell } from './trainShow'

/**
 * Digit span's train on a page. The page keeps the show, so the same train
 * waits on the start screen and then runs the round; the stage is the canvas
 * it's drawn on.
 */

/** A train that lives as long as the page. It tells the page each moment as it happens. */
export function useTrain(onTell: (e: Tell) => void): RefObject<TrainShow | null> {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<TrainShow | null>(null), tell = useRef(onTell)
  // Settled when the page opens: a later render must never start the train over.
  const [first] = useState(() => ({ calm, dark }))
  useEffect(() => { tell.current = onTell })
  useEffect(() => {
    const s = new TrainShow({ ...first, tell: e => tell.current(e), now: () => performance.now() })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [first])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  return show
}

export default function TrainStage({ show, label, height, held = false, onTap }: { show: RefObject<TrainShow | null>; label: string; height: string; /** How to play is open on top, so the train holds still. */ held?: boolean; onTap?: () => void }) {
  const hold = useRef(held)
  useEffect(() => { hold.current = held })
  const cv = useShow(show, hold)
  return <canvas ref={cv} role="img" aria-label={label} onPointerDown={onTap} className="block w-full select-none rounded-[32px] shadow-[0_6px_0_var(--color-side)]" style={{ height }} />
}
