import { PALETTE } from './ui'

/**
 * A tiny Trace board for the Home card: the How to play's letters with PLANET
 * traced across them, its tiles gold and the line showing in the gaps. Kept
 * apart from the game so Home doesn't load it.
 */
const LETTERS = 'platencat'
const PATH = [0, 1, 2, 5, 4, 3]
const T = 15, G = 3
const at = (i: number) => `${(i % 3) * (T + G) + T / 2},${Math.floor(i / 3) * (T + G) + T / 2}`
const SIZE = 3 * T + 2 * G

export default function MiniTrace() {
  const [sun, sunSide] = PALETTE.sun
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: SIZE, height: SIZE }}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full">
        <polyline points={PATH.map(at).join(' ')} fill="none" stroke={sunSide} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="relative grid grid-cols-3" style={{ gap: G }}>
        {[...LETTERS].map((c, i) => (
          <span key={i} className="grid place-items-center rounded-[4px] font-display text-[9px] font-bold uppercase leading-none text-deep"
            style={{ width: T, height: T, background: PATH.includes(i) ? sun : 'rgba(255,255,255,.85)', boxShadow: `0 1.5px 0 ${PATH.includes(i) ? sunSide : 'rgba(0,0,0,.15)'}` }}>{c}</span>
        ))}
      </span>
    </span>
  )
}
