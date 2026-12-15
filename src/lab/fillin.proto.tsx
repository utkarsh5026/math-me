import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented, PALETTE, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { HoldBtn } from '../components/PuzzleKit'
import { sfx, buzz } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * PROTOTYPE: Fill-in. A crossword-shaped grid with no clues: you get the list
 * of words, and each one goes in exactly one gap. Crossing letters must agree.
 * Fake data only: six boards made offline from the everyday word list. The
 * generator kept a board only if it has exactly one answer and can be solved
 * by pure reasoning (some gap has only one word that fits, or some word has
 * only one gap it fits), so you never have to guess. Nothing here writes to
 * storage or awards anything.
 *
 * Two directions behind a switch:
 *   A Tray  — gap first: tap a gap in the grid, then a word from the tray
 *             below, grouped by length. Calm, newspaper-like white tiles.
 *   B Cards — word first: tap a candy word card, every gap it fits in
 *             pulses, tap one. Placed words keep their card's colour.
 */

// ---------- fake boards (made offline; '.' is a black square) ----------

type Level = 'easy' | 'medium' | 'hard'
const BOARDS: { level: Level; rows: string[] }[] = [
  { level: 'easy', rows: ['rips..', '..i.l.', 'senses', 'o.t.a.', 'n...n.', '.lies.'] },
  { level: 'easy', rows: ['m......', 'e...d..', 'socket.', 's.y.l..', '.scotch', '..l.a..', '.wee...'] },
  { level: 'medium', rows: ['.......w', '.....p.i', '....warn', '..b..c.s', 'brother.', 'u.w...i.', 'c...fan.', 'k.....g.', 'sane....'] },
  { level: 'medium', rows: ['swept...', '...i.j..', 'planned.', '.a.t.a..', '.t.sin..', '.e...saw', '.......i', '..resent'] },
  { level: 'hard', rows: ['.eats.cats', '...r..h...', '...i..a.t.', '.creative.', '.o.s..r.n.', 'hit.lost..', '.n.f...a..', '.egos..l..', '.d.r.sole.'] },
  { level: 'hard', rows: ['...moment.', '.c..u.....', 'plant..sum', '.a.e...w..', '.i.s...e..', '.motorway.', '..v..o.r..', 'shed.lest.', '..r..e..e.', '........n.'] },
]

type Slot = { id: number; dir: 'a' | 'd'; cells: string[]; answer: string }
const key = (r: number, c: number) => `${r},${c}`

/** Every run of two or more white squares, across then down. */
function slotsOf(rows: string[]): Slot[] {
  const out: Slot[] = []
  const H = rows.length, W = rows[0].length
  const at = (r: number, c: number) => (r >= 0 && r < H && c >= 0 && c < W ? rows[r][c] : '.')
  for (const dir of ['a', 'd'] as const)
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
      const [pr, pc, dr, dc] = dir === 'a' ? [r, c - 1, 0, 1] : [r - 1, c, 1, 0]
      if (at(r, c) === '.' || at(pr, pc) !== '.') continue
      const cells: string[] = []; let w = ''
      for (let i = 0; at(r + dr * i, c + dc * i) !== '.'; i++) { cells.push(key(r + dr * i, c + dc * i)); w += at(r + dr * i, c + dc * i) }
      if (w.length >= 2) out.push({ id: out.length, dir, cells, answer: w })
    }
  return out
}

/** Candy tone per word length, so a length reads at a glance. */
const LEN_TONE: Record<number, Tone> = { 3: 'sky', 4: 'mint', 5: 'pink', 6: 'sun', 7: 'lilac', 8: 'orange' }
const toneOf = (n: number): Tone => LEN_TONE[n] ?? 'lime'

// ---------- proposed new sound (move into sfx when built) ----------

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
  /** NEW `snap`: a word locks into its gap. A low knock and a quick bright click a beat later, like a tile clicking into a frame. */
  snap() { if (!soundOn()) return; note(180, 0, 0.07, 'sine', 0.12, 120); note(1320, 0.03, 0.05, 'triangle', 0.06) },
}
/** Letters land one after another, each a step higher (the Hive `pluck`), then the snap. */
function dropSound(n: number) {
  for (let i = 0; i < n; i++) setTimeout(() => sfx.pluck(i), i * 45)
  setTimeout(() => proto.snap(), n * 45 + 20)
}

// ---------- shared game state ----------

type Clash = { cells: string[]; n: number } | null

function useFill(rows: string[]) {
  const slots = useMemo(() => slotsOf(rows), [rows])
  const words = useMemo(() => slots.map(s => s.answer).sort((a, b) => a.length - b.length || a.localeCompare(b)), [slots])
  const [placed, setPlaced] = useState<Record<number, string>>({})
  const [clash, setClash] = useState<Clash>(null)
  const [lifts, setLifts] = useState(0)
  const [landed, setLanded] = useState<{ id: number; n: number } | null>(null)
  const [pi, react] = usePi('think')
  const n = useRef(0)

  useEffect(() => { setPlaced({}); setClash(null); setLifts(0); setLanded(null) }, [rows])

  const letters = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of slots) { const w = placed[s.id]; if (w) s.cells.forEach((k, i) => m.set(k, w[i])) }
    return m
  }, [slots, placed])
  const slotOfWord = (w: string) => { const e = Object.entries(placed).find(([, x]) => x === w); return e ? +e[0] : -1 }
  const used = new Set(Object.values(placed))
  const done = Object.keys(placed).length === slots.length

  /** Letters a slot would see if it were empty: crossings from the other placed words only. */
  const seen = (s: Slot, without = placed) => {
    const m = new Map<string, string>()
    for (const t of slots) { const w = without[t.id]; if (w && t.id !== s.id) t.cells.forEach((k, i) => m.set(k, w[i])) }
    return m
  }
  const clashCells = (w: string, s: Slot) => { const m = seen(s); return s.cells.filter((k, i) => m.has(k) && m.get(k) !== w[i]) }
  const fits = (w: string, s: Slot) => w.length === s.cells.length && clashCells(w, s).length === 0

  const place = (w: string, id: number) => {
    const s = slots[id]
    if (w.length !== s.cells.length) { setClash({ cells: s.cells, n: ++n.current }); sfx.bump(); buzz(30); react('shrug'); return false }
    const bad = clashCells(w, s)
    if (bad.length) { setClash({ cells: bad, n: ++n.current }); sfx.bump(); buzz(40); react('oops'); return false }
    const next = { ...placed }
    const from = slotOfWord(w); if (from >= 0) delete next[from]
    next[id] = w
    setPlaced(next); setClash(null); setLanded({ id, n: ++n.current })
    dropSound(w.length)
    const sameLen = words.filter(x => x.length === w.length)
    const all = Object.keys(next).length === slots.length
    if (all) { react('party') }
    else if (sameLen.every(x => Object.values(next).includes(x))) { setTimeout(() => sfx.trio(), w.length * 45 + 120); react('cheer') }
    else react(w.length >= 6 ? 'impressed' : 'correct')
    return true
  }
  const lift = (id: number) => {
    if (!placed[id]) return
    const next = { ...placed }; delete next[id]
    setPlaced(next); setLifts(x => x + 1); sfx.retract(); react('shrug')
  }
  /** A move you can be sure of now: a gap only one unused word fits, or a word that fits only one gap. */
  const sure = (): { id: number; w: string; why: 'gap' | 'word' } | null => {
    const left = words.filter(w => !used.has(w))
    for (const s of slots) if (!placed[s.id]) { const c = left.filter(w => fits(w, s)); if (c.length === 1) return { id: s.id, w: c[0], why: 'gap' } }
    for (const w of left) { const g = slots.filter(s => !placed[s.id] && fits(w, s)); if (g.length === 1) return { id: g[0].id, w, why: 'word' } }
    return null
  }
  const reset = () => { setPlaced({}); setClash(null); setLifts(0); setLanded(null) }
  /** Prototype only: fill every gap with its answer. */
  const solve = () => { setPlaced(Object.fromEntries(slots.map(s => [s.id, s.answer]))); dropSound(6) }
  return { rows, slots, words, placed, letters, used, done, clash, lifts, landed, pi, react, fits, place, lift, sure, reset, slotOfWord, solve }
}
type Fill = ReturnType<typeof useFill>

// ---------- the grid ----------

function useCell(cols: number) {
  const [w, setW] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth))
  useEffect(() => { const on = () => setW(window.innerWidth); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  return Math.min(44, Math.floor((Math.min(w, 448) - 40 - (cols - 1) * 3) / cols))
}

function Grid({ f, sel, glow, colour, onCell }: {
  f: Fill
  sel: number | null
  glow: Set<number>
  colour: boolean
  onCell: (r: number, c: number) => void
}) {
  const W = f.rows[0].length
  const size = useCell(W)
  const selCells = new Set(sel == null ? [] : f.slots[sel].cells)
  const glowCells = new Set([...glow].flatMap(id => f.slots[id].cells))
  const clash = new Set(f.clash?.cells ?? [])
  const tonesAt = (k: string) => f.slots.filter(s => f.placed[s.id] && s.cells.includes(k)).map(s => toneOf(s.cells.length))
  return (
    <div className="mx-auto grid w-max gap-[3px] pb-1" style={{ gridTemplateColumns: `repeat(${W}, ${size}px)` }}>
      {f.rows.flatMap((row, r) => [...row].map((ch, c) => {
        const k = key(r, c)
        if (ch === '.') return <div key={k} style={{ width: size, height: size }} aria-hidden />
        const letter = f.letters.get(k)
        const landed = f.landed && f.slots[f.landed.id].cells.indexOf(k)
        const isLanded = f.landed && landed !== null && landed !== undefined && landed >= 0
        const tones = colour ? tonesAt(k) : []
        const bg = tones.length === 2 ? `linear-gradient(135deg, ${PALETTE[tones[0]][0]} 50%, ${PALETTE[tones[1]][0]} 50%)`
          : tones.length === 1 ? PALETTE[tones[0]][0] : undefined
        return (
          <motion.button key={k} type="button" onClick={() => onCell(r, c)} aria-label={`Row ${r + 1}, column ${c + 1}${letter ? `, ${letter}` : ''}`}
            animate={clash.has(k) ? { x: [0, -5, 5, -3, 3, 0] } : glowCells.has(k) ? { scale: [1, 1.06, 1] } : { x: 0, scale: 1 }}
            transition={clash.has(k) ? { duration: 0.3 } : glowCells.has(k) ? { duration: 0.9, repeat: Infinity } : { duration: 0.1 }}
            style={{ width: size, height: size, background: bg, fontSize: size * 0.56, boxShadow: `0 3px 0 ${tones.length ? PALETTE[tones[0]][1] : 'var(--color-side)'}` }}
            className={`relative grid place-items-center rounded-md font-display font-bold uppercase leading-none
              ${bg ? 'text-deep' : clash.has(k) ? 'bg-coral-l text-bad' : selCells.has(k) ? 'bg-lilac text-deep ring-2 ring-violet ring-inset' : glowCells.has(k) ? 'bg-sun/60 text-deep ring-2 ring-sun-d ring-inset' : 'bg-card text-ink'}`}>
            {letter && (
              <motion.span key={`${letter}${isLanded ? f.landed!.n : ''}`}
                initial={isLanded ? { y: -size * 0.6, opacity: 0, scale: 1.3 } : false}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 600, damping: 22, delay: isLanded ? (landed as number) * 0.045 : 0 }}>{letter}</motion.span>
            )}
          </motion.button>
        )
      }))}
    </div>
  )
}

function Progress({ f }: { f: Fill }) {
  const got = Object.keys(f.placed).length
  return (
    <div className="mx-auto mb-2 flex max-w-sm items-center gap-3">
      <Mascot mood={f.pi.mood} play={f.pi.play} rest={f.pi.rest} size={52} />
      <div className="flex-1">
        <div className="flex justify-between font-display text-sm font-bold"><span>{got} of {f.slots.length} words in</span><span className="text-muted">{f.lifts > 0 && `${f.lifts} taken out`}</span></div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-soft">
          <motion.div className="h-full rounded-full bg-mint" animate={{ width: `${(got / f.slots.length) * 100}%` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} />
        </div>
      </div>
    </div>
  )
}

// ---------- A Tray: gap first ----------

function Tray({ f }: { f: Fill }) {
  const [sel, setSel] = useState<number | null>(null)
  useEffect(() => { setSel(null) }, [f.rows])
  const pickCell = (r: number, c: number) => {
    const k = key(r, c)
    const mine = f.slots.filter(s => s.cells.includes(k))
    if (!mine.length) return
    sfx.tap()
    const cur = sel != null ? mine.findIndex(s => s.id === sel) : -1
    setSel(mine[cur >= 0 ? (cur + 1) % mine.length : 0].id)
  }
  const s = sel == null ? null : f.slots[sel]
  const groups = [...new Set(f.words.map(w => w.length))]
  return (
    <div className="grid gap-3">
      <Progress f={f} />
      <Grid f={f} sel={sel} glow={new Set()} colour={false} onCell={pickCell} />
      <p className="text-center text-sm font-bold text-muted">
        {s ? <>A {s.cells.length}-letter gap, {s.dir === 'a' ? 'across' : 'down'}. {f.placed[s.id] ? 'Tap its word to take it out.' : 'Pick a word.'}</> : 'Tap a gap, then a word. Tap a crossing twice to turn.'}
      </p>
      <div className="mx-auto grid w-full max-w-sm gap-2">
        {groups.map(len => {
          const ws = f.words.filter(w => w.length === len)
          const full = ws.every(w => f.used.has(w))
          const live = s && s.cells.length === len
          return (
            <motion.div key={len} animate={{ opacity: s && !live ? 0.4 : 1 }} className="flex flex-wrap items-center gap-1.5">
              <span className={`grid size-7 shrink-0 place-items-center rounded-lg font-display text-sm font-bold ${full ? 'bg-mint text-deep' : 'bg-soft text-muted'}`}>{full ? '✓' : len}</span>
              {ws.map(w => {
                const on = f.used.has(w)
                const here = s && f.placed[s.id] === w
                return (
                  <motion.button key={w} type="button" whileTap={{ scale: 0.9 }} layout
                    onClick={() => {
                      if (here) { f.lift(s.id); return }
                      if (on && !s) { f.lift(f.slotOfWord(w)); return }
                      if (s) f.place(w, s.id)
                    }}
                    className={`rounded-xl px-2.5 py-1.5 font-display text-base font-bold uppercase tracking-wide shadow-[0_3px_0_var(--color-side)]
                      ${here ? 'bg-violet text-white' : on ? 'bg-soft text-lilac-d line-through' : 'bg-card text-ink'}`}>{w}</motion.button>
                )
              })}
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

// ---------- B Cards: word first ----------

function Cards({ f }: { f: Fill }) {
  const [card, setCard] = useState<string | null>(null)
  useEffect(() => { setCard(null) }, [f.rows])
  useEffect(() => { if (card && f.used.has(card)) setCard(null) }, [card, f.used])
  const glow = new Set(card ? f.slots.filter(s => !f.placed[s.id] && f.fits(card, s)).map(s => s.id) : [])
  const tapCell = (r: number, c: number) => {
    const k = key(r, c)
    const mine = f.slots.filter(s => s.cells.includes(k))
    if (card) {
      const target = mine.find(s => glow.has(s.id)) ?? mine.find(s => s.cells.length === card.length) ?? mine[0]
      if (target && f.place(card, target.id)) setCard(null)
      return
    }
    const filled = mine.filter(s => f.placed[s.id])
    if (filled.length) { const w = f.placed[filled[filled.length - 1].id]; f.lift(filled[filled.length - 1].id); setCard(w) }
  }
  const left = f.words.filter(w => !f.used.has(w))
  return (
    <div className="grid gap-3">
      <Progress f={f} />
      <Grid f={f} sel={null} glow={glow} colour onCell={tapCell} />
      <p className="text-center text-sm font-bold text-muted">
        {card ? (glow.size ? `${card.toUpperCase()} fits ${glow.size === 1 ? 'one gap' : `${glow.size} gaps`}. Tap one.` : `${card.toUpperCase()} fits nowhere yet. Take a word out?`)
          : 'Pick a card. Tap a placed word to take it back.'}
      </p>
      <div className="-mx-4 overflow-x-auto px-4 pb-2">
        <div className="mx-auto flex w-max gap-2">
          <AnimatePresence initial={false}>
            {left.map(w => {
              const t = toneOf(w.length), on = card === w
              return (
                <motion.button key={w} type="button" layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: on ? -8 : 0 }} exit={{ opacity: 0, y: -30, scale: 0.8 }}
                  whileTap={{ scale: 0.92 }} onClick={() => { sfx.tap(); setCard(on ? null : w) }}
                  className="flex flex-col items-center rounded-2xl px-3 pb-2 pt-1.5"
                  style={{ background: PALETTE[t][0], color: PALETTE[t][2], boxShadow: `0 ${on ? 8 : 4}px 0 ${PALETTE[t][1]}`, outline: on ? `3px solid ${PALETTE.violet[0]}` : undefined }}>
                  <span className="text-[11px] font-bold opacity-70">{w.length}</span>
                  <span className="font-display text-lg font-bold uppercase tracking-wide">{w}</span>
                </motion.button>
              )
            })}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

// ---------- results ----------

function Results({ f, hints, onAgain }: { f: Fill; hints: number; onAgain: () => void }) {
  const stars = hints === 0 ? 3 : hints === 1 ? 2 : 1
  return (
    <div className="mx-auto grid max-w-md gap-3">
      <Card className="text-center">
        <div className="flex justify-center"><Mascot mood={stars === 3 ? 'party' : 'proud'} size={96} /></div>
        <p className="mt-1 font-display text-3xl font-bold">Every word in</p>
        <p className="text-3xl">{'★'.repeat(stars)}<span className="text-soft">{'★'.repeat(3 - stars)}</span></p>
        <p className="font-semibold text-muted">{f.slots.length} words, {hints === 0 ? 'no hints' : `${hints} hint${hints > 1 ? 's' : ''}`}{f.lifts > 0 && `, ${f.lifts} taken out and moved`}.</p>
      </Card>
      <Card>
        <p className="mb-1 font-display text-lg font-bold">Where to start next time</p>
        <p className="text-sm font-semibold text-body">Look for the only word of its length: it has one home. Then each word you place gives its crossings a letter, and a letter is often enough to choose between two words of the same length.</p>
      </Card>
      <Btn tone="violet" onClick={onAgain}>Play again</Btn>
    </div>
  )
}

// ---------- page ----------

type Screen = 'play' | 'results' | 'home'

export default function FillinProto() {
  const [dir, setDir] = useState<'tray' | 'cards'>('tray')
  const [level, setLevel] = useState<Level>('easy')
  const [pick, setPick] = useState(0)
  const [screen, setScreen] = useState<Screen>('play')
  const [hints, setHints] = useState(0)
  const [hint, setHint] = useState<string | null>(null)
  const boards = BOARDS.filter(b => b.level === level)
  const rows = boards[pick % boards.length].rows
  const f = useFill(rows)
  useEffect(() => { setHints(0); setHint(null) }, [rows])
  useEffect(() => { if (f.done) { blast(1); sfx.win(); const t = setTimeout(() => setScreen('results'), 1100); return () => clearTimeout(t) } }, [f.done])

  const again = () => { f.reset(); setHints(0); setHint(null); setScreen('play') }
  const showHint = () => {
    const s = f.sure()
    setHints(x => x + 1); f.react('aha')
    if (!s) { setHint('Something placed is in the wrong gap: nothing is certain right now. Take a word out.'); return }
    const slot = f.slots[s.id]
    setHint(s.why === 'gap'
      ? `Only one word fits the ${slot.cells.length}-letter gap ${slot.dir === 'a' ? 'across' : 'down'} that starts at row ${+slot.cells[0].split(',')[0] + 1}.`
      : `${s.w.toUpperCase()} fits only one gap.`)
  }
  const autoPlace = () => { const s = f.sure(); if (s) f.place(s.w, s.id) }
  const clashOnce = () => {
    const order = [...f.slots].sort((a, b) => Number(!!f.placed[a.id]) - Number(!!f.placed[b.id]))
    for (const s of order) {
      const w = f.words.find(x => x !== f.placed[s.id] && x.length === s.cells.length && !f.fits(x, s))
      if (w) { f.place(w, s.id); return }
    }
  }

  return (
    <div className="mx-auto max-w-2xl pb-10">
      <PageTitle title="Fill-in" sub="Prototype: every word has one home" back="/lab" />

      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'tray', label: 'A Tray' }, { v: 'cards', label: 'B Cards' }]} />
        <Segmented value={level} onChange={v => { setLevel(v); setPick(0); setScreen('play') }} options={[{ v: 'easy', label: 'Easy' }, { v: 'medium', label: 'Medium' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        <Chip on={screen === 'play'} onClick={() => setScreen('play')}>Play</Chip>
        <Chip on={screen === 'results'} tone="mint" onClick={() => setScreen('results')}>Results</Chip>
        <Chip on={screen === 'home'} tone="pink" onClick={() => setScreen('home')}>Home card</Chip>
        <Chip on={false} tone="sky" onClick={() => { setPick(p => p + 1); setScreen('play') }}>Other board</Chip>
      </div>

      {screen === 'home' && (
        <div className="mx-auto grid max-w-sm gap-3">
          <p className="text-center text-sm font-bold text-muted">Proposed: a sky banner in the Words row, beside Ladder's pink and Hive's sun.</p>
          <motion.div whileTap={{ y: 4 }} className="rounded-3xl p-5" style={{ background: PALETTE.sky[0], boxShadow: `0 6px 0 ${PALETTE.sky[1]}`, color: PALETTE.sky[2] }}>
            <div className="flex items-center gap-4">
              <div className="grid size-14 shrink-0 grid-cols-4 gap-0.5">
                {'.ab.cdef.g..hij.'.split('').map((x, i) => <span key={i} className={`rounded-sm ${x === '.' ? '' : 'bg-white/90'}`} />)}
              </div>
              <div className="flex-1">
                <p className="font-display text-2xl font-bold">Fill-in</p>
                <p className="font-semibold">Every word has one home</p>
              </div>
            </div>
          </motion.div>
        </div>
      )}

      {screen === 'results' && <Results f={f} hints={hints} onAgain={again} />}

      {screen === 'play' && <>
        {dir === 'tray' ? <Tray f={f} /> : <Cards f={f} />}
        <div className="mx-auto mt-3 flex max-w-sm gap-2">
          <HoldBtn onDone={showHint} disabled={f.done}>Hold for a hint</HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 text-base" onClick={() => { f.reset(); setHints(0); setHint(null) }}>Clear</Btn>
        </div>
        <AnimatePresence>
          {hint && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto mt-3 max-w-sm">
              <Card tone="sun" className="text-sm font-bold">{hint}</Card>
            </motion.div>
          )}
        </AnimatePresence>
      </>}

      <Card className="mx-auto mt-8 max-w-md">
        <p className="mb-2 font-display text-lg font-bold">Moments (prototype controls)</p>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} tone="mint" onClick={() => { setScreen('play'); autoPlace() }}>Place a sure word</Chip>
          <Chip on={false} tone="coral" onClick={() => { setScreen('play'); clashOnce() }}>Clash</Chip>
          <Chip on={false} tone="orange" onClick={() => { const id = Object.keys(f.placed)[0]; if (id) f.lift(+id) }}>Take one out</Chip>
          <Chip on={false} tone="pink" onClick={() => { setScreen('play'); f.solve() }}>Solve</Chip>
          <Chip on={false} tone="violet" onClick={() => proto.snap()}>Play "snap"</Chip>
          <Chip on={false} tone="violet" onClick={() => dropSound(6)}>Play a word landing</Chip>
          <Chip on={false} onClick={again}>Start over</Chip>
        </div>
      </Card>
    </div>
  )
}
