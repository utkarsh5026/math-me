import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { H, PopShow, SIZE, type Tell } from './popShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/** Pop's tank on a page: the canvas its show runs on, the taps on it, and the sound of every moment. */

const last: Partial<Record<Tell['k'], number>> = {}
export function popSounds(e: Tell) {
  if (!mayPlay()) return
  // Two of the same at once would only be louder.
  const now = performance.now()
  if (now - (last[e.k] ?? -99) < 45) return
  last[e.k] = now
  switch (e.k) {
    case 'pop': sfx.popOut(e.run, e.golden); buzz(15); break
    case 'join': sfx.popJoin(); break
    case 'thud': sfx.popThud(); buzz(80); break
    case 'huff': sfx.popHuff(); break
    case 'press': sfx.popPress(); break
    case 'loop': sfx.popLoop(); buzz(20); break
    case 'fizz': sfx.popFizz(); break
    case 'sink': sfx.popSink(); break
    case 'miss': sfx.popMiss(); break
  }
}

/** Runs a tank. `onStart` gets it before its first frame. */
export function usePopShow(show: RefObject<PopShow | null>, { h, held = false, tell, onStart }: { h?: number; held?: boolean; tell?: (e: Tell) => void; onStart?: (s: PopShow) => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', hold = useRef(held), hear = useRef(tell), begin = useRef(onStart), cv = useShow(show, hold)
  useEffect(() => { hold.current = held; hear.current = tell; begin.current = onStart })
  useEffect(() => {
    const s = new PopShow({ h, calm, dark, make: makeCanvas, now: () => performance.now(), seed: 1 + Math.floor(Math.random() * 1e6), tell: e => hear.current?.(e) })
    s.w = cv.current?.clientWidth || s.w
    begin.current?.(s); show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, h])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  return { cv, calm }
}

/** The tank you play in. A tap goes to the bubble under it. A tap on the water makes a ripple. */
export default function PopStage({ show, live, onTap }: {
  show: RefObject<PopShow | null>
  /** The bubbles that can be popped now, for a screen reader. */
  live: readonly { id: number; text: string }[]
  onTap: (id: number) => void
}) {
  const { cv, calm } = usePopShow(show, { tell: popSounds }), at = (e: { currentTarget: Element; clientX: number; clientY: number }) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height } }
  return (
    <>
      <canvas ref={cv} aria-hidden className="absolute inset-x-0 top-0 w-full cursor-pointer touch-manipulation" style={{ height: H }}
        onPointerDown={e => { const s = show.current, p = at(e), id = s?.hit(p.x, p.y); if (id !== undefined) onTap(id); else s?.miss(p.x, p.y) }}
        // A mouse leans the view as a tilted phone does.
        onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || !show.current) return; const p = at(e); show.current.tilt = { x: (p.x / p.w) * 2 - 1, y: (p.y / p.h) * 2 - 1 } }}
        onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilt = null }} />
      <div className="sr-only">{live.map(b => <button key={b.id} type="button" tabIndex={-1} onClick={() => onTap(b.id)}>Bubble {b.text}</button>)}</div>
    </>
  )
}

/** The row under the tank: the hint, and the switch for looking round by tilting, on a phone that can. */
export function PopHint({ show, children }: { show: RefObject<PopShow | null>; children: ReactNode }) {
  const calm = !!useReducedMotion(), tilt = useTilt(p => { if (show.current) show.current.tilt = p }, calm)
  return (
    <div className="relative mt-2 h-6 text-center text-xs font-bold text-muted">
      {children}
      {/* Small, but with a finger's worth of room round it. */}
      {tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }}
        className={`absolute right-0 top-0 h-6 rounded-full border-2 border-line px-2.5 before:absolute before:-inset-x-2 before:-bottom-4 before:-top-1 before:content-[''] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}>
        <span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span>
      </button>}
    </div>
  )
}

/** What waits in the small tank on the start screen: 21 and 49 are in the 7 times table, 24 and 50 are not. */
const FIRST: readonly (readonly [n: number, golden?: boolean])[] = [[21], [24], [49, true], [50]]
const SMALL = 190
/** The start screen's tank. It is only a picture. */
export function PopIntro({ held }: { held: boolean }) {
  const show = useRef<PopShow | null>(null)
  const { cv } = usePopShow(show, { h: SMALL, held, onStart: s => { s.stock(5); FIRST.forEach(([n, golden], i) => s.rise({ id: i, text: String(n), golden: !!golden, size: SIZE, x: 14 + i * 24, rest: 60, at: performance.now(), dur: 1e9 }, { x: ((14 + i * 24) / 100) * s.w, y: i % 2 ? 58 : 48 })) } })
  return <div className="mt-4 overflow-hidden rounded-3xl border-[3px] border-line" style={{ height: SMALL }}><canvas ref={cv} role="img" aria-label="A tank with a small sea creature in every bubble. The bubbles say 21, 24, 49 and 50." className="block size-full" /></div>
}
