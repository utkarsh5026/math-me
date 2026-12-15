import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { blockers, DIRS, generate, innerWalls, wallAt, type WallSeg, levelKey, LEVELS, RULES, slide, solve, starsFor, stops, xpForBoard, type Board, type Level } from '../lib/robots'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Robots, the "Spots" design: tap a robot and the cells where it can stop
 * glow, then tap one to send it sliding there. The robots are a cast: Zip
 * (the hero, impatient), Bop (sleepy) and Pip (jumpy), each with a face that
 * blinks, follows the action and changes with mood, its own voice and lines,
 * and reactions to bumps, long slides, being knocked into and winning.
 * The logic, par and the board generator live in src/lib/robots.ts.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:robots:level'
/** Face and side colours: Zip red, Bop blue, Pip green. */
const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']] as const
/** Brick walls: face, mortar and dust. */
const BRICK = '#ffa76b', MORTAR = '#a8521c', DUST = '#d6c3a8'
/** A slide's length on screen: quick for one cell, a little longer for each cell after. */
const travel = (cells: number) => 110 + cells * 55

type Mood = 'idle' | 'sleepy' | 'wow' | 'happy' | 'cross' | 'dizzy'
const CAST = [
  { name: 'Zip', trait: 'wants the star, now', hat: 'antenna', go: ['Wheee!', 'Zoom!', 'Here I go!'], blocked: ['Can’t go!', 'Stuck!'], hit: '', help: '', picked: 'Ready!', win: 'I did it!' },
  { name: 'Bop', trait: 'is a bit sleepy', hat: 'cap', go: ['Huh? Okay…', 'Mmkay.', 'Fine, fine.'], blocked: ['Nope.'], hit: 'Oof!', help: 'Glad to help.', picked: 'Hm?', win: 'Yay…' },
  { name: 'Pip', trait: 'is very jumpy', hat: 'tuft', go: ['Eek!', 'Whoa whoa!', 'Okay okay!'], blocked: ['Can’t!'], hit: 'Hey!', help: 'You’re welcome!', picked: 'Me?!', win: 'Hooray!' },
] as const
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

export default function Robots() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]

  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('robots'); setRound(x => x + 1) }}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('robots'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.n}×{r.n} · {r.robots} robots · par {parRange(r.par)}</span>} />} />
  )
}

function Game({ board: b, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const [pos, setPos] = useState<number[]>(() => [...b.robots])
  const [hist, setHist] = useState<number[][]>([])
  const [sel, setSel] = useState(0)
  const [mover, setMover] = useState<{ i: number; t: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [home, setHome] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const moves = hist.length

  // The cast's life: moods, where each robot looks, blinks and speech bubbles.
  const [moods, setMoods] = useState<(Mood | null)[]>([null, null, null])
  const [facing, setFacing] = useState<([number, number] | null)[]>([null, null, null])
  const [blink, setBlink] = useState<number | null>(null)
  const [bubbles, setBubbles] = useState<{ id: number; i: number; text: string }[]>([])
  const [, setTick] = useState(0)
  const lastAct = useRef(Date.now())
  const ids = useRef(0)
  const bodies = useRef<(HTMLDivElement | null)[]>([])
  const bricks = useRef(new Map<string, SVGGElement | null>())
  const [dust, setDust] = useState<{ id: number; seg: WallSeg; d: number }[]>([])

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(moves > 0 && !celebrate)

  /** Show a mood for a while (or until the next one), then go back to the robot's resting face. */
  const mood = useCallback((i: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[i])
    setMoods(a => a.map((x, j) => (j === i ? m : x)))
    if (ms) moodTimers.current[i] = window.setTimeout(() => setMoods(a => a.map((x, j) => (j === i ? null : x))), ms)
  }, [])
  const bubble = useCallback((i: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a, { id, i, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1300)
  }, delay), [later])
  const hop = useCallback((i: number, times = 1, delay = 0) => {
    if (reduce) return
    later(() => bodies.current[i]?.animate?.([...Array.from({ length: times }, () => [{ translate: '0 0' }, { translate: '0 -22%' }]).flat(), { translate: '0 0' }], { duration: 260 * times, easing: 'ease-in-out' }), delay)
  }, [reduce, later])

  /** A robot hit the wall on side d of its cell: the bricks jolt one after another and, if it slid in, dust puffs off. */
  const shake = useCallback((cell: number, d: number, puff: boolean) => {
    const seg = wallAt(n, b.walls, cell, d)
    if (!seg) return false
    sfx.thud()
    if (reduce) return true
    const g = bricks.current.get(`${seg.cell}${seg.side}`), D = DIRS[d]
    ;[...(g?.children ?? [])].forEach((el, k) => (el as SVGElement).animate?.([{ translate: '0 0' }, { translate: `${D.dc * 0.06}px ${D.dr * 0.06}px` }, { translate: '0 0' }], { duration: 140, delay: k * 50 }))
    if (puff) {
      const id = ++ids.current
      setDust(a => [...a, { id, seg, d }])
      later(() => setDust(a => a.filter(x => x.id !== id)), 450)
    }
    return true
  }, [n, b.walls, reduce, later])

  // Between moves: blinks, Bop dozing off, Pip fidgeting.
  useEffect(() => {
    if (home) return
    const id = window.setInterval(() => {
      setTick(t => t + 1)
      if (Math.random() < 0.3) { setBlink(Math.floor(Math.random() * b.robots.length)); later(() => setBlink(null), 130) }
      const idle = Date.now() - lastAct.current
      if (b.robots.length > 1 && idle > 12000 && idle % 9000 < 400) bubble(1, 'Zzz…')
      if (!reduce && b.robots.length > 2 && Math.random() < 0.06) bodies.current[2]?.animate?.([{ rotate: '0deg' }, { rotate: '-4deg' }, { rotate: '4deg' }, { rotate: '-3deg' }, { rotate: '0deg' }], { duration: 300 })
    }, 400)
    return () => window.clearInterval(id)
  }, [home, reduce, b.robots.length, bubble, later])

  const rc = (c: number) => [Math.floor(c / n), c % n] as const
  const pct = (k: number) => `${(k * 100) / n}%`

  function move(i: number, d: number) {
    if (home) return
    const D = DIRS[d], to = slide(n, b.walls, pos, i, d), body = bodies.current[i], C = CAST[i]
    lastAct.current = Date.now()
    if (to === pos[i]) {
      if (!shake(pos[i], d, false)) sfx.bump()
      sfx.voice(i, true); buzz(8); mood(i, 'cross', 700); bubble(i, line(C.blocked))
      if (!reduce) body?.animate?.([{ rotate: '0deg' }, { rotate: '-9deg' }, { rotate: '9deg' }, { rotate: '-5deg' }, { rotate: '0deg' }], { duration: 320 })
      return
    }
    started.current ??= performance.now()
    const [r0, k0] = rc(pos[i]), [r1, k1] = rc(to), cells = Math.abs(r1 - r0) + Math.abs(k1 - k0)
    const np = pos.slice(); np[i] = to
    // The robot it stopped against, if it stopped against one rather than a wall.
    const hit = np.findIndex((p, j) => j !== i && p === to + D.dr * n + D.dc && !(b.walls[to] & D.bit))
    const t = reduce ? 0 : travel(cells), goal = i === 0 && to === b.target, nextMoves = moves + 1
    setMover({ i, t }); setPos(np); setHist(h => [...h, pos]); setSel(i); setMsg('')
    sfx.whirr(cells); sfx.voice(i)
    mood(i, 'wow'); setFacing(f => f.map((x, j) => (j === i ? [D.dc, D.dr] : x)))
    if (cells >= 3 || Math.random() < 0.35) bubble(i, line(C.go))
    // Lean back while sliding, like a cart that just set off.
    if (!reduce) body?.animate?.([{ rotate: '0deg' }, { rotate: `${-D.dc * 10}deg`, offset: 0.35 }, { rotate: '0deg' }], { duration: t })
    later(() => {
      if (hit >= 0) {
        sfx.knock()
        const H = CAST[hit]
        if (i === 0 && H.help) { mood(hit, 'happy', 1100); bubble(hit, H.help, 120); sfx.voice(hit) }
        else { mood(hit, 'cross', 900); if (H.hit) bubble(hit, H.hit, 60); sfx.voice(hit, true) }
        if (!reduce) bodies.current[hit]?.animate?.([{ rotate: '0deg' }, { rotate: `${D.dc ? 8 * D.dc : -6}deg` }, { rotate: '0deg' }], { duration: 240 })
      } else if (!shake(to, d, true)) sfx.bump()
      if (!goal) mood(i, cells >= 4 ? 'dizzy' : null, cells >= 4 ? 700 : undefined)
      later(() => setFacing(f => f.map((x, j) => (j === i ? null : x))), 500)
      buzz(10)
      // A squash against whatever stopped it.
      if (!reduce && body) { body.style.transformOrigin = `${50 + D.dc * 50}% ${50 + D.dr * 50}%`; body.animate?.([{ scale: '1 1' }, { scale: `${D.dc ? 0.84 : 1.1} ${D.dr ? 0.84 : 1.1}` }, { scale: '1 1' }], { duration: 170, easing: 'ease-out' }) }
    }, t)
    if (goal) {
      setHome(true)
      const stars = starsFor(nextMoves, b.par, hint >= 2)
      later(() => {
        sfx.win(); react(stars === 3 ? 'party' : 'proud')
        mood(0, 'happy'); bubble(0, CAST[0].win)
        for (let j = 1; j < np.length; j++) { mood(j, 'happy'); hop(j, 2, 150 * j); bubble(j, CAST[j].win, 300 + 250 * j) }
        if (!reduce) body?.animate?.([{ translate: '0 0', rotate: '0deg' }, { translate: '0 -30%', rotate: '180deg' }, { translate: '0 0', rotate: '360deg' }, { translate: '0 -15%', rotate: '360deg' }, { translate: '0 0', rotate: '360deg' }], { duration: 760, easing: 'ease-out' })
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('robots', { correct: 1, attempted: 1, durationMs: ms, score: nextMoves, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: hint >= 2, par: nextMoves <= b.par && hint < 2 })
        setWon({ reward, stars })
      }, t + 120)
      later(() => setCelebrate(true), t + (reduce ? 700 : 2200))
    } else if (nextMoves === b.par) setMsg("That's par used up, and Zip isn't home yet. Undo, or finish for fewer stars.")
    else if (moves === 0 && i !== 0) { react('aha'); setMsg(`${C.name} can be a wall for Zip.`) }
  }

  const pick = (i: number) => {
    if (home || i >= pos.length) return
    setSel(i); lastAct.current = Date.now(); sfx.voice(i); mood(i, 'happy', 500); hop(i)
    if (Math.random() < 0.5) bubble(i, CAST[i].picked)
  }
  const undo = () => {
    if (home || !hist.length) return
    lastAct.current = Date.now(); sfx.tap()
    setMover(null); setPos(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg('')
  }
  const nextHint = () => {
    if (home || !moves) return
    markTried('robots')
    if (hint === 0) { setHint(1); react('aha'); setMsg('Zip only stops on the star if something blocks it there. The yellow squares are where another robot would make that wall.'); return }
    setHint(2); react('encourage'); setMsg('Pi says: the ringed robot moves next, the way the arrow points.')
  }
  const next = hint >= 2 && !home ? solve(n, b.walls, pos, b.target)?.moves[0] : undefined
  const glow = hint >= 1 && !home ? blockers(n, b.walls, b.target) : []
  const spots = home ? [] : stops(n, b.walls, pos, sel)

  // Keyboard: 1 2 3 pick a robot, arrows slide it, Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(sel, d) }
      else if (['1', '2', '3'].includes(e.key)) pick(+e.key - 1)
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const helper = b.solution.find(m => m.robot !== 0)?.robot ?? 1
    return (
      <Celebrate reward={won.reward} kicker={kicker}
        headline="Zip is home!"
        sub={moves <= b.par ? 'Right on par' : `Par is ${b.par}. Can you match it?`}
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label="MOVES" tone="sky">{moves}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Why move another robot first?</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">
            A robot can't stop in open space, only at a wall or another robot. On this board nothing stops Zip on the star from any way Zip can arrive, so the shortest route parks {CAST[helper].name} beside the star first, as a wall. Par is {b.par}: the computer tried every position of every robot.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const cellAt = (x: number, y: number, el: HTMLElement) => {
    const box = el.getBoundingClientRect(), k = Math.floor(((x - box.left) / box.width) * n), r = Math.floor(((y - box.top) / box.height) * n)
    return k < 0 || r < 0 || k >= n || r >= n ? -1 : r * n + k
  }
  const cellBox = (c: number) => { const [r, k] = rc(c); return { left: pct(k), top: pct(r), width: pct(1), height: pct(1) } }
  /** Where a robot looks when it isn't moving: Zip at the star, the others at the picked robot, or at Zip. */
  const gazeAt = (i: number): [number, number] => {
    const to = home ? pos[i] + n : i === 0 ? b.target : sel !== i ? pos[sel] : pos[0]
    const [r, k] = rc(pos[i]), [r2, k2] = rc(to)
    return [k2 - k, r2 - r]
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Robots" sub="Help Zip reach the star. Robots slide until something stops them." />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mx-auto mt-3 grid max-w-[440px] gap-2" style={{ gridTemplateColumns: `repeat(${pos.length}, minmax(0, 1fr))` }}>
        {pos.map((_, i) => (
          <button key={i} type="button" onClick={() => pick(i)} aria-pressed={sel === i}
            className={`rounded-2xl bg-card px-2 py-1.5 text-left text-xs font-semibold leading-tight text-muted shadow-[0_3px_0_var(--color-side)] ${sel === i && !home ? 'outline-3 outline-ink' : ''}`}>
            <b className="flex items-center gap-1.5 font-display text-[15px] text-ink"><i className="size-3 rounded" style={{ background: COLORS[i][0] }} />{CAST[i].name}</b>{CAST[i].trait}
          </button>
        ))}
      </div>

      <div className="relative mx-auto mt-3 aspect-square w-full max-w-[440px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)] select-none" style={{ touchAction: 'manipulation' }}
        role="group" aria-label={`Robots board, ${n} by ${n}. ${CAST[sel].name} is picked and can stop on ${spots.length} cells.`}>
        <div className="relative h-full w-full overflow-hidden rounded-2xl"
          onClick={e => {
            const c = cellAt(e.clientX, e.clientY, e.currentTarget), i = pos.indexOf(c)
            if (i >= 0) { pick(i); return }
            const s = spots.find(x => x.to === c)
            if (s) move(sel, s.dir)
          }}>
          {Array.from({ length: n * n }, (_, c) => {
            const [r, k] = rc(c)
            return <div key={c} className="absolute" style={{ ...cellBox(c), background: glow.includes(c) ? '#ffc83d88' : (r + k) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} />
          })}
          <div className="absolute grid place-items-center" style={cellBox(b.target)}>
            <svg viewBox="0 0 24 24" aria-hidden className="h-[72%] w-[72%] drop-shadow-[0_2px_0_#d64545]"><path fill="#ff6b6b" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
          </div>
          <BrickWalls n={n} walls={b.walls} dust={dust} reduce={reduce} refs={bricks.current} />
          {spots.map(s => {
            const [r1, k1] = rc(pos[sel]), [r2, k2] = rc(s.to), w = 100 / n
            return [
              <div key={`t${s.dir}`} className="pointer-events-none absolute z-[2] rounded-full opacity-30" style={{ background: COLORS[sel][0], top: `${Math.min(r1, r2) * w + w * 0.4}%`, left: `${Math.min(k1, k2) * w + w * 0.4}%`, height: `${Math.abs(r1 - r2) * w + w * 0.2}%`, width: `${Math.abs(k1 - k2) * w + w * 0.2}%` }} />,
              <div key={`s${s.dir}`} className="absolute z-[4] grid cursor-pointer place-items-center" style={cellBox(s.to)} aria-label={`Slide ${CAST[sel].name} ${['up', 'right', 'down', 'left'][s.dir]}`}>
                <i className={`h-[38%] w-[38%] rounded-full border-[3px] border-dashed ${reduce ? '' : 'animate-pulse'}`} style={{ borderColor: COLORS[sel][0], background: `${COLORS[sel][0]}38` }} />
              </div>,
            ]
          })}
          {pos.map((p, i) => {
            const [r, k] = rc(p), t = mover?.i === i ? mover.t : 0
            return (
              <div key={i} className="absolute left-0 top-0 z-[5] cursor-pointer" aria-label={`${CAST[i].name}, ${CAST[i].trait}`}
                style={{ width: pct(1), height: pct(1), transform: `translate(${k * 100}%, ${r * 100}%)`, transition: `transform ${t}ms cubic-bezier(.2,.8,.25,1)` }}>
                <div ref={el => { bodies.current[i] = el }} className="absolute inset-[9%] rounded-[28%]"
                  style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)`, outline: next?.robot === i ? '3px dashed #ffc83d' : sel === i && !home ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
                  <Hat kind={CAST[i].hat} side={COLORS[i][1]} hero={i === 0} reduce={reduce} />
                  <Face mood={moods[i] ?? (i === 1 && !home && Date.now() - lastAct.current > 7000 ? 'sleepy' : 'idle')} blink={blink === i} color={COLORS[i][0]}
                    gx={facing[i]?.[0] ?? gazeAt(i)[0]} gy={facing[i]?.[1] ?? gazeAt(i)[1]} />
                  {next?.robot === i && <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-[#ffc83d] [text-shadow:0_2px_0_#d99a00]">{'↑→↓←'[next.dir]}</span>}
                </div>
              </div>
            )
          })}
        </div>
        <div aria-live="polite" className="pointer-events-none absolute inset-2 z-[8]">
          {bubbles.map(bb => {
            const [r, k] = rc(pos[bb.i]), w = 100 / n, top = r === 0
            return <span key={bb.id} className={`absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)] -translate-x-1/2 ${top ? '' : '-translate-y-full'}`}
              style={{ left: `${(k + 0.5) * w}%`, top: top ? `${(r + 1) * w}%` : `${r * w + w * 0.05}%` }}><span className="sr-only">{CAST[bb.i].name}: </span>{bb.text}</span>
          })}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (home ? 'Zip is home!' : moves === 0 ? 'Tap a robot, then tap a glowing spot to slide it there. Robots only stop at a wall or another robot.' : 'Get Zip onto the star.')}
        </p>
      </div>

      <AnimatePresence>
        {!home && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!moves || hint >= 2} onClick={nextHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{!moves ? 'Hints after 1 move' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
          </Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="robots">
        <p className="mt-2 font-semibold leading-relaxed text-body">A robot keeps sliding until something stops it, so it can only end up next to a wall, the edge or another robot. Look at the star: which of its four sides would stop Zip there?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">If a side has no wall, Zip slides straight past. So work backwards: park another robot on the far side of the star, then send Zip in from the other side. Often the best first move isn't Zip at all.</p>
      </Strategy>
    </div>
  )
}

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

/** Zip's glowing antenna, Bop's cap, Pip's tuft. */
function Hat({ kind, side, hero, reduce }: { kind: string; side: string; hero: boolean; reduce: boolean }) {
  if (kind === 'cap') return <span className="absolute left-[20%] top-[-8%] h-[16%] w-[60%] rounded-t-full rounded-b-sm" style={{ background: side }} />
  if (kind === 'tuft') return <span className="absolute left-[30%] top-[-10%] flex h-[18%] w-[40%] justify-between">{[0, 1, 2].map(k => <i key={k} className="h-full w-[22%] rounded-t-full" style={{ background: side }} />)}</span>
  return <span className={`absolute left-1/2 top-[-6%] h-[16%] w-[16%] -translate-x-1/2 rounded-full ${hero && !reduce ? 'animate-pulse' : ''}`} style={{ background: hero ? '#ffc83d' : side, boxShadow: hero ? '0 0 0 2px #d99a00' : undefined }} />
}

/** A wall's two ends, in cells. */
const ends = (n: number, w: WallSeg) => {
  const r = Math.floor(w.cell / n), c = w.cell % n
  return w.side === 'r' ? [c + 1, r, c + 1, r + 1] : [c, r + 1, c + 1, r + 1]
}

/**
 * The inner walls as brick walls, two bricks a cell on a darker mortar line,
 * drawn in one SVG in cell units so the bricks of an L meet cleanly. Each wall
 * is a group the board can jolt; `dust` puffs come off the side a robot hit.
 */
function BrickWalls({ n, walls, dust, reduce, refs }: { n: number; walls: readonly number[]; dust: { id: number; seg: WallSeg; d: number }[]; reduce: boolean; refs: Map<string, SVGGElement | null> }) {
  const segs = innerWalls(n, walls)
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible" aria-hidden>
      {segs.map(w => {
        const [x1, y1, x2, y2] = ends(n, w)
        return <line key={`m${w.cell}${w.side}`} x1={x1} y1={y1 + 0.06} x2={x2} y2={y2 + 0.06} stroke={MORTAR} strokeWidth={0.22} strokeLinecap="round" />
      })}
      {segs.map(w => {
        const [x1, y1] = ends(n, w), h = w.side === 'd'
        return (
          <g key={`${w.cell}${w.side}`} ref={el => { refs.set(`${w.cell}${w.side}`, el) }}>
            {[0, 1].map(k => {
              const a = (h ? x1 : y1) + k * 0.5 - (k === 0 ? 0.08 : 0), len = 0.54
              const r = h ? { x: a + 0.02, y: y1 - 0.11, width: len, height: 0.2 } : { x: x1 - 0.11, y: a + 0.02, width: 0.22, height: len }
              return <g key={k}><rect {...r} rx={0.04} fill={BRICK} /><rect x={r.x + 0.03} y={r.y + 0.03} width={r.width - 0.06} height={0.035} rx={0.02} fill="#fff" fillOpacity={0.4} /></g>
            })}
          </g>
        )
      })}
      {!reduce && dust.map(p => {
        const [x1, y1, x2, y2] = ends(n, p.seg), D = DIRS[p.d], cx = (x1 + x2) / 2 - D.dc * 0.12, cy = (y1 + y2) / 2 - D.dr * 0.12
        return [-0.25, 0, 0.25].map((o, k) => <Puff key={`${p.id}-${k}`} x={cx + (D.dc ? 0 : o)} y={cy + (D.dr ? 0 : o)} dx={D.dc ? -D.dc * 0.22 : o * 0.6} dy={D.dr ? -D.dr * 0.22 : o * 0.6} />)
      })}
    </svg>
  )
}

/** One puff of brick dust, drifting off and fading once. */
function Puff({ x, y, dx, dy }: { x: number; y: number; dx: number; dy: number }) {
  const el = useRef<SVGCircleElement>(null)
  useEffect(() => { el.current?.animate?.([{ translate: '0 0', opacity: 0.9 }, { translate: `${dx}px ${dy}px`, opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' }) }, [dx, dy])
  return <circle ref={el} cx={x} cy={y} r={0.06} fill={DUST} />
}
