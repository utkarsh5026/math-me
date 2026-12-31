import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { DailyCard } from '../components/DailyPieces'
import { ALL_PUZZLES, TRAINING, type Game } from '../components/games'
import { Icon, type IconName } from '../components/icons'
import MiniArt from '../components/MiniArt'
import { useShow } from '../components/show/stage'
import { Btn, Chip, PALETTE, Pill, Segmented, type Tone } from '../components/ui'
import { dayKey } from '../lib/dates'
import { GROUPS, picksFor, WHY, type Answer, type Kind } from '../lib/home'
import type { PuzzleMode } from '../lib/puzzleStats'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { castPainter, loadCast } from './blender/paint'
import type { Feel } from './blender/piBody'
import { HomeShow, MeetShow, RivalShow } from './blender/homeShow'
import piUrl from './blender/pi.bin?url'

/**
 * Prototype: Home with the Blender Pi and Ip, and the short opening that says
 * who they are. The layout follows src/pages/Home.tsx; what's new is the top,
 * the card for playing against Ip and the opening. Nothing is saved, and the
 * numbers of the regular player are made up.
 */
const LOOK: Record<Kind, { icon: IconName; tone: Tone }> = {
  plan: { icon: 'tiles', tone: 'violet' }, detective: { icon: 'owl', tone: 'lilac' }, pi: { icon: 'crown', tone: 'orange' },
  memory: { icon: 'bell', tone: 'pink' }, shapes: { icon: 'fold', tone: 'sky' }, words: { icon: 'ladder', tone: 'mint' },
}
const ANSWERS: { a: Answer; label: string; icon: IconName; tone: Tone; art: string }[] = [
  ...GROUPS.map(g => ({ a: g.k, label: g.k === 'pi' ? 'Beat naughty Ip' : g.ask, ...LOOK[g.k], art: `/${g.modes[0]}` })),
  { a: 'surprise', label: 'Surprise me', icon: 'spark', tone: 'sun', art: '/glow' },
]
const gameOf = (m: PuzzleMode) => ALL_PUZZLES.find(g => g.mode === m)
const RIVALS = GROUPS.find(g => g.k === 'pi')!.modes
const PLAYED: ReadonlySet<string> = new Set(['pour', 'slide', 'nim'])
const POKES: { feel: Feel; line: string }[] = [{ feel: 'giggle', line: 'Hehe, that tickles!' }, { feel: 'happy', line: 'Wheee! Do it again!' }, { feel: 'cheeky', line: 'Stop poking, start puzzling!' }]
const rise = { h: { y: 16, opacity: 0 }, s: { y: 0, opacity: 1 } }, stagger = { s: { transition: { staggerChildren: 0.05 } } }

type Player = 'new' | 'back'

export default function HomePi() {
  const [ready, setReady] = useState<boolean | string>(false), [player, setPlayer] = useState<Player>('new'), [meet, setMeet] = useState(true)
  useEffect(() => { Promise.all([loadCast(), loadCast(piUrl)]).then(() => setReady(castPainter() ? true : 'this browser has no WebGL 2'), (e: Error) => setReady(e.message)) }, [])
  if (ready !== true) return <p className="font-semibold text-muted" role="status">{ready ? `Pi can't be shown (${ready}).` : 'Fetching Pi and Ip…'}</p>
  return (
    <div className="mx-auto max-w-2xl pb-24">
      <div inert={meet}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-3xl border-2 border-dashed border-line p-2">
          <Segmented value={player} onChange={setPlayer} options={[{ v: 'new', label: 'New' }, { v: 'back', label: 'Regular' }]} />
          <Btn tone="sun" depth={4} className="!px-3 !py-2 text-sm" onClick={() => setMeet(true)}>▶ Opening</Btn>
        </div>
        <Screen key={player} player={player} />
      </div>
      <AnimatePresence>{meet && <Meet key="meet" onDone={() => setMeet(false)} />}</AnimatePresence>
    </div>
  )
}

/** The screen itself, top to bottom as Home has it. */
function Screen({ player }: { player: Player }) {
  const newcomer = player === 'new', played = newcomer ? new Set<string>() : PLAYED
  const [show] = useState(() => new HomeShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [answer, setAnswer] = useState<Answer | null>(null), [seed, setSeed] = useState(7), [all, setAll] = useState(!newcomer), [aside, setAside] = useState<{ who: 'pi' | 'ip'; line: string } | null>(null), poke = useRef(0)
  useEffect(() => { show.dark = dark; show.pi.calm = calm }, [show, dark, calm])
  useEffect(() => { if (!aside) return; const t = window.setTimeout(() => setAside(null), 3200); return () => clearTimeout(t) }, [aside])
  const pick = (a: Answer) => { sfx.pick(); setAside(null); setAnswer(a); setSeed(x => x + 1); show.say(a === 'surprise' ? 'party' : a === 'pi' ? 'shock' : 'happy') }
  const open = (g: Game) => { sfx.tap(); setAside({ who: 'pi', line: `${g.title}! Good choice. (It opens in the real app.)` }); show.say('star'); cv.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' }) }
  const tap = (e: MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), who = show.hit((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    if (who === 'ip') { sfx.squish(); show.poke(); setAside({ who, line: 'Hey! You didn’t see me!' }) }
    else if (who === 'pi') { sfx.squish(); const p = POKES[poke.current++ % POKES.length]; show.say(p.feel); setAside({ who, line: p.line }) }
  }
  const title = answer !== null ? (answer === 'surprise' ? 'Ooh, try one of these!' : answer === 'pi' ? 'You want to take on Ip?' : 'Then you’ll like these!') : newcomer ? 'What sounds fun?' : 'Puzzle time!'
  const line = answer !== null ? (answer === 'pi' ? 'It’s sneaky. I’m with you!' : 'Start with the top one.') : newcomer ? 'Pick one and I’ll find you a game.' : 'One puzzle keeps your 6-day streak going.'
  const ip = aside?.who === 'ip'
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          {!newcomer && <><Pill icon="flame" color="light-dark(#e8590c, #ff8a4c)" title="Day streak">6</Pill><Pill icon="gem" color="light-dark(#4a2fc4, #b3a3ff)" title="Gems">140</Pill></>}
        </div>
        <span className="flex items-center gap-2 rounded-full bg-card py-1 pr-3 pl-1 font-extrabold shadow-[0_3px_0_var(--color-side)]" aria-label={`Level ${newcomer ? 1 : 7}`}><span className="num grid size-8 place-items-center rounded-full bg-sun text-[#4a2c00]">{newcomer ? 1 : 7}</span></span>
      </div>

      <div className="relative mt-4 overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]">
        <canvas ref={cv} role="img" aria-label="Pi on a hill, waving. Now and then Ip peeps out behind the next hill." onClick={tap} className="block h-[268px] w-full cursor-pointer sm:h-[300px]" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={aside?.line ?? title} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 320, damping: 19 }} aria-live="polite"
            className={`pointer-events-none absolute top-4 right-3 w-[53%] rounded-3xl px-4 py-2.5 sm:w-[46%] ${ip ? 'origin-bottom-right bg-[#6a4596] text-white' : 'origin-left bg-white text-[#2a1f5c]'}`}>
            <span className={`absolute size-4 rotate-45 ${ip ? 'right-12 -bottom-1.5 bg-[#6a4596]' : 'top-1/2 -left-1.5 -translate-y-1/2 bg-white'}`} aria-hidden="true" />
            {aside ? <p className="relative font-display text-[17px] font-bold leading-snug">{aside.line}</p>
              : <><p className="relative font-display text-xl font-bold leading-tight">{title}</p><p className="relative mt-1 text-[15px] font-semibold leading-snug text-[#5d5387]">{line}</p></>}
          </motion.div>
        </AnimatePresence>
      </div>

      {!newcomer && <div className="mt-6"><DailyCard today={dayKey()} /></div>}
      {!newcomer && answer === null && <div className="mt-6"><div className="mb-2 ml-2 text-xs font-extrabold tracking-widest text-muted">PICK UP WHERE YOU LEFT OFF</div><Banner g={gameOf('slide')!} onOpen={open} /></div>}
      {!newcomer && <Rival onOpen={open} />}

      {answer === null ? (
        <motion.div initial="h" animate="s" variants={stagger}>
          {!newcomer && <h2 className="mt-7 font-display text-2xl font-bold">Try something new</h2>}
          <div className={newcomer ? 'mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3' : '-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3'}>
            {ANSWERS.map(x => <Tile key={x.a} x={x} small={!newcomer} onPick={pick} />)}
          </div>
        </motion.div>
      ) : (
        <motion.div key={`${answer}${seed}`} initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.12 } } }} className="mt-5 grid gap-3">
          {picksFor(answer, played, seed).map((m, i) => { const g = gameOf(m); return g && <motion.div key={m} variants={rise}>{i === 0 && <div className="mb-1.5 ml-2 text-xs font-extrabold tracking-widest text-muted">{answer === 'pi' ? 'IP DARES YOU' : 'PI’S PICK'}</div>}<Banner g={{ ...g, sub: ipFor(WHY[m] ?? g.sub) }} onOpen={open} /></motion.div> })}
          <div className="mt-1"><Chip on={false} onClick={() => setAnswer(null)}>Ask me again</Chip></div>
        </motion.div>
      )}
      {newcomer && <Rival onOpen={open} />}
      {newcomer && <div className="mt-6"><DailyCard today={dayKey()} /></div>}

      <button type="button" onClick={() => { sfx.tap(); setAll(x => !x) }} aria-expanded={all} className="mt-9 flex w-full items-center justify-between gap-3 rounded-3xl bg-card px-4 py-3 shadow-[0_4px_0_var(--color-side)]">
        <span className="font-display text-2xl font-bold">{all ? 'All games' : `See all ${ALL_PUZZLES.length + TRAINING.length + 1} games`}</span>
        <motion.span className="text-muted" animate={{ rotate: all ? 90 : -90 }}><Icon name="back" size={22} /></motion.span>
      </button>
      {all && GROUPS.filter(g => g.k !== 'pi').map(g => (
        <section key={g.k} className="mt-6">
          <h3 className="font-display text-xl font-bold">{g.title}</h3><p className="mt-0.5 text-sm font-semibold text-muted">{g.pitch}</p>
          <div className="mt-3 grid gap-3">{g.modes.map(gameOf).filter(x => x !== undefined).map(x => <Banner key={x.to} g={x} onOpen={open} />)}</div>
        </section>
      ))}
    </>
  )
}

/** Where a game's line talks about playing Pi, it's Ip now. */
const ipFor = (s: string) => s.replace(/\bPi\b/g, 'Ip')

function Tile({ x, small, onPick }: { x: (typeof ANSWERS)[number]; small: boolean; onPick: (a: Answer) => void }) {
  const [face, side, text] = PALETTE[x.tone]
  return (
    <motion.button type="button" variants={rise} whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.96 }} onClick={() => onPick(x.a)} className={`flex flex-col items-start gap-2 rounded-3xl text-left ${small ? 'w-40 shrink-0 snap-start p-3' : 'p-4'}`} style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
      <span className="flex w-full items-start justify-between"><span className="grid size-10 place-items-center rounded-2xl bg-white/40"><Icon name={x.icon} size={24} /></span><MiniArt to={x.art} /></span>
      <span className="font-display text-lg font-bold leading-tight">{x.label}</span>
    </motion.button>
  )
}

function Banner({ g, onOpen }: { g: Game; onOpen: (g: Game) => void }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.button type="button" whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.98 }} onClick={() => onOpen(g)} className="flex w-full items-center gap-4 rounded-3xl p-4 text-left" style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={g.icon} size={36} /></span>
      <span className="flex flex-1 flex-col"><span className="font-display text-2xl font-bold leading-tight">{g.title}</span><span className="text-sm font-bold opacity-80">{g.sub}</span></span>
      <MiniArt to={g.to} />
    </motion.button>
  )
}

/** Ip's own card: the games you play against it. */
function Rival({ onOpen }: { onOpen: (g: Game) => void }) {
  const [show] = useState(() => new RivalShow()), ref = useRef(show), cv = useShow(ref), calm = !!useReducedMotion()
  useEffect(() => { show.pi.calm = calm }, [show, calm])
  return (
    <section aria-label="Beat Ip" className="mt-6 flex items-stretch overflow-hidden rounded-3xl bg-[#7c56bd] text-white shadow-[0_6px_0_#5a3b91]">
      <canvas ref={cv} role="img" aria-label="Ip, pulling faces at you" onClick={() => { sfx.squish(); show.dare() }} className="h-44 w-[42%] shrink-0 cursor-pointer" />
      <div className="flex flex-1 flex-col justify-center gap-2 py-4 pr-4">
        <h2 className="font-display text-2xl font-bold leading-tight">Beat Ip</h2>
        <p className="text-[15px] font-semibold leading-snug">“You’ll never win. Hehehe!”</p>
        <div className="mt-1 flex flex-wrap gap-2">{RIVALS.map(gameOf).filter(g => g !== undefined).map(g => <Btn key={g.to} tone="sun" depth={4} className="!px-4 !py-2 text-base" onClick={() => onOpen(g)}>{g.title}</Btn>)}</div>
      </div>
    </section>
  )
}

const STEPS = [
  { who: 'pi', name: 'Pi', line: 'Hi! I’m Pi. I’ll show you around!', next: 'Hi, Pi!' },
  { who: 'ip', name: 'Ip', line: 'And I’m Ip. I play AGAINST you. Hehehe!', next: 'Bring it on!' },
  { who: 'both', name: '', line: '', next: 'Let’s play!' },
] as const

/** The opening: three taps, one line each, and you know who is who. Shown once, and easy to skip. */
function Meet({ onDone }: { onDone: () => void }) {
  const [show] = useState(() => new MeetShow()), ref = useRef(show), cv = useShow(ref), dark = useTheme() === 'dark', calm = !!useReducedMotion(), [i, setI] = useState(0), btn = useRef<HTMLDivElement>(null), at = STEPS[i]
  useEffect(() => { show.dark = dark; show.pi.calm = calm }, [show, dark, calm])
  useEffect(() => { btn.current?.querySelector('button')?.focus({ preventScroll: true }) }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onDone() }; window.addEventListener('keydown', k); const was = document.body.style.overflow; document.body.style.overflow = 'hidden'; return () => { window.removeEventListener('keydown', k); document.body.style.overflow = was } }, [onDone])
  const next = () => { if (i === 2) { sfx.levelUp(); onDone(); return } if (i === 0) sfx.piWins(); else sfx.correct(3); setI(i + 1); show.go(i + 1) }
  return (
    <motion.div role="dialog" aria-modal="true" aria-label="Meet Pi and Ip" exit={{ opacity: 0, scale: calm ? 1 : 1.06 }} transition={{ duration: 0.25 }} className="fixed inset-0 z-50 flex flex-col bg-bg">
      <div className="relative min-h-0 flex-1">
        <canvas ref={cv} role="img" aria-label={i === 0 ? 'Pi runs up and waves' : i === 1 ? 'Ip sneaks up beside Pi and laughs' : 'Pi and Ip jump about together'} className="absolute inset-0 size-full cursor-pointer" onClick={e => { sfx.squish(); show.poke(e.clientX > window.innerWidth / 2) }} />
        <button type="button" onClick={() => { sfx.tap(); onDone() }} className="absolute top-3 right-3 rounded-full bg-white px-4 py-2.5 font-extrabold text-[#5d5387]">Skip</button>
      </div>
      <div className="relative z-10 -mt-7 rounded-t-[32px] bg-card px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-md flex-col">
          <div aria-live="polite" className="grid min-h-[128px] items-center">
            <AnimatePresence mode="wait" initial={false}>
              {at.who === 'both' ? (
                <motion.div key="both" initial="h" animate="s" exit={{ opacity: 0, transition: { duration: 0.1 } }} variants={{ s: { transition: { staggerChildren: 0.12 } } }} className="grid grid-cols-2 gap-3">
                  <Badge name="Ip" job="Plays against you" face="#7c56bd" ink="#ffffff" /><Badge name="Pi" job="Your guide" face="#ffc4da" ink="#4a1f3a" />
                </motion.div>
              ) : (
                <motion.div key={at.who} initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 320, damping: 20 }} className="text-center">
                  <span className="inline-block rounded-full px-4 py-1 font-display text-lg font-bold" style={at.who === 'pi' ? { background: '#ffc4da', color: '#4a1f3a' } : { background: '#7c56bd', color: '#fff' }}>{at.name}</span>
                  <p className="mt-2 font-display text-[26px] font-bold leading-tight text-balance">{at.line}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div ref={btn} className="mt-4"><Btn tone={i === 1 ? 'violet' : 'sun'} className="w-full" silent onClick={next}>{at.next}</Btn></div>
          <div className="mt-4 flex justify-center gap-2" aria-hidden="true">{STEPS.map((s, k) => <span key={s.who} className={`h-2 rounded-full transition-all ${k === i ? 'w-6 bg-violet' : 'w-2 bg-line'}`} />)}</div>
        </div>
      </div>
    </motion.div>
  )
}

/** Stands under its owner: Ip is on the left of the stage and Pi on the right. */
const Badge = ({ name, job, face, ink }: { name: string; job: string; face: string; ink: string }) => (
  <motion.div variants={{ h: { y: 30, opacity: 0 }, s: { y: 0, opacity: 1, transition: { type: 'spring', stiffness: 340, damping: 16 } } }} className="rounded-3xl px-3 py-4 text-center" style={{ background: face, color: ink }}>
    <div className="font-display text-3xl font-bold leading-none">{name}</div><div className="mt-1.5 text-[15px] font-bold">{job}</div>
  </motion.div>
)
