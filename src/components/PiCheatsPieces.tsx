import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE } from './ui'

/**
 * The pieces of Pi cheats, shared by the game and its How to play: word
 * chips, Pi's number, Pi's speech bubble and a jar.
 */

/** A word as letter tiles; `hot` marks letters in yellow (letters in the right spot). */
export function Letters({ w, hot, size = 'md' }: { w: string; hot?: boolean[]; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-6 text-sm rounded-md' : 'size-8 text-lg rounded-lg'
  return (
    <span className="inline-flex gap-1" aria-label={w}>
      {w.split('').map((c, i) => (
        <span key={i} aria-hidden className={`grid ${box} place-items-center font-display font-bold uppercase ${hot?.[i] ? 'bg-sun text-deep' : 'bg-soft text-ink'}`}>{c}</span>
      ))}
    </span>
  )
}

/** A word on the table. `out` words no longer fit Pi's answers, but can still be guessed. `id` makes it fly between the table and the jars. */
export function WordChip({ w, out, id, hot, tiny }: { w: string; out?: boolean; id?: string; hot?: boolean[]; tiny?: boolean }) {
  if (tiny) return (
    <motion.span layoutId={id} transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className="rounded-lg bg-card px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-wide text-ink shadow-[0_2px_0_var(--color-side)]">{w}</motion.span>
  )
  return (
    <motion.span layoutId={id} transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className={`relative inline-flex rounded-xl px-1.5 py-1 ${out ? 'bg-soft opacity-50' : 'bg-card shadow-[0_3px_0_var(--color-side)]'}`}>
      <Letters w={w} size="sm" hot={hot} />
      {out && <span aria-hidden className="absolute inset-x-1 top-1/2 h-0.5 -rotate-6 rounded bg-bad" />}
    </motion.span>
  )
}

/** Pi's answer: a yellow coin, mint when it names your word (all letters in place). */
export function NumChip({ f, full, big }: { f: number; full?: boolean; big?: boolean }) {
  const [face, side] = full ? PALETTE.mint : PALETTE.sun
  return (
    <motion.span initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
      className={`num grid shrink-0 place-items-center rounded-full font-display font-bold text-deep ${big ? 'size-14 text-3xl' : 'size-8 text-lg'}`}
      style={{ background: face, boxShadow: `0 ${big ? 4 : 3}px 0 ${side}` }}>{f}</motion.span>
  )
}

/** Pi's speech bubble, popping in each time it says something new. */
export function Bubble({ children }: { children: ReactNode }) {
  return (
    <motion.div key={String(children)} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      aria-live="polite" className="relative max-w-[16rem] rounded-2xl bg-card px-3.5 py-2 text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
      {children}
      <span aria-hidden className="absolute -left-1.5 top-4 size-3 rotate-45 bg-card" />
    </motion.div>
  )
}

/** The look of glass, in both themes: a clear body, a bright edge on the left, a thicker base. */
const GLASS = {
  background: 'linear-gradient(100deg, light-dark(rgba(255,255,255,.75),rgba(255,255,255,.16)) 0%, light-dark(rgba(214,232,250,.35),rgba(160,190,230,.08)) 30%, light-dark(rgba(200,222,245,.28),rgba(160,190,230,.06)) 70%, light-dark(rgba(255,255,255,.6),rgba(255,255,255,.14)) 100%)',
  borderColor: 'light-dark(rgba(112,138,176,.55), rgba(205,222,255,.38))',
  boxShadow: 'inset 5px 0 0 light-dark(rgba(255,255,255,.75),rgba(255,255,255,.14)), inset -3px 0 0 light-dark(rgba(112,138,176,.2),rgba(0,0,0,.28)), inset 0 -7px 0 light-dark(rgba(112,138,176,.24),rgba(205,222,255,.12)), 0 8px 10px -6px rgba(20,20,60,.35)',
} as const
const SHINE = 'light-dark(rgba(255,255,255,.85), rgba(255,255,255,.3))'

/** The shine on a piece of glass: a long streak and a dot, over whatever is inside. */
function Shine() {
  return <>
    <span aria-hidden className="pointer-events-none absolute bottom-4 left-[16%] top-2 w-1.5 rounded-full" style={{ background: SHINE }} />
    <span aria-hidden className="pointer-events-none absolute left-[30%] top-2.5 size-1.5 rounded-full" style={{ background: SHINE }} />
  </>
}

/**
 * A glass jar: Pi's answer on the label round its neck, the words that give
 * that answer piled up inside. Every jar of one sort is `h` tall, so the
 * fullest one looks fullest. `kept` lifts it in Pi's paw with a pink rim;
 * `tip` (-1 left, 1 right) knocks a jar Pi didn't take over on its side, and
 * `dumped` alone just fades it (reduced motion and How to play).
 */
export function Jar({ f, children, n, h = 96, kept, dumped, tip = 0, still, jarRef }: {
  f: number; children: ReactNode; n: number; h?: number; kept?: boolean; dumped?: boolean; tip?: number; still?: boolean; jarRef?: (el: HTMLDivElement | null) => void
}) {
  const rim = kept ? PALETTE.pink[0] : undefined
  return (
    <motion.div ref={jarRef} initial={still ? false : { y: 30, opacity: 0 }}
      animate={{ y: kept ? -16 : tip ? 6 : 0, x: tip * 10, rotate: tip * 82, opacity: dumped ? (tip ? 0.7 : 0.4) : 1, scale: kept ? 1.05 : 1 }}
      transition={tip ? { type: 'spring', stiffness: 170, damping: 14 } : { type: 'spring', stiffness: 420, damping: 20 }}
      style={{ transformOrigin: tip > 0 ? '90% 92%' : '10% 92%' }} className="flex w-[4.25rem] flex-col items-center sm:w-20">
      {kept && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="mb-1 whitespace-nowrap rounded-full bg-pink px-2 py-0.5 text-[10px] font-extrabold text-deep">Pi takes</motion.span>}
      <div className="relative z-10 -mb-1.5 h-2.5 w-[72%] rounded-t-md border-[3px] border-b-0" style={{ ...GLASS, boxShadow: 'none', borderColor: rim ?? GLASS.borderColor }} />
      <div className="relative flex w-full flex-col-reverse items-center gap-0.5 rounded-b-[1.4rem] rounded-t-xl border-[3px] px-0.5 pb-2 pt-8" style={{ ...GLASS, minHeight: h, borderColor: rim ?? GLASS.borderColor }}>
        <span className="num absolute left-1/2 top-0.5 z-10 -translate-x-1/2 rounded-md bg-sun px-2 font-display text-base font-bold leading-6 text-deep shadow-[0_2px_0_#d99a00]">{f}</span>
        {children}
        <Shine />
      </div>
      <div className="mt-1 text-[11px] font-extrabold text-muted">{n} {n === 1 ? 'word' : 'words'}</div>
    </motion.div>
  )
}

/** A word in a jar Pi knocked over: it slides out the open end and rolls off the table, `i` places down the pile. */
export function Roll({ children, dir, i, on }: { children: ReactNode; dir: number; i: number; on: boolean }) {
  return (
    <motion.span className="block" animate={on ? { x: dir * (46 + i * 14), y: 54 + i * 10, rotate: dir * 140, opacity: 0 } : { x: 0, y: 0, rotate: 0, opacity: 1 }}
      transition={on ? { delay: 0.18 + i * 0.05, duration: 0.55, ease: [0.4, 0, 0.9, 0.6] } : { duration: 0 }}>{children}</motion.span>
  )
}

/**
 * Pi's paw, coming round the side of the table on a long arm. `x` and `y`
 * put the paw's middle over a jar and `from` is where it comes in, off the right edge; `no` is a wag for a jar it doesn't like,
 * `grab` closes on the jar Pi takes.
 */
export function Paw({ x, y, act, from }: { x: number; y: number; act: 'hover' | 'no' | 'grab'; from: number }) {
  const ink = '#2a1f5c', body = PALETTE.pink[0], pad = '#e8628f'
  return (
    <motion.div aria-hidden className="pointer-events-none absolute left-0 top-0 z-20" initial={{ x: from, y: y - 22 }}
      animate={{ x: x - 24, y: y - 22 }} exit={{ x: from, transition: { duration: 0.3, ease: 'easeIn' } }} transition={{ type: 'spring', stiffness: 230, damping: 24 }}>
      <motion.div key={act} animate={act === 'no' ? { rotate: [0, -16, 13, -8, 0] } : act === 'grab' ? { scaleY: [1, 0.82, 0.9], y: [0, 8, 4] } : { y: [0, -4, 0] }}
        transition={act === 'hover' ? { duration: 0.9, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.42 }} style={{ transformOrigin: '50% 30%' }}>
        <span className="absolute left-[28px] top-[8px] h-[20px] w-[100vw] rounded-l-full border-y-[2.5px]" style={{ background: body, borderColor: ink }} />
        <svg width="48" height="46" viewBox="0 0 48 46" className="relative block overflow-visible">
          <ellipse cx="24" cy="18" rx="18" ry="15" fill={body} stroke={ink} strokeWidth="2.5" />
          {[[10, 32], [24, 37], [38, 32]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="6.5" fill={body} stroke={ink} strokeWidth="2.5" />)}
          <ellipse cx="24" cy="19" rx="8" ry="6" fill={pad} />
          {[[10, 33], [24, 38], [38, 33]].map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="2.6" fill={pad} />)}
        </svg>
      </motion.div>
    </motion.div>
  )
}

/** The jar coming down upside down over Pi's last word: Pi is cornered. */
export function Cover({ still }: { still?: boolean }) {
  return (
    <motion.span aria-hidden className="pointer-events-none absolute -inset-x-1.5 -bottom-1 -top-4 z-10 rounded-b-md rounded-t-[1.6rem] border-[3px]"
      style={GLASS} initial={still ? false : { y: -70, opacity: 0, scaleY: 1.1 }} animate={{ y: 0, opacity: 1, scaleY: 1 }}
      transition={{ type: 'spring', stiffness: 520, damping: 17 }}>
      <span className="absolute -top-2 left-1/2 h-2 w-4 -translate-x-1/2 rounded-t-md border-[3px] border-b-0" style={{ borderColor: GLASS.borderColor }} />
      <Shine />
    </motion.span>
  )
}

/** Over Pi while it swaps its word: two face-down words shuffled behind its back, then a halo of pure innocence. */
export function Innocent({ play }: { play: number }) {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-0">
      {[-1, 1].map(d => (
        <motion.span key={`${play}${d}`} className="absolute left-1/2 top-[46%] -z-10 h-5 w-7 rounded-md bg-card shadow-[0_2px_0_var(--color-side)]"
          initial={{ x: -14 + d * 6, opacity: 1 }} animate={{ x: [-14 + d * 6, -14 - d * 26, -14 - d * 6, -14 + d * 22, -14], opacity: [1, 1, 1, 1, 0] }}
          transition={{ duration: 0.55, ease: 'easeInOut' }} />
      ))}
      <motion.svg key={`h${play}`} viewBox="0 0 40 12" className="absolute -top-1 left-1/2 w-1/2 -translate-x-1/2"
        initial={{ opacity: 0, y: 6 }} animate={{ opacity: [0, 1, 1, 0], y: [6, 0, 0, -2] }} transition={{ delay: 0.5, duration: 1.4, times: [0, 0.2, 0.8, 1] }}>
        <ellipse cx="20" cy="6" rx="16" ry="4" fill="none" stroke={PALETTE.sun[0]} strokeWidth="3" />
      </motion.svg>
    </span>
  )
}

/** Notes floating up from Pi as it whistles. */
export function Whistle() {
  return (
    <span aria-hidden className="pointer-events-none absolute right-0 top-2">
      {['♪', '♫', '♪'].map((c, i) => (
        <motion.span key={i} className="absolute font-display text-lg font-bold text-lilac-d" initial={{ opacity: 0, x: 0, y: 0 }}
          animate={{ opacity: [0, 1, 0], x: [0, 8 + i * 6, 14 + i * 8], y: [0, -16, -34] }} transition={{ delay: i * 0.22, duration: 1, ease: 'easeOut' }}>{c}</motion.span>
      ))}
    </span>
  )
}
