import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { forwardRef, useEffect, useState, type Ref } from 'react'
import { Card, PALETTE } from './ui'
import { Burst } from './Celebrate'
import { Icon } from './icons'
import { SKY_BANDS, skyDepth, type Board, type LegResult, type Network, type PairTone } from '../lib/ladder'
import { useTheme } from '../lib/theme'

/**
 * Ladder's pieces, shared by the page and its How to play: the letter tiles,
 * a word as a row of tiles, the on-screen keyboard, the par pips, the
 * after-solve word network and the relay tower's gauge and floors.
 */

export type TileState = 'plain' | 'match' | 'sel' | 'ghost' | 'draft' | 'lit' | 'hint'

const TILE: Record<TileState, [string, string, string]> = {
  plain: ['var(--color-card)', 'var(--color-side)', 'var(--color-ink)'],
  match: [PALETTE.mint[0], PALETTE.mint[1], PALETTE.mint[2]],
  sel: [PALETTE.violet[0], PALETTE.violet[1], PALETTE.violet[2]],
  // A see-through card, so the goal stays readable over the sky behind the ladder.
  ghost: ['color-mix(in oklab, var(--color-card) 72%, transparent)', 'transparent', 'var(--color-lilac-d)'],
  draft: ['var(--color-soft)', 'var(--color-side)', 'var(--color-ink)'],
  lit: [PALETTE.sun[0], PALETTE.sun[1], PALETTE.sun[2]],
  hint: ['var(--color-card)', PALETTE.sun[1], 'var(--color-ink)'],
}

/**
 * One letter tile. A new letter turns over like a split-flap board (well
 * under 0.2 s); a picked tile lifts; a letter that matches the goal pops mint.
 * With reduced motion the letter and colour just change.
 */
export const LetterTile = forwardRef<HTMLElement, { ch: string; size: number; state: TileState; onClick?: () => void; label?: string }>(
  function LetterTile({ ch, size, state, onClick, label }, ref) {
    const [face, side, text] = TILE[state]
    const lifted = state === 'sel'
    const common = {
      animate: { y: lifted ? -5 : 0, scale: state === 'match' || state === 'lit' ? [1.12, 1] : 1 },
      transition: { type: 'spring' as const, stiffness: 700, damping: 30 },
      className: `relative grid shrink-0 place-items-center rounded-2xl font-display font-bold uppercase [perspective:300px] ${state === 'hint' ? 'outline-4 outline-offset-2 outline-sun' : ''}`,
      style: {
        width: size, height: Math.round(size * 1.1), fontSize: size * 0.52, background: face, color: text,
        boxShadow: state === 'ghost' ? 'none' : `0 ${lifted ? 9 : 4}px 0 ${side}`,
        border: state === 'ghost' ? '3px dashed var(--color-lilac-d)' : state === 'plain' || state === 'draft' || state === 'hint' ? '2px solid var(--color-line)' : undefined,
      },
    }
    const face2 = (
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={ch} initial={{ rotateX: -90, opacity: 0.4 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ rotateX: 90, opacity: 0 }}
          transition={{ duration: 0.08, ease: 'easeOut' }} className="block">{ch || ' '}</motion.span>
      </AnimatePresence>
    )
    return onClick
      ? <motion.button ref={ref as Ref<HTMLButtonElement>} type="button" onClick={onClick} aria-label={label} aria-pressed={lifted} {...common}>{face2}</motion.button>
      : <motion.div ref={ref as Ref<HTMLDivElement>} aria-hidden={label ? undefined : true} {...common}>{face2}</motion.div>
  })

/**
 * A word as a row of tiles. Letters that already match `aim` are mint. `shake`
 * (a counter) shakes the row once, for a step that isn't allowed.
 */
export function WordRow({ word, aim, size, state, sel, hintAt, echo, onTile, shake, tileRef, label }: {
  word: string; aim?: string; size: number; state?: TileState; sel?: number | null; hintAt?: number | null
  /** One tile that answers a letter just matched below it: it pops mint for a moment, whatever the row's state. */
  echo?: number | null
  onTile?: (i: number) => void; shake?: number; tileRef?: (i: number) => (el: HTMLElement | null) => void; label?: string
}) {
  const len = aim?.length ?? word.length
  return (
    <motion.div key={shake} animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.32 }}
      className="flex justify-center gap-1.5" role={label ? 'group' : undefined} aria-label={label}>
      {Array.from({ length: len }, (_, i) => {
        const ch = word[i] ?? ''
        const s: TileState = echo === i ? 'match' : state ?? (sel === i ? 'sel' : aim && ch === aim[i] ? 'match' : hintAt === i ? 'hint' : 'plain')
        return <LetterTile key={i} ref={tileRef?.(i)} ch={ch} size={size} state={s}
          onClick={onTile ? () => onTile(i) : undefined} label={onTile ? `Letter ${i + 1}: ${ch.toUpperCase()}` : undefined} />
      })}
    </motion.div>
  )
}

export const KEY_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'] as const

/** The on-screen keyboard: QWERTY rows of chunky keys. `dim` shows it can't be used yet (tap mode with no tile picked). */
export function Keys({ onKey, onBack, dim, disabled, keyRef, compact, short }: {
  onKey: (k: string) => void; onBack?: () => void; dim?: boolean; disabled?: boolean
  keyRef?: (k: string) => (el: HTMLElement | null) => void; compact?: boolean; short?: boolean
}) {
  const h = compact ? 'h-8 text-sm rounded-lg' : short ? 'h-10 text-lg rounded-xl' : 'h-11 text-lg rounded-xl'
  return (
    <div className={`grid gap-1.5 transition-opacity ${dim ? 'opacity-45' : ''}`} role="group" aria-label="Letters">
      {KEY_ROWS.map((r, ri) => (
        <div key={r} className="flex justify-center gap-1">
          {[...r].map(k => (
            <motion.button key={k} ref={keyRef?.(k)} type="button" disabled={disabled} onClick={() => onKey(k)} aria-label={k.toUpperCase()}
              whileTap={{ y: 3, boxShadow: '0 1px 0 var(--color-side)' }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
              className={`${h} w-[8.6%] min-w-0 bg-card font-display font-bold uppercase text-ink shadow-[0_4px_0_var(--color-side)]`}>{k}</motion.button>
          ))}
          {ri === 2 && onBack && (
            <motion.button type="button" disabled={disabled} onClick={onBack} whileTap={{ y: 3 }} aria-label="Delete letter"
              className={`${h} w-[15%] bg-lilac font-display font-bold text-deep shadow-[0_4px_0_#9a85e6]`}>⌫</motion.button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Steps against par: one pip per par step, filled sun as you climb; the first step past par adds one lilac pip, calm rather than alarming (the number counts the rest, so the bar never wraps). */
export function ParPips({ steps, par }: { steps: number; par: number }) {
  const n = Math.max(par, Math.min(steps, par + 1))
  return (
    <div className="flex items-center gap-2">
      <span className="num whitespace-nowrap text-sm font-extrabold text-muted">Steps <b className="font-display text-lg text-ink">{steps}</b> · par <b className="font-display text-lg text-ink">{par}</b></span>
      <div className={`flex ${n > 6 ? 'gap-0.5' : 'gap-1'}`} aria-hidden>
        {Array.from({ length: n }, (_, i) => (
          <motion.span key={i} initial={false} animate={{ scale: i === steps - 1 ? [1.5, 1] : 1, backgroundColor: i < steps ? (i < par ? '#ffc83d' : '#c9b8ff') : 'rgba(0,0,0,0)' }}
            className={`rounded-full border-2 ${n > 6 ? 'size-2.5' : 'size-3'}`} style={{ borderColor: i < par ? '#d99a00' : '#9a85e6' }} />
        ))}
      </div>
    </div>
  )
}

/**
 * The after-solve picture: every shortest ladder found (mint) with yours drawn
 * over it (violet), each word in the row of its distance from the start, the
 * start at the bottom like the ladder you climbed.
 */
export function NetworkPic({ net, len, still }: { net: Network; len: number; still?: boolean }) {
  const nodeW = 14 * len + 18, gap = 12, rowH = 56
  const widest = Math.max(...net.rows.map(r => r.length))
  const W = Math.max(320, widest * (nodeW + gap) + gap), H = net.rows.length * rowH + 10
  const pos = new Map<string, { x: number; y: number }>()
  net.rows.forEach((r, d) => r.forEach((w, i) => pos.set(w, { x: (W * (i + 1)) / (r.length + 1), y: H - 30 - d * rowH })))
  const you = new Set(net.edges.filter(e => e.kind === 'you').flatMap(e => [e.a, e.b]))
  const t = (delay: number, duration = 0.3) => (still ? { duration: 0 } : { delay, duration })
  let k = 0
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} className="mx-auto block" role="img" aria-label="The word network: the shortest ladders, and yours">
      {net.edges.map((e, i) => {
        const p = pos.get(e.a)!, q = pos.get(e.b)!
        const par = e.kind === 'par'
        return <motion.line key={i} x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={par ? '#22c493' : '#7b61ff'} strokeWidth={par ? 4 : 6} strokeLinecap="round"
          strokeOpacity={par ? 0.55 : 1} initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={t(par ? 0.1 : 0.5 + k++ * 0.12)} />
      })}
      {[...pos].map(([w, p], i) => (
        <motion.g key={w} initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={t(i * 0.03, 0.25)} style={{ transformOrigin: `${p.x}px ${p.y}px` }}>
          <rect x={p.x - nodeW / 2} y={p.y - 14} width={nodeW} height={28} rx={10} fill={you.has(w) ? '#7b61ff' : '#22c493'} />
          <text x={p.x} y={p.y + 6} textAnchor="middle" fontFamily="Fredoka, Nunito, sans-serif" fontWeight={700} fontSize={15}
            fill={you.has(w) ? '#ffffff' : '#0b3d2e'} style={{ textTransform: 'uppercase', letterSpacing: 2 }}>{w}</text>
        </motion.g>
      ))}
    </svg>
  )
}

/** A candy colour blended between an opposite pair's two tones, `p` of the way from the start's to the goal's. */
export const pairBlend = ([a, b]: readonly [PairTone, PairTone], p: number) =>
  `color-mix(in oklab, ${PALETTE[a][0]} ${Math.round((1 - Math.min(1, Math.max(0, p))) * 100)}%, ${PALETTE[b][0]})`

function PairChip({ word, tone }: { word: string; tone: PairTone }) {
  const [face, side, text] = PALETTE[tone]
  return <span className="block rounded-xl px-3 py-1 font-display text-lg font-bold uppercase tracking-wider" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}>{word}</span>
}

/**
 * An opposite ladder's title (the Banner look): the start and the goal as two
 * candy chips with an arrow between. On a solve the arrow goes, the two words
 * slide together with a little tilt and a burst, and the line above says the
 * start became the goal. Reduced motion: the words stay put and only the line changes.
 */
export function PairBanner({ start, goal, tones, won, short }: { start: string; goal: string; tones: readonly [PairTone, PairTone]; won: boolean; short?: boolean }) {
  const reduce = useReducedMotion()
  const [a, b] = tones
  const meet = won && !reduce
  const spring = { type: 'spring' as const, stiffness: 420, damping: 18 }
  return (
    <Card className="relative mt-2 shrink-0 overflow-hidden px-3 pb-2 pt-1.5 text-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={won ? 'won' : 'play'} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
          className={short ? 'sr-only' : 'font-display text-[11px] font-bold uppercase tracking-widest text-muted'} aria-live="polite">
          {won ? `${start} became ${goal}` : 'Opposite ladder'}
        </motion.p>
      </AnimatePresence>
      <motion.div initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
        className="relative mt-0.5 flex items-center justify-center gap-3" role="img" aria-label={`From ${start} to ${goal}`}>
        <motion.div animate={{ x: meet ? 18 : 0, rotate: meet ? -4 : 0 }} transition={spring}><PairChip word={start} tone={a} /></motion.div>
        <motion.span initial={false} animate={{ opacity: won ? 0 : 1, scale: won ? 0.4 : 1, rotate: 180 }} className="text-muted"><Icon name="back" size={18} /></motion.span>
        <motion.div animate={{ x: meet ? -18 : 0, rotate: meet ? 4 : 0 }} transition={spring}><PairChip word={goal} tone={b} /></motion.div>
        {meet && <div className="pointer-events-none absolute left-1/2 top-1/2"><Burst color={PALETTE[b][0]} /></div>}
      </motion.div>
    </Card>
  )
}

/**
 * A finished rung's notes, either side of its word: how many steps were left
 * on the left, and on the right what the word cost over a shortest ladder
 * (nothing, +1 or +2), in the calm lilac of a step past par.
 */
export function RungNotes({ left, cost }: { left: number; cost: number }) {
  const reduce = useReducedMotion()
  const [face, , text] = PALETTE.lilac
  return <>
    <span className="num absolute left-[13%] top-1/2 -translate-y-1/2 text-xs font-extrabold text-muted" aria-hidden>{left}</span>
    {cost > 0 && <motion.span initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}
      className="num absolute right-[12%] top-1/2 -mt-3 rounded-full px-1.5 py-0.5 text-xs font-extrabold" style={{ background: face, color: text }} aria-hidden>+{cost}</motion.span>}
  </>
}

/** A finished leg's colours: sun at par, lilac over par (calm, like the par pips). */
const floorTone = (atPar: boolean) => (atPar ? PALETTE.sun : PALETTE.lilac)

/**
 * The relay tower's gauge (the Tower look): one dot per leg up the side of
 * the ladder, filled sun for a leg at par or lilac for one over, the leg
 * being climbed pulsing. With reduced motion it doesn't pulse.
 */
export function RelayGauge({ legs, results, leg }: { legs: readonly Board[]; results: readonly LegResult[]; leg: number }) {
  const reduce = useReducedMotion()
  return (
    <div className="absolute -right-3 bottom-2 top-2 z-10 flex w-6 flex-col-reverse justify-between rounded-full bg-soft py-2" role="img" aria-label={`Relay: leg ${leg + 1} of ${legs.length}`}>
      {legs.map((l, i) => {
        const r = results[i], now = i === leg && !r
        const [face, side] = r ? floorTone(r.steps <= l.par) : ['transparent', 'var(--color-side)']
        return (
          <motion.span key={i} className="mx-auto grid size-4 place-items-center rounded-full border-2 text-[9px] font-black text-deep"
            style={{ borderColor: side }} animate={{ backgroundColor: face, scale: now && !reduce ? [1, 1.25, 1] : 1 }}
            transition={now && !reduce ? { repeat: Infinity, duration: 1.2 } : { type: 'spring', stiffness: 500, damping: 20 }}>{i + 1}</motion.span>
        )
      })}
    </div>
  )
}

/**
 * The relay's finished legs as floors of a tower, newest on top: each leg's
 * start and goal with its steps against par. Under the start word while you
 * climb (a new floor drops in on each handoff), and as the whole tower, built
 * up floor by floor, on the end screen (`big`).
 */
export function RelayFloors({ legs, results, big }: { legs: readonly Board[]; results: readonly LegResult[]; big?: boolean }) {
  const reduce = useReducedMotion()
  const done = results.map((r, i) => ({ r, l: legs[i], i })).reverse()
  return (
    <div className={big ? 'mx-auto grid max-w-xs gap-1.5' : 'mx-[12%] grid gap-1.5'}>
      <AnimatePresence initial={!!big}>
        {done.map(({ r, l, i }) => {
          const [face, side, text] = floorTone(r.steps <= l.par)
          return (
            <motion.div key={i} initial={reduce ? false : big ? { opacity: 0, y: 30 } : { opacity: 0, scaleY: 0.3, y: -30 }} animate={{ opacity: 1, scaleY: 1, y: 0 }}
              transition={{ delay: big && !reduce ? i * 0.11 : 0, type: 'spring', stiffness: 420, damping: big ? 24 : 26 }}
              className={`flex items-center justify-between rounded-xl px-3 font-display font-bold uppercase tracking-wider ${big ? 'py-2 text-sm' : 'py-1.5 text-xs'}`}
              style={{ background: face, color: text, boxShadow: `0 ${big ? 4 : 3}px 0 ${side}`, marginInline: big ? `${i * 4}%` : undefined }}>
              <span>{big ? `${i + 1} · ` : `Floor ${i + 1} · `}{l.start} › {l.goal}</span><span className="num">{r.steps}/{l.par}</span>
            </motion.div>
          )
        })}
      </AnimatePresence>
      {big && <div className="mx-auto mt-1 h-2 w-2/3 rounded-full bg-side" />}
    </div>
  )
}


/** Where the sky was last shown, so the next board's sky carries on from it. */
let skyShown = 0

const CLOUD = 'M10 30 a10 10 0 0 1 14 -12 a13 13 0 0 1 24 -2 a10 10 0 0 1 14 12 z'

function Band({ kind, dark }: { kind: typeof SKY_BANDS[number] | 'night'; dark: boolean }) {
  const cloud = dark ? '#b9b3e6' : '#ffffff'
  const props = { viewBox: '0 0 100 100', preserveAspectRatio: 'xMidYMax slice', className: 'block h-full w-full' }
  switch (kind) {
    case 'grass': return (
      <svg {...props}>
        <path d="M0 74 Q25 62 50 70 T100 66 V100 H0 Z" fill="#8fdc7d" />
        <path d="M0 84 Q30 74 60 82 T100 80 V100 H0 Z" fill="#62c46a" />
        {[12, 30, 47, 66, 84].map((x, i) => <g key={x}><line x1={x} y1={90 - (i % 2) * 3} x2={x} y2={84 - (i % 2) * 3} stroke="#2f8a4a" strokeWidth={0.8} /><circle cx={x} cy={83 - (i % 2) * 3} r={1.6} fill={['#ff8fb1', '#ffd23f', '#ffffff'][i % 3]} /></g>)}
      </svg>
    )
    case 'roofs': return (
      <svg {...props}>
        {[[4, 70, '#ff9a8b'], [22, 62, '#ffd23f'], [40, 74, '#c9b8ff'], [58, 60, '#7fd8ff'], [76, 68, '#ff8fb1']].map(([x, y, c]) => (
          <g key={x as number}>
            <rect x={(x as number) + 9} y={(y as number) - 8} width={3} height={8} fill="#a86b5d" />
            <path d={`M${x} ${(y as number) + 6} L${(x as number) + 10} ${y} L${(x as number) + 20} ${(y as number) + 6} Z`} fill={c as string} />
            <rect x={(x as number) + 2} y={(y as number) + 6} width={16} height={40} fill={dark ? '#3a3166' : '#f3e9ff'} />
            <rect x={(x as number) + 8} y={(y as number) + 12} width={4} height={4} rx={0.8} fill="#ffd23f" opacity={0.8} />
          </g>
        ))}
      </svg>
    )
    case 'clouds': return (
      <svg {...props}>
        {[[2, 22, 0.9], [52, 46, 1.1], [18, 70, 0.8], [64, 86, 0.7]].map(([x, y, k], i) => (
          <path key={i} d={CLOUD} fill={cloud} opacity={0.9} transform={`translate(${x} ${y}) scale(${k}) translate(0 -30)`} />
        ))}
      </svg>
    )
    case 'high': return (
      <svg {...props}>
        {[[8, 30, 30], [56, 52, 34], [22, 78, 26]].map(([x, y, w], i) => <rect key={i} x={x} y={y} width={w} height={2.2} rx={1.1} fill={cloud} opacity={0.7} />)}
        {[[70, 24], [78, 30], [36, 60]].map(([x, y], i) => <path key={i} d={`M${x} ${y} q2.5 -2.5 5 0 q2.5 -2.5 5 0`} stroke={dark ? '#d9d2ff' : '#5a4f9a'} strokeWidth={0.9} fill="none" />)}
      </svg>
    )
    default: return (
      <svg {...props}>
        {Array.from({ length: kind === 'night' ? 18 : 14 }, (_, i) => {
          const x = (i * 37 + (kind === 'night' ? 11 : 5)) % 97, y = (i * 53 + (kind === 'night' ? 7 : 19)) % 93
          return <circle key={i} cx={x} cy={y} r={i % 4 === 0 ? 1.4 : 0.8} fill="#fff6c9" className={i % 3 === 0 ? 'animate-pulse' : undefined} />
        })}
        {kind === 'stars' && <path d="M80 18 a9 9 0 1 0 6 15 a7 7 0 1 1 -6 -15 z" fill="#fff1a8" />}
      </svg>
    )
  }
}

/**
 * The view behind the ladder: grass, roof tops, clouds, high sky, then stars,
 * one band for each leg of the relay. It sinks as you climb, a band for each
 * leg and a little for each rung, so the climb feels high and the page stays
 * still. It knows only the leg and the rung count, never how near the goal you are.
 * Reduced motion: it moves without gliding.
 */
export function SkyScene({ leg, steps }: { leg: number; steps: number }) {
  const reduce = useReducedMotion(), dark = useTheme() === 'dark'
  const bands = [...SKY_BANDS, 'night'] as const, n = bands.length
  const depth = skyDepth(leg, steps)
  // Each leg is a fresh board, so the sky starts where the last one left it and glides on from there.
  const [from] = useState(() => (reduce ? depth : skyShown))
  useEffect(() => { skyShown = depth }, [depth])
  const sky = dark
    ? 'linear-gradient(to top, #1d3b3a 0%, #232a55 18%, #262a5e 36%, #1d2052 55%, #120f33 75%, #0a0822 100%)'
    : 'linear-gradient(to top, #e4f8e8 0%, #dcefff 18%, #cfe5ff 36%, #a9c1f3 55%, #4b4f9e 75%, #26286a 100%)'
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden rounded-3xl ${dark ? 'opacity-70' : 'opacity-60'}`}>
      <motion.div className="absolute inset-x-0 bottom-0 flex flex-col-reverse" style={{ height: `${n * 100}%`, background: sky }}
        initial={{ y: `${(from * 100) / n}%` }} animate={{ y: `${(depth * 100) / n}%` }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 60, damping: 18 }}>
        {bands.map(b => <div key={b} className="min-h-0 flex-1"><Band kind={b} dark={dark} /></div>)}
      </motion.div>
    </div>
  )
}

/**
 * A rung that isn't a word, snapping: the plank cracks in the middle and the
 * two halves fall away, spinning. Plays once per `n` (a counter); nothing at 0.
 * Reduced motion: the halves just fade.
 */
export function SnapRung({ n, width }: { n: number; width: number }) {
  const reduce = useReducedMotion()
  if (!n) return null
  const half = (side: -1 | 1) => (
    <motion.span className="block h-3.5 rounded-md bg-side" style={{ width: width / 2 - 3, transformOrigin: side < 0 ? '100% 50%' : '0% 50%' }}
      initial={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
      animate={reduce ? { opacity: 0 } : { opacity: [1, 1, 0], x: side * 18, y: [0, -6, 90], rotate: side * 55 }}
      transition={{ duration: reduce ? 0.3 : 0.75, ease: 'easeIn' }} />
  )
  return (
    <div key={n} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-20 flex justify-center gap-1.5">
      {half(-1)}{half(1)}
    </div>
  )
}

/** Pi's flag on the goal, planted with a bounce, its cloth waving. Reduced motion: it just appears. */
export function GoalFlag({ size }: { size: number }) {
  const reduce = useReducedMotion()
  const h = Math.round(size * 1.25)
  return (
    <motion.svg aria-hidden viewBox="0 0 24 30" width={h * 0.8} height={h} className="pointer-events-none absolute -top-3 right-[3%] z-10 overflow-visible"
      style={{ transformOrigin: '20% 100%' }} initial={reduce ? false : { scaleY: 0, y: -40, opacity: 0 }} animate={{ scaleY: 1, y: 0, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 500, damping: 14 }}>
      <rect x={3} y={2} width={2.2} height={28} rx={1.1} fill="#8a5a44" />
      <motion.path d="M5.2 3 L22 8 L5.2 13 Z" fill="#ff6f91" style={{ transformOrigin: '5px 8px' }}
        animate={reduce ? undefined : { skewY: [0, -8, 4, -5, 0], scaleX: [1, 0.9, 1.05, 0.95, 1] }} transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }} />
      <circle cx={4.1} cy={2} r={1.8} fill="#ffd23f" />
    </motion.svg>
  )
}
