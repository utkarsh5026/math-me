import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented, PALETTE, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Burst, blast } from '../components/Celebrate'
import { HoldBtn } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import { sfx, buzz } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * PROTOTYPE: Hive (seven letters). Make words of 4 or more letters from seven
 * letters; every word must use the middle letter, and letters can repeat.
 * Fake data only: three boards made offline from the SCOWL lists (no S, so
 * plurals don't flood the board), with their full answer lists. Nothing here
 * writes to storage or awards anything.
 *
 * Score is the share of everyday ("common") words found; the rest of the big
 * list still counts as bonus words, so a real word is never refused.
 *
 * Two directions behind a switch:
 *   A Bloom — the letters are a flower: a sun centre and six candy petals.
 *             Found words grow as a garden of chips.
 *   B Tower — the letters are one row of chunky keys with the middle key in
 *             the centre; each found word is a brick on Pi's tower.
 */

// ---------- fake boards (made offline from the word lists) ----------

type Level = 'easy' | 'medium' | 'hard'
type Board = { level: Level; letters: string; centre: string; common: string[]; extra: string[] }
const BOARDS: Board[] = [
  { level: 'easy', letters: 'acgiknt', centre: 'c',
    common: 'acting attack attacking cant citing intact kick kicking nick nicking tack tacking tactic tick'.split(' '),
    extra: 'acacia acing antic anticking attic cacti caging caking cancan caning canning cantata canting catkin gigantic icing inciting knack knickknack niacin tacit tact tactician ticking titanic'.split(' ') },
  { level: 'medium', letters: 'abelopr', centre: 'p',
    common: 'appeal appear apple leap loop opera pale paper parallel peer people plea polar pole poll pool poor poorer pope prepare probable proper rope'.split(' '),
    extra: 'appal appall apparel bebop beep beeper bleep bleeper bloop blooper elope lapel leaper leper lollop lope opal operable paella paler pall pallbearer pallor palpable papa papal paperer parable parabola pare parer parlor parole parolee peal pear pearl pebble peel peeler peep peepbo peeper pepper pleb plebe plop polo poplar poppa popper pore prep probe prole prop propel propeller properer rappel rapper reap reaper reappear reparable repeal repel ropeable roper'.split(' ') },
  { level: 'hard', letters: 'aefinrt', centre: 'r',
    common: 'affair after area arena earn eater enter entertain entire fainter fair fairer fare fear finer fire free inertia infer inner inter interfere irate irritate near nearer rain rant rare rarer rate rear refer refine refrain reiterate rent retain retire tear tire train treat tree'.split(' '),
    extra: 'aerate aerie afar afferent afire airfare airier anteater aria arrant artier atria attar attire earner eerie eerier efferent entertainer entrant entreat errant errata faerie fainer fanfare farina farrier fatter fattier fern fernier ferret fetter fierier fifer firer fitter frat freer fret friar fritter iffier inaner inerrant inert infra intern internee internet intranet irritant iterate itinerant naffer narrate natter nattier neater niftier niter nitrate nitre nitrite raffia raft rafter rainier ranee ranter rater ratifier rattan ratter rattier reattain reef reefer reenter referee referent referrer refiner refit rein rennet rennin renter reran retainer retie retina retiree retrain retreat rife rifer riff riffraff rift rite tanner tantra tare tariff tarn tarrier tart tartan tartar tarter tater tatter tattier tearier teenier teeter tenner tern terrain terrier terrine tetra tiara tier tinier tinnier titter trainee trainer trait trier trite triter'.split(' ') },
]

const MIN = 4
const distinct = (w: string) => new Set(w).size
const isSeven = (w: string) => distinct(w) === 7
/** Milestones on the way to every everyday word, as shares of them. */
const STAGES = [
  { at: 0, name: 'Just started' },
  { at: 0.25, name: 'Warming up' },
  { at: 0.5, name: 'Halfway' },
  { at: 0.75, name: 'Sharp' },
  { at: 1, name: 'Every word' },
]
const stageOf = (share: number) => STAGES.reduce((s, x, i) => (share >= x.at ? i : s), 0)
const PETALS: Tone[] = ['pink', 'sky', 'mint', 'lilac', 'orange', 'lime']

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  ctx ??= new AudioContext()
  const c = ctx, o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const proto = {
  /** NEW `pluck`: a letter tapped. A short triangle note that climbs a step per letter in the word, so a long word sounds like a little run. */
  pluck(n = 0) { if (!soundOn()) return; note(440 * Math.pow(2, (Math.min(n, 9) * 2) / 12), 0, 0.06, 'triangle', 0.07) },
  /** NEW `seven`: a word that uses all seven letters. Seven quick sine notes up a major scale, then a bright chord. */
  seven() {
    if (!soundOn()) return
    ;[523, 587, 659, 698, 784, 880, 988].forEach((f, i) => note(f, i * 0.045, 0.12, 'sine', 0.1))
    ;[1046, 1318, 1568].forEach(f => note(f, 0.34, 0.5, 'triangle', 0.09))
  },
}

// ---------- the engine ----------

type Flash = { msg: string; kind: 'bad' | 'dup' | 'bonus' | 'good' | 'seven'; n: number; word?: string } | null

function useHive(board: Board) {
  const common = useMemo(() => new Set(board.common), [board])
  const extra = useMemo(() => new Set(board.extra), [board])
  const outer = useMemo(() => [...board.letters].filter(c => c !== board.centre), [board])
  const [order, setOrder] = useState(outer)
  const [word, setWord] = useState('')
  const [found, setFound] = useState<string[]>([])
  const [bonus, setBonus] = useState<string[]>([])
  const [flash, setFlash] = useState<Flash>(null)
  const [stage, setStage] = useState(0)
  const [pi, react] = usePi('think')
  const n = useRef(0)

  const reset = useCallback(() => { setOrder(outer); setWord(''); setFound([]); setBonus([]); setFlash(null); setStage(0) }, [outer])
  useEffect(() => { reset() }, [reset])

  const share = found.length / board.common.length
  const done = found.length === board.common.length
  const say = (f: Omit<NonNullable<Flash>, 'n'>) => setFlash({ ...f, n: ++n.current })

  const type = (c: string) => {
    if (done || !board.letters.includes(c) || word.length >= 15) return
    proto.pluck(word.length); setWord(w => w + c)
  }
  const back = () => { if (word) { setWord(w => w.slice(0, -1)); sfx.tap() } }
  const shuffle = () => {
    sfx.slide(3)
    setOrder(o => { let next = o; while (next.join('') === o.join('')) next = [...o].sort(() => Math.random() - 0.5); return next })
  }

  const submit = (w = word) => {
    if (done || !w) return
    setWord('')
    const bad = (msg: string, word?: string) => { say({ msg, kind: 'bad', word }); sfx.bump(); buzz(40); react('oops') }
    if (w.length < MIN) return bad('Too short: 4 letters or more')
    if (!w.includes(board.centre)) return bad(`Every word needs ${board.centre.toUpperCase()}`)
    if (found.includes(w) || bonus.includes(w)) { say({ msg: 'Found already', kind: 'dup', word: w }); sfx.bump(); return }
    if (common.has(w)) {
      const next = [...found, w]
      setFound(next)
      const st = stageOf(next.length / board.common.length)
      if (isSeven(w)) { say({ msg: 'Seven! Every letter', kind: 'seven', word: w }); proto.seven(); react('starstruck'); blast(0.6) }
      else { say({ msg: w.length >= 6 ? 'Lovely long one' : 'Nice', kind: 'good', word: w }); sfx.correct(Math.min(next.length, 12)); react('correct') }
      if (st > stage) { setStage(st); setTimeout(() => { sfx.combo(); react(st === STAGES.length - 1 ? 'party' : 'cheer') }, 260) }
      return
    }
    if (extra.has(w)) { setBonus(b => [...b, w]); say({ msg: 'Bonus word', kind: 'bonus', word: w }); sfx.plink(4); react('impressed'); return }
    bad('Not in the word list', w)
  }

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'enter') { e.preventDefault(); submit() }
      else if (k === 'backspace') back()
      else if (k === ' ') { e.preventDefault(); shuffle() }
      else if (/^[a-z]$/.test(k)) type(k)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })

  const left = board.common.filter(w => !found.includes(w))
  return { board, order, word, found, bonus, flash, share, stage, done, left, type, back, shuffle, submit, reset, pi, react, setWord }
}
type Hive = ReturnType<typeof useHive>

// ---------- shared pieces ----------

/** The word being typed: centre letters in sun, others in ink; shakes on a miss. */
function WordLine({ h }: { h: Hive }) {
  const f = h.flash
  return (
    <div className="relative flex h-14 items-center justify-center">
      <motion.div key={f?.kind === 'bad' || f?.kind === 'dup' ? f.n : 'w'} animate={f && (f.kind === 'bad' || f.kind === 'dup') ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.32 }}
        className="flex min-w-24 items-center justify-center gap-0.5 border-b-4 border-line px-2 pb-1 font-display text-4xl font-bold uppercase tracking-wide">
        {h.word
          ? [...h.word].map((c, i) => <motion.span key={i} initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 26 }}
              className={c === h.board.centre ? 'text-sun-d' : 'text-ink'}>{c}</motion.span>)
          : <span className="text-2xl text-lilac-d">type or tap</span>}
        <motion.span className="ml-0.5 h-8 w-1 rounded bg-violet" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1, repeat: Infinity }} />
      </motion.div>
    </div>
  )
}

/** One-line message under the word: what just happened. */
function FlashLine({ h }: { h: Hive }) {
  const f = h.flash
  const tone: Record<NonNullable<Flash>['kind'], string> = { bad: 'bg-coral-l text-bad', dup: 'bg-soft text-muted', bonus: 'bg-lilac text-deep', good: 'bg-mint-l text-mint-d', seven: 'bg-sun text-deep' }
  return (
    <div className="flex h-8 items-center justify-center">
      <AnimatePresence mode="wait">
        {f && <motion.span key={f.n} initial={{ y: 6, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }}
          className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-extrabold ${tone[f.kind]}`}>
          {f.msg}{f.word && f.kind !== 'bad' ? `: ${f.word.toUpperCase()}` : ''}
          {f.kind === 'good' && <b className="ml-1">+1</b>}
        </motion.span>}
      </AnimatePresence>
    </div>
  )
}

/** Progress: found of the everyday words, with the five stage pips. */
function Meter({ h }: { h: Hive }) {
  return (
    <div className="mx-auto flex max-w-sm items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
      <div className="flex-1">
        <div className="flex items-baseline justify-between">
          <motion.span key={h.stage} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="font-display text-base font-bold">{STAGES[h.stage].name}</motion.span>
          <span className="num text-sm font-extrabold text-muted">{h.found.length} / {h.board.common.length}{h.bonus.length > 0 && <span className="text-violet"> · +{h.bonus.length} bonus</span>}</span>
        </div>
        <div className="relative mt-1.5 h-3 rounded-full bg-soft">
          <motion.div className="absolute inset-y-0 left-0 rounded-full bg-mint" initial={false} animate={{ width: `${h.share * 100}%` }} transition={{ type: 'spring', stiffness: 260, damping: 28 }} />
          {STAGES.slice(1, -1).map((s, i) => (
            <span key={s.at} className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card ${h.stage > i ? 'bg-mint-d' : 'bg-line'}`} style={{ left: `${s.at * 100}%` }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Controls({ h }: { h: Hive }) {
  return (
    <div className="mx-auto mt-3 flex max-w-sm gap-2">
      <Btn tone="white" depth={5} className="flex-1 text-base" onClick={h.back} aria-label="Delete a letter"><Icon name="del" size={22} className="mx-auto" /></Btn>
      <Btn tone="white" depth={5} className="flex-1 text-base" onClick={h.shuffle} aria-label="Shuffle letters"><Icon name="refresh" size={22} className="mx-auto" /></Btn>
      <Btn tone="violet" depth={5} className="flex-[2] text-base" silent onClick={() => h.submit()}>Enter</Btn>
    </div>
  )
}

// ---------- A: Bloom ----------

/** Six petals around a sun centre. Positions are fixed slots; shuffling moves letters between slots with a spring. */
function Flower({ h }: { h: Hive }) {
  const R = 88
  const [pop, setPop] = useState<{ c: string; n: number } | null>(null)
  const tap = (c: string) => { h.type(c); setPop({ c, n: Date.now() }) }
  const f = h.flash
  return (
    <div className="relative mx-auto my-1 size-64 short:-my-3 short:scale-[0.86]">
      {h.order.map((c, i) => {
        const a = (i * Math.PI) / 3 - Math.PI / 2
        const [face, side, ink] = PALETTE[PETALS[i]]
        return (
          <motion.button key={c} type="button" aria-label={c} onClick={() => tap(c)}
            className="absolute left-1/2 top-1/2 -ml-9 -mt-9 grid size-18 place-items-center rounded-full font-display text-3xl font-bold uppercase"
            style={{ background: face, color: ink, boxShadow: `0 5px 0 ${side}` }}
            initial={false} animate={{ x: Math.cos(a) * R, y: Math.sin(a) * R, scale: pop?.c === c ? [1, 1.18, 1] : 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24 }}>
            {c}
          </motion.button>
        )
      })}
      <motion.button type="button" aria-label={`${h.board.centre}, the middle letter`} onClick={() => tap(h.board.centre)}
        className="absolute left-1/2 top-1/2 -ml-11 -mt-11 grid size-22 place-items-center rounded-full font-display text-4xl font-bold uppercase text-deep"
        style={{ background: PALETTE.sun[0], boxShadow: `0 6px 0 ${PALETTE.sun[1]}, 0 0 0 6px color-mix(in srgb, ${PALETTE.sun[0]} 30%, transparent)` }}
        animate={f?.kind === 'bad' && f.msg.startsWith('Every') ? { scale: [1, 1.15, 1, 1.15, 1] } : f?.kind === 'seven' ? { rotate: [0, 360] } : { scale: 1 }}
        transition={{ duration: f?.kind === 'seven' ? 0.6 : 0.5 }} whileTap={{ y: 4 }}>
        {h.board.centre}
        {f?.kind === 'seven' && <Burst key={f.n} color={PALETTE.sun[0]} r={70} n={12} />}
      </motion.button>
    </div>
  )
}

/** Found words as small chips, newest first, coloured by length. */
function Garden({ h }: { h: Hive }) {
  const tone = (w: string): Tone => (isSeven(w) ? 'sun' : w.length >= 7 ? 'pink' : w.length >= 6 ? 'sky' : w.length === 5 ? 'mint' : 'lime')
  const words = [...h.found].reverse()
  return (
    <div className="mx-auto mt-3 max-w-sm">
      <div className="flex h-[4.25rem] flex-wrap content-start gap-1.5 overflow-hidden">
        {words.length === 0 && <p className="w-full text-center text-sm font-bold text-muted">Your words grow here</p>}
        <AnimatePresence initial={false}>
          {words.map(w => {
            const [face, side, ink] = PALETTE[tone(w)]
            return <motion.span key={w} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}
              className="rounded-lg px-1.5 py-0.5 font-display text-sm font-bold uppercase" style={{ background: face, color: ink, boxShadow: `0 2px 0 ${side}` }}>{w}</motion.span>
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Bloom({ h }: { h: Hive }) {
  return <>
    <div className="mx-auto flex max-w-sm items-center gap-2">
      <div className="-my-2 shrink-0"><Mascot {...h.pi} size={56} /></div>
      <div className="flex-1"><Meter h={h} /></div>
    </div>
    <WordLine h={h} />
    <FlashLine h={h} />
    <Flower h={h} />
    <Controls h={h} />
    <Garden h={h} />
  </>
}

// ---------- B: Tower ----------

/** Each found word is a brick as wide as the word; the newest lands on top of Pi's tower. */
function TowerStack({ h }: { h: Hive }) {
  const shown = h.found.slice(-6)
  const hidden = h.found.length - shown.length
  const brick = (w: string): Tone => (isSeven(w) ? 'sun' : w.length >= 6 ? 'pink' : w.length === 5 ? 'sky' : 'mint')
  return (
    <div className="mx-auto flex h-48 max-w-sm items-end gap-3 short:h-40">
      <div className="mb-1 shrink-0"><Mascot {...h.pi} size={84} /></div>
      <div className="flex flex-1 flex-col-reverse items-center gap-1">
        {hidden > 0 && <span className="rounded-lg bg-soft px-2 text-xs font-extrabold text-muted">+{hidden} below</span>}
        {h.found.length === 0 && <p className="text-sm font-bold text-muted">Every word is a brick</p>}
        <AnimatePresence initial={false}>
          {shown.map(w => {
            const [face, side, ink] = PALETTE[brick(w)]
            return <motion.span key={w} initial={{ y: -80, opacity: 0, rotate: -6 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 20 }}
              className="rounded-md py-0.5 text-center font-display text-sm font-bold uppercase" style={{ width: `${Math.min(100, 28 + w.length * 9)}%`, background: face, color: ink, boxShadow: `0 3px 0 ${side}` }}>{w}</motion.span>
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

/** All seven letters in one row of chunky keys; the middle key is the required letter. */
function KeyRow({ h }: { h: Hive }) {
  const keys = [...h.order.slice(0, 3), h.board.centre, ...h.order.slice(3)]
  const f = h.flash
  return (
    <div className="mx-auto mt-1 grid max-w-sm grid-cols-7 gap-1.5">
      {keys.map((c, i) => {
        const mid = i === 3
        const [face, side, ink] = mid ? PALETTE.sun : PALETTE.white
        return (
          <motion.button key={c} layout type="button" aria-label={mid ? `${c}, the middle letter` : c} onClick={() => h.type(c)}
            className={`relative grid h-16 place-items-center rounded-2xl font-display text-3xl font-bold uppercase short:h-14 ${mid ? '-mt-2 h-20 short:h-16' : ''}`}
            style={{ background: face, color: ink, boxShadow: `0 5px 0 ${side}`, border: mid ? undefined : '2px solid var(--color-line)' }}
            animate={mid && f?.kind === 'bad' && f.msg.startsWith('Every') ? { y: [0, -8, 0, -8, 0] } : { y: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 26 }} whileTap={{ y: 4, boxShadow: `0 1px 0 ${side}` }}>
            {c}
            {mid && f?.kind === 'seven' && <Burst key={f.n} color={PALETTE.sun[0]} r={60} n={12} />}
          </motion.button>
        )
      })}
    </div>
  )
}

function Tower({ h }: { h: Hive }) {
  return <>
    <Meter h={h} />
    <div className="mt-2"><TowerStack h={h} /></div>
    <WordLine h={h} />
    <FlashLine h={h} />
    <KeyRow h={h} />
    <Controls h={h} />
  </>
}

// ---------- hints and results ----------

function hintLines(h: Hive, step: number) {
  const left = h.left
  if (!left.length) return []
  const byLen = new Map<number, number>()
  for (const w of left) byLen.set(w.length, (byLen.get(w.length) ?? 0) + 1)
  const starts = new Map<string, number>()
  for (const w of left) starts.set(w.slice(0, 2), (starts.get(w.slice(0, 2)) ?? 0) + 1)
  const pick = [...left].sort((a, b) => a.length - b.length)[0]
  return [
    `Words left by length: ${[...byLen].sort((a, b) => a[0] - b[0]).map(([n, c]) => `${c} of ${n}`).join(', ')}.`,
    `They start with: ${[...starts].sort().map(([s, c]) => `${s.toUpperCase()} ×${c}`).join(', ')}.`,
    `One of them: ${pick.slice(0, Math.ceil(pick.length / 2)).toUpperCase()}${'_'.repeat(pick.length - Math.ceil(pick.length / 2))}`,
  ].slice(0, step)
}

/** Groups every everyday word by a shared ending, so the pattern behind the board shows after play. */
const ENDINGS = ['ing', 'er', 'ion', 'ate', 'le', 'al', 'ent']
function groups(words: string[]) {
  const out = new Map<string, string[]>()
  for (const w of words) {
    const e = ENDINGS.find(x => w.endsWith(x) && w.length > x.length + 2) ?? 'other'
    out.set(e, [...(out.get(e) ?? []), w])
  }
  return [...out].sort((a, b) => (a[0] === 'other' ? 1 : b[0] === 'other' ? -1 : b[1].length - a[1].length))
}

function Results({ h, onAgain }: { h: Hive; onAgain: () => void }) {
  const pct = Math.round(h.share * 100)
  const sevens = h.board.common.filter(isSeven)
  return (
    <div className="mx-auto grid max-w-md gap-3">
      <Card className="text-center">
        <div className="flex justify-center"><Mascot mood={pct === 100 ? 'party' : pct >= 50 ? 'proud' : 'encourage'} size={96} /></div>
        <p className="mt-1 font-display text-3xl font-bold">{STAGES[h.stage].name}</p>
        <p className="font-semibold text-muted">You found {h.found.length} of {h.board.common.length} everyday words ({pct}%){h.bonus.length > 0 && `, plus ${h.bonus.length} bonus`}.</p>
        <p className="mt-1 text-sm font-bold text-body">{sevens.some(w => h.found.includes(w)) ? 'You found the seven-letter word.' : `The seven: ${sevens.map(w => w.toUpperCase()).join(', ')}`}</p>
      </Card>
      <Card>
        <p className="mb-2 font-display text-lg font-bold">Every word on this board, by ending</p>
        <div className="grid gap-2">
          {groups(h.board.common).map(([e, ws]) => (
            <div key={e} className="flex flex-wrap items-center gap-1.5">
              <span className="w-12 shrink-0 font-display text-sm font-bold text-violet">{e === 'other' ? 'other' : `-${e}`}</span>
              {ws.map((w, i) => {
                const got = h.found.includes(w)
                return <motion.span key={w} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                  className={`rounded-lg px-1.5 py-0.5 font-display text-sm font-bold uppercase ${got ? 'bg-mint text-deep' : 'bg-soft text-lilac-d'}`}>{w}</motion.span>
              })}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs font-bold text-muted">Mint are yours. Endings like -ING and -ER are where most words hide: find one, then try it on other stems.</p>
      </Card>
      <Btn tone="violet" onClick={onAgain}>Play again</Btn>
    </div>
  )
}

// ---------- page ----------

type Screen = 'play' | 'results' | 'home'

export default function HiveProto() {
  const [dir, setDir] = useState<'bloom' | 'tower'>('bloom')
  const [level, setLevel] = useState<Level>('easy')
  const [screen, setScreen] = useState<Screen>('play')
  const [hint, setHint] = useState(0)
  const board = BOARDS.find(b => b.level === level)!
  const h = useHive(board)
  useEffect(() => { setHint(0) }, [board])
  useEffect(() => { if (h.done) { blast(1); sfx.win(); const t = setTimeout(() => setScreen('results'), 900); return () => clearTimeout(t) } }, [h.done])

  const again = () => { h.reset(); setHint(0); setScreen('play') }
  const findOne = (pred: (w: string) => boolean = () => true) => { const w = h.left.find(pred); if (w) h.submit(w) }
  const nextStage = () => {
    const goal = STAGES[Math.min(h.stage + 1, STAGES.length - 1)].at * board.common.length
    const need = Math.max(1, Math.ceil(goal) - h.found.length)
    h.left.slice(0, need).forEach((w, i) => setTimeout(() => h.submit(w), i * 60))
  }

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <PageTitle title="Hive" sub="Prototype: words from seven letters" back="/lab" />

      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'bloom', label: 'A Bloom' }, { v: 'tower', label: 'B Tower' }]} />
        <Segmented value={level} onChange={v => { setLevel(v); setScreen('play') }} options={[{ v: 'easy', label: 'Easy' }, { v: 'medium', label: 'Medium' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        <Chip on={screen === 'play'} onClick={() => setScreen('play')}>Play</Chip>
        <Chip on={screen === 'results'} tone="mint" onClick={() => setScreen('results')}>Results</Chip>
        <Chip on={screen === 'home'} tone="pink" onClick={() => setScreen('home')}>Home card</Chip>
      </div>

      {screen === 'home' && (
        <div className="mx-auto grid max-w-sm gap-3">
          <p className="text-center text-sm font-bold text-muted">Proposed: a sun banner in the Words row, next to Ladder's pink one.</p>
          <motion.div whileTap={{ y: 4 }} className="rounded-3xl p-5" style={{ background: PALETTE.sun[0], boxShadow: `0 6px 0 ${PALETTE.sun[1]}`, color: PALETTE.sun[2] }}>
            <div className="flex items-center gap-4">
              <div className="relative size-14 shrink-0">
                {PETALS.map((t, i) => { const a = (i * Math.PI) / 3; return <span key={t} className="absolute left-1/2 top-1/2 -ml-2.5 -mt-2.5 size-5 rounded-full" style={{ background: PALETTE[t][0], transform: `translate(${Math.cos(a) * 17}px, ${Math.sin(a) * 17}px)` }} /> })}
                <span className="absolute left-1/2 top-1/2 -ml-3 -mt-3 size-6 rounded-full bg-white/90" />
              </div>
              <div className="flex-1">
                <p className="font-display text-2xl font-bold">Hive</p>
                <p className="font-semibold">Seven letters, how many words?</p>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {screen === 'results' && <Results h={h} onAgain={again} />}

      {screen === 'play' && <>
        {dir === 'bloom' ? <Bloom h={h} /> : <Tower h={h} />}
        <div className="mx-auto mt-3 flex max-w-sm gap-2">
          <HoldBtn onDone={() => { setHint(x => Math.min(3, x + 1)); h.react('encourage') }} disabled={hint >= 3 || h.done}>
            {hint === 0 ? 'Hold for a hint' : hint < 3 ? 'Next hint' : 'No more hints'}
          </HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 text-base" onClick={() => setScreen('results')}>Finish</Btn>
        </div>
        <AnimatePresence>
          {hint > 0 && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto mt-3 max-w-sm">
              <Card tone="sun" className="text-sm font-bold">{hintLines(h, hint).map((t, i) => <p key={i}>{i + 1}. {t}</p>)}</Card>
            </motion.div>
          )}
        </AnimatePresence>
      </>}

      <Card className="mx-auto mt-8 max-w-md">
        <p className="mb-2 font-display text-lg font-bold">Moments (prototype controls)</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => { setScreen('play'); findOne(w => !isSeven(w)) }}>Find a word</Chip>
          <Chip on={false} tone="sun" onClick={() => { setScreen('play'); findOne(isSeven) }}>Find the seven</Chip>
          <Chip on={false} tone="lilac" onClick={() => { setScreen('play'); const w = board.extra.find(x => !h.bonus.includes(x)); if (w) h.submit(w) }}>Bonus word</Chip>
          <Chip on={false} tone="coral" onClick={() => { setScreen('play'); h.submit(board.letters.slice(0, 4).replace(board.centre, '') + board.centre + 'q') }}>Not a word</Chip>
          <Chip on={false} tone="orange" onClick={() => { setScreen('play'); h.submit([...board.letters].filter(c => c !== board.centre).slice(0, 4).join('')) }}>No middle letter</Chip>
          <Chip on={false} tone="sky" onClick={() => { setScreen('play'); if (h.found[0]) h.submit(h.found[0]) }}>Found already</Chip>
          <Chip on={false} tone="pink" onClick={() => { setScreen('play'); nextStage() }}>Next stage</Chip>
          <Chip on={false} tone="violet" onClick={() => proto.pluck(3)}>Play "pluck"</Chip>
          <Chip on={false} tone="violet" onClick={() => proto.seven()}>Play "seven"</Chip>
          <Chip on={false} onClick={again}>Start over</Chip>
        </div>
      </Card>
    </div>
  )
}
