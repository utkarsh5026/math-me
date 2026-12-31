import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { coloursOf, type Run } from '../lib/dots'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { DotsShow, W, type Tell } from './dotsShow'
import { dotName } from './Prism'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/** Dots on a page: the canvas the show runs on, a real button over every card, and the sound of every moment. */

function play(e: Tell, full: boolean) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'odd': sfx.dotsOdd(e.c); if (!e.run) buzz(8); break
    case 'pair': sfx.dotsPair(e.c); if (!e.run) buzz(14); break
    case 'alone': sfx.dotsAlone(); break
    case 'clear': sfx.dotsClear(e.combo, e.size); buzz(30); break
    case 'deal': sfx.dotsDeal(e.n); break
    case 'back': sfx.dotsBack(); buzz(8); break
    case 'lost': sfx.dotsLost(); buzz(20); break
    case 'dusk': sfx.dotsDusk(); break
    case 'ring': sfx.dotsRing(full); buzz(full ? 60 : 35); break
  }
}
const near = (v: number) => Math.max(-1, Math.min(1, v))

export default function DotsStage({ show, run, k, line, out, glow, onTell, onCard }: {
  /** Filled with the running show, so the page can hand it what a tap did. */
  show: RefObject<DotsShow | null>
  run: Run
  /** How many colours there are. */
  k: number
  /** The line between the lantern and the cards. */
  line: string
  /** The slot a hint rules out and the one it points at, or -1. */
  out: number; glow: number
  onTell: (e: Tell) => void
  onCard: (slot: number) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', [first] = useState({ k, table: run.table, combo: run.combo, last: !run.deck.length, calm, dark })
  const tell = useRef(onTell), cv = useShow(show), tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)
  useEffect(() => { tell.current = onTell })
  useEffect(() => {
    // The theme and the motion setting are handed over below, so changing one never restarts a deck.
    const s = new DotsShow({ ...first, make: makeCanvas, tell: e => { play(e, s.full); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [first, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current?.setHint(out, glow) }, [show, out, glow])

  const n = run.table.length, odd = run.sel.reduce((a, s) => a ^ run.table[s]!, 0)
  const point = (e: { clientX: number; clientY: number; currentTarget: Element }) => { const b = e.currentTarget.getBoundingClientRect(); if (show.current) show.current.finger = { x: near(((e.clientX - b.left) / b.width) * 2 - 1), y: near(((e.clientY - b.top) / b.height) * 2 - 0.5) } }
  return (
    <div className="relative mx-auto w-full max-w-[min(430px,64svh)] select-none" onPointerMove={point} onPointerDown={point} onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.finger = null }}>
      <canvas ref={cv} role="img" onClick={() => show.current?.skip()} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${n > 4 ? 452 : 330}` }}
        aria-label={odd ? `In the lantern: ${coloursOf(odd, k).map(dotName).join(', ')}.` : 'The lantern is empty.'} />
      <DotsLine>{line}</DotsLine>
      {run.table.map((c, i) => c !== null && (
        <button key={i} type="button" aria-pressed={run.sel.includes(i)} onClick={() => onCard(i)} className="absolute touch-manipulation rounded-2xl" style={DotsShow.spot(n, i)}
          aria-label={`Card ${i + 1}: ${coloursOf(c, k).map(dotName).join(', ')}${out === i ? ' (in no group)' : ''}`} />
      ))}
      {tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }} className={`absolute -bottom-3 right-2 z-10 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}>
        <span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span></button>}
    </div>
  )
}

/** The line between the lantern and the cards, in a pill so it reads on grass by day and in the evening. */
export function DotsLine({ children, top = '44.2%' }: { children: string; top?: string }) {
  return children ? <p className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ top }} aria-live="polite"><span className="rounded-full bg-card/90 px-3 py-0.5 text-center font-display text-sm font-bold text-ink">{children}</span></p> : null
}
