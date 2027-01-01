import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { PALETTE } from './ui'
import { Icon } from './icons'
import { boxes, enumeration, fodder, found, gaps, hiddenAt, KIND_NAME, KINDS, part, type Clue, type Kind, type Play, type Role } from '../lib/cryptic'
import { BH, BW, boxRow, CHUTE, flipWorks, hideWorks, mixWorks, pose, RUN, runMs, type Way } from '../lib/crypticMachine'

export { RUN, runMs }
import { sfx } from '../lib/sound'

/**
 * Cryptic's pieces in the Machine look: the clue as candy word tiles, the
 * machine, and the letter tiles (or the hidden strip) the player runs the
 * wordplay with. Shared by the page and its How to play.
 *
 * The machine is a real one. Three funnels take the parts (MEANS, SIGNAL,
 * LETTERS IN). The signal pulls a lever into one of three slots, and that
 * picks the working part: a drum for Mix, a loop of track for Flip, a belt
 * with a sliding window for Hidden. The letters load into it when they are
 * found. The player still does the wordplay by hand; once it's right, the
 * part runs the same wordplay on its letters and they come down the chute
 * into the boxes, and the light on MEANS goes on. A slip makes it cough.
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

// ---------- the machine ----------

/** The run's sound for this clue, timed to the machine's moving parts. */
export function runSound(clue: Clue) {
  const n = clue.answer.length
  if (clue.kind === 'mix') sfx.crypticDrum(n, RUN.mix.spin, RUN.mix.out + 0.15, RUN.mix.step)
  else if (clue.kind === 'flip') sfx.crypticTrack(n, RUN.flip.ride, RUN.flip.ride + RUN.flip.out + 0.2, RUN.flip.step)
  else { const h = hiddenAt(clue); sfx.crypticBelt(h, n, RUN.hide.close, RUN.hide.step, RUN.hide.close + h * RUN.hide.step + RUN.hide.settle + 0.2) }
}

/** The width of an element, kept up to date. */
function useWidth(fallback = 300): [RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null)
  const [w, setW] = useState(fallback)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    setW(el.clientWidth || fallback)
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setW(el.clientWidth || fallback))
    ro.observe(el)
    return () => ro.disconnect()
  }, [fallback])
  return [ref, w]
}

/** A letter riding through the machine: dropped in when the letters are found, carried along its way when the machine runs, still in its box after. */
function Rider({ ch, way, go, done, enter, still }: { ch: string; way: Way[]; go: boolean; done: boolean; enter: number; still?: boolean }) {
  const [face, side, text] = PALETTE.mint
  const first = way[0], last = way[way.length - 1]
  const T = last.t
  const anim = go
    ? { x: way.map(w => w.x - BW / 2), y: way.map(w => w.y - BH / 2), scale: way.map(w => w.s), rotate: way.map(w => w.r ?? 0), opacity: way.map(w => w.o ?? 1) }
    : pose(done ? last : first)
  return (
    <motion.div className="pointer-events-none absolute left-0 top-0 z-10 grid place-items-center rounded-xl font-display text-2xl font-bold"
      style={{ width: BW, height: BH, background: face, color: text, boxShadow: `0 4px 0 ${side}` }}
      initial={still ? false : { ...pose(first), y: first.y - BH / 2 - 46, opacity: 0 }}
      animate={anim}
      transition={go ? { duration: T, times: way.map(w => (T ? w.t / T : 1)), ease: 'easeInOut' } : { type: 'spring', stiffness: 420, damping: 22, delay: enter }}>
      {ch}
    </motion.div>
  )
}

/** A funnel the parts drop into, with its label and, on MEANS, the light that goes on when the answer fits. */
function Funnel({ label, tone, lamp, children }: { label: string; tone: 'sun' | 'pink' | 'mint'; lamp?: { on: boolean; delay: number }; children: ReactNode }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center">
      <div className="mb-1 flex items-center gap-1 text-[11px] font-extrabold tracking-wider text-muted">
        {label}
        {lamp && <motion.span aria-label={lamp.on ? 'Light on' : undefined} className="inline-block h-2.5 w-2.5 rounded-full"
          initial={false} animate={lamp.on ? { background: PALETTE.sun[0], boxShadow: `0 0 10px 3px ${PALETTE.sun[0]}`, scale: [1, 1.5, 1] } : { background: 'var(--color-line)', boxShadow: '0 0 0 0 transparent', scale: 1 }}
          transition={{ delay: lamp.on ? lamp.delay : 0, duration: 0.35 }} />}
      </div>
      <div className="grid min-h-12 w-full place-items-center rounded-t-2xl rounded-b-lg border-2 border-dashed p-1.5 text-center"
        style={{ borderColor: side, background: `color-mix(in srgb, ${face} 18%, transparent)`, color: text }}>{children}</div>
      <svg width="28" height="10" viewBox="0 0 28 10" aria-hidden className="block"><path d="M0 0 H28 L18 10 H10 Z" fill={side} /></svg>
    </div>
  )
}

/** A part that has dropped into its funnel. */
function Chip({ r, children, still }: { r: 'm' | 's' | 'f'; children: ReactNode; still?: boolean }) {
  const [face, side, text] = PALETTE[ROLE_TONE[r]]
  return (
    <motion.div initial={still ? false : { y: -40, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      className="max-w-full break-words rounded-xl px-2 py-1 font-display text-base font-bold leading-tight" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}>{children}</motion.div>
  )
}

/** The lever under the signal's funnel: it waits up in the middle, and the signal pulls it across and down into Mix, Hidden or Flip. */
const SLOT_X: Record<Kind, number> = { mix: -38, hide: 0, flip: 38 }
function Lever({ kind, still }: { kind: Kind | null; still?: boolean }) {
  const [face, side] = PALETTE.pink
  const x = kind ? SLOT_X[kind] : 0
  return (
    <div className="relative mt-0.5 h-12 w-[120px]" aria-label={kind ? `Lever on ${KIND_NAME[kind]}` : 'Lever waiting'}>
      {KINDS.map(k => (
        <div key={k} className="absolute top-3 flex w-10 -translate-x-1/2 flex-col items-center" style={{ left: 60 + SLOT_X[k] }}>
          <div className="h-5 w-2 rounded-full" style={{ background: kind === k ? side : 'var(--color-line)' }} />
          <motion.div className="mt-0.5 text-[9px] font-extrabold tracking-wide" initial={false}
            animate={{ color: kind === k ? side : 'var(--color-muted)', scale: kind === k ? 1.15 : 1 }} transition={{ delay: kind === k && !still ? 0.7 : 0 }}>
            {KIND_NAME[k].toUpperCase()}
          </motion.div>
        </div>
      ))}
      <motion.div className="absolute left-[60px] top-0 -ml-2.5 h-5 w-5 rounded-full" initial={false}
        style={{ background: kind ? face : 'var(--color-card)', border: `3px solid ${kind ? side : 'var(--color-line)'}`, boxShadow: `0 3px 0 ${kind ? side : 'var(--color-side)'}` }}
        animate={kind ? { x: [0, x, x], y: [0, 0, 12] } : { x: 0, y: 0 }}
        transition={kind && !still ? { delay: 0.25, duration: 0.45, times: [0, 0.5, 1], ease: 'easeInOut' } : { duration: 0 }} />
    </div>
  )
}

/** Three puffs of smoke: the machine coughs at a slip. */
function Cough({ n, w, still }: { n: number; w: number; still?: boolean }) {
  if (!n || still) return null
  return (
    <div key={n} className="pointer-events-none absolute left-0 top-0 z-20" aria-hidden>
      {[-1, 0, 1].map(d => (
        <motion.div key={d} className="absolute h-6 w-6 rounded-full bg-muted" style={{ left: w / 2 - 12 + d * 18, top: 18 }}
          initial={{ opacity: 0.7, scale: 0.3, y: 0 }} animate={{ opacity: 0, scale: 1.8, y: -26 - Math.abs(d) * 6, x: d * 14 }}
          transition={{ duration: 0.6, delay: (d + 1) * 0.08, ease: 'easeOut' }} />
      ))}
    </div>
  )
}

/**
 * The machine: three funnels that fill as the parts are found, the lever the
 * signal pulls, the working part it picks (with the letters loaded once
 * they're found), and the answer boxes under the chute. Once solved (`running`)
 * the part runs its wordplay and brings the letters down into the boxes.
 */
export function Machine({ clue, play, running, shake, cough = 0, onBack, still }: {
  clue: Clue; play: Play; running?: boolean; shake?: number; cough?: number; onBack?: () => void; still?: boolean
}) {
  const [ref, w] = useWidth()
  const [scope, animate] = useAnimate()
  useEffect(() => { if (cough && !still && scope.current) animate(scope.current, { x: [0, -5, 5, -3, 0] }, { duration: 0.35 }) }, [cough, still, animate, scope])
  const empty = <span className="font-display text-lg font-bold text-muted">?</span>
  const picked = found(play, 's') ? clue.kind : null
  const loaded = play.phase === 'build' || play.phase === 'done', done = play.phase === 'done'
  const go = done && !!running && !still
  const f = fodder(clue), n = clue.answer.length
  const works = clue.kind === 'mix' ? mixWorks(clue, play.built, w) : clue.kind === 'flip' ? flipWorks(clue, w) : hideWorks(clue, w)
  const stageH = picked ? works.h : 56
  const box = boxRow(w, n, stageH + CHUTE)
  const shown = boxes(clue, { ...play, phase: done ? 'build' : play.phase })
  const [face, side] = PALETTE.pink
  const riders = loaded && [...f].map((ch, j) => (
    <Rider key={j} ch={ch} way={works.ways[j]} go={go} done={done} enter={still ? 0 : j * 0.05} still={still} />
  ))

  return (
    <div ref={scope} className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-start gap-2">
        <Funnel label="MEANS" tone="sun" lamp={{ on: done, delay: go ? runMs(clue) / 1000 : 0 }}>{found(play, 'm') ? <Chip r="m" still={still}>{part(clue, 'm').join(' ')}</Chip> : empty}</Funnel>
        <div className="flex min-w-0 flex-[1.3] flex-col items-center">
          <Funnel label="SIGNAL" tone="pink">{picked ? <Chip r="s" still={still}>{part(clue, 's').join(' ')}</Chip> : empty}</Funnel>
          <Lever kind={picked} still={still} />
        </div>
        <Funnel label="LETTERS IN" tone="mint">{found(play, 'f') ? <Chip r="f" still={still}>{part(clue, 'f').join(' ')}</Chip> : empty}</Funnel>
      </div>

      <div ref={ref} className="relative mt-1" style={{ height: stageH + CHUTE + BH * box.s + 6 }}>
        {/* The working part the lever picked, or the idle gear before it's pulled. */}
        <div className="absolute inset-x-0 top-0 rounded-2xl" style={{ height: stageH, background: `color-mix(in srgb, ${face} 10%, transparent)` }}>
          {!picked && <div className="grid h-full place-items-center text-muted opacity-50"><Icon name="gear" size={26} /></div>}
        </div>
        {picked === 'mix' && 'cx' in works && (
          <motion.div className="absolute inset-0 z-10" style={{ transformOrigin: `${works.cx}px ${works.cy}px` }}
            initial={still ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1, rotate: go ? 720 : 0 }}
            transition={go ? { rotate: { duration: RUN.mix.spin, ease: [0.45, 0, 0.55, 1] } } : { delay: still ? 0 : 0.6, type: 'spring', stiffness: 300, damping: 20 }}>
            <div className="absolute rounded-full" aria-label="Mixing drum"
              style={{ left: works.cx - works.r, top: works.cy - works.r, width: works.r * 2, height: works.r * 2, border: `4px solid ${side}`, background: `color-mix(in srgb, ${face} 22%, var(--color-card))` }}>
              {[0, 1, 2, 3, 4, 5].map(b => (
                <span key={b} className="absolute h-1.5 w-1.5 rounded-full" style={{ background: side, left: works.r - 5 + (works.r - 7) * Math.cos((b * Math.PI) / 3), top: works.r - 5 + (works.r - 7) * Math.sin((b * Math.PI) / 3) }} />
              ))}
            </div>
            {riders}
          </motion.div>
        )}
        {picked === 'mix' && 'cx' in works && (
          <svg className="pointer-events-none absolute left-0 top-0" width={w} height={stageH + CHUTE} aria-hidden>
            <path d={`M ${works.cx - 10} ${works.cy + works.r - 2} L ${works.cx + 10} ${works.cy + works.r - 2} L ${works.cx + 6} ${stageH + 4} L ${works.cx - 6} ${stageH + 4} Z`} fill={side} opacity={0.7} />
          </svg>
        )}
        {picked === 'flip' && 'rr' in works && (
          <motion.svg className="pointer-events-none absolute left-0 top-0" width={w} height={stageH} aria-label="Loop of track"
            initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: still ? 0 : 0.6 }}>
            <path d={`M ${works.a - 24} ${works.y1} H ${works.b} A ${works.rr} ${works.rr} 0 0 1 ${works.b} ${works.y2} H ${works.a - 24}`}
              fill="none" stroke={`color-mix(in srgb, ${face} 35%, transparent)`} strokeWidth={34} strokeLinecap="round" />
            <path d={`M ${works.a - 24} ${works.y1} H ${works.b} A ${works.rr} ${works.rr} 0 0 1 ${works.b} ${works.y2} H ${works.a - 24}`}
              fill="none" stroke={side} strokeWidth={2} strokeDasharray="5 5" strokeLinecap="round" />
            <text x={works.a - 34} y={works.y1 + 4} fill={side} className="text-[13px] font-extrabold">→</text>
            <text x={works.a - 34} y={works.y2 + 4} fill={side} className="text-[13px] font-extrabold">←</text>
          </motion.svg>
        )}
        {picked === 'flip' && riders}
        {picked === 'hide' && 'winX' in works && <>
          <motion.div className="absolute rounded-full" aria-label="Belt" initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: still ? 0 : 0.6 }}
            style={{ left: works.belt[0], width: works.belt[1] - works.belt[0], top: works.y + works.winH / 2 - 2, height: 9, background: side }}>
            <span className="absolute -left-1 -top-1 h-4 w-4 rounded-full border-2 bg-card" style={{ borderColor: side }} />
            <span className="absolute -right-1 -top-1 h-4 w-4 rounded-full border-2 bg-card" style={{ borderColor: side }} />
          </motion.div>
          {riders}
          {done && (() => {
            const xs = works.winX, T0 = RUN.hide.close, st = RUN.hide.step
            const ts = [0, T0, ...xs.slice(1).flatMap((_, j) => [T0 + j * st + st * 0.55, T0 + (j + 1) * st])], vs = [xs[0], xs[0], ...xs.slice(1).flatMap((x, j) => [xs[j], x])]
            const T = T0 + (xs.length - 1) * st + 0.01
            ts.push(T); vs.push(xs[xs.length - 1])
            return (
              <motion.div className="pointer-events-none absolute left-0 z-20 rounded-xl" aria-label="Window"
                style={{ top: works.y - works.winH / 2, width: works.winW, height: works.winH, border: `3px solid ${PALETTE.sun[1]}`, boxShadow: `0 0 0 3px color-mix(in srgb, ${PALETTE.sun[0]} 40%, transparent)` }}
                initial={go ? { x: xs[0], opacity: 0 } : false}
                animate={go ? { x: vs, opacity: ts.map(t => (t < T0 ? 0 : 1)) } : { x: xs[xs.length - 1], opacity: 1 }}
                transition={go ? { duration: T, times: ts.map(t => t / T), ease: 'easeInOut' } : { duration: 0 }} />
            )
          })()}
        </>}

        {/* The chute and the answer boxes. */}
        <svg className="pointer-events-none absolute left-0" style={{ top: stageH }} width={w} height={CHUTE} aria-hidden>
          <path d={`M ${box.x(0) - 30} 2 H ${box.x(n - 1) + 30} L ${box.x(n - 1) + 18} ${CHUTE - 2} H ${box.x(0) - 18} Z`} fill="var(--color-line)" opacity={0.6} />
        </svg>
        <motion.div key={shake} onClick={onBack} animate={shake && !still ? { x: [0, -8, 8, -5, 0] } : {}} transition={{ duration: 0.35 }}
          className="absolute inset-x-0" style={{ top: stageH + CHUTE, height: BH * box.s }} aria-label="Answer">
          {shown.map((ch, k) => {
            const [bf, bs, bt] = ch && !done ? PALETTE.mint : PALETTE.white
            return (
              <div key={k} className="absolute top-0 grid place-items-center rounded-xl font-display text-2xl font-bold"
                style={{ left: box.x(k) - (BW * box.s) / 2, width: BW * box.s, height: BH * box.s, background: bf, color: bt, boxShadow: `0 4px 0 ${bs}`, border: ch && !done ? '2px solid transparent' : '2px solid var(--color-line)' }}>
                <AnimatePresence>{ch && (
                  <motion.span key={ch + k} initial={still ? false : { y: -24, opacity: 0 }} animate={{ y: 0, opacity: done ? 0.3 : 1 }} exit={still ? undefined : { y: -40, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 600, damping: 24 }}>{ch}</motion.span>
                )}</AnimatePresence>
              </div>
            )
          })}
        </motion.div>
        <Cough n={cough} w={w} still={still} />
      </div>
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
