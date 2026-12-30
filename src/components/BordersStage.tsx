import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { tally, type Board } from '../lib/borders'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { BordersShow, showHeight, spotAt, type Aids, type Tell } from './bordersShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/**
 * Borders on a page: the canvas the cake stands on, a finger turned into
 * picks, trades and spins, the sound of every moment, and a real (invisible
 * until focused) button on every square, so a keyboard and a screen reader can
 * play too.
 */

/** What each moment sounds and feels like. The page plays the end, since it knows the stars. */
function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'arrive': sfx.bordersDrop(e.i); break
    case 'pick': sfx.bordersPick(); buzz(6); break
    case 'trade': sfx.bordersTrade(); break
    case 'land': sfx.bordersLand(); buzz(12); if (e.gain > 0) sfx.bordersOurs(); else if (e.gain < 0) sfx.bordersTheirs(); break
    case 'undo': sfx.bordersTrade(); break
    case 'no': sfx.bordersCrumble(); buzz(25); break
    case 'stand': sfx.bordersStand(e.i); buzz(25); break
    case 'group': sfx.bordersGroup(e.full); buzz(e.full ? 12 : 40); break
    case 'drop': sfx.tap(); break
  }
}

const side = (berry: boolean) => (berry ? 'berry' : 'blueberry')

export default function BordersStage({ show, board, map, picked, over, held, aids, said, onTell, onDone }: {
  /** Filled with the running show, so the page can undo and claim. */
  show: RefObject<BordersShow | null>
  board: Board
  /** The areas now, and the square picked up, as the page knows them. */
  map: readonly number[]; picked: number | null
  over: boolean; held: boolean
  aids: Aids
  /** What just happened, for a screen reader. */
  said: string
  onTell: (e: Tell) => void
  /** A tap once the cake is won: straight to the results. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', { n, votes } = board, [first] = useState(() => ({ calm, dark }))
  const hold = useRef(held), tell = useRef(onTell), [at, setAt] = useState(0), box = useRef<HTMLDivElement>(null)
  useEffect(() => { hold.current = held; tell.current = onTell })
  const cv = useShow(show, hold), tilt = useTilt(to => { if (show.current) show.current.lean = to }, calm)

  useEffect(() => {
    const s = new BordersShow({ votes: board.votes, map: board.start, calm: first.calm, dark: first.dark, enter: true, make: makeCanvas, tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [board, show, first])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current?.setAids(aids) }, [show, aids])

  // A finger: tap a square and then its partner, drag one onto the other, or swipe beside the cake to turn the stand.
  const hand = useRef<{ from: number; again: boolean; x: number; far: boolean } | null>(null)
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width } }
  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = show.current
    if (!s || hand.current) return
    if (over) { onDone(); return }
    const { x, y } = spot(e), c = s.cellAt(x, y)
    e.currentTarget.setPointerCapture(e.pointerId)
    hand.current = { from: c, again: c >= 0 && c === s.picked, x, far: false }
    if (c < 0 || c === s.picked) return
    if (s.picked !== null && s.map[s.picked] !== s.map[c]) hand.current = null
    s.tap(c)
  }
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    const s = show.current, h = hand.current
    if (!s || !h) return
    const { x, y, w } = spot(e)
    if (h.from < 0) { s.turn((x - h.x) / w); h.x = x; return }
    if (Math.abs(x - h.x) > 8 || s.cellAt(x, y) !== h.from) h.far = true
    if (h.far) s.drag(x, y)
  }
  const up = (e: PointerEvent<HTMLCanvasElement>, off: boolean) => {
    const s = show.current, h = hand.current
    hand.current = null
    if (!s || !h) return
    if (h.from < 0) { s.turn(null); return }
    s.letGo()
    const { x, y } = spot(e), c = s.cellAt(x, y)
    if (off || s.picked !== h.from) return
    if (c === h.from) { if (h.again) s.pick(null) } else if (h.far && c >= 0 && s.map[c] !== s.map[h.from]) s.trade(h.from, c)
  }
  const key = (e: KeyboardEvent, c: number) => {
    const to = ({ ArrowUp: c - n, ArrowDown: c + n, ArrowLeft: c % n ? c - 1 : -1, ArrowRight: c % n < n - 1 ? c + 1 : -1 } as Record<string, number>)[e.key]
    if (e.key === 'Escape' && picked !== null) { show.current?.pick(null); return }
    if (to === undefined) return
    e.preventDefault()
    if (to >= 0 && to < n * n) { setAt(to); (box.current?.children[to] as HTMLElement).focus() }
  }
  const per = tally(votes, map)

  return (
    <div className="relative mx-auto mt-2 w-full max-w-[min(440px,56svh)] select-none">
      <canvas ref={cv} role="img" aria-label={`A ${n} by ${n} cake cut into ${n} areas. Berries win ${per.filter(b => b * 2 > n).length}.`}
        onPointerDown={down} onPointerMove={move} onPointerUp={e => up(e, false)} onPointerCancel={e => up(e, true)}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'none' }} />
      {!over && <div ref={box}>
        {votes.map((berry, c) => {
          const p = spotAt(n, c), a = map[c]
          return <button key={c} type="button" tabIndex={c === at ? 0 : -1} aria-pressed={c === picked} onFocus={() => setAt(c)} onKeyDown={e => key(e, c)} onClick={() => show.current?.tap(c)}
            aria-label={`Row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}: ${side(berry)}, area ${a + 1}, ${per[a] * 2 > n ? 'berries' : 'blueberries'} lead ${Math.max(per[a], n - per[a])} to ${Math.min(per[a], n - per[a])}`}
            className="pointer-events-none absolute aspect-square -translate-x-1/2 -translate-y-1/2 rounded-2xl opacity-0 outline-none focus-visible:opacity-100 focus-visible:outline-4 focus-visible:outline-ink"
            style={{ left: `${p.left}%`, top: `${p.top}%`, width: `${p.width}%` }} />
        })}
      </div>}
      {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
        className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
        <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
      </button>}
      <div aria-live="polite" className="sr-only">{said}</div>
    </div>
  )
}
