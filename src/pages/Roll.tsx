import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  checks, DIR_WORD, DIRS, distance, faceAt, far, generate, levelKey, LEVELS, mul, PIPS, roll, RULES, SIDE, solve, starsFor, STEP, top, transpose,
  turnParity, xpForBoard, type Board, type Dir, type Level, type Mat, type Pos,
} from '../lib/roll'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Roll, the "Tilted" design: a 3D board seen at an angle, the die tipping edge
 * over edge. Press a square next to the die (or an arrow) to see where it would
 * land, let go to roll, or swipe anywhere on the board. The logic, par and the
 * parity rule live in src/lib/roll.ts.
 */

type End = null | 'won' | 'cant'
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:roll:level'
const GAP = 6, PAD = 10, MAX_BOARD = 440

export default function Roll() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const parText = r.par[1] === Infinity ? `${r.par[0]}+` : `${r.par[0]}–${r.par[1]}`

  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('roll'); setRound(x => x + 1) }}
      picker={<>
        <div className="mb-2 flex justify-center"><Segmented value={level} onChange={l => deal(l, true)} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
        <div className="mb-3 flex items-center justify-center gap-3 text-sm font-bold text-muted">
          <span className="whitespace-nowrap">Par {parText}{r.impossible > 0 ? " · some can't be done" : ''}</span>
          <Chip on={false} tone="sky" onClick={() => { sfx.tap(); markTried('roll'); deal(level, false) }}><span className="whitespace-nowrap">New board</span></Chip>
        </div>
      </>} />
  )
}

function Game({ board, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const [cur, setCur] = useState<Pos>(board.start)
  const [hist, setHist] = useState<Pos[]>([])
  const [preview, setPreview] = useState<Dir | null>(null)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const moves = hist.length

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moves > 0 && !celebrate)

  const helped = hint >= 2
  const capped = helped || wrongClaim

  function finish(stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('roll', { correct: 1, attempted: 1, durationMs: ms, score: moves, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  function move(d: Dir) {
    if (end) return
    setPreview(null)
    const next = roll(board, cur, d)
    if (!next) { sfx.bump(); buzz(30); react('oops'); setMsg('That way is blocked.'); return }
    started.current ??= performance.now()
    const before = checks(cur, board.goal), after = checks(next, board.goal)
    const was = +before.square + +before.top + +before.far, now = +after.square + +after.top + +after.far
    setHist(h => [...h, cur]); setCur(next); setMsg('')
    sfx.knock(); buzz(12)
    if (now > was) later(() => sfx.tick(now), 110)
    if (now === 3) {
      const rolls = moves + 1, stars = starsFor(rolls, board.par, capped)
      setEnd('won')
      later(() => finish(stars, { par: board.par !== null && rolls <= board.par && !capped }), 350)
      later(() => setCelebrate(true), 1300)
    }
  }

  const undo = () => {
    if (end || !hist.length) return
    sfx.tap(); setCur(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setPreview(null)
  }

  const claimCant = () => {
    if (end) return
    setPreview(null)
    if (board.par === null) { setEnd('cant'); sfx.correct(); react('aha'); markTried('roll') }
    else {
      sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true); markTried('roll')
      const left = solve(board, cur)
      setMsg(left ? `It can be done: ${left.length} more roll${left.length === 1 ? '' : 's'} from here. Max 2 stars now.` : 'It can be done from the start. Undo a few rolls and look again. Max 2 stars now.')
    }
  }

  const nextHint = () => {
    if (end || !moves) return
    markTried('roll')
    if (hint === 0) { setHint(1); setMsg('Colour the board like a chessboard. Every roll changes the colour under the die and gives it a quarter turn. Watch both.'); return }
    const path = solve(board, cur)
    setHint(2)
    setMsg(path ? `Pi says: roll ${DIR_WORD[path[0]]}.` : "No route reaches the goal from here. Maybe it can't be done?")
  }
  const hintDir = hint >= 2 && !end ? solve(board, cur)?.[0] ?? null : null

  // Keyboard: arrows or WASD roll, Z undoes.
  useEffect(() => {
    const K: Record<string, Dir> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E', w: 'N', s: 'S', a: 'W', d: 'E' }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return
      const k = K[e.key] ?? K[e.key.toLowerCase()]
      if (k) { e.preventDefault(); move(k) } else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'Rolled home!'}
      sub={end === 'cant' ? 'The colours and the quarter turns never agree on this board.' : board.par !== null && moves > board.par ? `Par is ${board.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="ROLLS" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const shown = preview ? roll(board, cur, preview) ?? cur : cur

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Roll" sub="Tip the die onto the gold square with the right number on top and the right number facing the far edge. Some boards can't be done." />
      {picker}
      <GoalStrip board={board} shown={shown} previewing={!!preview} moves={moves} onRestart={() => { sfx.tap(); onRestart() }} />

      <div className="mt-3">
        <Stage board={board} cur={cur} preview={preview} done={!!end} chess={end === 'cant' || hint >= 1} hintDir={hintDir} onPreview={setPreview} onMove={move} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (moves === 0 ? 'Press a square next to the die, or swipe the board.' : end === 'won' ? 'Rolled home!' : 'Keep an eye on the three ticks.')}
        </p>
      </div>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof board={board} onCollect={() => { finish(starsFor(0, null, capped), { proved: true }); later(() => setCelebrate(true), 50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }}>
              <Arrows disabled={!!end} onPreview={setPreview} onMove={move} />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves || !!end} onClick={undo}>Undo</Btn>
                <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!moves || hint >= 2 || !!end} onClick={nextHint}>
                  <Icon name="lightbulb" size={18} className="mr-1 inline" />{!moves ? 'Hints after 1 roll' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
                </Btn>
                <Btn tone="coral" depth={5} className="col-span-2 px-3 text-base" disabled={!!end || wrongClaim} onClick={claimCant}>Can't be done</Btn>
              </div>
            </motion.div>}
      </AnimatePresence>

      <Strategy mode="roll">
        <p className="mt-2 font-semibold leading-relaxed text-body">Colour the board like a chessboard. Every roll moves the die to the other colour, so the number of rolls to reach the gold square is always even or always odd, whatever route you take.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every roll is also a quarter turn of the die. Turning the start die into the goal die always takes an even number of quarter turns, or always an odd number. When the two counts disagree, no route exists: press "Can't be done". When they agree, plan the turns before the route: two rolls the same way turn the die upside down, so you can fix the top number and then walk it home.</p>
      </Strategy>
    </div>
  )
}

/** The goal and the die now (or after the previewed roll), with a tick for each part that matches. */
function GoalStrip({ board, shown, previewing, moves, onRestart }: { board: Board; shown: Pos; previewing: boolean; moves: number; onRestart: () => void }) {
  const ck = checks(shown, board.goal), away = distance(shown, board.goal)
  const cells: { k: keyof typeof ck; label: string; want: ReactNode; have: ReactNode }[] = [
    { k: 'square', label: 'Square', want: <span className="block size-9 rounded-lg bg-sun shadow-[inset_0_0_0_3px_#d99a00]" />, have: <span className="num grid size-7 place-items-center rounded-md bg-card font-display text-sm font-bold text-muted shadow-[inset_0_0_0_2px_var(--color-line)]">{ck.square ? '' : away}</span> },
    { k: 'top', label: 'On top', want: <Pips n={top(board.goal.R)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={top(shown.R)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
    { k: 'far', label: 'Far edge', want: <Pips n={far(board.goal.R)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={far(shown.R)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
  ]
  return (
    <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="mb-2 flex items-center justify-between gap-2 px-1">
        <span className={`text-sm font-extrabold ${previewing ? 'text-violet' : 'text-muted'}`}>{previewing ? 'After this roll' : 'Goal · your die'}</span>
        <span className="flex items-center gap-2 text-sm font-extrabold text-muted">
          Rolls <b className="num font-display text-lg text-ink">{moves}</b>
          <button type="button" aria-label="Restart this board" onClick={onRestart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cells.map(c => (
          <div key={c.k} className={`relative rounded-2xl bg-soft px-1 py-2 text-center ${previewing ? 'ring-2 ring-violet' : ''}`}>
            <div className="mb-1 text-xs font-extrabold text-muted">{c.label}</div>
            <div className="flex items-center justify-center gap-1.5" aria-label={`${c.label}: ${ck[c.k] ? 'matched' : 'not yet'}`}>{c.want}{c.have}</div>
            <motion.span initial={false} animate={{ scale: ck[c.k] ? 1 : 0.7 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
              className={`absolute -right-1 -top-1 grid size-6 place-items-center rounded-full font-display text-sm font-bold ${ck[c.k] ? 'bg-mint text-white' : 'border-2 border-line bg-card text-transparent'}`}>✓</motion.span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Pips({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`grid grid-cols-3 grid-rows-3 p-[16%] ${className}`} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={`m-auto aspect-square w-[70%] rounded-full bg-deep ${PIPS[n].includes(i) ? '' : 'invisible'}`} />)}
    </span>
  )
}

/** Each face's transform on the cube, by its number, before the cube's own rotation. */
const FACES: [number, string][] = [
  [1, 'translateZ(var(--h))'], [6, 'rotateY(180deg) translateZ(var(--h))'], [3, 'rotateY(90deg) translateZ(var(--h))'],
  [4, 'rotateY(-90deg) translateZ(var(--h))'], [2, 'rotateX(-90deg) translateZ(var(--h))'], [5, 'rotateX(90deg) translateZ(var(--h))'],
]
/** A rotation as CSS matrix3d, which is column-major. */
const m3 = (R: Mat) => `matrix3d(${R[0][0]},${R[1][0]},${R[2][0]},0,${R[0][1]},${R[1][1]},${R[2][1]},0,${R[0][2]},${R[1][2]},${R[2][2]},0,0,0,0,1)`
/** A partial roll: the turn about the die's leading bottom edge, `deg` degrees of the way (in floats, for drawing only). */
function partTurn(d: Dir, deg: number): Mat {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), t = { E: 1, W: -1, S: -1, N: 1 }[d] * Math.sin(a)
  return d === 'E' || d === 'W' ? [[c, 0, t], [0, 1, 0], [-t, 0, c]] : [[1, 0, 0], [0, c, -t], [0, t, c]]
}

function Stage({ board, cur, preview, done, chess, hintDir, onPreview, onMove }: {
  board: Board; cur: Pos; preview: Dir | null; done: boolean; chess: boolean; hintDir: Dir | null
  onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void
}) {
  const reduce = useReducedMotion()
  const wrap = useRef<HTMLDivElement>(null)
  const die = useRef<HTMLDivElement>(null)
  const [W, setW] = useState(320)
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => setW(Math.min(el.clientWidth, MAX_BOARD))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const n = board.n, cell = (W - 2 * PAD - (n - 1) * GAP) / n, cs = cell * 0.8, h = cs / 2
  const cx = (i: number) => PAD + i * (cell + GAP) + cell / 2
  const place = (px: number, py: number, z: number, R: Mat) => `translate3d(${px - h}px,${py - h}px,${z}px) ${m3(R)}`
  const at = (s: Pos) => place(cx(s.x), cx(s.y), h, s.R)

  // Tip over the leading bottom edge: the centre swings round that edge, plus a slide across the gap.
  const last = useRef(cur)
  useLayoutEffect(() => {
    const from = last.current
    last.current = cur
    if (reduce || !die.current?.animate || distance(from, cur) !== 1) return
    const d = DIRS.find(k => from.x + STEP[k][0] === cur.x && from.y + STEP[k][1] === cur.y)!
    // An undo is the same roll played backwards, so it tips back too.
    const [ux, uy] = STEP[d], gap = cell + GAP - 2 * h
    const frames: Keyframe[] = []
    for (let k = 0; k <= 12; k++) {
      const p = k / 12, e = p < 0.5 ? 2 * p * p : 1 - ((2 - 2 * p) ** 2) / 2, a = (Math.PI / 2) * e
      const along = h - h * Math.cos(a) + h * Math.sin(a) + gap * e
      frames.push({ transform: place(cx(from.x) + ux * along, cx(from.y) + uy * along, h * (Math.sin(a) + Math.cos(a)), mul(partTurn(d, 90 * e), from.R)) })
    }
    die.current.animate(frames, { duration: 260 })
  }, [cur])

  const landing = preview ? roll(board, cur, preview) : null
  const dirTo = (x: number, y: number): Dir | null => DIRS.find(d => cur.x + STEP[d][0] === x && cur.y + STEP[d][1] === y) ?? null
  const tileDir = (t: EventTarget | null) => {
    const el = (t as HTMLElement | null)?.closest?.('[data-x]') as HTMLElement | null
    return el ? dirTo(+el.dataset.x!, +el.dataset.y!) : null
  }
  // A press on a neighbouring square previews; lifting there rolls. A drag of 24px or more is a swipe.
  const press = useRef<{ x: number; y: number; d: Dir | null; swiped: boolean } | null>(null)
  const swipeDir = (dx: number, dy: number): Dir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N')
  const goalTop = top(board.goal.R), goalFar = far(board.goal.R)

  return (
    <div ref={wrap} className="w-full select-none" style={{ perspective: 1100, touchAction: 'none' }}
      onPointerDown={e => { if (done) return; const d = tileDir(e.target); press.current = { x: e.clientX, y: e.clientY, d, swiped: false }; if (d) onPreview(d) }}
      onPointerMove={e => {
        const p = press.current
        if (p) { if (!p.swiped && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 24) { p.swiped = true; onPreview(null) } return }
        if (e.pointerType === 'mouse' && !done) onPreview(tileDir(e.target))
      }}
      onPointerUp={e => {
        const p = press.current
        press.current = null
        if (!p) return
        if (p.swiped) return onMove(swipeDir(e.clientX - p.x, e.clientY - p.y))
        // Touch keeps the press on the square it started on; a mouse must still be over the same square.
        if (p.d && (e.pointerType !== 'mouse' || tileDir(e.target) === p.d)) onMove(p.d)
        else onPreview(null)
      }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && !press.current) onPreview(null) }}
      onPointerCancel={() => { press.current = null; onPreview(null) }}>
      <div className="relative mx-auto grid rounded-[22px] bg-line" role="grid" aria-label={`Roll board, ${n} by ${n}. The die is at column ${cur.x + 1}, row ${cur.y + 1}, with ${top(cur.R)} on top.`}
        style={{ width: W, padding: PAD, gap: GAP, gridTemplateColumns: `repeat(${n},minmax(0,1fr))`, transform: 'rotateX(42deg)', transformStyle: 'preserve-3d', boxShadow: '0 12px 0 var(--color-side)', marginBottom: -W * 0.16, marginTop: -W * 0.04 }}>
        {Array.from({ length: n * n }, (_, i) => {
          const x = i % n, y = Math.floor(i / n), wall = board.walls.includes(i), goal = x === board.goal.x && y === board.goal.y
          const near = !done && !wall && dirTo(x, y) !== null, land = landing && landing.x === x && landing.y === y
          return (
            <div key={i} data-x={x} data-y={y} className="relative aspect-square rounded-xl transition-colors duration-500" style={{
              background: wall ? 'var(--color-lilac-d)' : goal ? '#ffc83d' : chess && (x + y) % 2 ? 'var(--color-lilac)' : 'var(--color-soft)',
              boxShadow: goal ? 'inset 0 0 0 4px #d99a00' : land ? 'inset 0 0 0 4px #7b61ff' : near ? 'inset 0 0 0 3px var(--color-lilac)' : undefined,
              transform: wall ? 'translateZ(14px)' : undefined, cursor: near ? 'pointer' : undefined,
            }}>
              {goal && <>
                <Pips n={goalTop} className="pointer-events-none absolute inset-[16%] rounded-[18%] bg-white/55" />
                <span className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-deep px-2 py-0.5 font-display text-xs font-bold text-white">▲ {goalFar}</span>
              </>}
              {hintDir && dirTo(x, y) === hintDir && <span className="pointer-events-none absolute inset-1.5 animate-pulse rounded-lg border-4 border-dashed border-violet" />}
            </div>
          )
        })}
        {landing && <Cube cs={cs} transform={at(landing)} ghost />}
        <Cube ref={die} cs={cs} transform={at(cur)} />
      </div>
      <p className="sr-only" aria-live="polite">{`Top ${top(cur.R)}, far edge ${far(cur.R)}, right side ${faceAt(cur.R, SIDE.E)}`}</p>
    </div>
  )
}
function Cube({ ref, cs, transform, ghost }: { ref?: React.Ref<HTMLDivElement>; cs: number; transform: string; ghost?: boolean }) {
  return (
    <div ref={ref} className="pointer-events-none absolute left-0 top-0" aria-hidden
      style={{ width: cs, height: cs, transform, transformStyle: 'preserve-3d', ['--h' as string]: `${cs / 2}px`, opacity: ghost ? 0.5 : 1 }}>
      {FACES.map(([f, t]) => (
        <div key={f} className="absolute inset-0 rounded-[16%]" style={{ transform: t, backfaceVisibility: 'hidden', background: ghost ? '#efeaff' : '#fff', boxShadow: 'inset 0 0 0 2px #e2d9ff, inset 0 -6px 10px rgba(74,47,196,.15)' }}>
          <Pips n={f} className="h-full w-full" />
        </div>
      ))}
    </div>
  )
}

/** Four big arrows. A press shows where the die would land, release rolls, sliding off cancels. */
function Arrows({ disabled, onPreview, onMove }: { disabled: boolean; onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void }) {
  const area: Record<Dir, string> = { N: '1 / 2', W: '2 / 1', E: '2 / 3', S: '3 / 2' }
  const glyph: Record<Dir, string> = { N: '↑', S: '↓', E: '→', W: '←' }
  return (
    <div className="mx-auto mt-3 grid w-fit grid-cols-[repeat(3,64px)] grid-rows-[repeat(3,56px)] gap-1.5">
      {DIRS.map(d => (
        <Btn key={d} tone="white" silent depth={5} disabled={disabled} aria-label={`Roll ${DIR_WORD[d]}`} className="!p-0 !text-2xl" style={{ gridArea: area[d] }}
          onPointerEnter={e => { if (e.pointerType === 'mouse') onPreview(d) }} onPointerDown={() => onPreview(d)} onPointerLeave={() => onPreview(null)}
          onClick={() => onMove(d)}>{glyph[d]}</Btn>
      ))}
    </div>
  )
}

/** The reveal for a correct "Can't be done": the two counts, side by side. */
function Proof({ board, onCollect }: { board: Board; onCollect: () => void }) {
  const rolls = distance(board.start, board.goal) % 2, turns = turnParity(mul(board.goal.R, transpose(board.start.R)))
  const word = (odd: number) => (odd ? 'odd' : 'even')
  const counts = useMemo(() => [
    { label: 'Rolls to the gold square', text: `always ${word(rolls)}`, why: 'Each roll changes the colour under the die.' },
    { label: 'Quarter turns to the goal die', text: `always ${word(turns)}`, why: 'Each roll is exactly one quarter turn.' },
  ], [rolls, turns])
  return (
    <Card className="mt-3 text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {counts.map((c, i) => (
          <motion.div key={c.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.25 }} className="rounded-2xl bg-soft p-2.5">
            <div className="text-xs font-extrabold text-muted">{c.label}</div>
            <div className="font-display text-xl font-bold">{c.text}</div>
            <div className="text-xs font-semibold text-muted">{c.why}</div>
          </motion.div>
        ))}
      </div>
      <p className="mx-auto mt-3 max-w-[34ch] font-semibold text-body">Every roll adds one to both counts, so they can never end up one even and one odd. No route exists, however you roll.</p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}
