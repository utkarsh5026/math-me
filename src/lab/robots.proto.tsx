import { useCallback, useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Robots: prototype (design stage only, see `.claude/commands/prototype-mode.md`).
 *
 * Robots slide in a straight line until a wall or another robot stops them. Get the
 * starred robot onto the star in as few moves as par. The idea to discover: a robot
 * can't stop in open space, so you often park another robot first to act as a wall.
 *
 * Two directions, both phone-first:
 * - Spots: tap a robot and its landing spots glow; tap a spot to send it there.
 * - Swipe: drag a robot the way it should go; a ghost shows where it would stop.
 *
 * Fake, self-contained logic below (no new src/lib module, no storage writes).
 * When the mode is built it moves to `src/lib/robots.ts` with brute-force tests;
 * the same logic was already checked against brute force on 300 small boards.
 */

type Level = 'learn' | 'easy' | 'hard'
type Look = 'spots' | 'swipe'
type Move = { robot: number; dir: number }
type Board = { n: number; walls: Uint8Array; robots: number[]; target: number; par: number; solution: Move[] }

// ---- Throwaway logic. Cells are r*n+c; walls[cell] holds blocked sides: 1 up, 2 right, 4 down, 8 left. ----
const DIRS = [
  { bit: 1, dr: -1, dc: 0, opp: 4 }, { bit: 2, dr: 0, dc: 1, opp: 8 },
  { bit: 4, dr: 1, dc: 0, opp: 1 }, { bit: 8, dr: 0, dc: -1, opp: 2 },
]
function emptyWalls(n: number) {
  const w = new Uint8Array(n * n)
  for (let i = 0; i < n; i++) { w[i] |= 1; w[(n - 1) * n + i] |= 4; w[i * n] |= 8; w[i * n + n - 1] |= 2 }
  return w
}
function addWall(w: Uint8Array, n: number, cell: number, d: number) {
  const D = DIRS[d], r = Math.floor(cell / n) + D.dr, c = (cell % n) + D.dc
  w[cell] |= D.bit
  if (r >= 0 && r < n && c >= 0 && c < n) w[r * n + c] |= D.opp
}
function slide(n: number, walls: Uint8Array, pos: number[], i: number, d: number) {
  const D = DIRS[d]
  let cell = pos[i]
  for (;;) {
    if (walls[cell] & D.bit) return cell
    const next = cell + D.dr * n + D.dc
    if (pos.includes(next)) return cell
    cell = next
  }
}
/** Exact fewest moves for robot 0 to reach the target: BFS over every robot position. */
function solve(n: number, walls: Uint8Array, start: number[], target: number, heroOnly = false, maxDepth = 16): { par: number; moves: Move[] } | null {
  const nn = n * n, key = (p: number[]) => p.reduce((k, x) => k * nn + x, 0)
  if (start[0] === target) return { par: 0, moves: [] }
  const seen = new Map<number, [number, number, number] | null>([[key(start), null]])
  let frontier = [start]
  for (let depth = 1; depth <= maxDepth && frontier.length; depth++) {
    const next: number[][] = []
    for (const pos of frontier) {
      const pk = key(pos)
      for (let i = 0; i < (heroOnly ? 1 : pos.length); i++) for (let d = 0; d < 4; d++) {
        const to = slide(n, walls, pos, i, d)
        if (to === pos[i]) continue
        const np = pos.slice(); np[i] = to
        const k = key(np)
        if (seen.has(k)) continue
        seen.set(k, [pk, i, d])
        if (i === 0 && to === target) {
          const moves: Move[] = []
          for (let cur = k, s = seen.get(cur); s; cur = s[0], s = seen.get(cur)) moves.unshift({ robot: s[1], dir: s[2] })
          return { par: depth, moves }
        }
        next.push(np)
      }
    }
    frontier = next
  }
  return null
}
const LEVELS: Record<Level, { n: number; robots: number; pieces: number; min: number; max: number }> = {
  learn: { n: 5, robots: 2, pieces: 2, min: 2, max: 3 },
  easy: { n: 6, robots: 3, pieces: 4, min: 4, max: 6 },
  hard: { n: 7, robots: 3, pieces: 6, min: 7, max: 12 },
}
/** Random walls and robots, kept only if par is in the level's range and the hero can't do it as fast alone. */
function gen(level: Level): Board {
  const L = LEVELS[level], n = L.n, ri = (k: number) => Math.floor(Math.random() * k)
  for (;;) {
    const walls = emptyWalls(n)
    for (let p = 0; p < L.pieces; p++) { const cell = (1 + ri(n - 2)) * n + 1 + ri(n - 2), a = ri(4); addWall(walls, n, cell, a); addWall(walls, n, cell, (a + 1) % 4) }
    for (let s = 0; s < 4; s++) { const k = 1 + ri(n - 3); const [cell, d] = ([[k, 1], [k * n + n - 1, 2], [(n - 1) * n + k, 1], [k * n, 2]] as const)[s]; addWall(walls, n, cell, d) }
    const cells: number[] = []
    while (cells.length < L.robots + 1) { const c = ri(n * n); if (!cells.includes(c)) cells.push(c) }
    const target = cells.pop()!, robots = cells
    const sol = solve(n, walls, robots, target, false, L.max)
    if (!sol || sol.par < L.min) continue
    const alone = solve(n, walls, robots, target, true, L.max)
    if (alone && alone.par <= sol.par) continue
    return { n, walls, robots, target, par: sol.par, solution: sol.moves }
  }
}
const starsFor = (moves: number, par: number, capped: boolean) => Math.min(capped ? 2 : 3, moves <= par ? 3 : moves <= par + 2 ? 2 : 1)

// ---- Proposed new sounds, played locally until the mode is built (then they move into sfx) ----
let ctx: AudioContext | null = null
function tone(f: number, start: number, dur: number, type: OscillatorType, vol = 0.1, to?: number) {
  try {
    if (!getData().sound) return
    ctx ??= new AudioContext()
    const c = ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
    o.type = type; o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
  } catch { /* no audio */ }
}
const botSfx = {
  /** A robot slides: a short motor whirr that rises with distance. */
  whirr(cells: number) { tone(150, 0, Math.min(0.09 + cells * 0.055, 0.42), 'sawtooth', 0.025, 150 + cells * 40) },
  /** Each robot's own voice: Zip chirps high, Bop hums low and slow, Pip trills. Lower when it's unhappy. */
  voice(i: number, kind: 'hi' | 'no' = 'hi') {
    const low = kind === 'no'
    if (i === 0) { tone(low ? 700 : 880, 0, 0.07, 'triangle', 0.08, low ? 500 : 1500); if (!low) tone(1320, 0.08, 0.07, 'triangle', 0.07, 1760) }
    if (i === 1) { tone(low ? 260 : 330, 0, 0.16, 'sine', 0.12, low ? 170 : 240); if (!low) tone(300, 0.17, 0.12, 'sine', 0.09, 380) }
    if (i === 2) for (let k = 0; k < (low ? 2 : 4); k++) tone(k % 2 ? 1500 : 1180, k * 0.035, 0.03, 'square', 0.025)
  },
}

// ---- The cast: each robot has a name, a character, a hat and its own lines ----
type Mood = 'idle' | 'sleepy' | 'wow' | 'happy' | 'cross' | 'dizzy'
const CAST = [
  { name: 'Zip', trait: 'wants the star, now', hat: 'antenna', go: ['Wheee!', 'Zoom!', 'Here I go!'], blocked: ['Can\u2019t go!', 'Stuck!'], hit: '', help: '', picked: 'Ready!', win: 'I did it!' },
  { name: 'Bop', trait: 'is a bit sleepy', hat: 'cap', go: ['Huh? Okay\u2026', 'Mmkay.', 'Fine, fine.'], blocked: ['Nope.'], hit: 'Oof!', help: 'Glad to help.', picked: 'Hm?', win: 'Yay\u2026' },
  { name: 'Pip', trait: 'is very jumpy', hat: 'tuft', go: ['Eek!', 'Whoa whoa!', 'Okay okay!'], blocked: ['Can\u2019t!'], hit: 'Hey!', help: 'You\u2019re welcome!', picked: 'Me?!', win: 'Hooray!' },
] as const
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

/** A robot's face. Eyes follow (gx, gy); the mood swaps eyes and mouth; blink closes the lids. */
function Face({ mood, gx, gy, blink, color }: { mood: Mood; gx: number; gy: number; blink: boolean; color: string }) {
  const len = Math.hypot(gx, gy) || 1, px = (gx / len) * 2.4, py = (gy / len) * 2.4
  const lid = blink ? 1 : mood === 'sleepy' ? 0.55 : 0
  const ink = { fill: 'none', stroke: '#2a1f5c', strokeWidth: 2.3, strokeLinecap: 'round' } as const
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
      {mood === 'happy' ? <path d="M9 18q4-5 8 0M23 18q4-5 8 0" {...ink} />
        : mood === 'dizzy' ? <path d="M10 14l6 6M16 14l-6 6M24 14l6 6M30 14l-6 6" {...ink} />
        : [13, 27].map(x => (
          <g key={x} style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: mood === 'wow' ? 'scale(1.15)' : undefined }}>
            <circle cx={x} cy={17} r={5.6} fill="#fff" />
            <circle cx={x} cy={17} r={2.7} fill="#2a1f5c" style={{ transform: `translate(${px}px, ${py}px)`, transition: 'transform .18s ease-out' }} />
            <rect x={x - 6} y={11} width={12} height={12} fill={color} style={{ transformBox: 'fill-box', transformOrigin: '50% 0', transform: `scaleY(${lid})`, transition: 'transform .09s' }} />
          </g>))}
      {mood === 'cross' && <path d="M8 10l9 3M32 10l-9 3" {...ink} />}
      {mood === 'wow' ? <ellipse cx={20} cy={28.5} rx={3} ry={3.6} fill="#2a1f5c" />
        : mood === 'happy' ? <path d="M13 25.5h14q-1 7-7 7t-7-7z" fill="#2a1f5c" />
        : <path d={{ idle: 'M15 27q5 4 10 0', sleepy: 'M16 28h8', cross: 'M15 30q5-4 10 0', dizzy: 'M13 28q2-2 4 0t4 0t4 0t4 0' }[mood]} {...ink} />}
    </svg>
  )
}
function Hat({ kind, side, hero }: { kind: string; side: string; hero: boolean }) {
  if (kind === 'cap') return <span className="absolute left-[20%] top-[-8%] h-[16%] w-[60%] rounded-t-full rounded-b-sm" style={{ background: side }} />
  if (kind === 'tuft') return <span className="absolute left-[30%] top-[-10%] flex h-[18%] w-[40%] justify-between">{[0, 1, 2].map(k => <i key={k} className="h-full w-[22%] rounded-t-full" style={{ background: side }} />)}</span>
  return <span className={`absolute left-1/2 top-[-6%] h-[16%] w-[16%] -translate-x-1/2 rounded-full ${hero ? 'animate-pulse' : ''}`} style={{ background: hero ? '#ffc83d' : side, boxShadow: hero ? '0 0 0 2px #d99a00' : undefined }} />
}

// ---- Page ----
const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']]
const LOOKS: { v: Look; label: string }[] = [{ v: 'spots', label: 'Spots' }, { v: 'swipe', label: 'Swipe' }]
const travel = (cells: number) => Math.min(90 + cells * 55, 420)
const intro = (lv: Level, look: Look, par: number) => lv !== 'learn' ? `Par is ${par}. Plan who has to move first.`
  : look === 'spots' ? 'Zip wants the star. Tap a robot to see where it can stop, then tap a glowing spot.' : 'Zip wants the star. Swipe a robot the way you want it to slide.'

export default function RobotsProto() {
  const reduce = useReducedMotion()
  const [look, setLook] = useState<Look>('spots')
  const [level, setLevel] = useState<Level>('learn')
  const [b, setB] = useState<Board>(() => gen('learn'))
  const [pos, setPos] = useState<number[]>(b.robots)
  const [hist, setHist] = useState<number[][]>([])
  const [sel, setSel] = useState<number | null>(0)
  const [hint, setHint] = useState(0)
  const [over, setOver] = useState<null | { stars: number }>(null)
  const [mover, setMover] = useState<{ i: number; t: number } | null>(null)
  const [ghost, setGhost] = useState<{ i: number; d: number } | null>(null)
  const [say, setSay] = useState(intro('learn', 'spots', b.par))
  const [pi, react] = usePi('focus')
  const gridRef = useRef<HTMLDivElement>(null)
  const bodies = useRef<(HTMLDivElement | null)[]>([])
  const [moods, setMoods] = useState<(Mood | null)[]>([null, null, null])
  const [facing, setFacing] = useState<([number, number] | null)[]>([null, null, null])
  const [blink, setBlink] = useState<number | null>(null)
  const [bubbles, setBubbles] = useState<{ id: number; i: number; text: string }[]>([])
  const [, setTick] = useState(0)
  const lastAct = useRef(Date.now())
  const ids = useRef(0)
  const moodTimers = useRef<number[]>([])
  const drag = useRef<{ x: number; y: number; c: number; i: number; onBot: boolean } | null>(null)
  const n = b.n, rc = (c: number) => [Math.floor(c / n), c % n] as const, pct = (k: number) => `${(k * 100) / n}%`

  /** Show a mood for a while (or until the next one), then go back to the robot's resting face. */
  const mood = useCallback((i: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[i])
    setMoods(a => a.map((x, j) => (j === i ? m : x)))
    if (ms) moodTimers.current[i] = window.setTimeout(() => setMoods(a => a.map((x, j) => (j === i ? null : x))), ms)
  }, [])
  const bubble = useCallback((i: number, text: string, delay = 0) => {
    window.setTimeout(() => {
      const id = ++ids.current
      setBubbles(a => [...a, { id, i, text }])
      window.setTimeout(() => setBubbles(a => a.filter(x => x.id !== id)), 1300)
    }, delay)
  }, [])
  const hop = useCallback((i: number, times = 1, delay = 0) => {
    if (reduce) return
    window.setTimeout(() => bodies.current[i]?.animate([...Array.from({ length: times }, () => [{ translate: '0 0' }, { translate: '0 -22%' }]).flat(), { translate: '0 0' }], { duration: 260 * times, easing: 'ease-in-out' }), delay)
  }, [reduce])

  // Life between moves: blinks, Bop dozing off, Pip fidgeting.
  useEffect(() => {
    const id = window.setInterval(() => {
      setTick(t => t + 1)
      if (Math.random() < 0.3) { const i = Math.floor(Math.random() * pos.length); setBlink(i); window.setTimeout(() => setBlink(null), 130) }
      const idle = Date.now() - lastAct.current
      if (!over && idle > 12000 && idle % 9000 < 400) bubble(1, 'Zzz\u2026')
      if (!reduce && !over && Math.random() < 0.06) bodies.current[2]?.animate([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '-3deg' }, { rotate: '0deg' }], { duration: 300 })
    }, 400)
    return () => window.clearInterval(id)
  }, [pos.length, over, reduce, bubble])

  const fresh = useCallback((lv: Level = level) => {
    const nb = gen(lv)
    setLevel(lv); setB(nb); setPos(nb.robots); setHist([]); setSel(0); setHint(0); setOver(null); setMover(null); setGhost(null)
    setMoods([null, null, null]); setFacing([null, null, null]); setBubbles([]); lastAct.current = Date.now()
    setSay(intro(lv, look, nb.par))
  }, [level, look])

  const rest = over ? 0 : solve(n, b.walls, pos, b.target)?.par
  const bestNow = rest == null ? null : hist.length + rest
  const next = hint >= 2 && !over ? solve(n, b.walls, pos, b.target)?.moves[0] : undefined

  const move = useCallback((i: number, d: number) => {
    if (over) return
    const D = DIRS[d], to = slide(n, b.walls, pos, i, d), body = bodies.current[i], C = CAST[i]
    lastAct.current = Date.now()
    if (to === pos[i]) {
      sfx.bump(); botSfx.voice(i, 'no'); buzz(8); mood(i, 'cross', 700); bubble(i, line(C.blocked))
      if (!reduce) body?.animate([{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '-5deg' }, { rotate: '0deg' }], { duration: 320 })
      return
    }
    const cells = Math.abs(rc(to)[0] - rc(pos[i])[0]) + Math.abs(rc(to)[1] - rc(pos[i])[1])
    const np = pos.slice(); np[i] = to
    const hit = np.findIndex((p, j) => j !== i && p === to + D.dr * n + D.dc && !(b.walls[to] & D.bit))
    const t = reduce ? 0 : travel(cells)
    const goal = i === 0 && to === b.target
    setMover({ i, t }); setPos(np); setHist(h => [...h, pos]); setSel(i); setGhost(null); botSfx.whirr(cells); botSfx.voice(i)
    mood(i, 'wow'); setFacing(f => f.map((x, j) => (j === i ? [D.dc, D.dr] : x)))
    if (cells >= 3 || Math.random() < 0.35) bubble(i, line(C.go))
    // Lean back while sliding, like a cart that just set off.
    if (!reduce) body?.animate([{ rotate: '0deg' }, { rotate: `${-D.dc * 10}deg`, offset: 0.35 }, { rotate: '0deg' }], { duration: t })
    window.setTimeout(() => {
      if (hit >= 0) {
        sfx.knock()
        const H = CAST[hit]
        if (i === 0 && H.help) { mood(hit, 'happy', 1100); bubble(hit, H.help, 120); botSfx.voice(hit) }
        else { mood(hit, 'cross', 900); if (H.hit) bubble(hit, H.hit, 60); botSfx.voice(hit, 'no') }
        if (!reduce) bodies.current[hit]?.animate([{ rotate: '0deg' }, { rotate: `${D.dc ? 8 * D.dc : -6}deg` }, { rotate: '0deg' }], { duration: 240 })
      } else sfx.bump()
      if (!goal) mood(i, cells >= 4 ? 'dizzy' : null, cells >= 4 ? 700 : undefined)
      window.setTimeout(() => setFacing(f => f.map((x, j) => (j === i ? null : x))), 500)
      buzz(10)
      if (!reduce && body) { body.style.transformOrigin = `${50 + D.dc * 50}% ${50 + D.dr * 50}%`; body.animate([{ scale: '1 1' }, { scale: `${D.dc ? 0.84 : 1.1} ${D.dr ? 0.84 : 1.1}` }, { scale: '1 1' }], { duration: 170, easing: 'ease-out' }) }
    }, t)
    if (goal) {
      const st = starsFor(hist.length + 1, b.par, hint >= 2)
      setOver({ stars: st })
      window.setTimeout(() => {
        sfx.win(); react(st === 3 ? 'party' : 'proud')
        mood(0, 'happy'); bubble(0, CAST[0].win)
        for (let j = 1; j < np.length; j++) { mood(j, 'happy'); hop(j, 2, 150 * j); bubble(j, CAST[j].win, 300 + 250 * j) }
        if (!reduce) body?.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -30%', rotate: '180deg' }, { translate: '0 0', rotate: '360deg' }, { translate: '0 -15%', rotate: '360deg' }, { translate: '0 0', rotate: '360deg' }], { duration: 760, easing: 'ease-out' })
      }, t + 120)
      setSay(hist.length + 1 <= b.par ? 'Right on par!' : 'Zip is home! Now can you do it in par?')
    } else if (hist.length === 0 && i !== 0) { react('aha'); setSay('A robot can be a wall for another one.') }
  }, [over, n, b, pos, hist, hint, reduce, react, mood, bubble, hop])

  const stops = (i: number) => [0, 1, 2, 3].map(d => ({ d, to: slide(n, b.walls, pos, i, d) })).filter(s => s.to !== pos[i])
  const cellAt = (x: number, y: number) => {
    const r = gridRef.current!.getBoundingClientRect(), k = Math.floor(((x - r.left) / r.width) * n), rr = Math.floor(((y - r.top) / r.height) * n)
    return k < 0 || rr < 0 || k >= n || rr >= n ? -1 : rr * n + k
  }
  const blockers = hint >= 1 && !over ? DIRS.flatMap(D => {
    const [r, k] = rc(b.target), rr = r + D.dr, kk = k + D.dc
    return b.walls[b.target] & D.bit || rr < 0 || kk < 0 || rr >= n || kk >= n ? [] : [rr * n + kk]
  }) : []

  const pick = (i: number) => {
    setSel(i); lastAct.current = Date.now(); botSfx.voice(i); mood(i, 'happy', 500); hop(i)
    if (Math.random() < 0.5) bubble(i, CAST[i].picked)
  }
  const undo = () => { if (!hist.length || over) return; lastAct.current = Date.now(); setMover(null); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); sfx.tap() }
  const restart = () => { setMover(null); setPos(b.robots); setHist([]); setOver(null); setSay('Fresh start, same board.') }
  const doHint = () => {
    if (over) return
    if (hint === 0) { setHint(1); react('aha'); setSay('Zip only stops on the star if something blocks it there. Yellow squares are where another robot would make that wall.') }
    else { setHint(2); react('encourage'); setSay('The ringed robot moves next, the way the arrow points. (This caps you at 2 stars.)') }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (over) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(sel ?? 0, d) }
      else if (['1', '2', '3'].includes(e.key) && +e.key <= pos.length) pick(+e.key - 1)
      else if (e.key === 'z' || e.key === 'Z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const cellBox = (c: number) => { const [r, k] = rc(c); return { left: pct(k), top: pct(r), width: pct(1), height: pct(1) } }
  const trail = (from: number, to: number, color: string, key: string) => {
    const [r1, k1] = rc(from), [r2, k2] = rc(to), w = 100 / n
    return <div key={key} className="pointer-events-none absolute z-[2] rounded-full opacity-30" style={{ background: color, top: `${Math.min(r1, r2) * w + w * 0.4}%`, left: `${Math.min(k1, k2) * w + w * 0.4}%`, height: `${Math.abs(r1 - r2) * w + w * 0.2}%`, width: `${Math.abs(k1 - k2) * w + w * 0.2}%` }} />
  }
  const ghostTo = ghost ? slide(n, b.walls, pos, ghost.i, ghost.d) : -1
  /** Where a robot looks when it isn't moving: Zip at the star, the others at whoever is picked, or at Zip. */
  const gazeAt = (i: number): [number, number] => {
    const to = over ? pos[i] + n : i === 0 ? b.target : sel != null && sel !== i ? pos[sel] : pos[0]
    const [r, k] = rc(pos[i]), [r2, k2] = rc(to)
    return [k2 - k, r2 - r]
  }

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Robots (prototype)" sub="Slide the starred robot onto the star." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={v => { setLook(v); setGhost(null); setSay(intro(level, v, b.par)) }} options={LOOKS} />
        <Segmented value={level} onChange={v => fresh(v)} options={[{ v: 'learn', label: 'Learn' }, { v: 'easy', label: 'Easy' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Card className="!py-2"><div className={`num font-display text-2xl font-bold ${hist.length > b.par ? 'text-bad' : ''}`}>{hist.length}</div><div className="text-xs text-muted">moves</div></Card>
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{b.par}</div><div className="text-xs text-muted">par</div></Card>
        <Card className="!py-2"><div className="font-display text-2xl font-bold text-[#d99a00]">{[1, 2, 3].map(k => <span key={k} className={bestNow != null && k <= starsFor(bestNow, b.par, hint >= 2) ? '' : 'opacity-25'}>★</span>)}</div><div className="text-xs text-muted">still possible</div></Card>
      </div>
      <div className="my-3 flex items-center gap-3">
        <Mascot {...pi} size={64} />
        <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold" aria-live="polite">{say}</p>
      </div>

      <div className="mx-auto mb-3 grid max-w-[440px] grid-cols-3 gap-2">
        {CAST.slice(0, pos.length).map((c, i) => (
          <Card key={c.name} className="!px-2 !py-1.5 text-xs leading-tight text-muted">
            <b className="flex items-center gap-1.5 font-display text-[15px] text-ink"><i className="h-3 w-3 rounded" style={{ background: COLORS[i][0] }} />{c.name}</b>{c.trait}
          </Card>
        ))}
      </div>
      <div className="relative mx-auto aspect-square w-full max-w-[440px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)]" style={{ touchAction: 'none', userSelect: 'none' }}
        onPointerDown={e => {
          if (over) return
          const c = cellAt(e.clientX, e.clientY), i = pos.indexOf(c)
          drag.current = { x: e.clientX, y: e.clientY, c, i: i >= 0 ? i : sel ?? 0, onBot: i >= 0 }
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onPointerMove={e => {
          const d = drag.current; if (!d || look !== 'swipe') return
          const dx = e.clientX - d.x, dy = e.clientY - d.y
          const dir = Math.hypot(dx, dy) < 14 ? null : Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)
          setGhost(dir == null ? null : { i: d.i, d: dir })
        }}
        onPointerUp={() => {
          const d = drag.current; drag.current = null; if (!d) return
          if (look === 'swipe' && ghost) { move(ghost.i, ghost.d); return }
          const spot = look === 'spots' && sel != null ? stops(sel).find(s => s.to === d.c) : undefined
          if (spot && sel != null) { move(sel, spot.d); return }
          if (d.onBot) pick(d.i)
        }}
        onPointerCancel={() => { drag.current = null; setGhost(null) }}>
        <div ref={gridRef} className="relative h-full w-full overflow-hidden rounded-2xl">
          {Array.from({ length: n * n }, (_, c) => {
            const [r, k] = rc(c)
            return <div key={c} className="absolute" style={{ ...cellBox(c), background: blockers.includes(c) ? '#ffc83d88' : (r + k) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} />
          })}
          <div className="absolute grid place-items-center" style={cellBox(b.target)}>
            <svg viewBox="0 0 24 24" className="h-[72%] w-[72%] drop-shadow-[0_2px_0_#d64545]"><path fill="#ff6b6b" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
          </div>
          {Array.from({ length: n * n }, (_, c) => {
            const [r, k] = rc(c), out = []
            if (k < n - 1 && b.walls[c] & 2) out.push(<div key={`r${c}`} className="absolute z-[3] rounded bg-[light-dark(#4a2fc4,#c9b8ff)]" style={{ left: `calc(${pct(k + 1)} - 3px)`, top: `calc(${pct(r)} - 2px)`, width: 6, height: `calc(${pct(1)} + 4px)` }} />)
            if (r < n - 1 && b.walls[c] & 4) out.push(<div key={`d${c}`} className="absolute z-[3] rounded bg-[light-dark(#4a2fc4,#c9b8ff)]" style={{ top: `calc(${pct(r + 1)} - 3px)`, left: `calc(${pct(k)} - 2px)`, height: 6, width: `calc(${pct(1)} + 4px)` }} />)
            return out
          })}
          {look === 'spots' && sel != null && !over && stops(sel).map(s => [
            trail(pos[sel], s.to, COLORS[sel][0], `t${s.d}`),
            <div key={`s${s.d}`} className="absolute z-[4] grid place-items-center" style={cellBox(s.to)}>
              <i className="h-[38%] w-[38%] animate-pulse rounded-full border-[3px] border-dashed" style={{ borderColor: COLORS[sel][0], background: `${COLORS[sel][0]}38` }} />
            </div>,
          ])}
          {ghost && ghostTo !== pos[ghost.i] && [
            trail(pos[ghost.i], ghostTo, COLORS[ghost.i][0], 'gt'),
            <div key="g" className="pointer-events-none absolute z-[4] opacity-50" style={cellBox(ghostTo)}><div className="absolute inset-[9%] rounded-[28%] border-[3px] border-dashed" style={{ borderColor: COLORS[ghost.i][0] }} /></div>,
          ]}
          {pos.map((p, i) => {
            const [r, k] = rc(p), t = mover?.i === i ? mover.t : 0
            return (
              <div key={i} className="absolute left-0 top-0 z-[5]" aria-label={`${CAST[i].name}, ${CAST[i].trait}`}
                style={{ width: pct(1), height: pct(1), transform: `translate(${k * 100}%, ${r * 100}%)`, transition: `transform ${t}ms cubic-bezier(.2,.8,.25,1)` }}>
                <div ref={el => { bodies.current[i] = el }} className="absolute inset-[9%] rounded-[28%]"
                  style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)`, outline: next?.robot === i ? '3px dashed #ffc83d' : sel === i && !over ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
                  <Hat kind={CAST[i].hat} side={COLORS[i][1]} hero={i === 0} />
                  <Face mood={moods[i] ?? (i === 1 && !over && Date.now() - lastAct.current > 7000 ? 'sleepy' : 'idle')} blink={blink === i} color={COLORS[i][0]}
                    gx={facing[i]?.[0] ?? gazeAt(i)[0]} gy={facing[i]?.[1] ?? gazeAt(i)[1]} />
                  {next?.robot === i && <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-[#ffc83d] [text-shadow:0_2px_0_#d99a00]">{'↑→↓←'[next.dir]}</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div className="pointer-events-none absolute inset-2 z-[8]">
          {bubbles.map(bb => {
            const [r, k] = rc(pos[bb.i]), w = 100 / n, top = r === 0
            return <span key={bb.id} className={`absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)] ${top ? '-translate-x-1/2' : '-translate-x-1/2 -translate-y-full'}`}
              style={{ left: `${(k + 0.5) * w}%`, top: top ? `${(r + 1) * w}%` : `${r * w + w * 0.05}%` }}>{bb.text}</span>
          })}
        </div>
      </div>

      {over
        ? <Card className="mt-4">
            <div className="text-3xl tracking-widest text-[#d99a00]">{[1, 2, 3].map(k => <span key={k} className={k <= over.stars ? '' : 'text-line'}>★</span>)}</div>
            <h2 className="font-display text-2xl font-bold">Zip is home in {hist.length} moves</h2>
            <p className="mt-2"><b>Why move another robot first?</b> A robot only stops at a wall or another robot. The star had nothing to stop Zip from where Zip could come, so the shortest way parks {CAST[b.solution.find(m => m.robot !== 0)?.robot ?? 1].name} as a wall first. Par is {b.par}: the computer tried every position of every robot.</p>
            <div className="mt-3 flex gap-2"><Btn tone="violet" className="flex-1" onClick={() => fresh()}>Next board</Btn><Btn tone="white" onClick={restart}>Replay</Btn></div>
          </Card>
        : <div className="mt-4 grid grid-cols-4 gap-2">
            <Btn tone="white" className="!px-2 !text-base" onClick={undo} disabled={!hist.length}>Undo</Btn>
            <Btn tone="white" className="!px-2 !text-base" onClick={restart} disabled={!hist.length}>Restart</Btn>
            <Btn tone="sun" className="!px-2 !text-base" onClick={doHint} disabled={hint >= 2}>{hint === 0 ? 'Hint' : 'Next move'}</Btn>
            <Btn tone="violet" className="!px-2 !text-base" onClick={() => fresh()}>New</Btn>
          </div>}

      <Card className="mt-6">
        <p className="font-display text-lg font-bold">Feedback moments</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [0, 1, 2].forEach((i, k) => window.setTimeout(() => { botSfx.voice(i); mood(i, 'happy', 500); hop(i); bubble(i, CAST[i].picked) }, k * 350))}>Say hello</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [0, 1, 2].forEach((i, k) => window.setTimeout(() => { botSfx.voice(i, 'no'); mood(i, 'cross', 700); bubble(i, line(CAST[i].blocked)) }, k * 350))}>Can't move</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [1, 3, 6].forEach((c, k) => setTimeout(() => botSfx.whirr(c), k * 500))}>Slide 1, 3, 6</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => sfx.bump()}>Stop at a wall</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.knock(); mood(1, 'happy', 1100); bubble(1, CAST[1].help) }}>Zip stops at Bop</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.win(); react('party') }}>Home at par</Btn>
        </div>
        <p className="mt-3 text-sm text-muted">{look === 'spots'
          ? 'Spots: tap a robot, then tap one of its glowing landing spots. Keys: 1 2 3 pick a robot, arrows move it, Z undoes.'
          : 'Swipe: drag a robot the way it should go (a ghost shows where it stops); a swipe on empty board moves the picked robot. Keys: 1 2 3, arrows, Z.'}</p>
      </Card>
    </div>
  )
}
