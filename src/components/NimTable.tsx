import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { H, W, type Who } from './nimArt'
import { NimShow, type Tell } from './nimShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** Nim on a page: the canvas the table runs on, a real button over every sweet, and the sound of every moment. */

/** What each moment sounds and feels like. How it ends is the page's to say: it knows whether Pi coached you. */
function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'hug': sfx.nimHug(); break
    case 'land': sfx.nimLand(e.who === 'you', e.i); buzz(8); break
    case 'gulp': sfx.gulp(); break
    case 'reach': sfx.nimReach(); break
    case 'wait': sfx.nimWait(); buzz(15); break
    case 'bump': sfx.nimBump(); buzz(12); break
    case 'quiet': sfx.nimQuiet(); break
    case 'last': sfx.nimLast(); break
    case 'pop': sfx.nimPop(); break
    case 'bite': sfx.nimBite(); buzz(35); break
    case 'flop': sfx.nimFlop(); buzz(60); break
    case 'took': case 'yours': case 'done': break
  }
}

const candies = (n: number) => `${n} ${n === 1 ? 'candy' : 'candies'}`

export default function NimTable({ show, heaps, first, slip, left, turn, said, held, onTell, children }: {
  /** Filled with the running show, so the page can start the duel and place the coach's glow. */
  show: RefObject<NimShow | null>
  /** The deal, who starts (null: it's the player's to say) and how often Pi slips. */
  heaps: readonly number[]; first: Who | null; slip: number
  /** What is on the plates, whose turn it is and the last move, as the page knows them. */
  left: readonly number[]; turn: Who | null; said: string
  /** How to play is open on top. */
  held: boolean
  onTell: (e: Tell) => void
  /** Laid on your side of the table: who starts. */
  children?: ReactNode
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  // Settled when the heaps are dealt: a later render must never deal them again.
  const [at] = useState(() => ({ calm, dark, heaps, first, slip }))
  // Where the buttons go never changes, so ask a table that isn't running.
  const [spots] = useState(() => { const s = new NimShow({ heaps, first: null, slip: 0, calm: true }); return heaps.map((n, h) => Array.from({ length: n }, (_, i) => s.button(h, i))) })
  const tell = useRef(onTell), still = useRef(held), box = useRef<HTMLDivElement>(null)
  /** The heap last taken from with the keyboard, so the focus isn't lost with the sweet. */
  const keyed = useRef<number | null>(null)
  useEffect(() => { tell.current = onTell; still.current = held })
  const cv = useShow(show, still)

  useEffect(() => {
    const s = new NimShow({ ...at, make: makeCanvas, tell: e => { play(e); tell.current(e) } })
    show.current = s
    // Dealt from the bottom of the page: bring the table into view.
    if ((box.current?.getBoundingClientRect().top ?? 0) < 0) window.scrollTo(0, 0)
    return () => { if (show.current === s) show.current = null }
  }, [show, at])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => {
    if (keyed.current === null || turn !== 'you') return
    const all = [...(box.current?.querySelectorAll<HTMLButtonElement>('button[data-heap]') ?? [])].filter(b => b.dataset.empty === undefined)
    ;(all.filter(b => Number(b.dataset.heap) === keyed.current).at(-1) ?? all[0])?.focus(); keyed.current = null
  }, [turn])

  return (
    // As wide as the screen allows with the title, the levels and the buttons still in view, but never so small that a candy is hard to tap.
    <div ref={box} className="relative mx-auto w-full select-none" style={{ maxWidth: 'min(430px, max(300px, calc((100svh - 315px) / 1.222)))' }}>
      <canvas ref={cv} role="img" onClick={() => show.current?.skip()} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}`, touchAction: 'manipulation' }}
        aria-label={`A table with Pi on the far side. Heaps of ${left.join(', ')}. ${turn === 'you' ? 'Your turn' : turn === 'pi' ? 'Pi’s turn' : ''}`} />
      {left.some(n => n > 0) && left.map((n, h) => spots[h].slice(0, Math.max(1, n)).map((style, i) => (
        <button key={`${h}-${i}`} type="button" data-heap={h} data-empty={n ? undefined : ''} tabIndex={n ? 0 : -1} aria-disabled={turn !== 'you'} className="absolute rounded-full" style={{ ...style, touchAction: 'manipulation' }}
          aria-label={n ? `Heap ${h + 1}: take ${candies(n - i)}, leaving ${i}` : `Heap ${h + 1} is empty`}
          onPointerEnter={() => show.current?.hover(h, i)} onPointerMove={() => show.current?.hover(h, i)} onPointerDown={() => show.current?.hover(h, i)} onPointerLeave={() => show.current?.hover(null)}
          onFocus={() => show.current?.hover(h, i)} onBlur={() => show.current?.hover(null)}
          onClick={e => { if (show.current?.tap(h, i) === 'took') keyed.current = e.detail === 0 ? h : null }} />
      )))}
      {children && <div className="absolute inset-x-[4%] bottom-[12.5%]">{children}</div>}
      <p className="sr-only" aria-live="polite">{said}</p>
    </div>
  )
}
