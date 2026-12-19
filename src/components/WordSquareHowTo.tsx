import HowTo, { type Aim } from './HowTo'
import { flashOf, Progress, SquareGrid, statesOf, TileTray, type Flash } from './WordSquarePieces'
import type { Shot } from '../lib/howto'
import { boardFrom, linesOf, lineKey, makeSqDict, type Line } from '../lib/wordsquare'
import { DEMO_GIVEN, DEMO_ROWS, DEMO_WORDS, WORDSQUARE_HOWTO, type SqDemo, type SqStep, type SqTarget } from '../lib/wordsquareHowto'

/** Word square's How to play: the steps in src/lib/wordsquareHowto.ts, drawn with the game's own grid and tray. */
export default function WordSquareHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<SqDemo, SqTarget, SqStep> title="Word square" steps={WORDSQUARE_HOWTO} board={Board} onClose={onClose} />
}

const board = boardFrom('easy', DEMO_ROWS, DEMO_GIVEN)
// The demo only spells its own six words, so it needs no word list (the test checks these give the same verdicts as the full list).
const dict = makeSqDict(3, DEMO_WORDS, DEMO_WORDS)

const LINE: Record<SqDemo['pi'], string> = {
  focus: 'Pick a tile',
  oops: 'AGN isn’t a word',
  correct: 'That’s a word',
  party: 'Every row and column is a word',
}

function Board(_step: SqStep, { demo, taps }: Shot<SqDemo, SqTarget>, aim: Aim<SqTarget>, still: boolean) {
  const states = statesOf(dict, board, demo.placed)
  const got = Object.values(states).filter(s => s === 'good').length
  // The lines through the square a tile just landed on that it made good or bad flash.
  let flash: Flash = {}
  if (demo.last !== null && !still) {
    const through: Line[] = linesOf(3).filter(l => (l.kind === 'row' ? Math.floor(demo.last! / 3) : demo.last! % 3) === l.i)
    const lit = through.flatMap(l => { const s = states[lineKey(l)]; return s === 'open' ? [] : [{ line: l, kind: s }] })
    flash = flashOf({}, 3, lit, taps)
  }
  const line = demo.sel !== null ? `Now tap a square for ${board.tray[demo.sel].toUpperCase()}` : LINE[demo.pi]
  return (
    <div style={{ minHeight: 360 }} className="flex flex-col gap-3">
      <Progress got={got} total={6} pi={{ mood: demo.pi }} size={40} />
      <SquareGrid board={board} states={states} placed={demo.placed} size={54} still={still} held={demo.sel !== null} flash={flash}
        aimCell={i => aim(`cell${i}`)} label="The demo square" />
      <p className="text-center text-sm font-bold text-muted">{line}</p>
      <TileTray board={board} placed={demo.placed} sel={demo.sel} size={40} still={still} aimTile={t => aim(`tile${t}`)} />
    </div>
  )
}
