import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import HomeHero from '../components/buddies/HomeHero'
import Meet, { haveMet } from '../components/buddies/Meet'
import RivalCard from '../components/buddies/RivalCard'
import { Chip, Pill, Ring, type Tone } from '../components/ui'
import { Icon, type IconName } from '../components/icons'
import MiniArt from '../components/MiniArt'
import { MiniDaily } from '../components/MiniTraining'
import { ALL_PUZZLES, TRAINING, type Game } from '../components/games'
import { PALETTE } from '../components/ui'
import { DailyCard } from '../components/DailyPieces'
import WhatsNew from '../components/WhatsNew'
import GameSearch, { SearchDoor, useGameSearch } from '../components/GameSearch'
import { freezesUsedOnOpen, markNewsSeen, playedOn, streak, update, useData } from '../lib/storage'
import { NEWS, newsOnOpen, recentNews, unseenNews, type NewsItem } from '../lib/news'
import { dayKey, dayNumber } from '../lib/dates'
import { chestAvailable, levelInfo } from '../lib/game'
import { sfx } from '../lib/sound'
import { preloadPage } from '../routes'
import { setThemePref, useTheme } from '../lib/theme'
import { newPuzzles, startHere } from '../lib/onboarding'
import { GROUPS, lastPuzzle, picksFor, ungrouped, WHY, type Answer, type Kind } from '../lib/home'
import type { PuzzleMode } from '../lib/puzzleStats'

/** Fetch a game's code as soon as a finger, pointer or keyboard lands on its banner, before the tap completes. */
const preloadOn = (to: string) => {
  const go = () => preloadPage(to)
  return { onPointerEnter: go, onPointerDown: go, onFocus: go }
}

const stagger = { s: { transition: { staggerChildren: 0.05 } } }
const rise = { h: { y: 16, opacity: 0 }, s: { y: 0, opacity: 1 } }

/** Each kind of fun's colour and icon on the picker tiles and group headings. */
const LOOK: Record<Kind, { icon: IconName; tone: Tone }> = {
  plan: { icon: 'tiles', tone: 'violet' },
  detective: { icon: 'owl', tone: 'lilac' },
  pi: { icon: 'crown', tone: 'orange' },
  memory: { icon: 'bell', tone: 'pink' },
  shapes: { icon: 'fold', tone: 'sky' },
  words: { icon: 'ladder', tone: 'mint' },
}

/** The games against Ip, for its card. */
const RIVALS = GROUPS.find(g => g.k === 'pi')!.modes

const BY_MODE = new Map<string, Game & { mode: PuzzleMode }>(ALL_PUZZLES.map(g => [g.mode, g]))
const gameOf = (m: PuzzleMode) => BY_MODE.get(m)
/** The answers to Pi's question, each with the picture of the first game Pi would pick for it. */
const ANSWERS: { a: Answer; label: string; icon: IconName; tone: Tone; art: string }[] = [
  ...GROUPS.map(g => ({ a: g.k, label: g.ask, ...LOOK[g.k], art: `/${g.modes[0]}` })),
  { a: 'surprise', label: 'Surprise me', icon: 'spark', tone: 'sun', art: '/glow' },
]

/** One answer to "What sounds fun right now?": a chunky tile with its icon and a taste of what you'd play. */
function AnswerTile({ x, i, onPick, small }: { x: (typeof ANSWERS)[number]; i: number; onPick: (a: Answer) => void; small?: boolean }) {
  const [face, side, text] = PALETTE[x.tone]
  return (
    <motion.button type="button" variants={rise} whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.96 }} onClick={() => onPick(x.a)}
      className={`flex flex-col items-start gap-2 rounded-3xl text-left ${small ? 'w-40 shrink-0 snap-start p-3' : 'p-4'}`}
      style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
      <span className="flex w-full items-start justify-between">
        <span className="grid size-10 place-items-center rounded-2xl bg-white/40"><Icon name={x.icon} size={24} /></span>
        <motion.span animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 + i * 0.3 }}>
          <MiniArt to={x.art} />
        </motion.span>
      </span>
      <span className="font-display text-lg font-bold leading-tight">{x.label}</span>
    </motion.button>
  )
}

/**
 * Pi's picker: one question instead of a wall of choices. A first-time player
 * answers it and gets a few games of that kind, each with a line on why it's
 * worth a try (src/lib/home.ts picks them). A returning player sees the same
 * answers as a row, and the picks favour games they haven't tried.
 */
function Picker({ newcomer, answer, seed, played, fresh, onPick, onReset }: {
  newcomer: boolean; answer: Answer | null; seed: number; played: ReadonlySet<string>; fresh: ReadonlySet<PuzzleMode>
  onPick: (a: Answer) => void; onReset: () => void
}) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      {answer === null ? (
        <motion.div key="ask" initial="h" animate="s" exit={{ opacity: 0, scale: 0.97 }} variants={stagger}>
          {!newcomer && <h2 className="mt-7 font-display text-2xl font-bold">Try something new</h2>}
          {newcomer
            ? <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">{ANSWERS.map((x, i) => <AnswerTile key={x.a} x={x} i={i} onPick={onPick} />)}</div>
            : <div className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">{ANSWERS.map((x, i) => <AnswerTile key={x.a} x={x} i={i} onPick={onPick} small />)}</div>}
        </motion.div>
      ) : (
        <motion.div key={`picks-${answer}-${seed}`} initial="h" animate="s" exit={{ opacity: 0 }}
          variants={{ s: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } } }} className="mt-5 grid gap-3">
          {picksFor(answer, played, seed).map((m, i) => {
            const g = gameOf(m)
            if (!g) return null
            return (
              <motion.div key={m} variants={{ h: { x: i % 2 ? 60 : -60, opacity: 0, rotate: i % 2 ? 4 : -4 }, s: { x: 0, opacity: 1, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 18 } } }}>
                {i === 0 && <div className="mb-1.5 ml-2 text-xs font-extrabold tracking-widest text-muted">{answer === 'pi' ? 'IP DARES YOU' : 'PI\'S PICK'}</div>}
                <GameBanner g={{ ...g, sub: WHY[m] ?? g.sub }} fresh={fresh.has(m)} still />
              </motion.div>
            )
          })}
          <div className="mt-1 flex flex-wrap gap-2">
            <Chip on={false} onClick={onReset}>Ask me again</Chip>
            {answer === 'surprise' && <Chip on={false} tone="sun" onClick={() => onPick('surprise')}>Another surprise</Chip>}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** A group's heading in the full list: its colour, name, size and what the fun feels like. */
function GroupHead({ title, pitch, count, icon, tone }: { title: string; pitch: string; count: number; icon: IconName; tone: Tone }) {
  const [face, , text] = PALETTE[tone]
  return (
    <>
      <div className="flex items-center gap-2">
        <span className="grid size-8 place-items-center rounded-xl" style={{ background: face, color: text }}><Icon name={icon} size={18} /></span>
        <h3 className="font-display text-xl font-bold">{title}</h3>
        <span className="num ml-auto text-sm font-bold text-muted">{count} {count === 1 ? 'game' : 'games'}</span>
      </div>
      <p className="mt-0.5 text-sm font-semibold text-muted">{pitch}</p>
    </>
  )
}

/** A game's banner, used for puzzles, word games and Training alike: wide, with the game's little picture on the right (Slide's tiles, Hive's flower, Sprint's stopwatch...). */
function GameBanner({ g, fresh, art, still }: { g: Game; fresh?: boolean; art?: React.ReactNode; still?: boolean }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.div variants={still ? undefined : rise} whileHover={{ y: -3, rotate: -0.5 }} whileTap={{ y: 4, scale: 0.98 }} className="relative rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
      {fresh && <span className="pointer-events-none absolute -top-2.5 right-4 z-10 rounded-full bg-card px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-violet-d shadow-[0_2px_0_var(--color-side)]">NEW</span>}
      <Link to={g.to} onClick={() => sfx.tap()} {...preloadOn(g.to)} style={{ background: face, color: text }} className="flex items-center gap-4 rounded-3xl p-4" aria-label={fresh ? `${g.title}, new: ${g.sub}` : undefined}>
        <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={g.icon} size={36} /></span>
        <span className="flex flex-1 flex-col">
          <span className="font-display text-2xl font-bold leading-tight">{g.title}</span>
          <span className="text-sm font-bold opacity-80">{g.sub}</span>
        </span>
        {art ? <span aria-hidden className="mr-1 grid min-w-14 shrink-0 place-items-center">{art}</span> : <MiniArt to={g.to} />}
      </Link>
    </motion.div>
  )
}

export default function Home() {
  const d = useData()
  const theme = useTheme()
  const today = dayKey()
  const played = playedOn(d.sessions, today)
  const goal = d.dailyGoal
  const st = streak(d.sessions, today, d.frozenDays)
  const due = Object.values(d.cards).filter(c => c.due <= dayNumber()).length
  const lvl = levelInfo(d.xp)
  const dailyDone = d.daily[today] !== undefined
  const chest = chestAvailable(d)
  // A player who hasn't played any puzzle yet gets Pi's question front and centre, and the full list folded away.
  const newcomer = startHere(d.sessions) !== null
  const fresh = newPuzzles(d.sessions)
  const playedModes = new Set<string>(d.sessions.map(s => s.mode))
  const last = lastPuzzle(d.sessions)
  const lastGame = last ? gameOf(last) : undefined
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [cheer, setCheer] = useState(0)
  const [all, setAll] = useState(!newcomer)
  const pick = (a: Answer) => { sfx.pick(); setAnswer(a); setSeed(x => x + 1); setCheer(c => c + 1) }
  const extra = ungrouped()

  const finder = useGameSearch()
  // What's new: opens by itself for a returning player with unseen news; the sparkle button opens recent news any time.
  const recent = recentNews(today)
  const unseen = unseenNews(d.news, today)
  const [news, setNews] = useState<readonly NewsItem[] | null>(() => haveMet() && newsOnOpen(d.sessions.length > 0, d.news, today) ? unseen : null)
  // The opening comes once, before anything else; news waits for the next visit, so nobody closes two things in a row.
  const [meet, setMeet] = useState(() => !haveMet()), met = useCallback(() => setMeet(false), [])
  // Closing means caught up: older news the sheet had no room for doesn't come back next visit.
  const closeNews = () => { markNewsSeen(NEWS.map(n => n.id)); setNews(null) }
  // A brand-new player starts with everything; only what ships after today is news to them.
  useEffect(() => { if (!d.sessions.length && unseen.length) markNewsSeen(NEWS.map(n => n.id)) }, [d.sessions.length, unseen.length])

  const title = answer !== null ? (answer === 'surprise' ? 'Ooh, try one of these!' : answer === 'pi' ? 'You want to take on Ip?' : 'Then you\'ll like these!')
    : newcomer ? 'What sounds fun?'
    : played === 0 ? 'Puzzle time!' : played < goal ? 'Nice, keep going!' : 'You did it today!'
  const line = answer !== null ? (answer === 'pi' ? 'It\'s sneaky. I\'m with you!' : 'Start with the top one.')
    : freezesUsedOnOpen() ? `Phew! A freeze saved your ${st}-day streak.`
    : newcomer ? 'Pick one and I\'ll find you a game.'
    : played === 0 ? (st ? `One puzzle keeps your ${st}-day streak going.` : 'See how far you get. Ready?')
    : played < goal ? `${goal - played} more and today\'s chest opens!`
    : chest ? 'Your chest is waiting at the end of your next game.'
    : 'Anything more is bonus XP!'

  // The page goes to sleep and wakes up with the sky instead of snapping. Only what's on screen fades: a long list would make a phone stutter.
  const page = useRef<HTMLDivElement>(null), was = useRef(theme), calm = !!useReducedMotion()
  useLayoutEffect(() => {
    if (was.current === theme) return
    was.current = theme
    if (calm || !page.current) return
    const near = [...page.current.querySelectorAll<HTMLElement>('[data-fade], [data-fade] > *')].filter(e => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }), all = [document.body, ...near]
    for (const e of all) e.classList.add('dusk')
    const off = () => { for (const e of all) e.classList.remove('dusk') }, t = window.setTimeout(off, 1700)
    return () => { clearTimeout(t); off() }
  }, [theme, calm])

  const covered = finder.open || !!news?.length || meet
  const door = <SearchDoor show={finder.show} quiet={covered} className="mt-6" />

  const rival = <RivalCard games={RIVALS.map(gameOf).filter(g => g !== undefined)} held={covered} />

  return (
    <>
    <div ref={page} inert={finder.open || meet}>
      <div data-fade className="flex items-center justify-between gap-2">
        <div className="flex gap-2">
          {/* Counters start to mean something once they move, so a zero stays hidden. */}
          {st > 0 && <Pill icon="flame" color="light-dark(#e8590c, #ff8a4c)" title="Day streak">{st}</Pill>}
          {d.gems > 0 && <Pill icon="gem" color="light-dark(#4a2fc4, #b3a3ff)" title="Gems">{d.gems}</Pill>}
          {d.freezes > 0 && <Pill icon="snow" color="light-dark(#2a9fd6, #6fd3ff)" title="Streak freezes">{d.freezes}</Pill>}
        </div>
        <div className="flex items-center gap-2">
          {recent.length > 0 && (
            <motion.button onClick={() => { sfx.tap(); setNews(unseen.length ? unseen : recent) }} whileTap={{ y: 2, scale: 0.95 }}
              className="relative grid size-10 place-items-center rounded-full bg-card text-violet-d shadow-[0_3px_0_var(--color-side)]"
              aria-label={unseen.length ? `What's new: ${unseen.length} new` : "What's new"} title="What's new">
              <motion.span animate={unseen.length ? { rotate: [0, -14, 14, -8, 0], scale: [1, 1.15, 1] } : {}} transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 2.4 }}>
                <Icon name="spark" size={20} />
              </motion.span>
              {unseen.length > 0 && <span className="num absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-coral text-[10px] font-extrabold text-white shadow-[0_2px_0_var(--color-side)]">{unseen.length}</span>}
            </motion.button>
          )}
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

      <HomeHero title={title} line={line} dark={theme === 'dark'} held={covered} cheer={cheer} feel={answer === 'surprise' ? 'party' : answer === 'pi' ? 'shock' : 'happy'}
        hello={played >= goal ? 'proud' : freezesUsedOnOpen() ? 'love' : 'hello'} />

      {/* The Daily Puzzle leads for anyone who has played. A first-time player meets it after Pi's question, which starts them on something easier. */}
      {!newcomer && <div data-fade className="mt-6"><DailyCard today={today} /></div>}

      {/* A newcomer has Pi's question first, so for them the search waits by the full list. */}
      {!newcomer && door}

      {lastGame && answer === null && (
        <div className="mt-6">
          <div className="mb-2 ml-2 text-xs font-extrabold tracking-widest text-muted">PICK UP WHERE YOU LEFT OFF</div>
          <motion.div initial="h" animate="s" variants={stagger}><GameBanner g={lastGame} /></motion.div>
        </div>
      )}

      {!newcomer && rival}

      <Picker newcomer={newcomer} answer={answer} seed={seed} played={playedModes} fresh={fresh} onPick={pick} onReset={() => setAnswer(null)} />

      {newcomer && rival}

      {newcomer && <div data-fade className="mt-9"><DailyCard today={today} /></div>}

      {newcomer && door}
      <button type="button" onClick={() => { sfx.tap(); setAll(x => !x) }} aria-expanded={all} data-fade
        className="mt-9 flex w-full items-center justify-between gap-3 rounded-3xl bg-card px-4 py-3 shadow-[0_4px_0_var(--color-side)]">
        <span className="font-display text-2xl font-bold">{all ? 'All games' : `See all ${ALL_PUZZLES.length + TRAINING.length + 1} games`}</span>
        <span className="flex items-center gap-3 font-bold text-muted">
          {!newcomer && (
            <span className="flex items-center gap-2" title="Games played today toward your daily goal">
              <Ring value={played / goal} size={40} stroke={5} color="#22c493" track="var(--color-line)"><span className="num text-xs font-bold text-ink">{Math.min(played, goal)}/{goal}</span></Ring>
              <span className="text-sm">today</span>
            </span>
          )}
          <motion.span animate={{ rotate: all ? 90 : -90 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}><Icon name="back" size={22} /></motion.span>
        </span>
      </button>

      <AnimatePresence initial={false}>
      {all && (
      <motion.div key="all" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden px-1 pb-2">
      {extra.length > 0 && (
        <section className="mt-6">
          <GroupHead title="Just added" pitch="New games, not on a shelf yet." count={extra.length} icon="spark" tone="sun" />
          <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid gap-3">
            {extra.map(m => gameOf(m)).filter(g => g !== undefined).map(g => <GameBanner key={g.to} g={g} fresh={fresh.has(g.mode)} />)}
          </motion.div>
        </section>
      )}
      {GROUPS.map(gr => (
        <section key={gr.k} className="mt-6">
          <GroupHead title={gr.title} pitch={gr.pitch} count={gr.modes.length} {...LOOK[gr.k]} />
          <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid gap-3">
            {gr.modes.map(m => gameOf(m)).filter(g => g !== undefined).map(g => <GameBanner key={g.to} g={g} fresh={fresh.has(g.mode)} />)}
          </motion.div>
        </section>
      ))}

      <h2 className="mt-9 font-display text-2xl font-bold">Training</h2>
      <p className="font-semibold text-muted">Quick mental-math games for the arithmetic the puzzles use.</p>

      <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid gap-3">
        <GameBanner g={{ to: '/daily', title: dailyDone ? 'Daily Mix done!' : 'Daily Mix', sub: dailyDone ? 'Replay to beat your time' : 'Same 20 problems for all', icon: 'calendar', tone: 'violet' }}
          art={<MiniDaily day={new Date().getDate()} done={dailyDone} />} />
      </motion.div>

      {due > 0 && (
        <Link to="/review" className="mt-4 flex items-center gap-3 rounded-3xl bg-card p-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="grid size-11 place-items-center rounded-2xl bg-lilac text-deep"><Icon name="refresh" /></span>
          <span className="flex-1"><span className="block font-display text-lg font-bold">{due} weak spot{due > 1 ? 's' : ''} to review</span><span className="block text-sm font-semibold text-muted">Spaced repetition: catch them before they fade</span></span>
          <Icon name="back" className="rotate-180 text-lilac-d" />
        </Link>
      )}

      <motion.div initial="h" animate="s" variants={stagger} className="mt-4 grid gap-3">
        {TRAINING.map(g => <GameBanner key={g.to} g={g} />)}
      </motion.div>
      </motion.div>
      )}
      </AnimatePresence>

      <AnimatePresence>{news && news.length > 0 && !finder.open && <WhatsNew items={news} onClose={closeNews} />}</AnimatePresence>
    </div>
    <AnimatePresence>{meet && <Meet key="meet" dark={theme === 'dark'} onDone={met} />}</AnimatePresence>
    <AnimatePresence>{finder.open && <GameSearch key="find" close={finder.close} />}</AnimatePresence>
    </>
  )
}
