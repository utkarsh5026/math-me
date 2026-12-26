import type { ReactNode, RefObject } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Pal } from './Pal'
import { Icon } from './icons'
import { colOf, COLS, rowOf, VOICES, type Part } from '../lib/patternBand'
import './patternBand.css'

/**
 * The Band's pieces, shared by the game (src/pages/Pattern.tsx) and its How to
 * play: the stage with the players, and the board of pads. A pad that is awake
 * has a face and sings when the beat reaches it; a player hops on its notes.
 */

/** ready: before a run. count: a part is about to play. show: it plays. recall: tap it back. lock: it just joined. song: the song is whole. over: out of hearts. */
export type BandPhase = 'ready' | 'count' | 'show' | 'recall' | 'lock' | 'song' | 'over'

const STAGE_TONES: Tone[] = ['coral', 'violet', 'orange', 'sky', 'sun', 'pink', 'mint', 'lime']
const LINE_TONES: Tone[] = ['pink', 'orange', 'sun', 'lime', 'mint', 'sky', 'lilac', 'coral', 'violet']
/** Each line of a part has its own candy colour, and each part a set of its own. */
const toneFor = (voice: number, row: number): Tone => LINE_TONES[(row * 2 + voice * 3) % LINE_TONES.length]

function Player({ voice, mood, size }: { voice: number; mood: 'awake' | 'look' | 'found' | 'fall'; size: number }) {
  return <Pal to={`/${VOICES[voice].id}-player`} tone={STAGE_TONES[voice]} size={size} mood={mood} />
}

function Lights({ bright }: { bright: number }) {
  return (
    <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 360 120" preserveAspectRatio="none">
      {[60, 180, 300].map((x, i) => (
        <g key={x} transform={`translate(${x} -6)`}><path className="pb-beam" style={{ animationDelay: `${-i * 1.7}s`, transition: 'opacity .3s' }} d="M0 0L-38 130H38z" fill={PALETTE[(['pink', 'sun', 'sky'] as const)[i]][0]} opacity={bright} /></g>
      ))}
    </svg>
  )
}

const STAGE = { background: 'linear-gradient(#1a1240,#4a2fc4)' }

/** Before a run: some of the band warming up. */
export function WarmUp() {
  return (
    <div aria-hidden className="relative overflow-hidden rounded-3xl px-2 pb-3 pt-5" style={{ ...STAGE, boxShadow: '0 5px 0 #1a1240' }}>
      <Lights bright={0.26} />
      <div className="relative flex items-end justify-around">
        {[0, 1, 2, 5, 3].map((v, i) => <span key={v} className="pb-sway block" style={{ animationDelay: `${-i * 0.47}s`, animationDuration: `${1.1 + (i % 3) * 0.2}s` }}><Player voice={v} mood={i % 2 ? 'found' : 'awake'} size={56} /></span>)}
      </div>
    </div>
  )
}

/** The band. Whoever is still to come is a shadow; the one being learned waits in half light; everyone else hops on their own notes. */
export function Stage({ parts, at, phase, col }: { parts: readonly Part[]; at: number; phase: BandPhase; col: number }) {
  const reduce = !!useReducedMotion()
  const done = phase === 'lock' || phase === 'song', size = parts.length > 4 ? 52 : 58
  return (
    <div className="relative overflow-hidden rounded-t-3xl px-1 pt-3" style={STAGE} role="img"
      aria-label={`On stage: ${parts.slice(0, at + (done ? 1 : 0)).map(p => VOICES[p.voice].name).join(', ') || 'nobody yet'}. ${done ? '' : `${VOICES[parts[at].voice].name} next.`}`}>
      <Lights bright={phase === 'song' ? 0.42 : done ? 0.32 : 0.16} />
      <div aria-hidden className="relative flex items-end justify-around">
        {parts.map((p, i) => {
          const here = i < at || (i === at && done), now = i === at && !done
          const hit = here && p.answer.some(x => colOf(x) === col)
          return (
            <div key={p.voice} className="flex flex-col items-center">
              <motion.div initial={false} animate={reduce ? { opacity: here || now ? 1 : 0.35 } : { y: hit ? -9 : 0, scaleY: hit ? 1.05 : here ? 0.97 : 1, opacity: here || now ? 1 : 0.35 }}
                transition={{ type: 'spring', stiffness: 700, damping: 16 }} style={{ filter: here ? 'none' : now ? 'brightness(.55)' : 'brightness(0)', transformOrigin: '50% 100%' }}>
                {/* Joining is a drop from above, onto the stage. */}
                <motion.div key={here ? 'in' : 'out'} initial={here && !reduce ? { y: -90, rotate: -20 } : false} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                  <Player voice={p.voice} size={size} mood={phase === 'over' && i === at ? 'fall' : hit ? 'found' : now ? 'look' : 'awake'} />
                </motion.div>
              </motion.div>
              <div className="mb-2 mt-1 rounded-lg px-1.5 py-1" style={{ background: '#1a1240cc' }}><MiniPart part={p} on={here} col={col} /></div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** A part's pattern, tiny, under its player: what has been built so far. */
function MiniPart({ part, on, col }: { part: Part; on: boolean; col: number }) {
  return (
    <svg width={48} height={part.rows * 6} viewBox={`0 0 ${COLS * 6} ${part.rows * 6}`} className="block">
      {Array.from({ length: COLS * part.rows }, (_, x) => {
        const lit = on && part.answer.includes(x)
        return <rect key={x} x={colOf(x) * 6 + 0.7} y={rowOf(x) * 6 + 0.7} width={4.6} height={4.6} rx={1.4} fill={lit ? (colOf(x) === col ? '#fff' : PALETTE[toneFor(part.voice, rowOf(x))][0]) : '#ffffff1f'} />
      })}
    </svg>
  )
}

/**
 * The board: a line for each drum or pitch, eight beats across. `look` is which
 * showing this is; in the first, pads light as the beat (`col`) reaches them.
 * The page moves the beat's line itself through `line`; without it (How to
 * play, the results) the line steps from beat to beat.
 */
export function Board({ part, phase, look = 0, col, found, out = [], line, onTap, onHear, aim }: {
  part: Part; phase: BandPhase; look?: number; col: number; found: readonly number[]; out?: readonly number[]
  line?: RefObject<HTMLDivElement | null>; onTap?: (x: number) => void; onHear?: (row: number) => void; aim?: (x: number) => (el: HTMLElement | null) => void
}) {
  const reduce = !!useReducedMotion()
  const ears = part.twist === 'ears' && phase !== 'over' && phase !== 'song', active = phase === 'recall', still = phase === 'over'
  return (
    <div className="flex gap-1">
      {ears && onHear && (
        <div className="grid shrink-0" style={{ gridTemplateRows: `repeat(${part.rows}, 1fr)`, width: 32 }}>
          {Array.from({ length: part.rows }, (_, r) => (
            <motion.button key={r} type="button" aria-label={`Hear line ${r + 1}`} onClick={() => onHear(r)} whileTap={{ scale: 0.8 }} className="grid place-items-center" style={{ color: PALETTE[toneFor(part.voice, r)][0] }}><Icon name="volume" size={20} /></motion.button>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1" role="group" aria-label={`${VOICES[part.voice].name}: ${part.rows} lines of ${COLS} beats`}>
        {!still && (
          <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl">
            <div ref={line} className="absolute inset-y-0 left-0" style={{ width: `${100 / COLS}%`, borderRight: '3px solid #ffffff8c', background: 'linear-gradient(90deg,#ffffff00,#ffffff33)', ...(line ? {} : { transform: `translateX(${(col - 0.4) * 100}%)` }) }} />
          </div>
        )}
        <div className="relative grid" style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}>
          {Array.from({ length: part.rows * COLS }, (_, x) => {
            const r = rowOf(x), c = colOf(x), [face, side] = PALETTE[toneFor(part.voice, r)]
            const showing = phase === 'show' && !ears && (look > 0 || c <= col)
            const grump = part.grumps.includes(x) && (showing || phase === 'lock' || still)
            const mine = found.includes(x), missed = still && part.answer.includes(x) && !mine, bad = out.includes(x) && phase !== 'song'
            // A whole song sets the board dancing: a wave of light runs through it on the beat.
            const wave = phase === 'song' && (c + r + col) % 4 === 0
            const on = mine || wave || (showing && part.shown.includes(x)), sing = (on || grump) && c === col && !still
            return (
              <div key={x} className="p-[5%]" style={{ aspectRatio: '1' }}>
                <motion.button ref={aim?.(x)} type="button" disabled={!active} tabIndex={active ? 0 : -1} onClick={() => onTap?.(x)} aria-label={`Line ${r + 1}, beat ${c + 1}${mine ? ', found' : bad ? ', not in it' : ''}`}
                  className="relative block h-full w-full rounded-[26%] disabled:cursor-default" initial={false}
                  animate={reduce ? { opacity: on || grump || missed || bad ? 1 : 0.3 }
                    : bad ? { x: [0, -4, 4, -2, 0], opacity: 0.75, scale: 0.86, y: 0 }
                    : { x: 0, opacity: on || grump || missed ? 1 : active ? 0.38 : 0.26, scale: sing ? 1.16 : on || grump ? 1 : 0.9, y: sing ? -3 : 0 }}
                  whileTap={active && !reduce ? { scale: 0.82 } : undefined}
                  transition={bad ? { duration: 0.3 } : { type: 'spring', stiffness: 700, damping: 18 }}
                  style={{ background: bad ? '#5b4a94' : grump ? '#8a7fb5' : face, boxShadow: on ? `0 3px 0 ${side}, 0 0 ${sing ? 24 : 12}px ${face}` : grump ? '0 3px 0 #5b4a94' : bad ? 'none' : `0 3px 0 ${side}` }}>
                  {/* The two big beats carry a dot, so the eye has somewhere to hold on to. */}
                  {!on && !grump && !missed && !bad && c % 4 === 0 && <span aria-hidden className="absolute left-1/2 top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" />}
                  {(on || grump) && <PadFace open={sing} grump={grump} blink={(x * 7) % 5} />}
                  {bad && <svg aria-hidden viewBox="0 0 24 24" className="absolute inset-0 h-full w-full"><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" /></svg>}
                  {missed && <span aria-hidden className="absolute inset-[6%] rounded-[24%] border-[2.5px] border-dashed border-white" />}
                </motion.button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function PadFace({ open, grump, blink }: { open: boolean; grump: boolean; blink: number }) {
  const ink = '#2a1f5c'
  return (
    <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 h-full w-full">
      <g className="pb-blink" style={{ animationDelay: `${-blink * 0.8}s` }}><circle cx="13" cy="17" r="3.2" fill={ink} /><circle cx="27" cy="17" r="3.2" fill={ink} /></g>
      {grump ? <path d="M8 10l8 4M32 10l-8 4M14 29q6-6 12 0" stroke={ink} strokeWidth="2.8" strokeLinecap="round" fill="none" />
        : open ? <ellipse cx="20" cy="27" rx="4.6" ry="5.4" fill={ink} /> : <path d="M14 25q6 5.500 12 0" stroke={ink} strokeWidth="2.8" strokeLinecap="round" fill="none" />}
    </svg>
  )
}

/** The dark panel the board sits on. `alone` when there is no stage on top of it. */
export function Panel({ alone = false, children }: { alone?: boolean; children: ReactNode }) {
  return <div className={`relative p-2 pt-3 ${alone ? 'rounded-3xl' : 'rounded-b-3xl'}`} style={{ background: '#2a1f5c', boxShadow: '0 5px 0 #1a1240' }}>{children}</div>
}
