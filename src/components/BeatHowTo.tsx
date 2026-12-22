import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { QuestionCard, XyloStage } from './BeatPieces'
import type { Shot } from '../lib/howto'
import { rowY } from '../lib/beatTables'
import { BEAT_HOWTO, DEMO_HITS, DEMO_LEVEL, DEMO_ROWS, type BeatDemo, type BeatStep, type BeatTarget } from '../lib/beatTablesHowto'

/** Beat Tables' How to play: the steps in src/lib/beatTablesHowto.ts, drawn on the game's own xylophone stage. */
export default function BeatHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BeatDemo, BeatTarget, BeatStep> title="Beat Tables" steps={BEAT_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: BeatStep, { demo }: Shot<BeatDemo, BeatTarget>, aim: Aim<BeatTarget>, still: boolean) {
  const rows = DEMO_ROWS.map((r, i) => ({ i, y: rowY(DEMO_LEVEL, DEMO_HITS[i], i, demo.t), opts: r.opts, lane: r.lane, mark: demo.marks[i], hitLane: demo.hitLanes[i] }))
    .filter(r => r.y > -0.15 && r.y < 1.3)
  const next = demo.marks.findIndex(m => m === 'open')
  return (
    <div style={{ minHeight: 360 }}>
      <div className="mb-2 flex min-h-12 items-center justify-between">
        <div className="flex items-center gap-1">
          <Mascot mood={demo.pi} size={44} />
          <span className="num font-display text-base font-bold text-orange-d">{demo.combo > 1 ? `${demo.combo} in a row` : ''}</span>
        </div>
        <QuestionCard k={next} text={next >= 0 ? DEMO_ROWS[next].q : '—'} still={still} />
      </div>
      <XyloStage rows={rows} keys={demo.keys} said={demo.said} onTap={() => {}} height={290} still={still} aim={l => aim(`key${l}`)} />
    </div>
  )
}
