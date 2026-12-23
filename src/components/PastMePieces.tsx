import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import Mascot from './Mascot'
import { type Replay, type Room } from '../lib/pastme'

/**
 * Past Me's pieces, in the Film look: a film set with prop crates, pads and
 * sliding doors, Pi holding a numbered clapperboard for each take, and the
 * editing table: one strip of film per self under a shared playhead. Shared by
 * the game and its How to play.
 */

/** Selves and doors never share a colour, and every door also has its own shape. */
export const SELF: readonly Tone[] = ['mint', 'sun', 'orange']
export const GATE: readonly Tone[] = ['pink', 'sky', 'violet']
export const SHAPE = ['circle', 'triangle', 'square'] as const
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1], text = (t: Tone) => PALETTE[t][2]
/** The colour of each round of "everywhere you could stand". */
const ROUND = ['#22c493', '#6fd3ff', '#ffc83d', '#ff8fb8']

/** Each gate's own shape, centred on 0,0 and about 20 units across. */
function Mark({ i, s = 1 }: { i: number; s?: number }) {
  const fill = text(GATE[i])
  return <g transform={`scale(${s})`}>{i === 0 ? <circle r="10" fill={fill} /> : i === 1 ? <path d="M0-12L12 9H-12z" fill={fill} stroke={fill} strokeWidth="2" strokeLinejoin="round" /> : <rect x="-9.5" y="-9.5" width="19" height="19" rx="3" fill={fill} />}</g>
}

/** Pi with its take number on a clapperboard. Earlier takes are in sepia. */
export function Actor({ i, live, mood, still }: { i: number; live: boolean; mood: 'idle' | 'focus' | 'party'; still?: boolean }) {
  return (
    <div className="relative h-full w-full" style={{ filter: live ? undefined : 'sepia(.55) saturate(.75)' }}>
      <Mascot mood={mood} loop={!still} size={200} className="h-full w-full" />
      <svg viewBox="0 0 44 36" className="absolute -bottom-[4%] left-[27%] w-[46%]" aria-hidden>
        <rect x="2" y="11" width="40" height="23" rx="4" fill={face(SELF[i])} stroke="#2a1f5c" strokeWidth="3" />
        <path d="M2 11L41 3v8z" fill="#fff" stroke="#2a1f5c" strokeWidth="3" strokeLinejoin="round" /><path d="M13 10l5-5M26 8l5-5" stroke="#2a1f5c" strokeWidth="3" />
        <text x="22" y="29" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="18" fill="#2a1f5c">{i + 1}</text>
      </svg>
    </div>
  )
}

const Crate = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="5" y="12" width="90" height="84" rx="10" fill="#9b5a2a" /><rect x="5" y="4" width="90" height="82" rx="10" fill="#d98f4e" />
    <path d="M20 18L80 72M80 18L20 72" stroke="#b86f33" strokeWidth="9" strokeLinecap="round" /><rect x="11" y="10" width="78" height="70" rx="6" fill="none" stroke="#b86f33" strokeWidth="6" />
  </g>
)

export interface SetProps {
  room: Room
  /** Where each self on set stands; the last one is you. */
  now: readonly number[]
  /** Which doors are open. */
  open: readonly boolean[]
  /** Somebody is out. */
  out?: boolean
  /** Rounds of cells to colour (the "Can't be done" reveal, or hint 2's first round), and gates to ring in red. */
  rounds?: readonly (readonly number[])[]
  stuck?: readonly number[]
  /** Pads to ring in gold (hint 2). */
  ring?: readonly number[]
  /** The best next cell (hint 3); your own cell means wait. */
  arrow?: number | null
  /** The door that was just tried while shut; a new id rattles it again. */
  rattle?: { cell: number; id: number } | null
  rewinding?: boolean
  hideSelves?: boolean
  burst?: boolean
  reduce: boolean
  label?: string
  width?: number
  /** A tap on a cell, or a swipe (0 up, 1 right, 2 down, 3 left). */
  onTap?: (cell: number) => void
  onSwipe?: (dir: number) => void
  children?: ReactNode
}

/** The film set. The SVG uses 100 units per cell; the actors are HTML, one cell big, moved by whole cells. */
export function FilmSet({ room: r, now, open, out = false, rounds = [], stuck = [], ring = [], arrow = null, rattle = null, rewinding, hideSelves, burst, reduce, label, width, onTap, onSwipe, children }: SetProps) {
  const n = r.n, cells = Array.from({ length: n * n }, (_, i) => i), you = now[now.length - 1]
  const xy = (c: number) => [(c % n) * 100, Math.floor(c / n) * 100] as const
  const box: CSSProperties = { width: `${100 / n}%`, height: `${100 / n}%` }
  const [ex, ey] = xy(r.exit)
  const down = useRef<{ x: number; y: number } | null>(null)
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = down.current
    down.current = null
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.hypot(dx, dy) > 24) { onSwipe?.(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); return }
    const b = e.currentTarget.getBoundingClientRect(), at = (v: number) => Math.min(n - 1, Math.max(0, Math.floor(v * n)))
    onTap?.(at((e.clientY - b.top) / b.height) * n + at((e.clientX - b.left) / b.width))
  }

  return (
    <div className="relative mx-auto w-full max-w-[370px] rounded-3xl bg-[#4a3a7a] p-2.5 shadow-[0_6px_0_#2a1f5c]" style={{ width }}>
      <div className={`relative aspect-square w-full select-none ${onTap ? 'touch-none' : ''}`} role={label ? 'img' : undefined} aria-label={label}
        onPointerDown={onTap && (e => { down.current = { x: e.clientX, y: e.clientY } })} onPointerUp={onTap && up} onPointerCancel={() => { down.current = null }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <rect width={n * 100} height={n * 100} rx="22" fill="#fff3d6" />
          {cells.map(i => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={xy(i)[0] + 3} y={xy(i)[1] + 3} width="94" height="94" rx="16" fill="#fce9bd" /> : null)}
          {rounds.flatMap((cs, k) => cs.map((c, j) => (
            <motion.rect key={c} x={xy(c)[0] + 4} y={xy(c)[1] + 4} width="92" height="92" rx="16" fill={ROUND[k % ROUND.length]} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 0.6 }} transition={{ duration: 0.2, delay: reduce ? 0 : Math.min(j * 0.025, 0.3) }} />
          )))}

          <g transform={`translate(${ex} ${ey})`}>
            <rect x="12" y="8" width="76" height="86" rx="34" fill="#138a66" /><rect x="20" y="16" width="60" height="78" rx="28" fill={out ? '#fff6c9' : '#0b3d2e'} />
            <text x="50" y="64" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="24" fill={out ? '#138a66' : '#8ff0cd'}>OUT</text>
          </g>

          {r.gates.map((g, i) => {
            const [x, y] = xy(g.pad), c = GATE[i], hot = stuck.includes(i) ? '#ff6b6b' : ring.includes(i) ? '#d99a00' : null
            return (
              <g key={i} transform={`translate(${x + 50} ${y + 54})`}>
                <ellipse cy="6" rx="38" ry="30" fill={side(c)} />
                <motion.g initial={false} animate={{ y: open[i] ? 5 : -4 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}><ellipse rx="38" ry="30" fill={face(c)} /><Mark i={i} s={1.25} /></motion.g>
                {hot && <motion.circle cy="-4" r="46" fill="none" stroke={hot} strokeWidth="8" animate={reduce ? undefined : { opacity: [1, 0.35, 1] }} transition={{ repeat: Infinity, duration: 1.2 }} />}
              </g>
            )
          })}
          {r.walls.map(c => <Crate key={c} x={xy(c)[0]} y={xy(c)[1]} />)}

          {/* Doors sink into the floor when their pad is held. */}
          {r.gates.map((g, i) => {
            const [x, y] = xy(g.door), c = GATE[i], hit = rattle?.cell === g.door
            return (
              <motion.g key={`${i}-${hit ? rattle!.id : 0}`} initial={false} animate={hit && !reduce ? { x: [0, -7, 6, -4, 0] } : { x: 0 }} transition={{ duration: 0.25 }}>
                <rect x={x + 5} y={y + 5} width="90" height="90" rx="14" fill={face(c)} fillOpacity=".28" stroke={side(c)} strokeWidth="5" strokeDasharray="10 9" strokeOpacity=".5" />
                <motion.g initial={false} animate={{ scaleY: open[i] ? 0.1 : 1 }} style={{ transformOrigin: `${x + 50}px ${y + 95}px` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 26 }}>
                  <rect x={x + 5} y={y + 10} width="90" height="86" rx="14" fill={side(c)} /><rect x={x + 5} y={y + 3} width="90" height="84" rx="14" fill={face(c)} />
                  <path d={`M${x + 24} ${y + 14}v62M${x + 76} ${y + 14}v62`} stroke={side(c)} strokeWidth="6" strokeLinecap="round" />
                </motion.g>
                <g transform={`translate(${x + 50} ${y + (open[i] ? 50 : 45)})`} opacity={open[i] ? 0.45 : 1}><Mark i={i} s={1.25} /></g>
                {stuck.includes(i) && <rect x={x + 2} y={y + 2} width="96" height="96" rx="16" fill="none" stroke="#ff6b6b" strokeWidth="8" />}
              </motion.g>
            )
          })}
          {/* A wire runs from a held pad to its door. */}
          {!hideSelves && r.gates.map((g, i) => {
            if (!open[i]) return null
            const [ax, ay] = xy(g.pad), [bx, by] = xy(g.door)
            return <motion.path key={i} d={`M${ax + 50} ${ay + 50}L${bx + 50} ${by + 50}`} fill="none" stroke={side(GATE[i])} strokeWidth="6" strokeDasharray="3 15" strokeLinecap="round"
              initial={{ opacity: 0 }} animate={reduce ? { opacity: 0.8 } : { opacity: 0.8, strokeDashoffset: [0, -36] }} transition={{ strokeDashoffset: { repeat: Infinity, duration: 0.8, ease: 'linear' }, opacity: { duration: 0.15 } }} />
          })}
        </svg>

        {children}
        {!hideSelves && now.map((c, i) => {
          // Selves sharing a square stand a little apart.
          const mates = now.flatMap((x, j) => (x === c ? [j] : [])), off = (mates.indexOf(i) - (mates.length - 1) / 2) * 22
          const me = i === now.length - 1, x = `${(c % n) * 100 + off}%`, y = `${Math.floor(c / n) * 100}%`
          return (
            <motion.div key={i} className="pointer-events-none absolute left-0 top-0 p-[1.2%]" style={{ ...box, zIndex: me ? 5 : i + 1 }}
              initial={reduce ? { x, y } : { x, y, scale: 0 }} animate={{ x, y, scale: out && me ? 1.18 : mates.length > 1 ? 0.86 : 1 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 620, damping: 32 }}>
              <Actor i={i} live={me || out} mood={out ? 'party' : me ? 'idle' : 'focus'} still={reduce} />
              {burst && me && !reduce && <div className="absolute left-1/2 top-1/2"><Burst color="#ffc83d" /></div>}
            </motion.div>
          )
        })}
        {arrow !== null && (
          <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden>
            {arrow === you
              ? <circle cx={xy(you)[0] + 50} cy={xy(you)[1] + 50} r="46" fill="none" stroke="#138a66" strokeWidth="9" />
              : <g stroke="#138a66" strokeWidth="14" strokeLinecap="round"><line x1={xy(you)[0] + 50} y1={xy(you)[1] + 50} x2={xy(arrow)[0] + 50} y2={xy(arrow)[1] + 50} /><circle cx={xy(arrow)[0] + 50} cy={xy(arrow)[1] + 50} r="13" fill="#138a66" /></g>}
          </svg>
        )}
        {rewinding && (
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-2xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ background: 'repeating-linear-gradient(0deg, rgba(42,31,92,.28) 0 3px, transparent 3px 8px)' }}>
            <span className="absolute left-3 top-2 font-display text-2xl font-bold text-white [text-shadow:0_2px_0_#2a1f5c]">◀◀</span>
          </motion.div>
        )}
      </div>
    </div>
  )
}

const ARROW = ['↑', '→', '↓', '←', '·']

/**
 * The editing table: a strip of film per self. A frame shows the move made in
 * that turn, and takes the door's colour when it leaves the self holding that
 * door's pad. A red × is where a self met a door that is now shut. Drag
 * anywhere to move the playhead; tap a face to record that self again.
 */
export function FilmStrips({ room, walks, rep, cur, t, span, reduce, minCols = 12, onScrub, onPick, glow = null }: {
  room: Room; walks: readonly (readonly number[])[]; rep: Replay; cur: number; t: number; span: number; reduce: boolean; minCols?: number
  onScrub?: (t: number) => void; onPick?: (self: number) => void; glow?: number | null
}) {
  const cols = Math.max(minCols, span + 1), rows = Array.from({ length: room.selves }, (_, i) => i), dragging = useRef(false)
  // Three strips are a little slimmer, so Hard still fits a phone screen.
  const slim = room.selves > 2
  const scrub = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); onScrub?.(Math.round(((e.clientX - b.left) / b.width) * cols)) }
  const stop = () => { dragging.current = false }
  return (
    <div className="flex gap-2 rounded-3xl bg-card p-2.5 shadow-[0_5px_0_var(--color-side)]">
      <div className="grid gap-1.5">
        {rows.map(i => {
          const has = i < walks.length, on = i === cur
          return (
            <button key={i} type="button" disabled={!has} aria-pressed={on} aria-label={has ? `Take ${i + 1}: record it again` : `Take ${i + 1}: not used yet`} onClick={() => onPick?.(i)}
              className={`grid ${slim ? 'size-8' : 'size-10'} place-items-center rounded-xl p-0.5 ${glow === i ? 'outline-4 outline-sun' : ''}`}
              style={{ background: on ? face(SELF[i]) : 'var(--color-soft)', boxShadow: `0 3px 0 ${on ? side(SELF[i]) : 'var(--color-side)'}`, opacity: has ? 1 : 0.4 }}>
              {has ? <Actor i={i} live mood="idle" still /> : <span className="font-display font-bold text-muted">{i + 1}</span>}
            </button>
          )
        })}
      </div>
      <div className={`relative grid min-w-0 flex-1 gap-1.5 ${onScrub ? 'cursor-ew-resize touch-none' : ''}`} role="slider" tabIndex={onScrub ? 0 : -1} aria-label="Turn" aria-valuemin={0} aria-valuemax={span} aria-valuenow={t}
        onPointerDown={e => { if (!onScrub) return; dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId); scrub(e) }}
        onPointerMove={e => { if (dragging.current) scrub(e) }} onPointerUp={stop} onPointerCancel={stop}>
        {rows.map(i => (
          <div key={i} className={`relative ${slim ? 'h-8' : 'h-10'} overflow-hidden rounded-lg bg-[#2a1f5c] dark:bg-[#0c0920]`} style={{ opacity: i > cur ? 0.45 : 1 }}>
            {(slim ? [1, 27] : [2, 34]).map(y => <span key={y} aria-hidden className="absolute inset-x-0 h-1 opacity-45" style={{ top: y, background: 'repeating-linear-gradient(90deg, #fff 0 5px, transparent 5px 11px)' }} />)}
            {(walks[i] ?? []).map((m, k) => {
              const g = room.gates.findIndex(x => x.pad === rep.at[i][k + 1]), jam = rep.jam[i], dead = jam !== null && k >= jam, tone = g >= 0 ? GATE[g] : SELF[i]
              return (
                <motion.span key={k} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 25 }}
                  className={`absolute grid place-items-center rounded-[4px] font-display text-sm font-bold leading-none ${slim ? 'top-1.5 h-5' : 'top-2 h-6'}`}
                  style={{ left: `calc(${(k / cols) * 100}% + 1px)`, width: `calc(${100 / cols}% - 2px)`, background: dead ? '#d64545' : face(tone), color: dead ? '#fff' : text(tone) }}>{dead ? (k === jam ? '×' : '') : ARROW[m]}</motion.span>
              )
            })}
          </div>
        ))}
        <motion.span aria-hidden className="pointer-events-none absolute -bottom-1 -top-1 w-1.5 -translate-x-1/2 rounded-full bg-coral" initial={false} animate={{ left: `${(t / cols) * 100}%` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 700, damping: 40 }}>
          <span className="absolute -left-[5px] -top-1.5 size-4 rounded-full border-[3px] border-white bg-coral" />
        </motion.span>
      </div>
    </div>
  )
}
