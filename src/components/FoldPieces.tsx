import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import type { Aim } from './HowTo'
import { COLOURS, HINGE, plan, reveal, type Paint, type Piece, type Reveal, type Sq, type View } from '../lib/fold'

/**
 * Fold's pieces, shared by the page and its How to play: the coloured squares
 * with their symbols, a net lying flat, a net that folds up in 3D, the stage
 * (the cube to make next to your net folding) and the row of nets to pick from.
 */

/** The six face colours, in the order of COLOURS, each with its own symbol so colour isn't the only clue. */
export const TONES = ['violet', 'mint', 'sun', 'pink', 'sky', 'coral'] as const satisfies readonly Tone[]
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function Glyph({ k, size }: { k: number; size: number }) {
  const ink = 'rgb(42 31 92 / .55)'
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden className="block">
      {k === 0 ? <circle cx={10} cy={10} r={5.5} fill={ink} />
        : k === 1 ? <circle cx={10} cy={10} r={5} fill="none" stroke={ink} strokeWidth={3} />
          : k === 2 ? <rect x={4.5} y={4.5} width={11} height={11} rx={1.5} fill={ink} />
            : k === 3 ? <path d="M10 3v14M3 10h14" stroke={ink} strokeWidth={4} strokeLinecap="round" />
              : k === 4 ? <path d="M10 2.5 17.5 10 10 17.5 2.5 10z" fill={ink} />
                : <path d="M4.5 4.5l11 11M15.5 4.5l-11 11" stroke={ink} strokeWidth={3.6} strokeLinecap="round" />}
    </svg>
  )
}

export type Ring = 'good' | 'bad' | null
const RING_C = { good: '#22c493', bad: '#ff6b6b' }

/** One square: its colour and symbol (by an edge on Hard), and a ring. */
function FaceSkin({ q, S, ring }: { q: Paint; S: number; ring: Ring }) {
  const [face, side] = PALETTE[TONES[q.c]]
  const r = Math.round(S * 0.16)
  const marked = q.mark !== null
  return (
    <div className="absolute inset-0 grid place-items-center" style={{ borderRadius: r, background: face, boxShadow: `inset 0 0 0 ${Math.max(1.5, S * 0.06)}px ${side}` }}>
      <div className="absolute inset-0 grid place-items-center" style={{ transform: marked ? `rotate(${q.mark! * 90}deg)` : undefined }}>
        <div style={{ transform: marked ? `translateY(${-S * 0.26}px)` : undefined }}><Glyph k={q.c} size={S * (marked ? 0.32 : 0.44)} /></div>
      </div>
      {ring && <div className="absolute -inset-px" style={{ borderRadius: r, boxShadow: `inset 0 0 0 ${Math.max(2.5, S * 0.1)}px ${RING_C[ring]}` }} />}
    </div>
  )
}

/** The squares moved so the net starts at 0, 0, in the same order (so each still matches its paint). */
const flat = (sqs: readonly Sq[]) => {
  const mx = Math.min(...sqs.map(s => s[0])), my = Math.min(...sqs.map(s => s[1]))
  return sqs.map(s => [s[0] - mx, s[1] - my] as Sq)
}

/** A net lying flat. */
export function NetFlat({ p, S }: { p: Piece; S: number }) {
  const n = flat(p.sqs)
  const W = Math.max(...n.map(s => s[0])) + 1, H = Math.max(...n.map(s => s[1])) + 1
  return (
    <div className="relative" style={{ width: W * S, height: H * S }}>
      {n.map(([x, y], i) => <div key={i} className="absolute" style={{ left: x * S, top: y * S, width: S, height: S }}><FaceSkin q={p.paint[i]} S={S} ring={null} /></div>)}
    </div>
  )
}

type Q = readonly [number, number, number]
/** The camera: looking down at the top and round to the right, so the front, top and right show. */
const VIEW_X = -24, VIEW_Y = -36
/** How long the flaps take to fold, and the cube to turn. */
export const FOLD_MS = 700, TURN_MS = 650
const EASE = 'cubic-bezier(.45,0,.25,1)'

/**
 * A net that folds up in 3D. Each square is a box nested inside the square it
 * hinges on, turned 90° away from you about their shared edge, so the whole
 * net folds with one prop, the same way src/lib/fold.ts folds it. Once folded
 * the cube moves to the middle, grows, tilts so you see its front, top and
 * right, and then turns by `turn` (quarter turns: rotateY, rotateX, rotateZ).
 */
export function Fold3D({ p, S: size, w, h, folded, turn = null, grow = 1.7, instant, ring }: {
  p: Piece; S: number; w: number; h: number; folded: boolean; turn?: Q | null; grow?: number; instant?: boolean; ring?: (i: number) => Ring
}) {
  const still = !!useReducedMotion() || !!instant
  const n = useMemo(() => flat(p.sqs), [p.sqs])
  const t = useMemo(() => plan(n), [n])
  const kids = n.map((_, i) => n.map((_, j) => j).filter(j => t.parent[j] === i))
  const W = Math.max(...n.map(s => s[0])) + 1, H = Math.max(...n.map(s => s[1])) + 1
  // A long net lies smaller so it fits flat; it grows back once folded, so every cube ends up the same size.
  const S = Math.min(size, Math.floor((w - 8) / W), Math.floor((h - 8) / H))
  const ox = (w - W * S) / 2, oy = (h - H * S) / 2
  const [bx, by] = n[t.base]
  const dx = folded ? w / 2 - (ox + bx * S + S / 2) : 0, dy = folded ? h / 2 - (oy + by * S + S / 2) : 0
  const [a, b, c] = folded && turn ? turn : [0, 0, 0]
  const k = folded ? (grow * size) / S : 1
  const go = (ms: number) => (still ? 'none' : `transform ${ms}ms ${EASE}`)
  const hidden: CSSProperties = { backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }

  const flap = (i: number): ReactNode => {
    const d = t.dir[i]
    const place: CSSProperties = d === null ? { left: bx * S, top: by * S }
      : d === 'r' ? { left: S, top: 0, transformOrigin: '0 50%' }
        : d === 'l' ? { left: -S, top: 0, transformOrigin: '100% 50%' }
          : d === 'u' ? { left: 0, top: -S, transformOrigin: '50% 100%' }
            : { left: 0, top: S, transformOrigin: '50% 0' }
    return (
      <div key={i} style={{
        position: 'absolute', width: S, height: S, transformStyle: 'preserve-3d', ...place,
        transform: d ? `${HINGE[d].css}(${folded ? HINGE[d].sign * 90 : 0}deg)` : undefined, transition: go(FOLD_MS),
      }}>
        <div className="absolute inset-0" style={hidden}><FaceSkin q={p.paint[i]} S={S} ring={ring?.(i) ?? null} /></div>
        {/* The back of the paper, seen while it folds. */}
        <div className="absolute inset-0" style={{ ...hidden, transform: 'rotateY(180deg)', borderRadius: S * 0.16, background: 'var(--color-soft)', boxShadow: 'inset 0 0 0 1.5px var(--color-line)' }} />
        {kids[i].map(flap)}
      </div>
    )
  }

  return (
    <div className="relative mx-auto select-none" style={{ width: w, height: h, perspective: size * 14 }} aria-hidden>
      <div style={{
        position: 'absolute', left: ox, top: oy, width: W * S, height: H * S, transformStyle: 'preserve-3d',
        transformOrigin: `${bx * S + S / 2}px ${by * S + S / 2}px ${-S / 2}px`,
        transform: `translate3d(${dx}px, ${dy}px, ${folded ? S / 2 : 0}px) scale3d(${k}, ${k}, ${k}) rotateX(${folded ? VIEW_X : 0}deg) rotateY(${folded ? VIEW_Y : 0}deg) rotateY(${a * 90}deg) rotateX(${b * 90}deg) rotateZ(${c * 90}deg)`,
        transition: go(folded && turn ? TURN_MS : FOLD_MS),
      }}>
        {flap(t.base)}
      </div>
    </div>
  )
}

const name = (c: number) => COLOURS[c]
/** Pi's line once a net has folded and turned. */
export function sayFor(r: Reveal): string {
  if (r.why === 'ok') return 'It folds into your cube!'
  if (r.why === 'opposite') return `${cap(name(r.pair[0]))} and ${name(r.pair[1])} land on opposite sides, so you can’t see both at once.`
  if (r.why === 'mirror') return `It comes out the mirror way round: with ${name(r.front)} in front and ${name(r.top)} on top, ${name(r.got)} lands on the right, not ${name(r.want)}.`
  return 'The colours fit, but a symbol sits by the wrong edge.'
}

/** Pi's lines when only one net is left, so the game shows it: added to why the last wrong one failed, while the right one folds, and after. */
export const LAST_ONE = { left: 'That leaves just one!', folding: 'So it has to be this one. Watch it fold…', done: 'This was the one: it shows the same three sides.' }

/** Words for the cube, for screen readers. */
export const describeView = (v: View) => `A cube with ${name(v[0].c)} in front, ${name(v[1].c)} on top and ${name(v[2].c)} on the right`

/** The cube to make, next to the picked net folding up. `phase`: 0 flat, 1 folded, 2 turned and judged. `shown`: the game is folding the last net left, not one you picked. */
export function Stage({ view, answer, turn, pick, phase, foldKey, shown, small }: {
  view: View; answer: Piece; turn: Q; pick: Piece | null; phase: 0 | 1 | 2; foldKey: number; shown?: boolean; small?: boolean
}) {
  const S = small ? 22 : 28, w = small ? 124 : 148, h = small ? 104 : 124
  const r = pick ? reveal(pick, view) : null
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="rounded-2xl bg-soft pt-1.5 text-center" role="img" aria-label={describeView(view)}>
        <div className="text-[11px] font-extrabold tracking-widest text-muted">MAKE THIS CUBE</div>
        <Fold3D p={answer} S={S} w={w} h={h} folded turn={turn} instant />
      </div>
      <div className="rounded-2xl bg-soft pt-1.5 text-center">
        <div className="text-[11px] font-extrabold tracking-widest text-muted">{shown ? 'THE RIGHT NET' : 'YOUR NET'}</div>
        {pick && r ? (
          <Fold3D key={foldKey} p={pick} S={S} w={w} h={h} folded={phase > 0} turn={phase === 2 ? r.turn.q : null}
            ring={i => (phase === 2 && r.rings.includes(i) ? (r.why === 'ok' ? 'good' : 'bad') : null)} />
        ) : (
          <div className="mx-auto grid place-items-center" style={{ width: w, height: h }}>
            <div className="rounded-xl border-2 border-dashed border-line px-2 py-3 text-xs font-bold text-muted">Tap a net below</div>
          </div>
        )}
      </div>
    </div>
  )
}

/** The nets to pick from. A net shown to be wrong is crossed out. When that leaves one, it's `shown`: it hops and gets a tick, with no tap. */
export function Options({ nets, picked, crossed, solved, shown = false, answer, onPick, aim, small }: {
  nets: readonly Piece[]; picked: number | null; crossed: readonly number[]; solved: boolean; shown?: boolean; answer: number
  onPick: (i: number) => void; aim?: Aim<`n${number}`>; small?: boolean
}) {
  const four = nets.length === 4
  const S = small ? 14 : four ? 20 : 18
  return (
    <div className={`grid gap-2 ${four || nets.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
      {nets.map((p, i) => {
        const out = crossed.includes(i), won = solved && i === answer, tick = won && shown
        return (
          <motion.button key={i} type="button" ref={aim?.(`n${i}`)} disabled={out || solved}
            onClick={() => onPick(i)}
            aria-label={`Net ${i + 1}${out ? ', ruled out' : tick ? ', the right one' : ''}`}
            whileTap={!out && !solved ? { y: 3 } : undefined} transition={{ type: 'spring', stiffness: 700, damping: 30, ...(tick ? { y: { duration: 0.7, ease: 'easeOut' as const } } : {}) }}
            animate={{ opacity: out || (solved && !won) ? 0.4 : 1, scale: won ? 1.04 : 1, y: tick ? [0, -14, 0, -6, 0] : 0 }}
            className={`relative grid place-items-center rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)] ${small ? 'min-h-20' : 'min-h-24'}`}
            style={{ outline: (picked === i || tick) && !out ? `3px solid ${won ? '#22c493' : '#7b61ff'}` : undefined, outlineOffset: -3 }}>
            <NetFlat p={p} S={S} />
            {out && <span className="absolute right-1.5 top-1 font-display text-xl font-bold text-coral">✕</span>}
            {tick && <span className="absolute right-1.5 top-1 font-display text-xl font-bold" style={{ color: RING_C.good }}>✓</span>}
          </motion.button>
        )
      })}
    </div>
  )
}

/** Progress through a run: green for a first-try cube, orange for one with a wrong net, violet for the one you're on. */
export function Pips({ k, total, misses }: { k: number; total: number; misses: readonly number[] }) {
  return (
    <div className="flex items-center justify-center gap-1.5" role="img" aria-label={`Cube ${Math.min(k + 1, total)} of ${total}`}>
      {Array.from({ length: total }, (_, j) => (
        <motion.span key={j} className="block h-2.5 rounded-full" animate={{ width: j === k ? 22 : 10 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
          style={{ background: j < k ? (misses[j] ? '#ffa76b' : '#22c493') : j === k ? '#7b61ff' : 'var(--color-line)' }} />
      ))}
    </div>
  )
}
