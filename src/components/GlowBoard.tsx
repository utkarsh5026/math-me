import { useId, useState, type CSSProperties } from 'react'
import { reach } from '../lib/glow'
import './glow.css'

/**
 * Glow's board: round lights with tiny faces on a night sky, joined by
 * threads. Shared by the Glow page and its animation showcase in the lab
 * (`src/lab/glow-show.proto.tsx`), so both play exactly the same animations.
 *
 * It only draws: the page owns the game. A tap's animations come from `last`
 * (the light just tapped) and `presses` (its parity picks the …0 / …1 copy of
 * each keyframe so the same light re-animates on the next tap). `solved`
 * plays the "good job" ending.
 */

/** How long a spark takes to reach a neighbour; the neighbour switches as it lands (matches --glow-land in glow.css). */
export const LAND_MS = 170
/** When the big face forms after a solve (matches the 800ms delays on .won in glow.css). */
export const FACE_MS = 800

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
  onTap?: (pos: number) => void
  disabled?: boolean
}

export default function GlowBoard({ n, board, last, presses, solved, perfect = false, ring = null, ringLabel = '', band = null, odd = null, onTap, disabled }: GlowBoardProps) {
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
      <div role="group" aria-label={`Lights, ${n} by ${n}, ${lit} awake${solved ? ', all asleep: they make one big face that winks and grins, good job' : ''}`} onPointerLeave={() => setAim(null)}
        className={`glow-board mx-auto aspect-square w-full max-w-md select-none rounded-2xl${solved ? ' won' : ''}`}>
        <span aria-hidden className="glow-moon" />
        <div className="absolute inset-[3%]">
          {band !== null && <span key={`band-${band}`} aria-hidden className="glow-band" style={{ top: pct(band / n), height: pct(1 / n) }} />}
          {wires.map(w => <span key={w.key} aria-hidden className={`glow-wire${w.hot ? ' hot' : ''}`} style={w.style} />)}
          {board.map((on, pos) => {
            const r = Math.floor(pos / n), c = pos % n
            const hit = changed.includes(pos), pressed = pos === last
            let cls = `glow-bulb ${on ? 'on' : 'off'}`
            if (hit) cls += ` ${on ? 'ign' : 'out'}${parity} ${pressed ? `press${parity}` : 'late'}`
            if (!solved && pos === aim) cls += ' aim'
            const big = solved ? bigPart(n, pos) : null
            if (big) cls += ' win' + big.cls
            if (pos === ring) cls += ' hint'
            return (
              <div key={`${n}-${pos}`} className="glow-slot" style={{ left: pct(c / n), top: pct(r / n), width: pct(1 / n), height: pct(1 / n) }}>
                <button type="button" className={cls} onClick={() => onTap?.(pos)} disabled={disabled}
                  style={{ '--d': `${-((pos * 0.37) % 1.6).toFixed(2)}s`, ...(big ? { '--lift': `${big.lift * 100}%`, animationDelay: `${(r + c) * 60 + LAND_MS}ms` } : {}) } as CSSProperties}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }}
                  onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                  aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'awake' : 'asleep'}${odd?.[pos] ? ', tapped an odd number of times' : ''}${pos === ring && ringLabel ? `, ${ringLabel}` : ''}`} aria-pressed={!!on}>
                  <span className="fly-hop"><span className="fly-bob"><Face /></span></span>
                  <span aria-hidden className="fly-say fly-pop">!</span><span aria-hidden className="fly-say fly-z">z</span>
                  {odd?.[pos] === 1 && <span className="glow-mark" />}
                </button>
              </div>
            )
          })}
          {solved && BIG_FACE[n] && (() => { const w = BIG_FACE[n].eyes[1]; return (
            <span aria-hidden className="glow-sparkle" style={{ left: pct((w % n + 0.72) / n), top: pct(Math.max(0.02, Math.floor(w / n) - 0.05) / n) }}>✦</span>
          ) })()}
          {last !== null && changed.filter(q => q !== last).map(q => (
            <span key={`${presses}-${q}`} aria-hidden className={`glow-spark ${DIR[q - last] ?? (q - last === n ? 'D' : 'U')}${parity}`}
              style={{ left: pct((last % n) / n), top: pct(Math.floor(last / n) / n), width: pct(1 / n), height: pct(1 / n) }} />
          ))}
        </div>
      </div>
    </div>
  )
}

/** One light: a round glowing blob with a tiny face (dot eyes and a smile awake, closed eyes asleep) that cross-fade, plus the ^ the big face winks with. Colours come from CSS. */
function Face() {
  const halo = useId()
  return (
    <svg className="fly" viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id={halo}><stop offset="0" stopColor="#fff3a6" stopOpacity=".9" /><stop offset=".55" stopColor="#ffc83d" stopOpacity=".35" /><stop offset="1" stopColor="#ffc83d" stopOpacity="0" /></radialGradient>
      </defs>
      <g className="fly-blob">
      <circle className="fly-halo" cx="50" cy="52" r="50" fill={`url(#${halo})`} />
      <circle className="fly-side" cx="50" cy="56" r="34" />
      <circle className="fly-body" cx="50" cy="51" r="34" />
      <ellipse className="fly-shine" cx="37" cy="35" rx="7" ry="4.5" transform="rotate(-30 37 35)" />
      <g className="fly-awake">
        <g className="fly-eyes"><circle className="fly-ink" cx="41" cy="50" r="4.2" /><circle className="fly-ink" cx="59" cy="50" r="4.2" /></g>
        <path className="fly-line" d="M45 59 Q50 64 55 59" />
      </g>
      <g className="fly-asleep">
        <path className="fly-line" d="M36 51 Q41 55 46 51" /><path className="fly-line" d="M54 51 Q59 55 64 51" />
      </g>
      </g>
      {/* The big face's wink: the eye folds into a glowing ^ (only the winking light shows it). */}
      <g className="fly-wink">
        <path d="M22 66 Q50 26 78 66" stroke="#e0c27a" strokeWidth="14" strokeLinecap="round" fill="none" transform="translate(0 5)" />
        <path d="M22 66 Q50 26 78 66" stroke="#fff1c4" strokeWidth="14" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  )
}

/**
 * The "good job" face: once every light is asleep, some of them become one big
 * face across the board (the rest dim). The first eye stays open, the second
 * winks with a sparkle, and the mouth grins and bounces. `lift` raises a mouth
 * light, in its own heights, to bend the grin.
 */
const BIG_FACE: Record<number, { eyes: number[]; mouth: [number, number][] }> = {
  3: { eyes: [0, 2], mouth: [[6, -0.3], [7, 0], [8, -0.3]] },
  4: { eyes: [0, 3], mouth: [[8, 0], [11, 0], [13, 0], [14, 0]] },
  5: { eyes: [6, 8], mouth: [[15, 0], [19, 0], [21, 0], [22, 0], [23, 0]] },
}
function bigPart(n: number, pos: number): { cls: string; lift: number } {
  const f = BIG_FACE[n]
  if (!f) return { cls: ' big-rest', lift: 0 }
  if (pos === f.eyes[0]) return { cls: ' big-eye', lift: 0 }
  if (pos === f.eyes[1]) return { cls: ' big-wink', lift: 0 }
  const m = f.mouth.find(([p]) => p === pos)
  return m ? { cls: ' big-mouth', lift: m[1] } : { cls: ' big-rest', lift: 0 }
}

