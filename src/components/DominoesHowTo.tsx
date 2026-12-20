import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { CantBtn } from './PuzzleKit'
import { DominoBoard, Tally, TONES, type Piece } from './DominoesPieces'
import { judge } from '../lib/dominoes'
import type { Shot } from '../lib/howto'
import { DOMINOES_HOWTO, fromRows, type DominoesDemo, type DominoesStep, type DominoesTarget } from '../lib/dominoesHowto'

/** Dominoes' How to play: the steps in src/lib/dominoesHowto.ts, drawn with the game's own tray and dominoes. */
export default function DominoesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DominoesDemo, DominoesTarget, DominoesStep> title="Dominoes" steps={DOMINOES_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: DominoesStep, { demo }: Shot<DominoesDemo, DominoesTarget>, aim: Aim<DominoesTarget>, still: boolean) {
  const b = fromRows(step.rows)
  // A domino keeps its colour and key by its squares, so lifting one and laying another animates each on its own.
  const pieces: Piece[] = demo.placed.map(([a, c]) => ({ a, b: c, id: a * 100 + c, tone: TONES[(a + c) % TONES.length] }))
  const v = demo.colours && demo.marked.length ? judge(b, demo.marked) : null
  const left = b.hole.filter(x => !x).length - demo.placed.length * 2
  return (
    <div style={{ minHeight: 340 }}>
      <div className="mb-2 flex min-h-11 items-center justify-between">
        <Mascot mood={demo.pi} size={44} />
        <span className="text-sm font-extrabold text-muted">Left <b className={`num font-display text-lg ${left ? 'text-ink' : 'text-mint-d'}`}>{left}</b></span>
      </div>
      <div className="mx-auto w-[min(100%,12rem)] rounded-3xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
        <DominoBoard board={b} pieces={pieces} pending={demo.pending} colours={demo.colours} won={demo.won} still={still}
          marked={demo.marked.length && !v ? new Set(demo.marked) : null}
          lit={v ? { many: new Set(v.many), few: new Set(v.few) } : null}
          square={i => aim(`s${i}`)} />
      </div>
      {step.cant && <div className="mt-3">
        {v
          ? <Tally many={Math.min(demo.tally, v.many.length)} few={Math.min(demo.tally, v.few.length)} dark={v.dark} whole still={still} />
          : demo.marking
            ? <div className="grid grid-cols-2 gap-2">
                <span ref={aim('whole')} className="grid"><Btn tone="sky" depth={4} className="px-2 py-2.5 text-base">Whole board</Btn></span>
                <span ref={aim('check')} className="grid"><Btn tone="coral" depth={4} className="px-2 py-2.5 text-base">Check</Btn></span>
              </div>
            : <span ref={aim('cant')} className="grid"><CantBtn onClick={() => {}} /></span>}
      </div>}
    </div>
  )
}
