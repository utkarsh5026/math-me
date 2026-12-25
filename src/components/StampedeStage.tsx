import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { buzz, sfx } from '../lib/sound'
import type { Show, Tell } from './stampedeShow'

/** Stampede on a page: the canvas a show runs on, and the sound of every moment it reports. */

export const makeCanvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

/** Paints one frame of a show, sized to its canvas. */
export function paint(cv: HTMLCanvasElement | null, s: Show | null) {
  const c = cv?.getContext('2d')
  if (!cv || !c || !s) return
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
  if (!w || !h) return
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
  c.setTransform(d, 0, 0, d, 0, 0)
  s.draw(c, w, h)
}

/** Moves a show on and paints it every frame, except while `held` is true. Returns the canvas's ref. */
export function useStage(show: RefObject<Show | null>, held?: RefObject<boolean>) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
      last = now
      if (!held?.current) show.current?.update(dt)
      paint(ref.current, show.current)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [show, held])
  return ref
}

/** What each moment sounds like. */
export function useSounds() {
  const last = useRef(0)
  return useCallback((e: Tell) => {
    // Hits and seats come in a stream: at most one sound every 45 ms.
    const now = performance.now(), quiet = now - last.current < 45
    if (e.k === 'gate') {
      if (e.to > e.from) sfx.grow(e.gate[0] === 'x'); else sfx.shrink()
      // A choice that keeps the best crowd in reach chimes, a step higher each time in a row.
      if (e.best) window.setTimeout(() => sfx.correct(e.streak), 130)
    } else if (e.k === 'monster') { if (e.happy) sfx.found(); else { sfx.gulp(); sfx.bossClank(); buzz(120) } }
    else if (e.k === 'steer') sfx.swish(true)
    else if (e.k === 'dash') sfx.wheee(2)
    else if (e.k === 'bump') sfx.bump()
    else if (e.k === 'boss') sfx.boss()
    else if (e.k === 'hit') { if (e.big) { sfx.bossHit('fast2'); buzz(40) } else if (!quiet) { last.current = now; sfx.plink(Math.floor((1 - e.left / e.of) * 12)) } }
    else if (e.k === 'honk') sfx.shopBus()
    else if (e.k === 'won') { sfx.crumble(); buzz(60); window.setTimeout(() => (e.record || e.perfect ? sfx.levelUp() : sfx.win()), 220) }
    else if (e.k === 'seat') { if (!quiet) { last.current = now; sfx.coinLand(e.bus % 8) } }
    else if (e.k === 'over') { sfx.womp(); buzz(150) }
  }, [])
}
