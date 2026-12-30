import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { clock, cooking, FOOD, nextOf, STATION_NAME, type Board, type State, type Station } from '../lib/kitchen'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { KitchenShow, showHeight, type Tell } from './kitchenShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'

/**
 * Kitchen on a page: the canvas, a finger turned into dishes and stations, and
 * the sound of every moment. The tickets under it are real buttons, so a
 * keyboard and a screen reader play with those.
 */

function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'send': buzz(8); break
    case 'on': sfx.kitchenOn(e.m); break
    case 'chop': sfx.kitchenChop(); break
    case 'off': sfx.kitchenDing(e.n, e.ready); if (e.ready) buzz(15); break
    case 'busy': sfx.kitchenNo(); buzz(25); break
    case 'wait': case 'cooking': case 'ready': sfx.tap(); break
    case 'undo': sfx.kitchenRewind(); break
    case 'served': if (e.how === 'late') sfx.kitchenLate(); else sfx.kitchenServed(e.how === 'best'); buzz(e.how === 'best' ? 60 : 30); break
  }
}

export default function KitchenStage({ show, board: b, state, now, held, glow, onTell, onStation, said }: {
  /** Filled with the running show, so the page can wait, undo and claim. */
  show: RefObject<KitchenShow | null>
  board: Board; state: State; now: number; held: boolean; glow: Station | null
  onTell: (e: Tell) => void; onStation: (m: Station) => void
  /** What just happened, for a screen reader. */
  said: string
}) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), still = useRef(held)
  if (!show.current) show.current = new KitchenShow({ kitchen: b, dark, calm, enter: true, make: makeCanvas })
  const cv = useShow(show, still)
  useEffect(() => { still.current = held }, [held])
  useEffect(() => { show.current!.tell = e => { play(e); onTell(e) } })
  useEffect(() => { show.current!.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current!.light(glow) }, [show, glow, state])
  return (
    <div className="mx-auto mt-2 w-full max-w-[min(440px,54svh)] select-none">
      <canvas ref={cv} role="img" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }}
        aria-label={`A kitchen at ${clock(b, now)}. ${b.dishes.map((f, d) => { const j = cooking(state.log, d, now); return `${FOOD[f].name} ${j ? `is at the ${STATION_NAME[j.m]}` : nextOf(b, state.log, d) === undefined ? 'is ready' : 'is waiting'}` }).join(', ')}.`}
        onPointerDown={e => {
          const r = e.currentTarget.getBoundingClientRect(), at = show.current!.under(e.clientX - r.left, e.clientY - r.top, r.width)
          if (at && 'dish' in at) show.current!.tap(at.dish); else if (show.current!.moving || show.current!.served) show.current!.hurry(); else if (at) onStation(at.station)
        }}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" />
      <div aria-live="polite" className="sr-only">{said}</div>
    </div>
  )
}
