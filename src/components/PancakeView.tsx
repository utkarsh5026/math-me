import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useBuddies } from './buddies/useBuddies'
import { boxOn, picnicShape } from './pancakePlace'
import { showHeight, type PancakeShow } from './pancakeShow'
import { useShow } from './show/stage'
import { useTheme } from '../lib/theme'
import bin from './pancakePicnic.bin?url'
import crumb from './pancake-crumb.webp'
import gingham from './pancake-gingham.webp'

/** The 3D picnic's own code, models and pictures, fetched with Pi the first time somebody plays. */
const picnic = async () => {
  const [m] = await Promise.all([import('./pancakePicnic'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('crumb', crumb), p.loadPicture('gingham', gingham)]))])
  return m
}
/** How long an empty sky is shown while the picnic is fetched. After that you can play the flat one until it comes. */
const WAIT_MS = 1500

/** What a finger does: which place it is on (null is off the stack), and whether it is only passing over. */
export interface Touch { down(k: number | null): void; move(k: number | null): void; up(k: number | null): void; off(): void }

/**
 * A running PancakeShow as a picture: the 3D picnic (pancakePicnic.ts), or the
 * flat one where 3D can't be shown and while it is on its way. The game under
 * it is the same, so one can take over from the other in the middle of a flip.
 * The page and How to play both show their stack with this.
 */
export default function PancakeView({ game, held = false, touch, className = '', children }: { game: PancakeShow; held?: boolean; touch?: Touch; className?: string; /** What lies over the picture. */ children?: ReactNode }) {
  const dark = useTheme() === 'dark', n = game.stack.length, [late, setLate] = useState(false), now = useRef(game)
  const { canvas, show, live, failed } = useBuddies((_, m) => new m.PancakePicnic(now.current), { now: true, dark, held, also: picnic })
  useEffect(() => { now.current = game; show?.take(game) }, [show, game])
  useEffect(() => { if (held) return; const t = window.setTimeout(() => { setLate(true) }, WAIT_MS); return () => { clearTimeout(t) } }, [held])
  const flat = !live && (failed || late)
  const on = (row: (x: number, y: number) => number | null | undefined) => {
    if (!touch) return { className: 'pointer-events-none' }
    const at = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return row(e.clientX - r.left, e.clientY - r.top) ?? null }
    return {
      onPointerDown: (e: PointerEvent) => { const k = at(e); if (k !== null) e.currentTarget.setPointerCapture(e.pointerId); touch.down(k) },
      onPointerMove: (e: PointerEvent) => { if (e.buttons || e.pointerType === 'mouse') touch.move(at(e)) },
      onPointerUp: (e: PointerEvent) => { touch.up(at(e)) }, onPointerCancel: () => { touch.off() },
      onPointerLeave: (e: PointerEvent) => { if (!e.buttons && e.pointerType === 'mouse') touch.off() },
      className: 'cursor-pointer touch-none select-none',
    }
  }
  const { className: feel, ...hand } = on((x, y) => show?.rowAt(x, y))
  return (
    <div className={`relative overflow-hidden rounded-3xl ${className}`} style={{ aspectRatio: `1 / ${picnicShape(n)}`, background: dark ? 'linear-gradient(#2f2f66, #6d5a93)' : 'linear-gradient(#a9dcff, #e6f6ff)' }}>
      {flat && <Flat game={game} held={held} {...on((x, y) => game.rowAt(x, y))} />}
      {/* The canvas stays put under the flat one, unseen, so the picnic can take over whenever it comes. */}
      {!failed && <canvas ref={canvas} aria-hidden {...hand} className={`absolute inset-0 size-full ${feel} ${live ? '' : 'pointer-events-none opacity-0'}`} />}
      {children}
    </div>
  )
}

function Flat({ game, held, className = '', ...hand }: { game: PancakeShow; held: boolean; className?: string }) {
  const show = useRef(game), hold = useRef(held), n = game.stack.length
  useEffect(() => { show.current = game; hold.current = held })
  return <canvas ref={useShow(show, hold)} aria-hidden {...hand} className={`mx-auto block h-full ${className}`} style={{ aspectRatio: `1000 / ${showHeight(1000, n)}` }} />
}

/** Every pancake as a button lying over its picture, for a keyboard or a screen reader. Fingers go through to the canvas. */
export function PancakeKeys({ stack, onLift, onFlip }: { stack: readonly number[]; onLift: (k: number | null) => void; onFlip: (k: number) => void }) {
  const walk = (e: KeyboardEvent) => {
    const way = e.key === 'ArrowDown' ? 'nextElementSibling' : e.key === 'ArrowUp' ? 'previousElementSibling' : null
    if (!way) return
    e.preventDefault(); (e.currentTarget[way] as HTMLElement | null)?.focus()
  }
  return (
    <div role="group" aria-label="The stack, from the top" className="pointer-events-none absolute inset-0">
      {stack.map((v, j) => {
        const b = boxOn(stack, j)
        return <button key={j} type="button" onKeyDown={walk} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) onLift(j) }} onBlur={() => { onLift(null) }} onClick={() => { onFlip(j) }}
          aria-label={`Pancake ${v}, ${j ? `number ${j + 1} from the top. Flip it with the ${j} above it` : 'on top. Flipping only this one changes nothing'}`}
          className="absolute rounded-xl" style={{ left: `${b.left}%`, top: `${b.top}%`, width: `${b.width}%`, height: `${b.height}%` }} />
      })}
    </div>
  )
}
