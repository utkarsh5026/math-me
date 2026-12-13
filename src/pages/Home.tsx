import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import Mascot from '../components/Mascot'
import { BtnLink, Pill, Ring } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import { PALETTE, type Tone } from '../components/ui'
import { freezesUsedOnOpen, streak, update, useData } from '../lib/storage'
import { dayKey, dayNumber } from '../lib/dates'
import { chestAvailable, levelInfo } from '../lib/game'
import { sfx } from '../lib/sound'
import { setThemePref, useTheme } from '../lib/theme'

const GAMES: { to: string; title: string; sub: string; icon: IconName; tone: Tone }[] = [
  { to: '/sprint', title: 'Sprint', sub: 'Beat the clock', icon: 'clock', tone: 'sun' },
  { to: '/survival', title: 'Survival', sub: '3 hearts. How far?', icon: 'heart', tone: 'coral' },
  { to: '/zen', title: 'Adaptive', sub: 'Grows with you', icon: 'infinity', tone: 'lilac' },
  { to: '/target', title: 'Make 24', sub: 'Number puzzle', icon: 'plus', tone: 'pink' },
  { to: '/compare', title: 'Bigger?', sub: 'Quick estimates', icon: 'swap', tone: 'sky' },
  { to: '/memory', title: 'Memory', sub: 'Digit span', icon: 'grid', tone: 'orange' },
]

export default function Home() {
  const d = useData()
  const theme = useTheme()
  const today = dayKey()
  const played = d.sessions.filter(s => s.day === today).length
  const goal = d.dailyGoal
  const st = streak(d.sessions, today, d.frozenDays)
  const due = Object.values(d.cards).filter(c => c.due <= dayNumber()).length
  const lvl = levelInfo(d.xp)
  const dailyDone = d.daily[today] !== undefined
  const chest = chestAvailable(d)

  const line = freezesUsedOnOpen() ? `Phew! A streak freeze saved your ${st}-day streak.`
    : played === 0 ? (st ? `Keep your ${st}-day streak alive with one quick game.` : 'A few minutes a day keeps your brain sharp. Ready?')
    : played < goal ? `${played} of ${goal} games done today. ${goal - played} more completes your goal and opens a chest!`
    : chest ? 'Goal complete! Your chest is waiting at the end of your next game.'
    : 'Daily goal smashed. Anything more is bonus XP!'

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          <Pill icon="flame" color="light-dark(#e8590c, #ff8a4c)" title="Day streak">{st}</Pill>
          <Pill icon="gem" color="light-dark(#4a2fc4, #b3a3ff)" title="Gems">{d.gems}</Pill>
          {d.freezes > 0 && <Pill icon="snow" color="light-dark(#2a9fd6, #6fd3ff)" title="Streak freezes">{d.freezes}</Pill>}
        </div>
        <div className="flex items-center gap-2">
          <Link to="/trophies" className="flex items-center gap-2 rounded-full bg-card py-1 pr-3 pl-1 font-extrabold shadow-[0_3px_0_var(--color-side)]" aria-label={`Level ${lvl.level}`}>
            <span className="num grid size-8 place-items-center rounded-full bg-sun text-[#4a2c00]">{lvl.level}</span>
            <span className="hidden w-16 sm:block"><span className="block h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-sun" style={{ width: `${(lvl.into / lvl.need) * 100}%` }} /></span></span>
          </Link>
          <button onClick={() => { sfx.tap(); setThemePref(theme === 'dark' ? 'light' : 'dark') }}
            className="grid size-10 place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)]" aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} size={20} />
          </button>
          <button onClick={() => { update(x => { x.sound = !x.sound }); if (!d.sound) setTimeout(() => sfx.correct(4), 0) }}
            className="grid size-10 place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)]" aria-label={d.sound ? 'Mute sounds' : 'Turn sounds on'}>
            <Icon name={d.sound ? 'volume' : 'mute'} size={20} />
          </button>
        </div>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Mascot mood={played >= goal ? 'cheer' : 'happy'} size={104} />
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.1 }}
          className="relative flex-1 rounded-3xl bg-card px-4 py-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rotate-45 bg-card" aria-hidden="true" />
          <div className="relative font-display text-xl font-bold leading-tight">{played === 0 ? 'Brain warm-up time!' : played < goal ? 'Nice, keep going!' : 'You did it today!'}</div>
          <div className="relative mt-0.5 font-semibold text-muted">{line}</div>
        </motion.div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-stretch">
        <div className="flex items-center gap-4 rounded-3xl bg-violet p-4 text-white shadow-[0_6px_0_#4a2fc4]">
          <Ring value={played / goal}><span className="num text-xl font-bold">{Math.min(played, goal)}/{goal}</span></Ring>
          <div className="flex-1">
            <div className="font-display text-2xl font-bold">{dailyDone ? 'Daily done!' : 'Daily Mix'}</div>
            <div className="font-semibold text-[#e4dcff]">{dailyDone ? 'Replay to beat your time' : '20 problems · same for everyone today'}</div>
          </div>
        </div>
        <div className="sm:w-48"><BtnLink to="/daily" tone="mint" className="py-5 text-xl sm:flex sm:h-full sm:items-center sm:justify-center">{dailyDone ? 'REPLAY' : 'PLAY NOW'}</BtnLink></div>
      </div>

      {due > 0 && (
        <Link to="/review" className="mt-4 flex items-center gap-3 rounded-3xl bg-card p-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="grid size-11 place-items-center rounded-2xl bg-lilac text-deep"><Icon name="refresh" /></span>
          <span className="flex-1"><span className="block font-display text-lg font-bold">{due} weak spot{due > 1 ? 's' : ''} to review</span><span className="block text-sm font-semibold text-muted">Spaced repetition: catch them before they fade</span></span>
          <Icon name="back" className="rotate-180 text-lilac-d" />
        </Link>
      )}

      <h2 className="mt-7 font-display text-xl font-bold">More games</h2>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.05 } } }} className="mt-3 grid grid-cols-3 gap-3">
        {GAMES.map(g => {
          const [face, side, text] = PALETTE[g.tone]
          return (
            <motion.div key={g.to} variants={{ h: { y: 16, opacity: 0 }, s: { y: 0, opacity: 1 } }} whileHover={{ y: -3, rotate: -1 }} whileTap={{ y: 4, scale: 0.97 }}
              className="rounded-3xl" style={{ boxShadow: `0 5px 0 ${side}` }}>
              <Link to={g.to} onClick={() => sfx.tap()} className="flex flex-col items-center rounded-3xl px-2 pt-4 pb-3 text-center" style={{ background: face, color: text }}>
                <Icon name={g.icon} size={34} />
                <span className="mt-1 font-display text-base font-bold leading-tight">{g.title}</span>
                <span className="text-[11px] font-bold opacity-80">{g.sub}</span>
              </Link>
            </motion.div>
          )
        })}
      </motion.div>

      <motion.div whileHover={{ y: -2 }} whileTap={{ y: 4, scale: 0.99 }} className="mt-4 rounded-3xl shadow-[0_5px_0_#4a2fc4]">
        <Link to="/slide" onClick={() => sfx.tap()} className="flex items-center gap-3 rounded-3xl bg-violet p-4 text-white">
          <Icon name="tiles" size={30} />
          <span className="flex-1"><span className="block font-display text-lg font-bold">Slide</span><span className="block text-sm font-bold text-[#e4dcff]">Sliding tiles, with numbers or with sums to work out</span></span>
          <Icon name="back" className="rotate-180" />
        </Link>
      </motion.div>

      <motion.div whileHover={{ y: -2 }} whileTap={{ y: 4, scale: 0.99 }} className="mt-4 rounded-3xl shadow-[0_5px_0_#d99a00]">
        <Link to="/glow" onClick={() => sfx.tap()} className="flex items-center gap-3 rounded-3xl bg-sun p-4 text-deep">
          <Icon name="lightbulb" size={30} />
          <span className="flex-1"><span className="block font-display text-lg font-bold">Glow</span><span className="block text-sm font-bold opacity-80">Flip lights and their neighbours until the board goes dark</span></span>
          <Icon name="back" className="rotate-180" />
        </Link>
      </motion.div>

      <motion.div whileHover={{ y: -2 }} whileTap={{ y: 4, scale: 0.99 }} className="mt-4 rounded-3xl shadow-[0_5px_0_#138a66]">
        <Link to="/sumtrail" onClick={() => sfx.tap()} className="flex items-center gap-3 rounded-3xl bg-mint p-4 text-[#0b3d2e]">
          <Icon name="trail" size={30} />
          <span className="flex-1"><span className="block font-display text-lg font-bold">Sum Trail</span><span className="block text-sm font-bold opacity-80">Draw one line through numbers that make the target</span></span>
          <Icon name="back" className="rotate-180" />
        </Link>
      </motion.div>

      <motion.div whileHover={{ y: -2 }} whileTap={{ y: 4, scale: 0.99 }} className="mt-4 rounded-3xl shadow-[0_5px_0_#2a9fd6]">
        <Link to="/pour" onClick={() => sfx.tap()} className="flex items-center gap-3 rounded-3xl bg-sky p-4 text-[#063a52]">
          <Icon name="jug" size={30} />
          <span className="flex-1"><span className="block font-display text-lg font-bold">Pour</span><span className="block text-sm font-bold opacity-80">Measure exact litres with two unmarked jugs</span></span>
          <Icon name="back" className="rotate-180" />
        </Link>
      </motion.div>

      <Link to="/tricks" className="mt-4 flex items-center gap-3 rounded-3xl bg-lime p-4 text-[#244a08] shadow-[0_5px_0_#7cc24a]">
        <Icon name="book" size={30} />
        <span className="flex-1"><span className="block font-display text-lg font-bold">Trick Dojo</span><span className="block text-sm font-bold opacity-80">12 shortcuts, each explained from first principles</span></span>
        <Icon name="back" className="rotate-180" />
      </Link>
    </div>
  )
}
