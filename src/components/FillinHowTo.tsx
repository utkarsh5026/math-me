import HowTo, { type Aim } from './HowTo'
import { CardStrip, Grid, Progress } from './FillinPieces'
import type { Shot } from '../lib/howto'
import { boardFromRows, gapsFor, unplaced } from '../lib/fillin'
import { DEMO_ROWS, FILLIN_HOWTO, type FillDemo, type FillStep, type FillTarget } from '../lib/fillinHowto'

/** Fill-in's How to play: the steps in src/lib/fillinHowto.ts, drawn with the game's own grid and cards. */
export default function FillinHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<FillDemo, FillTarget, FillStep> title="Fill-in" steps={FILLIN_HOWTO} board={Board} onClose={onClose} />
}

const board = boardFromRows('easy', DEMO_ROWS)

const LINE: Record<FillDemo['pi'], string> = {
  focus: 'Pick a card',
  oops: 'The crossing letter disagrees',
  correct: 'In it goes',
  party: 'Every word is in',
}

function Board(_step: FillStep, { demo, taps }: Shot<FillDemo, FillTarget>, aim: Aim<FillTarget>, still: boolean) {
  const glow = new Set(demo.card ? gapsFor(board, demo.placed, demo.card) : [])
  const got = Object.keys(demo.placed).length
  const line = demo.card && demo.pi === 'focus' ? `${demo.card.toUpperCase()} fits ${glow.size === 1 ? 'one gap' : `${glow.size} gaps`}` : LINE[demo.pi]
  return (
    <div style={{ minHeight: 330 }} className="flex flex-col gap-3">
      <Progress got={got} total={board.slots.length} pi={{ mood: demo.pi }} size={40} />
      <Grid board={board} placed={demo.placed} glow={glow} size={38} still={still}
        clash={demo.clash.length ? { cells: demo.clash, n: demo.shake } : null}
        landed={still || demo.card || demo.last === null ? null : { id: demo.last, n: taps }}
        aimGap={id => aim(`gap${id}`)} label="The demo grid" />
      <p className="text-center text-sm font-bold text-muted">{line}</p>
      <CardStrip words={unplaced(board, demo.placed)} card={demo.card} aim={w => aim(`card${w}`)} wrap />
    </div>
  )
}
