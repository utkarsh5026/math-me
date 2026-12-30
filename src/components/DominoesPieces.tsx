import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Card } from './ui'
import { DominoShow, showHeight, type Options } from './dominoShow'
import { paint } from './show/stage'
import type { Board } from '../lib/dominoes'
import { useTheme } from '../lib/theme'

/** Dominoes' pieces around the tray, shared by the page and its How to play: one moment of the tray held still, and the count card for a proof. */

/** The game's own tray, holding one moment still: for the results cards, and How to play with reduced motion. */
export function DominoStill({ board, pose, label }: { board: Board; pose: Options['pose']; label: string }) {
  const cv = useRef<HTMLCanvasElement>(null), dark = useTheme() === 'dark'
  useEffect(() => { paint(cv.current, new DominoShow({ board, pose, dark, calm: true })) })
  return <canvas ref={cv} role="img" aria-label={label} className="block w-full rounded-2xl" style={{ aspectRatio: `1000 / ${showHeight(1000, board)}` }} />
}

/** The count under the board during a proof: the bigger colour against the partners it touches. */
export function Tally({ many, few, dark, whole, still = false }: { many: number; few: number; dark: boolean; whole: boolean; still?: boolean }) {
  const reduce = !!useReducedMotion() || still
  const big = dark ? 'DARK' : 'LIGHT', small = dark ? 'LIGHT' : 'DARK'
  const cell = (label: string, n: number, bg: string) => (
    <div className="rounded-2xl p-2" style={{ background: bg }}>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <motion.div key={n} initial={reduce ? false : { scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 15 }}
        className="num font-display text-3xl font-bold">{n}</motion.div>
    </div>
  )
  return (
    <Card className="p-3">
      <div className="grid grid-cols-2 gap-3 text-center">
        {cell(whole ? `${big} SQUARES` : `${big} HERE`, many, 'color-mix(in srgb, var(--color-coral) 22%, transparent)')}
        {cell(whole ? `${small} SQUARES` : `${small} THEY TOUCH`, few, 'color-mix(in srgb, var(--color-sun) 30%, transparent)')}
      </div>
    </Card>
  )
}
