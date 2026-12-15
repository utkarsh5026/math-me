import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Curtain prototype (design stage only, see .claude/commands/prototype-mode.md).
 *
 * Study a row of 4 to 6 numbered tiles, the curtain drops, sort the hidden row
 * with neighbour swaps, Shift left, Shift right and Reverse all, then lift the
 * curtain. Par comes from a tiny BFS kept inside this file (the real one goes
 * in src/lib/curtain.ts with tests once a look is picked).
 *
 * Three looks to compare, same rules in each:
 * - Stage: a velvet curtain drops over the tiles; only their little feet show
 *   under the hem and shuffle when you move. Loud, a magic show.
 * - Cups: candy cups drop over each number and slide around like a shell game.
 *   Playful, and you can follow the cups with your eyes.
 * - Cards: the tiles quietly flip face down in a wave, and a tape under the row
 *   lists the moves you've made. Calm.
 *
 * Fake data only: nothing here writes to storage or awards anything.
 */

// ---------- rules (prototype copy; the real version moves to src/lib with tests) ----------

type Move = { k: 'swap'; i: number } | { k: 'left' } | { k: 'right' } | { k: 'rev' }
type Size = 4 | 5 | 6
type Look = 'stage' | 'cups' | 'cards'
type Phase = 'study' | 'blind' | 'peek' | 'lifted'

/** Par range per size, from ROADMAP.md (Phase 5, row 15). */
const PAR: Record<Size, [number, number]> = { 4: [2, 3], 5: [2, 4], 6: [3, 5] }

const apply = (a: number[], m: Move): number[] => {
  if (m.k === 'left') return [...a.slice(1), a[0]]
  if (m.k === 'right') return [a[a.length - 1], ...a.slice(0, -1)]
  if (m.k === 'rev') return [...a].reverse()
  const b = [...a];[b[m.i], b[m.i + 1]] = [b[m.i + 1], b[m.i]]
  return b
}
const movesFor = (n: number): Move[] => [...Array.from({ length: n - 1 }, (_, i) => ({ k: 'swap', i }) as Move), { k: 'left' }, { k: 'right' }, { k: 'rev' }]
const sortedRow = (n: number) => Array.from({ length: n }, (_, i) => i + 1)
const isSorted = (a: number[]) => a.every((v, i) => v === i + 1)

/** Shortest list of moves that sorts `a` (exact BFS; at most 720 rows). */
function solve(a: number[]): Move[] {
  const goal = sortedRow(a.length).join(), start = a.join()
  if (start === goal) return []
  const prev = new Map<string, [string, Move]>([[start, ['', { k: 'rev' }]]]), q = [a]
  for (let h = 0; h < q.length; h++) {
    for (const m of movesFor(a.length)) {
      const b = apply(q[h], m), key = b.join()
      if (prev.has(key)) continue
      prev.set(key, [q[h].join(), m])
      if (key === goal) {
        const path: Move[] = []
        for (let k = key; k !== start; k = prev.get(k)![0]) path.unshift(prev.get(k)![1])
        return path
      }
      q.push(b)
    }
  }
  return []
}

/** A random row whose par falls in the size's range. */
function deal(n: Size) {
  // BFS out from the sorted row; every move undoes itself or another move, so distance there = moves to sort.
  const d = new Map<string, number>([[sortedRow(n).join(), 0]]), q = [sortedRow(n)]
  for (let h = 0; h < q.length; h++) for (const m of movesFor(n)) {
    const b = apply(q[h], m), key = b.join()
    if (!d.has(key)) { d.set(key, d.get(q[h].join())! + 1); q.push(b) }
  }
  const [lo, hi] = PAR[n], pool = [...d].filter(([, v]) => v >= lo && v <= hi)
  const [key, par] = pool[Math.floor(Math.random() * pool.length)]
  return { start: key.split(',').map(Number), par }
}

const starsFor = (moves: number, par: number, peeked: boolean) => Math.min(peeked ? 2 : 3, moves <= par ? 3 : moves <= par + 1 ? 2 : 1)
const label = (m: Move) => (m.k === 'swap' ? `Swap ${m.i + 1}↔${m.i + 2}` : m.k === 'left' ? '← Shift' : m.k === 'right' ? 'Shift →' : '⇆ Reverse')

// ---------- proposed sounds (move into sfx once built) ----------

let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain()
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
const on = () => { try { return getData().sound } catch { return false } }

const snd = {
  /** Stage: the curtain falls, a soft falling sweep that lands on a low thump. */
  drop() { if (!on()) return; tone(520, 0, 0.3, 'sine', 0.1, 150); tone(110, 0.28, 0.12, 'sine', 0.16, 80) },
  /** Cups: one cup lands, a hollow clop (played once per cup, 60 ms apart). */
  clop(i = 0) { if (!on()) return; tone(300 - i * 12, 0, 0.06, 'sine', 0.13, 170); tone(900, 0.005, 0.02, 'triangle', 0.04) },
  /** Cards: one card turns over, a tiny high flick. */
  flick(i = 0) { if (!on()) return; tone(1200 + i * 40, 0, 0.05, 'sine', 0.05, 700) },
  /** A neighbour swap: two quick ticks, low then high, like two tiles trading places. */
  swap() { if (!on()) return; tone(620, 0, 0.05, 'triangle', 0.09); tone(830, 0.045, 0.05, 'triangle', 0.09) },
  /** Reverse all: a quick whirl up and back down. */
  rev() { if (!on()) return; tone(420, 0, 0.12, 'triangle', 0.09, 900); tone(900, 0.12, 0.12, 'triangle', 0.08, 420) },
  /** Peek: a little "ooh", up and back. */
  peek() { if (!on()) return; tone(660, 0, 0.12, 'sine', 0.08, 990); tone(990, 0.5, 0.14, 'sine', 0.07, 660) },
  /** Lift: a short drumroll (55 ms square ticks getting louder) before the reveal. */
  roll(ms = 600) { if (!on()) return; for (let t = 0; t < ms / 1000; t += 0.035) tone(95 + Math.random() * 20, t, 0.03, 'square', 0.015 + (t * 0.06)) },
  /** A right lift: "ta-da", G-C held together with a bright sparkle on top. */
  tada() { if (!on()) return; tone(392, 0, 0.16, 'triangle', 0.13); [523, 659, 784].forEach(f => tone(f, 0.14, 0.55, 'triangle', 0.1)); tone(1568, 0.2, 0.25, 'sine', 0.06) },
  /** A wrong lift: a soft two-note "wah-wah", gentler than sfx.wrong. */
  womp() { if (!on()) return; tone(330, 0, 0.24, 'triangle', 0.11, 290); tone(262, 0.24, 0.42, 'triangle', 0.11, 196) },
}

const playMove = (m: Move, n: number) => { m.k === 'swap' ? snd.swap() : m.k === 'rev' ? snd.rev() : sfx.slide(n); buzz(8) }

/** One candy tone per number, so a row can be remembered as colours as well as digits (Stage and Cups). */
const TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'orange', 'lime']

// ---------- page ----------

export default function CurtainProto() {
  const [look, setLook] = useState<Look>('cards')
  const [n, setN] = useState<Size>(5)
  const [round, setRound] = useState(0)
  const board = useMemo(() => deal(n), [n, round])
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Curtain" sub="Prototype. Remember the row, then sort it blind." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={look} onChange={setLook} options={[{ v: 'cards', label: 'Cards' }, { v: 'stage', label: 'Stage' }, { v: 'cups', label: 'Cups' }]} />
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-muted">
        {([4, 5, 6] as Size[]).map(s => <Chip key={s} on={n === s} onClick={() => setN(s)} tone="sky">{s} tiles</Chip>)}
        <Chip on={false} onClick={() => setRound(r => r + 1)} tone="sky">New row</Chip>
      </div>
      <Game key={`${look}:${n}:${round}`} look={look} start={board.start} par={board.par} onNext={() => setRound(r => r + 1)} />
    </div>
  )
}

function Game({ look, start, par, onNext }: { look: Look; start: number[]; par: number; onNext: () => void }) {
  const n = start.length
  const [moves, setMoves] = useState<Move[]>([])
  const [phase, setPhase] = useState<Phase>('study')
  const [peeked, setPeeked] = useState(false)
  const [auto, setAuto] = useState(false)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'lifted' ? 'idle' : 'focus')
  const row = useMemo(() => moves.reduce(apply, start), [moves, start])
  const ok = phase === 'lifted' && isSorted(row)
  const stars = ok ? starsFor(moves.length, par, peeked) : 0
  const best = useMemo(() => solve(start), [start])
  const [revealed, setRevealed] = useState(false)
  /** The reveal has finished turning over, so the row can colour in. */
  const [settled, setSettled] = useState(false)
  /** A neighbour pair under the pointer: those two cards lift so you see which places a swap trades. */
  const [hover, setHover] = useState<number | null>(null)
  /** After a wrong lift: how many of Pi's moves have replayed from the starting row (null when not replaying). */
  const [replay, setReplay] = useState<number | null>(null)

  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  const drop = () => {
    setPhase('blind')
    if (look === 'stage') snd.drop()
    else for (let i = 0; i < n; i++) later(() => (look === 'cups' ? snd.clop(i) : snd.flick(i)), i * (look === 'cups' ? 60 : 70))
  }
  const move = (m: Move) => {
    if (phase !== 'blind' || auto) return
    playMove(m, n); setMoves(ms => [...ms, m])
  }
  const undo = () => { if (phase === 'blind' && moves.length && !auto) { sfx.tap(); setMoves(ms => ms.slice(0, -1)) } }
  const peek = () => {
    if (phase !== 'blind' || peeked) return
    setPeeked(true); setPhase('peek'); snd.peek(); react('giggle')
    if (look === 'cards') for (let i = 0; i < n; i++) { later(() => snd.flick(i), i * 50); later(() => snd.flick(n - i), 1250 + i * 50) }
    later(() => setPhase('blind'), 1250)
  }
  const lift = () => {
    if (phase !== 'blind') return
    snd.roll(); setRevealed(false); setSettled(false); setHover(null); setPhase('lifted')
    const good = isSorted(row), wave = look === 'cards' ? n * 90 + 260 : 0
    later(() => {
      setRevealed(true)
      // Cards: each card turns over left to right with a rising note, then the verdict lands.
      if (look === 'cards') for (let i = 0; i < n; i++) later(() => sfx.plink(i), i * 90 + 120)
      later(() => {
        setSettled(true)
        if (good) { snd.tada(); react('party'); blast(0.6) } else { snd.womp(); react('oops') }
      }, wave)
    }, 650)
  }
  const again = () => { sfx.tap(); setMoves([]); setPeeked(false); setRevealed(false); setSettled(false); setReplay(null); setPhase('study') }
  /** Wrong lift: rewind to the starting row, face up, and play Pi's shortest moves one at a time. */
  const watchPi = () => {
    if (replay !== null) return
    setReplay(0)
    best.forEach((m, i) => later(() => { playMove(m, n); setReplay(i + 1) }, 900 + i * 800))
    later(() => { snd.tada(); react('proud') }, 900 + best.length * 800)
  }
  /** Demo: Pi plays its shortest solution from the current row, one move every 450 ms, then lifts. */
  const piSolves = () => {
    if (phase !== 'blind' || auto) return
    const path = solve(row)
    setAuto(true)
    path.forEach((m, i) => later(() => { playMove(m, n); setMoves(ms => [...ms, m]) }, 300 + i * 450))
    later(() => setAuto(false), 300 + path.length * 450)
  }
  // Lift after Pi's demo finishes (row has caught up by then).
  const wasAuto = useRef(false)
  useEffect(() => { if (wasAuto.current && !auto) lift(); wasAuto.current = auto })

  // Keyboard: 1–5 swap that pair, A / D shift, R reverse, Z undo, Enter drops or lifts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const k = e.key.toLowerCase(), d = Number(k)
      if (d >= 1 && d < n) move({ k: 'swap', i: d - 1 })
      else if (k === 'a' || k === 'arrowleft') move({ k: 'left' })
      else if (k === 'd' || k === 'arrowright') move({ k: 'right' })
      else if (k === 'r') move({ k: 'rev' })
      else if (k === 'z') undo()
      else if (k === 'enter') { e.preventDefault(); if (phase === 'study') drop(); else lift() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const hidden = phase === 'blind' || (phase === 'lifted' && !revealed)
  const shownRow = replay === null ? row : best.slice(0, replay).reduce(apply, start)
  const replayDone = replay !== null && replay === best.length
  const handles = phase !== 'study' && phase !== 'lifted'
    ? <SwapHandles n={n} onSwap={i => move({ k: 'swap', i })} onHover={setHover} disabled={phase !== 'blind' || auto} />
    : null
  const props: LookProps = {
    row: shownRow, n, hidden, peeking: phase === 'peek', revealed: phase === 'lifted' && (look === 'cards' ? settled : revealed) && replay === null,
    ok, phase, moves, hover: phase === 'blind' ? hover : null, handles, replaying: replay !== null, replayDone,
  }
  const msg = phase === 'study' ? 'Remember the row. Look for runs and turns: a backwards run is one Reverse.'
    : phase === 'peek' ? 'A quick peek. That caps this row at 2 stars.'
    : replay !== null ? (replayDone ? `That's Pi's way: ${best.length} moves.` : 'Watch the cards: this is the shortest way from the start.')
    : phase === 'lifted' ? (!revealed || (look === 'cards' && !settled) ? 'Ta…' : ok ? (moves.length <= par ? 'Ta-da! Sorted on par.' : `Ta-da! Sorted in ${moves.length}. Par is ${par}.`) : "Not quite. Here's what happened.")
    : moves.length === 0 ? 'Sort it in your head: smallest on the left.' : moves.length >= par ? "That's par used. Lift when you think it's sorted." : `${par - moves.length} to par.`

  return (
    <>
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
        <span className="text-sm font-extrabold text-muted">Peek <b className="font-display text-lg text-ink">{peeked ? 'used' : '1'}</b></span>
      </div>

      <div className="mt-3">
        {look === 'stage' ? <Stage {...props} /> : look === 'cups' ? <Cups {...props} /> : <Cards {...props} />}
      </div>

      {look !== 'cards' && handles}

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'study' && <Btn tone="violet" className="mt-4 w-full" silent onClick={drop}>{look === 'cards' ? 'Hide the row' : 'Drop the curtain'}</Btn>}

      {(phase === 'blind' || phase === 'peek') && <div className="mt-4 grid gap-3">
        <div className="grid grid-cols-3 gap-3">
          <Btn tone="sky" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind' || auto} onClick={() => move({ k: 'left' })}>← Shift</Btn>
          <Btn tone="lilac" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind' || auto} onClick={() => move({ k: 'rev' })}>⇆ Reverse</Btn>
          <Btn tone="sky" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind' || auto} onClick={() => move({ k: 'right' })}>Shift →</Btn>
        </div>
        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-3">
          <Btn tone="white" depth={5} className="px-2 text-base" disabled={!moves.length || phase !== 'blind' || auto} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-2 text-base" silent disabled={peeked || phase !== 'blind' || auto} onClick={peek}>Peek</Btn>
          <Btn tone="sun" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind' || auto} onClick={lift}>{look === 'cards' ? 'Reveal' : 'Lift the curtain'}</Btn>
        </div>
      </div>}

      <AnimatePresence>
        {phase === 'lifted' && (look === 'cards' ? settled : revealed) && <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
          {ok ? <Card className="text-center">
            <div className="font-display text-3xl">{'★'.repeat(stars)}<span className="text-line">{'★'.repeat(3 - stars)}</span></div>
            <p className="mt-1 font-bold text-muted">{moves.length} moves · par {par}{peeked ? ' · peeked' : ''}</p>
            <Btn tone="mint" className="mt-3 w-full" onClick={onNext}>Next row</Btn>
          </Card> : <Card className="text-left">
            <h2 className="font-display text-xl font-bold">Your moves and Pi's</h2>
            <Tape title="You" moves={moves} tone="pink" />
            <Tape title="Pi's shortest" moves={best} tone="mint" active={replay === null ? undefined : replay - 1} />
            {look === 'cards' && <Btn tone="mint" depth={5} className="mt-3 w-full px-2 text-base" disabled={replay !== null && !replayDone} onClick={() => { if (replayDone) setReplay(null); else watchPi() }}>
              {replay === null ? "Watch Pi's way" : replayDone ? 'Show my row again' : 'Watching…'}
            </Btn>}
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Btn tone="violet" depth={5} className="px-2 text-base" onClick={again}>Try again</Btn>
              <Btn tone="white" depth={5} className="px-2 text-base" onClick={onNext}>New row</Btn>
            </div>
          </Card>}
        </motion.div>}
      </AnimatePresence>

      {(phase === 'blind') && <div className="mt-6 flex justify-center"><Chip on={false} tone="lilac" onClick={piSolves}>Demo: Pi solves it and lifts</Chip></div>}
      <p className="mt-3 text-center text-xs font-bold text-muted">Keys: 1–{n - 1} swap that pair · A / D shift · R reverse · Z undo · Enter drops or lifts</p>
    </>
  )
}

function Tape({ title, moves, tone, active }: { title: string; moves: Move[]; tone: Tone; active?: number }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div className="mt-2">
      <div className="text-xs font-extrabold tracking-wider text-muted">{title.toUpperCase()} · {moves.length}</div>
      <div className="mt-1 flex flex-wrap gap-1.5">
        {moves.length === 0 && <span className="text-sm font-bold text-muted">No moves yet</span>}
        {moves.map((m, i) => <motion.span key={i} initial={{ scale: 0.6, opacity: 0, y: 6 }} animate={{ scale: active === i ? 1.12 : 1, opacity: active === undefined || i <= active ? 1 : 0.45, y: active === i ? -3 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 24 }}
          className="rounded-xl px-2 py-1 font-display text-sm font-semibold" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}`, outline: active === i ? '3px solid var(--color-violet)' : undefined, outlineOffset: 2 }}>{label(m)}</motion.span>)}
      </div>
    </div>
  )
}

// ---------- shared row geometry ----------

const W = (n: number) => (n <= 4 ? 64 : n === 5 ? 56 : 48)
const G = 10

/** Round ⇄ buttons sitting in the gaps between slots. Slots stay put while tiles move, so a handle always means "these two places". */
function SwapHandles({ n, onSwap, onHover, disabled }: { n: number; onSwap: (i: number) => void; onHover: (i: number | null) => void; disabled: boolean }) {
  const w = W(n)
  return (
    <div className="relative mx-auto -mt-1 h-10" style={{ width: n * w + (n - 1) * G }}>
      {Array.from({ length: n - 1 }, (_, i) => (
        <motion.button key={i} type="button" aria-label={`Swap places ${i + 1} and ${i + 2}`} disabled={disabled} onClick={() => onSwap(i)}
          onPointerEnter={e => { if (e.pointerType === 'mouse') onHover(i) }} onPointerLeave={() => onHover(null)} onFocus={() => onHover(i)} onBlur={() => onHover(null)}
          whileTap={{ scale: 0.85 }} className="absolute top-0 grid size-9 place-items-center rounded-full bg-card font-display text-base font-bold text-violet shadow-[0_3px_0_var(--color-side)] disabled:opacity-50"
          style={{ left: (i + 1) * w + i * G + G / 2 - 18 }}>⇄</motion.button>
      ))}
    </div>
  )
}

type LookProps = {
  row: number[]; n: number; hidden: boolean; peeking: boolean; revealed: boolean; ok: boolean; phase: Phase; moves: Move[]
  hover: number | null; handles: ReactNode; replaying: boolean; replayDone: boolean
}

const layoutSpring = { type: 'spring', stiffness: 520, damping: 34 } as const

function Face({ v, n, tone, outline }: { v: number; n: number; tone: Tone | 'plain'; outline?: string }) {
  const [face, side] = tone === 'plain' ? ['var(--color-card)', 'var(--color-side)'] : PALETTE[tone]
  return (
    <div className="num grid place-items-center rounded-2xl font-display font-bold text-deep"
      style={{ width: W(n), height: W(n) * 1.15, fontSize: W(n) * 0.5, background: face, boxShadow: `0 5px 0 ${side}`, outline, outlineOffset: 3, color: tone === 'plain' ? 'var(--color-ink)' : undefined }}>{v}</div>
  )
}

/** After a lift: a misplaced tile gets a coral ring and a shake; a right row hops in a wave. */
function revealAnim(v: number, i: number, revealed: boolean, ok: boolean, reduce: boolean | null) {
  if (!revealed || reduce) return {}
  if (ok) return { animate: { y: [0, -14, 0] }, transition: { delay: i * 0.06, duration: 0.36 } }
  if (v !== i + 1) return { animate: { x: [0, -5, 5, -3, 0] }, transition: { delay: 0.1, duration: 0.32 } }
  return {}
}

// ---------- A · Stage ----------

function Stage({ row, n, hidden, peeking, revealed, ok }: LookProps) {
  const reduce = useReducedMotion()
  const w = W(n), h = w * 1.15
  const curtainY = hidden ? '0%' : peeking ? '-62%' : '-110%'
  return (
    <div className="relative overflow-hidden rounded-3xl px-3 pb-3 pt-8" style={{ background: 'linear-gradient(#3a2a7a,#2a1f5c)', boxShadow: '0 5px 0 #1a1240' }}>
      {/* the valance: a scalloped pelmet that never moves */}
      <div aria-hidden className="absolute inset-x-0 top-0 z-20 h-6" style={{ background: 'radial-gradient(circle at 14px 0,#d64545 13px,transparent 14px) 0 0/28px 100%, #d64545' , boxShadow: '0 3px 0 #a32e2e' }} />
      <div className="relative mx-auto flex" style={{ gap: G, width: n * w + (n - 1) * G }}>
        {row.map((v, i) => (
          <motion.div key={v} layout transition={layoutSpring} className="relative">
            <motion.div {...revealAnim(v, i, revealed, ok, reduce)}>
              <Face v={v} n={n} tone={TONES[v - 1]} outline={revealed && !ok && v !== i + 1 ? '3px solid #ff6b6b' : undefined} />
            </motion.div>
            {/* identical little feet, so nothing leaks under the hem */}
            <div aria-hidden className="mx-auto mt-1.5 flex justify-center gap-2">
              <span className="h-2 w-3.5 rounded-full bg-[#1a1240]" />
              <span className="h-2 w-3.5 rounded-full bg-[#1a1240]" />
            </div>
          </motion.div>
        ))}
        {/* the curtain: pleated velvet with a gold hem, dropping on a bouncy spring */}
        <motion.div aria-hidden className="pointer-events-none absolute -inset-x-6 z-10" style={{ top: -40, height: h + 46 }}
          initial={false} animate={{ y: curtainY }} transition={reduce ? { duration: 0 } : hidden ? { type: 'spring', stiffness: 260, damping: 17 } : { type: 'spring', stiffness: 200, damping: 24 }}>
          <div className="h-full w-full" style={{ background: 'repeating-linear-gradient(90deg,#c43b3b 0 9px,#ff6b6b 9px 20px,#d64545 20px 28px)' }} />
          <div className="absolute inset-x-0 bottom-0 h-2.5 bg-sun shadow-[0_3px_0_#d99a00]" />
        </motion.div>
      </div>
      <div aria-hidden className="mt-1 h-3 rounded-full bg-[#ffc83d] shadow-[0_3px_0_#d99a00]" />
    </div>
  )
}

// ---------- B · Cups ----------

function Cups({ row, n, hidden, peeking, revealed, ok }: LookProps) {
  const reduce = useReducedMotion()
  const w = W(n), h = w * 1.15
  return (
    <div className="rounded-3xl bg-soft px-3 pb-4 pt-10 shadow-[inset_0_3px_0_var(--color-side)]">
      <div className="relative mx-auto flex" style={{ gap: G, width: n * w + (n - 1) * G }}>
        {row.map((v, i) => (
          <motion.div key={v} layout transition={layoutSpring} className="relative">
            <motion.div {...revealAnim(v, i, revealed, ok, reduce)}>
              <Face v={v} n={n} tone={revealed && ok ? 'mint' : TONES[v - 1]} outline={revealed && !ok && v !== i + 1 ? '3px solid #ff6b6b' : undefined} />
            </motion.div>
            {/* the cup: an upside-down candy cup with a shine stripe; drops in, tilts for a peek, lifts left to right */}
            <motion.div aria-hidden className="pointer-events-none absolute -inset-x-1 bottom-[-4px]" style={{ height: h + 8 }}
              initial={false}
              animate={hidden ? { y: 0, rotate: 0, opacity: 1 } : peeking ? { y: -h * 0.45, rotate: -10, opacity: 1 } : { y: -h - 30, rotate: 0, opacity: 0 }}
              transition={reduce ? { duration: 0 } : hidden ? { type: 'spring', stiffness: 420, damping: 18, delay: i * 0.06 } : { type: 'spring', stiffness: 300, damping: 22, delay: peeking ? 0 : i * 0.08 }}>
              <div className="h-full w-full" style={{ clipPath: 'polygon(14% 0,86% 0,100% 100%,0 100%)', background: 'linear-gradient(90deg,#d99a00 0,#ffc83d 30%,#ffe08a 42%,#ffc83d 55%,#d99a00 100%)', borderRadius: 10 }} />
              <div className="absolute inset-x-0 bottom-0 h-2 rounded-b-lg bg-[#d99a00]" />
            </motion.div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

// ---------- C · Cards ----------

/**
 * Cards, round 2 (Kirti picked this look; the moves were hard to follow).
 * - A row deals in from a pile on the right.
 * - Every move sends the cards that change place on an arc: cards moving right
 *   hop over, cards moving left duck under, so a swap reads as two cards
 *   trading places and a shift shows the end card jumping over the row. The
 *   arc is taller the further a card travels. Moved cards flash a violet ring.
 * - Pointing at a ⇄ lifts the two cards it would swap.
 * - Drop and peek turn the cards over in a wave; the lift turns them up left
 *   to right with a rising note each, then the row colours in: mint and a hop
 *   with an underline sweep when sorted, coral and a shake on the misplaced.
 * - After a wrong lift, "Watch Pi's way" rewinds to the start row face up and
 *   plays the shortest moves, lighting each chip on Pi's tape as it goes.
 * With reduced motion the arcs, deal and wave are dropped; cards still move.
 */
function Cards({ row, n, hidden, peeking, revealed, ok, phase, moves, hover, handles, replaying, replayDone }: LookProps) {
  const reduce = useReducedMotion()
  const w = W(n), h = w * 1.15
  const down = hidden && !peeking
  // Where each card was on the last render, so a move knows how far (and which way) each card travelled.
  const prev = useRef(row), hop = useRef({ id: 0, d: new Map<number, number>() })
  if (prev.current.join() !== row.join()) {
    const was = prev.current
    hop.current = { id: hop.current.id + 1, d: new Map(row.map((v, i) => [v, i - was.indexOf(v)])) }
    prev.current = row
  }
  const flipDelay = (i: number) => (reduce ? 0 : down ? i * 0.07 : phase === 'lifted' && !replaying ? i * 0.09 : i * 0.05)
  return (
    <div>
      <div className="rounded-3xl bg-card px-3 pb-1 pt-7 shadow-[0_5px_0_var(--color-side)]">
        <div className="relative mx-auto flex" style={{ gap: G, width: n * w + (n - 1) * G, perspective: 700 }}>
          {row.map((v, i) => {
            const d = hop.current.d.get(v) ?? 0, lifted = hover === i || hover === i - 1
            const arc = Math.min(46, 12 + 7 * Math.abs(d))
            const face: Tone | 'plain' = revealed ? (ok ? 'mint' : v === i + 1 ? 'plain' : 'coral') : replayDone ? 'mint' : 'plain'
            return (
              <motion.div key={v} layout transition={layoutSpring} className="relative" style={{ width: w, height: h + 5 }}>
                {/* deal: slides in from a pile on the right when a row starts */}
                <motion.div className="h-full w-full" initial={reduce ? false : { x: 150 + i * 12, y: -26, rotate: 12, opacity: 0 }} animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 380, damping: 26, delay: 0.05 + i * 0.07 }}>
                  {/* the two cards a ⇄ would trade lift a little while it's pointed at */}
                  <motion.div className="h-full w-full" animate={{ y: lifted ? -9 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }}>
                    {/* the hop: restarts on every move (the key changes), in step with the layout spring */}
                    <motion.div key={d ? hop.current.id : 'still'} className="relative h-full w-full"
                      animate={d && !reduce ? { y: [0, d > 0 ? -arc : arc * 0.4, 0], rotate: [0, d > 0 ? 7 : -4, 0], scale: [1, 1.06, 1] } : undefined}
                      transition={{ duration: 0.42, times: [0, 0.45, 1], ease: 'easeOut' }}>
                      {d !== 0 && <motion.span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 rounded-2xl" style={{ height: h, boxShadow: '0 0 0 3px #7b61ff' }}
                        initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.65, ease: 'easeOut' }} />}
                      <motion.div {...revealAnim(v, i, revealed, ok, reduce)} className="h-full w-full">
                        <motion.div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}
                          initial={false} animate={{ rotateY: down ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.34, delay: flipDelay(i), ease: [0.3, 0.7, 0.4, 1] }}>
                          <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}>
                            <Face v={v} n={n} tone={face} />
                          </div>
                          <div className="absolute inset-x-0 top-0 grid place-items-center rounded-2xl font-display font-bold text-white/80"
                            style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', height: h, fontSize: w * 0.42, background: 'radial-gradient(circle,#ffffff55 2px,transparent 2.5px) 0 0/12px 12px, linear-gradient(160deg,#c9b8ff,#9a85e6)', boxShadow: '0 5px 0 #7a66c9' }}>?</div>
                        </motion.div>
                      </motion.div>
                    </motion.div>
                  </motion.div>
                </motion.div>
              </motion.div>
            )
          })}
        </div>
        {/* sorted: a mint line sweeps under the row, left to right */}
        <div className="mx-auto mt-2 h-1.5" style={{ width: n * w + (n - 1) * G }}>
          {((revealed && ok) || replayDone) && <motion.div className="h-full origin-left rounded-full bg-mint" initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: 0.25, ease: 'easeOut' }} />}
        </div>
        <div className="mt-2">{handles}</div>
      </div>
      {phase !== 'study' && phase !== 'lifted' && <div className="mt-3 rounded-2xl bg-soft px-3 py-2"><Tape title="Your moves" moves={moves} tone="lilac" /></div>}
    </div>
  )
}
