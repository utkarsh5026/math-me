import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { type Board } from '../lib/robots'
import { useTheme } from '../lib/theme'
import { CAST } from './RobotsPieces'
import { TOP, type Mood } from './robotArt'
import { RobotShow, showHeight, spotAt, type Aids, type Tell } from './robotShow'
import { makeCanvas, useShow } from './show/stage'

/**
 * Robots on a page: the canvas the toy room runs on, taps turned into picks
 * and slides, the robots' speech bubbles placed over their heads, and a real
 * (invisible until focused) button on every spot, so a keyboard and a screen
 * reader can play too. The page keeps the feelings and the lines and hands
 * them to the show; the show tells it each moment as it happens.
 */

const WAYS = ['up', 'right', 'down', 'left']

export default function RobotStage({ show, board, pos, sel, spots, held, aids, moods, bubbles, label, onTell, onPick, onMove }: {
  /** Filled with the running show, so the page can slide, pick and undo. */
  show: RefObject<RobotShow | null>
  board: Board
  /** Where the robots are and which is picked, as the page knows it. */
  pos: readonly number[]; sel: number
  spots: readonly { dir: number; to: number }[]
  held: boolean
  aids: Aids
  moods: readonly (Mood | null)[]
  bubbles: readonly { id: number; i: number; text: string }[]
  label: string
  onTell: (e: Tell) => void
  onPick: (i: number) => void
  onMove: (dir: number) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', n = board.n
  // Settled when the board comes up: a later render must never start it over.
  const [first] = useState(() => ({ calm, dark }))
  const hold = useRef(held), tell = useRef(onTell)
  useEffect(() => { hold.current = held; tell.current = onTell })
  const cv = useShow(show, hold)

  useEffect(() => {
    const s = new RobotShow({ board, calm: first.calm, dark: first.dark, make: makeCanvas, tell: e => tell.current(e) })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [board, show, first])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current?.setAids(aids) }, [show, aids])
  useEffect(() => { show.current?.setMoods(moods) }, [show, moods])

  const tap = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = show.current, r = e.currentTarget.getBoundingClientRect()
    if (!s) return
    const x = e.clientX - r.left, y = e.clientY - r.top, i = s.robotAt(x, y)
    if (i >= 0) { onPick(i); return }
    const c = s.cellAt(x, y), at = pos.indexOf(c)
    if (at >= 0) { onPick(at); return }
    const spot = spots.find(q => q.to === c)
    if (spot) onMove(spot.dir)
  }

  return (
    <div className="relative mx-auto mt-3 w-full max-w-[min(460px,62svh)] select-none">
      <canvas ref={cv} role="img" aria-label={label} onPointerDown={tap}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }} />
      {spots.map(s => {
        const p = spotAt(n, s.to)
        return <button key={s.dir} type="button" onClick={() => onMove(s.dir)} aria-label={`Slide ${CAST[sel].name} ${WAYS[s.dir]}`}
          className="pointer-events-none absolute size-11 -translate-x-1/2 -translate-y-1/2 rounded-full opacity-0 outline-none focus-visible:opacity-100 focus-visible:outline-3 focus-visible:outline-ink"
          style={{ left: `${p.left}%`, top: `${p.top}%` }} />
      })}
      <div aria-live="polite" className="pointer-events-none absolute inset-0 z-[8]">
        {bubbles.map(bb => {
          const p = spotAt(n, pos[bb.i] ?? 0, TOP + 0.3), low = p.top < 14
          return <span key={bb.id} className={`absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)] -translate-x-1/2 ${low ? '' : '-translate-y-full'}`}
            style={{ left: `${Math.min(88, Math.max(12, p.left))}%`, top: `${low ? spotAt(n, pos[bb.i] ?? 0).top + 4 : p.top}%` }}><span className="sr-only">{CAST[bb.i].name}: </span>{bb.text}</span>
        })}
      </div>
    </div>
  )
}
