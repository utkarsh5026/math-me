import { useRef, type CSSProperties, type PointerEvent } from 'react'
import { motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { BuddyFace } from './buddies/Buddy'
import type { Face } from './buddies/faces'
import { type Replay, type Room } from '../lib/pastme'

/**
 * Past Me's flat pieces: the snowy garden drawn from above, for when the 3D one
 * (pastMeGarden.ts) can't be shown or is on its way, and the editing table: one
 * strip of film per self under a shared playhead. Shared by the game and its How
 * to play.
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

/** Pi with its take number on a round tag. An earlier self is made of snow. */
export function Actor({ i, live, feel }: { i: number; live: boolean; feel: Face }) {
  return (
    <div className="relative grid h-full w-full place-items-center">
      <span aria-hidden className="grid h-full w-full place-items-center" style={{ filter: live ? undefined : 'saturate(.3) brightness(1.04)' }}><BuddyFace who="pi" feel={feel} size="100%" /></span>
      <svg viewBox="0 0 24 24" className="absolute -bottom-[3%] left-[29%] w-[42%]" aria-hidden>
        <circle cx="12" cy="12" r="10" fill={face(SELF[i])} stroke="#fff" strokeWidth="2.5" />
        <text x="12" y="17" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="14" fill="#2a1f5c">{i + 1}</text>
      </svg>
    </div>
  )
}

const Bush = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <ellipse cx="50" cy="60" rx="43" ry="35" fill="#3f7a70" /><path d="M10 52C8 24 30 10 52 12s42 16 38 42c-8 8-16-2-24 4s-16 6-24-1-22 8-32-5z" fill="#fff" />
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
  hideSelves?: boolean
  burst?: boolean
  reduce: boolean
  label?: string
  /** A tap on a cell, or a swipe (0 up, 1 right, 2 down, 3 left). */
  onTap?: (cell: number) => void
  onSwipe?: (dir: number) => void
}

/** The garden, flat. The SVG uses 100 units per cell; the actors are HTML, one cell big, moved by whole cells. */
export function FlatGarden({ room: r, now, open, out = false, rounds = [], stuck = [], ring = [], arrow = null, rattle = null, hideSelves, burst, reduce, label, onTap, onSwipe }: SetProps) {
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
    <div className="grid h-full place-items-center bg-[#b9a3df] p-2.5">
      <div className={`relative aspect-square h-full select-none ${onTap ? 'touch-none' : ''}`} role={label ? 'img' : undefined} aria-label={label}
        onPointerDown={onTap && (e => { down.current = { x: e.clientX, y: e.clientY } })} onPointerUp={onTap && up} onPointerCancel={() => { down.current = null }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <rect width={n * 100} height={n * 100} rx="22" fill="#f1ecff" />
          {cells.map(i => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={xy(i)[0] + 3} y={xy(i)[1] + 3} width="94" height="94" rx="16" fill="#ddd3f7" /> : null)}
          {rounds.flatMap((cs, k) => cs.map((c, j) => (
            <motion.rect key={c} x={xy(c)[0] + 4} y={xy(c)[1] + 4} width="92" height="92" rx="16" fill={ROUND[k % ROUND.length]} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 0.6 }} transition={{ duration: 0.2, delay: reduce ? 0 : Math.min(j * 0.025, 0.3) }} />
          )))}

          <g transform={`translate(${ex} ${ey})`}>
            <rect x="10" y="6" width="80" height="88" rx="38" fill="#fff" stroke="#c9b9ee" strokeWidth="4" /><path d="M26 94V48a24 24 0 0 1 48 0v46z" fill={out ? '#fff3b8' : '#ffc45e'} />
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
          {r.walls.map(c => <Bush key={c} x={xy(c)[0]} y={xy(c)[1]} />)}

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

        {!hideSelves && now.map((c, i) => {
          // Selves sharing a square stand a little apart.
          const mates = now.flatMap((x, j) => (x === c ? [j] : [])), off = (mates.indexOf(i) - (mates.length - 1) / 2) * 22
          const me = i === now.length - 1, x = `${(c % n) * 100 + off}%`, y = `${Math.floor(c / n) * 100}%`
          return (
            <motion.div key={i} className="pointer-events-none absolute left-0 top-0 p-[1.2%]" style={{ ...box, zIndex: me ? 5 : i + 1 }}
              initial={reduce ? { x, y } : { x, y, scale: 0 }} animate={{ x, y, scale: out && me ? 1.18 : mates.length > 1 ? 0.86 : 1 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 620, damping: 32 }}>
              <Actor i={i} live={me || out} feel={out ? 'party' : 'wait'} />
              {burst && me && !reduce && <div className="absolute left-1/2 top-1/2"><Burst color="#ffc83d" /></div>}
            </motion.div>
          )
        })}
        {arrow !== null && (
          <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden>
            {arrow === you
              ? <circle cx={xy(you)[0] + 50} cy={xy(you)[1] + 50} r="46" fill="none" stroke="#ffb300" strokeWidth="9" />
              : <g stroke="#ffb300" strokeWidth="14" strokeLinecap="round"><line x1={xy(you)[0] + 50} y1={xy(you)[1] + 50} x2={xy(arrow)[0] + 50} y2={xy(arrow)[1] + 50} /><circle cx={xy(arrow)[0] + 50} cy={xy(arrow)[1] + 50} r="13" fill="#ffb300" /></g>}
          </svg>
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
              {has ? <Actor i={i} live={on || i > cur} feel="wait" /> : <span className="font-display font-bold text-muted">{i + 1}</span>}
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
