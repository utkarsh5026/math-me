import { useEffect } from 'react'
import { motion } from 'motion/react'
import type { Feel } from './body'
import { COLS, FACES, type Face } from './faces'
import { useBuddies } from './useBuddies'
import ipSheet from './ip-faces.webp'
import piSheet from './pi-faces.webp'

export type Who = 'pi' | 'ip'
const NAME = { pi: 'Pi', ip: 'Ip' } as const, ROWS = Math.ceil(FACES.length / COLS)
const nearest = (f: Feel): Face => ((FACES as readonly string[]).includes(f) ? (f as Face) : 'wait')

/** A still picture of one face, for small sizes, lists and How to play boards: it costs no more than any other picture. */
export function BuddyFace({ who, feel, size, className = '' }: { who: Who; feel: Feel; size: number | string; className?: string }) {
  const face = nearest(feel), i = FACES.indexOf(face)
  return (
    <motion.span key={face} role="img" aria-label={`${NAME[who]}: ${face}`} initial={{ scale: 0.86, y: 3 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 13 }} className={`block shrink-0 bg-no-repeat ${className}`}
      style={{ width: size, height: size, backgroundImage: `url(${who === 'pi' ? piSheet : ipSheet})`, backgroundSize: `${COLS * 100}% ${ROWS * 100}%`, backgroundPosition: `${((i % COLS) / (COLS - 1)) * 100}% ${(Math.floor(i / COLS) / (ROWS - 1)) * 100}%` }} />
  )
}

/**
 * Pi or Ip, alive, for a game to put beside its words: give it a feeling and
 * it acts it out. One at a time on a screen; for more, or smaller than about
 * 80 points, use BuddyFace. `back` is the colour behind it. Until it has been
 * fetched, and where it can't be shown, the still face is there instead.
 */
export default function Buddy({ who, feel, crown = false, back, held, className = '' }: { who: Who; feel: Feel; crown?: boolean; back: string; held?: boolean; className?: string }) {
  const { canvas, show, live } = useBuddies(b => new b.SoloShow(who, back), { now: true, held })
  useEffect(() => { show?.feel(feel); show?.crown(crown) }, [show, feel, crown])
  return (
    <div role="img" aria-label={`${NAME[who]}: ${feel}`} className={`relative shrink-0 overflow-hidden ${className}`} style={{ background: back }}>
      {!live && <span aria-hidden className="absolute inset-0 grid place-items-center"><BuddyFace who={who} feel={feel} size="92%" /></span>}
      <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
    </div>
  )
}
