import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { FAMILY, Goal, LOOP_COLOURS, mod, type Bubble, type Mood } from '../components/WrapPieces'
import WrapStage from '../components/WrapStage'
import type { Feel } from '../components/buddies/body'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import WrapHowTo from '../components/WrapHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { Icon } from '../components/icons'
import { generate, hintMove, levelKey, LEVELS, loops, movesLeft, RULES, solvable, swapsNeeded, xpForBoard, type Board, type Level } from '../lib/wrap'
import { WrapRun, type Heard } from '../lib/wrapRun'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Wrap: a gang of clay gumdrops in an oasis. Pull a row or column (or tap the
 * arrow at its end) and the line hops a square; whoever goes over the edge dives
 * down a burrow, runs back under the sand and pops up at the other end. Each row
 * is a family with its own colour, hat, voice and lines. What happens to the
 * board is src/lib/wrapRun.ts, the picture is WrapStage.tsx, and this page gives
 * it words, sounds, hints and a score. The maths is in src/lib/wrap.ts.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:wrap:level'
const pickOne = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)]

const LINES = {
  grab: ['Ooh, a ride!', 'Hold on!', 'Here we go!', 'Eep!'],
  wrap: ['Wheee!', 'Down I go!', 'Dark down here!', 'Peekaboo!', 'Mind your feet!'],
  home: ['Home!', 'My dish!', 'Cozy!', 'Ahh, home.', 'Found it!'],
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
  const shared = useShared('wrap')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, board: shared.board, n: 1 }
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
  const help = useHowTo('wrap')
  const retry = useRetry(board, () => setRound(x => x + 1))

  return <>
    <Game key={round} board={board} level={level} held={help.open} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onNext={shared?.leave ?? (() => deal(level, false))} onHelp={help.show}
      onRestart={() => { markTried('wrap'); setRound(x => x + 1) }} retry={retry}
      picker={shared?.strip ?? <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('wrap'); deal(level, false) }} tone="lime"
        info={<span className="whitespace-nowrap">{r.n}×{r.n} · par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <WrapHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** How Pi feels: for a while, and then it waits again. */
function useFeel() {
  const [feel, setFeel] = useState<Feel>('hello'), timer = useRef(0)
  const show = useCallback((f: Feel, ms: number) => { clearTimeout(timer.current); setFeel(f); timer.current = window.setTimeout(() => setFeel('wait'), ms) }, [])
  useEffect(() => { show('hello', 1400); return () => clearTimeout(timer.current) }, [show])
  return [feel, show] as const
}

/** How long everybody is watched jumping before the score, for 1, 2 and 3 stars. A tap goes there at once. */
const CHEER_MS = [0, 2000, 2200, 3200] as const

function Game({ board: b, level, held, kicker, onNext, onRestart, retry, onHelp, picker }: { board: Board; level: Level; held: boolean; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode }) {
  const shared = useShared('wrap')
  const reduce = !!useReducedMotion()
  const [run] = useState(() => new WrapRun(b, reduce)), [, redraw] = useState(0)
  const { n, tiles, hist, end, moves } = run
  const [hint, setHint] = useState(0)
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [feel, react] = useFeel()

  // The cast's life: moods and speech bubbles, keyed by gumdrop.
  const [moods, setMoods] = useState<Record<number, Mood>>({})
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const ids = useRef(0)
  const lastAct = useRef(Date.now())
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef(new Map<number, number>())
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(moves > 0 && !celebrate)

  /** Show a mood on some gumdrops for a while, then back to their resting face. */
  const mood = useCallback((who: readonly number[], m: Mood, ms = 900) => {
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
  const row = (t: number) => Math.floor(t / n)
  const voice = (tile: number, happy = true) => sfx.gum(row(tile), happy)
  const away = () => run.tiles.filter((t, i) => t !== i)

  // Left alone, a lost gumdrop wonders aloud or one dozes off.
  useEffect(() => {
    if (end || held) return
    const id = window.setInterval(() => {
      const lost = run.tiles.filter((t, i) => t !== i)
      if (!lost.length || run.line || document.hidden || Date.now() - lastAct.current < 9000) return
      lastAct.current = Date.now(); const t = pickOne(lost)
      if (Math.random() < 0.5) { say(t, pickOne(LINES.lost)); mood([t], 'worried', 1300) } else { say(t, pickOne(LINES.sleepy)); mood([t], 'sleepy', 3500) }
    }, 1000)
    return () => clearInterval(id)
  }, [end, held, run, say, mood])

  function finish(stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('wrap', { paid: shared ? shared.paid : retry.paid, correct: 1, attempted: 1, durationMs: ms, score: run.moves, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: run.claimed || run.helped, ...how })
    shared?.finish({ stars, ms, ...(how.proved ? { proved: true } : { moves: run.moves }) }, xpForBoard(level, stars))
    setWon({ reward, stars })
  }

  /** What happens on the board, answered. */
  const hear = (e: Heard) => {
    lastAct.current = Date.now()
    switch (e.k) {
      case 'grab': sfx.tap(); if (run.line && Math.random() < 0.35) { const t = pickOne(run.of(run.line.axis, run.line.index)); say(t, pickOne(LINES.grab)); voice(t) } break
      case 'push':
        started.current ??= performance.now(); setMsg(''); sfx.wrapHop(n); buzz(10)
        if (e.undo && run.line && Math.random() < 0.3) say(pickOne(run.of(run.line.axis, run.line.index)), pickOne(LINES.undo))
        break
      case 'ride': sfx.wrapDive(row(e.tile)); if (Math.random() < 0.45) say(e.tile, pickOne(LINES.wrap)); break
      case 'out': sfx.wrapPop(row(e.tile)); if (!run.home(e.tile)) mood([e.tile], 'dizzy', 600); break
      case 'dizzy': mood([e.tile], 'dizzy', 900); say(e.tile, pickOne(LINES.dizzy), 120); break
      case 'dud': if (!run.end) sfx.bump(); break
      case 'claim': claimed(e.right); break
      case 'land': {
        if (e.won) { win(); break }
        if (e.lines.length) {
          const l = e.lines[0], fam = run.of(l.axis, l.index), mid = fam[n >> 1]
          sfx.wrapFamily(row(mid)); buzz(30); react('happy', 1000); mood(fam, 'cheer', 1100)
          say(mid, l.axis === 'row' ? FAMILY[l.index].row : 'Column, done!', 200)
        } else if (e.home.length) { const t = pickOne(e.home); sfx.wrapHome(row(t)); say(t, pickOne(LINES.home), 80) }
      }
    }
    redraw(k => k + 1)
  }
  const now = useRef(hear)
  useLayoutEffect(() => { now.current = hear })
  useEffect(() => run.on(e => { now.current(e) }), [run])

  function win() {
    const { stars } = run, all = [...run.tiles].sort(() => Math.random() - 0.5)
    sfx.wrapWon(stars === 3); buzz(stars === 3 ? [30, 50, 60] : 40); react(stars === 3 ? 'star' : 'happy', 9000)
    all.slice(0, 3).forEach((t, i) => say(t, LINES.win[i % LINES.win.length], 250 + i * 260))
    finish(stars, { par: stars === 3 })
    later(() => setCelebrate(true), reduce ? 1000 : CHEER_MS[stars])
  }
  function claimed(right: boolean) {
    markTried('wrap')
    if (right) {
      sfx.correct(4); react('aha', 60_000)
      setMsg('Right! Follow the arrows: every gumdrop points to its home. Count the swaps each loop needs.')
      say(pickOne(away()), pickOne(LINES.stuck), 200); return
    }
    sfx.wrong(); buzz(60); react('oops', 1200); mood(run.tiles, 'worried', 1100)
    say(pickOne(away()), pickOne(LINES.doubt), 150)
    setMsg(wrongClaimMsg(movesLeft(b, run.tiles), 'move'))
  }

  const nextHint = () => {
    if (end || !moves || hint >= HINT_STEPS) return
    markTried('wrap'); lastAct.current = Date.now()
    if (hint === 0) {
      setHint(1); react('aha', 1600)
      setMsg(`Think in swaps. One slide sends ${n} gumdrops round a loop, which is the same as ${n - 1} swaps. Does a slide change whether a board needs an odd or an even number of swaps?`)
    } else if (hint === 1) {
      setHint(2); react('aha', 1600)
      setMsg('The arrows show where each gumdrop wants to go. Follow them round: a loop of k gumdrops takes k − 1 swaps. Add up the loops.')
    } else {
      setHint(3); run.helped = true; react('think', 1600)
      const m = hintMove(b, tiles, hist)
      if (m) { const t = run.of(m.axis, m.index)[n >> 1]; say(t, pickOne(LINES.hint)); voice(t) }
      setMsg(m ? 'Pi says: tap the ringed arrow.' : 'Pi says: no slides can ever solve this board.')
    }
  }
  const ring = useMemo(() => (gaveMove(hint) && !end ? hintMove(b, tiles, hist) : null), [b, hint, end, tiles, hist])

  // Keyboard: the arrows are buttons (Tab, Enter); Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (held || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return
      if (e.key.toLowerCase() === 'z') run.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [run, held])

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'Everyone’s home!'}
      sub={end === 'cant' ? 'This board needs an odd number of swaps, and slides only ever add an even number.' : b.par !== null && moves > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      {...parResult({ moves, par: b.par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'move' }, retry)}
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

  const message = msg || (won ? 'Everyone’s home! Tap them for your score.' : moves === 0
    ? 'Tap an arrow, or pull a row or column. Get everyone into their own dish!'
    : 'Each gumdrop’s colour is its row, and its number says where in the row.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Wrap" sub="Get every gumdrop home." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
        <Goal n={n} />
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <WrapStage run={run} moods={moods} bubbles={bubbles} feel={feel} arrows={(hint >= 2 && !end) || end === 'cant'} ring={ring} held={held} onSkip={won ? () => setCelebrate(true) : undefined}
        className="mt-3 h-[clamp(300px,calc(100svh-476px),500px)]" />

      <p className="mt-4 min-h-12 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{message}</p>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof n={n} tiles={tiles} reduce={reduce} onCollect={() => { finish(run.stars, { proved: true }); later(() => setCelebrate(true), 50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }} className="mt-3 grid grid-cols-[5fr_6fr_7fr] gap-2">
              <Btn tone="white" depth={5} className="!px-2 text-base" disabled={!moves || !!end} onClick={() => run.undo()}>Undo</Btn>
              <HintBtn step={hint} ready={moves > 0} unit="move" onHint={nextHint} disabled={!!end} className="!px-2" />
              <div className="relative grid">
                {ring === null && gaveMove(hint) && !end && !solvable(tiles, n) && (
                  <motion.span aria-hidden="true" className="pointer-events-none absolute -inset-1.5 z-10 rounded-3xl border-[3px] border-dashed border-sun"
                    animate={reduce ? undefined : { scale: [1, 1.03, 1] }} transition={{ duration: 1, repeat: Infinity }} />
                )}
                <CantBtn className="!px-2" disabled={!!end || run.claimed} onClick={() => run.claim()} />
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
