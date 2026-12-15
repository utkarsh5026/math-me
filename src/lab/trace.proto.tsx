import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { Burst } from '../components/Celebrate'
import { FlashLine, Garden, Meter, WordChip, WordLine, type Flash } from '../components/HivePieces'
import { STAGES, stageOf } from '../lib/hive'
import { sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * PROTOTYPE (throwaway): Trace, find words by dragging through touching letters.
 * Three looks to compare: A Candy tiles, B Night sky, C Word wall.
 * Fake boards; words are checked against the real bundled list so dragging feels real.
 * Nothing here writes to storage or awards XP. Delete once the real mode exists.
 */

type Dir = 'A' | 'B' | 'C'
type Screen = 'setup' | 'play' | 'results'
type Level = 'easy' | 'medium' | 'hard'

const BOARDS: Record<Level, { n: number; letters: string; min: number }> = {
  easy: { n: 4, letters: 'plan' + 'eats' + 'ring' + 'mode', min: 3 },
  medium: { n: 4, letters: 'plan' + 'eats' + 'ring' + 'mode', min: 4 },
  hard: { n: 5, letters: 'clear' + 'houst' + 'artin' + 'ingem' + 'redto', min: 4 },
}

/* ---------- prototype-only helpers (the real ones will live in src/lib/trace.ts) ---------- */

type Words = { all: Set<string>; common: Set<string>; prefixes: Set<string> }
let wordsP: Promise<Words> | null = null
function loadWords(): Promise<Words> {
  return (wordsP ??= import('../data/words.json').then(m => {
    const d = m.default as { all: Record<string, string>; common: Record<string, string> }
    const all = new Set(Object.values(d.all).flatMap(s => s.split(' ')))
    const common = new Set(Object.values(d.common).flatMap(s => s.split(' ')))
    const prefixes = new Set<string>()
    for (const w of all) for (let k = 1; k <= w.length; k++) prefixes.add(w.slice(0, k))
    return { all, common, prefixes }
  }))
}
const touching = (a: number, b: number, n: number) => a !== b && Math.max(Math.abs((a % n) - (b % n)), Math.abs(Math.floor(a / n) - Math.floor(b / n))) === 1

/** Every word on the board with one path for it (depth-first search, cut off when the letters stop being a prefix). */
function solve(letters: string, n: number, min: number, w: Words): Map<string, number[]> {
  const out = new Map<string, number[]>()
  const path: number[] = []
  const go = (i: number, s: string) => {
    if (!w.prefixes.has(s)) return
    if (s.length >= min && w.all.has(s) && !out.has(s)) out.set(s, [...path])
    for (let j = 0; j < n * n; j++) if (!path.includes(j) && touching(i, j, n)) { path.push(j); go(j, s + letters[j]); path.pop() }
  }
  for (let i = 0; i < n * n; i++) { path.push(i); go(i, letters[i]); path.pop() }
  return out
}

/** Proposed new sound, `ripple(n)`: one quick note per letter running up the path when a word lands (40 ms apart). */
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'triangle', vol = 0.1) {
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
const ripple = (n: number) => { if (!soundOn()) return; for (let i = 0; i < Math.min(n, 8); i++) tone(523 * Math.pow(2, (i * 2) / 12), i * 0.04, 0.09, 'triangle', 0.09); tone(1046, n * 0.04, 0.18, 'sine', 0.07) }

/* ---------- the board ---------- */

type Look = { tile: (i: number, on: boolean, k: number) => { face: string; side: string; ink: string; round: boolean }; line: string; gold: string; tray: string }
const LOOKS: Record<Dir, Look> = {
  A: { tile: (_i, on) => on ? { face: PALETTE.violet[0], side: PALETTE.violet[1], ink: '#fff', round: false } : { face: 'var(--color-card)', side: 'var(--color-side)', ink: 'var(--color-ink)', round: false },
    line: PALETTE.violet[0], gold: PALETTE.sun[0], tray: 'bg-soft shadow-[inset_0_3px_0_var(--color-side)]' },
  B: { tile: (_i, on) => on ? { face: PALETTE.sun[0], side: PALETTE.sun[1], ink: PALETTE.sun[2], round: true } : { face: '#3b2d7a', side: '#170f3a', ink: '#e4dcff', round: true },
    line: PALETTE.sun[0], gold: PALETTE.pink[0], tray: 'bg-[#2a1f5c] shadow-[0_5px_0_#170f3a]' },
  C: { tile: (i, on, k) => { const t: Tone = on ? (['mint', 'sky', 'pink', 'orange', 'lime', 'lilac'] as const)[k % 6] : ((Math.floor(i / 4) + i) % 2 ? 'lilac' : 'sky'); const [f, s, ink] = PALETTE[t]; return on ? { face: f, side: s, ink, round: false } : { face: `color-mix(in srgb, ${f} 35%, var(--color-card))`, side: `color-mix(in srgb, ${s} 45%, var(--color-side))`, ink: 'var(--color-ink)', round: false } },
    line: PALETTE.mint[1], gold: PALETTE.sun[0], tray: 'bg-soft shadow-[inset_0_3px_0_var(--color-side)]' },
}

function Board({ dir, letters, n, path, tip, pop, bounce, onDown, onMove, onUp, small, heat, glow }: {
  dir: Dir; letters: string; n: number; path: number[]; tip?: { x: number; y: number } | null
  pop?: { cells: number[]; k: number } | null; bounce?: number; small?: boolean; heat?: number[]; glow?: number[] | null
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
}) {
  const reduce = useReducedMotion()
  const look = LOOKS[dir]
  const S = 100, c = (i: number) => ({ x: (i % n) * S + S / 2, y: Math.floor(i / n) * S + S / 2 })
  const shown = path.length ? path : glow ?? []
  const pts = [...shown.map(c), ...(tip && path.length ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  const lineColour = !path.length && glow ? look.gold : look.line
  const hmax = heat ? Math.max(1, ...heat) : 1
  return (
    <motion.div key={bounce} animate={bounce && !reduce ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.32 }}
      className={`relative mx-auto touch-none select-none rounded-[28px] ${small ? 'p-1.5' : 'p-2.5'} ${look.tray}`} style={{ maxWidth: small ? 180 : 360 }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <div className="relative" data-board>
        <div className={`grid ${small ? 'gap-1' : 'gap-2.5'}`} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {[...letters].map((ch, i) => {
            const k = shown.indexOf(i), on = k >= 0
            const t = look.tile(i, on, k)
            const popK = pop ? pop.cells.indexOf(i) : -1
            return (
              <motion.div key={i} className={`relative grid aspect-square place-items-center font-display font-bold uppercase ${t.round ? 'rounded-full' : 'rounded-2xl'}`}
                style={{ background: t.face, color: t.ink, boxShadow: `0 ${small ? 3 : 5}px 0 ${t.side}${heat && heat[i] ? `, inset 0 0 0 ${Math.max(1, Math.round((heat[i] / hmax) * 4))}px ${PALETTE.sun[0]}` : ''}`, fontSize: small ? 18 : n === 5 ? 30 : 36 }}
                animate={popK >= 0 && !reduce ? { scale: [1, 1.18, 1], y: [0, -6, 0] } : { scale: on && !reduce ? 1.06 : 1, y: 0 }}
                transition={popK >= 0 ? { duration: 0.22, delay: popK * 0.04 } : { type: 'spring', stiffness: 700, damping: 26 }}>
                {ch === 'q' ? 'Qu' : ch}
                {dir === 'B' && !small && <span aria-hidden className="pointer-events-none absolute size-1 translate-x-5 -translate-y-5 rounded-full bg-white/60" />}
              </motion.div>
            )
          })}
        </div>
        <svg viewBox={`0 0 ${n * S} ${n * S}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden>
          {shown.length > 0 && <polyline points={pts} fill="none" stroke={lineColour} strokeWidth={small ? 8 : 10} strokeLinecap="round" strokeLinejoin="round" opacity={0.85}
            style={dir === 'B' ? { filter: `drop-shadow(0 0 6px ${lineColour})` } : undefined} />}
        </svg>
        {glow && !path.length && !reduce && pop && <div className="pointer-events-none absolute" style={{ left: `${(c(pop.cells.at(-1)!).x / (n * S)) * 100}%`, top: `${(c(pop.cells.at(-1)!).y / (n * S)) * 100}%` }}><Burst key={pop.k} color={PALETTE.sun[0]} r={60} n={12} /></div>}
      </div>
    </motion.div>
  )
}

/* ---------- play screen ---------- */

const FAKE_TIME = 180

function Play({ dir, level, timed, words, onFinish }: { dir: Dir; level: Level; timed: boolean; words: Words; onFinish: (found: string[]) => void }) {
  const { n, letters, min } = BOARDS[level]
  const sol = useMemo(() => solve(letters, n, min, words), [letters, n, min, words])
  const everyday = useMemo(() => [...sol.keys()].filter(w => words.common.has(w)).sort(), [sol, words])
  const hidden = useMemo(() => [...everyday].filter(w => w.length === 6)[0] ?? [...everyday].sort((a, b) => b.length - a.length)[0], [everyday])
  const [path, setPath] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [found, setFound] = useState<string[]>([])
  const [bonus, setBonus] = useState<string[]>([])
  const [flash, setFlash] = useState<Flash>(null)
  const [pop, setPop] = useState<{ cells: number[]; k: number } | null>(null)
  const [glow, setGlow] = useState<number[] | null>(null)
  const [shake, setShake] = useState(0)
  const [left, setLeft] = useState(FAKE_TIME)
  const [pi, react] = usePi(timed && left <= 10 ? 'nervous' : 'focus')
  const active = useRef<number | null>(null)
  const fl = useRef(0)
  const stage = stageOf(found.length, everyday.length)

  useEffect(() => {
    if (!timed) return
    const id = setInterval(() => setLeft(s => Math.max(0, s - 1)), 1000)
    return () => clearInterval(id)
  }, [timed])

  const word = path.map(i => letters[i]).join('')
  const S = 100
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = (e.currentTarget.querySelector('[data-board]') as HTMLElement).getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * n * S, y = ((e.clientY - r.top) / r.height) * n * S
    const col = Math.floor(x / S), row = Math.floor(y / S), i = row * n + col
    const near = col >= 0 && col < n && row >= 0 && row < n && Math.hypot(x - (col * S + S / 2), y - (row * S + S / 2)) < S * 0.42
    return { p: { x, y }, i: near ? i : -1 }
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    const { p, i } = at(e); if (i < 0) return
    active.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId)
    setPath([i]); setTip(p); setGlow(null); sfx.pluck(0)
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== active.current) return
    const { p, i } = at(e); setTip(p)
    if (i < 0) return
    setPath(cur => {
      if (cur.at(-1) === i) return cur
      if (cur.at(-2) === i) return cur.slice(0, -1) // back over the last tile undoes it
      if (cur.includes(i) || !touching(cur.at(-1)!, i, n)) return cur
      sfx.pluck(cur.length); return [...cur, i]
    })
  }
  const say = (kind: NonNullable<Flash>['kind'], msg: string, w?: string) => setFlash({ kind, msg, n: ++fl.current, word: w })
  const judge = (w: string, cells: number[]) => {
    if (w.length < 2) return
    if (w.length < min) { sfx.retract(); setShake(s => s + 1); return say('bad', `Words have ${min}+ letters`) }
    if (found.includes(w) || bonus.includes(w)) { sfx.bump(); return say('dup', 'Already found', w) }
    if (!words.all.has(w)) { sfx.retract(); setShake(s => s + 1); react('shrug'); return say('bad', 'Not in the word list') }
    setPop({ cells, k: ++fl.current })
    if (!words.common.has(w)) { setBonus(b => [...b, w]); ripple(w.length); react('correct'); return say('bonus', 'Bonus word', w) }
    const next = [...found, w]
    setFound(next)
    if (w === hidden) { setGlow(cells); setTimeout(() => setGlow(null), 1200); sfx.seven(); react('party'); say('seven', 'The hidden word!', w) }
    else { ripple(w.length); react(w.length >= 5 ? 'impressed' : 'correct'); say('good', w.length >= 5 ? 'Lovely' : 'Nice', w) }
    if (stageOf(next.length, everyday.length) > stage) { setTimeout(() => sfx.combo(), 260) }
  }
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    judge(word, path)
    setPath([]); setTip(null)
  }

  // Demo buttons trigger each feedback moment without hunting for words.
  const fake = (k: 'word' | 'bad' | 'dup' | 'bonus' | 'hidden' | 'stage') => {
    const pick = (f: (w: string) => boolean) => [...sol.entries()].find(([w]) => f(w))
    if (k === 'word') { const e = pick(w => words.common.has(w) && !found.includes(w) && w !== hidden); if (e) judge(...e) }
    if (k === 'bad') judge(letters.slice(0, min), [0, 1, 2, 3].slice(0, min))
    if (k === 'dup' && found[0]) judge(found[0], sol.get(found[0])!)
    if (k === 'bonus') { const e = pick(w => !words.common.has(w) && !bonus.includes(w)); if (e) judge(...e) }
    if (k === 'hidden' && hidden) judge(hidden, sol.get(hidden)!)
    if (k === 'stage') { const need = Math.ceil(STAGES[Math.min(stage + 1, 4)].at * everyday.length); const add = everyday.filter(w => !found.includes(w) && w !== hidden).slice(0, Math.max(1, need - found.length)); setFound(f => [...f, ...add]); setTimeout(() => sfx.combo(), 50) }
  }

  const live = path.length ? word : ''
  return (
    <div>
      {/* top bar: Pi, progress, timer */}
      <div className="flex items-center gap-2">
        <div className="-my-2 shrink-0"><Mascot {...pi} size={56} /></div>
        {dir === 'B'
          ? <StarRing found={found.length} total={everyday.length} stage={stage} />
          : dir === 'A' ? <Meter found={found.length} total={everyday.length} bonus={bonus.length} stage={stage} />
          : <div className="flex-1 rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]"><div className="font-display font-bold">{STAGES[stage].name}</div><div className="num text-sm font-extrabold text-muted">{found.length} of {everyday.length} slots filled</div></div>}
        {timed && <div className={`num shrink-0 rounded-2xl px-3 py-2 font-display text-xl font-bold shadow-[0_4px_0_var(--color-side)] ${left <= 10 ? 'bg-coral text-white' : 'bg-card'}`}>
          <motion.span key={left <= 10 ? left : 'x'} initial={left <= 10 ? { scale: 1.3 } : false} animate={{ scale: 1 }} className="inline-block">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</motion.span>
        </div>}
      </div>

      <div className="mt-3"><WordLine word={live} centre="" shake={shake} placeholder="drag across the letters" /></div>
      <FlashLine flash={flash} />

      <div className="mt-1">
        <Board dir={dir} letters={letters} n={n} path={path} tip={tip} pop={pop} glow={glow} onDown={down} onMove={move} onUp={up} />
      </div>
      <p className="mt-2 text-center text-xs font-bold text-muted">Touching includes diagonals · each tile once · slide back to undo</p>

      <div className="mt-3">
        {dir === 'C' ? <WordWall everyday={everyday} found={found} /> : <Card className="!p-3"><Garden words={[...found, ...bonus]} /></Card>}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-2">
        <button className="rounded-xl px-3 py-2 font-extrabold text-muted hover:text-ink" onClick={() => { sfx.tap(); say('good', 'Hint: words left by length') }}><Icon name="lightbulb" size={18} className="mr-1 inline" />Hint</button>
        <button className="rounded-xl px-3 py-2 font-extrabold text-muted hover:text-ink" onClick={() => onFinish(found)}>Finish</button>
      </div>

      <div className="mt-4 rounded-2xl border-2 border-dashed border-line p-3">
        <div className="mb-2 text-xs font-extrabold tracking-wider text-lilac-d">PROTOTYPE: TRIGGER A MOMENT</div>
        <div className="flex flex-wrap gap-2">
          {([['word', 'Word'], ['bad', 'Not a word'], ['dup', 'Already found'], ['bonus', 'Bonus'], ['hidden', 'Hidden six'], ['stage', 'Stage up']] as const).map(([k, l]) =>
            <Btn key={k} tone="white" depth={4} className="!px-3 !py-1.5 !text-sm" onClick={() => fake(k)}>{l}</Btn>)}
          {timed && <Btn tone="white" depth={4} className="!px-3 !py-1.5 !text-sm" onClick={() => setLeft(10)}>Time low</Btn>}
        </div>
      </div>
    </div>
  )
}

/** Direction B's progress: a row of stars that light as stages are reached. */
function StarRing({ found, total, stage }: { found: number; total: number; stage: number }) {
  return (
    <div className="flex flex-1 items-center justify-between rounded-2xl bg-[#2a1f5c] px-3 py-2 text-[#e4dcff] shadow-[0_4px_0_#170f3a]">
      <div><div className="font-display font-bold">{STAGES[stage].name}</div><div className="num text-sm font-extrabold opacity-80">{found} / {total} stars</div></div>
      <div className="flex gap-1">{[2, 3, 4].map(s => (
        <motion.span key={s} animate={stage >= s ? { scale: [1, 1.4, 1], rotate: [0, 20, 0] } : {}} className={stage >= s ? 'text-sun' : 'text-[#5a4aa0]'}><Icon name="star" size={22} /></motion.span>
      ))}</div>
    </div>
  )
}

/** Direction C: every everyday word is a row of blank slots grouped by length; a found word drops into its slot. */
function WordWall({ everyday, found }: { everyday: string[]; found: string[] }) {
  const reduce = useReducedMotion()
  const lens = [...new Set(everyday.map(w => w.length))].sort()
  return (
    <Card className="!p-3">
      <div className="max-h-56 space-y-2 overflow-y-auto">
        {lens.map(L => (
          <div key={L}>
            <div className="mb-1 text-xs font-extrabold tracking-wider text-muted">{L} LETTERS · {everyday.filter(w => w.length === L && found.includes(w)).length}/{everyday.filter(w => w.length === L).length}</div>
            <div className="flex flex-wrap gap-1.5">
              {everyday.filter(w => w.length === L).map(w => found.includes(w)
                ? <motion.span key={w} initial={reduce ? false : { rotateX: 90 }} animate={{ rotateX: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}><WordChip w={w} /></motion.span>
                : <span key={w} className="flex gap-0.5 rounded-lg bg-soft px-1.5 py-1">{[...w].map((_, i) => <span key={i} className="h-1.5 w-2.5 rounded-full bg-line" />)}</span>)}
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

/* ---------- results ---------- */

function Results({ dir, level, words, found, onAgain }: { dir: Dir; level: Level; words: Words; found: string[]; onAgain: () => void }) {
  const { n, letters, min } = BOARDS[level]
  const sol = useMemo(() => solve(letters, n, min, words), [letters, n, min, words])
  const everyday = [...sol.keys()].filter(w => words.common.has(w)).sort()
  const [show, setShow] = useState<string | null>(everyday.find(w => !found.includes(w)) ?? null)
  const stage = stageOf(found.length, everyday.length)
  const heat = useMemo(() => { const h = Array(n * n).fill(0); everyday.forEach(w => sol.get(w)!.forEach(i => h[i]++)); return h }, [everyday, sol, n])
  const ENDS = ['ing', 'ed', 'er', 'es', 'est', 'en', 'al', 'le', 'y']
  const groups = ENDS.map(e => ({ e, ws: everyday.filter(w => w.endsWith(e)) })).filter(g => g.ws.length)
  const rest = everyday.filter(w => !ENDS.some(e => w.endsWith(e)))
  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <Mascot mood={stage >= 2 ? 'party' : 'proud'} loop size={110} />
        <div className="text-sm font-extrabold tracking-widest text-lilac-d">TRACE · {STAGES[stage].name.toUpperCase()}</div>
        <div className="font-display text-5xl font-bold text-violet-d">{found.length} of {everyday.length}</div>
        <div className="font-bold text-muted">everyday words found</div>
      </div>

      <Card className="mt-5">
        <div className="mb-2 font-display text-lg font-bold">Where the words were</div>
        <p className="mb-3 text-sm font-semibold text-muted">Tap any word to see its path. The glowing tiles sit in the most words: endings like -ED and -ING live there.</p>
        <div className="flex gap-3">
          <div className="w-[45%] shrink-0">
            <Board dir={dir} letters={letters} n={n} path={show ? sol.get(show)! : []} small heat={heat} />
          </div>
          <div className="max-h-52 flex-1 space-y-2 overflow-y-auto">
            {[...groups, ...(rest.length ? [{ e: '', ws: rest }] : [])].map(g => (
              <div key={g.e}>
                <div className="text-xs font-extrabold tracking-wider text-muted">{g.e ? `-${g.e.toUpperCase()}` : 'OTHERS'}</div>
                <div className="flex flex-wrap gap-1">{g.ws.map(w => (
                  <button key={w} onClick={() => { sfx.tap(); setShow(w) }} className={show === w ? 'rounded-lg ring-2 ring-violet' : ''}><WordChip w={w} faded={!found.includes(w)} /></button>
                ))}</div>
              </div>
            ))}
          </div>
        </div>
      </Card>
      <div className="mt-5"><Btn tone="mint" className="w-full text-xl" onClick={onAgain}>Play again</Btn></div>
    </div>
  )
}

/* ---------- setup + page ---------- */

const NAMES: Record<Dir, { title: string; sub: string }> = {
  A: { title: 'Trace', sub: 'Drag through touching letters to make words.' },
  B: { title: 'Stars', sub: 'Join the letter stars into words.' },
  C: { title: 'Trace', sub: 'Fill the word wall by tracing letters.' },
}

function HomeCard({ dir }: { dir: Dir }) {
  const [face, side, text] = PALETTE[dir === 'B' ? 'lilac' : dir === 'C' ? 'mint' : 'violet']
  return (
    <div className="flex items-center gap-4 rounded-3xl p-4" style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={dir === 'B' ? 'star' : 'trail'} size={36} /></span>
      <span className="flex flex-1 flex-col"><span className="font-display text-2xl font-bold leading-tight">{NAMES[dir].title}</span><span className="text-sm font-bold opacity-80">{dir === 'B' ? 'Join the stars into words' : 'Drag letters into words'}</span></span>
      <span aria-hidden className="mr-1 grid grid-cols-3 gap-0.5">{[...'catoreing'].map((c, i) => (
        <span key={i} className={`grid size-5 place-items-center font-display text-[11px] font-bold uppercase ${dir === 'B' ? 'rounded-full' : 'rounded-md'}`} style={{ background: [0, 1, 4, 7].includes(i) ? 'rgba(255,255,255,.95)' : 'rgba(255,255,255,.5)', color: '#2a1f5c' }}>{c}</span>
      ))}</span>
    </div>
  )
}

export default function TraceProto() {
  const [dir, setDir] = useState<Dir>('A')
  const [screen, setScreen] = useState<Screen>('setup')
  const [level, setLevel] = useState<Level>('medium')
  const [timed, setTimed] = useState(false)
  const [words, setWords] = useState<Words | null>(null)
  const [found, setFound] = useState<string[]>([])
  const [game, setGame] = useState(0)
  useEffect(() => { loadWords().then(setWords) }, [])

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-4 flex flex-wrap gap-2">
        <Segmented value={dir} onChange={d => { setDir(d); setGame(g => g + 1) }} options={[{ v: 'A', label: 'A Candy' }, { v: 'B', label: 'B Night' }, { v: 'C', label: 'C Wall' }]} />
        <Segmented value={screen} onChange={setScreen} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'results', label: 'Results' }]} />
      </div>

      {screen === 'setup' && (
        <div>
          <div className="mb-5"><div className="mb-2 text-xs font-extrabold tracking-wider text-muted">HOME CARD</div><HomeCard dir={dir} /></div>
          <PageTitle title={NAMES[dir].title} sub={NAMES[dir].sub} back="/lab" />
          <div className="flex justify-center"><Mascot mood="think" size={84} /></div>
          <div className="mt-3 text-xs font-extrabold tracking-wider text-muted">BOARD</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {([['easy', 'Easy · 4×4 · 3+ letters'], ['medium', 'Medium · 4×4 · 4+'], ['hard', 'Hard · 5×5 · 4+']] as const).map(([v, l]) => <Chip key={v} on={level === v} onClick={() => setLevel(v)}>{l}</Chip>)}
          </div>
          <div className="mt-4 text-xs font-extrabold tracking-wider text-muted">CLOCK</div>
          <div className="mt-2 flex gap-2"><Chip on={!timed} onClick={() => setTimed(false)}>Calm</Chip><Chip on={timed} onClick={() => setTimed(true)} tone="coral">3 minutes</Chip></div>
          <Btn tone="mint" className="mt-6 w-full text-xl" onClick={() => { setScreen('play'); setGame(g => g + 1) }}>Start</Btn>
        </div>
      )}

      {screen === 'play' && (words
        ? <Play key={`${game}-${dir}-${level}-${timed}`} dir={dir} level={level} timed={timed} words={words} onFinish={f => { setFound(f); setScreen('results') }} />
        : <p className="font-bold text-muted">Loading words…</p>)}

      {screen === 'results' && words && <Results dir={dir} level={level} words={words} found={found} onAgain={() => { setScreen('play'); setGame(g => g + 1) }} />}

    </div>
  )
}
