import { useRef, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type Ref } from 'react'
import { motion } from 'motion/react'
import { Btn, PALETTE } from './ui'
import { Icon } from './icons'
import { clock, drag, overlap, SLOTS, story, type Bar, type Case, type Grip } from '../lib/alibi'

/**
 * Alibi's pieces, the "Candy" look: round candy faces for the guests, chunky
 * candy bars on a white timeline from 6 PM to midnight (slide by the middle,
 * stretch by the white grips), and each guest's story with a tick on every
 * name the bars agree with. Shared by the page and its How to play.
 */

const HOURS = [0, 2, 4, 6, 8, 10, 12]

export function Face({ c, i, size = 32, mark }: { c: Case; i: number; size?: number; mark?: 'liar' | 'hint' | null }) {
  const [face, side, text] = PALETTE[c.tones[i]]
  const ring = mark === 'liar' ? `, 0 0 0 3px ${PALETTE.coral[0]}` : mark === 'hint' ? `, 0 0 0 3px ${PALETTE.sun[0]}` : ''
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full font-display font-bold"
      style={{ width: size, height: size, background: face, color: text, boxShadow: `0 3px 0 ${side}${ring}`, fontSize: size * 0.44 }}>
      {c.names[i][0]}
    </span>
  )
}

/** The hour marks over the timeline: 6, 7, 8 … 12. */
function Hours() {
  return (
    <div className="ml-10 flex justify-between text-[11px] font-bold text-muted" aria-hidden="true">
      {HOURS.map(h => <span key={h} className="num w-0 text-center" style={{ transform: 'translateX(-50%)' }}>{clock(h).replace(':00', '')}</span>)}
    </div>
  )
}

type Drag = { i: number; grip: Grip; x: number; from: Bar; w: number }

/**
 * The evening: one row per guest, each with a candy bar. Drag a bar's middle
 * to slide it, or a grip to stretch it; arrow keys slide a focused bar, Shift
 * with an arrow moves its end, Alt with an arrow moves its start.
 */
export function Timeline({ c, bars, onBar, aim, liar = -1, hint = [], snap = 0, still, locked }: {
  c: Case; bars: readonly Bar[]; onBar?: (i: number, bar: Bar) => void; aim?: (i: number) => Ref<HTMLElement> | undefined
  liar?: number; hint?: readonly number[]; snap?: number; still?: boolean; locked?: boolean
}) {
  const track = useRef<HTMLDivElement>(null)
  const held = useRef<Drag | null>(null)
  const grab = (i: number, grip: Grip) => (e: RPointerEvent) => {
    if (locked || !onBar || !track.current) return
    e.preventDefault(); e.stopPropagation()
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    held.current = { i, grip, x: e.clientX, from: bars[i], w: track.current.getBoundingClientRect().width }
  }
  const move = (e: RPointerEvent) => {
    const d = held.current
    if (!d || !onBar) return
    e.stopPropagation()
    const next = drag(d.from, d.grip, Math.round((e.clientX - d.x) / (d.w / SLOTS)))
    const now = bars[d.i]
    if (next[0] !== now[0] || next[1] !== now[1]) onBar(d.i, next)
  }
  const drop = () => { held.current = null }
  const key = (i: number) => (e: KeyboardEvent) => {
    if (locked || !onBar) return
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!by) return
    e.preventDefault()
    const next = drag(bars[i], e.shiftKey ? 'right' : e.altKey ? 'left' : 'move', by)
    if (next[0] !== bars[i][0] || next[1] !== bars[i][1]) onBar(i, next)
  }
  const grip = 'h-5 w-2 shrink-0 cursor-ew-resize touch-none rounded-full bg-white/85'
  return (
    <div>
      <Hours />
      <div className="mt-1 grid gap-2">
        {c.names.map((name, i) => {
          const [face, side] = PALETTE[c.tones[i]]
          const [s, t] = bars[i]
          return (
            <div key={i} className="flex items-center gap-2">
              <Face c={c} i={i} mark={liar === i ? 'liar' : hint.includes(i) ? 'hint' : null} />
              <div ref={i === 0 ? track : undefined} className="relative h-10 flex-1 rounded-2xl bg-soft"
                style={{ backgroundImage: 'repeating-linear-gradient(90deg, transparent 0 calc(100%/6 - 1px), var(--color-line) calc(100%/6 - 1px) calc(100%/6))' }}>
                <motion.div key={`${i}-${snap}`} ref={aim?.(i) as Ref<HTMLDivElement>} layout={!still} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
                  role="slider" tabIndex={locked ? -1 : 0} aria-label={`${name}'s visit`} aria-valuemin={0} aria-valuemax={SLOTS} aria-valuenow={s}
                  aria-valuetext={`${name}, ${clock(s)} to ${clock(t)}`}
                  onPointerDown={grab(i, 'move')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} onKeyDown={key(i)}
                  className={`absolute inset-y-1 flex touch-none items-center justify-between rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-violet ${locked ? '' : 'cursor-grab active:cursor-grabbing'}`}
                  style={{ left: `${(s / SLOTS) * 100}%`, width: `${((t - s) / SLOTS) * 100}%`, background: face, boxShadow: `0 4px 0 ${side}` }}>
                  <span onPointerDown={grab(i, 'left')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} className={`ml-1 ${grip}`} />
                  <span className="num truncate px-0.5 text-[10px] font-bold text-deep">{t - s > 2 ? `${clock(s)}–${clock(t)}` : ''}</span>
                  <span onPointerDown={grab(i, 'right')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} className={`mr-1 ${grip}`} />
                </motion.div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function Chip({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${ok ? 'bg-mint-l text-[#0b3d2e]' : 'bg-card text-muted'}`}>
      {ok && <Icon name="check" size={12} />}{children}
    </span>
  )
}

/**
 * Each guest's own story: "I met …", with a tick on a name once the bars
 * agree. The two guests whose stories disagree get an Accuse button while
 * `accusing` is on.
 */
export function Stories({ c, bars, accusing, onAccuse, aim, shake = { at: -1, n: 0 }, liar = -1, still }: {
  c: Case; bars: readonly Bar[]; accusing?: boolean; onAccuse?: (i: number) => void; aim?: (i: number) => Ref<HTMLElement> | undefined
  shake?: { at: number; n: number }; liar?: number; still?: boolean
}) {
  return (
    <div className="grid gap-2">
      {c.names.map((name, i) => {
        const st = story(c, i)
        const suspect = i === c.says || i === c.denies
        const shaking = shake.at === i && !still
        return (
          <motion.div key={shaking ? `${i}-${shake.n}` : i} animate={shaking ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }}
            className={`flex items-start gap-2 rounded-2xl border-2 bg-soft p-2 ${liar === i ? 'border-coral' : suspect ? 'border-dashed border-line' : 'border-transparent'}`}>
            <Face c={c} i={i} size={28} mark={liar === i ? 'liar' : null} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">
                {name}: “I met {st.met.map(j => c.names[j]).join(', ')}{st.never !== null ? `. I never saw ${c.names[st.never]}` : ''}.”
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                {st.met.map(j => <Chip key={j} ok={overlap(bars[i], bars[j])}>{c.names[j]}</Chip>)}
                {st.never !== null && <Chip ok={!overlap(bars[i], bars[st.never])}>not {c.names[st.never]}</Chip>}
              </div>
            </div>
            {accusing && suspect && (
              <span ref={aim?.(i) as Ref<HTMLSpanElement>} className="shrink-0">
                <Btn tone="coral" depth={3} className="!px-3 !py-1.5 !text-sm" onClick={() => onAccuse?.(i)}>Accuse</Btn>
              </span>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

/**
 * The ring that breaks the liar's story: the guests in a circle, each joined to
 * the next. A claimed meeting that would close the ring is dashed coral; a real
 * meeting that crosses it, which the liar denied, is dashed mint.
 */
export function RingArt({ c, size = 160 }: { c: Case; size?: number }) {
  const r = c.ring, k = r.length, R = size / 2 - 22
  const at = (n: number) => {
    const a = -Math.PI / 2 + (2 * Math.PI * n) / k
    return [size / 2 + R * Math.cos(a), size / 2 + R * Math.sin(a)] as const
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="mx-auto block" role="img" aria-label={`A ring: ${r.map(v => c.names[v]).join(', ')}`}>
      {r.map((v, n) => {
        const [x1, y1] = at(n), [x2, y2] = at((n + 1) % k)
        const w = r[(n + 1) % k]
        const lie = (v === c.says && w === c.denies) || (v === c.denies && w === c.says)
        return <line key={n} x1={x1} y1={y1} x2={x2} y2={y2} stroke={lie ? PALETTE.coral[0] : 'var(--color-muted)'} strokeWidth={4} strokeDasharray={lie ? '6 5' : undefined} strokeLinecap="round" />
      })}
      {c.liar === c.denies && (() => {
        // The meeting that really happened crosses the ring, and that is what lets the bars fit.
        const [x1, y1] = at(r.indexOf(c.says)), [x2, y2] = at(r.indexOf(c.denies))
        return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={PALETTE.mint[0]} strokeWidth={4} strokeDasharray="6 5" strokeLinecap="round" />
      })()}
      {r.map((v, n) => {
        const [x, y] = at(n)
        const [face, side, text] = PALETTE[c.tones[v]]
        return (
          <g key={v}>
            <circle cx={x} cy={y + 2.5} r={16} fill={side} />
            <circle cx={x} cy={y} r={16} fill={face} />
            <text x={x} y={y + 5.5} textAnchor="middle" fontSize={15} fontWeight={700} fill={text} className="font-display">{c.names[v][0]}</text>
          </g>
        )
      })}
    </svg>
  )
}
