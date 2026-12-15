import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Mascot from './Mascot'
import { PALETTE, type Tone } from './ui'
import { lettersOn, type Board, type Placed } from '../lib/fillin'

/**
 * Fill-in's pieces, the "Cards" design: a crossword grid with invisible black
 * squares and white tiles, and a hand of candy word cards coloured by length.
 * Placed words keep their card's colour on the grid; where two cross, the
 * square is split between both colours. Shared by the game and its How to play.
 */

/** Candy colour per word length, so a length reads at a glance on the cards and the grid. */
const LEN_TONE: Record<number, Tone> = { 3: 'sky', 4: 'mint', 5: 'pink', 6: 'sun', 7: 'lilac', 8: 'orange' }
export const toneOf = (n: number): Tone => LEN_TONE[n] ?? 'lime'

/**
 * A square size that fits the grid on the screen: `cols` across (at most 448px
 * wide) and `rows` down, leaving room for Pi, the cards and the buttons, so a
 * tall grid on a small phone never pushes the cards off the screen.
 */
export function useCellSize(cols: number, rows: number, max = 44) {
  const [[w, h], setWH] = useState(() => (typeof window === 'undefined' ? [390, 844] : [window.innerWidth, window.innerHeight]))
  useEffect(() => { const on = () => setWH([window.innerWidth, window.innerHeight]); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  const across = Math.floor((Math.min(w, 448) - 40 - (cols - 1) * 3) / cols)
  const down = Math.floor((h - ROOM - (rows - 1) * 3) / rows)
  return Math.max(24, Math.min(max, across, down))
}
/** Height kept for everything on screen but the grid: Pi's bar, the message, the cards, the buttons and the gaps between them. */
const ROOM = 330

export type Clash = { cells: number[]; n: number } | null
export type Landed = { id: number; n: number } | null

/**
 * The grid. `glow` gaps pulse in sun (where the held card fits, or the gap a
 * hint names); `clash` squares shake red; the `landed` gap's letters drop in
 * one after another. `aimGap` lets the How to play point its hand at a gap.
 */
export function Grid({ board, placed, glow, clash, landed, size, still, onCell, aimGap, label }: {
  board: Board; placed: Placed; glow: ReadonlySet<number>; clash: Clash; landed: Landed; size: number; still?: boolean
  onCell?: (i: number) => void; aimGap?: (id: number) => ((el: HTMLElement | null) => void) | undefined; label?: string
}) {
  const letters = lettersOn(board, placed)
  const glowCells = new Set([...glow].flatMap(id => board.slots[id].cells))
  const bad = new Set(clash?.cells ?? [])
  const landedCells = landed ? board.slots[landed.id].cells : []
  // The middle square of each gap, for the How to play's hand.
  const aims = new Map(aimGap ? board.slots.map(s => [s.cells[Math.floor(s.cells.length / 2)], aimGap(s.id)]) : [])
  const tonesAt = (i: number) => board.slots.filter(s => placed[s.id] && s.cells.includes(i)).map(s => toneOf(s.cells.length))
  return (
    <div role="group" aria-label={label ?? 'The grid'} className="mx-auto grid w-max gap-[3px] pb-1" style={{ gridTemplateColumns: `repeat(${board.w}, ${size}px)` }}>
      {board.rows.flatMap((row, r) => [...row].map((ch, c) => {
        const i = r * board.w + c
        if (ch === '.') return <div key={i} style={{ width: size, height: size }} aria-hidden />
        const letter = letters.get(i)
        const k = landedCells.indexOf(i)
        const fresh = !still && k >= 0
        const tones = tonesAt(i)
        const bg = tones.length === 2 && tones[0] !== tones[1] ? `linear-gradient(135deg, ${PALETTE[tones[0]][0]} 50%, ${PALETTE[tones[1]][0]} 50%)`
          : tones.length ? PALETTE[tones[0]][0] : undefined
        const shaking = bad.has(i), glowing = !bg && glowCells.has(i)
        return (
          <motion.button key={i} type="button" ref={aims.get(i)} tabIndex={onCell ? 0 : -1} onClick={() => onCell?.(i)}
            aria-label={`Row ${r + 1}, column ${c + 1}${letter ? `, ${letter}` : ', empty'}${glowing ? ', fits' : ''}`}
            animate={still ? undefined : shaking ? { x: [0, -5, 5, -3, 3, 0] } : glowing ? { scale: [1, 1.07, 1] } : { x: 0, scale: 1 }}
            transition={shaking ? { duration: 0.32 } : glowing ? { duration: 0.9, repeat: Infinity } : { duration: 0.12 }}
            style={{ width: size, height: size, background: shaking ? undefined : bg, fontSize: size * 0.56, boxShadow: `0 3px 0 ${tones.length && !shaking ? PALETTE[tones[0]][1] : 'var(--color-side)'}` }}
            className={`relative grid place-items-center rounded-md font-display font-bold uppercase leading-none outline-offset-2
              ${shaking ? 'bg-coral-l text-bad' : bg ? 'text-deep' : glowing ? 'bg-sun/60 text-deep ring-2 ring-sun-d ring-inset' : 'bg-card text-ink ring-2 ring-side ring-inset'}`}>
            {letter && (
              <motion.span key={`${letter}${fresh ? landed!.n : ''}`}
                initial={fresh ? { y: -size * 0.6, opacity: 0, scale: 1.3 } : false}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 600, damping: 22, delay: fresh ? k * 0.045 : 0 }}>{letter}</motion.span>
            )}
          </motion.button>
        )
      }))}
    </div>
  )
}

/** One word card: its length on top, the word below, in its length's colour. Lifts when held. */
function WordCard({ w, on, onTap, aim }: { w: string; on: boolean; onTap?: () => void; aim?: (el: HTMLElement | null) => void }) {
  const t = toneOf(w.length)
  return (
    <motion.button ref={aim} type="button" layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: on ? -8 : 0 }} exit={{ opacity: 0, y: -30, scale: 0.8 }}
      whileTap={{ scale: 0.92 }} onClick={onTap} tabIndex={onTap ? 0 : -1} aria-pressed={on} aria-label={`${w}, ${w.length} letters`}
      className="flex shrink-0 flex-col items-center rounded-2xl px-3 pb-2 pt-1.5"
      style={{ background: PALETTE[t][0], color: PALETTE[t][2], boxShadow: `0 ${on ? 8 : 4}px 0 ${PALETTE[t][1]}`, outline: on ? `3px solid ${PALETTE.violet[0]}` : undefined }}>
      <span className="text-[11px] font-bold opacity-70">{w.length}</span>
      <span className="font-display text-lg font-bold uppercase tracking-wide">{w}</span>
    </motion.button>
  )
}

/**
 * The hand of cards still to place. `wrap` lays them in rows (the How to play);
 * otherwise they scroll sideways in one row, so the grid keeps its room on a phone.
 */
export function CardStrip({ words, card, onPick, aim, wrap }: {
  words: readonly string[]; card: string | null; onPick?: (w: string) => void; aim?: (w: string) => ((el: HTMLElement | null) => void) | undefined; wrap?: boolean
}) {
  const cards = (
    <AnimatePresence initial={false} mode="popLayout">
      {words.map(w => <WordCard key={w} w={w} on={card === w} onTap={onPick && (() => onPick(w))} aim={aim?.(w)} />)}
    </AnimatePresence>
  )
  if (wrap) return <div className="flex min-h-[70px] flex-wrap justify-center gap-2 pt-2">{cards}</div>
  return (
    <div className="-mx-4 overflow-x-auto px-4 pb-2 pt-2">
      <div className="mx-auto flex w-max gap-2">{cards}</div>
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
