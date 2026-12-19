import { useRef, useState, type PointerEvent } from 'react'
import { centre, CELL, R } from './SumTrailPieces'
import { N, step } from '../lib/sumtrail'
import { sfx } from '../lib/sound'

/**
 * Drawing a Sum Trail line with a finger, mouse or pen, shared by the climb
 * and the ladder: press on a number, slide onto touching ones, lift. Every
 * number the pen reaches goes through the game's own `step`, so going past the
 * target snaps the line (`onOver`) and drawing back undoes one number. A palm
 * resting on the screen while a pen draws is ignored.
 */
export function useTrailPen({ board, target, locked, onLift, onOver, onPress, onStep }: {
  board: readonly number[]; target: number
  /** True while the board can't be drawn on (a clear in progress, the run over). */
  locked: () => boolean
  /** The pen lifted, with the cells drawn in order. */
  onLift: (chain: number[]) => void
  /** The line went past the target. */
  onOver: () => void
  onPress?: () => void
  /** A number joined the line. */
  onStep?: (chain: number[]) => void
}) {
  const SIZE = N * CELL
  const [chain, setChainState] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const penSeen = useRef(false)
  const setChain = (c: number[]) => { chainRef.current = c; setChainState(c) }
  const clear = () => { setChain([]); setTip(null) }

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  // Only the inner part of a bubble counts, so cutting a corner between two bubbles doesn't grab a diagonal by accident.
  const hit = (p: { x: number; y: number }) => board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') penSeen.current = true
    if (e.pointerType === 'touch' && penSeen.current) return
    if (active.current !== null || locked()) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    onPress?.()
    setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p)
    if (i < 0) return
    const r = step(board, chainRef.current, i, target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; onOver(); return }
    sfx.plink(r.chain.length - 1)
    onStep?.(r.chain)
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    clear()
    onLift(c)
  }
  return { svg, chain, tip, clear, down, move, up }
}
