import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  apply, generate, hintMove, inverse, isSolved, levelKey, LEVELS, loops, movesLeft, RULES, shift, solvable, starsFor, swapsNeeded,
  xpForBoard, type Axis, type Board, type Level, type Move,
} from '../lib/wrap'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Wrap, the "Gumdrops" design: the tiles are a gang of gumdrop critters
 * riding looping belts. Drag a row or column (or tap the chevrons at its
 * ends) and the line slides; whoever falls off one edge pops back in at the
 * other. Each row is a family with its own colour, hat, voice and lines; the
 * gumdrops look towards home, lean as they ride, say "wheee" going round the
 * edge, smile once home, doze and wonder aloud when left alone, and all cheer
 * at the end. The logic, exact par and the parity rule live in src/lib/wrap.ts.
 */

type End = null | 'won' | 'cant'
type Mood = 'idle' | 'home' | 'wow' | 'dizzy' | 'sleepy' | 'worried' | 'cheer'
interface Drag { axis: Axis; index: number; off: number }

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:wrap:level'
const NUB = 26
const LOOP_COLOURS = ['#ff6b6b', '#7b61ff', '#22c493', '#d99a00', '#2a9fd6', '#d65a8a']
const mod = (a: number, m: number) => ((a % m) + m) % m
const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

/** The families, one per row: colour, hat and lines. Row 1 is sky, as in Slide. */
const FAMILY = [
  { tone: PALETTE.sky, name: 'the Blubs', hat: 'bobble', row: 'Blubs, all home!' },
  { tone: PALETTE.pink, name: 'the Pinkies', hat: 'bow', row: 'Pinkies in a row!' },
  { tone: PALETTE.sun, name: 'the Sunnies', hat: 'sprout', row: 'Sunny side up!' },
  { tone: PALETTE.mint, name: 'the Minties', hat: 'cap', row: 'Fresh row, done!' },
  { tone: PALETTE.lilac, name: 'the Lilos', hat: 'curl', row: 'Lilos lined up!' },
] as const
const LINES = {
  grab: ['Ooh, a ride!', 'Hold on!', 'Here we go!', 'Eep!'],
  wrap: ['Wheee!', 'Round I go!', 'Whoosh!', 'Peekaboo!', 'Again!'],
  home: ['Home!', 'My spot!', 'Cozy!', 'Ahh, home.', 'Found it!'],
  dizzy: ['So dizzy…', 'Whoa…', 'Round and round…'],
  undo: ['Wait, back!', 'Oops, undo!', 'Rewind!'],
  lost: ['Where’s my spot?', 'Which way is home?', 'I’m a bit lost…', 'Psst, over there!'],
  sleepy: ['Zzz…', '*yawn*'],
  doubt: ['We can do it!', 'Don’t give up on us!', 'There’s a way!'],
  stuck: ['We’re stuck!', 'Oh no…', 'Hmm, that’s odd…'],
  win: ['Hooray!', 'We’re home!', 'Yay!', 'Group hug!'],
  hint: ['Slide us!', 'Me! Me!', 'This line!'],
} as const

export default function Wrap() {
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

  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('wrap'); setRound(x => x + 1) }}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('wrap'); deal(level, false) }} tone="lime"
        info={<span className="whitespace-nowrap">{r.n}×{r.n} · par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
  )
}

function Game({ board: b, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const n = b.n
  const [tiles, setTiles] = useState<number[]>(() => [...b.tiles])
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<Drag | null>(null)
  const [busy, setBusy] = useState(false)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [shake, setShake] = useState(0)
  const [shine, setShine] = useState<{ k: number; lines: string[] }>({ k: 0, lines: [] })
  const [pi, react] = usePi('focus')
  const moves = hist.length
  const helped = hint >= 3
  const capped = helped || wrongClaim

  // The cast's life: moods, blinks and speech bubbles, keyed by gumdrop.
  const [moods, setMoods] = useState<Record<number, Mood>>({})
  const [blink, setBlink] = useState<number | null>(null)
  const [bubbles, setBubbles] = useState<{ id: number; tile: number; text: string }[]>([])
  const bodies = useRef(new Map<number, HTMLDivElement>())
  const ids = useRef(0)
  const lastAct = useRef(Date.now())
  const cheered = useRef<string[]>([])
  const cell = useRef(60)
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef(new Map<number, number>())
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(moves > 0 && !celebrate)

  /** Show a mood on some gumdrops for a while, then back to their resting face. */
  const mood = useCallback((who: number[], m: Mood, ms = 900) => {
    setMoods(a => { const x = { ...a }; who.forEach(t => { x[t] = m }); return x })
    who.forEach(t => {
      clearTimeout(moodTimers.current.get(t))
      moodTimers.current.set(t, window.setTimeout(() => setMoods(a => { const x = { ...a }; delete x[t]; return x }), ms))
    })
  }, [])
  const say = useCallback((tile: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a.filter(x => x.tile !== tile).slice(-2), { id, tile, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1400)
  }, delay), [later])
  const voice = (tile: number, happy = true) => sfx.gum(Math.floor(tile / n), happy)
  /** A Web Animations hop or squash on one gumdrop's body (skipped with reduced motion). */
  const bounce = useCallback((tile: number, frames: Keyframe[], ms: number, delay = 0) => {
    if (reduce) return
    later(() => bodies.current.get(tile)?.animate?.(frames, { duration: ms, easing: 'ease-out' }), delay)
  }, [reduce, later])
  const hop = (tile: number, delay = 0, h = 26) => bounce(tile, [{ translate: '0 0' }, { translate: `0 -${h}%` }, { translate: '0 0' }, { translate: '0 -6%' }, { translate: '0 0' }], 420, delay)

  // Between moves: blinks, a lost gumdrop wondering aloud, one dozing off.
  useEffect(() => {
    if (end) return
    const id = window.setInterval(() => {
      if (Math.random() < 0.35) { setBlink(Math.floor(Math.random() * n * n)); later(() => setBlink(null), 140) }
      const idle = Date.now() - lastAct.current, away = tiles.filter((t, i) => t !== i)
      if (idle > 9000 && idle % 9000 < 450 && away.length) {
        const t = pickOne(away)
        if (Math.random() < 0.5) { say(t, pickOne(LINES.lost)); voice(t, false); mood([t], 'worried', 1300) }
        else { say(t, pickOne(LINES.sleepy)); mood([t], 'sleepy', 3500) }
      }
    }, 450)
    return () => clearInterval(id)
  })

  const lineTiles = (cur: readonly number[], axis: Axis, index: number) =>
    Array.from({ length: n }, (_, i) => cur[axis === 'row' ? index * n + i : i * n + index])
  const doneLines = (cur: readonly number[]) => {
    const out: string[] = []
    for (let i = 0; i < n; i++) {
      if (lineTiles(cur, 'row', i).every((t, c) => t === i * n + c)) out.push(`row${i}`)
      if (lineTiles(cur, 'col', i).every((t, r) => t === r * n + i)) out.push(`col${i}`)
    }
    return out
  }
  useEffect(() => { cheered.current = doneLines(b.tiles) }, []) // lines already home at the start weren't earned

  function finish(stars: number, how: { par?: boolean; proved?: boolean }, count = moves) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('wrap', { correct: 1, attempted: 1, durationMs: ms, score: count, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  /** Apply a finished shift of k cells to one line: k single moves, the shorter way round. */
  function commit(axis: Axis, index: number, k: number) {
    setDrag(null)
    const steps = mod(k, n)
    if (!steps) return
    const unit: Move[] = steps <= n - steps ? Array.from({ length: steps }, () => ({ axis, index, k: 1 as const })) : Array.from({ length: n - steps }, () => ({ axis, index, k: -1 as const }))
    const next = shift(tiles, n, axis, index, k), riders = lineTiles(next, axis, index)
    const count = moves + unit.length
    started.current ??= performance.now()
    lastAct.current = Date.now()
    setTiles(next); setHist(h => [...h, ...unit]); setMsg('')
    sfx.slide(n); buzz(10)
    // The riders squash against the end of the ride.
    const sq = axis === 'row' ? '0.86 1.1' : '1.1 0.86'
    riders.forEach((t, i) => bounce(t, [{ scale: '1 1' }, { scale: sq }, { scale: '1 1' }], 200, i * 18))
    if (Math.abs(k) >= n) { const t = pickOne(riders); mood([t], 'dizzy', 900); say(t, pickOne(LINES.dizzy), 120) }

    const arrived = riders.filter(t => next[t] === t && tiles[t] !== t)
    if (arrived.length) {
      sfx.plink(Math.round((next.filter((t, i) => t === i).length / next.length) * 12))
      arrived.forEach((t, i) => hop(t, 60 + i * 50, 18))
      const t = pickOne(arrived); say(t, pickOne(LINES.home), 80); later(() => voice(t), 80)
    }
    if (isSolved(next)) {
      setEnd('won')
      const stars = starsFor(count, b.par, capped)
      later(() => {
        sfx.win(); react(stars === 3 ? 'party' : 'proud')
        mood(next, 'cheer', 4000)
        next.forEach(t => hop(t, (Math.floor(t / n) + (t % n)) * 70, 30))
        const shout = [...next].sort(() => Math.random() - 0.5).slice(0, 3)
        shout.forEach((t, i) => { say(t, LINES.win[i % LINES.win.length], 250 + i * 260); later(() => voice(t), 250 + i * 260) })
        finish(stars, { par: b.par !== null && count <= b.par && !capped }, count)
      }, 220)
      later(() => setCelebrate(true), reduce ? 900 : 2300)
      return
    }
    const fresh = doneLines(next).filter(l => !cheered.current.includes(l))
    if (fresh.length) {
      cheered.current = [...cheered.current, ...fresh]
      setShine(s => ({ k: s.k + 1, lines: fresh }))
      later(() => sfx.combo(), 140); buzz(30); react('aha')
      const l = fresh[0], i = Number(l.slice(3)), fam = lineTiles(next, l.startsWith('row') ? 'row' : 'col', i)
      fam.forEach((t, j) => hop(t, 200 + j * 70))
      const mid = fam[Math.floor(n / 2)]
      say(mid, l.startsWith('row') ? FAMILY[i].row : 'Column, done!', 260); later(() => voice(mid), 260)
    }
  }

  /** Animate a line from where it is to the snapped spot, then commit. */
  function settle(axis: Axis, index: number, from: number, k: number) {
    const to = k * cell.current
    if (reduce || from === to) { commit(axis, index, k); return }
    setBusy(true)
    animate(from, to, { type: 'spring', stiffness: 700, damping: 40, onUpdate: off => setDrag({ axis, index, off }), onComplete: () => { setBusy(false); commit(axis, index, k) } })
  }
  /** A chevron tap: the line rides one cell, and the gumdrop going round the edge says so. */
  function nub(axis: Axis, index: number, k: 1 | -1) {
    if (busy || end) return
    const line = lineTiles(tiles, axis, index), rider = k === 1 ? line[n - 1] : line[0]
    sfx.wheee(Math.floor(rider / n)); mood([rider], 'wow', 500)
    if (Math.random() < 0.45) say(rider, pickOne(LINES.wrap))
    settle(axis, index, 0, k)
  }

  // One pointer: press a gumdrop and drag along its row or column.
  const touch = useRef<{ id: number; x0: number; y0: number; r: number; c: number; axis: Axis | null; crossed: number } | null>(null)
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (busy || end || touch.current) return
    const box = e.currentTarget.getBoundingClientRect()
    const c = Math.floor(((e.clientX - box.left) / box.width) * n), r = Math.floor(((e.clientY - box.top) / box.height) * n)
    if (r < 0 || c < 0 || r >= n || c >= n) return
    touch.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, r, c, axis: null, crossed: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0
    if (!s.axis) {
      if (Math.hypot(dx, dy) < 8) return
      s.axis = Math.abs(dx) > Math.abs(dy) ? 'row' : 'col'
      const line = lineTiles(tiles, s.axis, s.axis === 'row' ? s.r : s.c)
      mood(line, 'wow', 60000)
      const t = tiles[s.r * n + s.c]
      if (Math.random() < 0.35) { say(t, pickOne(LINES.grab)); voice(t) }
    }
    const index = s.axis === 'row' ? s.r : s.c, off = s.axis === 'row' ? dx : dy
    const crossed = Math.round(off / cell.current)
    if (Math.abs(crossed) > Math.abs(s.crossed)) {
      // The gumdrop that just went over the edge: from the far end for a push, the near end for a pull.
      const line = lineTiles(tiles, s.axis, index), rider = line[crossed > 0 ? mod(n - crossed, n) : mod(-crossed - 1, n)]
      sfx.wheee(Math.floor(rider / n))
      if (Math.random() < 0.5) say(rider, pickOne(LINES.wrap))
    }
    s.crossed = crossed
    setDrag({ axis: s.axis, index, off })
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    touch.current = null
    if (!s.axis || !drag) return
    const line = lineTiles(tiles, drag.axis, drag.index)
    mood(line, 'idle', 1)
    settle(drag.axis, drag.index, drag.off, Math.round(drag.off / cell.current))
  }

  const undo = () => {
    if (end || busy || !hist.length) return
    const last = hist[hist.length - 1], next = apply(tiles, n, inverse(last))
    lastAct.current = Date.now(); sfx.tap()
    setTiles(next); setHist(h => h.slice(0, -1)); setMsg('')
    if (Math.random() < 0.3) { const t = pickOne(lineTiles(next, last.axis, last.index)); say(t, pickOne(LINES.undo)) }
  }

  const claimCant = () => {
    if (end || busy) return
    markTried('wrap')
    if (b.par === null) {
      setEnd('cant'); sfx.correct(4); react('aha')
      setMsg('Right! Follow the arrows: every gumdrop points to its home. Count the swaps each loop needs.')
      const all = tiles.slice()
      mood(all, 'worried', 2400)
      const away = all.filter((t, i) => t !== i)
      say(pickOne(away), pickOne(LINES.stuck)); voice(away[0], false)
      return
    }
    sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true); setShake(x => x + 1)
    mood(tiles, 'worried', 900)
    const t = pickOne(tiles.filter((x, i) => x !== i)); say(t, pickOne(LINES.doubt), 150); later(() => voice(t, false), 150)
    setMsg(wrongClaimMsg(movesLeft(b, tiles), 'move'))
  }

  const nextHint = () => {
    if (end || !moves || hint >= 3) return
    markTried('wrap'); lastAct.current = Date.now()
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(`Think in swaps. One slide sends ${n} gumdrops round a loop, which is the same as ${n - 1} swaps. Does a slide change whether a board needs an odd or an even number of swaps?`)
    } else if (hint === 1) {
      setHint(2); react('aha')
      setMsg('The arrows show where each gumdrop wants to go. Follow them round: a loop of k gumdrops takes k − 1 swaps. Add up the loops.')
    } else {
      setHint(3); react('encourage')
      const m = hintMove(b, tiles, hist)
      if (m) { const t = lineTiles(tiles, m.axis, m.index)[Math.floor(n / 2)]; say(t, pickOne(LINES.hint)); voice(t) }
      setMsg(m ? 'Pi says: slide the ringed line the way the ring points.' : 'Pi says: no slides can ever solve this board.')
    }
  }
  const ring = hint >= 3 && !end ? hintMove(b, tiles, hist) : null
  const loopsShown = (hint >= 2 && !end) || end === 'cant' ? loops(tiles) : null

  // Keyboard: the chevrons are buttons (Tab, Enter); Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return
      if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'Everyone’s home!'}
      sub={end === 'cant' ? 'This board needs an odd number of swaps, and slides only ever add an even number.' : b.par !== null && moves > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{b.par ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">{n % 2 ? 'Why are some boards stuck?' : `Why can every ${n}×${n} board be done?`}</h2>
        <p className="mt-1 font-semibold leading-relaxed text-body">
          {n % 2
            ? `A slide moves ${n} gumdrops round a loop, which is ${n - 1} swaps: always an even number. So whether a board needs an odd or an even number of swaps never changes, and a solved board needs 0. A board that needs an odd number can never be solved.`
            : `A slide moves ${n} gumdrops round a loop, which is ${n - 1} swaps: an odd number. So every slide flips whether the swaps left are odd or even, and slides can fix either kind of board.`}
          {end !== 'cant' && b.par !== null ? ` Par is ${b.par}: the computer tried every way to slide.` : ''}
        </p>
      </Card>
    </Celebrate>
  )

  const message = msg || (end === 'won' ? 'Everyone’s home!' : moves === 0
    ? 'Drag a row or column of gumdrops, or tap the arrows at its ends. Whoever falls off one edge comes back on the other. Get everyone home!'
    : 'Each gumdrop’s colour is its row, and its number says where in the row.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Wrap" sub="Slide rows and columns to get every gumdrop home. What falls off one edge comes back on the other. Some boards can't be done." />
      {picker}
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
        <Goal n={n} />
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mt-3">
        <BoardView n={n} tiles={tiles} drag={drag} moods={moods} blink={blink} bubbles={bubbles} bodies={bodies.current} shake={shake} shine={shine}
          loopsShown={loopsShown} ring={ring} disabled={busy || !!end} reduce={reduce} cellRef={c => { cell.current = c }}
          onDown={onDown} onMove={onMove} onUp={onUp} onNub={nub} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{message}</p>
      </div>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof n={n} tiles={tiles} reduce={reduce} onCollect={() => { finish(starsFor(0, null, capped), { proved: true }); later(() => setCelebrate(true), 50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
              <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves || !!end} onClick={undo}>Undo</Btn>
              <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!moves || hint >= 3 || !!end} onClick={nextHint}>
                <Icon name="lightbulb" size={18} className="mr-1 inline" />{!moves ? 'Hints after 1 move' : hint < 2 ? `Hint ${hint + 1}` : hint === 2 ? 'Hint 3 (max 2 stars)' : 'No hints left'}
              </Btn>
              <div className="relative col-span-2">
                {ring === null && hint >= 3 && !end && !solvable(tiles, n) && (
                  <motion.span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 z-10 rounded-3xl border-[3px] border-dashed border-sun"
                    animate={reduce ? undefined : { scale: [1, 1.03, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                )}
                <CantBtn className="w-full" disabled={!!end || wrongClaim} onClick={claimCant} />
              </div>
            </motion.div>}
      </AnimatePresence>

      <Strategy mode="wrap">
        <p className="mt-2 font-semibold leading-relaxed text-body">Any mix-up can be sorted by swapping pairs, and for a given board the number of swaps is always even or always odd. Follow each gumdrop to its home, then the one sitting there to its home, until you're back where you started: a loop of k gumdrops takes k − 1 swaps.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A slide is a loop of {n} gumdrops, so it's {n - 1} swaps. On a 3×3 or 5×5 board that's even, so a board needing an odd number of swaps can never be solved: press "Can't be done". On 4×4 a slide is odd, so every board can be solved. To solve, finish the top row first, then work down, using a column slide to lift a gumdrop out and a row slide to line it up.</p>
      </Strategy>
    </div>
  )
}

/** The goal, small: rows in their family colours, numbered in reading order. */
function Goal({ n }: { n: number }) {
  return (
    <span className="flex items-center gap-2 text-sm font-extrabold text-muted" aria-label={`Goal: gumdrops 1 to ${n * n} in reading order, one colour per row`}>
      Goal
      <span className="grid gap-[2px] rounded-md bg-soft p-[3px]" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }} aria-hidden="true">
        {Array.from({ length: n * n }, (_, t) => (
          <i key={t} className="num grid place-items-center rounded-[3px] font-bold not-italic leading-none text-deep"
            style={{ width: n > 4 ? 8 : 11, height: n > 4 ? 8 : 11, fontSize: 7, background: FAMILY[Math.floor(t / n)].tone[0] }}>{n === 3 ? t + 1 : ''}</i>
        ))}
      </span>
    </span>
  )
}

interface BoardProps {
  n: number; tiles: readonly number[]; drag: Drag | null; moods: Record<number, Mood>; blink: number | null
  bubbles: { id: number; tile: number; text: string }[]; bodies?: Map<number, HTMLDivElement>; shake: number; shine: { k: number; lines: string[] }
  loopsShown: number[][] | null; ring: Move | null; disabled: boolean; reduce: boolean; cellRef?: (cell: number) => void
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
  onNub?: (axis: Axis, index: number, k: 1 | -1) => void
}

/**
 * The board. Gumdrops sit at their cells; the dragged line is drawn three
 * times over, so a gumdrop sliding off one edge is already sliding in at the
 * other, and the board clips the rest. Chevrons at both ends of every line.
 */
function BoardView({ n, tiles, drag, moods, blink, bubbles, bodies, shake, shine, loopsShown, ring, disabled, reduce, cellRef, onDown, onMove, onUp, onNub }: BoardProps) {
  const [w, setW] = useState(0)
  const boardEl = useRef<HTMLDivElement>(null)
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const set = () => setW(el.clientWidth)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const cell = w / n, N = w
  useEffect(() => { if (cell) cellRef?.(cell) }, [cell, cellRef])
  useEffect(() => {
    if (!shake || !boardEl.current || reduce) return
    animate(boardEl.current, { x: [0, -9, 9, -6, 6, 0] }, { duration: 0.4 })
  }, [shake, reduce])

  const pieces: { key: string; tile: number; x: number; y: number; moving: boolean }[] = []
  if (w > 0) {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (drag && (drag.axis === 'row' ? r === drag.index : c === drag.index)) continue
      const t = tiles[r * n + c]
      pieces.push({ key: `t${t}`, tile: t, x: c * cell, y: r * cell, moving: false })
    }
    if (drag) {
      const off = mod(drag.off, N)
      for (let k = -n - 1; k <= 2 * n; k++) {
        const along = k * cell + off - N
        if (along < -cell || along > w) continue
        const i = mod(k - n, n), t = drag.axis === 'row' ? tiles[drag.index * n + i] : tiles[i * n + drag.index]
        pieces.push({ key: `d${k}`, tile: t, x: drag.axis === 'row' ? along : drag.index * cell, y: drag.axis === 'row' ? drag.index * cell : along, moving: true })
      }
    }
  }
  const dir = drag ? Math.sign(drag.off) : 0
  const look = drag ? (drag.axis === 'row' ? { x: dir, y: 0 } : { x: 0, y: dir }) : null
  const at = (tile: number) => tiles.indexOf(tile)

  return (
    <div className="relative mx-auto w-full max-w-[460px]" style={{ padding: NUB + 4 }}>
      {onNub && w > 0 && Array.from({ length: n }, (_, i) => (['row', 'col'] as const).flatMap(axis => ([-1, 1] as const).map(k => {
        const along = NUB + 4 + i * cell + cell * 0.2, len = cell * 0.6
        const style = axis === 'row'
          ? { top: along, height: len, width: NUB, [k < 0 ? 'left' : 'right']: 0 }
          : { left: along, width: len, height: NUB, [k < 0 ? 'top' : 'bottom']: 0 }
        const word = axis === 'row' ? (k < 0 ? 'left' : 'right') : (k < 0 ? 'up' : 'down')
        const rot = axis === 'row' ? (k < 0 ? '' : 'rotate-180') : (k < 0 ? 'rotate-90' : '-rotate-90')
        const ringed = ring?.axis === axis && ring.index === i && ring.k === k
        return (
          <motion.button key={`${axis}${i}${k}`} type="button" disabled={disabled} aria-label={`Slide ${axis === 'row' ? 'row' : 'column'} ${i + 1} ${word}`}
            onClick={() => onNub(axis, i, k)} whileTap={{ scale: 0.85 }}
            className="absolute grid place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)] hover:text-ink disabled:opacity-40" style={style}>
            {ringed && <motion.span aria-hidden="true" className="absolute -inset-1.5 rounded-full border-[3px] border-sun" animate={reduce ? undefined : { scale: [1, 1.18, 1], opacity: [1, 0.55, 1] }} transition={{ duration: 0.9, repeat: Infinity }} />}
            <Icon name="back" size={16} className={rot} />
          </motion.button>
        )
      })))}

      <div ref={boardEl} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        role="group" aria-label={`Wrap board, ${n} by ${n}. Drag a row or column, or use the arrow buttons at its ends. Gumdrops that leave one edge come back on the other.`}
        className="relative aspect-square w-full touch-none select-none overflow-hidden rounded-3xl bg-soft shadow-[inset_0_3px_0_var(--color-side)]">
        <div ref={measure} className="absolute inset-0">
          {/* the belts the gumdrops ride on */}
          {w > 0 && Array.from({ length: n }, (_, i) => (
            <div key={i} className="absolute left-1.5 right-1.5 rounded-full bg-line/70" style={{ top: i * cell + cell * 0.76, height: Math.max(4, cell * 0.11) }} />
          ))}
          {pieces.map(p => {
            const t = p.tile, home = !p.moving && tiles[t] === t
            const cur = at(t), hr = Math.floor(t / n), hc = t % n, r = Math.floor(cur / n), c = cur % n
            const m: Mood = moods[t] ?? (home ? 'home' : 'idle')
            const gaze = p.moving && look ? look : { x: Math.sign(hc - c), y: Math.sign(hr - r) }
            return (
              <div key={p.key} className="absolute left-0 top-0" style={{ width: cell, height: cell, transform: `translate(${p.x}px, ${p.y}px)` }}>
                <Gum tile={t} n={n} size={cell} mood={p.moving ? (m === 'idle' || m === 'home' ? 'wow' : m) : m} gaze={gaze} blink={blink === t}
                  lean={p.moving ? -dir : 0} breathe={home && !reduce} bodyRef={p.moving ? undefined : el => { if (!bodies) return; if (el) bodies.set(t, el); else bodies.delete(t) }} />
              </div>
            )
          })}
          {/* a row or column clicking into place: a shine sweeps along it */}
          {shine.lines.map(l => {
            const row = l.startsWith('row'), i = Number(l.slice(3))
            return (
              <div key={`${shine.k}-${l}`} aria-hidden="true" className="pointer-events-none absolute z-20 overflow-hidden rounded-2xl"
                style={row ? { top: i * cell, left: 0, width: N, height: cell } : { left: i * cell, top: 0, width: cell, height: N }}>
                <motion.div className={row ? 'h-full w-1/2' : 'h-1/2 w-full'} style={{ background: `linear-gradient(${row ? 100 : 190}deg, transparent, rgba(255,255,255,.85), transparent)` }}
                  initial={row ? { x: '-100%' } : { y: '-100%' }} animate={row ? { x: '220%' } : { y: '220%' }} transition={{ duration: 0.6, delay: 0.1, ease: 'easeOut' }} />
              </div>
            )
          })}
          {loopsShown && w > 0 && <LoopArrows loops={loopsShown} tiles={tiles} n={n} cell={cell} />}
        </div>
      </div>

      {/* speech bubbles sit outside the clipped board so they can poke over its edge */}
      <div aria-live="polite" className="pointer-events-none absolute z-30" style={{ inset: NUB + 4 }}>
        <AnimatePresence>
          {w > 0 && bubbles.map(bb => {
            const p = at(bb.tile), r = Math.floor(p / n), c = p % n, below = r === 0
            const x = c === 0 ? '0%' : c === n - 1 ? '-100%' : '-50%'
            return (
              <motion.span key={bb.id} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                transition={{ type: 'spring', stiffness: 600, damping: 22 }}
                className="absolute whitespace-nowrap rounded-xl bg-card px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)]"
                style={{ left: c === 0 ? c * cell + 4 : c === n - 1 ? (c + 1) * cell - 4 : (c + 0.5) * cell, top: below ? (r + 1) * cell - 4 : r * cell + 2, translate: `${x} ${below ? '0' : '-100%'}`, transformOrigin: below ? 'top' : 'bottom' }}>
                <span className="sr-only">Gumdrop {bb.tile + 1}: </span>{bb.text}
              </motion.span>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

/**
 * One gumdrop: a squishy drop in its family colour with a hat, a face and its
 * number on its belly. Its eyes look towards home (or the way it's riding);
 * at home it smiles with happy eyes and gently breathes.
 */
function Gum({ tile, n, size, mood, gaze, blink, lean, breathe, bodyRef }: {
  tile: number; n: number; size: number; mood: Mood; gaze: { x: number; y: number }; blink: boolean; lean: number; breathe: boolean
  bodyRef?: (el: HTMLDivElement | null) => void
}) {
  const fam = FAMILY[Math.floor(tile / n) % FAMILY.length], [face, side, ink] = fam.tone
  const len = Math.hypot(gaze.x, gaze.y) || 1, px = (gaze.x / len) * 4, py = (gaze.y / len) * 4
  const ln = { fill: 'none', stroke: ink, strokeWidth: 4.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const closed = blink || mood === 'sleepy'
  return (
    <div ref={bodyRef} className="relative h-full w-full" style={{ padding: size * 0.05, transformOrigin: '50% 90%' }}>
      <motion.div className="relative h-full w-full" style={{ transformOrigin: '50% 90%' }}
        animate={{ rotate: lean * 8, scale: breathe ? [1, 1.035, 1] : 1 }}
        transition={breathe ? { scale: { duration: 2.2, repeat: Infinity, delay: (tile % 7) * 0.3 }, rotate: { type: 'spring', stiffness: 400, damping: 18 } } : { type: 'spring', stiffness: 400, damping: 18 }}>
        <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
          <Hat kind={fam.hat} side={side} />
          <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={side} transform="translate(0 5)" />
          <path d="M14 88 Q8 30 50 12 Q92 30 86 88 Q50 98 14 88z" fill={face} />
          <ellipse cx="35" cy="30" rx="10" ry="6" fill="#fff" opacity=".45" />
          {(mood === 'home' || mood === 'cheer') && <><ellipse cx="25" cy="62" rx="7" ry="4" fill="#ff6b8b" opacity=".35" /><ellipse cx="75" cy="62" rx="7" ry="4" fill="#ff6b8b" opacity=".35" /></>}
          {/* eyes */}
          {mood === 'home' || mood === 'cheer' ? <path d="M27 51 q8 -9 16 0M57 51 q8 -9 16 0" {...ln} />
            : mood === 'dizzy' ? <path d="M29 44l12 12M41 44l-12 12M59 44l12 12M71 44l-12 12" {...ln} />
            : closed ? <path d="M27 50h16M57 50h16" {...ln} />
            : <>
              <circle cx="35" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" /><circle cx="65" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" />
              <circle cx={35 + px} cy={50 + py} r="4.8" fill={ink} /><circle cx={65 + px} cy={50 + py} r="4.8" fill={ink} />
              <circle cx={36.5 + px} cy={48 + py} r="1.5" fill="#fff" /><circle cx={66.5 + px} cy={48 + py} r="1.5" fill="#fff" />
            </>}
          {mood === 'worried' && <path d="M26 37l13 4M74 37l-13 4" {...ln} />}
          {/* mouth */}
          {mood === 'cheer' ? <path d="M38 63h24q-2 13 -12 13t-12 -13z" fill={ink} />
            : mood === 'wow' ? <ellipse cx="50" cy="68" rx="5" ry="6" fill={ink} />
            : mood === 'worried' ? <path d="M42 70q8 -6 16 0" {...ln} />
            : mood === 'dizzy' ? <path d="M38 68q3 -3 6 0t6 0t6 0t6 0" {...ln} />
            : mood === 'sleepy' ? <ellipse cx="50" cy="68" rx="3" ry="2.5" fill={ink} />
            : mood === 'home' ? <path d="M40 64q10 10 20 0" {...ln} />
            : <path d="M43 66q7 5 14 0" {...ln} />}
        </svg>
        {size > 40 && <span className="num absolute bottom-[7%] left-1/2 -translate-x-1/2 rounded-full bg-white/85 px-1.5 font-bold leading-4 text-deep" style={{ fontSize: size > 70 ? 13 : 11 }}>{tile + 1}</span>}
      </motion.div>
    </div>
  )
}

/** Each family's hat, so rows can be told apart without colour too. */
function Hat({ kind, side }: { kind: string; side: string }) {
  switch (kind) {
    case 'bobble': return <><path d="M50 14 V3" stroke={side} strokeWidth="4" strokeLinecap="round" /><circle cx="50" cy="3" r="6" fill={side} /></>
    case 'bow': return <path d="M50 15 L36 6 L36 22 Z M50 15 L64 6 L64 22 Z" fill={side} stroke={side} strokeWidth="3" strokeLinejoin="round" />
    case 'sprout': return <><path d="M50 15 V6" stroke="#138a66" strokeWidth="4" strokeLinecap="round" /><path d="M50 7 q-12 -8 -16 2 q10 4 16 -2z M50 7 q12 -8 16 2 q-10 4 -16 -2z" fill="#22c493" /></>
    case 'cap': return <><path d="M30 22 Q50 2 70 22 Z" fill={side} /><path d="M64 20 h18" stroke={side} strokeWidth="5" strokeLinecap="round" /></>
    default: return <path d="M50 15 q-10 -10 0 -12 q8 2 2 8" fill="none" stroke={side} strokeWidth="4" strokeLinecap="round" />
  }
}

/** Arrows from each gumdrop not at home to its home cell, coloured by loop. */
function LoopArrows({ loops: ls, tiles, n, cell }: { loops: number[][]; tiles: readonly number[]; n: number; cell: number }) {
  const c = (p: number) => [(p % n) * cell + cell / 2, Math.floor(p / n) * cell + cell / 2]
  return (
    <svg className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible" aria-hidden="true">
      <defs>{LOOP_COLOURS.map((col, i) => (
        <marker key={i} id={`wrap-arrow-${i}`} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill={col} /></marker>
      ))}</defs>
      {ls.map((loop, li) => loop.map((from, k) => {
        const [x1, y1] = c(from), [x2, y2] = c(tiles[from])
        const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1
        const bend = 0.18 * len, mx = (x1 + x2) / 2 - (dy / len) * bend, my = (y1 + y2) / 2 + (dx / len) * bend
        const s = cell * 0.28, col = LOOP_COLOURS[li % LOOP_COLOURS.length]
        return (
          <motion.path key={`${li}-${k}`} d={`M${x1 + (dx / len) * s} ${y1 + (dy / len) * s} Q${mx} ${my} ${x2 - (dx / len) * s} ${y2 - (dy / len) * s}`}
            fill="none" stroke={col} strokeWidth={Math.max(3, cell * 0.06)} strokeLinecap="round" markerEnd={`url(#wrap-arrow-${li % LOOP_COLOURS.length})`}
            initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 0.2 + li * 0.5 + k * 0.08, duration: 0.35 }}
            style={{ filter: 'drop-shadow(0 1.5px 0 rgba(255,255,255,.9))' }} />
        )
      }))}
    </svg>
  )
}

/** A slide in swaps, drawn as n gumdrops going round once. */
function SlideIsSwaps({ n, reduce }: { n: number; reduce: boolean }) {
  const [step, setStep] = useState(0)
  useEffect(() => { if (reduce) return; const id = setInterval(() => setStep(s => s + 1), 1300); return () => clearInterval(id) }, [reduce])
  const size = 34
  return (
    <div className="flex flex-col items-center">
      <div className="relative overflow-hidden rounded-xl bg-card p-1" style={{ width: n * size + 8, height: size + 8 }}>
        {Array.from({ length: n }, (_, i) => {
          const pos = mod(i + step, n), [face, side, ink] = FAMILY[0].tone
          return (
            <motion.div key={i} className="num absolute grid place-items-center rounded-full font-bold"
              style={{ top: 4, left: 4, width: size - 4, height: size - 4, background: face, color: ink, boxShadow: `0 3px 0 ${side}` }}
              initial={false} animate={{ x: pos * size }} transition={pos === 0 ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 30 }}>{i + 1}</motion.div>
          )
        })}
      </div>
      <div className="mt-1.5 text-xs font-extrabold text-muted">{n} gumdrops round a loop = {n - 1} swaps</div>
    </div>
  )
}

/** The reveal for a correct "Can't be done": the loops counted one by one, then why slides can't fix an odd count. */
function Proof({ n, tiles, reduce, onCollect }: { n: number; tiles: readonly number[]; reduce: boolean; onCollect: () => void }) {
  const ls = useMemo(() => loops(tiles), [tiles])
  const total = swapsNeeded(tiles)
  const [shown, setShown] = useState(reduce ? ls.length + 1 : 0)
  useEffect(() => {
    if (reduce) { sfx.proved(); return }
    const ids = ls.map((_, i) => window.setTimeout(() => { setShown(i + 1); sfx.plink(i * 2) }, 450 + i * 500))
    const end = window.setTimeout(() => { setShown(ls.length + 1); sfx.proved(); buzz(40) }, 450 + ls.length * 500 + 300)
    return () => { ids.forEach(clearTimeout); clearTimeout(end) }
  }, [ls, reduce])
  return (
    <Card className="mt-3 text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
        {ls.map((l, i) => (
          <motion.span key={i} initial={{ scale: 0.4, opacity: 0 }} animate={i < shown ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className="num rounded-full px-2.5 py-1 text-sm font-bold text-white" style={{ background: LOOP_COLOURS[i % LOOP_COLOURS.length] }}>
            loop of {l.length} → {l.length - 1}
          </motion.span>
        ))}
        <motion.span initial={{ scale: 0.4, opacity: 0 }} animate={shown > ls.length ? { scale: 1, opacity: 1 } : {}} transition={{ type: 'spring', stiffness: 400, damping: 14 }}
          className="num rounded-full bg-violet px-3 py-1 font-bold text-white shadow-[0_3px_0_#4a2fc4]">= {total} swaps · odd</motion.span>
      </div>
      <p className="mt-2 text-sm font-semibold text-muted">The arrows on the board show each loop: every gumdrop points to its home.</p>
      <div className="mt-3 rounded-2xl bg-soft p-3"><SlideIsSwaps n={n} reduce={reduce} /></div>
      <p className="mx-auto mt-3 max-w-[36ch] font-semibold text-body">
        Every slide adds {n - 1} swaps, an even number, so the count stays odd however you slide. A solved board needs 0, so no slides can ever get there.
      </p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}
