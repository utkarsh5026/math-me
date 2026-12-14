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
  /** A robot is picked: a two-note square beep, pitched per robot. */
  beep(i: number) { const p = Math.pow(2, (i * 3) / 12); tone(990 * p, 0, 0.035, 'square', 0.03); tone(1320 * p, 0.045, 0.04, 'square', 0.03) },
  /** A robot slides: a short motor whirr that rises with distance. */
  whirr(cells: number) { tone(150, 0, Math.min(0.09 + cells * 0.055, 0.42), 'sawtooth', 0.025, 150 + cells * 40) },
}

// ---- Page ----
const COLORS = [['#ff6b6b', '#d64545', 'red'], ['#6fd3ff', '#2a9fd6', 'blue'], ['#22c493', '#138a66', 'green']]
const LOOKS: { v: Look; label: string }[] = [{ v: 'spots', label: 'Spots' }, { v: 'swipe', label: 'Swipe' }]
const travel = (cells: number) => Math.min(90 + cells * 55, 420)
const intro = (lv: Level, look: Look, par: number) => lv !== 'learn' ? `Par is ${par}. Plan which robot has to move first.`
  : look === 'spots' ? 'Tap a robot to see where it can stop, then tap a glowing spot.' : 'Swipe a robot the way you want it to slide.'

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
  const drag = useRef<{ x: number; y: number; c: number; i: number; onBot: boolean } | null>(null)
  const n = b.n, rc = (c: number) => [Math.floor(c / n), c % n] as const, pct = (k: number) => `${(k * 100) / n}%`

  const fresh = useCallback((lv: Level = level) => {
    const nb = gen(lv)
    setLevel(lv); setB(nb); setPos(nb.robots); setHist([]); setSel(0); setHint(0); setOver(null); setMover(null); setGhost(null)
    setSay(intro(lv, look, nb.par))
  }, [level, look])

  const rest = over ? 0 : solve(n, b.walls, pos, b.target)?.par
  const bestNow = rest == null ? null : hist.length + rest
  const next = hint >= 2 && !over ? solve(n, b.walls, pos, b.target)?.moves[0] : undefined

  const move = useCallback((i: number, d: number) => {
    if (over) return
    const D = DIRS[d], to = slide(n, b.walls, pos, i, d), body = bodies.current[i]
    if (to === pos[i]) { sfx.bump(); buzz(8); if (!reduce) body?.animate([{ translate: '0 0' }, { translate: `${D.dc * 6}% ${D.dr * 6}%` }, { translate: '0 0' }], { duration: 140 }); return }
    const cells = Math.abs(rc(to)[0] - rc(pos[i])[0]) + Math.abs(rc(to)[1] - rc(pos[i])[1])
    const np = pos.slice(); np[i] = to
    const hit = np.findIndex((p, j) => j !== i && p === to + D.dr * n + D.dc && !(b.walls[to] & D.bit))
    const t = reduce ? 0 : travel(cells)
    setMover({ i, t }); setPos(np); setHist(h => [...h, pos]); setSel(i); setGhost(null); botSfx.whirr(cells)
    setTimeout(() => {
      if (hit >= 0) { sfx.knock(); if (!reduce) bodies.current[hit]?.animate([{ rotate: '0deg' }, { rotate: `${D.dc ? 6 : -6}deg` }, { rotate: '0deg' }], { duration: 220 }) } else sfx.bump()
      buzz(10)
      if (!reduce && body) { body.style.transformOrigin = `${50 + D.dc * 50}% ${50 + D.dr * 50}%`; body.animate([{ scale: '1 1' }, { scale: `${D.dc ? 0.84 : 1.1} ${D.dr ? 0.84 : 1.1}` }, { scale: '1 1' }], { duration: 170, easing: 'ease-out' }) }
    }, t)
    if (i === 0 && to === b.target) {
      const st = starsFor(hist.length + 1, b.par, hint >= 2)
      setOver({ stars: st })
      setTimeout(() => { sfx.win(); react(st === 3 ? 'party' : 'proud'); if (!reduce) body?.animate([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -30%', rotate: '180deg' }, { translate: '0 0', rotate: '360deg' }], { duration: 520, easing: 'ease-out' }) }, t + 120)
      setSay(hist.length + 1 <= b.par ? 'Right on par!' : 'Home! Now can you do it in par?')
    } else if (hist.length === 0 && i !== 0) { react('aha'); setSay('A robot can be a wall for another one.') }
  }, [over, n, b, pos, hist, hint, reduce, react])

  const stops = (i: number) => [0, 1, 2, 3].map(d => ({ d, to: slide(n, b.walls, pos, i, d) })).filter(s => s.to !== pos[i])
  const cellAt = (x: number, y: number) => {
    const r = gridRef.current!.getBoundingClientRect(), k = Math.floor(((x - r.left) / r.width) * n), rr = Math.floor(((y - r.top) / r.height) * n)
    return k < 0 || rr < 0 || k >= n || rr >= n ? -1 : rr * n + k
  }
  const blockers = hint >= 1 && !over ? DIRS.flatMap(D => {
    const [r, k] = rc(b.target), rr = r + D.dr, kk = k + D.dc
    return b.walls[b.target] & D.bit || rr < 0 || kk < 0 || rr >= n || kk >= n ? [] : [rr * n + kk]
  }) : []

  const undo = () => { if (!hist.length || over) return; setMover(null); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); sfx.tap() }
  const restart = () => { setMover(null); setPos(b.robots); setHist([]); setOver(null); setSay('Fresh start, same board.') }
  const doHint = () => {
    if (over) return
    if (hint === 0) { setHint(1); react('aha'); setSay('Your robot only stops on the star if something blocks it there. Yellow squares are where another robot would make that wall.') }
    else { setHint(2); react('encourage'); setSay('The ringed robot moves next, the way the arrow points. (This caps you at 2 stars.)') }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (over) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(sel ?? 0, d) }
      else if (['1', '2', '3'].includes(e.key) && +e.key <= pos.length) { setSel(+e.key - 1); botSfx.beep(+e.key - 1) }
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

      <div className="mx-auto aspect-square w-full max-w-[440px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)]" style={{ touchAction: 'none', userSelect: 'none' }}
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
          if (d.onBot) { setSel(d.i); botSfx.beep(d.i); if (!reduce) bodies.current[d.i]?.animate([{ scale: '1' }, { scale: '1.12' }, { scale: '1' }], { duration: 160 }) }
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
              <div key={i} className="absolute left-0 top-0 z-[5]" aria-label={`${COLORS[i][2]} robot${i === 0 ? ', the one to get home' : ''}`}
                style={{ width: pct(1), height: pct(1), transform: `translate(${k * 100}%, ${r * 100}%)`, transition: `transform ${t}ms cubic-bezier(.2,.8,.25,1)` }}>
                <div ref={el => { bodies.current[i] = el }} className="absolute inset-[9%] rounded-[28%]"
                  style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)`, outline: next?.robot === i ? '3px dashed #ffc83d' : sel === i && !over ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
                  <span className="absolute left-1/2 top-[-4%] h-[16%] w-[16%] -translate-x-1/2 rounded-full" style={{ background: i === 0 ? '#ffc83d' : COLORS[i][1] }} />
                  <span className="absolute inset-x-[18%] top-[30%] flex h-[26%] justify-between">
                    <i className="relative w-[30%] rounded-full bg-white after:absolute after:inset-[25%] after:rounded-full after:bg-deep" />
                    <i className="relative w-[30%] rounded-full bg-white after:absolute after:inset-[25%] after:rounded-full after:bg-deep" />
                  </span>
                  {next?.robot === i && <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-[#ffc83d] [text-shadow:0_2px_0_#d99a00]">{'↑→↓←'[next.dir]}</span>}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {over
        ? <Card className="mt-4">
            <div className="text-3xl tracking-widest text-[#d99a00]">{[1, 2, 3].map(k => <span key={k} className={k <= over.stars ? '' : 'text-line'}>★</span>)}</div>
            <h2 className="font-display text-2xl font-bold">Home in {hist.length} moves</h2>
            <p className="mt-2"><b>Why move another robot first?</b> A robot only stops at a wall or another robot. The star had nothing to stop yours from where it could come, so the shortest way parks the {COLORS[b.solution.find(m => m.robot !== 0)?.robot ?? 1][2]} robot as a wall first. Par is {b.par}: the computer tried every position of every robot.</p>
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
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [0, 1, 2].forEach((i, k) => setTimeout(() => botSfx.beep(i), k * 160))}>Pick a robot</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [1, 3, 6].forEach((c, k) => setTimeout(() => botSfx.whirr(c), k * 500))}>Slide 1, 3, 6</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => sfx.bump()}>Stop at a wall</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => sfx.knock()}>Stop at a robot</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.win(); react('party') }}>Home at par</Btn>
        </div>
        <p className="mt-3 text-sm text-muted">{look === 'spots'
          ? 'Spots: tap a robot, then tap one of its glowing landing spots. Keys: 1 2 3 pick a robot, arrows move it, Z undoes.'
          : 'Swipe: drag a robot the way it should go (a ghost shows where it stops); a swipe on empty board moves the picked robot. Keys: 1 2 3, arrows, Z.'}</p>
      </Card>
    </div>
  )
}
