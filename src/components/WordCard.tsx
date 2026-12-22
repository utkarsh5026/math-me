import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState, type ReactNode } from 'react'
import { PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import { KIND_NAMES, loadMeaning, type Meaning } from '../lib/defs'
import { buzz, sfx } from '../lib/sound'

/**
 * The word card (G12 in docs/hooks/shared.md): on a word game's end screen,
 * tap a word and it turns over into a card, right under its row, showing what
 * it means (src/lib/defs.ts). One card is open at a time; tapping the same
 * word or ✕ closes it. A form ("a form of LEND") can turn to its base word.
 * Missed words open too: learning one is part of the reward.
 *
 * Meanings are read-only: nothing here touches a board or a score, and the
 * card never shows during play.
 *
 * Most games use `WordShelf` (rows of chips, the card under the row it came
 * from). A game with its own layout (Trace) uses `useOpenWord`, `TapWord` and
 * `CardSlot` directly.
 */

/** Which word's card is open, with the sounds of opening and closing. */
export function useOpenWord() {
  const [open, setOpen] = useState<string | null>(null)
  const toggle = (w: string) => {
    if (open === w) { sfx.cardClose(); setOpen(null); return }
    sfx.cardOpen(); buzz(15); setOpen(w)
  }
  const close = () => { if (open !== null) { sfx.cardClose(); setOpen(null) } }
  return { open, toggle, close }
}

/** A word as a tappable candy chip, in the look of Hive's and Trace's word chips. Faded: a word the player didn't find. */
export function TapWord({ w, tone, faded, on, onTap }: { w: string; tone: Tone; faded?: boolean; on?: boolean; onTap: () => void }) {
  const [face, side, ink] = PALETTE[tone]
  return (
    <motion.button type="button" onClick={onTap} aria-pressed={on} aria-label={`${w}: what it means`}
      whileTap={{ y: 2 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      className={`rounded-lg px-1.5 py-0.5 font-display text-sm font-bold uppercase outline-offset-2 ${faded ? 'bg-soft text-lilac-d' : ''} ${on ? 'outline-2 outline-violet' : ''}`}
      style={faded ? undefined : { background: face, color: ink, boxShadow: `0 2px 0 ${side}` }}>
      {w}
    </motion.button>
  )
}

/** The card itself: the word, its kind, its meaning; for a form, a tag that turns to the base word. */
function Card({ word, tone, onClose }: { word: string; tone: Tone; onClose: () => void }) {
  const [face, side] = PALETTE[tone]
  const [m, setM] = useState<Meaning | null | undefined>(undefined)
  const [base, setBase] = useState<Meaning | null>(null)
  useEffect(() => {
    let live = true
    loadMeaning(word).then(x => { if (live) setM(x) }, () => { if (live) setM(null) })
    return () => { live = false }
  }, [word])

  const turnTo = (b: string) => {
    sfx.cardOpen()
    loadMeaning(b).then(setBase, () => setBase(null))
  }
  const shown = base ?? m
  const form = !base && m && m.base !== m.word ? m.base : null
  return (
    <div className="mt-2 rounded-2xl p-3 text-left text-deep" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="flex items-start justify-between gap-2">
        <span className="font-display text-2xl font-bold uppercase leading-none">{base ? base.word : word}</span>
        <button type="button" aria-label="Close" onClick={onClose} className="-m-1 rounded-lg p-1"><Icon name="x" size={18} /></button>
      </div>
      <div className="mt-2" aria-live="polite">
        {shown === undefined ? <p className="text-sm font-bold opacity-70">Looking it up…</p>
          : shown === null ? <p className="text-sm font-bold opacity-80">No meaning in Pi's word book yet.</p>
            : <>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Tag>{KIND_NAMES[shown.kind]}</Tag>
                  {form && <button type="button" onClick={() => turnTo(form)} className="rounded-full bg-white/60 px-2 py-0.5 text-xs font-extrabold underline decoration-2 underline-offset-2">a form of {form.toUpperCase()}</button>}
                </div>
                <p className="mt-1.5 font-semibold leading-snug">{shown.text}</p>
              </>}
        {base && <button type="button" onClick={() => { sfx.cardClose(); setBase(null) }} className="mt-2 text-xs font-extrabold underline">back to {word.toUpperCase()}</button>}
      </div>
    </div>
  )
}

const Tag = ({ children }: { children: ReactNode }) => <span className="rounded-full bg-white/60 px-2 py-0.5 text-xs font-extrabold">{children}</span>

/** Where a card turns open (or closed). Renders nothing while `word` is null. */
export function CardSlot({ word, tone, onClose }: { word: string | null; tone: Tone; onClose: () => void }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      {word && (
        <motion.div key={word} style={{ transformPerspective: 600, transformOrigin: 'top' }} className="overflow-hidden"
          initial={{ rotateX: -90, opacity: 0, height: 0 }} animate={{ rotateX: 0, opacity: 1, height: 'auto' }} exit={{ rotateX: 90, opacity: 0, height: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
          <Card word={word} tone={tone} onClose={onClose} />
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export interface ShelfRow { label?: string; words: readonly string[] }

/**
 * Rows of tappable words, each row's card opening under it. `tone` colours a
 * word's chip and card; `faded` marks words the player didn't find.
 */
export function WordShelf({ rows, tone, faded, labelWidth = 'w-12', labelAbove, note = 'Tap any word to see what it means.' }: {
  rows: readonly ShelfRow[]; tone: (w: string) => Tone; faded?: (w: string) => boolean
  /** The width of a label beside its row, or, with `labelAbove`, labels on a line of their own (long ones, like Groups' rules). */
  labelWidth?: string; labelAbove?: boolean; note?: string | null
}) {
  // A word can sit in two rows (a word square's row and column), so the open card is keyed by row too: "2:lent".
  const { open, toggle, close } = useOpenWord()
  const [row, word] = open ? [Number(open.slice(0, open.indexOf(':'))), open.slice(open.indexOf(':') + 1)] : [-1, null]
  return (
    <div>
      <div className="grid gap-2">
        {rows.map((r, i) => (
          <div key={r.label ?? i}>
            {r.label && labelAbove && <div className="mb-1 font-display text-sm font-bold text-violet-d">{r.label}</div>}
            <div className="flex flex-wrap items-center gap-1.5">
              {r.label && !labelAbove && <span className={`${labelWidth} shrink-0 font-display text-sm font-bold text-violet-d`}>{r.label}</span>}
              {r.words.map(w => <TapWord key={w} w={w} tone={tone(w)} faded={faded?.(w)} on={open === `${i}:${w}`} onTap={() => toggle(`${i}:${w}`)} />)}
            </div>
            <CardSlot word={row === i ? word : null} tone={word ? tone(word) : 'lilac'} onClose={close} />
          </div>
        ))}
      </div>
      {note && <p className="mt-2 text-xs font-bold text-muted">{note}</p>}
    </div>
  )
}
