import { useEffect, useMemo, useRef } from 'react'
import { useReducedMotion } from 'motion/react'
import type { Groove } from '../lib/chime'
import type { Round, Voice } from '../lib/chimeRound'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { ChimeShow, H, W } from './chimeShow'
import { makeCanvas, paint, useShow, type Show } from './show/stage'
import { useTilt } from './show/tilt'

/** Chime on a page: the canvas the tower is drawn on, a real button over every bell, and the sound of every moment. */

/** What a round sounds and feels like. */
export const VOICE: Voice = {
  tick: (at, big) => sfx.chimeTick(big, at), bell: (b, at) => sfx.chimeBell(b, false, at), top: (at, second) => sfx.chimeTop(second, at),
  strike: b => sfx.chimeBell(b, true), lock: sfx.chimeLock, slip: sfx.chimeSlip, lap: sfx.chimeLap, full: sfx.chimeFull, out: sfx.chimeOut, birds: sfx.chimeBirds, rest: sfx.chimeRest, buzz,
}

export default function ChimeStage({ show, round, onTap }: {
  show: ChimeShow; round: Round
  /** A bell, and when the finger came down (by performance.now()). */
  onTap: (bell: number, at: number) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', { bells, notes } = round.g
  // The round moves on with the picture, on the same frame.
  const stage = useRef<Show | null>(null)
  useEffect(() => { stage.current = { update: dt => { round.frame(); show.update(dt) }, draw: (c, w, h) => show.draw(c, w, h), get resting() { return show.resting } } }, [round, show])
  const cv = useShow(stage)
  useEffect(() => { show.setLook(dark, calm); if (cv.current) paint(cv.current, stage.current) }, [show, dark, calm, cv])
  const tilt = useTilt(at => { show.tilt = at }, calm)
  const spots = useMemo(() => ChimeShow.spots(bells), [bells])
  return (
    <div className="relative mx-auto w-full max-w-[min(430px,44svh)] select-none short:max-w-[40svh]"
      // A mouse leans the view as a tilted phone does.
      onPointerMove={e => { if (e.pointerType !== 'mouse' || calm) return; const b = e.currentTarget.getBoundingClientRect(); show.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') show.tilt = null }}>
      <canvas ref={cv} role="img" aria-label={`${bells} bells in a tower, over a beat wheel. ${round.locked.length} of ${notes.length} notes locked.`}
        className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }} />
      <div role="group" aria-label="Bells">
        {spots.map((at, b) => <button key={b} type="button" aria-label={`Bell ${b + 1}`} className="absolute rounded-2xl" style={{ ...at, touchAction: 'manipulation' }}
          onPointerDown={e => { e.preventDefault(); onTap(b, e.timeStamp) }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onTap(b, e.timeStamp) } }} />)}
      </div>
      {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
        className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
        <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
      </button>}
    </div>
  )
}

/** The tower with the whole groove on its wheel, for the results. */
export function ChimePicture({ groove }: { groove: Groove }) {
  const cv = useRef<HTMLCanvasElement>(null), dark = useTheme() === 'dark'
  useEffect(() => {
    const s = new ChimeShow({ bells: groove.bells, now: () => 0, calm: true, dark, make: makeCanvas })
    s.mood = 'done'; groove.notes.forEach(n => s.peg(n.step, n.bell, true))
    for (let t = 0; t < 2; t += 1 / 20) s.update(1 / 20)
    paint(cv.current, s)
  }, [groove, dark])
  return <canvas ref={cv} role="img" aria-label={`The groove: ${groove.notes.map(n => `bell ${n.bell + 1} on step ${n.step + 1}`).join(', ')}`} className="mx-auto mt-3 block w-full max-w-[240px] rounded-2xl" style={{ aspectRatio: `${W} / ${H}` }} />
}
