import HowTo, { type Aim } from './HowTo'
import { Bench, PictureGrid, ToolSwitch } from './PicturePieces'
import Mascot from './Mascot'
import type { Shot } from '../lib/howto'
import { toBoard } from '../lib/picture'
import { PICTURE_HOWTO, PUP, type PictureDemo, type PictureStep, type PictureTarget } from '../lib/pictureHowto'

/** Picture logic's How to play: the steps in src/lib/pictureHowto.ts, drawn with the game's own jelly board and workbench. */
export default function PictureHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PictureDemo, PictureTarget, PictureStep> title="Picture logic" steps={PICTURE_HOWTO} board={Board} onClose={onClose} />
}

const PUPPY = toBoard(PUP, 'Easy')!
const noop = () => {}

function Board(_: PictureStep, { demo }: Shot<PictureDemo, PictureTarget>, aim: Aim<PictureTarget>, still: boolean) {
  return (
    <div className="grid content-start gap-3" style={{ minHeight: 330 }}>
      <div className="mx-auto w-full max-w-[250px]">
        <PictureGrid board={PUPPY} cells={demo.cells} won={demo.won} lit={demo.bar ? PUPPY.lines[0] : null} aim={i => aim(`c${i}`)} still={still} className="!shadow-none" />
      </div>
      {demo.bar ? <Bench line={PUPPY.lines[0]} cells={demo.cells} end={demo.bar} aim={aim} still={still} /> : (
        <div className="flex items-center justify-center gap-4">
          <Mascot mood={demo.pi} size={64} />
          {demo.won ? <p className="font-display text-xl font-bold">It’s {PUPPY.name}!</p> : <div className="w-48"><ToolSwitch tool={demo.tool} onTool={noop} aimCross={aim('cross')} still={still} /></div>}
        </div>
      )}
    </div>
  )
}
