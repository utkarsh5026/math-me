import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, useVelocity, type MotionValue } from 'motion/react'
import Mascot from './Mascot'
import { PALETTE, type Tone } from './ui'
import { crossingsIn, lettersOn, type Board, type Placed } from '../lib/fillin'

/**
 * Fill-in's pieces, the "heavy type" design: every word is a strip of metal
 * letters, like a printer's type. Pick one up and it hangs from your finger;
 * drop it in a gap and it lands letter by letter, each letter a block of its
 * own, and a letter two words share rings. A letter that disagrees bumps heads
 * with the one already there. A full grid is inked by a roller and printed
 * onto a sheet of paper. The colour under each letter still says the word's
 * length, as the cards did. Shared by the game and its How to play.
 */

/** Colour per word length, so a length reads at a glance on the strips and the grid. */
const LEN_TONE: Record<number, Tone> = { 3: 'sky', 4: 'mint', 5: 'pink', 6: 'sun', 7: 'lilac', 8: 'orange' }
export const toneOf = (n: number): Tone => LEN_TONE[n] ?? 'lime'

/** Brushed steel for a letter's face, its dark side, the raised letter on it, and ink. */
const STEEL = 'linear-gradient(165deg, #eceef2 0%, #bcc2ca 46%, #8f97a2 100%)'
const SIDE = '#4c535d'
const LETTER = '#2a2f37'
const EMBOSS = '0 1px 0 rgba(255,255,255,0.65)'
const INK = '#101114'
const PAPER = '#f7f1e3'
/** The dark slug a strip's letters are set in. */
const SLUG = '#3a4049'

/** Seconds between one letter of a word landing and the next, and for each to fall. Fillin.tsx times a knock to each landing. */
export const DROP_STEP = 0.075
export const DROP_FALL = 0.16
/** How long the ink roller takes to cross the grid. */
export const INK_S = 0.9

/** A letter's face: steel, with a band of its word's colour along the bottom (two halves where two words of different lengths cross). */
function faceOf(tones: readonly Tone[]) {
  if (!tones.length) return STEEL
  const a = PALETTE[tones[0]][0], b = PALETTE[tones[tones.length - 1]][0]
  return `linear-gradient(90deg, ${a} 50%, ${b} 50%) bottom / 100% 16% no-repeat, ${STEEL}`
}
/** The letter on a face: raised steel, or inked once the roller has passed (later for lower rows). */
const letterStyle = (inked: boolean, delay = 0) => inked
  ? { color: INK, textShadow: '0 0 1px rgba(16,17,20,0.4)', transition: `color 0.25s ${delay}s, text-shadow 0.25s ${delay}s` }
  : { color: LETTER, textShadow: EMBOSS }

/**
 * A square size that fits the grid on the screen: `cols` across (at most 448px
 * wide) and `rows` down, leaving room for Pi, the strips and the buttons, so a
 * tall grid on a small phone never pushes the strips off the screen.
 */
export function useCellSize(cols: number, rows: number, max = 44) {
  const [[w, h], setWH] = useState(() => (typeof window === 'undefined' ? [390, 844] : [window.innerWidth, window.innerHeight]))
  useEffect(() => { const on = () => setWH([window.innerWidth, window.innerHeight]); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  const across = Math.floor((Math.min(w, 448) - 40 - (cols - 1) * 3) / cols)
  const down = Math.floor((h - ROOM - (rows - 1) * 3) / rows)
  return Math.max(24, Math.min(max, across, down))
}
/** Height kept for everything on screen but the grid: Pi's bar, the message, the strips, the buttons and the gaps between them. */
const ROOM = 338

/** Squares that disagree. With `letters` (the held word's letter for each square) they bump heads; without, the gap shakes (wrong length). */
export type Clash = { cells: number[]; n: number; letters?: string[] } | null
export type Landed = { id: number; n: number } | null
/** The finish: the roller inks the type, then the press prints it onto paper. */
export type Print = 'ink' | 'press' | null

/**
 * The grid, a bed for the type. `glow` gaps pulse in sun (where the held strip
 * fits, or the gap a hint names); `clash` squares bump or shake; the `landed`
 * gap's letters fall in one after another, and the ones it shares with a word
 * already there ring. `print` runs the finish over it. `aimGap` lets the How to
 * play point its hand at a gap. Each square carries `data-fill-cell`, so a
 * dragged strip can find the square under the finger.
 */
export function Grid({ board, placed, glow, clash, landed, size, still, onCell, aimGap, label, print = null }: {
  board: Board; placed: Placed; glow: ReadonlySet<number>; clash: Clash; landed: Landed; size: number; still?: boolean
  onCell?: (i: number) => void; aimGap?: (id: number) => ((el: HTMLElement | null) => void) | undefined; label?: string; print?: Print
}) {
  const letters = lettersOn(board, placed)
  const glowCells = new Set([...glow].flatMap(id => board.slots[id].cells))
  const bad = new Set(clash?.cells ?? [])
  const incoming = new Map(clash?.letters ? clash.cells.map((c, j) => [c, clash.letters![j]]) : [])
  const landedCells = landed ? board.slots[landed.id].cells : []
  const rings = new Set(landed ? crossingsIn(board, placed, landed.id) : [])
  // The middle square of each gap, for the How to play's hand.
  const aims = new Map(aimGap ? board.slots.map(s => [s.cells[Math.floor(s.cells.length / 2)], aimGap(s.id)]) : [])
  const tonesAt = (i: number) => board.slots.filter(s => placed[s.id] && s.cells.includes(i)).map(s => toneOf(s.cells.length))
  const inked = print !== null
  const W = board.w * size + (board.w - 1) * 3, H = board.h * size + (board.h - 1) * 3
  return (
    <div role="group" aria-label={label ?? 'The grid'} className="relative mx-auto grid w-max gap-[3px] pb-1" style={{ gridTemplateColumns: `repeat(${board.w}, ${size}px)` }}>
      {board.rows.flatMap((row, r) => [...row].map((ch, c) => {
        const i = r * board.w + c
        if (ch === '.') return <div key={i} style={{ width: size, height: size }} aria-hidden />
        const letter = letters.get(i)
        const k = landedCells.indexOf(i)
        const fresh = !still && k >= 0
        const ringing = fresh && rings.has(k)
        // A fresh letter that no other word put here isn't on the grid until its block lands.
        const metal = !!letter && !(fresh && !ringing)
        const face = faceOf(tonesAt(i))
        const bump = !still && incoming.has(i)
        const shaking = bad.has(i) && !bump, glowing = !letter && glowCells.has(i)
        const ink = letterStyle(inked, (r / board.h) * INK_S * 0.9)
        const land = k * DROP_STEP
        return (
          <motion.button key={i} type="button" data-fill-cell={i} ref={aims.get(i)} tabIndex={onCell ? 0 : -1} onClick={() => onCell?.(i)}
            aria-label={`Row ${r + 1}, column ${c + 1}${letter ? `, ${letter}` : ', empty'}${glowing ? ', fits' : ''}`}
            animate={still ? undefined : shaking ? { x: [0, -5, 5, -3, 3, 0] } : glowing ? { scale: [1, 1.07, 1] } : { x: 0, scale: 1 }}
            transition={shaking ? { duration: 0.32 } : glowing ? { duration: 0.9, repeat: Infinity } : { duration: 0.12 }}
            style={{ width: size, height: size, background: metal && !shaking ? face : undefined, fontSize: size * 0.56, boxShadow: `0 3px 0 ${metal && !shaking ? SIDE : 'var(--color-side)'}` }}
            className={`relative grid place-items-center rounded-md font-display font-bold uppercase leading-none outline-offset-2
              ${shaking ? 'bg-coral-l text-bad' : metal ? (bad.has(i) ? 'ring-2 ring-bad ring-inset' : '') : glowing ? 'bg-sun/60 text-deep ring-2 ring-sun-d ring-inset' : 'bg-card text-ink ring-2 ring-side ring-inset'}`}>
            {metal && (
              <motion.span key={`${letter}${bump ? `c${clash!.n}` : ''}`} style={shaking ? undefined : ink}
                animate={bump ? { y: [0, 0, size * 0.1, 0], rotate: [0, 0, -7, 0] } : undefined}
                transition={bump ? { duration: 0.5, times: [0, 0.36, 0.5, 1] } : undefined}>{letter}</motion.span>
            )}
            {fresh && letter && (
              // The letter's block falls into place like a block in a falling-block game: gravity, a knock, a little squash.
              <motion.span key={`b${landed!.n}`} aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center rounded-md"
                style={{ background: face, boxShadow: `0 3px 0 ${SIDE}`, transformOrigin: '50% 100%', ...ink }}
                initial={{ y: -size * 1.6, opacity: 0 }}
                animate={{ y: [-size * 1.6, 0, -size * 0.06, 0], opacity: [0, 1, 1, 1], scaleY: [1, 1, 0.88, 1] }}
                transition={{ delay: land, duration: DROP_FALL / 0.7, times: [0, 0.7, 0.85, 1], ease: ['easeIn', 'easeOut', 'easeOut'] }}>{letter}</motion.span>
            )}
            {ringing && (
              // Two words agree on this letter, so it rings.
              <motion.span key={`r${landed!.n}`} aria-hidden className="pointer-events-none absolute inset-0 rounded-md"
                style={{ boxShadow: `0 0 0 3px ${PALETTE.sun[0]}, 0 0 14px ${PALETTE.sun[0]}` }}
                initial={{ opacity: 0, scale: 1 }} animate={{ opacity: [0, 1, 0], scale: [1, 1.05, 1.55] }}
                transition={{ delay: land + DROP_FALL, duration: 0.7, times: [0, 0.08, 1] }} />
            )}
            {bump && (
              // The held word's letter comes down on the one already here, they bump heads, and it's thrown back up.
              <motion.span key={`c${clash!.n}`} aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center rounded-md ring-2 ring-bad ring-inset"
                style={{ background: STEEL, boxShadow: `0 3px 0 ${SIDE}`, ...letterStyle(false) }}
                initial={{ y: -size * 1.4, opacity: 0 }}
                animate={{ y: [-size * 1.4, -size * 0.92, -size * 1.25, -size * 1.6], opacity: [0, 1, 1, 0], rotate: [0, 0, 9, 16] }}
                transition={{ duration: 0.6, times: [0, 0.36, 0.6, 1], ease: ['easeIn', 'easeOut', 'easeIn'] }}>{incoming.get(i)}</motion.span>
            )}
          </motion.button>
        )
      }))}
      {print === 'ink' && !still && (
        // The roller runs down the grid; the letters behind it turn black.
        <motion.div aria-hidden className="pointer-events-none absolute rounded-full"
          style={{ left: -10, top: 0, width: W + 20, height: 18, background: 'linear-gradient(180deg, #5a606a 0%, #14161a 42%, #050608 60%, #2c3038 100%)', boxShadow: '0 6px 10px rgba(0,0,0,0.28)' }}
          initial={{ y: -24, opacity: 0 }} animate={{ y: H + 6, opacity: [0, 1, 1, 0] }}
          transition={{ duration: INK_S, ease: 'easeInOut', opacity: { duration: INK_S, times: [0, 0.08, 0.9, 1] } }} />
      )}
      {print === 'press' && (
        // The paper comes down once, then lifts at a corner: the grid, printed.
        <motion.div aria-hidden className="pointer-events-none absolute rounded-sm" style={{ left: -6, top: -6, padding: 6, background: PAPER, boxShadow: '0 10px 24px rgba(0,0,0,0.22)', transformOrigin: '0% 100%' }}
          initial={still ? false : { opacity: 0, y: -size * 0.8, scale: 1.05 }}
          animate={still ? undefined : { opacity: [0, 1, 1, 1], y: [-size * 0.8, 0, 0, -5], scale: [1.05, 1, 1, 1], rotate: [0, 0, 0, -1.2] }}
          transition={{ duration: 0.9, times: [0, 0.22, 0.6, 1], ease: ['easeIn', 'linear', 'easeOut'] }}>
          <PrintSheet board={board} placed={placed} size={size} bare />
        </motion.div>
      )}
    </div>
  )
}

/**
 * The finished grid as printed on paper: black ink, each letter a little
 * uneven, the squares pressed in faintly. `bare` leaves the sheet off (the
 * press lays its own over the grid).
 */
export function PrintSheet({ board, placed, size, bare }: { board: Board; placed: Placed; size: number; bare?: boolean }) {
  const letters = lettersOn(board, placed)
  const cells = (
    <div className="grid w-max gap-[3px]" style={{ gridTemplateColumns: `repeat(${board.w}, ${size}px)` }}>
      {board.rows.flatMap((row, r) => [...row].map((ch, c) => {
        const i = r * board.w + c
        if (ch === '.') return <div key={i} style={{ width: size, height: size }} />
        // How much ink took, and a hair of drift, the same each time for a square.
        const took = ((i * 7919) % 13) / 13
        return (
          <div key={i} className="grid place-items-center rounded-[3px] font-display font-bold uppercase leading-none"
            style={{ width: size, height: size, fontSize: size * 0.58, color: INK, boxShadow: 'inset 0 0 0 1px rgba(40,32,20,0.2)' }}>
            <span style={{ opacity: 0.78 + took * 0.22, transform: `translate(${(took - 0.5) * 1.2}px, ${(((i * 31) % 5) - 2) * 0.3}px)`, textShadow: '0 0 1px rgba(16,17,20,0.45)' }}>{letters.get(i)}</span>
          </div>
        )
      }))}
    </div>
  )
  if (bare) return cells
  return (
    <div className="mx-auto w-max rounded-sm p-3" style={{ background: PAPER, boxShadow: '0 8px 20px rgba(0,0,0,0.16), 0 1px 0 rgba(0,0,0,0.08)', transform: 'rotate(-1deg)' }}>
      {cells}
    </div>
  )
}

const TURN = { type: 'spring', stiffness: 260, damping: 18 } as const

/** A word set in metal: a letter block each, in a dark slug, with its length's colour along the bottom of every letter. `turned` keeps the letters upright while the strip lies down a gap. */
function Sorts({ w, size, turned }: { w: string; size: number; turned?: boolean }) {
  const band = PALETTE[toneOf(w.length)][0]
  return (
    <span className="flex gap-[2px] rounded-[7px] p-[3px]" style={{ background: SLUG, boxShadow: '0 3px 0 #22262c' }}>
      {[...w].map((ch, k) => (
        <motion.span key={k} animate={{ rotate: turned ? -90 : 0 }} transition={TURN}
          className="grid place-items-center rounded-[4px] font-display font-bold uppercase leading-none"
          style={{ width: size, height: size, fontSize: size * 0.62, background: STEEL, boxShadow: `inset 0 -${Math.round(size * 0.14)}px 0 ${band}`, ...letterStyle(false) }}>{ch}</motion.span>
      ))}
    </span>
  )
}

type Hands = {
  onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerMove: (e: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => void
  onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => void
}

/** One word in the tray: a strip of metal letters hanging from a hook with its length on it. Lifts and swings when held; faint while it's being dragged. */
function TypeStrip({ w, on, ghost, onTap, aim, hands }: {
  w: string; on: boolean; ghost?: boolean; onTap?: () => void; aim?: (el: HTMLElement | null) => void; hands?: Hands
}) {
  const t = toneOf(w.length)
  return (
    <motion.button ref={aim} type="button" layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: ghost ? 0.3 : 1, y: on ? -6 : 0 }} exit={{ opacity: 0, y: -30, scale: 0.8 }}
      whileTap={{ scale: 0.95 }} onClick={onTap} {...hands} tabIndex={onTap ? 0 : -1} aria-pressed={on} aria-label={`${w}, ${w.length} letters`}
      className="flex shrink-0 select-none flex-col items-center rounded-xl px-1 pb-1.5 outline-offset-2"
      style={{ touchAction: hands ? 'pan-x' : undefined, outline: on ? `3px solid ${PALETTE.violet[0]}` : undefined }}>
      <motion.span className="flex flex-col items-center" style={{ transformOrigin: '50% 0%' }}
        animate={{ rotate: on ? [0, 6, -4.5, 3, -1.8, 0.8, 0] : 0 }}
        transition={on ? { duration: 1.8, ease: 'easeOut' } : { type: 'spring', stiffness: 300, damping: 20 }}>
        <span className="h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: SLUG }} />
        <span className="-mb-1 rounded-md px-1.5 text-[11px] font-bold leading-4" style={{ background: PALETTE[t][0], color: PALETTE[t][2] }}>{w.length}</span>
        <Sorts w={w} size={22} />
      </motion.span>
    </motion.button>
  )
}

/** Dragging a strip: start holds it (the gaps it fits light up), lie says which way it lies over a square, drop is where it was let go (null: off the grid). */
export type StripDrag = {
  start: (w: string) => void
  lie: (w: string, cell: number | null) => 'a' | 'd'
  drop: (w: string, cell: number | null) => void
  turn?: () => void
}

/** The square of the grid under a point, if any. */
function cellAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest('[data-fill-cell]')
  return el ? Number(el.getAttribute('data-fill-cell')) : null
}

/**
 * The strip in your hand while you drag it: it hangs from the finger and swings
 * as you move, and over a gap that runs down it turns to hang down too.
 */
function HeldStrip({ w, x, y, lie }: { w: string; x: MotionValue<number>; y: MotionValue<number>; lie: 'a' | 'd' }) {
  const vx = useVelocity(x)
  // Move right and the bottom trails left: a pendulum that overshoots and settles.
  const sway = useSpring(useTransform(vx, v => Math.max(-26, Math.min(26, v / 40))), { stiffness: 160, damping: 7 })
  const S = 26, n = w.length
  const L = n * S + (n - 1) * 2 + 6, H = S + 6
  const down = lie === 'd'
  return (
    <motion.div aria-hidden className="pointer-events-none fixed left-0 top-0 z-[70]" style={{ x, y }}>
      <motion.div style={{ rotate: sway, transformOrigin: '0px 0px' }}>
        <div className="absolute left-0 top-0 flex -translate-x-1/2 flex-col items-center">
          <span className="h-3 w-0.5 rounded" style={{ background: SLUG }} />
          <motion.div animate={{ rotate: down ? 90 : 0, y: down ? (L - H) / 2 : 0 }} transition={TURN} style={{ filter: 'drop-shadow(0 12px 8px rgba(0,0,0,0.25))' }}>
            <Sorts w={w} size={S} turned={down} />
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  )
}

/**
 * The tray of words still to place. `wrap` lays them in rows (the How to play);
 * otherwise they scroll sideways in one row, so the grid keeps its room on a
 * phone. With `drag`, a strip can also be dragged onto the grid (a mouse: any
 * way; a finger: upwards, so sideways still scrolls the tray). Tapping stays.
 */
export function CardStrip({ words, card, onPick, aim, wrap, drag }: {
  words: readonly string[]; card: string | null; onPick?: (w: string) => void; aim?: (w: string) => ((el: HTMLElement | null) => void) | undefined; wrap?: boolean; drag?: StripDrag
}) {
  const [held, setHeld] = useState<string | null>(null)
  const [lie, setLie] = useState<'a' | 'd'>('a')
  const lieNow = useRef<'a' | 'd'>('a')
  const x = useMotionValue(0), y = useMotionValue(0)
  const grip = useRef<{ w: string; id: number; x0: number; y0: number; on: boolean } | null>(null)
  // A drag ends with a click on the strip it started on; that click isn't a pick.
  const quietUntil = useRef(0)

  function letGo(e: ReactPointerEvent<HTMLButtonElement>, lost: boolean) {
    const g = grip.current
    if (!g || g.id !== e.pointerId) return
    grip.current = null
    if (!g.on || !drag) return
    quietUntil.current = performance.now() + 400
    setHeld(null)
    drag.drop(g.w, lost ? null : cellAt(e.clientX, e.clientY))
  }
  const hands = (w: string): Hands | undefined => drag && {
    onPointerDown: e => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      grip.current = { w, id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false }
    },
    onPointerMove: e => {
      const g = grip.current
      if (!g || g.id !== e.pointerId) return
      if (!g.on) {
        const dx = e.clientX - g.x0, dy = e.clientY - g.y0
        if (!(e.pointerType === 'mouse' ? Math.hypot(dx, dy) > 6 : dy < -10 && -dy > Math.abs(dx))) return
        g.on = true
        try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* the pointer is gone */ }
        x.jump(e.clientX); y.jump(e.clientY); lieNow.current = 'a'; setLie('a'); setHeld(g.w); drag.start(g.w)
      }
      x.set(e.clientX); y.set(e.clientY)
      const next = drag.lie(g.w, cellAt(e.clientX, e.clientY))
      if (next !== lieNow.current) { lieNow.current = next; setLie(next); drag.turn?.() }
    },
    onPointerUp: e => letGo(e, false),
    onPointerCancel: e => letGo(e, true),
  }
  const tap = (w: string) => onPick && (() => { if (performance.now() < quietUntil.current) return; onPick(w) })

  const cards = (
    <AnimatePresence initial={false} mode="popLayout">
      {words.map(w => <TypeStrip key={w} w={w} on={card === w && held !== w} ghost={held === w} onTap={tap(w)} aim={aim?.(w)} hands={hands(w)} />)}
    </AnimatePresence>
  )
  const hand = held && typeof document !== 'undefined' ? createPortal(<HeldStrip w={held} x={x} y={y} lie={lie} />, document.body) : null
  if (wrap) return <div className="flex min-h-[70px] flex-wrap justify-center gap-2 pt-2">{cards}{hand}</div>
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 pt-1">
      <div className="mx-auto flex w-max gap-2">{cards}</div>
      {hand}
    </div>
  )
}

/** Pi and the bar: how many words are in. */
export function Progress({ got, total, pi, size = 52, extra }: { got: number; total: number; pi: { mood: Parameters<typeof Mascot>[0]['mood']; play?: number; rest?: Parameters<typeof Mascot>[0]['rest'] }; size?: number; extra?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-sm items-center gap-3">
      <div className="-my-2 shrink-0"><Mascot mood={pi.mood} play={pi.play} rest={pi.rest} size={size} /></div>
      <div className="flex-1">
        <div className="flex justify-between font-display text-sm font-bold"><span>{got} of {total} words in</span><span className="text-muted">{extra}</span></div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-soft">
          <motion.div className="h-full rounded-full bg-mint" initial={false} animate={{ width: `${(got / total) * 100}%` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} />
        </div>
      </div>
    </div>
  )
}
