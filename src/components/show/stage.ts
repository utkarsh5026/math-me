import { useEffect, useRef, type RefObject } from 'react'

/** Running a show on a page (K1 in docs/feel/kit.md): one canvas, one loop. */
export interface Show {
  update(dt: number): void
  draw(c: CanvasRenderingContext2D, w: number, h: number): void
  /** Nothing is moving, and nothing will until something happens, so there is nothing new to paint. */
  readonly resting?: boolean
}

export const makeCanvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }

/** A page opened straight from a link hasn't been touched yet, and browsers keep sound off until it is. */
export const mayPlay = () => !navigator.userActivation || navigator.userActivation.hasBeenActive

/** Paints one frame, sized to its canvas. A show at rest is only painted again when the canvas has changed size. */
export function paint(cv: HTMLCanvasElement | null, s: Show | null, always = true) {
  const c = cv?.getContext('2d')
  if (!cv || !c || !s) return
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
  if (!w || !h) return
  const W = Math.round(w * d), H = Math.round(h * d), grown = cv.width !== W || cv.height !== H
  if (!always && s.resting && !grown) return
  if (grown) { cv.width = W; cv.height = H }
  c.setTransform(d, 0, 0, d, 0, 0)
  s.draw(c, w, h)
}

/** Moves a show on and paints it every frame. `held` keeps it still (How to play is open on top). */
export function useShow(show: RefObject<Show | null>, held?: RefObject<boolean>) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0, last = performance.now(), was: Show | null = null
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)), s = show.current
      last = now
      if (!held?.current) s?.update(dt)
      paint(cv.current, s, s !== was)
      was = s
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [show, held])
  return cv
}
