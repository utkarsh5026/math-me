import { motion } from 'motion/react'
import { useEffect, useMemo } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { edgeXY, Tray, viewW, xy } from './LoopPieces'
import { P, S } from './loopRope'
import { LoopCanvas, useLoopShow } from './LoopStage'
import { PALETTE } from './ui'
import { check, countSolutions, edgeEnds, LINE } from '../lib/loop'
import type { Shot } from '../lib/howto'
import { dotT, edgeT, LOOP_HOWTO, type LoopDemo, type LoopStep, type LoopTarget } from '../lib/loopHowto'
import { useTheme } from '../lib/theme'

/** Loop's How to play: the steps in src/lib/loopHowto.ts, played by the game's own show, silent. */
export default function LoopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LoopDemo, LoopTarget, LoopStep> title="Loop" steps={LOOP_HOWTO} board={Board} onClose={onClose} />
}

/** How wide the board draws, in pixels. */
const WIDTH = 230
/** The two dots of a gap, by number. */
const dots = (w: number, h: number, e: number) => { const [a, z] = edgeEnds(w, h, e); return { a: a[0] * (w + 1) + a[1], z: z[0] * (w + 1) + z[1] } }

function Board(step: LoopStep, { demo }: Shot<LoopDemo, LoopTarget>, aim: Aim<LoopTarget>, still: boolean) {
  return <LoopBoardPic step={step} demo={demo} aim={aim} still={still} />
}

function LoopBoardPic({ step, demo, aim, still }: { step: LoopStep; demo: LoopDemo; aim: Aim<LoopTarget>; still: boolean }) {
  const dark = useTheme() === 'dark'
  const { w, h, clues } = step.board
  const VW = viewW(w), VH = h * S + 2 * P
  const boxed = useMemo(() => (countSolutions(w, h, clues).first ?? []).filter(Boolean).length, [w, h, clues])
  // A piece is drawn from the dot the finger was on, which is the end it isn't on now.
  const from = useMemo(() => demo.marks.map((v, e) => { const { a, z } = dots(w, h, e); return v === LINE ? (demo.held === a ? z : a) : -1 }), [demo.marks]) // eslint-disable-line react-hooks/exhaustive-deps
  const { show, cv } = useLoopShow(step.board, () => ({ marks: step.start.marks, from }))
  useEffect(() => {
    const s = show.current
    if (!s) return
    // Two stars: a middling scoop, so the sweets stay inside this small sheet.
    s.sync(demo.marks, from, check(step.board, demo.marks), 2)
    if (demo.held === null) s.finger = null
    else { const [x, y] = xy(Math.floor(demo.held / (w + 1)), demo.held % (w + 1)); s.finger = { x, y } }
  }, [demo, step.board]) // eslint-disable-line react-hooks/exhaustive-deps
  const pct = (x: number, y: number) => ({ left: `${(x / VW) * 100}%`, top: `${(y / VH) * 100}%` })
  // Hand targets: small boxes over each dot and each gap, so the fingertip lands on them.
  const spot = 'pointer-events-none absolute block size-5 -translate-x-1/2 -translate-y-[60%]'

  return (
    <div style={{ minHeight: 330 }} className="flex flex-col items-center">
      <Tray dark={dark} className="relative" >
        <div className="relative" style={{ width: WIDTH, aspectRatio: `${VW} / ${VH}` }}>
          <LoopCanvas cv={cv} w={w} h={h} />
          {Array.from({ length: (w + 1) * (h + 1) }, (_, i) => {
            const [x, y] = xy(Math.floor(i / (w + 1)), i % (w + 1))
            return <span key={`hd${i}`} ref={aim(dotT(i))} className={spot} style={pct(x, y)} />
          })}
          {demo.marks.map((_, e) => {
            const { x1, y1, x2, y2 } = edgeXY(w, h, e)
            return <span key={`he${e}`} ref={aim(edgeT(e))} className={spot} style={pct((x1 + x2) / 2, (y1 + y2) / 2)} />
          })}
        </div>
      </Tray>
      <div className="mt-3 flex items-center justify-center gap-2">
        <Mascot mood={demo.pi} size={52} />
        {demo.won && <motion.span initial={still ? false : { scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 1.9 }}
          className="rounded-full px-3 py-1 font-display font-bold" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 4px 0 ${PALETTE.sun[1]}` }}>
          {boxed} candies boxed in!
        </motion.span>}
      </div>
    </div>
  )
}
