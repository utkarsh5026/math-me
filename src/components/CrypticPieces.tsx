import { AnimatePresence, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE } from './ui'
import { Icon } from './icons'
import { boxes, enumeration, fodder, found, gaps, KIND_NAME, part, type Clue, type Play, type Role } from '../lib/cryptic'

/**
 * Cryptic's pieces in the Machine look: the clue as candy word tiles, the
 * machine with its three slots (MEANS, the signal's machine, LETTERS IN), the
 * answer boxes under its chute, and the letter tiles (or the hidden strip) the
 * player runs the wordplay with. Shared by the page and its How to play.
 */

/** Each part's candy tone: the meaning sun, the signal pink, the letters mint. */
export const ROLE_TONE = { m: 'sun', s: 'pink', f: 'mint' } as const
type Aim = (i: number) => ((el: HTMLElement | null) => void) | undefined
const shakeX = { x: [0, -6, 6, -4, 0] }

/** The clue's words as tiles. Found parts take their tone; glue fades once solved; `ring` draws a dotted outline (a hint). */
export function ClueTiles({ clue, play, ring = [], shake, onWord, aim, still }: {
  clue: Clue; play: Play; ring?: readonly number[]; shake?: { at: number; n: number }; onWord?: (i: number) => void; aim?: Aim; still?: boolean
}) {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {clue.words.map((w, i) => {
        const r = clue.roles[i] as Role, on = found(play, r)
        const [face, side, text] = on ? PALETTE[ROLE_TONE[r as 'm']] : PALETTE.white
        return (
          <motion.button key={`${i}-${shake?.at === i ? shake.n : 0}`} ref={aim?.(i)} type="button" onClick={() => onWord?.(i)}
            whileTap={still ? undefined : { y: 4, boxShadow: `0 1px 0 ${side}` }}
            animate={shake?.at === i && !still ? shakeX : { opacity: play.phase === 'done' && r === 'l' ? 0.4 : 1 }} transition={{ duration: 0.3 }}
            className={`rounded-2xl px-3 py-2 font-display text-xl font-bold sm:text-2xl ${ring.includes(i) ? 'outline-2 outline-dashed outline-offset-2 outline-muted' : ''}`}
            style={{ background: face, color: text, boxShadow: `0 5px 0 ${side}`, border: on ? '2px solid transparent' : '2px solid var(--color-line)' }}>{w}</motion.button>
        )
      })}
      <span className="font-display text-xl font-bold text-muted">{enumeration(clue)}</span>
    </div>
  )
}

function Slot({ label, tone, children, wide }: { label: string; tone: 'sun' | 'pink' | 'mint'; children: ReactNode; wide?: boolean }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div className={`flex min-w-0 flex-col items-center ${wide ? 'flex-[1.3]' : 'flex-1'}`}>
      <div className="mb-1 text-[11px] font-extrabold tracking-wider text-muted">{label}</div>
      <div className="grid min-h-16 w-full place-items-center gap-1 rounded-2xl border-2 border-dashed p-2 text-center" style={{ borderColor: side, background: `color-mix(in srgb, ${face} 18%, transparent)`, color: text }}>{children}</div>
    </div>
  )
}

/** A part that has dropped into its slot. */
function Chip({ r, children, still }: { r: 'm' | 's' | 'f'; children: ReactNode; still?: boolean }) {
  const [face, side, text] = PALETTE[ROLE_TONE[r]]
  return (
    <motion.div initial={still ? false : { y: -40, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      className="max-w-full break-words rounded-xl px-2 py-1 font-display text-base font-bold leading-tight" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}>{children}</motion.div>
  )
}

/** The machine: three slots that fill as the parts are found, the gear spinning while it runs, and the answer boxes under the chute. */
export function Machine({ clue, play, running, shake, onBack, still }: {
  clue: Clue; play: Play; running?: boolean; shake?: number; onBack?: () => void; still?: boolean
}) {
  const empty = <span className="font-display text-lg font-bold text-muted">?</span>
  return (
    <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-stretch gap-2">
        <Slot label="MEANS" tone="sun">{found(play, 'm') ? <Chip r="m" still={still}>{part(clue, 'm').join(' ')}</Chip> : empty}</Slot>
        <Slot label="MACHINE" tone="pink" wide>
          <motion.div animate={running && !still ? { rotate: 360 } : { rotate: 0 }} transition={running ? { duration: 0.5, ease: 'easeInOut' } : { duration: 0 }}>
            <Icon name="gear" size={22} />
          </motion.div>
          {found(play, 's') ? <Chip r="s" still={still}>{KIND_NAME[clue.kind]}</Chip> : empty}
        </Slot>
        <Slot label="LETTERS IN" tone="mint">{found(play, 'f') ? <Chip r="f" still={still}>{part(clue, 'f').join(' ')}</Chip> : empty}</Slot>
      </div>
      <div className="mx-auto my-1 h-4 w-1 rounded-full bg-line" />
      <motion.div key={shake} onClick={onBack} animate={shake && !still ? { x: [0, -8, 8, -5, 0] } : running && !still ? { y: [0, -6, 0] } : {}} transition={{ duration: 0.35 }}
        className="flex justify-center gap-1.5" aria-label="Answer">
        {boxes(clue, play).map((ch, k) => {
          const [face, side, text] = ch ? PALETTE.mint : PALETTE.white
          return (
            <div key={k} className="grid h-12 w-11 place-items-center rounded-xl font-display text-2xl font-bold"
              style={{ background: face, color: text, boxShadow: `0 4px 0 ${side}`, border: ch ? '2px solid transparent' : '2px solid var(--color-line)' }}>
              <AnimatePresence>{ch && (
                <motion.span key={ch + k} initial={still ? false : { y: -24, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 24, delay: running && !still ? k * 0.06 : 0 }}>{ch}</motion.span>
              )}</AnimatePresence>
            </div>
          )
        })}
      </motion.div>
    </div>
  )
}

/** One letter tile under the machine. */
function Letter({ ch, used, ring }: { ch: string; used?: boolean; ring?: boolean }) {
  return (
    <div className={`grid h-12 w-11 place-items-center rounded-xl font-display text-2xl font-bold transition-opacity ${used ? 'opacity-25' : ''} ${ring ? 'outline-2 outline-dashed outline-offset-2 outline-muted' : ''}`}
      style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 4px 0 ${PALETTE.mint[1]}` }}>{ch}</div>
  )
}

/**
 * The wordplay, once the three parts are found. Mix and Flip: the fodder's
 * letters as tiles to tap into the boxes. Hidden: the fodder as one strip with
 * the word gaps left in; tap where the answer starts.
 */
export function Letters({ clue, play, onTile, onStart, ring, shakeAt, aim, still }: {
  clue: Clue; play: Play; onTile?: (i: number) => void; onStart?: (i: number) => void; ring?: number | null
  shakeAt?: { at: number; n: number }; aim?: Aim; still?: boolean
}) {
  if (play.phase !== 'build') return null
  const f = fodder(clue)
  if (clue.kind === 'hide') {
    const g = gaps(clue), shaking = (i: number) => !!shakeAt && i >= shakeAt.at && i < shakeAt.at + clue.answer.length
    return (
      <div className="flex flex-wrap justify-center gap-1">
        {[...f].map((ch, i) => (
          <motion.button key={`${i}-${shaking(i) ? shakeAt!.n : 0}`} ref={aim?.(i)} type="button" onClick={() => onStart?.(i)} aria-label={`Start at ${ch}`}
            animate={shaking(i) && !still ? shakeX : {}} transition={{ duration: 0.3 }} whileTap={still ? undefined : { y: 3 }}
            className={g.includes(i) ? 'ml-3' : ''}><Letter ch={ch} ring={ring === i} /></motion.button>
        ))}
      </div>
    )
  }
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {[...f].map((ch, i) => (
        <motion.button key={i} ref={aim?.(i)} type="button" onClick={() => onTile?.(i)} disabled={play.built.includes(i)} aria-label={ch}
          whileTap={still ? undefined : { y: 3 }}><Letter ch={ch} used={play.built.includes(i)} ring={ring === i} /></motion.button>
      ))}
    </div>
  )
}
