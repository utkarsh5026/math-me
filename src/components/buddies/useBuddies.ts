import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { buddies, whenIdle, type Buddies } from './load'
import { Pace } from './pace'

/** What a show has to offer to run here. PiShow in shows.ts has all of it. */
export interface BuddyShow {
  update(dt: number): void
  draw(c: CanvasRenderingContext2D, w: number, h: number): void
  dark: boolean
  readonly resting: boolean
  /** Only waiting about: half the frames will do. */
  readonly quiet?: boolean
  pi: { calm: boolean }
  /** Nobody has touched anything for a while, or somebody just did. */
  doze?(asleep: boolean): void
}
/** One for the whole app: what a phone can take on Home it can take in a game. */
const pace = new Pace()
/** Left alone for this long, they drop off and hardly draw at all. */
const TIRED_MS = 90_000

/**
 * Runs one show of Pi and Ip on a canvas, and spends as little as it can:
 * they are fetched when the page is idle (`now` skips the wait), and draw only
 * while the canvas is on screen, the tab is open and nothing covers it
 * (`held`), at half the frames when they're only waiting. `live` turns true
 * with the first picture; until then, or for good when they can't be shown,
 * the page shows its still one.
 */
export function useBuddies<S extends BuddyShow, T = undefined>(make: (b: Buddies, extra: T) => S, { dark = false, held = false, now = false, also }: { dark?: boolean; held?: boolean; now?: boolean; /** What else this show needs first: its own code and models. The same function every time. */ also?: () => Promise<T> } = {}) {
  const mod = useRef<Buddies | null>(null), canvas = useRef<HTMLCanvasElement>(null), [show, setShow] = useState<S | null>(null), [live, setLive] = useState(false), [failed, setFailed] = useState(false), calm = !!useReducedMotion(), maker = useRef(make)
  useEffect(() => {
    let on = true
    const go = () => { void Promise.all([buddies(), also?.() as Promise<T>]).then(([b, extra]) => { if (!on) return; if (b) { mod.current = b; b.setShadows(pace.now.shadow); setShow(maker.current(b, extra)) } else setFailed(true) }, () => { if (on) setFailed(true) }) }
    const off = now ? go() : whenIdle(go)
    return () => { on = false; off?.() }
  }, [now, also])
  useEffect(() => { if (show) { show.dark = dark; show.pi.calm = calm } }, [show, dark, calm])
  useEffect(() => {
    const cv = canvas.current
    if (!show || !cv || held) return
    let raf = 0, last = 0, seen = 0, drawn = false, touched = performance.now(), asleep = false, W = 0, H = 0
    const c = cv.getContext('2d')
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame)
      const gap = t - seen; seen = t
      if (!asleep && t - touched > TIRED_MS && show.doze) { asleep = true; show.doze(true) }
      const quiet = asleep || show.quiet, { dots, fps } = pace.now, each = 1000 / (asleep ? 12 : quiet ? Math.min(30, fps) : fps)
      // The clock ticks a little early or late; without the slack a 60 a second screen would skip every other frame.
      if (last && t - last < each - 6) return
      show.update(last ? Math.min(0.05, (t - last) / 1000) : 0); last = t
      const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(dots, window.devicePixelRatio || 1), nw = Math.round(w * d), nh = Math.round(h * d), grown = nw !== W || nh !== H
      if (!c || !w || !h || (drawn && show.resting && !grown)) return
      if (grown) { cv.width = W = nw; cv.height = H = nh }
      c.setTransform(d, 0, 0, d, 0, 0); show.draw(c, w, h)
      if (!drawn) { drawn = true; setLive(true) } else if (quiet) pace.forget(); else if (pace.frame(gap)) mod.current?.setShadows(pace.now.shadow)
    }
    const go = (on: boolean) => { cancelAnimationFrame(raf); raf = 0; last = 0; seen = performance.now(); pace.forget(); if (on) raf = requestAnimationFrame(frame) }
    const eye = new IntersectionObserver(e => go(e[e.length - 1].isIntersecting)); eye.observe(cv)
    const touch = () => { touched = performance.now(); if (asleep) { asleep = false; show.doze?.(false) } }, on = ['pointerdown', 'pointermove', 'keydown', 'scroll'] as const
    for (const e of on) window.addEventListener(e, touch, { passive: true })
    return () => { cancelAnimationFrame(raf); eye.disconnect(); for (const e of on) window.removeEventListener(e, touch) }
  }, [show, held])
  return { canvas, show, live, failed }
}
