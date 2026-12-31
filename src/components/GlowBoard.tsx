import { useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { litCount, windDown } from '../lib/glow'
import { buzz, sfx } from '../lib/sound'
import { PLACE_NAMES, type Place } from './glowArt'
import { FACE, GlowShow, LAND, type Tell } from './glowShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'
import './glow.css'

/**
 * Glow's board: the canvas its show runs on (glowShow.ts), real buttons over
 * the windows, and the marks of a hint or a proof. Shared by the Glow page and
 * its How to play (GlowHowTo.tsx), so both play exactly the same windows.
 *
 * It only draws: the page owns the game and hands over `board`. One more press
 * than before is a tap on `last`, and anything else that changes (a restart,
 * Pi giving yours back) runs over in a wave.
 */

/** How long a spark takes to reach a neighbour; the neighbour switches as it lands. */
export const LAND_MS = LAND * 1000
/** When the faces start their "good job" wink after a solve; each waits for `windDown` of its steps from the top-left corner, in time with its note. */
export const FACE_MS = FACE * 1000

/** What the show's own moments sound like. The notes, the goodnight and the last chord are the page's. */
function hear(e: Tell) {
  if (e === 'click') buzz(10)
  if (!mayPlay()) return
  if (e === 'click') sfx.glowClick()
  else if (e === 'stir') sfx.glowStir()
  else if (e === 'shush') sfx.glowShush()
}

export interface GlowBoardProps {
  n: number
  board: readonly number[]
  last: number | null
  presses: number
  /** The board is over: every light is asleep, or it was rightly called undoable. */
  solved: boolean
  /** The ending's bubble says "Perfect par!", and the moon puts a nightcap on. */
  perfect?: boolean
  /** The lights that counted, which say good job the loudest. */
  counted?: readonly number[]
  /** How long the good-job wave goes on, in ms (see `goodnight`). */
  rest?: number
  /** Where the windows turn out to be. */
  place?: Place
  /** Pull back at the end to show it. */
  reveal?: boolean
  /** A light to ring (a hint or Pi's next tap), with what a screen reader hears about it. */
  ring?: number | null
  ringLabel?: string
  /** A row to shade. */
  band?: number | null
  /** Dots on lights tapped an odd number of times, or null for none. */
  odd?: readonly number[] | null
  /** Lights to shade (a quiet pattern: the proof that a board can't be cleared), or null for none. */
  shade?: readonly number[] | null
  /** Changes with every new board, so its windows pop in one after another. */
  deal?: number
  /** Changes when a tap brings back an earlier board. */
  circle?: number | null
  /** Lets How to play's ghost hand point at a light. */
  lightRef?: (pos: number) => (el: HTMLElement | null) => void
  onTap?: (pos: number) => void
  /** A tap while the ending plays. */
  onSkip?: () => void
  disabled?: boolean
  /** Nothing moves (How to play is open on top). */
  held?: boolean
  /** A demo: silent, and it doesn't follow the phone's tilt. */
  demo?: boolean
}

export default function GlowBoard({ n, board, last, presses, solved, perfect = false, counted = [], rest = 0, place = 'town', reveal = true, ring = null, ringLabel = '', band = null, odd = null, shade = null, deal = 0, circle = null, lightRef, onTap, onSkip, disabled, held = false, demo = false }: GlowBoardProps) {
  const calm = !!useReducedMotion(), dark = litCount(board) === 0
  const show = useRef<GlowShow | null>(null), hold = useRef(held), cv = useShow(show, hold), spots = useMemo(() => GlowShow.spots(n), [n])
  const seen = useRef({ presses, solved: false, circle })
  const [placed, setPlaced] = useState(false)
  useEffect(() => { hold.current = held })
  const tilt = useTilt(at => { if (show.current && !demo) show.current.tilt = at }, calm || demo)

  // A new board is a new show.
  useEffect(() => {
    const s = new GlowShow({ place, n, board, calm, make: makeCanvas, tell: e => { if (e === 'place') setPlaced(true); else if (!demo) hear(e) } })
    show.current = s; seen.current = { presses, solved: false, circle }; setPlaced(false)
    return () => { if (show.current === s) show.current = null }
    // Everything that happens to a board after it is dealt is handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n, deal, place, demo])
  useEffect(() => { show.current?.setCalm(calm) }, [calm])
  useEffect(() => {
    const s = show.current, was = seen.current
    if (!s) return
    seen.current = { presses, solved, circle }
    if (presses === was.presses + 1 && last !== null) s.tap(last, board)
    else if ((s.over && !solved) || board.some((v, i) => v !== s.board[i])) { s.set(board); setPlaced(false) }
    if (circle !== null && circle !== was.circle) s.circle()
    if (solved && !was.solved) { if (dark) s.solve({ counted, full: perfect, wave: windDown, rest, reveal }); else s.cheer(windDown) }
    // The rest only matters at the moment one of these changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, presses, solved, circle, n, deal, place])

  const aim = (pos: number | null) => { if (show.current) show.current.aim = pos }
  // The bubble waits for the place, and says goodnight to it. A proof has its own words, under the board.
  const bubble = !solved || !dark || (reveal && !placed) ? null : perfect ? 'Perfect par! Good job!' : 'Good job!'
  return (
    <div className="relative">
      <div role="group" aria-label={`Lights, ${n} by ${n}, ${litCount(board)} awake${solved && dark ? ', all asleep, and every face winks and grins: good job' : ''}`} onPointerLeave={() => aim(null)}
        onPointerMove={e => { if (e.pointerType !== 'mouse' || demo || calm || !show.current) return; const r = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 } }}
        onClick={() => { if (!solved) return; show.current?.hush(); onSkip?.() }}
        className="glow-board mx-auto aspect-square w-full max-w-md select-none rounded-2xl">
        <canvas ref={cv} aria-hidden className="absolute inset-0 size-full" />
        {!(solved && dark) && <>
          {band !== null && <span key={`band-${band}`} aria-hidden className="glow-band" style={{ top: spots[band * n].top, height: spots[0].height }} />}
          {shade?.map(pos => <span key={`shade-${pos}`} aria-hidden className="glow-shade" style={{ ...spots[pos], animationDelay: `${(Math.floor(pos / n) + (pos % n)) * 50}ms` }} />)}
          {board.map((on, pos) => (
            <button key={`${deal}-${n}-${pos}`} type="button" ref={lightRef?.(pos)} className={`glow-window${pos === ring ? ' hint' : ''}`} style={spots[pos] as CSSProperties} onClick={() => onTap?.(pos)} disabled={disabled}
              onPointerEnter={e => { if (e.pointerType === 'mouse') aim(pos) }} onFocus={() => aim(pos)} onBlur={() => aim(null)}
              aria-label={`Row ${Math.floor(pos / n) + 1}, column ${(pos % n) + 1}, ${on ? 'awake' : 'asleep'}${odd?.[pos] ? ', tapped an odd number of times' : ''}${shade?.includes(pos) ? ', shaded' : ''}${pos === ring && ringLabel ? `, ${ringLabel}` : ''}`} aria-pressed={!!on}>
              {odd?.[pos] === 1 && <span className="glow-mark" />}
            </button>
          ))}
        </>}
      </div>
      {bubble && <div className={`glow-bubble${reveal ? '' : ' above'}`}>{bubble}{reveal && <span className="block text-sm">Goodnight, {PLACE_NAMES[place]}.</span>}</div>}
      {!demo && tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
        className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
        <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
      </button>}
    </div>
  )
}
