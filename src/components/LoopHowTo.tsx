import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Candy, Cross, edgeXY, Gumdrop, mid, RAINBOW, ROPE, Rope, S, P, Sweet, Tray, viewW, xy, type SweetState } from './LoopPieces'
import { PALETTE } from './ui'
import { check, countSolutions, CROSS, edgeEnds, LINE, rings } from '../lib/loop'
import type { Shot } from '../lib/howto'
import { dotT, edgeT, LOOP_HOWTO, type LoopDemo, type LoopStep, type LoopTarget } from '../lib/loopHowto'
import { useTheme } from '../lib/theme'

/** Loop's How to play: the steps in src/lib/loopHowto.ts, drawn with the game's own candy pieces, silent. */
export default function LoopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LoopDemo, LoopTarget, LoopStep> title="Loop" steps={LOOP_HOWTO} board={Board} onClose={onClose} />
}

/** How wide the board draws, in pixels. */
const WIDTH = 230

function Board(step: LoopStep, { demo }: Shot<LoopDemo, LoopTarget>, aim: Aim<LoopTarget>, still: boolean) {
  return <LoopBoardPic step={step} demo={demo} aim={aim} still={still} />
}

function LoopBoardPic({ step, demo, aim, still }: { step: LoopStep; demo: LoopDemo; aim: Aim<LoopTarget>; still: boolean }) {
  const dark = useTheme() === 'dark'
  const { w, h, clues } = step.board
  const VW = viewW(w), VH = h * S + 2 * P
  const info = check(step.board, demo.marks)
  const inside = countSolutions(w, h, clues).first ?? clues.map(() => false)
  const ring = rings(w, h, inside)
  const pct = (x: number, y: number) => ({ left: `${(x / VW) * 100}%`, top: `${(y / VH) * 100}%` })
  // Hand targets: small boxes over each dot and each gap, so the fingertip lands on them.
  const spot = 'pointer-events-none absolute block size-5 -translate-x-1/2 -translate-y-[60%]'

  return (
    <div style={{ minHeight: 330 }} className="flex flex-col items-center">
      <Tray dark={dark} className="relative" >
        <div className="relative" style={{ width: WIDTH }}>
          <svg viewBox={`0 0 ${VW} ${VH}`} className="block w-full" aria-hidden>
            {demo.won && inside.map((isIn, i) => {
              if (!isIn) return null
              const r = Math.floor(i / w), c = i % w, [x, y] = mid(r, c)
              return <Candy key={`in${i}`} x={x} y={y} kind={(r * 3 + c * 5) % 4} color={RAINBOW[(r + c * 2) % RAINBOW.length]} delay={still ? 0 : 0.2 + ring[i] * 0.14} bump={0} />
            })}
            {demo.marks.map((v, e) => {
              if (v !== CROSS) return null
              const { x1, y1, x2, y2 } = edgeXY(w, h, e)
              return <Cross key={`x${e}`} x={(x1 + x2) / 2} y={(y1 + y2) / 2} dark={dark} />
            })}
            {demo.marks.map((v, e) => (v === LINE ? <Rope key={`l${e}`} {...edgeXY(w, h, e)} col={ROPE} /> : null))}
            {info.deg.map((deg, i) => {
              const r = Math.floor(i / (w + 1)), c = i % (w + 1), [x, y] = xy(r, c)
              return <Gumdrop key={`d${i}`} x={x} y={y} deg={deg} col={deg ? ROPE : null} dark={dark} />
            })}
            {clues.map((v, i) => {
              if (v === null) return null
              const r = Math.floor(i / w), c = i % w, [x, y] = mid(r, c), k = info.count[i]
              const state: SweetState = k === v ? 'met' : k > v ? 'over' : 'open'
              return <Sweet key={`c${i}`} x={x} y={y} v={v} state={state} dark={dark} hidden={demo.won && inside[i]} />
            })}
          </svg>
          {info.deg.map((_, i) => {
            const [x, y] = xy(Math.floor(i / (w + 1)), i % (w + 1))
            return <span key={`hd${i}`} ref={aim(dotT(i))} className={spot} style={pct(x, y)} />
          })}
          {demo.marks.map((_, e) => {
            const [[r1, c1], [r2, c2]] = edgeEnds(w, h, e)
            const [x1, y1] = xy(r1, c1), [x2, y2] = xy(r2, c2)
            return <span key={`he${e}`} ref={aim(edgeT(e))} className={spot} style={pct((x1 + x2) / 2, (y1 + y2) / 2)} />
          })}
        </div>
      </Tray>
      <div className="mt-3 flex items-center justify-center gap-2">
        <Mascot mood={demo.pi} size={52} />
        {demo.won && <motion.span initial={still ? false : { scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 0.5 }}
          className="rounded-full px-3 py-1 font-display font-bold" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 4px 0 ${PALETTE.sun[1]}` }}>
          {inside.filter(Boolean).length} candies boxed in!
        </motion.span>}
      </div>
    </div>
  )
}
