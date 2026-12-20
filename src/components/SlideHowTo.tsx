import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Btn } from './ui'
import { Gap, LastTile, ROW_COLOURS, Stat, Tile } from './SlidePieces'
import type { Shot } from '../lib/howto'
import { SLIDE_HOWTO, type SlideDemo, type SlideStep, type SlideTarget } from '../lib/slideHowto'

/** Slide's How to play: the steps in src/lib/slideHowto.ts, drawn with the game's own tiles, gap and stat chips. */
export default function SlideHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<SlideDemo, SlideTarget, SlideStep> title="Slide" steps={SLIDE_HOWTO} board={Board} onClose={onClose} />
}

/** The board's side, padding included; the same for every step so the sheet keeps its height. */
const SIDE = 208, GAP = 10
/** Text size for this small board: the game's sizes, a step down to match the smaller tiles. */
const FONT = { numbers: { 2: 'text-5xl', 3: 'text-3xl' }, maths: { 2: 'text-3xl', 3: 'text-xl' } } as Record<string, Record<number, string>>
const noop = () => {}

function Board(step: SlideStep, { demo: d }: Shot<SlideDemo, SlideTarget>, aim: Aim<SlideTarget>, still: boolean) {
  const n = step.n, maths = !!step.sums
  // The inner area, as the game's board leaves it: p-2 on three sides and pb-3 at the bottom.
  const w = SIDE - 16, h = SIDE - 20
  const cw = (w - GAP * (n - 1)) / n, ch = (h - GAP * (n - 1)) / n
  const xy = (pos: number) => ({ x: (pos % n) * (cw + GAP), y: Math.floor(pos / n) * (ch + GAP) })
  const gapAt = d.board.indexOf(0)
  const inLine = (pos: number) => pos !== gapAt && (Math.floor(pos / n) === Math.floor(gapAt / n) || pos % n === gapAt % n)
  const tiles = Array.from({ length: n * n - 1 }, (_, i) => i + 1)

  return (
    <div style={{ minHeight: 368 }}>
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="MOVES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text="light-dark(#8a5a00, #ffc83d)" bump={still ? 0 : d.moves}>{d.moves}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{d.won ? d.moves : '–'}</Stat>
      </div>
      <div className="relative mx-auto w-fit">
        <div className="pointer-events-none absolute -top-7 -right-6 z-10"><Mascot mood={d.pi} size={48} /></div>
        <div className="rounded-2xl bg-soft p-2 pb-3 shadow-[inset_0_3px_0_var(--color-side)]" style={{ width: SIDE, height: SIDE }}>
          <div className="relative h-full w-full">
            {!d.won && <Gap at={xy(gapAt)} w={cw} h={ch} />}
            {tiles.map(v => {
              const pos = d.board.indexOf(v), home = v - 1, p = xy(pos)
              const [face, side, ink] = ROW_COLOURS[Math.floor(home / n)]
              const train = d.moved.indexOf(v)
              return (
                <Tile key={`${n}-${v}`} pos={pos} x={p.x} y={p.y} w={cw} h={ch} dragging={false} delay={train >= 0 ? train * 0.035 : 0}
                  face={face} side={side} ink={ink} movable={!d.won && inLine(pos)}
                  // A tile that lands home pops, as in the game; on Maths that would give the value away, so it doesn't.
                  fxKey={still ? 0 : d.moves} shake={false} pop={!maths && train >= 0 && pos === home} hop={null}
                  wave={d.won ? (Math.floor(home / n) + (home % n)) * 0.06 : null}
                  label={maths ? `${step.sums![v]}, worth ${v}` : `Tile ${v}`} className={`num font-bold leading-none ${FONT[maths ? 'maths' : 'numbers'][n]}`}
                  onKey={noop} btnRef={aim(`t${v}`)}>
                  {maths ? step.sums![v] : v}
                </Tile>
              )
            })}
            {d.won && <LastTile n={n} at={xy(n * n - 1)} w={cw} h={ch} still={still} />}
          </div>
        </div>
        {maths && (
          <div className="mt-4 flex">
            <Btn tone="white" onClick={noop} className="flex-1 whitespace-nowrap px-3 text-base"><Icon name="lightbulb" size={20} className="mr-1 inline" />Show values</Btn>
          </div>
        )}
      </div>
    </div>
  )
}
