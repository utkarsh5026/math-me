import { useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import MiniArt from '../components/MiniArt'
import { Icon, type IconName } from '../components/icons'
import { PUZZLES, TRAINING, WORDS, type Game } from '../components/games'
import { getData } from '../lib/storage'
import { sfx } from '../lib/sound'

/**
 * Home prototypes: a Home that welcomes any first-time player (a child, a
 * puzzle fan, someone who "isn't a math person") instead of a long list of
 * 32 equal banners.
 *
 * Three looks, switched at the top, each with a New player / Returning switch:
 * - Shelves: games grouped by the kind of fun they are, each group with a
 *   one-line pitch, as short sideways shelves. "Try these 3 first" on top and
 *   chips to filter by what you feel like.
 * - Picker: Pi asks one question, "What sounds fun right now?", and answers
 *   with three games and why you'd like each. Everything else sits under one
 *   "See all games" button.
 * - Map: the same groups as islands on a winding path. Pi stands on Starter
 *   Island; tap an island to open its games.
 *
 * Fake progress only (Returning shows a made-up player). Nothing is saved.
 * Game cards link to the real games.
 */

type Who = 'new' | 'back'
type Look = 'shelves' | 'picker' | 'map'
type Kind = 'plan' | 'detective' | 'pi' | 'memory' | 'shapes' | 'words'

type Group = { k: Kind; title: string; pitch: string; ask: string; icon: IconName; tone: Tone; modes: string[] }

/** Every puzzle in exactly one group. The pitch says what the fun feels like, not what it practises. */
const GROUPS: Group[] = [
  { k: 'plan', title: 'Plan ahead', pitch: 'Find the shortest way. Every board has a best answer.', ask: 'Plan clever moves', icon: 'tiles', tone: 'violet',
    modes: ['slide', 'pour', 'glow', 'roll', 'pancakes', 'robots', 'traffic', 'wrap', 'dollar'] },
  { k: 'detective', title: 'Detective', pitch: 'Every clue counts. Work it out, never guess.', ask: 'Solve a mystery', icon: 'owl', tone: 'lilac',
    modes: ['mines', 'liars', 'code', 'balance', 'loop', 'dominoes', 'dots'] },
  { k: 'pi', title: 'Beat Pi', pitch: 'Two-player games. Pi plays well, so find its weak spot.', ask: 'Out-think Pi', icon: 'crown', tone: 'orange',
    modes: ['nim', 'hex'] },
  { k: 'memory', title: 'Memory and rhythm', pitch: 'Watch, listen, then play it back.', ask: 'Test my memory', icon: 'bell', tone: 'pink',
    modes: ['pattern', 'curtain', 'chime', 'keys'] },
  { k: 'shapes', title: 'Shapes and numbers', pitch: 'Drag, fold and add your way to the answer.', ask: 'Play with shapes', icon: 'fold', tone: 'sky',
    modes: ['untangle', 'fold', 'sumtrail', 'target'] },
  { k: 'words', title: 'Words', pitch: 'The same fair puzzles, played with letters.', ask: 'Play with words', icon: 'ladder', tone: 'mint',
    modes: ['ladder', 'hive', 'trace', 'fillin', 'wordsquare', 'picheats'] },
]

const ALL = [...PUZZLES, ...WORDS]
const BY_MODE: Record<string, Game> = Object.fromEntries(ALL.map(g => [g.mode, g]))
const game = (m: string) => BY_MODE[m]

/** Games whose first boards teach the moves in about a minute. */
const EASY = new Set(['pour', 'pattern', 'untangle', 'nim', 'slide', 'roll', 'ladder', 'trace', 'glow', 'mines'])

/** What a newcomer is pointed at first: one game from three different kinds of fun. */
const STARTERS: { m: string; why: string }[] = [
  { m: 'pour', why: 'Two jugs, one clever trick. Learn it in a minute.' },
  { m: 'pattern', why: 'Pads light up and play notes. Tap them back.' },
  { m: 'nim', why: 'A quick game against Pi. Can you find how to win every time?' },
]

/** Pi's picks per answer, with the one line that makes each worth a try. */
const PICKS: Record<Kind, { m: string; why: string }[]> = {
  plan: [
    { m: 'pour', why: 'Measure 4 litres with a 3 and a 5. The first boards teach you.' },
    { m: 'slide', why: 'The classic sliding tiles, with a best score to chase.' },
    { m: 'robots', why: 'Zip only stops at walls. Bounce it onto the star.' },
  ],
  detective: [
    { m: 'mines', why: 'Every candy bomb can be found by logic alone.' },
    { m: 'liars', why: 'Some tell the truth, some always lie. Who is who?' },
    { m: 'code', why: 'Ask the owls yes or no and crack the code.' },
  ],
  pi: [
    { m: 'nim', why: 'Take the last candy and you win. There is a secret.' },
    { m: 'hex', why: 'Build a bridge across before Pi blocks you.' },
  ],
  memory: [
    { m: 'pattern', why: 'Pads light up with notes. Tap them back in order.' },
    { m: 'curtain', why: 'Remember the row, then sort it with the curtain down.' },
    { m: 'chime', why: 'Hear a little groove and play it back on the bells.' },
  ],
  shapes: [
    { m: 'untangle', why: 'Drag the dots until no lines cross. Very relaxing.' },
    { m: 'fold', why: 'Which flat shape folds into the cube? Picture it.' },
    { m: 'target', why: 'Four numbers, one target: make 24.' },
  ],
  words: [
    { m: 'ladder', why: 'Turn CAT into DOG, one letter at a time.' },
    { m: 'hive', why: 'Seven letters. How many words can you find?' },
    { m: 'picheats', why: 'Pi keeps changing its secret word. Corner it.' },
  ],
}

/** A made-up returning player: what they played and their best stars. */
const STARS: Record<string, number> = { pour: 3, slide: 2, nim: 1, pattern: 3, mines: 2, ladder: 1 }
const CONTINUE = { m: 'mines', level: 'Medium', note: '2 stars so far. 3 stars needs no hints.' }

// ---------- Proposed new sounds (move into sfx when built) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const sound = {
  /** Picker: an answer chosen, a soft pop then a little "ta-da" of three notes as Pi's picks fly in. */
  pick() { if (!soundOn()) return; note(520, 0, 0.06, 'sine', 0.12, 1040); [659, 784, 988].forEach((f, i) => note(f, 0.1 + i * 0.07, 0.16, 'triangle', 0.1)) },
  /** Shelves: a filter chip changes the shelves, a quick airy slide down. */
  swish() { if (!soundOn()) return; note(1400, 0, 0.12, 'sine', 0.04, 500) },
  /** Map: Pi hops to an island, a springy boing up then a small landing tap. */
  hop() { if (!soundOn()) return; note(300, 0, 0.14, 'sine', 0.1, 700); note(180, 0.16, 0.05, 'triangle', 0.08) },
}

const rise = { h: { y: 14, opacity: 0 }, s: { y: 0, opacity: 1 } }
const stagger = { s: { transition: { staggerChildren: 0.05 } } }

// ---------- Shared pieces ----------

function Stars({ n }: { n: number }) {
  return (
    <span className="flex gap-0.5" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map(i => <Icon key={i} name="star" size={13} className={i < n ? 'text-[#ffb400]' : 'opacity-30'} />)}
    </span>
  )
}

/** A small "Easy start" sticker, for games a first-timer can pick up in a minute. */
function EasyTag() {
  return <span className="rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-deep">EASY START</span>
}

/** A wide banner like today's Home, a little slimmer, with an optional "why" line. */
function Row({ g, why, stars, big }: { g: Game; why?: string; stars?: number; big?: boolean }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.div variants={rise} whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.98 }} className="rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
      <Link to={g.to} onClick={() => sfx.tap()} style={{ background: face, color: text }} className={`flex items-center gap-3 rounded-3xl ${big ? 'p-4' : 'p-3'}`}>
        <span className={`grid shrink-0 place-items-center rounded-2xl bg-white/40 ${big ? 'size-14' : 'size-11'}`}><Icon name={g.icon} size={big ? 34 : 26} /></span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex items-center gap-2">
            <span className={`font-display font-bold leading-tight ${big ? 'text-2xl' : 'text-xl'}`}>{g.title}</span>
            {stars !== undefined && <Stars n={stars} />}
          </span>
          <span className="text-sm font-bold opacity-80">{why ?? g.sub}</span>
        </span>
        <MiniArt to={g.to} />
      </Link>
    </motion.div>
  )
}

/** A square card for a sideways shelf. */
function Square({ g, stars, easy }: { g: Game; stars?: number; easy?: boolean }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.div layout initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.85, opacity: 0 }}
      whileHover={{ y: -3, rotate: -1 }} whileTap={{ y: 4, scale: 0.96 }}
      className="w-36 shrink-0 snap-start rounded-3xl" style={{ boxShadow: `0 5px 0 ${side}` }}>
      <Link to={g.to} onClick={() => sfx.tap()} style={{ background: face, color: text }} className="flex h-52 flex-col rounded-3xl p-3">
        <span className="flex items-start justify-between">
          <span className="grid size-8 place-items-center rounded-xl bg-white/40"><Icon name={g.icon} size={20} /></span>
          {stars !== undefined ? <Stars n={stars} /> : easy ? <EasyTag /> : null}
        </span>
        {/* The game's little picture, the same one Home's banners show on the right. */}
        <span className="grid flex-1 place-items-center"><MiniArt to={g.to} /></span>
        <span className="font-display text-lg font-bold leading-tight">{g.title}</span>
        <span className="text-xs font-bold leading-snug opacity-80">{g.sub}</span>
      </Link>
    </motion.div>
  )
}

/** Speech bubble beside Pi. */
function PiSays({ mood, title, line, size = 88 }: { mood: Parameters<typeof Mascot>[0]['mood']; title: string; line: ReactNode; size?: number }) {
  return (
    <div className="flex items-center gap-3">
      <Mascot mood={mood} size={size} tappable />
      <motion.div key={title} initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}
        className="relative flex-1 rounded-3xl bg-card px-4 py-3 shadow-[0_4px_0_var(--color-side)]">
        <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rotate-45 bg-card" aria-hidden="true" />
        <div className="relative font-display text-xl font-bold leading-tight">{title}</div>
        <div className="relative mt-0.5 font-semibold text-muted">{line}</div>
      </motion.div>
    </div>
  )
}

/** Returning players get one tap back into their last game. */
function Continue() {
  const g = game(CONTINUE.m)
  return (
    <div className="mt-5">
      <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">PICK UP WHERE YOU LEFT OFF</div>
      <motion.div initial="h" animate="s" variants={stagger}>
        <Row g={g} big why={`${CONTINUE.level}. ${CONTINUE.note}`} stars={STARS[CONTINUE.m]} />
      </motion.div>
    </div>
  )
}

function Training() {
  return (
    <div className="mt-8">
      <h2 className="font-display text-2xl font-bold">Training</h2>
      <p className="font-semibold text-muted">Quick mental-math warm-ups.</p>
      <div className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
        {TRAINING.map(g => <Square key={g.to} g={g} />)}
      </div>
    </div>
  )
}

// ---------- Look 1: Shelves ----------

function Shelves({ who }: { who: Who }) {
  const [only, setOnly] = useState<Kind | 'all'>('all')
  const shown = only === 'all' ? GROUPS : GROUPS.filter(g => g.k === only)
  const pick = (k: Kind | 'all') => { sound.swish(); setOnly(k) }
  return (
    <div>
      <PiSays mood={who === 'new' ? 'greet' : 'cheer'} title={who === 'new' ? 'Hi, I\'m Pi!' : 'Welcome back!'}
        line={who === 'new' ? 'Every game here hides a neat idea. No rules to read: the first board shows you how.' : 'Mines is waiting, or try something new below.'} />

      {who === 'new' ? (
        <div className="mt-6">
          <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">NEW HERE? TRY THESE 3 FIRST</div>
          <motion.div initial="h" animate="s" variants={stagger} className="grid gap-3">
            {STARTERS.map((s, i) => <Row key={s.m} g={game(s.m)} why={s.why} big={i === 0} />)}
          </motion.div>
        </div>
      ) : <Continue />}

      <div className="mt-8 font-display text-2xl font-bold">What do you feel like?</div>
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-2">
        <Chip on={only === 'all'} onClick={() => pick('all')}>All</Chip>
        {GROUPS.map(g => <Chip key={g.k} on={only === g.k} tone={g.tone} onClick={() => pick(g.k)}>{g.title}</Chip>)}
      </div>

      <LayoutGroup>
        <AnimatePresence mode="popLayout">
          {shown.map(gr => (
            <motion.section key={gr.k} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mt-6">
              <div className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-xl" style={{ background: PALETTE[gr.tone][0], color: PALETTE[gr.tone][2] }}><Icon name={gr.icon} size={18} /></span>
                <h2 className="font-display text-xl font-bold">{gr.title}</h2>
                <span className="num ml-auto text-sm font-bold text-muted">{gr.modes.length} games</span>
              </div>
              <p className="mt-0.5 text-sm font-semibold text-muted">{gr.pitch}</p>
              {only === 'all' ? (
                <div className="-mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
                  {gr.modes.map(m => <Square key={m} g={game(m)} easy={EASY.has(m)} stars={who === 'back' ? STARS[m] : undefined} />)}
                </div>
              ) : (
                <motion.div initial="h" animate="s" variants={stagger} className="mt-3 grid gap-3">
                  {gr.modes.map(m => <Row key={m} g={game(m)} stars={who === 'back' ? STARS[m] : undefined} />)}
                </motion.div>
              )}
            </motion.section>
          ))}
        </AnimatePresence>
      </LayoutGroup>
      {only === 'all' && <Training />}
    </div>
  )
}

// ---------- Look 2: Picker ----------

function Picker({ who }: { who: Who }) {
  const [pi, react] = usePi('idle')
  const [kind, setKind] = useState<Kind | 'surprise' | null>(null)
  const [seed, setSeed] = useState(0)
  const [all, setAll] = useState(false)
  const picks = useMemo(() => {
    if (kind === null) return []
    if (kind !== 'surprise') return PICKS[kind]
    // A different easy mix each time "Surprise me" is tapped.
    const pool = Object.values(PICKS).flat().filter(p => EASY.has(p.m))
    const out: { m: string; why: string }[] = []
    for (let i = 0; out.length < 3 && i < pool.length * 3; i++) {
      const p = pool[(seed * 7 + i * 5) % pool.length]
      if (!out.some(o => o.m === p.m)) out.push(p)
    }
    return out
  }, [kind, seed])
  const choose = (k: Kind | 'surprise') => { sound.pick(); react(k === 'surprise' ? 'party' : 'cheer'); setKind(k); setSeed(s => s + 1) }

  const answers: { k: Kind | 'surprise'; label: string; icon: IconName; tone: Tone; art: string }[] = [
    ...GROUPS.map(g => ({ k: g.k, label: g.ask, icon: g.icon, tone: g.tone, art: game(PICKS[g.k][0].m).to })),
    { k: 'surprise', label: 'Surprise me', icon: 'spark', tone: 'sun', art: '/glow' },
  ]
  const head = kind === null ? (who === 'new' ? 'What sounds fun right now?' : 'Something new today?')
    : kind === 'surprise' ? 'Ooh, try one of these!' : 'Then you\'ll like these!'
  const line = kind === null ? (who === 'new' ? 'Pick one and I\'ll find you a game. Every first board teaches you the moves.' : 'Pick a mood, or carry on with Mines.')
    : 'The top one is my favourite to start with.'

  return (
    <div>
      {who === 'back' && kind === null && <Continue />}
      <div className="mt-5"><PiSays mood={pi.mood} title={head} line={line} size={96} /></div>

      <AnimatePresence mode="wait">
        {kind === null ? (
          <motion.div key="ask" initial="h" animate="s" exit={{ opacity: 0, scale: 0.95 }} variants={stagger} className="mt-5 grid grid-cols-2 gap-3">
            {answers.map(a => {
              const [face, side, text] = PALETTE[a.tone]
              return (
                <motion.button key={a.k} type="button" variants={rise} whileHover={{ y: -3 }} whileTap={{ y: 4, scale: 0.96 }} onClick={() => choose(a.k)}
                  className="flex flex-col items-start gap-2 rounded-3xl p-4 text-left" style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
                  <span className="flex w-full items-start justify-between">
                    <span className="grid size-10 place-items-center rounded-2xl bg-white/40"><Icon name={a.icon} size={24} /></span>
                    {/* A taste of what you'd play: the picture of the first game Pi would pick. */}
                    <motion.span animate={{ rotate: [0, -6, 6, 0] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1.5 + answers.indexOf(a) * 0.3 }}>
                      <MiniArt to={a.art} />
                    </motion.span>
                  </span>
                  <span className="font-display text-lg font-bold leading-tight">{a.label}</span>
                </motion.button>
              )
            })}
          </motion.div>
        ) : (
          <motion.div key={`picks-${kind}-${seed}`} initial="h" animate="s" exit={{ opacity: 0 }} variants={{ s: { transition: { staggerChildren: 0.12, delayChildren: 0.15 } } }} className="mt-5 grid gap-3">
            {picks.map((p, i) => (
              <motion.div key={p.m} variants={{ h: { x: i % 2 ? 60 : -60, opacity: 0, rotate: i % 2 ? 4 : -4 }, s: { x: 0, opacity: 1, rotate: 0, transition: { type: 'spring', stiffness: 260, damping: 18 } } }}>
                {i === 0 && <div className="mb-1 ml-2 text-xs font-extrabold tracking-widest text-muted">PI'S PICK</div>}
                <Row g={game(p.m)} why={p.why} big={i === 0} stars={who === 'back' ? STARS[p.m] : undefined} />
              </motion.div>
            ))}
            <div className="mt-1 flex flex-wrap gap-2">
              <Chip on={false} onClick={() => { react('encourage'); setKind(null) }}>Ask me again</Chip>
              {kind === 'surprise' && <Chip on={false} tone="sun" onClick={() => choose('surprise')}>Another surprise</Chip>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button type="button" onClick={() => { sfx.tap(); setAll(a => !a) }}
        className="mt-8 flex w-full items-center justify-between rounded-3xl bg-card px-4 py-3.5 font-display text-lg font-bold shadow-[0_4px_0_var(--color-side)]">
        <span>{all ? 'Hide the full list' : `See all ${ALL.length} games`}</span>
        <motion.span animate={{ rotate: all ? 90 : -90 }}><Icon name="back" size={22} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {all && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            {GROUPS.map(gr => (
              <section key={gr.k} className="mt-5">
                <h2 className="font-display text-xl font-bold">{gr.title}</h2>
                <p className="text-sm font-semibold text-muted">{gr.pitch}</p>
                <motion.div initial="h" animate="s" variants={stagger} className="mt-2 grid gap-2.5">
                  {gr.modes.map(m => <Row key={m} g={game(m)} stars={who === 'back' ? STARS[m] : undefined} />)}
                </motion.div>
              </section>
            ))}
            <Training />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

// ---------- Look 3: Map ----------

type Island = { id: string; title: string; pitch: string; tone: Tone; modes: string[] }
const ISLANDS: Island[] = [
  { id: 'start', title: 'Starter Island', pitch: 'Four quick games to begin with.', tone: 'sun', modes: STARTERS.map(s => s.m).concat('untangle') },
  ...GROUPS.map(g => ({ id: g.k, title: g.title, pitch: g.pitch, tone: g.tone, modes: g.modes })),
]

/** The dashed path between two islands, drawn in as you scroll down. */
function Path({ flip, i }: { flip: boolean; i: number }) {
  return (
    <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="-my-1 block h-12 w-full text-line" aria-hidden="true">
      <motion.path d={flip ? 'M70 0 C70 22, 30 18, 30 40' : 'M30 0 C30 22, 70 18, 70 40'} fill="none" stroke="currentColor" strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round"
        vectorEffect="non-scaling-stroke" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true }} transition={{ duration: 0.6, delay: 0.1 + i * 0.05 }} />
    </svg>
  )
}

function MapLook({ who }: { who: Who }) {
  const here = who === 'new' ? 'start' : 'detective'
  const [open, setOpen] = useState<string | null>(here)
  const [piOn, setPiOn] = useState(here)
  const tap = (id: string) => { sound.hop(); setPiOn(id); setOpen(o => (o === id ? null : id)) }
  const done = (is: Island) => is.modes.filter(m => STARS[m]).length

  return (
    <div>
      <PiSays mood={who === 'new' ? 'greet' : 'proud'} title={who === 'new' ? 'Welcome to Puzzle Land!' : 'On to Detective!'}
        line={who === 'new' ? 'Start on Starter Island, then go anywhere you like. Nothing is locked.' : `You've played games on 4 islands. Mines is next.`} />

      <div className="mt-6">
        {ISLANDS.map((is, i) => {
          const [face, side, text] = PALETTE[is.tone]
          const left = i % 2 === 0
          const isOpen = open === is.id
          return (
            <div key={is.id}>
              {i > 0 && <Path flip={!left} i={i} />}
              <motion.div layout initial={{ opacity: 0, scale: 0.9, x: left ? -20 : 20 }} whileInView={{ opacity: 1, scale: 1, x: 0 }} viewport={{ once: true }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
                className={`relative w-[86%] ${left ? '' : 'ml-auto'}`}>
                <AnimatePresence>
                  {piOn === is.id && (
                    <motion.div key="pi" layoutId="map-pi" className={`absolute -top-10 z-10 ${left ? 'right-2' : 'left-2'}`}
                      initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>
                      <Mascot mood="cheer" size={56} />
                    </motion.div>
                  )}
                </AnimatePresence>
                <motion.button type="button" onClick={() => tap(is.id)} whileTap={{ y: 4, scale: 0.98 }} aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 rounded-[2rem] p-4 text-left" style={{ background: face, color: text, boxShadow: `0 7px 0 ${side}` }}>
                  <span className="flex-1">
                    {is.id === here && <span className="mb-1 inline-block rounded-full bg-white/70 px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-deep">{who === 'new' ? 'START HERE' : 'YOU ARE HERE'}</span>}
                    <span className="block font-display text-xl font-bold leading-tight">{is.title}</span>
                    <span className="block text-sm font-bold opacity-80">{is.pitch}</span>
                  </span>
                  <span className="flex flex-col items-end gap-2">
                  {/* The island's first two games, drawn as their little pictures. */}
                  <span className="flex gap-1">{is.modes.slice(0, 2).map(m => <MiniArt key={m} to={game(m).to} />)}</span>
                  <span className="flex -space-x-2">
                    {is.modes.slice(0, 4).map(m => (
                      <span key={m} className="relative grid size-7 place-items-center rounded-full border-2 bg-white/50" style={{ borderColor: side }}>
                        <Icon name={game(m).icon} size={14} />
                        {who === 'back' && STARS[m] !== undefined && <span className="absolute -right-1 -bottom-1 size-3.5 rounded-full border-2 border-white bg-[#ffb400]" />}
                      </span>
                    ))}
                  </span>
                  </span>
                </motion.button>
                {who === 'back' && (
                  <div className="mt-2 ml-3 text-xs font-extrabold text-muted"><span className="num">{done(is)}</span> of <span className="num">{is.modes.length}</span> played</div>
                )}
              </motion.div>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <motion.div initial="h" animate="s" variants={stagger} className="grid gap-2.5 pt-4">
                      {is.modes.map(m => <Row key={m} g={game(m)} stars={who === 'back' ? STARS[m] : undefined}
                        why={is.id === 'start' ? STARTERS.find(s => s.m === m)?.why : undefined} />)}
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
      <Training />
    </div>
  )
}

// ---------- The page ----------

export default function HomeProto() {
  const [look, setLook] = useState<Look>('picker')
  const [who, setWho] = useState<Who>('new')
  return (
    <div>
      <PageTitle title="New Home" sub="Three looks for a Home that welcomes anyone on their first visit." back="/lab" />
      <div className="flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'shelves', label: 'Shelves' }, { v: 'picker', label: 'Picker' }, { v: 'map', label: 'Map' }]} />
        <Segmented value={who} onChange={setWho} options={[{ v: 'new', label: 'New player' }, { v: 'back', label: 'Returning' }]} />
      </div>
      <div className="mt-6">
        {look === 'shelves' && <Shelves key={`s-${who}`} who={who} />}
        {look === 'picker' && <Picker key={`p-${who}`} who={who} />}
        {look === 'map' && <MapLook key={`m-${who}`} who={who} />}
      </div>
    </div>
  )
}
