import { useRef, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { beside, STEP, type Chain, type Setup, type Sneeze } from '../lib/achoo'

/**
 * Achoo's pieces, drawn like a comic: the cast of five with their noses, the
 * cakes, the bricks, sneezes in the air, spiky shouts, and the panels a chain
 * leaves behind. The page (src/pages/Achoo.tsx) and the How to play sheet
 * (AchooHowTo.tsx) both draw with them, so the demo looks exactly like the game.
 */

/** In sneezing order. */
export const CAST = ['pig', 'elephant', 'frog', 'bear', 'mouse'] as const
const TONES: readonly Tone[] = ['pink', 'sky', 'lime', 'orange', 'lilac']
const INK = '#2a1f5c'
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1]

/** What a creature is doing: `gasp` before its sneeze, `blow` during it, `hit` when blown back. */
export type Act = 'calm' | 'gasp' | 'blow' | 'hit' | 'happy'
/** How long a sneeze takes to fly, in ms: quick, and a little longer for each square. */
export const flight = (s: Sneeze) => 80 + s.gap * 45

/** Noses, drawn pointing up from the middle of a 100-unit square; the whole nose turns to face the way it sneezes. */
function Nose({ i }: { i: number }) {
  const t = TONES[i], w = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const }
  if (i === 0) return <g><rect x="35" y="2" width="30" height="25" rx="11" fill="#ffc0d8" {...w} /><circle cx="44" cy="13" r="3.4" fill={INK} /><circle cx="56" cy="13" r="3.4" fill={INK} /></g>
  if (i === 1) return <g><path d="M39 32V8q0-10 11-10t11 10v24z" fill={face(t)} {...w} /><path d="M41 13h18M41 22h18" stroke={INK} strokeWidth="3" /></g>
  if (i === 2) return <g><path d="M34 28Q34 2 50 2t16 26z" fill="#dcfac0" {...w} /><circle cx="45" cy="11" r="2.8" fill={INK} /><circle cx="55" cy="11" r="2.8" fill={INK} /></g>
  if (i === 3) return <g><rect x="33" y="4" width="34" height="27" rx="13" fill="#ffe0c4" {...w} /><ellipse cx="50" cy="9" rx="10" ry="7" fill={INK} /></g>
  return <g><path d="M36 30L50 0l14 30z" fill="#e8e0ff" {...w} /><circle cx="50" cy="5" r="7" fill="#ff8fb8" {...w} /><path d="M38 20L24 16M62 20l14-4" stroke={INK} strokeWidth="2.5" strokeLinecap="round" /></g>
}
function Ears({ i }: { i: number }) {
  const t = TONES[i], w = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const, fill: face(t) }
  if (i === 0) return <><path d="M22 34L18 10l22 10z" {...w} /><path d="M78 34l4-24-22 10z" {...w} /></>
  if (i === 1) return <><ellipse cx="16" cy="48" rx="15" ry="20" {...w} /><ellipse cx="84" cy="48" rx="15" ry="20" {...w} /></>
  if (i === 2) return <><circle cx="29" cy="22" r="12" {...w} /><circle cx="71" cy="22" r="12" {...w} /></>
  if (i === 3) return <><circle cx="24" cy="24" r="12" {...w} /><circle cx="76" cy="24" r="12" {...w} /></>
  return <><circle cx="20" cy="26" r="16" {...w} /><circle cx="80" cy="26" r="16" {...w} /></>
}
function Creature({ i, d, act, badge = true }: { i: number; d: number; act: Act; badge?: boolean }) {
  const t = TONES[i], [dy, dx] = STEP[d], ex = dx * 9, ey = dy * 7 + (d === 0 ? 8 : d === 2 ? -6 : -2)
  const shut = act === 'blow' || act === 'happy'
  return (
    <g>
      <ellipse cx="50" cy="90" rx="30" ry="5" fill="#000" opacity=".16" />
      <Ears i={i} />
      <circle cx="50" cy="52" r="33" fill={face(t)} stroke={INK} strokeWidth="5" />
      <motion.g initial={false} animate={{ scale: act === 'gasp' ? 1.25 : act === 'blow' ? 0.9 : 1 }} style={{ transformOrigin: '50px 52px' }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
        <g transform={`rotate(${d * 90} 50 52)`}><Nose i={i} />{badge && <path d="M38-3h24L50-15z" fill={INK} stroke="#fff" strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" />}</g>
      </motion.g>
      {[38, 62].map(x => shut
        ? <path key={x} d={act === 'happy' ? `M${x + ex - 6} ${52 + ey}q6-8 12 0` : `M${x + ex - 6} ${47 + ey}l12 ${x < 50 ? 5 : 0}M${x + ex - 6} ${53 + ey}l12 ${x < 50 ? 0 : -5}`} stroke={INK} strokeWidth="4.5" fill="none" strokeLinecap="round" />
        : <g key={x}><circle cx={x + ex} cy={50 + ey} r={act === 'hit' || act === 'gasp' ? 9 : 7.5} fill="#fff" /><circle cx={x + ex + dx * 2.5} cy={50 + ey + (act === 'gasp' ? -3 : dy * 2.5)} r="4" fill={INK} /></g>)}
      {badge && <g transform="translate(80 82)"><circle r="16" fill="#fff" stroke={INK} strokeWidth="4" /><text y="7.5" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="22" fill={INK}>{i + 1}</text></g>}
    </g>
  )
}

/** A creature on its own, for the panels and the results. */
export const Face = ({ i, act = 'calm', d = 1, badge = true, size }: { i: number; act?: Act; d?: number; badge?: boolean; size: number }) =>
  <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0 overflow-visible" aria-hidden><Creature i={i} d={d} act={act} badge={badge} /></svg>

function Cake({ wet }: { wet: boolean }) {
  const w = { stroke: INK, strokeWidth: 4, strokeLinejoin: 'round' as const }
  return (
    <motion.g initial={false} animate={wet ? { scaleY: 0.74, scaleX: 1.1 } : { scaleY: 1, scaleX: 1 }} style={{ transformOrigin: '50px 88px' }} transition={{ type: 'spring', stiffness: 420, damping: 12 }}>
      <ellipse cx="50" cy="86" rx="40" ry="8" fill="#fff" stroke={INK} strokeWidth="4" />
      <rect x="19" y="44" width="62" height="40" rx="8" fill="#ffe3ae" {...w} /><path d="M20 64h60" stroke="#ff8fb8" strokeWidth="8" />
      <path d="M17 50q0-20 15-20h36q15 0 15 20-6 10-11 0-6 12-11 0-6 10-11 0-6 12-11 0-6 10-11 0-6 10-11 0z" fill="#ff8fb8" {...w} />
      <circle cx="50" cy="22" r="10" fill="#ff6b6b" stroke={INK} strokeWidth="4" />
      {wet && <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ transformOrigin: '50px 48px' }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>
        <path d="M50 14q12 10 22 4 14 4 8 18 10 14-4 20-2 16-16 10-12 12-20 0-16 4-16-12-14-10-2-20-2-14 12-14 8-10 16-6z" fill="#b8f28c" stroke={INK} strokeWidth="4" strokeLinejoin="round" /><circle cx="40" cy="34" r="5" fill="#fff" opacity=".8" />
      </motion.g>}
    </motion.g>
  )
}

function Bricks() {
  return <g stroke={INK} strokeWidth="5" strokeLinejoin="round"><rect x="10" y="12" width="80" height="78" rx="6" fill="#ffc83d" /><path d="M10 36h80M10 64h80M50 12v24M30 36v28M70 36v28M50 64v26" fill="none" /></g>
}

const mid = (n: number, c: number) => [(c % n) * 100 + 50, Math.floor(c / n) * 100 + 50] as const
/** Where a sneeze starts and stops: just into what it hits, or off the edge of the board. */
function reach(n: number, s: Sneeze) {
  const [dy, dx] = STEP[s.dir], [x, y] = mid(n, s.from), k = s.gap + (s.at === null ? 0.5 : 0.62)
  return { x, y, dx, dy, ex: x + dx * k * 100, ey: y + dy * k * 100 }
}

/** The sneeze in flight. */
function Puff({ s, n }: { s: Sneeze; n: number }) {
  const { x, y, dx, dy, ex, ey } = reach(n, s)
  return (
    <motion.g initial={{ x: x + dx * 45, y: y + dy * 45, scale: 0.5, opacity: 1 }} animate={{ x: ex, y: ey, scale: 1.05 }} exit={{ opacity: 0, scale: 1.5 }} transition={{ duration: flight(s) / 1000, ease: 'easeOut', opacity: { duration: 0.14 } }}>
      <path transform={`rotate(${s.dir * 90})`} d="M-20 38v26M0 44v36M20 38v26" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <g stroke={INK} strokeWidth="6" fill="#e6fbd2"><circle cx="-18" cy="8" r="17" /><circle cx="18" cy="9" r="16" /><circle cx="0" cy="-10" r="22" /></g>
      <g fill="#e6fbd2"><circle cx="-14" cy="7" r="14" /><circle cx="14" cy="8" r="13" /></g>
      <circle cx="-5" cy="-14" r="5" fill="#b8f28c" /><circle cx="12" cy="4" r="4" fill="#b8f28c" />
    </motion.g>
  )
}

/** A comic shout in a spiky bubble, kept inside the page. */
function Shout({ n, x, y, text, tone: tn }: { n: number; x: number; y: number; text: string; tone: Tone }) {
  const w = text.length * 15 + 26, cx = Math.max(w * 0.8, Math.min(n * 100 - w * 0.8, x)), cy = Math.max(38, Math.min(n * 100 - 38, y))
  const pts = Array.from({ length: 24 }, (_, k) => { const a = (k * Math.PI) / 12, r = k % 2 ? 0.76 : 1.08; return `${Math.cos(a) * w * 0.74 * r},${Math.sin(a) * 42 * r}` }).join(' ')
  return (
    <motion.g initial={{ x: cx, y: cy, scale: 0.3, rotate: -14, opacity: 0 }} animate={{ x: cx, y: cy, scale: 1, rotate: -6, opacity: 1 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: 'spring', stiffness: 700, damping: 18, opacity: { duration: 0.08 } }}>
      <polygon points={pts} fill={face(tn)} stroke={INK} strokeWidth="6" strokeLinejoin="round" />
      <text y="10" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="30" fill={INK}>{text}</text>
    </motion.g>
  )
}
/** A still picture of one sneeze: its path, what it met and, looking back (`moved`), where that was blown to. */
function Beam({ s, n, moved }: { s: Sneeze; n: number; moved: boolean }) {
  const { x, y, dx, dy, ex, ey } = reach(n, s), [tx, ty] = s.at !== null ? mid(n, s.at) : [0, 0], wet = s.hit === 'cake'
  return (
    <g pointerEvents="none">
      <path d={`M${x + dx * 52} ${y + dy * 52}L${ex} ${ey}`} stroke={INK} strokeWidth="9" strokeDasharray="2 17" strokeLinecap="round" opacity=".75" />
      {s.at !== null && <rect x={tx - 46} y={ty - 46} width="92" height="92" rx="18" fill="none" stroke={wet ? '#ff6b6b' : INK} strokeWidth="6" strokeDasharray={wet ? undefined : '12 9'} opacity={wet ? 1 : 0.6} />}
      {moved && s.to !== null && s.to !== s.at && <g transform={`translate(${tx + dx * 74} ${ty + dy * 74}) rotate(${s.dir * 90})`}><path d="M0-22L20 4H8v18H-8V4h-12z" fill="#ffc83d" stroke={INK} strokeWidth="5" strokeLinejoin="round" /></g>}
    </g>
  )
}

/** One moment of a chain: sneeze `k` is being drawn in, is in the air, or has landed. */
export type Beat = { k: number; stage: 'gasp' | 'blow' | 'land' }

/**
 * The board. `pos` is where everybody stands now and `spots` the directions
 * the picked creature can be nudged. With `chain` and `beat` it plays that
 * moment; `beam` draws one sneeze as a still picture instead.
 */
export function AchooBoard({ b, pos, sel = null, spots = [], chain, beat, happy = false, beam, looking = false, ring = [], arrow, reduce, width = 370, label, onTap, onSwipe, children }: {
  b: Setup; pos: readonly number[]; sel?: number | null; spots?: readonly number[]
  chain?: Chain | null; beat?: Beat | null; happy?: boolean; beam?: Sneeze | null; looking?: boolean
  /** Hint 2's creatures, and hint 3's nudge. */
  ring?: readonly number[]; arrow?: { who: number; dir: number } | null
  reduce: boolean; width?: number; label?: string
  onTap?: (cell: number) => void; onSwipe?: (cell: number, dir: number) => void; children?: ReactNode
}) {
  const n = b.n, now = chain && beat ? chain.sneezes[beat.k] : null
  const wet = new Set(chain && beat ? chain.sneezes.filter(s => s.hit === 'cake' && (s.who < beat.k || (s.who === beat.k && beat.stage === 'land'))).map(s => s.at) : [])
  const down = useRef<{ x: number; y: number; c: number } | null>(null)
  const cellAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect(), k = (v: number) => Math.max(0, Math.min(n - 1, Math.floor(v * n)))
    return k((e.clientY - r.top) / r.height) * n + k((e.clientX - r.left) / r.width)
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = down.current; down.current = null
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.hypot(dx, dy) > 18) onSwipe?.(d.c, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0)
    else onTap?.(cellAt(e))
  }
  const acting = (i: number): Act => {
    if (happy) return 'happy'
    if (!now || !beat) return 'calm'
    if (now.who === i) return beat.stage === 'land' ? 'calm' : beat.stage
    return beat.stage === 'land' && now.target === i ? 'hit' : 'calm'
  }
  const say = !now || !beat || happy ? null
    : beat.stage === 'blow' ? { text: 'ACHOO!', c: now.from, tone: TONES[now.who] }
      : beat.stage === 'land' && now.at !== null ? { text: now.hit === 'cake' ? 'SPLAT!' : now.to !== null && now.to !== now.at ? 'WHOOSH!' : 'BONK!', c: now.at, tone: (now.hit === 'cake' ? 'coral' : 'sun') as Tone } : null
  return (
    <motion.div className="relative mx-auto w-full rounded-3xl p-2.5" style={{ maxWidth: width, background: INK, boxShadow: '0 6px 0 #120b33' }}
      animate={beat?.stage === 'land' && now?.hit === 'cake' && !reduce ? { x: [0, -6, 5, -3, 0] } : { x: 0 }} transition={{ duration: 0.25 }}>
      <div className="relative aspect-square w-full touch-none select-none" role="group" aria-label={label}
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY, c: cellAt(e) } }} onPointerUp={onUp} onPointerCancel={() => { down.current = null }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <rect width={n * 100} height={n * 100} rx="22" fill="#fff" />
          {Array.from({ length: n * n }, (_, i) => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={(i % n) * 100} y={Math.floor(i / n) * 100} width="100" height="100" rx={i === n - 1 || i === n * n - n ? 22 : 0} fill="#e9f8ff" /> : null)}
          {sel !== null && spots.map(d => { const [x, y] = mid(n, beside(n, pos[sel], d)!); return <motion.g key={d} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><rect x={x - 42} y={y - 42} width="84" height="84" rx="20" fill={face(TONES[sel])} opacity=".45" /><path transform={`translate(${x} ${y}) rotate(${d * 90})`} d="M0-17L17 5H6v12H-6V5h-11z" fill={INK} /></motion.g> })}
          {b.blocks.map(c => <g key={c} transform={`translate(${(c % n) * 100} ${Math.floor(c / n) * 100})`}><Bricks /></g>)}
          {b.cakes.map(c => <g key={c} transform={`translate(${(c % n) * 100 + 6} ${Math.floor(c / n) * 100 + 6}) scale(.88)`}><Cake wet={wet.has(c)} /></g>)}
          {pos.map((c, i) => {
            const act = acting(i), [dy, dx] = STEP[b.dir[i]], kick = act === 'blow' ? -9 : act === 'gasp' ? -4 : 0
            return (
              <motion.g key={i} initial={false} animate={{ x: (c % n) * 100, y: Math.floor(c / n) * 100 }} transition={{ type: 'spring', stiffness: 420, damping: act === 'hit' ? 17 : 28 }}>
                {sel === i && <circle cx="50" cy="52" r="47" fill="none" stroke={INK} strokeWidth="6" />}
                {ring.includes(i) && sel !== i && <circle cx="50" cy="52" r="46" fill="none" stroke="#d99a00" strokeWidth="6" strokeDasharray="14 9" />}
                <motion.g initial={false} animate={{ x: dx * kick, y: dy * kick, scale: act === 'gasp' ? 1.13 : act === 'happy' ? 1.05 : 1, rotate: act === 'hit' && !reduce ? [0, -16, 12, -6, 0] : 0 }} style={{ transformOrigin: '50px 60px' }} transition={act === 'hit' ? { duration: 0.32 } : { type: 'spring', stiffness: 600, damping: 16 }}>
                  <g transform="translate(5 5) scale(.9)"><Creature i={i} d={b.dir[i]} act={act} /></g>
                </motion.g>
              </motion.g>
            )
          })}
          {beam && <Beam s={beam} n={n} moved={looking} />}
          {arrow && (() => { const [x, y] = mid(n, beside(n, pos[arrow.who], arrow.dir)!); return <g transform={`translate(${x} ${y}) rotate(${arrow.dir * 90})`}><motion.path initial={{ scale: 0 }} animate={{ scale: 1 }} d="M0-34L32 6H13v28H-13V6h-19z" fill="#22c493" stroke={INK} strokeWidth="6" strokeLinejoin="round" /></g> })()}
          <AnimatePresence>{now && beat?.stage === 'blow' && <Puff key={beat.k} s={now} n={n} />}</AnimatePresence>
          <AnimatePresence>{say && <Shout key={`${beat!.k}${beat!.stage}`} n={n} x={mid(n, say.c)[0]} y={mid(n, say.c)[1] - 66} text={say.text} tone={say.tone} />}</AnimatePresence>
        </svg>
        {children}
      </div>
    </motion.div>
  )
}

/** Where everybody stood just after sneeze k, as coloured dots: small enough to read at a glance. */
function Mini({ b, chain, k }: { b: Setup; chain: Chain; k: number }) {
  const n = b.n, s = chain.sneezes[k], p = reach(n, s)
  return (
    <motion.svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="block h-full w-full" initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }} aria-hidden>
      {b.blocks.map(c => <rect key={c} x={(c % n) * 100 + 8} y={Math.floor(c / n) * 100 + 8} width="84" height="84" rx="10" fill="#d8d0f0" />)}
      {b.cakes.map(c => <rect key={c} x={(c % n) * 100 + 16} y={Math.floor(c / n) * 100 + 16} width="68" height="68" rx="14" fill={s.at === c ? '#ff6b6b' : '#ffd0e2'} />)}
      <path d={`M${p.x} ${p.y}L${p.ex} ${p.ey}`} stroke="#7cc24a" strokeWidth="34" strokeLinecap="round" />
      {chain.at[k + 1].map((c, i) => <circle key={i} cx={mid(n, c)[0]} cy={mid(n, c)[1]} r={i === s.who ? 48 : 38} fill={face(TONES[i])} stroke={i === s.who || i === s.target ? INK : side(TONES[i])} strokeWidth="14" />)}
    </motion.svg>
  )
}

/**
 * One panel per sneeze: who is next while you plan, then what happened. The
 * first `drawn` are filled in. With `onPick` a filled panel can be tapped to
 * look at that moment on the board. `old` marks a chain from before the last
 * nudge.
 */
export function Panels({ b, chain, drawn, open = null, old = false, onPick }: { b: Setup; chain: Chain | null; drawn: number; open?: number | null; old?: boolean; onPick?: (k: number) => void }) {
  return (
    <div className="grid gap-2 transition-opacity" style={{ gridTemplateColumns: `repeat(${b.pos.length}, minmax(0, 4.75rem))`, justifyContent: 'center', opacity: old ? 0.55 : 1 }}>
      {b.pos.map((_, k) => {
        const full = chain !== null && k < drawn, bad = full && chain.sneezes[k].hit === 'cake'
        return (
          <motion.button key={k} type="button" disabled={!full || !onPick} aria-label={full ? `Look back at sneeze ${k + 1}${bad ? ', a cake got wet' : ''}` : `Sneeze ${k + 1}: the ${CAST[k]}`} aria-pressed={full ? open === k : undefined} onClick={() => onPick?.(k)} whileTap={{ scale: 0.94 }}
            className="relative aspect-square overflow-hidden rounded-lg border-[3px]" style={{ borderColor: bad ? '#ff6b6b' : INK, background: full ? '#fff' : 'var(--color-soft)', boxShadow: open === k ? '0 0 0 3px #ffc83d' : `0 3px 0 ${INK}` }}>
            {full ? <Mini b={b} chain={chain} k={k} /> : <span className="grid h-full place-items-center"><Face i={k} d={b.dir[k]} size={38} badge={false} /></span>}
            <b className="num absolute left-0 top-0 rounded-br-md px-1 text-[11px] leading-4 text-white" style={{ background: bad ? '#d64545' : INK }}>{k + 1}</b>
          </motion.button>
        )
      })}
    </div>
  )
}
