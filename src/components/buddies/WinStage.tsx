import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { winLine, type WinShowKind } from '../../lib/ending'
import { buzz, sfx } from '../../lib/sound'
import { useTheme } from '../../lib/theme'
import { Icon } from '../icons'
import { BuddyFace } from './Buddy'
import type { Face } from './faces'
import { useBuddies } from './useBuddies'

/** The one face for each ending, for where the show can't be played. */
const STILL: Record<WinShowKind, Face> = { duel: 'party', best: 'star', beaten: 'dizzy', perfect: 'party', solved: 'proud', cheer: 'happy', over: 'sad' }
/** How long the page waits for Pi before it gets on with the sound and the confetti, in ms. */
const LATE = 1200

/** Pi over the score at the end of a game. `onDone` comes once: when the last star is caught (the third takes a lap of honour first), or straight away if there's nothing to catch. */
export default function WinStage({ kind, stars = 0, held, onDone }: { kind: WinShowKind; stars?: number; held: boolean; onDone: () => void }) {
  const dark = useTheme() === 'dark', { canvas, show, live, failed } = useBuddies(b => new b.WinShow(kind, stars), { dark, held, now: true })
  const [caught, setCaught] = useState(!stars), [late, setLate] = useState(false), [said, setSaid] = useState<'pi' | 'ip' | null>(null)
  useEffect(() => { if (show) { show.onStar = i => { if (i === 2) sfx.thirdStar(); else sfx.correct(i * 3) }; show.onDone = () => { if (show.caught > 2 && !show.pi.calm) { sfx.starSlam(); buzz([25, 40, 50]) } setCaught(true) } } }, [show])
  useEffect(() => { if (live) return; const t = setTimeout(() => setLate(true), LATE); return () => clearTimeout(t) }, [live])
  const go = caught || failed || (late && !live)
  useEffect(() => { if (go) onDone() }, [go, onDone])
  // Then Pi says its line, and Ip has to have the last word.
  useEffect(() => {
    if (!(caught && live) && !failed) return
    const a = setTimeout(() => setSaid('pi'), 350), b = kind === 'duel' ? setTimeout(() => setSaid('ip'), 2400) : 0, c = setTimeout(() => setSaid(null), 8000)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c) }
  }, [caught, live, failed, kind])
  const line = winLine(kind, stars || undefined), duel = kind === 'duel'
  return (
    <div className="relative h-[clamp(200px,35dvh,300px)] overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ background: dark ? 'linear-gradient(#4b3a72, #a37196)' : 'linear-gradient(#cfeaff, #fff0f4)' }}>
      {(failed || (late && !live)) && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {stars > 0 && <span className="flex gap-3" aria-hidden="true">{[1, 2, 3].map(i => <Icon key={i} name="star" size={34} className={i <= stars ? 'text-sun' : 'text-[#c9b8ff]'} />)}</span>}
          <span className={`flex ${duel || !said ? '' : '-ml-[45%]'}`}>{duel && <BuddyFace who="ip" feel="cross" size={130} />}<BuddyFace who="pi" feel={STILL[kind]} size={150} /></span>
        </div>
      )}
      <canvas ref={canvas} role="img" aria-label={duel ? 'Pi celebrates and Ip stamps its feet' : `Pi: ${line}`} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-200 ${live ? '' : 'opacity-0'}`}
        onClick={e => { sfx.squish(); const r = e.currentTarget.getBoundingClientRect(); show?.poke(e.clientX < r.left + r.width / 2) }} />
      <AnimatePresence mode="wait">
        {said && (
          <motion.p key={said} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 380, damping: 17 }}
            className={`pointer-events-none absolute w-max rounded-2xl px-3.5 py-2 text-left font-display text-[15px] font-bold leading-tight ${said === 'ip' ? 'bg-[#6a4596] text-white' : 'bg-white text-[#2a1f5c]'} ${duel ? `bottom-2 ${said === 'ip' ? 'left-3' : 'right-3'}` : 'top-[42%] right-4 max-w-[42%] origin-left rounded-l-md'}`}>
            {said === 'ip' ? 'I let you win!' : line}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  )
}
