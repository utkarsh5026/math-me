import { useEffect, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { blast, PopTile } from '../components/Celebrate'
import { Btn, CountUp, Segmented } from '../components/ui'
import { BuddyFace } from '../components/buddies/Buddy'
import { useBuddies } from '../components/buddies/useBuddies'
import { useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'
import { WinShow, type End, type Look } from './blender/winShow'

/**
 * Three ways for the shared results screen (Celebrate.tsx) to end a game with
 * the soft-toy Pi. The words and numbers are made up; nothing is saved.
 */
const NOTE: Record<Look, string> = {
  page: 'Pi stands right on the page, where the drawn Pi is today.',
  stars: 'Pi leaps up and knocks the stars you earned alight. Games without stars just get the dance.',
  hill: 'Out on Pi’s hill, with your score on a sheet that slides up.',
}
interface Words { kicker: string; headline: string; sub: string; pi: string; ip?: string; stars: number; moves: string; party: number }
const WORDS: Record<End, Words> = {
  perfect: { kicker: 'HARD · 5×5', headline: 'Perfect!', sub: 'Nobody can do it in fewer.', pi: 'Every star! Wheee!', stars: 3, moves: '9', party: 1 },
  solved: { kicker: 'HARD · 5×5', headline: 'Solved!', sub: 'Par is 9. Two moves over.', pi: 'You did it! One star still to get.', stars: 2, moves: '11', party: 0 },
  best: { kicker: 'SPRINT', headline: 'New best!', sub: 'Four more than ever before.', pi: 'Look, I’m wearing your crown!', stars: 0, moves: '31', party: 1.4 },
  duel: { kicker: 'EASY · DUEL', headline: 'You beat Ip!', sub: 'Three in a row now.', pi: 'We won! We won!', ip: 'I let you win!', stars: 0, moves: '7', party: 1 },
  over: { kicker: 'SURVIVAL', headline: 'So close!', sub: 'Two short of your best.', pi: 'That was a tricky one. Again?', stars: 0, moves: '12', party: 0 },
}

function Bubble({ who, children, className }: { who: 'pi' | 'ip'; children: ReactNode; className: string }) {
  return (
    <motion.p initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 17 }}
      className={`pointer-events-none absolute z-10 w-max max-w-[46%] rounded-2xl px-3.5 py-2 font-display text-[15px] font-bold leading-tight ${who === 'ip' ? 'bg-[#6a4596] text-white' : 'bg-white text-[#2a1f5c]'} ${className}`}>{children}</motion.p>
  )
}

function Stage({ look, end, className }: { look: Look; end: End; className: string }) {
  const dark = useTheme() === 'dark', plain = dark ? '#14102b' : '#f4f0ff', w = WORDS[end]
  const { canvas, show, live, failed } = useBuddies(() => new WinShow(look, end, plain), { dark, now: true }), [said, setSaid] = useState(0)
  useEffect(() => { if (show) show.onStar = i => sfx.correct(i * 3) }, [show])
  // The words come when Pi is done with the stars. The score below never waits.
  useEffect(() => {
    if (!live) return
    const wait = look === 'stars' && w.stars ? 700 + w.stars * 950 : 500, a = setTimeout(() => { setSaid(1); if (w.party) blast(w.party); if (look !== 'stars' || !w.stars) (end === 'best' ? sfx.newBest : end === 'over' ? sfx.roundOver : sfx.win)() }, wait), b = setTimeout(() => setSaid(2), wait + 1700), c = setTimeout(() => setSaid(0), wait + 7000)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c) }
  }, [live, look, end, w])
  const low = look === 'stars'
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <canvas ref={canvas} role="img" aria-label={w.ip ? 'Pi celebrates and Ip stamps its feet' : `Pi: ${w.pi}`} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-200 ${live ? '' : 'opacity-0'}`} onClick={e => { sfx.squish(); const r = e.currentTarget.getBoundingClientRect(); show?.poke(e.clientX < r.left + r.width / 2) }} />
      {failed && <span className="absolute inset-0 grid place-items-center"><BuddyFace who="pi" feel={end === 'over' ? 'sad' : 'party'} size={170} /></span>}
      {said > 0 && !low && <Bubble key={end} who="pi" className={`${look === 'hill' ? 'top-16' : 'top-1'} right-3 origin-bottom-left rounded-bl-md`}>{w.pi}</Bubble>}
      {said > 1 && w.ip && !low && <Bubble who="ip" className={`${look === 'hill' ? 'top-24' : 'top-9'} left-3 origin-bottom-right rounded-br-md`}>{w.ip}</Bubble>}
      {said > 0 && low && <Bubble who={said > 1 && w.ip ? 'ip' : 'pi'} key={said > 1 && w.ip ? 'ip' : 'pi'} className={w.ip ? `bottom-2 ${said > 1 ? 'left-3' : 'right-3'}` : 'top-[42%] right-4 max-w-[42%] origin-left rounded-l-md'}>{said > 1 && w.ip ? w.ip : w.pi}</Bubble>}
    </div>
  )
}

function Score({ look, end, onAgain }: { look: Look; end: End; onAgain: () => void }) {
  const w = WORDS[end]
  return (
    <>
      <div className="text-center">
        <div className="text-sm font-extrabold tracking-widest text-lilac-d">{w.kicker}</div>
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.15, type: 'spring', stiffness: 300, damping: 15 }} className="font-display text-5xl font-bold leading-tight text-violet-d">{w.headline}</motion.div>
        <div className="mt-1 font-bold text-muted">{w.sub}</div>
      </div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }} className="mt-4 grid grid-cols-3 gap-2.5">
        <PopTile label={end === 'over' || end === 'best' ? 'SCORE' : 'MOVES'} tone="sun">{w.moves}</PopTile><PopTile label={w.stars ? 'STARS' : w.ip ? 'STREAK' : 'COMBO'} tone="mint">{w.stars ? '★'.repeat(w.stars) : w.ip ? '3' : '×8'}</PopTile><PopTile label="TIME" tone="sky">1:24</PopTile>
      </motion.div>
      <div className={`mt-4 rounded-3xl p-4 ${look === 'hill' ? 'bg-soft' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
        <div className="flex items-baseline justify-between font-extrabold"><span>Level 4 · <span className="text-muted">Puzzler</span></span><span className="num text-mint-d">+<CountUp to={70} /> XP</span></div>
        <div className="mt-2 h-4 overflow-hidden rounded-full bg-line"><motion.div className="h-full rounded-full bg-sun" initial={{ width: '30%' }} animate={{ width: '64%' }} transition={{ delay: 0.5, duration: 1.1, ease: 'easeOut' }} /></div>
      </div>
      <div className="mt-5 grid gap-3"><Btn tone="mint" className="w-full text-xl" onClick={onAgain}>Play again</Btn><Btn tone="white" className="w-full" onClick={onAgain}>Back home</Btn></div>
    </>
  )
}

export default function WinScreen() {
  const [look, setLook] = useState<Look>('stars'), [end, setEnd] = useState<End>('perfect'), [go, setGo] = useState(0), top = useRef(0)
  top.current = go
  const again = () => setGo(top.current + 1), k = `${look}${end}${go}`
  return (
    <div className="mx-auto max-w-md">
      <Segmented value={look} onChange={v => { sfx.tap(); setLook(v) }} options={[{ v: 'page', label: 'On the page' }, { v: 'stars', label: 'Star catch' }, { v: 'hill', label: 'Hilltop' }]} />
      <p className="mt-2 text-sm font-semibold text-muted">{NOTE[look]}</p>
      <div className="mt-2 mb-4 flex flex-wrap gap-1.5">
        {([['perfect', 'Perfect'], ['solved', 'Solved'], ['best', 'New best'], ['duel', 'Beat Ip'], ['over', 'Not this time']] as const).map(([v, l]) => (
          <button key={v} type="button" aria-pressed={end === v} onClick={() => { sfx.tap(); setEnd(v); again() }} className={`min-h-11 rounded-full px-3.5 text-sm font-extrabold ${end === v ? 'bg-violet text-white' : 'bg-card text-muted'}`}>{l}</button>
        ))}
      </div>
      {look === 'page' && <div key={k}><Stage look={look} end={end} className="h-[215px]" /><Score look={look} end={end} onAgain={again} /></div>}
      {look === 'stars' && <div key={k}><Stage look={look} end={end} className="mb-4 h-[300px] rounded-[28px] shadow-[0_6px_0_var(--color-side)]" /><Score look={look} end={end} onAgain={again} /></div>}
      {look === 'hill' && <div key={k} className="-mx-4 sm:mx-0">
        <Stage look={look} end={end} className="h-[370px] sm:rounded-t-[32px]" />
        <motion.div initial={{ y: 160 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 210, damping: 22, delay: 0.25 }} className="relative z-10 -mt-8 rounded-[32px] bg-card px-5 pt-5 pb-6"><Score look={look} end={end} onAgain={again} /></motion.div>
      </div>}
    </div>
  )
}
