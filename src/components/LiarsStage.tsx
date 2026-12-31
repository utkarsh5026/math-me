import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { NAMES } from '../lib/liars'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { PEOPLE } from './liarsCast'
import { Choice } from './LiarsPieces'
import { LiarsShow, type Tell } from './liarsShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/**
 * Liars' gallery on a page: the canvas its show runs on (liarsShow.ts), a real
 * button over each person, their speech bubble and the Honest / Liar choice.
 * Shared by the game, its How to play and the chain on the results screen.
 *
 * It only draws. The page owns the game and hands over what has been proven;
 * this never sees the board's answer, so it can't let anybody look guilty.
 */

/** What somebody says: their line after a mark, "Prove it!" to an unproven one, "Nope!" to a wrong one, or their clue again. */
export type Say = { cell: number; kind: 'honest' | 'liar' | 'unproven' | 'wrong' | 'clue'; text: string; n: number }
/** Everyone is found: who, in the order they were proven, their clues for the cards, and the stars. */
export interface End { order: readonly number[]; cards: readonly string[]; stars: number }

/** A yawn or a whisper is heard at most this often, in ms: company, not noise. */
const HUSH = 6000
let heard = 0
/** What the show's own moments sound like. What people say in their bubbles is the page's. */
function hear(e: Tell, n = 0) {
  if (e === 'halo' || e === 'horns') buzz(12)
  if (e === 'nope') buzz()
  if (!mayPlay()) return
  if (e === 'whisper' || e === 'yawn' || e === 'sneeze') {
    if (performance.now() - heard < HUSH) return
    heard = performance.now()
    if (e === 'whisper') sfx.liarsWhisper(); else if (e === 'yawn') sfx.liarsYawn(n); else sfx.liarsSneeze()
  } else if (e === 'halo') sfx.liarsHalo(n)
  else if (e === 'horns') sfx.liarsSly(n)
  else if (e === 'look') sfx.liarsLook()
  else if (e === 'prove') sfx.liarsHmm()
  else if (e === 'nope') sfx.wrong()
  else if (e === 'slide') sfx.liarsSlide(n)
  else if (e === 'card') sfx.liarsFlick()
  else if (e === 'ahh') sfx.liarsAhh(n)
}

export interface LiarsStageProps {
  rows: number
  cols: number
  /** What has been proven: -1 not yet, 0 honest, 1 a liar. */
  marks: ArrayLike<number>
  /** Right marks in a row. */
  run?: number
  sel?: number | null
  say?: Say | null
  /** Who a pointed clue speaks of, and who said it. A new object points again. */
  point?: { ids: readonly number[]; by: number } | null
  /** Set once everyone is found, to play the end. */
  end?: End | null
  /** The end has been played, or somebody tapped to skip it. */
  onEnd?: () => void
  onTap?: (i: number) => void
  onPick?: (i: number, liar: boolean) => void
  /** A number on somebody's corner: their place in the chain. */
  badge?: (i: number) => number | null
  /** Who hops: they are being counted. */
  hop?: number | null
  /** Lets How to play's ghost hand point at a person or at a button of the choice. */
  aim?: (target: `p${number}` | 'honest' | 'liar') => (el: HTMLElement | null) => void
  /** Everyone is there already. */
  quick?: boolean
  /** Nothing moves (How to play is open on top). */
  held?: boolean
  /** A picture of the game: silent, nothing to tap, and it doesn't follow the phone's tilt. */
  demo?: boolean
}

const BUBBLE = { honest: 'bg-mint-l text-ink', liar: 'bg-coral-l text-ink', wrong: 'bg-coral text-white', unproven: 'bg-card text-muted', clue: 'bg-card text-ink' } as const
const noop = () => {}

export default function LiarsStage({ rows, cols, marks, run = 0, sel = null, say = null, point = null, end = null, onEnd, onTap, onPick, badge, hop = null, aim, quick, held = false, demo = false }: LiarsStageProps) {
  const calm = !!useReducedMotion(), night = useTheme() === 'dark'
  const show = useRef<LiarsShow | null>(null), hold = useRef(held), cv = useShow(show, hold), spots = useMemo(() => LiarsShow.spots(rows, cols), [rows, cols])
  const [over, setOver] = useState(false), ended = useRef(onEnd), quiet = useRef(demo)
  useEffect(() => { hold.current = held; ended.current = onEnd })
  const tilt = useTilt(at => { if (show.current && !demo) show.current.tilt = at }, calm || demo)

  // One show for as long as the board is on the page. The page gives a new board a new stage (`key`).
  useEffect(() => {
    const s = new LiarsShow({ rows, cols, marks, night, calm, quick, busy: demo ? 0.4 : 1, make: makeCanvas, tell: (e, n) => { if (!quiet.current) hear(e, n) } })
    show.current = s
    // The names are painted, so they wait for their letters.
    void document.fonts?.ready.then(() => s.relabel())
    return () => { if (show.current === s) show.current = null }
    // Everything that happens to a board after it is dealt is handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, cols, calm])
  useEffect(() => { if (show.current) show.current.night = night }, [night])
  useEffect(() => { show.current?.choose(sel) }, [sel])
  useEffect(() => {
    const s = show.current
    if (!s) return
    const fresh = Array.from(marks).flatMap((m, i) => (m !== s.marks[i] ? [i] : []))
    if (!fresh.length) return
    if (fresh.length === 1 && s.marks[fresh[0]] === -1) s.right(fresh[0], marks[fresh[0]] as 0 | 1, run)
    else s.reset(marks)
    // `run` only matters at the moment somebody is marked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks])
  useEffect(() => { if (say?.kind === 'unproven') show.current?.unproven(say.cell); else if (say?.kind === 'wrong') show.current?.wrong(say.cell) }, [say])
  useEffect(() => { show.current?.point(point ? point.ids : null, point?.by) }, [point])
  useEffect(() => { if (hop !== null) show.current?.hop(hop) }, [hop])
  useEffect(() => {
    if (!end || !show.current) return
    setOver(true)
    const secs = show.current.solve(end.order, end.cards, end.stars), t = setTimeout(() => ended.current?.(), (secs + (end.stars === 3 ? 1.3 : 0.8)) * 1000)
    return () => clearTimeout(t)
  }, [end])

  const look = (i: number | null) => { if (show.current) show.current.aim(i) }
  const word = (i: number) => (marks[i] === 0 ? 'honest' : marks[i] === 1 ? 'liar' : 'not marked')
  const bubble = say && spots.at[say.cell], live = !demo && !!onTap
  return (
    <div className="relative mx-auto w-full max-w-[min(430px,64svh)] select-none">
      <canvas ref={cv} aria-hidden className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: spots.ratio }} />
      <div role="group" aria-label={`${rows} ${rows === 1 ? 'row' : 'rows'} of ${cols} people`} className="absolute inset-0" onClick={() => { if (over) ended.current?.() }}
        onPointerMove={e => { if (e.pointerType !== 'mouse' || demo || calm || !show.current) return; const r = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 } }}
        onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilt = null }}>
        {spots.at.map((at, i) => (
          <Fragment key={i}>
            <button type="button" ref={aim?.(`p${i}`)} className={`absolute rounded-2xl ${live && !over ? '' : 'pointer-events-none'}`} style={at.box} disabled={!live || over} onClick={() => onTap?.(i)} aria-pressed={sel === i}
              aria-label={`${NAMES[i]}, ${PEOPLE[i].says}, ${word(i)}`}
              onPointerEnter={e => { if (e.pointerType === 'mouse') look(i) }} onPointerLeave={() => look(null)}
              onFocus={e => { if (e.currentTarget.matches(':focus-visible')) look(i) }} onBlur={() => look(null)} />
            <div className="absolute z-20 h-0 w-0" style={{ left: `${Math.min(83, Math.max(17, at.x))}%`, top: at.foot }}>
              <Choice open={sel === i} onPick={liar => (onPick ?? noop)(i, liar)} still={calm} aim={sel === i && aim ? liar => aim(liar ? 'liar' : 'honest') : undefined} />
            </div>
            <AnimatePresence>
              {badge?.(i) != null && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
                className="num pointer-events-none absolute z-10 -ml-2 -mt-1 grid size-6 place-items-center rounded-full bg-violet text-xs font-bold text-white shadow-[0_2px_0_#4a2fc4]" style={{ left: at.box.left, top: at.box.top }}>{badge(i)}</motion.span>}
            </AnimatePresence>
          </Fragment>
        ))}
      </div>
      <AnimatePresence>
        {say && bubble && (
          <motion.div key={say.n} role="status" initial={calm ? false : { y: 10, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1, rotate: say.kind === 'liar' ? -3 : 0 }} exit={{ opacity: 0, scale: 0.9 }}
            transition={{ type: 'spring', stiffness: 560, damping: 20 }} className="pointer-events-none absolute z-30 flex h-0 w-44 items-end justify-center" style={{ left: `calc(${Math.min(76, Math.max(24, bubble.x))}% - 88px)`, top: bubble.head }}>
            <span className={`rounded-2xl px-3 py-1.5 text-center font-display text-sm font-bold leading-tight shadow-[0_3px_0_var(--color-side)] ${BUBBLE[say.kind]}`}>{say.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
      {tilt.can && <button type="button" onClick={() => void tilt.toggle()} className="absolute -bottom-2.5 right-2 z-10 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</button>}
    </div>
  )
}
