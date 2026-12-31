import { useEffect, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { sfx } from '../../lib/sound'
import type { Feel } from './body'
import { useBuddies } from './useBuddies'
import day from './home-day.webp'
import night from './home-night.webp'

const POKES: readonly { feel: Feel; line: string }[] = [{ feel: 'giggle', line: 'Hehe, that tickles!' }, { feel: 'happy', line: 'Wheee! Do it again!' }, { feel: 'cheeky', line: 'Stop poking, start puzzling!' }]

/**
 * The top of Home: Pi on its hill with something to say, Ip up to something
 * whenever nobody is doing anything, and a sky that follows the theme. On a
 * phone the camera comes close while Pi talks, then goes back to show the hills. `cheer`
 * goes up each time Pi has a reason to act `feel` out.
 */
export default function HomeHero({ title, line, hello, cheer, feel, dark, held }: { title: string; line: string; hello: Feel; cheer: number; feel: Feel; dark: boolean; held: boolean }) {
  const { canvas, show, live } = useBuddies(b => new b.HomeShow(hello), { dark, held })
  const [busy, setBusy] = useState<false | 'scene' | 'sky'>(false), [aside, setAside] = useState<{ who: 'pi' | 'ip'; line: string } | null>(null), [pokes, setPokes] = useState(0)
  useEffect(() => { if (!show) return; show.onBusy = setBusy; show.onSky = n => setAside({ who: 'pi', line: n ? 'Night night, sun! Hello, moon!' : 'Good morning, sunshine!' }) }, [show])
  useEffect(() => { if (cheer) show?.say(feel) }, [show, cheer, feel])
  useEffect(() => { if (!aside) return; const t = window.setTimeout(() => setAside(null), 3200); return () => clearTimeout(t) }, [aside])
  // An answer to something the player did beats a joke still on screen.
  const [was, setWas] = useState(cheer); if (was !== cheer) { setWas(cheer); setAside(null) }
  const tap = (e: MouseEvent<HTMLCanvasElement>) => {
    if (!show) return
    const r = e.currentTarget.getBoundingClientRect(), who = show.hit((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height)
    if (who === 'ip') { sfx.squish(); show.poke(); setAside({ who, line: 'Hey! You didn’t see me!' }) }
    else if (who === 'pi') { sfx.squish(); const p = POKES[pokes % POKES.length]; setPokes(pokes + 1); show.say(p.feel); setAside({ who, line: p.line }) }
  }
  const ip = aside?.who === 'ip', small = busy && !aside
  return (
    <div className="relative mt-5 h-[300px] overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)] sm:h-[320px]">
      {!live && <img src={dark ? night : day} alt="Pi on a hill, waving" fetchPriority="high" className="absolute inset-0 size-full object-cover" />}
      <canvas ref={canvas} role="img" aria-label="Pi on a hill. Now and then Ip turns up." onClick={tap} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} />
      <AnimatePresence mode="wait" initial={false}>
        {(busy !== 'sky' || aside) && (
          <motion.div key={aside?.line ?? `${title}${busy}`} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 320, damping: 19 }}
            className={`pointer-events-none absolute top-3 right-3 rounded-3xl px-4 py-2.5 sm:top-4 ${small ? '' : 'w-[56%] sm:w-[46%]'} ${ip ? 'origin-bottom-right bg-[#6a4596] text-white' : 'origin-bottom-left bg-white text-[#2a1f5c]'}`}>
            {!small && <span className={`absolute size-4 rotate-45 ${ip ? 'right-12 -bottom-1.5 bg-[#6a4596]' : '-bottom-1.5 left-6 bg-white sm:top-1/2 sm:bottom-auto sm:-left-1.5 sm:-translate-y-1/2'}`} aria-hidden="true" />}
            {aside ? <p className="relative font-display text-[17px] font-bold leading-snug">{aside.line}</p>
              : small ? <p className="font-display text-[15px] font-bold">{title}</p>
              : <><h1 className="relative font-display text-xl font-bold leading-tight">{title}</h1><p className="relative mt-1 text-[15px] font-semibold leading-snug text-[#5d5387]">{line}</p></>}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
