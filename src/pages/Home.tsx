import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import Mascot from '../components/Mascot'
import { BtnLink, Pill, Ring } from '../components/ui'
import { Icon } from '../components/icons'
import MiniFlower from '../components/MiniFlower'
import MiniGrid from '../components/MiniGrid'
import MiniTrace from '../components/MiniTrace'
import { PUZZLES, TRAINING, WORDS, type Game } from '../components/games'
import { PALETTE } from '../components/ui'
import { freezesUsedOnOpen, streak, update, useData } from '../lib/storage'
import { dayKey, dayNumber } from '../lib/dates'
import { chestAvailable, levelInfo } from '../lib/game'
import { sfx } from '../lib/sound'
import { setThemePref, useTheme } from '../lib/theme'
import { newPuzzles, startHere } from '../lib/onboarding'

const stagger = { s: { transition: { staggerChildren: 0.05 } } }
const rise = { h: { y: 16, opacity: 0 }, s: { y: 0, opacity: 1 } }

/**
 * A game card. `big` is a puzzle card in the 2-column grid; `wide` is a puzzle
 * card spanning both columns, used for the last card when the count is odd so
 * the grid always ends flush, however many puzzles there are.
 */
function GameCard({ g, big, wide, fresh }: { g: Game; big?: boolean; wide?: boolean; fresh?: boolean }) {
  const [face, side, text] = PALETTE[g.tone]
  const layout = wide ? 'flex h-full items-center gap-4 rounded-3xl p-4'
    : big ? 'flex h-full flex-col rounded-3xl p-4' : 'flex h-full flex-col items-center rounded-3xl px-2 pt-4 pb-3 text-center'
  return (
    <motion.div variants={rise} whileHover={{ y: -3, rotate: wide ? -0.5 : -1 }} whileTap={{ y: 4, scale: 0.97 }}
      className={`relative rounded-3xl${wide ? ' col-span-2' : ''}`} style={{ boxShadow: `0 5px 0 ${side}` }}>
      {fresh && <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-card px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-violet-d shadow-[0_2px_0_var(--color-side)]">NEW</span>}
      <Link to={g.to} onClick={() => sfx.tap()} style={{ background: face, color: text }} className={layout} aria-label={fresh ? `${g.title}, new: ${g.sub}` : undefined}>
        <Icon name={g.icon} size={big || wide ? 40 : 34} className="shrink-0" />
        <span className={wide ? 'flex flex-col' : 'contents'}>
          <span className={`font-display font-bold leading-tight ${big || wide ? 'text-xl' : 'mt-1 text-base'}${big && !wide ? ' mt-3' : ''}`}>{g.title}</span>
          <span className={big || wide ? 'mt-0.5 text-sm font-bold opacity-80' : 'text-[11px] font-bold opacity-80'}>{g.sub}</span>
        </span>
      </Link>
    </motion.div>
  )
}

/**
 * Shown only to a player who hasn't played any puzzle yet: one clear first
 * step instead of eight equal choices. It points at a puzzle whose first
 * boards teach its own moves.
 */
function StartHere({ g }: { g: Game }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.2 }}
      whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.98 }} className="mt-6 rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
      <Link to={g.to} onClick={() => sfx.tap()} style={{ background: face, color: text }} className="flex items-center gap-4 rounded-3xl p-4">
        <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={g.icon} size={40} /></span>
        <span className="flex-1">
          <span className="block text-xs font-extrabold tracking-widest opacity-80">NEW HERE? START WITH</span>
          <span className="block font-display text-2xl font-bold leading-tight">{g.title}</span>
          <span className="block text-sm font-bold opacity-80">{g.sub}. The first boards teach you the moves.</span>
        </span>
        <motion.span aria-hidden="true" animate={{ x: [0, 6, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}>
          <Icon name="back" size={28} className="rotate-180" />
        </motion.span>
      </Link>
    </motion.div>
  )
}

/** A word game's banner: wide, with the game's little picture on the right (Ladder's words, Hive's flower, Fill-in's grid, Trace's traced letters). */
function WordCard({ g, fresh }: { g: Game; fresh?: boolean }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.div variants={rise} whileHover={{ y: -3, rotate: -0.5 }} whileTap={{ y: 4, scale: 0.98 }} className="relative rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
      {fresh && <span className="pointer-events-none absolute top-3 right-3 z-10 rounded-full bg-card px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-violet-d shadow-[0_2px_0_var(--color-side)]">NEW</span>}
      <Link to={g.to} onClick={() => sfx.tap()} style={{ background: face, color: text }} className="flex items-center gap-4 rounded-3xl p-4" aria-label={fresh ? `${g.title}, new: ${g.sub}` : undefined}>
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={g.icon} size={36} /></span>
        <span className="flex flex-1 flex-col">
          <span className="font-display text-2xl font-bold leading-tight">{g.title}</span>
          <span className="text-sm font-bold opacity-80">{g.sub}</span>
        </span>
        {g.to === '/hive' ? <span className="mr-1"><MiniFlower /></span> : g.to === '/fillin' ? <span className="mr-1"><MiniGrid /></span> : g.to === '/trace' ? <span className="mr-1"><MiniTrace /></span> : (
          <span aria-hidden className="mr-1 flex flex-col gap-1">
            {['warm', 'ward', 'card', 'cold'].map((w, i) => (
              <span key={w} className="rounded-lg px-1.5 text-center font-display text-xs font-bold uppercase tracking-widest" style={{ background: 'rgba(255,255,255,.7)', opacity: 1 - i * 0.15 }}>{w}</span>
            ))}
          </span>
        )}
      </Link>
    </motion.div>
  )
}

/** The last card spans both columns when the count is odd. */
const spansRow = (i: number, count: number) => count % 2 === 1 && i === count - 1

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
  const first = PUZZLES.find(g => g.mode === startHere(d.sessions))
  const fresh = newPuzzles(d.sessions)

  const line = freezesUsedOnOpen() ? `Phew! A streak freeze saved your ${st}-day streak.`
    : first ? 'Hi, I\'m Pi! Every puzzle here hides a neat idea. Start below and see if you can spot it.'
    : played === 0 ? (st ? `Keep your ${st}-day streak alive with one puzzle.` : 'Pick a puzzle and see how far you get. Ready?')
    : played < goal ? `${played} of ${goal} games done today. ${goal - played} more completes your goal and opens a chest!`
    : chest ? 'Goal complete! Your chest is waiting at the end of your next game.'
    : 'Daily goal smashed. Anything more is bonus XP!'

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          {/* Counters start to mean something once they move, so a zero stays hidden. */}
          {st > 0 && <Pill icon="flame" color="light-dark(#e8590c, #ff8a4c)" title="Day streak">{st}</Pill>}
          {d.gems > 0 && <Pill icon="gem" color="light-dark(#4a2fc4, #b3a3ff)" title="Gems">{d.gems}</Pill>}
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
        <Mascot mood={freezesUsedOnOpen() ? 'relieved' : played >= goal ? 'proud' : 'greet'} size={104} tappable dozes />
        <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18, delay: 0.1 }}
          className="relative flex-1 rounded-3xl bg-card px-4 py-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rotate-45 bg-card" aria-hidden="true" />
          <div className="relative font-display text-xl font-bold leading-tight">{played === 0 ? 'Puzzle time!' : played < goal ? 'Nice, keep going!' : 'You did it today!'}</div>
          <div className="relative mt-0.5 font-semibold text-muted">{line}</div>
        </motion.div>
      </div>

      {first && <StartHere g={first} />}

      <div className="mt-7 flex items-center justify-between gap-3">
        <h2 className="font-display text-2xl font-bold">Puzzles</h2>
        <span className="flex items-center gap-2 font-bold text-muted" title="Games played today toward your daily goal">
          <Ring value={played / goal} size={40} stroke={5} color="#22c493" track="var(--color-line)"><span className="num text-xs font-bold text-ink">{Math.min(played, goal)}/{goal}</span></Ring>
          <span className="text-sm">today</span>
        </span>
      </div>
      <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid grid-cols-2 gap-3">
        {PUZZLES.map((g, i) => <GameCard key={g.to} g={g} big wide={spansRow(i, PUZZLES.length)} fresh={fresh.has(g.mode)} />)}
      </motion.div>

      <h2 className="mt-9 font-display text-2xl font-bold">Words</h2>
      <p className="font-semibold text-muted">The same fair puzzles, played with letters.</p>
      <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid gap-3">
        {WORDS.map(g => <WordCard key={g.to} g={g} fresh={fresh.has(g.mode)} />)}
      </motion.div>

      <h2 className="mt-9 font-display text-xl font-bold">Training</h2>
      <p className="font-semibold text-muted">Mental-math warm-ups for the arithmetic the puzzles use.</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-stretch">
        <div className="flex items-center gap-4 rounded-3xl bg-violet p-4 text-white shadow-[0_6px_0_#4a2fc4]">
          <span className="grid size-12 place-items-center rounded-2xl bg-white/20"><Icon name="calendar" size={26} /></span>
          <div className="flex-1">
            <div className="font-display text-xl font-bold">{dailyDone ? 'Daily Mix done!' : 'Daily Mix'}</div>
            <div className="text-sm font-semibold text-[#e4dcff]">{dailyDone ? 'Replay to beat your time' : '20 problems · same for everyone today'}</div>
          </div>
        </div>
        <div className="sm:w-40"><BtnLink to="/daily" tone="mint" className="py-4 text-lg sm:flex sm:h-full sm:items-center sm:justify-center">{dailyDone ? 'REPLAY' : 'PLAY'}</BtnLink></div>
      </div>

      {due > 0 && (
        <Link to="/review" className="mt-4 flex items-center gap-3 rounded-3xl bg-card p-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="grid size-11 place-items-center rounded-2xl bg-lilac text-deep"><Icon name="refresh" /></span>
          <span className="flex-1"><span className="block font-display text-lg font-bold">{due} weak spot{due > 1 ? 's' : ''} to review</span><span className="block text-sm font-semibold text-muted">Spaced repetition: catch them before they fade</span></span>
          <Icon name="back" className="rotate-180 text-lilac-d" />
        </Link>
      )}

      <motion.div initial="h" animate="s" variants={stagger} className="mt-4 grid grid-cols-3 gap-3">
        {TRAINING.map(g => <GameCard key={g.to} g={g} />)}
      </motion.div>
    </div>
  )
}
