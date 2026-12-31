import { LayoutGroup } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { BuddyFace } from './buddies/Buddy'
import { feelOf } from './buddies/faces'
import { Bowl, Mound } from './NimPieces'
import { moundRows } from '../lib/nim'
import type { Shot } from '../lib/howto'
import { NIM_HOWTO, type NimDemo, type NimStep, type NimTarget } from '../lib/nimHowto'

/** Nim's How to play: the steps in src/lib/nimHowto.ts, drawn with the game's own candies, mounds and bowls. */
export default function NimHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<NimDemo, NimTarget, NimStep> title="Nim" steps={NIM_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 26
const noop = () => {}

function Board(step: NimStep, { demo: d, taps }: Shot<NimDemo, NimTarget>, aim: Aim<NimTarget>, still: boolean) {
  const rise = SIZE * 0.78
  const height = (moundRows(Math.max(...step.start.heaps)) - 1) * rise + SIZE + 8
  const popped = still || !d.batch.length ? -1 : Number(d.batch[0].split('-')[0])
  // Candies fly between mound and bowl by layoutId. A new loop (no taps yet) gets fresh ids, so they don't fly back.
  const group = `nim-howto-${NIM_HOWTO.indexOf(step)}-${taps ? 1 : 0}`
  return (
    <div style={{ minHeight: 300 }}>
      <LayoutGroup id={group}>
        <div className="flex items-center gap-3">
          <BuddyFace who="ip" feel={feelOf(d.pi)} size={64} />
          <div className="flex min-h-16 flex-1 items-center rounded-2xl bg-soft px-3 py-2 font-bold">{d.said}</div>
        </div>
        <div className="ml-auto mt-3 w-1/2"><Bowl ids={[...d.bowls.pi]} label="Ip's bowl" batch={[...d.batch]} size={SIZE} /></div>
        <div className="mt-3 flex items-end justify-center gap-5">
          {d.heaps.map((size, hi) => {
            const ids = Array.from({ length: size }, (_, i) => `${hi}-${i}`)
            return <Mound key={hi} heap={hi} ids={ids} size={SIZE} height={height} disabled popped={popped === hi} still={still}
              lit={i => !!d.taking && d.taking.heap === hi && i >= d.taking.from} taker={d.taking?.who ?? null} coach={null}
              onTap={noop} candyRef={i => aim(`h${hi}c${i}`)} />
          })}
        </div>
        <div className="mt-3 w-1/2"><Bowl ids={[...d.bowls.you]} label="Your bowl" batch={[...d.batch]} size={SIZE} /></div>
      </LayoutGroup>
    </div>
  )
}
