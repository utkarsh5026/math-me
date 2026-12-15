import { PALETTE, type Tone } from './ui'

/** Hive's petal colours, slot by slot from the top, clockwise. Kept here so Home can draw the flower without loading the game. */
export const PETALS: Tone[] = ['pink', 'sky', 'mint', 'lilac', 'orange', 'lime']

/** A tiny flower for the Home card. */
export default function MiniFlower() {
  return (
    <span aria-hidden className="relative block size-14 shrink-0">
      {PETALS.map((t, i) => {
        const a = (i * Math.PI) / 3 - Math.PI / 2
        return <span key={t} className="absolute left-1/2 top-1/2 -ml-2.5 -mt-2.5 size-5 rounded-full" style={{ background: PALETTE[t][0], boxShadow: `0 2px 0 ${PALETTE[t][1]}`, transform: `translate(${Math.cos(a) * 18}px, ${Math.sin(a) * 18}px)` }} />
      })}
      <span className="absolute left-1/2 top-1/2 -ml-3 -mt-3 size-6 rounded-full bg-white/90" />
    </span>
  )
}
