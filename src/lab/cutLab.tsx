import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { type Mood } from '../components/Mascot'
import { all, canMove, count, cut, deal, drop, has, LEVEL, LEVELS, piMove, W, type Drawing, type Level, type Who } from '../lib/cut'
import { getData } from '../lib/storage'

/**
 * Shared by the three Cut looks in the lab (cut-scaffold, cut-balloons,
 * cut-icicles): a real duel against Pi on src/lib/cut.ts, plus buttons that
 * jump to each big moment. A look only draws the board; this file runs the
 * game and Pi's beats. Delete it with the prototypes once a look is built.
 */

export const VB_H = 304
export type Fall = { key: number; mask: number; at: number; who: Who }
/** Pi on the board's floor: where it stands, its face, how far it leans to watch, and whether it's walking. */
export type PiState = { x: number; mood: Mood; lean: number; walk: boolean; snap: number }

export type BoardProps = {
  d: Drawing
  mask: number
  falls: Fall[]
  /** What a cut would bring down, and whose cut it is. */
  lit: number
  litWho: Who
  /** The piece under your finger or Pi's aim. */
  bend: number | null
  onTap?: (i: number) => void
  onHover: (i: number | null) => void
  pi: PiState
  /** Your tool snapping at nothing (you can't cut). */
  youSnap: number
  reduce: boolean
}

const PI_THINK = 650, PI_AIM = 700, WATCH = 950

export function CutLab({ title, sub, Board, fallMs, note }: { title: string; sub: string; Board: ComponentType<BoardProps>; fallMs: number; note: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [level, setLevel] = useState<Level>('Easy')
  const [board, setBoard] = useState<Drawing>(() => deal('Easy'))
  const [mask, setMask] = useState(() => all(board))
  const [falls, setFalls] = useState<Fall[]>([])
  const [turn, setTurn] = useState<Who | 'over'>('you')
  const [hover, setHover] = useState<number | null>(null)
  const [aiming, setAiming] = useState<number | null>(null)
  const [pi, setPi] = useState<PiState>({ x: W - 36, mood: 'idle', lean: 0, walk: false, snap: 0 })
  const [youSnap, setYouSnap] = useState(0)
  const [said, setSaid] = useState('Your move. Cut one of yours.')
  const timers = useRef<number[]>([])
  const key = useRef(0)
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => clear, [])

  const fresh = (l = level) => {
    clear()
    const b = deal(l)
    setBoard(b); setMask(all(b)); setFalls([]); setTurn('you'); setAiming(null); setHover(null)
    setPi({ x: W - 36, mood: 'idle', lean: 0, walk: false, snap: 0 }); setSaid('Your move. Cut one of yours.')
    return b
  }

  /** Where Pi stands under piece i. */
  const under = (b: Drawing, i: number) => {
    const s = b.sticks[i], p = b.nodes[s.a], q = b.nodes[s.b]
    return Math.max(28, Math.min(W - 28, (p.x + q.x) / 2))
  }

  function doCut(b: Drawing, cur: number, i: number, who: Who) {
    const gone = drop(b, cur, i), after = cut(b, cur, i)
    const k = ++key.current
    setFalls(f => [...f, { key: k, mask: gone, at: i, who }])
    later(() => setFalls(f => f.filter(x => x.key !== k)), fallMs)
    setMask(after); setAiming(null); setHover(null)
    setPi(p => ({ ...p, walk: false }))
    if (who === 'you') {
      if (!canMove(b, after, 'pi')) {
        setTurn('over'); setSaid('Pi has nothing left to cut. You win!')
        later(() => { setPi(p => ({ ...p, mood: 'worried', snap: p.snap + 1 })); tick(true); later(() => tick(true), 220) }, 450)
        later(() => setPi(p => ({ ...p, mood: 'dizzy' })), 1000)
        return
      }
      const lostPi = count(b, gone, 'pi')
      setTurn('pi')
      if (lostPi) {
        const xs = b.sticks.flatMap((s, j) => (has(gone, j) ? [b.nodes[s.a].x, b.nodes[s.b].x] : []))
        const fx = xs.reduce((a, c) => a + c, 0) / xs.length
        setPi(p => ({ ...p, mood: 'nervous', lean: Math.sign(fx - p.x || 1) * 14 }))
        setSaid(lostPi === 1 ? 'One of Pi’s came down with yours!' : `${lostPi} of Pi’s came down with yours!`)
        later(() => setPi(p => ({ ...p, lean: 0, mood: 'oops' })), WATCH)
        later(() => piTurn(b, after), WATCH + 600)
      } else {
        setSaid('Pi is thinking…')
        later(() => piTurn(b, after), PI_THINK)
      }
    } else if (!canMove(b, after, 'you')) {
      setTurn('over'); setSaid('You have nothing left to cut. Pi wins.')
      setPi(p => ({ ...p, mood: 'smug' }))
      later(() => { setYouSnap(n => n + 1); tick(); later(() => tick(), 220) }, 450)
    } else {
      setTurn('you'); setSaid('Your move.'); setPi(p => ({ ...p, mood: 'idle' }))
    }
  }

  function piTurn(b: Drawing, cur: number) {
    setTurn('pi'); setPi(p => ({ ...p, mood: 'think' }))
    later(() => {
      const i = piMove(b, cur, LEVEL[level].slip, Math.random)
      setAiming(i); setSaid('Pi picks one…')
      setPi(p => ({ ...p, x: under(b, i), walk: true }))
      later(() => setPi(p => ({ ...p, walk: false })), 450)
      later(() => doCut(b, cur, i, 'pi'), PI_AIM)
    }, PI_THINK)
  }

  const tap = (i: number) => { if (turn === 'you' && board.sticks[i].who === 'you') doCut(board, mask, i, 'you') }

  // ---------- jumps to the big moments ----------
  /** A fresh cake and the cut of yours that brings the most down, Pi's pieces first. */
  const bigFall = () => {
    for (let tries = 0; tries < 30; tries++) {
      const b = fresh(level === 'Learn' ? 'Easy' : level), m = all(b)
      let best = -1, score = -1
      b.sticks.forEach((s, i) => {
        if (s.who !== 'you') return
        const g = drop(b, m, i), n = count(b, g, 'you') + 2 * count(b, g, 'pi')
        if (n > score && cut(b, m, i)) { best = i; score = n }
      })
      if (score >= 4) { later(() => doCut(b, m, best, 'you'), 350); return }
    }
  }
  const piNow = () => { if (canMove(board, mask, 'pi') && turn !== 'over') { clear(); piTurn(board, mask) } }
  const piStuck = () => { setTurn('over'); setSaid('Pi has nothing left to cut.'); setPi(p => ({ ...p, mood: 'worried', snap: p.snap + 1 })); tick(true); later(() => tick(true), 220) }
  const youStuck = () => { setTurn('over'); setSaid('You have nothing left to cut.'); setYouSnap(n => n + 1); tick(); later(() => tick(), 220) }

  const preview = turn === 'you' && hover !== null && board.sticks[hover].who === 'you' ? drop(board, mask, hover) : 0
  const lit = aiming !== null ? drop(board, mask, aiming) : preview

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title={title} sub={sub} back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); fresh(l) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Card>
        <div className="rounded-2xl bg-soft px-3 py-2 font-bold" aria-live="polite">{said}</div>
        <div className="mt-3">
          <Board d={board} mask={mask} falls={falls} lit={lit} litWho={aiming !== null ? 'pi' : 'you'} bend={aiming ?? (preview ? hover : null)}
            onTap={turn === 'you' ? tap : undefined} onHover={setHover} pi={pi} youSnap={youSnap} reduce={reduce} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <Btn tone="sun" depth={4} className="px-2 text-sm" onClick={bigFall}>Big fall</Btn>
          <Btn tone="violet" depth={4} className="px-2 text-sm" onClick={piNow}>Pi’s turn now</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" onClick={piStuck}>Pi can’t cut</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" onClick={youStuck}>You can’t cut</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" onClick={() => { clear(); setMask(all(board)); setFalls([]); setTurn('you'); setSaid('Same cake. Your move.') }}>Same cake</Btn>
          <Btn tone="white" depth={4} className="px-2 text-sm" onClick={() => fresh()}>New cake</Btn>
        </div>
      </Card>
      <Card className="mt-4"><div className="text-sm font-semibold leading-relaxed text-body">{note}</div></Card>
    </div>
  )
}

// ---------- shared bits for the looks ----------

/** Pi standing on the floor at x, feet on y, leaning to watch, hopping while it walks, holding `tool`. */
export function PiOnFloor({ pi, y, size = 46, reduce, tool, wear, lookUp = false }: { pi: PiState; y: number; size?: number; reduce: boolean; tool?: ReactNode; wear?: ReactNode; lookUp?: boolean }) {
  return (
    <motion.g initial={false} animate={{ x: pi.x }} transition={reduce ? { duration: 0 } : { type: 'tween', ease: 'easeInOut', duration: 0.45 }} style={{ pointerEvents: 'none' }}>
      <g transform={`translate(0 ${y})`}>
        <motion.g initial={false} animate={pi.walk && !reduce ? { y: [0, -4, 0] } : { y: 0 }} transition={pi.walk && !reduce ? { duration: 0.18, repeat: Infinity } : { duration: 0.1 }}>
          <motion.g initial={false} animate={{ rotate: reduce ? 0 : pi.lean, y: lookUp && pi.lean ? -3 : 0 }} transition={{ type: 'spring', stiffness: 200, damping: 16 }}>
            <ellipse cx={0} cy={-2} rx={16} ry={2.6} fill="#000" fillOpacity={0.15} />
            <g transform={`translate(${-size / 2} ${-size})`}><Mascot mood={pi.mood} size={size} wear={wear} /></g>
            {tool && <g transform={`translate(${size * 0.48} ${-size * 0.45})`}>{tool}</g>}
          </motion.g>
        </motion.g>
      </g>
    </motion.g>
  )
}

/**
 * Run a little simulation: `make` builds it once, `step` moves it on by dt
 * seconds and says whether it is still going. The component draws it again
 * every frame until then. Prototype-simple; the built look should set
 * transforms instead, the way CutPieces' Tumble does.
 */
export function useSim<T>(make: () => T, step: (s: T, dt: number) => boolean, run = true): T {
  const [sim] = useState(make)
  const [, frame] = useState(0)
  useEffect(() => {
    if (!run) return
    let raf = 0, last = performance.now()
    const go = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const alive = step(sim, dt)
      frame(n => n + 1)
      if (alive) raf = requestAnimationFrame(go)
    }
    raf = requestAnimationFrame(go)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, run])
  return sim
}

/** Sticks i of a drawing as straight lines. */
export const ends = (d: Drawing, i: number) => { const s = d.sticks[i]; return [d.nodes[s.a], d.nodes[s.b]] as const }

// ---------- prototype sounds (move the picked look's into sfx when it's built) ----------
let ctx: AudioContext | null = null
const on = () => { try { return getData().sound } catch { return false } }
const ac = () => (ctx ??= new AudioContext())
export function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!on()) return
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
export function hiss(start: number, dur: number, vol: number, from: number, to: number, type: BiquadFilterType = 'lowpass') {
  if (!on()) return
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** A tool snapping at nothing. Pi's is lower. */
function tick(pi = false) { const k = pi ? 2 / 3 : 1; tone(1900 * k, 0, 0.018, 'triangle', 0.06); tone(1500 * k, 0.03, 0.025, 'triangle', 0.045) }
