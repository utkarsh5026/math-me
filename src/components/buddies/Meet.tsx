import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { sfx } from '../../lib/sound'
import { loadPref, savePref } from '../../lib/onboarding'
import { Btn } from '../ui'
import { useBuddies } from './useBuddies'
import still from './meet.webp'

const MET = 'mathme:met', NEXT = ['Hi, Pi!', 'Bring it on!', 'Let’s play!'] as const
/** For when they can't be shown: what each step comes down to. */
const SHORT = [{ who: 'pi', text: 'Hi! I’m Pi. I’ll show you around!' }, { who: 'ip', text: 'I’m Ip. I play AGAINST you!' }, { who: 'pi', text: 'I’m on your side. I’ll help you!' }] as const

/** Has this player met Pi and Ip yet? */
export const haveMet = () => loadPref(MET, 0, [0, 1]) === 1

/** The opening: three taps, and you know who is who and what they think of each other. Shown once, and easy to skip. */
export default function Meet({ dark, onDone }: { dark: boolean; onDone: () => void }) {
  const { canvas, show, live, failed } = useBuddies(b => new b.MeetShow(), { dark, now: true })
  const calm = !!useReducedMotion(), [i, setI] = useState(0), btn = useRef<HTMLDivElement>(null), [said, setSaid] = useState<{ who: 'pi' | 'ip'; text: string } | null>(null)
  useEffect(() => { if (show) show.onSay = (who, text) => { setSaid({ who, text }); if (text === 'BOO!') sfx.bonk() } }, [show])
  // They may arrive after the first tap.
  const step = useRef(0)
  useEffect(() => { if (show && step.current) show.go(step.current) }, [show])
  useEffect(() => { savePref(MET, 1); btn.current?.querySelector('button')?.focus({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone() }; window.addEventListener('keydown', k); const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = was } }, [onDone])
  const next = () => { if (i === 2) { sfx.levelUp(); onDone(); return } sfx.correct(i * 3); setSaid(null); step.current = i + 1; setI(i + 1); show?.go(i + 1) }
  const words = failed ? SHORT[i] : said, one = i === 0 && !failed
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Meet Pi and Ip" exit={{ opacity: 0, scale: calm ? 1 : 1.06 }} transition={{ duration: 0.25 }} className="fixed inset-0 z-50 flex flex-col bg-bg">
      <div className="relative min-h-0 flex-1" style={{ background: dark ? 'linear-gradient(#5a4470, #a06f8c)' : 'linear-gradient(#cfeaff, #fff0f4)' }}>
        {failed && <img src={still} alt="Ip and Pi, side by side" className="absolute inset-0 size-full object-cover" />}
        <canvas ref={canvas} role="img" aria-label={i === 0 ? 'Pi runs up and waves' : i === 1 ? 'Ip creeps up behind Pi and shouts. Pi is not amused' : 'Pi and Ip glare at each other'} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} onClick={e => { sfx.squish(); show?.poke(e.clientX > window.innerWidth / 2) }} />
        <button type="button" onClick={() => { sfx.tap(); onDone() }} className="absolute top-3 right-3 min-h-11 rounded-full bg-white px-4 font-extrabold text-[#5d5387]">Skip</button>
        <div aria-live="polite" className="pointer-events-none absolute inset-x-4 top-[72px] mx-auto max-w-md">
          <AnimatePresence mode="wait">
            {words && <motion.p key={words.text} initial={{ scale: 0.6, opacity: 0, y: 14 }} animate={{ scale: words.text === 'BOO!' ? 1.25 : 1, opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              className={`relative w-fit max-w-[86%] rounded-3xl px-5 py-3 font-display text-[22px] font-bold leading-tight text-balance ${one ? 'mx-auto' : words.who === 'ip' ? 'mr-auto' : 'ml-auto'} ${words.who === 'ip' ? 'origin-bottom-left bg-[#6a4596] text-white' : 'origin-bottom-right bg-white text-[#2a1f5c]'}`}>
              <span aria-hidden="true" className={`absolute -bottom-1.5 size-4 rotate-45 ${one ? 'left-1/2 -ml-2' : words.who === 'ip' ? 'left-14' : 'right-14'} ${words.who === 'ip' ? 'bg-[#6a4596]' : 'bg-white'}`} />
              <span className="sr-only">{words.who === 'ip' ? 'Ip: ' : 'Pi: '}</span><span className="relative">{words.text}</span>
            </motion.p>}
          </AnimatePresence>
        </div>
      </div>
      <div className="relative z-10 -mt-7 rounded-t-[32px] bg-card px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col">
          {/* Each card stands under its owner: Ip is on the left of the stage and Pi on the right. */}
          <div className="grid grid-cols-2 gap-3">
            {i === 0 ? <div className="grid place-items-center rounded-3xl border-2 border-dashed border-line font-display text-3xl font-bold text-muted" aria-hidden="true">?</div> : <Badge name="Ip" job="Plays against you" face="#7c56bd" ink="#ffffff" />}
            <Badge name="Pi" job="Your guide" face="#ffc4da" ink="#4a1f3a" />
          </div>
          <div ref={btn} className="mt-4"><Btn tone={i === 1 ? 'violet' : 'sun'} className="w-full" silent onClick={next}>{NEXT[i]}</Btn></div>
          <div className="mt-4 flex justify-center gap-2" aria-hidden="true">{NEXT.map((s, k) => <span key={s} className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-violet' : 'w-2 bg-line'}`} />)}</div>
        </div>
      </div>
    </motion.div>
  )
}

const Badge = ({ name, job, face, ink }: { name: string; job: string; face: string; ink: string }) => (
  <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 340, damping: 16 }} className="rounded-3xl px-3 py-4 text-center" style={{ background: face, color: ink }}>
    <div className="font-display text-3xl font-bold leading-none">{name}</div><div className="mt-1.5 text-[15px] font-bold">{job}</div>
  </motion.div>
)
