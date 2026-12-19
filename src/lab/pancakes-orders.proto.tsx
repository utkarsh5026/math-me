import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { flip, gapListFor, generate, generateOrder, matches, settledFor, solveFor, LEVELS, type Level, type OrderBoard } from '../lib/pancakes'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype for pancakes-3, Diner orders (docs/hooks/pancakes.md): a customer's
 * ticket asks for an exact order, not just smallest on top.
 *
 * Three directions for where tickets show up and how they look:
 * - Rail: an Orders level beside Learn/Easy/Hard. Every stack comes with a
 *   paper ticket pinned above it, drawn as a little picture of the stack the
 *   customer wants; rows tick off from the plate up as they match.
 * - Walk-in: no new level. Every third stack on any level, a customer walks in
 *   with a ticket written as numbers, top to bottom.
 * - Shift: three tickets on a rail at once, served one after another; the shift
 *   ends with your flips against the shift's par.
 *
 * Flips here are a plain tap (tap a pancake to flip it and everything above);
 * the real game keeps its press, slide and let-go flip and the cascade. Par and
 * gaps come from the real solver (solveFor, gapListFor in src/lib/pancakes.ts).
 * Nothing is saved and no XP is given.
 */

type Dir = 'rail' | 'walkin' | 'shift'
const BATTER = 'linear-gradient(to bottom,#c9822f 0,#e0a148 16%,#f9d27e 30%,#fbe0a0 50%,#f9d27e 70%,#e0a148 84%,#c9822f 100%)'

/* Proposed new sounds, played locally until the mode is built. */
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15) {
  try { if (!getData().sound) return } catch { return }
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** "Order up!": a desk bell struck twice, a bright triangle with a softer octave under it. */
const orderUp = () => { [0, 0.16].forEach(t => { note(1568, t, 0.45, 'triangle', 0.13); note(784, t, 0.3, 'sine', 0.05) }) }
/** A ticket arrives: a short paper "tick-tick", two very quick high blips. */
const ticketIn = () => { note(2093, 0, 0.03, 'square', 0.03); note(2637, 0.06, 0.03, 'square', 0.03) }

const pw = (v: number, n: number) => `${34 + (66 * v) / n}%`

export default function PancakesOrdersProto() {
  const [dir, setDir] = useState<Dir>('rail')
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pancakes: Diner orders" sub="Prototype. A customer's ticket asks for an exact order, not just smallest on top." back="/lab" />
      <div className="mb-4 flex justify-center">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'rail', label: 'A · Rail' }, { v: 'walkin', label: 'B · Walk-in' }, { v: 'shift', label: 'C · Shift' }]} />
      </div>
      {dir === 'rail' && <Rail key="rail" />}
      {dir === 'walkin' && <WalkIn key="walkin" />}
      {dir === 'shift' && <Shift key="shift" />}
    </div>
  )
}

/* ---------- The shared stack: tap to flip, gaps and settled marks against the ticket ---------- */

function useStack(board: { stack: readonly number[]; ticket: readonly number[] }, onServed: (flips: number) => void) {
  const [stack, setStack] = useState<number[]>(() => [...board.stack])
  const [flips, setFlips] = useState(0)
  const [done, setDone] = useState(false)
  const settledBefore = useRef(settledFor(board.stack, board.ticket))
  const flipAt = (k: number) => {
    if (done) return
    if (k < 1) { sfx.bump(); buzz(30); return }
    const next = flip(stack, k), s = settledFor(next, board.ticket)
    setStack(next); setFlips(f => f + 1); sfx.flop()
    if (s > settledBefore.current) window.setTimeout(() => sfx.brim(), 120)
    settledBefore.current = s
    if (matches(next, board.ticket)) { setDone(true); window.setTimeout(() => { orderUp(); buzz(40); onServed(flips + 1) }, 260) }
  }
  const serveNow = () => { // a debug button: play the solver's flips one by one
    solveFor(stack, board.ticket).forEach((k, i) => window.setTimeout(() => setStack(s => {
      const t = flip(s, k)
      if (matches(t, board.ticket)) { setDone(true); window.setTimeout(() => { orderUp(); onServed(-1) }, 260) }
      return t
    }), i * 380))
  }
  return { stack, flips, done, flipAt, serveNow }
}

function Stack({ stack, ticket, onFlip, gaps, ticks, served }: { stack: readonly number[]; ticket: readonly number[]; onFlip: (k: number) => void; gaps: boolean; ticks: boolean; served: boolean }) {
  const n = stack.length, ph = n <= 5 ? 44 : n <= 7 ? 40 : 36
  const settled = settledFor(stack, ticket), gapSet = new Set(gaps ? gapListFor(stack, ticket) : [])
  return (
    <div className="flex justify-center py-2 select-none">
      <div className="relative flex w-full max-w-[360px] flex-col items-center">
        {stack.map((v, i) => {
          const home = ticks && i >= n - settled
          return (
            <motion.button type="button" layout key={v} onClick={() => onFlip(i)} transition={{ type: 'spring', stiffness: 520, damping: 30 }}
              aria-label={`Flip at pancake ${v}`}
              className={`relative my-[3px] flex items-center justify-center rounded-full font-display text-lg font-bold text-[#5c3d00] ${i === 0 ? 'cursor-default' : 'cursor-pointer'}`}
              style={{ width: pw(v, n), height: ph, background: BATTER, boxShadow: '0 2px 0 rgba(120,70,10,.25)' }}>
              {v}
              {home && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                className="absolute -left-7 grid size-5 place-items-center rounded-full bg-mint text-xs font-extrabold text-deep">✓</motion.span>}
              {gapSet.has(i) && i < n - 1 && <span aria-hidden className="absolute -bottom-2.5 left-[calc(100%+6px)] font-extrabold text-coral">✕</span>}
            </motion.button>
          )
        })}
        <div className="relative mt-1 h-4 w-full rounded-full bg-card shadow-[0_5px_0_var(--color-side)]">
          {gapSet.has(n - 1) && <span aria-hidden className="absolute -right-6 -top-3 font-extrabold text-coral">✕</span>}
          {served && <Stamp />}
        </div>
      </div>
    </div>
  )
}

function Stamp() {
  const reduce = useReducedMotion()
  return (
    <motion.span initial={reduce ? false : { scale: 2.4, opacity: 0, rotate: -24 }} animate={{ scale: 1, opacity: 1, rotate: -10 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}
      className="absolute -top-14 right-0 rounded-lg border-4 border-mint px-2 py-0.5 font-display text-lg font-bold tracking-wide text-mint">ORDER UP!</motion.span>
  )
}

function Bar({ flips, par, onGaps, gaps, onServe, onNew }: { flips: number; par: number; onGaps: () => void; gaps: boolean; onServe: () => void; onNew?: () => void }) {
  return <>
    <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
      <span className="text-sm font-extrabold text-muted">Flips <b className="num font-display text-lg text-ink">{flips}</b></span>
      <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
    </div>
    <div className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
      <Chip on={gaps} tone="coral" onClick={onGaps}>Gaps vs ticket (hint 1)</Chip>
      <Chip on={false} tone="mint" onClick={onServe}>Play the solution</Chip>
      {onNew && <Chip on={false} tone="sky" onClick={onNew}>New order</Chip>}
      <Chip on={false} tone="sun" onClick={orderUp}>Sound: order up</Chip>
      <Chip on={false} tone="lilac" onClick={ticketIn}>Sound: ticket in</Chip>
    </div>
  </>
}

/* ---------- A · Rail: an Orders level, a picture ticket pinned above the stack ---------- */

function PictureTicket({ ticket, settled, table, small }: { ticket: readonly number[]; settled: number; table: number; small?: boolean }) {
  const n = ticket.length, reduce = useReducedMotion()
  return (
    <motion.div initial={reduce ? false : { y: -40, rotate: -6, opacity: 0 }} animate={{ y: 0, rotate: -2, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 20 }}
      className={`relative mx-auto rounded-xl bg-white px-3 pb-3 pt-4 text-[#3b2a10] shadow-[0_4px_0_rgba(0,0,0,.15)] ${small ? 'w-[132px]' : 'w-[190px]'}`}>
      <span aria-hidden className="absolute -top-2 left-1/2 h-4 w-10 -translate-x-1/2 rounded-sm bg-lilac shadow-[0_2px_0_#9a85e6]" />
      <div className="flex items-baseline justify-between font-display font-bold"><span className={small ? 'text-xs' : 'text-sm'}>TABLE {table}</span><span className="text-xs opacity-60">top ↓</span></div>
      <div className="mt-1.5 flex flex-col items-center gap-[2px]">
        {ticket.map((v, i) => {
          const ok = i >= n - settled
          return (
            <div key={v} className="relative flex w-full justify-center">
              <div className="flex items-center justify-center rounded-full font-display text-[11px] font-bold leading-none" style={{ width: pw(v, n), height: small ? 11 : 14, background: BATTER, color: '#5c3d00' }}>{v}</div>
              {ok && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute right-0 text-xs font-extrabold text-[#138a66]">✓</motion.span>}
            </div>
          )
        })}
        <div className="mt-0.5 h-1.5 w-full rounded-full bg-[#e8dcc8]" />
      </div>
    </motion.div>
  )
}

function Rail() {
  const [level, setLevel] = useState<Level>('Learn')
  const [round, setRound] = useState(0)
  const board = useMemo(() => generateOrder(level), [level, round])
  useEffect(() => { ticketIn() }, [board])
  return (
    <div>
      <div className="mb-2 flex justify-center"><Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: `Orders · ${l}` }))} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">An Orders level sits next to Learn, Easy and Hard (sizes shown here are theirs).</p>
      <RailGame key={`${level}${round}`} board={board} table={(round % 9) + 1} onNew={() => setRound(r => r + 1)} />
    </div>
  )
}

function RailGame({ board, table, onNew }: { board: OrderBoard; table: number; onNew: () => void }) {
  const [gaps, setGaps] = useState(false)
  const [pi, react] = usePi('focus')
  const [served, setServed] = useState(false)
  const g = useStack(board, () => { setServed(true); react('party') })
  const settled = settledFor(g.stack, board.ticket)
  return (
    <div>
      <Bar flips={g.flips} par={board.par} gaps={gaps} onGaps={() => setGaps(x => !x)} onServe={g.serveNow} onNew={onNew} />
      <div className="mt-4 grid grid-cols-[1fr] gap-2">
        <PictureTicket ticket={board.ticket} settled={settled} table={table} />
        <Stack stack={g.stack} ticket={board.ticket} onFlip={g.flipAt} gaps={gaps} ticks served={served} />
      </div>
      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold">
          {served ? `Order up! ${g.flips <= board.par ? 'Right on par.' : `Par was ${board.par}.`}` : 'Make the stack look like the ticket. Ticks show the pancakes that already match, from the plate up.'}
        </p>
      </div>
    </div>
  )
}

/* ---------- B · Walk-in: every third stack on any level, a customer brings a written ticket ---------- */

const FACES = ['#ff8fb8', '#6fd3ff', '#b8f28c', '#ffa76b', '#c9b8ff']

function Customer({ tone, happy }: { tone: string; happy: boolean }) {
  return (
    <svg viewBox="0 0 48 48" className="size-14 shrink-0" aria-hidden>
      <circle cx="24" cy="24" r="21" fill={tone} stroke="rgba(0,0,0,.18)" strokeWidth="3" />
      <circle cx="17" cy="20" r="3" fill="#2a1f3d" /><circle cx="31" cy="20" r="3" fill="#2a1f3d" />
      {happy ? <path d="M15 28 q9 10 18 0" stroke="#2a1f3d" strokeWidth="3" fill="none" strokeLinecap="round" />
        : <path d="M17 31 h14" stroke="#2a1f3d" strokeWidth="3" strokeLinecap="round" />}
    </svg>
  )
}

function WalkIn() {
  const [level, setLevel] = useState<Level>('Learn')
  const [n, setN] = useState(1)
  const customer = n % 3 === 0
  const board = useMemo<OrderBoard>(() => {
    if (customer) return generateOrder(level)
    const b = generate(level)
    return { ...b, ticket: Array.from({ length: b.stack.length }, (_, i) => i + 1) }
  }, [level, n, customer])
  useEffect(() => { if (customer) ticketIn() }, [board, customer])
  return (
    <div>
      <div className="mb-2 flex justify-center"><Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{level.toUpperCase()} · STACK {n}{customer ? ' · A CUSTOMER!' : ` · customer on stack ${Math.ceil(n / 3) * 3}`}</p>
      <WalkInGame key={`${level}${n}`} board={board} customer={customer} face={FACES[(n / 3) % FACES.length | 0]} onNew={() => setN(x => x + 1)} />
    </div>
  )
}

function WalkInGame({ board, customer, face, onNew }: { board: OrderBoard; customer: boolean; face: string; onNew: () => void }) {
  const [gaps, setGaps] = useState(false)
  const [pi, react] = usePi('focus')
  const [served, setServed] = useState(false)
  const g = useStack(board, () => { setServed(true); react('party') })
  const reduce = useReducedMotion()
  return (
    <div>
      <Bar flips={g.flips} par={board.par} gaps={gaps} onGaps={() => setGaps(x => !x)} onServe={g.serveNow} onNew={onNew} />
      <AnimatePresence>
        {customer && <motion.div initial={reduce ? false : { x: 120, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 24 }}
          className="mt-4 flex items-center gap-3">
          <Customer tone={face} happy={served} />
          <div className="relative flex-1 rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
            <p className="text-xs font-extrabold text-muted">{served ? 'Perfect, thanks!' : 'I want it exactly like this, top to bottom:'}</p>
            <p className="num font-display text-2xl font-bold tracking-wider">{board.ticket.join(' · ')}</p>
          </div>
        </motion.div>}
      </AnimatePresence>
      <div className="mt-3"><Stack stack={g.stack} ticket={board.ticket} onFlip={g.flipAt} gaps={gaps} ticks={false} served={served && customer} /></div>
      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold">
          {served ? (customer ? 'Order up! A happy customer.' : 'Sorted! Breakfast is served.') : customer ? 'A customer wants a special order. Match their ticket, top to bottom.' : 'Smallest on top, biggest at the bottom. Next stack to see a customer every third time.'}
        </p>
      </div>
    </div>
  )
}

/* ---------- C · Shift: three tickets on the rail, served in turn, scored as a shift ---------- */

function Shift() {
  const [level, setLevel] = useState<Level>('Learn')
  const [round, setRound] = useState(0)
  const tickets = useMemo(() => [generateOrder(level), generateOrder(level), generateOrder(level)], [level, round])
  const [at, setAt] = useState(0)
  const [used, setUsed] = useState<number[]>([])
  useEffect(() => { setAt(0); setUsed([]) }, [tickets])
  const parSum = tickets.reduce((s, t) => s + t.par, 0), flipSum = used.reduce((s, f) => s + f, 0)
  const over = used.length === 3
  return (
    <div>
      <div className="mb-2 flex justify-center"><Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <div className="mb-3 flex items-start justify-center gap-2">
        {tickets.map((t, i) => (
          <motion.div key={i} animate={{ scale: i === at && !over ? 1 : 0.86, opacity: i < used.length ? 0.55 : 1 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }} className="relative">
            <PictureTicket ticket={t.ticket} settled={i < used.length ? t.ticket.length : 0} table={i + 1} small />
            {i < used.length && <span className="absolute inset-x-0 top-1/2 -translate-y-1/2 -rotate-12 text-center font-display text-base font-bold text-[#138a66]">SERVED</span>}
          </motion.div>
        ))}
      </div>
      {over
        ? <Card className="text-center">
            <p className="font-display text-2xl font-bold">Shift over!</p>
            <p className="mt-1 font-bold text-body">Flips <b className="num">{flipSum}</b> · shift par <b className="num">{parSum}</b></p>
            <p className="mt-1 text-sm font-semibold text-muted">Each ticket's par still comes from the exact solver; the shift's par is their sum.</p>
            <Btn className="mt-3" tone="sun" onClick={() => setRound(r => r + 1)}>Next shift</Btn>
          </Card>
        : <ShiftGame key={`${round}-${at}`} board={tickets[at]} onServed={f => { setUsed(u => [...u, f < 0 ? tickets[at].par : f]); window.setTimeout(() => setAt(a => a + 1), 900) }} />}
    </div>
  )
}

function ShiftGame({ board, onServed }: { board: OrderBoard; onServed: (flips: number) => void }) {
  const [gaps, setGaps] = useState(false)
  const [served, setServed] = useState(false)
  const g = useStack(board, f => { setServed(true); onServed(f) })
  return (
    <div>
      <Bar flips={g.flips} par={board.par} gaps={gaps} onGaps={() => setGaps(x => !x)} onServe={g.serveNow} />
      <Stack stack={g.stack} ticket={board.ticket} onFlip={g.flipAt} gaps={gaps} ticks served={served} />
    </div>
  )
}
