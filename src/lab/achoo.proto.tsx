import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, Tile, type Tone } from '../components/ui'
import { blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { useImmersive } from '../lib/immersive'
import { starsFor } from '../lib/puzzle'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { aim, free, next, run, saver, solve, STEP, type Board, type Sneeze } from './achoo.logic'

/**
 * Prototype: Achoo. Creatures sneeze in order and each sneeze blows whoever it
 * hits back a square. Nudge them first, then press Go. Three looks, one game:
 *
 * A. Picnic: loud slapstick on a blanket, with a queue of who sneezes next.
 * B. Comic: every sneeze becomes a panel under the board. Tap a panel to look
 *    at that moment again, so a wet cake explains itself.
 * C. Candles: a calm night party. The cakes light the room, and a sneeze that
 *    reaches one blows its candle out.
 */
type Look = 'Picnic' | 'Comic' | 'Candles'
const LOOKS: readonly Look[] = ['Picnic', 'Comic', 'Candles']

/** Real boards from a random search: on each, every shortest answer that forgets the blow-back gets a cake wet. */
const BOARDS: readonly Board[] = [
  { name: 'Easy', n: 5, pos: [7, 8, 18], dir: [1, 2, 0], cakes: [13, 0], blocks: [23, 16, 5], par: 1 },
  { name: 'Medium', n: 5, pos: [5, 16, 11, 7], dir: [1, 0, 2, 2], cakes: [1, 9, 12], blocks: [3, 23, 8], par: 2 },
  { name: 'Hard', n: 6, pos: [12, 24, 20, 13, 15], dir: [1, 2, 0, 0, 2], cakes: [8, 21, 0, 1, 25], blocks: [3, 2, 19, 23], par: 4 },
]
const CAST = ['Pig', 'Elephant', 'Frog', 'Bear', 'Mouse'] as const
const TONES: readonly Tone[] = ['pink', 'sky', 'lime', 'orange', 'lilac']
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1]
const INK = '#2a1f5c', WAY = ['up', 'right', 'down', 'left']

// ---------- proposed sounds (they move into sfx when the game is built) ----------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  if (!getData().sound) return
  ctx ??= new AudioContext()
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02)
}
/** Each creature's voice: the elephant is low, the mouse is high. */
const VOICE = [330, 196, 392, 262, 587]
const snd = {
  /** A nudge: a soft two-step shuffle. */
  nudge() { tone(300, 0, 0.05, 'triangle', 0.09, 380); tone(380, 0.055, 0.05, 'triangle', 0.07, 470) },
  /** "Ah… ah…": two rising breaths in the creature's own voice. */
  breathe(i = 0) { const f = VOICE[i]; tone(f, 0, 0.11, 'triangle', 0.08, f * 1.25); tone(f * 1.2, 0.14, 0.14, 'triangle', 0.1, f * 1.7) },
  /** "CHOO!": a fast fall in the same voice over a low thump. */
  choo(i = 0) { const f = VOICE[i]; tone(f * 3, 0, 0.16, 'sawtooth', 0.045, f * 0.8); tone(f * 1.6, 0, 0.12, 'triangle', 0.12, f * 0.7); tone(130, 0, 0.1, 'sine', 0.18, 60) },
  /** Candles only: a flame goes out, a breathy little sigh. */
  out() { tone(1400, 0, 0.18, 'sine', 0.05, 300); tone(220, 0.1, 0.25, 'sine', 0.09, 130) },
}
const SOUNDS: readonly [string, () => void][] = [['New: nudge', snd.nudge], ['New: ah… ah… (pig)', () => snd.breathe(0)], ['New: CHOO (pig)', () => snd.choo(0)], ['New: CHOO (elephant)', () => snd.choo(1)],
  ['New: CHOO (mouse)', () => snd.choo(4)], ['New: candle out', snd.out], ['Reused: blown back', sfx.boing], ['Reused: blown, but stuck', sfx.bump], ['Reused: cake splat', sfx.squelch], ['Reused: all dry', sfx.win], ['Reused: on par', sfx.par]]

// ---------- the game ----------
type Phase = 'set' | 'run' | 'oops' | 'won'
type Stage = 'breathe' | 'blow' | 'land'
const BREATHE = 300, LAND = 340
const flight = (s: Sneeze) => 80 + s.cells.length * 45

function useGame(b: Board, look: Look) {
  const reduce = !!useReducedMotion()
  const [pos, setPos] = useState<number[]>([...b.pos])
  const [hist, setHist] = useState<number[][]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [phase, setPhase] = useState<Phase>('set')
  const [beat, setBeat] = useState<{ k: number; stage: Stage }>({ k: 0, stage: 'breathe' })
  /** The setup the last Go ran from, kept so its panels stay readable afterwards. */
  const [last, setLast] = useState<number[] | null>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const [wetGo, setWetGo] = useState(false)
  const [msg, setMsg] = useState('')
  const chain = useMemo(() => (last ? run(b, last) : null), [b, last])
  const N = b.pos.length

  const go = useCallback((from?: number[]) => {
    if (phase !== 'set') return
    if (from) setPos(from)
    setLast(from ?? pos); setPeek(null); setSel(null); setMsg(''); setBeat({ k: 0, stage: 'breathe' }); setPhase('run')
  }, [phase, pos])

  const settle = useCallback(() => {
    if (!chain) return
    setBeat({ k: N - 1, stage: 'land' })
    if (chain.wet.length) { setPhase('oops'); setWetGo(true); buzz(80) }
    else { setPhase('won'); if (hist.length <= b.par && !wetGo) sfx.par(); else sfx.win(); buzz(60); if (!reduce && look !== 'Candles') blast(0.8) }
  }, [chain, N, hist.length, b.par, wetGo, reduce, look])

  // The chain plays itself: breathe in, blow, land, next creature.
  useEffect(() => {
    let id = 0
    const after = (ms: number, f: () => void) => { id = window.setTimeout(f, ms) }
    if (phase === 'run' && chain) {
      const s = chain.sneezes[beat.k]
      if (beat.stage === 'breathe') { snd.breathe(beat.k); after(BREATHE, () => setBeat({ k: beat.k, stage: 'blow' })) }
      else if (beat.stage === 'blow') { snd.choo(beat.k); after(flight(s), () => setBeat({ k: beat.k, stage: 'land' })) }
      else {
        if (s.hit === 'cake') { if (look === 'Candles') snd.out(); else sfx.squelch(); buzz(40) } else if (s.hit === 'creature') { if (s.to !== s.at) sfx.boing(); else sfx.bump() } else if (s.hit === 'block') sfx.bump()
        after(LAND, () => { if (beat.k + 1 < N) setBeat({ k: beat.k + 1, stage: 'breathe' }); else settle() })
      }
    }
    if (phase === 'oops' && chain) after(1100, () => {
      const k = chain.wet[0]
      setPhase('set'); setPeek(look === 'Comic' ? k : null)
      setMsg(`Sneeze ${k + 1} ${look === 'Candles' ? 'blew out a candle' : 'got a cake'}. ${look === 'Comic' ? 'Tap a panel to look back, then nudge again.' : 'Everyone is back where you put them.'}`)
    })
    return () => clearTimeout(id)
  }, [phase, beat, chain, N, look, settle])

  const nudge = (i: number, d: number) => {
    if (phase !== 'set') return
    const to = next(b.n, pos[i], d)
    setPeek(null); setSel(i)
    if (!free(b, pos, to)) { sfx.bump(); buzz(8); return }
    snd.nudge(); setMsg(''); setHist(h => [...h, pos]); setPos(pos.map((p, k) => (k === i ? to! : p)))
  }
  const undo = () => { if (phase !== 'set' || !hist.length) return; sfx.tap(); setPeek(null); setMsg(''); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)) }
  const reset = () => { setPos([...b.pos]); setHist([]); setSel(null); setPhase('set'); setLast(null); setPeek(null); setWetGo(false); setMsg('') }
  const pick = (i: number | null) => { if (phase !== 'set') return; sfx.tap(); setPeek(null); setSel(s => (s === i ? null : i)) }
  /** Prototype only: walk to a par answer and play it. */
  const showPar = () => {
    if (phase !== 'set') return
    const s = solve(b, b.pos, b.par)
    if (!s) return
    const { path, pos: end } = s.ends[0]
    setHist(path.slice(0, -1)); go(end)
  }

  // What the board shows right now.
  const playing = phase !== 'set' && chain !== null
  const shown = peek !== null && chain ? chain.at[peek] : playing ? chain.at[beat.stage === 'land' ? beat.k + 1 : beat.k] : pos
  const wet = new Set(playing ? chain.sneezes.filter((s, i) => s.hit === 'cake' && (i < beat.k || (i === beat.k && beat.stage === 'land'))).map(s => s.at!) : [])
  const now = playing && phase === 'run' ? chain.sneezes[beat.k] : null
  const stars = starsFor(hist.length, b.par, wetGo)
  return { b, look, reduce, pos, shown, wet, now, sel, phase, beat, chain, peek, setPeek, wetGo, msg, stars, nudges: hist.length, go, skip: settle, nudge, undo, reset, pick, showPar }
}
type Game = ReturnType<typeof useGame>

// ---------- pieces ----------
type Act = 'calm' | 'breathe' | 'blow' | 'hit' | 'happy'

/** Noses, drawn pointing up from the middle of a 100-unit square; the whole nose turns to face the way it sneezes. */
function Nose({ i, line }: { i: number; line: string }) {
  const t = TONES[i], w = { stroke: line, strokeWidth: 4, strokeLinejoin: 'round' as const }
  if (i === 0) return <g><rect x="35" y="2" width="30" height="25" rx="11" fill="#ffc0d8" {...w} /><circle cx="44" cy="13" r="3.4" fill={line} /><circle cx="56" cy="13" r="3.4" fill={line} /></g>
  if (i === 1) return <g><path d="M39 32V8q0-10 11-10t11 10v24z" fill={face(t)} {...w} /><path d="M41 13h18M41 22h18" stroke={line} strokeWidth="3" /></g>
  if (i === 2) return <g><path d="M34 28Q34 2 50 2t16 26z" fill="#dcfac0" {...w} /><circle cx="45" cy="11" r="2.8" fill={line} /><circle cx="55" cy="11" r="2.8" fill={line} /></g>
  if (i === 3) return <g><rect x="33" y="4" width="34" height="27" rx="13" fill="#ffe0c4" {...w} /><ellipse cx="50" cy="9" rx="10" ry="7" fill={line} /></g>
  return <g><path d="M36 30L50 0l14 30z" fill="#e8e0ff" {...w} /><circle cx="50" cy="5" r="7" fill="#ff8fb8" {...w} /><path d="M38 20L24 16M62 20l14-4" stroke={line} strokeWidth="2.5" strokeLinecap="round" /></g>
}
function Ears({ i, line }: { i: number; line: string }) {
  const t = TONES[i], w = { stroke: line, strokeWidth: 4, strokeLinejoin: 'round' as const, fill: face(t) }
  if (i === 0) return <><path d="M22 34L18 10l22 10z" {...w} /><path d="M78 34l4-24-22 10z" {...w} /></>
  if (i === 1) return <><ellipse cx="16" cy="48" rx="15" ry="20" {...w} /><ellipse cx="84" cy="48" rx="15" ry="20" {...w} /></>
  if (i === 2) return <><circle cx="29" cy="22" r="12" {...w} /><circle cx="71" cy="22" r="12" {...w} /></>
  if (i === 3) return <><circle cx="24" cy="24" r="12" {...w} /><circle cx="76" cy="24" r="12" {...w} /></>
  return <><circle cx="20" cy="26" r="16" {...w} /><circle cx="80" cy="26" r="16" {...w} /></>
}
function Creature({ i, d, act, look, badge = true }: { i: number; d: number; act: Act; look: Look; badge?: boolean }) {
  const t = TONES[i], line = look === 'Comic' ? INK : side(t), [dy, dx] = STEP[d], ex = dx * 9, ey = dy * 7 + (d === 0 ? 8 : d === 2 ? -6 : -2)
  const shut = act === 'blow' || act === 'happy'
  return (
    <g>
      <ellipse cx="50" cy="90" rx="30" ry="5" fill="#000" opacity=".16" />
      <Ears i={i} line={line} />
      <circle cx="50" cy="52" r="33" fill={face(t)} stroke={line} strokeWidth={look === 'Comic' ? 5 : 4} />
      <motion.g initial={false} animate={{ scale: act === 'breathe' ? 1.25 : act === 'blow' ? 0.9 : 1 }} style={{ transformOrigin: '50px 52px' }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
        <g transform={`rotate(${d * 90} 50 52)`}><Nose i={i} line={line} />{badge && <path d="M38-3h24L50-15z" fill={look === 'Candles' ? '#fff' : INK} stroke={look === 'Candles' ? INK : '#fff'} strokeWidth="3" strokeLinejoin="round" paintOrder="stroke" />}</g>
      </motion.g>
      {[38, 62].map(x => shut
        ? <path key={x} d={act === 'happy' ? `M${x + ex - 6} ${52 + ey}q6-8 12 0` : `M${x + ex - 6} ${47 + ey}l12 ${x < 50 ? 5 : 0}M${x + ex - 6} ${53 + ey}l12 ${x < 50 ? 0 : -5}`} stroke={INK} strokeWidth="4.5" fill="none" strokeLinecap="round" />
        : <g key={x}><circle cx={x + ex} cy={50 + ey} r={act === 'hit' || act === 'breathe' ? 9 : 7.5} fill="#fff" /><circle cx={x + ex + dx * 2.5} cy={50 + ey + (act === 'breathe' ? -3 : dy * 2.5)} r="4" fill={INK} /></g>)}
      {badge && <g transform="translate(80 82)"><circle r="16" fill={look === 'Comic' ? '#fff' : INK} stroke={look === 'Comic' ? INK : '#fff'} strokeWidth="4" /><text y="7.5" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="22" fill={look === 'Comic' ? INK : '#fff'}>{i + 1}</text></g>}
    </g>
  )
}
/** A creature on its own, for the queue, the Home card and the results. */
const Face = ({ i, look, act = 'calm', d = 1, badge, size }: { i: number; look: Look; act?: Act; d?: number; badge?: boolean; size: number }) =>
  <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0 overflow-visible" aria-hidden><Creature i={i} d={d} act={act} look={look} badge={badge} /></svg>

function Cake({ wet, look, reduce }: { wet: boolean; look: Look; reduce: boolean }) {
  const line = look === 'Comic' ? INK : '#d65a8a', w = { stroke: line, strokeWidth: 4, strokeLinejoin: 'round' as const }
  if (look === 'Candles') return (
    <g>
      <path d="M27 60h46l-6 30H33z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth="4" strokeLinejoin="round" /><path d="M41 64l2 22M59 64l-2 22" stroke="#d65a8a" strokeWidth="4" />
      <path d="M22 60q0-16 17-15 11-10 22 0 17-1 17 15z" fill="#fff0d8" stroke="#e0b98a" strokeWidth="4" strokeLinejoin="round" />
      <rect x="45" y="24" width="10" height="24" rx="3" fill="#6fd3ff" stroke="#2a9fd6" strokeWidth="3" />
      {wet
        ? <motion.path d="M50 22q-8-7 0-13t0-13" fill="none" stroke="#a99ce0" strokeWidth="4" strokeLinecap="round" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 0.9, y: 0 }} />
        : <motion.g animate={reduce ? undefined : { scaleY: [1, 1.14, 0.95, 1], rotate: [0, 3, -3, 0] }} transition={{ repeat: Infinity, duration: 1.3 }} style={{ transformOrigin: '50px 23px' }}><path d="M50-2q12 14 7 21-7 8-14 0-5-7 7-21z" fill="#ffc83d" /><path d="M50 9q5 7 2 11-2 3-4 0-3-4 2-11z" fill="#fff6c9" /></motion.g>}
    </g>
  )
  return (
    <motion.g initial={false} animate={wet ? { scaleY: 0.74, scaleX: 1.1 } : { scaleY: 1, scaleX: 1 }} style={{ transformOrigin: '50px 88px' }} transition={{ type: 'spring', stiffness: 420, damping: 12 }}>
      <ellipse cx="50" cy="86" rx="40" ry="8" fill="#fff" stroke={look === 'Comic' ? INK : '#d8d0f0'} strokeWidth="4" />
      <rect x="19" y="44" width="62" height="40" rx="8" fill="#ffe3ae" {...w} /><path d="M20 64h60" stroke="#ff8fb8" strokeWidth="8" />
      <path d="M17 50q0-20 15-20h36q15 0 15 20-6 10-11 0-6 12-11 0-6 10-11 0-6 12-11 0-6 10-11 0-6 10-11 0z" fill="#ff8fb8" {...w} />
      <circle cx="50" cy="22" r="10" fill="#ff6b6b" stroke={look === 'Comic' ? INK : '#d64545'} strokeWidth="4" />
      {wet && <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} style={{ transformOrigin: '50px 48px' }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>
        <path d="M50 14q12 10 22 4 14 4 8 18 10 14-4 20-2 16-16 10-12 12-20 0-16 4-16-12-14-10-2-20-2-14 12-14 8-10 16-6z" fill="#b8f28c" stroke={look === 'Comic' ? INK : '#7cc24a'} strokeWidth="4" strokeLinejoin="round" /><circle cx="40" cy="34" r="5" fill="#fff" opacity=".8" />
      </motion.g>}
    </motion.g>
  )
}
function Block({ look }: { look: Look }) {
  if (look === 'Picnic') return <g><path d="M24 46Q24 12 50 12t26 34" fill="none" stroke="#a86a30" strokeWidth="8" /><rect x="11" y="40" width="78" height="50" rx="12" fill="#a86a30" /><rect x="11" y="36" width="78" height="46" rx="12" fill="#e8ac6f" /><path d="M14 52h72M14 66h72M32 38v42M50 38v42M68 38v42" stroke="#c98a4a" strokeWidth="5" /><rect x="8" y="33" width="84" height="13" rx="6" fill="#ff6b6b" /></g>
  if (look === 'Comic') return <g stroke={INK} strokeWidth="5" strokeLinejoin="round"><rect x="10" y="12" width="80" height="78" rx="6" fill="#ffc83d" /><path d="M10 36h80M10 64h80M50 12v24M30 36v28M70 36v28M50 64v26" fill="none" /></g>
  return <g strokeWidth="4" strokeLinejoin="round"><rect x="13" y="38" width="74" height="52" rx="8" fill="#7b61ff" stroke="#4a2fc4" /><rect x="8" y="28" width="84" height="20" rx="7" fill="#9580ff" stroke="#4a2fc4" /><path d="M50 28v62" stroke="#ffc83d" strokeWidth="11" /><path d="M50 27q-22-2-19-14 9-9 19 14 10-23 19-14 3 12-19 14z" fill="#ffc83d" stroke="#d99a00" /></g>
}

const SKIN: Record<Look, { a: string; b: string; frame: string; frameSide: string }> = {
  Picnic: { a: '#fff6e6', b: '#ffd3d3', frame: '#ff6b6b', frameSide: '#d64545' },
  Comic: { a: '#ffffff', b: '#e9f8ff', frame: INK, frameSide: '#120b33' },
  Candles: { a: '#2f2560', b: '#282056', frame: '#4a3d8f', frameSide: '#1d1547' },
}
const mid = (n: number, c: number) => [(c % n) * 100 + 50, Math.floor(c / n) * 100 + 50] as const

/** Where a sneeze stops: just into what it hits, or off the edge of the board. */
function reach(n: number, s: Sneeze) {
  const [dy, dx] = STEP[s.dir], [x, y] = mid(n, s.from), k = s.at === null ? s.cells.length + 0.5 : s.cells.length + 0.62
  return { x, y, dx, dy, ex: x + dx * k * 100, ey: y + dy * k * 100 }
}

/** The sneeze in flight. */
function Puff({ s, look, n }: { s: Sneeze; look: Look; n: number }) {
  const { x, y, dx, dy, ex, ey } = reach(n, s), ms = flight(s) / 1000, turn = s.dir * 90
  const from = { x: x + dx * 45, y: y + dy * 45 }
  return (
    <motion.g initial={{ ...from, scale: 0.5, opacity: 1 }} animate={{ x: ex, y: ey, scale: 1.05 }} exit={{ opacity: 0, scale: 1.5 }} transition={{ duration: ms, ease: 'easeOut', opacity: { duration: 0.14 } }}>
      {look === 'Candles'
        ? <g transform={`rotate(${turn})`} fill="none" stroke="#c4ecff" strokeWidth="7" strokeLinecap="round"><path d="M-22 34V0q0-22 14-22t9 13" /><path d="M2 40V6" /><path d="M22 30V-2q0-16-10-14" /></g>
        : <g>
          <g transform={`rotate(${turn})`} stroke={look === 'Comic' ? INK : '#7cc24a'} strokeWidth="6" strokeLinecap="round"><path d="M-20 38v26M0 44v36M20 38v26" /></g>
          <g stroke={look === 'Comic' ? INK : '#7cc24a'} strokeWidth={look === 'Comic' ? 6 : 4} fill="#e6fbd2"><circle cx="-18" cy="8" r="17" /><circle cx="18" cy="9" r="16" /><circle cx="0" cy="-10" r="22" /></g>
          <g fill="#e6fbd2"><circle cx="-14" cy="7" r="14" /><circle cx="14" cy="8" r="13" /></g>
          <circle cx="-5" cy="-14" r="5" fill="#b8f28c" /><circle cx="12" cy="4" r="4" fill="#b8f28c" />
        </g>}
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
/** A still picture of one sneeze: its path, what it met, and where that ended up. Used for the picked creature's aim and for looking back. */
function Beam({ s, n, look, moved }: { s: Sneeze; n: number; look: Look; moved: boolean }) {
  const { x, y, dx, dy, ex, ey } = reach(n, s), c = look === 'Candles' ? '#c4ecff' : INK
  const [tx, ty] = s.at !== null ? mid(n, s.at) : [0, 0]
  return (
    <g pointerEvents="none">
      <path d={`M${x + dx * 52} ${y + dy * 52}L${ex} ${ey}`} stroke={c} strokeWidth="9" strokeDasharray="2 17" strokeLinecap="round" opacity=".75" />
      {s.at !== null && <rect x={tx - 46} y={ty - 46} width="92" height="92" rx="18" fill="none" stroke={s.hit === 'cake' ? '#ff6b6b' : c} strokeWidth="6" strokeDasharray={s.hit === 'cake' ? undefined : '12 9'} opacity={s.hit === 'cake' ? 1 : 0.6} />}
      {moved && s.to !== null && s.to !== s.at && <g transform={`translate(${tx + dx * 74} ${ty + dy * 74}) rotate(${s.dir * 90})`}><path d="M0-22L20 4H8v18H-8V4h-12z" fill="#ffc83d" stroke={INK} strokeWidth="5" strokeLinejoin="round" /></g>}
    </g>
  )
}

function BoardView({ g }: { g: Game }) {
  const { b, look, reduce, shown, wet, now, sel, phase, beat, chain, peek } = g, n = b.n, skin = SKIN[look]
  const down = useRef<{ x: number; y: number; i: number } | null>(null)
  const cellAt = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(); return Math.floor(((e.clientY - r.top) / r.height) * n) * n + Math.floor(((e.clientX - r.left) / r.width) * n) }
  const spots = sel !== null && phase === 'set' && peek === null ? [0, 1, 2, 3].filter(d => free(b, g.pos, next(n, g.pos[sel], d))) : []
  // Tap a creature to pick it up, tap a square beside it to nudge it there, or just swipe the creature.
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = down.current; down.current = null
    if (!d) return
    if (phase === 'run') { g.skip(); return }
    if (peek !== null) { g.setPeek(null); return } // looking back: a tap returns to your own setup first
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (d.i >= 0 && Math.hypot(dx, dy) > 18) { g.nudge(d.i, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); return }
    const c = cellAt(e), way = sel !== null ? spots.find(k => next(n, g.pos[sel], k) === c) : undefined
    if (d.i >= 0) g.pick(d.i); else if (sel !== null && way !== undefined) g.nudge(sel, way); else if (sel !== null) g.pick(null)
  }
  const acting = (i: number): Act => {
    if (phase === 'won') return 'happy'
    if (!now) return 'calm'
    if (now.who === i) return beat.stage === 'breathe' ? 'breathe' : beat.stage === 'blow' ? 'blow' : 'calm'
    return beat.stage === 'land' && now.target === i ? 'hit' : 'calm'
  }
  const still = peek !== null && chain ? chain.sneezes[peek] : sel !== null && phase === 'set' ? aim(b, g.pos, sel) : null
  const lit = b.cakes.filter(c => !wet.has(c))
  const say = now && look === 'Comic' ? (beat.stage === 'blow' ? { text: 'ACHOO!', c: now.from, tone: TONES[now.who], up: -70 }
    : beat.stage === 'land' && now.at !== null ? { text: now.hit === 'cake' ? 'SPLAT!' : now.hit === 'block' || now.to === now.at ? 'BONK!' : 'WHOOSH!', c: now.at, tone: (now.hit === 'cake' ? 'coral' : 'sun') as Tone, up: -62 } : null) : null
  return (
    <motion.div className="relative mx-auto w-full max-w-[370px] rounded-3xl p-2.5" style={{ background: skin.frame, boxShadow: `0 6px 0 ${skin.frameSide}` }}
      animate={beat.stage === 'land' && now?.hit === 'cake' && look !== 'Candles' && !reduce ? { x: [0, -6, 5, -3, 0] } : { x: 0 }} transition={{ duration: 0.25 }}>
      <div className="relative aspect-square w-full touch-none select-none" role="group" aria-label={`${n} by ${n} board, ${b.pos.length} creatures, ${b.cakes.length} cakes`}
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY, i: g.pos.indexOf(cellAt(e)) } }} onPointerUp={onUp} onPointerCancel={() => { down.current = null }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <defs><radialGradient id="achoo-glow"><stop offset="0" stopColor="#ffd97a" stopOpacity=".62" /><stop offset=".5" stopColor="#ffb84d" stopOpacity=".22" /><stop offset="1" stopColor="#ffb84d" stopOpacity="0" /></radialGradient><clipPath id="achoo-clip"><rect width={n * 100} height={n * 100} rx="22" /></clipPath></defs>
          <g clipPath="url(#achoo-clip)">
            <rect width={n * 100} height={n * 100} fill={skin.a} />
            {Array.from({ length: n * n }, (_, i) => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={(i % n) * 100} y={Math.floor(i / n) * 100} width="100" height="100" fill={skin.b} /> : null)}
            {look === 'Candles' && b.cakes.map(c => <motion.circle key={c} cx={mid(n, c)[0]} cy={mid(n, c)[1] - 20} r="185" fill="url(#achoo-glow)" initial={false} animate={{ opacity: lit.includes(c) ? 1 : 0 }} transition={{ duration: 0.3 }} />)}
          </g>
          {spots.map(d => { const [x, y] = mid(n, next(n, g.pos[sel!], d)!); return <motion.g key={d} initial={{ opacity: 0 }} animate={{ opacity: 1 }}><rect x={x - 42} y={y - 42} width="84" height="84" rx="20" fill={face(TONES[sel!])} opacity=".38" /><path transform={`translate(${x} ${y}) rotate(${d * 90})`} d="M0-17L17 5H6v12H-6V5h-11z" fill={look === 'Candles' ? '#fff' : INK} /></motion.g> })}
          {b.blocks.map(c => <g key={c} transform={`translate(${(c % n) * 100} ${Math.floor(c / n) * 100})`}><Block look={look} /></g>)}
          {b.cakes.map(c => <g key={c} transform={`translate(${(c % n) * 100} ${Math.floor(c / n) * 100})`}><g transform="translate(6 6) scale(.88)"><Cake wet={wet.has(c)} look={look} reduce={reduce} /></g></g>)}
          {shown.map((c, i) => {
            const act = acting(i), [dy, dx] = STEP[b.dir[i]], kick = act === 'blow' ? -9 : act === 'breathe' ? -4 : 0
            return (
              <motion.g key={i} initial={false} animate={{ x: (c % n) * 100, y: Math.floor(c / n) * 100 }} transition={{ type: 'spring', stiffness: 420, damping: act === 'hit' ? 17 : 28 }}>
                {sel === i && phase === 'set' && peek === null && <circle cx="50" cy="52" r="47" fill="none" stroke={look === 'Candles' ? '#fff' : INK} strokeWidth="6" />}
                <motion.g initial={false} animate={{ x: dx * kick, y: dy * kick, scale: act === 'breathe' ? 1.13 : act === 'happy' ? 1.05 : 1, rotate: act === 'hit' && !reduce ? [0, -16, 12, -6, 0] : 0 }} style={{ transformOrigin: '50px 60px' }} transition={act === 'hit' ? { duration: 0.32 } : { type: 'spring', stiffness: 600, damping: 16 }}>
                  <g transform="translate(5 5) scale(.9)"><Creature i={i} d={b.dir[i]} act={act} look={look} /></g>
                </motion.g>
              </motion.g>
            )
          })}
          {still && <Beam s={still} n={n} look={look} moved={peek !== null} />}
          <AnimatePresence>{now && beat.stage === 'blow' && <Puff key={beat.k} s={now} look={look} n={n} />}</AnimatePresence>
          <AnimatePresence>{say && <Shout key={`${beat.k}${beat.stage}`} n={n} x={mid(n, say.c)[0]} y={mid(n, say.c)[1] + say.up} text={say.text} tone={say.tone} />}</AnimatePresence>
        </svg>
        <span className="sr-only">{g.pos.map((c, i) => `${i + 1}, ${CAST[i]}: row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}, faces ${WAY[b.dir[i]]}.`).join(' ')}</span>
      </div>
    </motion.div>
  )
}

// ---------- three ways to show the order ----------
/** Picnic: everyone waits in line, and the line shuffles up after each sneeze. */
function Queue({ g }: { g: Game }) {
  const at = g.phase === 'run' ? g.beat.k : g.phase === 'set' ? 0 : g.b.pos.length
  return (
    <div className="mt-3 flex h-[62px] items-center gap-2 overflow-hidden rounded-2xl bg-card px-3 shadow-[0_4px_0_var(--color-side)]">
      <span className="text-xs font-extrabold leading-tight text-muted">Next to<br />sneeze</span>
      <AnimatePresence initial={false} mode="popLayout">
        {g.b.pos.map((_, i) => i >= at && (
          <motion.button layout key={i} type="button" aria-label={`Pick ${CAST[i]}, sneezes ${i + 1}`} onClick={() => g.pick(i)} exit={{ x: -30, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 32 }} className={`rounded-xl p-0.5 ${g.sel === i ? 'bg-line' : ''}`}><Face i={i} d={g.b.dir[i]} look="Picnic" size={44} /></motion.button>
        ))}
      </AnimatePresence>
      {at >= g.b.pos.length && <span className="font-display font-bold">Bless you!</span>}
    </div>
  )
}
/** Comic: one panel per sneeze. They fill in as the chain runs and stay to be read. */
function Panels({ g }: { g: Game }) {
  const { b, chain, phase, beat, peek } = g, n = b.n, N = b.pos.length
  const drawn = !chain ? 0 : phase === 'run' ? beat.k + (beat.stage === 'land' ? 1 : 0) : N
  return (
    <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${N}, minmax(0, 1fr))` }}>
      {b.pos.map((_, k) => {
        const s = chain && k < drawn ? chain.sneezes[k] : null, bad = s?.hit === 'cake'
        return (
          <motion.button key={k} type="button" disabled={!s || phase !== 'set'} aria-label={s ? `Look at sneeze ${k + 1}` : `Sneeze ${k + 1}`} aria-pressed={peek === k} onClick={() => { sfx.tap(); g.setPeek(peek === k ? null : k) }} whileTap={{ scale: 0.94 }}
            className="relative aspect-square overflow-hidden rounded-lg border-[3px]" style={{ borderColor: bad ? '#ff6b6b' : INK, background: s ? '#fff' : 'var(--color-soft)', boxShadow: peek === k ? '0 0 0 3px #ffc83d' : `0 3px 0 ${INK}` }}>
            {s ? (
              <motion.svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="block h-full w-full" initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }} aria-hidden>
                {b.blocks.map(c => <rect key={c} x={(c % n) * 100 + 8} y={Math.floor(c / n) * 100 + 8} width="84" height="84" rx="10" fill="#d8d0f0" />)}
                {b.cakes.map(c => <rect key={c} x={(c % n) * 100 + 16} y={Math.floor(c / n) * 100 + 16} width="68" height="68" rx="14" fill={bad && s.at === c ? '#ff6b6b' : '#ffd0e2'} />)}
                <path d={`M${reach(n, s).x} ${reach(n, s).y}L${reach(n, s).ex} ${reach(n, s).ey}`} stroke="#7cc24a" strokeWidth="34" strokeLinecap="round" />
                {chain!.at[k + 1].map((c, i) => <circle key={i} cx={mid(n, c)[0]} cy={mid(n, c)[1]} r={i === s.who ? 48 : 38} fill={face(TONES[i])} stroke={i === s.who || i === s.target ? INK : side(TONES[i])} strokeWidth="14" />)}
              </motion.svg>
            ) : <span className="grid h-full place-items-center"><Face i={k} d={b.dir[k]} look="Comic" size={38} badge={false} /></span>}
            <b className="num absolute left-0 top-0 rounded-br-md px-1 text-[11px] leading-4 text-white" style={{ background: bad ? '#d64545' : INK }}>{k + 1}</b>
          </motion.button>
        )
      })}
    </div>
  )
}
/** Candles: one flame per cake. It is the score and the mood in one. */
function Flames({ g }: { g: Game }) {
  const lit = g.b.cakes.length - g.wet.size
  return (
    <div className="mt-3 flex h-[62px] items-center justify-center gap-4 rounded-2xl bg-card px-3 shadow-[0_4px_0_var(--color-side)]">
      <div className="flex">{g.b.cakes.map((c, i) => <svg key={c} viewBox="0 0 100 100" width="40" height="46" className="overflow-visible" aria-hidden><Cake wet={i >= lit} look="Candles" reduce={g.reduce} /></svg>)}</div>
      <span className="font-display font-bold"><span className="num">{lit}</span> of <span className="num">{g.b.cakes.length}</span> lit</span>
    </div>
  )
}

// ---------- the page ----------
const STYLE: Record<Look, { tone: Tone; sub: string; go: string; win: string; start: string }> = {
  Picnic: { tone: 'lime', sub: 'Everyone is about to sneeze. Keep the cakes dry.', go: 'Achoo!', win: 'Every cake is dry!', start: 'They sneeze in order, 1 first. Tap one to nudge it.' },
  Comic: { tone: 'coral', sub: 'Everyone is about to sneeze. Keep the cakes dry.', go: 'Achoo!', win: 'Every cake is dry!', start: 'They sneeze in order, 1 first. Tap one to nudge it.' },
  Candles: { tone: 'lilac', sub: 'Everyone is about to sneeze. Keep the candles lit.', go: 'Achoo…', win: 'Every candle is lit!', start: 'They sneeze in order, 1 first. Tap one to nudge it.' },
}
/** What the picked creature's nose points at right now, in words. */
function aimLine(b: Board, pos: readonly number[], i: number) {
  const s = aim(b, pos, i), it = s.hit === 'cake' ? 'a cake' : s.hit === 'creature' ? `the ${CAST[s.target!].toLowerCase()}` : s.hit === 'block' ? 'a block' : 'nothing'
  return `As they stand now, the ${CAST[i].toLowerCase()} sneezes at ${it}.`
}

function Play({ b, look, onNext }: { b: Board; look: Look; onNext: () => void }) {
  const g = useGame(b, look), st = STYLE[look], live = g.phase === 'set', won = g.phase === 'won'
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key], i = Number(e.key) - 1
      if (d !== undefined) { e.preventDefault(); if (g.sel !== null) g.nudge(g.sel, d) }
      else if (i >= 0 && i < b.pos.length) g.pick(i)
      else if (e.key === 'Enter' && !(e.target as Element).closest?.('button, a')) g.go()
      else if (e.key.toLowerCase() === 'z') g.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  useImmersive((g.nudges > 0 || g.phase === 'run') && !won)
  const key = won ? saver(b, g.pos) : null
  const line = g.msg || (g.phase === 'run' ? 'Tap the board to skip ahead.' : g.phase === 'oops' ? 'Oh no.' : g.sel !== null ? aimLine(b, g.pos, g.sel) : g.nudges ? `Run the chain in your head, then press ${st.go}` : st.start)
  return (
    <div>
      <PageTitle title="Achoo" sub={st.sub} back="/lab" />
      <div className="mb-3 flex items-center justify-between rounded-3xl bg-card px-4 py-1.5 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Nudges <b className={`num text-lg ${g.nudges > b.par ? 'text-bad' : 'text-ink'}`}>{g.nudges}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num text-lg text-ink">{b.par}</b></span>
        <span className="text-sm font-extrabold text-muted">Best left <b className="num text-lg text-ink">{g.stars}★</b></span>
        <button type="button" aria-label="Start this board again" onClick={() => { sfx.tap(); g.reset() }} className="grid size-10 place-items-center text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>
      <BoardView g={g} />
      {!won && <>
        <p className="mx-auto mt-2.5 grid min-h-11 max-w-[370px] place-items-center px-2 text-center text-[15px] font-bold leading-snug" aria-live="polite">{line}</p>
        {look === 'Picnic' ? <Queue g={g} /> : look === 'Comic' ? <Panels g={g} /> : <Flames g={g} />}
        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-3">
          <Btn tone="white" silent disabled={!live || !g.nudges} onClick={g.undo}>Undo</Btn>
          <Btn tone={st.tone} silent disabled={!live} onClick={() => g.go()}>{st.go}</Btn>
        </div>
      </>}
      {won && (
        <motion.div initial={g.reduce ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28, delay: 0.25 }}>
          {look === 'Comic' && <Panels g={g} />}
          <Card className="mt-4 text-center">
            <div className="flex items-center justify-center gap-3"><Mascot mood={g.stars === 3 ? 'party' : 'proud'} size={76} /><div className="text-left"><h2 className="font-display text-2xl font-bold">{st.win}</h2><p className="font-semibold text-muted">{g.nudges <= b.par ? 'Right on par.' : `Par is ${b.par}.`}</p></div></div>
            <div className="mt-4 grid grid-cols-3 gap-3"><Tile label="NUDGES" tone="orange">{g.nudges}</Tile><Tile label="PAR" tone="lilac">{b.par}</Tile><Tile label="STARS" tone="sun">{g.stars}/3</Tile></div>
            {key && <div className="mt-4 flex items-center gap-3 rounded-2xl bg-soft p-3 text-left"><Face i={key.who} d={key.dir} look={look} act="blow" size={46} /><p className="font-semibold leading-snug text-body"><b className="text-ink">The one that saved it.</b> Sneeze {key.who + 1} blew the {CAST[key.target!].toLowerCase()} {WAY[key.dir]} a square. Without that, a {look === 'Candles' ? 'candle goes out' : 'cake gets wet'}.</p></div>}
            <div className="mt-5 grid grid-cols-2 gap-3"><Btn tone="white" onClick={g.reset}>Again</Btn><Btn tone={st.tone} onClick={onNext}>Next board</Btn></div>
          </Card>
        </motion.div>
      )}
      <Lab title="Try the moments">
        <Chip on={false} onClick={g.showPar}>Play a par answer</Chip>
        <Chip on={false} onClick={() => g.go([...b.pos])}>Go from the start (goes wrong)</Chip>
        {SOUNDS.map(([label, play]) => <Chip key={label} on={false} onClick={play}>♪ {label}</Chip>)}
      </Lab>
      <Lab title="Home card"><HomeCard look={look} /></Lab>
    </div>
  )
}
const Lab = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8 rounded-3xl border-2 border-dashed border-line p-4"><h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-muted">Prototype only: {title}</h2><div className="flex flex-wrap gap-2">{children}</div></section>
)
function HomeCard({ look }: { look: Look }) {
  const tn = STYLE[look].tone
  return (
    <div className="flex w-full items-center gap-4 rounded-3xl p-4" style={{ background: face(tn), color: PALETTE[tn][2], boxShadow: `0 6px 0 ${side(tn)}` }}>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Face i={3} look={look} act="blow" size={46} badge={false} /></span>
      <div className="flex-1"><div className="font-display text-2xl font-bold leading-tight">Achoo</div><div className="text-sm font-bold opacity-80">Keep the cakes dry</div></div>
      <svg viewBox="0 0 100 100" width="50" height="50" className="overflow-visible" aria-hidden><Cake wet={false} look={look} reduce /></svg>
    </div>
  )
}

export default function Achoo() {
  const [look, setLook] = useState<Look>('Picnic')
  const [k, setK] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(v => ({ v, label: v }))} /></div>
      <div className="mb-4 flex justify-center"><Segmented value={k} onChange={setK} options={BOARDS.map((b, i) => ({ v: i, label: b.name }))} /></div>
      <Play key={`${look}-${k}`} look={look} b={BOARDS[k]} onNext={() => setK((k + 1) % BOARDS.length)} />
    </div>
  )
}
