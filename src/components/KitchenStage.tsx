import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { clock, cooking, FOOD, nextOf, STATION_NAME, type Board, type State, type Station } from '../lib/kitchen'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { KitchenScene, sceneHeight, type Tell } from './kitchenScene'
import { makeCanvas, mayPlay, useShow } from './show/stage'

/**
 * Kitchen on a page: the canvas, a finger that taps, throws, pokes and looks
 * round, and the sound of every moment. The tickets under it are real buttons, so a
 * keyboard and a screen reader play with those.
 */

function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'send': sfx.kitchenFly(); buzz(8); break
    case 'on': sfx.kitchenOn(e.m); break
    case 'chop': sfx.kitchenChop(); break
    case 'beat': sfx.kitchenBeat(e.n, ...e.who); break
    case 'grab': sfx.kitchenGrab(); break
    case 'drop': sfx.kitchenDrop(); break
    case 'wrong': sfx.kitchenSpit(); buzz(25); break
    case 'poke': sfx.kitchenPoke(); buzz(8); break
    case 'pop': sfx.kitchenPop(); break
    case 'stack': sfx.kitchenStack(e.n); buzz(20); break
    case 'bang': sfx.kitchenBang(); buzz(20); break
    case 'off': sfx.kitchenDing(e.n, e.ready); if (e.ready) buzz(15); break
    case 'busy': sfx.kitchenNo(); buzz(25); break
    case 'wait': case 'cooking': case 'ready': sfx.tap(); break
    case 'undo': sfx.kitchenRewind(); break
    case 'served': if (e.how === 'late') sfx.kitchenLate(); else sfx.kitchenServed(e.how === 'best'); buzz(e.how === 'best' ? 60 : 30); break
  }
}

export default function KitchenStage({ show, board: b, state, now, held, glow, onTell, onStation, said }: {
  /** Filled with the running show, so the page can wait, undo and claim. */
  show: RefObject<KitchenScene | null>
  board: Board; state: State; now: number; held: boolean; glow: Station | null
  onTell: (e: Tell) => void; onStation: (m: Station) => void
  /** What just happened, for a screen reader. */
  said: string
}) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), still = useRef(held), finger = useRef<number | null>(null)
  if (!show.current) show.current = new KitchenScene({ kitchen: b, dark, calm, enter: true, make: makeCanvas })
  const cv = useShow(show, still), flat = show.current.flat
  useEffect(() => { still.current = held; show.current!.held = held }, [show, held])
  useEffect(() => { show.current!.tell = e => { play(e); onTell(e) } })
  useEffect(() => { show.current!.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current!.light(glow) }, [show, glow, state])
  // A finger that lands on a dish picks it up; anywhere else it can still scroll the page.
  useEffect(() => {
    const c = cv.current
    if (!c) return
    const on = (e: TouchEvent) => { const r = c.getBoundingClientRect(), t = e.touches[0]; if (e.touches.length === 1 && show.current!.grabs((t.clientX - r.left) / r.width, (t.clientY - r.top) / r.height)) e.preventDefault() }
    c.addEventListener('touchstart', on, { passive: false })
    return () => c.removeEventListener('touchstart', on)
  }, [cv, show])
  const at = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  return (
    <div className="mx-auto mt-2 w-full max-w-[min(440px,54svh)] select-none">
      <canvas ref={cv} role="img" style={{ aspectRatio: `1000 / ${sceneHeight(1000, flat)}`, touchAction: flat ? 'manipulation' : 'pan-y' }}
        aria-label={`A kitchen at ${clock(b, now)}. ${b.dishes.map((f, d) => { const j = cooking(state.log, d, now); return `${FOOD[f].name} ${j ? `is at the ${STATION_NAME[j.m]}` : nextOf(b, state.log, d) === undefined ? 'is ready' : 'is waiting'}` }).join(', ')}.`}
        onPointerDown={e => {
          const s = show.current!
          if (!s.flat) { if (finger.current !== null) return; finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); s.down(...at(e)); return }
          const r = e.currentTarget.getBoundingClientRect(), hit = s.core.under(e.clientX - r.left, e.clientY - r.top, r.width)
          if (hit && 'dish' in hit) s.tap(hit.dish); else if (s.moving || s.served) s.hurry(); else if (hit) { sfx.tap(); onStation(hit.station) }
        }}
        onPointerMove={e => { if (!flat && (finger.current === null || finger.current === e.pointerId)) show.current!.drags(...at(e)) }}
        onPointerUp={e => { if (finger.current === e.pointerId) { finger.current = null; show.current!.up(...at(e)) } }}
        onPointerCancel={e => { if (finger.current === e.pointerId) { finger.current = null; show.current!.cancel() } }}
        onPointerLeave={() => show.current!.leave()}
        className="block w-full cursor-grab rounded-3xl shadow-[0_6px_0_var(--color-side)]" />
      <div aria-live="polite" className="sr-only">{said}</div>
    </div>
  )
}
