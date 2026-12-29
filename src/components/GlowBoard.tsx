import { useId, useState, type CSSProperties } from 'react'
import { reach } from '../lib/glow'
import './glow.css'

/**
 * Glow's board: round lights with tiny faces on a night sky, joined by
 * threads. Shared by the Glow page and its How to play (GlowHowTo.tsx), so
 * both play exactly the same pieces and animations.
 *
 * It only draws: the page owns the game. A tap's animations come from `last`
 * (the light just tapped) and `presses` (its parity picks the …0 / …1 copy of
 * each keyframe so the same light re-animates on the next tap). `solved`
 * plays the "good job" ending: every sleepy face, in a wave across the board,
 * opens one eye, winks the other (a curved ^), grins and hops with a sparkle.
 */

/** How long a spark takes to reach a neighbour; the neighbour switches as it lands (matches --glow-land in glow.css). */
export const LAND_MS = 170
/** When the faces start their "good job" wink after a solve; each light adds 70ms per step from the top-left corner (--wd in glow.css). */
export const FACE_MS = 800
/** The good-job wave's delay per step from the top-left corner (row + column); Glow's encore keeps time with it. */
export const WAVE_MS = 70

const pct = (x: number) => `${x * 100}%`
/** Spark direction class for a neighbour 1 to the right or left (up and down depend on the board size). */
const DIR: Record<number, string> = { 1: 'R', [-1]: 'L' }

export interface GlowBoardProps {
  n: number
  board: readonly number[]
  last: number | null
  presses: number
  solved: boolean
  /** The ending's bubble says "Perfect par! Good job!" instead of "Good job!". */
  perfect?: boolean
  /** A light to ring (a hint or Pi's next tap), with what a screen reader hears about it. */
  ring?: number | null
  ringLabel?: string
  /** A row to shade. */
  band?: number | null
  /** Dots on lights tapped an odd number of times, or null for none. */
  odd?: readonly number[] | null
  /** Lights to shade (a quiet pattern: the proof that a board can't be cleared), or null for none. */
  shade?: readonly number[] | null
  /** When the good-job wave reaches each step from the top-left corner, in ms after it starts. */
  waveAt?: (step: number) => number
  /** Changes with every new board, so its lights pop in one after another. */
  deal?: number
  /** Lets How to play's ghost hand point at a light. */
  lightRef?: (pos: number) => (el: HTMLElement | null) => void
  onTap?: (pos: number) => void
  disabled?: boolean
}

export default function GlowBoard({ n, board, last, presses, solved, perfect = false, ring = null, ringLabel = '', band = null, odd = null, shade = null, waveAt = s => s * WAVE_MS, deal = 0, lightRef, onTap, disabled }: GlowBoardProps) {
  const [aim, setAim] = useState<number | null>(null)
  const lit = board.reduce((s, v) => s + v, 0)
  const parity = presses % 2
  const changed = last === null ? [] : reach(last, n)
  // Threads join each light to the one to its right and the one below. A thread glows while you aim at either end.
  const wires = board.flatMap((_, pos) => {
    const r = Math.floor(pos / n), c = pos % n, out: { key: string; hot: boolean; style: CSSProperties }[] = []
    const hot = (q: number) => !solved && aim !== null && (aim === pos || aim === q)
    if (c < n - 1) out.push({ key: `h${pos}`, hot: hot(pos + 1), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), width: pct(1 / n), height: 6, marginTop: -3 } })
    if (r < n - 1) out.push({ key: `v${pos}`, hot: hot(pos + n), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), height: pct(1 / n), width: 6, marginLeft: -3 } })
    return out
  })
  return (
    <div className="relative">
      {solved && <div aria-hidden className="glow-bubble">{perfect ? 'Perfect par! Good job!' : 'Good job!'}</div>}
      <div role="group" aria-label={`Lights, ${n} by ${n}, ${lit} awake${solved ? ', all asleep, and every face winks and grins: good job' : ''}`} onPointerLeave={() => setAim(null)}
        className={`glow-board mx-auto aspect-square w-full max-w-md select-none rounded-2xl${solved ? ' won' : ''}`}>
        <span aria-hidden className="glow-moon" />
        <div className="absolute inset-[3%]">
          {band !== null && <span key={`band-${band}`} aria-hidden className="glow-band" style={{ top: pct(band / n), height: pct(1 / n) }} />}
          {shade?.map(pos => <span key={`shade-${pos}`} aria-hidden className="glow-shade" style={{ left: pct((pos % n) / n), top: pct(Math.floor(pos / n) / n), width: pct(1 / n), height: pct(1 / n), animationDelay: `${(Math.floor(pos / n) + (pos % n)) * 50}ms` }} />)}
          {wires.map(w => <span key={w.key} aria-hidden className={`glow-wire${w.hot ? ' hot' : ''}`} style={w.style} />)}
          {board.map((on, pos) => {
            const r = Math.floor(pos / n), c = pos % n
            const hit = changed.includes(pos), pressed = pos === last
            let cls = `glow-bulb ${on ? 'on' : 'off'}`
            if (hit) cls += ` ${on ? 'ign' : 'out'}${parity} ${pressed ? `press${parity}` : 'late'}`
            if (!solved && pos === aim) cls += ' aim'
            if (solved) cls += ' win'
            if (pos === ring) cls += ' hint'
            // The lights a tap here would flip react while you aim: awake ones look over, sleeping ones stir.
            const near = !solved && aim !== null && aim !== pos && Math.abs(aim - pos) === (Math.floor(aim / n) === r ? 1 : n) ? aim : null
            if (near !== null) cls += ' near'
            return (
              <div key={`${deal}-${n}-${pos}`} className="glow-slot" style={{ left: pct(c / n), top: pct(r / n), width: pct(1 / n), height: pct(1 / n), animationDelay: `${(r + c) * 40}ms` }}>
                <button type="button" ref={lightRef?.(pos)} className={cls} onClick={() => onTap?.(pos)} disabled={disabled}
                  style={{ '--d': `${-((pos * 0.37) % 1.6).toFixed(2)}s`, ...(near !== null ? { '--lx': `${(near % n - c) * 4}px`, '--ly': `${(Math.floor(near / n) - r) * 4}px` } : {}), ...(solved ? { '--wd': `${FACE_MS + waveAt(r + c)}ms`, animationDelay: `${(r + c) * 60 + LAND_MS}ms` } : {}) } as CSSProperties}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }}
                  onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                  aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'awake' : 'asleep'}${odd?.[pos] ? ', tapped an odd number of times' : ''}${shade?.includes(pos) ? ', shaded' : ''}${pos === ring && ringLabel ? `, ${ringLabel}` : ''}`} aria-pressed={!!on}>
                  <span className="fly-hop"><span className="fly-bob"><Face /></span></span>
                  <span aria-hidden className="fly-say fly-pop">!</span><span aria-hidden className="fly-say fly-z">z</span><span aria-hidden className="fly-say fly-star">✦</span>
                  {odd?.[pos] === 1 && <span className="glow-mark" />}
                </button>
              </div>
            )
          })}
          {last !== null && (
            <span key={`ripple-${presses}`} aria-hidden className={`glow-ripple ${board[last] ? 'on' : 'off'}`}
              style={{ left: pct((last % n) / n), top: pct(Math.floor(last / n) / n), width: pct(1 / n), height: pct(1 / n) }} />
          )}
          {last !== null && changed.filter(q => q !== last).map(q => (
            <span key={`${presses}-${q}`} aria-hidden className={`glow-spark ${DIR[q - last] ?? (q - last === n ? 'D' : 'U')}${parity}`}
              style={{ left: pct((last % n) / n), top: pct(Math.floor(last / n) / n), width: pct(1 / n), height: pct(1 / n) }} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** One light: a round glowing blob with a tiny face (dot eyes and a smile awake, closed eyes asleep) that cross-fade, plus the "good job" face (a wink and a grin) it makes on a solve. Colours come from CSS. */
function Face() {
  const halo = useId()
  return (
    <svg className="fly" viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id={halo}><stop offset="0" stopColor="#fff3a6" stopOpacity=".9" /><stop offset=".55" stopColor="#ffc83d" stopOpacity=".35" /><stop offset="1" stopColor="#ffc83d" stopOpacity="0" /></radialGradient>
      </defs>
      <circle className="fly-halo" cx="50" cy="52" r="50" fill={`url(#${halo})`} />
      <circle className="fly-side" cx="50" cy="56" r="34" />
      <circle className="fly-body" cx="50" cy="51" r="34" />
      <ellipse className="fly-shine" cx="37" cy="35" rx="7" ry="4.5" transform="rotate(-30 37 35)" />
      {/* The face shifts a little to look toward a light you aim at (--lx, --ly). */}
      <g className="fly-face">
        <g className="fly-awake">
          <g className="fly-eyes"><circle className="fly-ink" cx="41" cy="50" r="4.2" /><circle className="fly-ink" cx="59" cy="50" r="4.2" /></g>
          <path className="fly-line" d="M45 59 Q50 64 55 59" />
        </g>
        <g className="fly-asleep">
          <g className="fly-shut"><path className="fly-line" d="M36 51 Q41 55 46 51" /><path className="fly-line" d="M54 51 Q59 55 64 51" /></g>
          <ellipse className="fly-ink fly-yawn" cx="50" cy="61" rx="3.6" ry="4.6" />
        </g>
        {/* "Good job!": one eye open, the other winking as a ^ that draws itself on, and a big grin that pops in. Only shown on a solve. */}
        <g className="fly-proud">
          <circle className="fly-ink" cx="41" cy="49" r="4.4" />
          <path className="fly-line proud-wink" d="M54 51 Q59 44 64 51" pathLength={1} />
          <path className="fly-ink proud-grin" d="M40 57 Q50 57 60 57 Q58 69 50 69 Q42 69 40 57 Z" />
        </g>
      </g>
    </svg>
  )
}

