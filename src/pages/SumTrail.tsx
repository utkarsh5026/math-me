import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import { BURST_MS, ParReveal, ParStrip, PopCount, RUNG_TONES, RunSlots, Stamp, TargetCard, TrailBoard, type Burst } from '../components/SumTrailPieces'
import { HowToBtn, useHowTo } from '../components/HowTo'
import SumTrailHowTo from '../components/SumTrailHowTo'
import SumTrailLadder, { type LadderResult } from '../components/SumTrailLadder'
import SumTrailClear, { type ClearResult } from '../components/SumTrailClear'
import SumTrailClearHowTo from '../components/SumTrailClearHowTo'
import { useTrailPen } from '../components/useTrailPen'
import { freshIds, idsAfter, newId } from '../components/trailIds'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  BEST_KEY, collapse, HINT_AFTER_MS, HINTS, hits, huntBoard, LADDER_CLOCK_MS, LADDER_START, ladderKey, pickTarget, popXp, pops, randomBoard, RUN, rungOf, RUNGS,
  solve, starCap, starsFor, xpForTarget, type Reveal, type Solution,
} from '../lib/sumtrail'
import { CLEAR_KEY, CLEAR_RUN } from '../lib/sumtrailClear'
import type { Reward } from '../lib/game'
import { getData, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import { formatMs } from '../lib/dates'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

interface Result { stars: number; atPar: number; hints: number; xp: number; pops: number; durationMs: number }
type Way = 'climb' | 'ladder' | 'clear'
type Done =
  | { way: 'climb'; r: Result; reward: Reward; isNew: boolean; prev?: number }
  | { way: 'ladder'; r: LadderResult; reward: Reward; isNew: boolean; prev?: number }
  | { way: 'clear'; r: ClearResult; reward: Reward; isNew: boolean; prev?: number }

export default function SumTrail() {
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [way, setWay] = useState<Way>('climb')
  const [clock, setClock] = useState(false)
  const [run, setRun] = useState(0)
  const [out, setOut] = useState<Done | null>(null)
  const help = useHowTo('sumtrail')
  const [ladderHelp, setLadderHelp] = useState(false)
  const [clearHelp, setClearHelp] = useState(false)
  useImmersive(phase === 'play')

  const start = () => { setRun(r => r + 1); setPhase('play') }
  const pickWay = (w: Way) => {
    setWay(w)
    // The ladder's own How to play opens the first time it's picked, until a round has been played.
    if (w === 'ladder' && getData().best[ladderKey(false)] === undefined && getData().best[ladderKey(true)] === undefined) setLadderHelp(true)
    // So does Clear the board's, until a run has been finished.
    if (w === 'clear' && getData().best[CLEAR_KEY] === undefined) setClearHelp(true)
  }

  const done = useCallback((r: Result) => {
    const prev = getData().best[BEST_KEY]
    const isNew = setBest(BEST_KEY, r.stars)
    const reward = completeOther('sumtrail', {
      correct: RUN, attempted: RUN, durationMs: r.durationMs, score: r.stars, xp: r.xp, tag: BEST_KEY,
      par: r.atPar === RUN, helped: r.hints > 0,
    })
    setOut({ way: 'climb', r, reward, isNew, prev })
    setPhase('done')
  }, [])

  const ladderDone = useCallback((r: LadderResult) => {
    const key = ladderKey(r.clock)
    const prev = getData().best[key]
    const isNew = r.reached > 0 && setBest(key, r.reached)
    const reward = completeOther('sumtrail', {
      correct: r.made, attempted: r.made + (r.why === 'time' ? 0 : 1), durationMs: r.durationMs, score: r.reached, xp: r.xp, tag: key,
    })
    setOut({ way: 'ladder', r, reward, isNew, prev })
    setPhase('done')
  }, [])

  const clearDone = useCallback((r: ClearResult) => {
    const prev = getData().best[CLEAR_KEY]
    const isNew = setBest(CLEAR_KEY, r.stars)
    const reward = completeOther('sumtrail', {
      correct: CLEAR_RUN, attempted: CLEAR_RUN, durationMs: r.durationMs, score: r.stars, xp: r.xp, tag: CLEAR_KEY, par: r.atPar === CLEAR_RUN,
    })
    setOut({ way: 'clear', r, reward, isNew, prev })
    setPhase('done')
  }, [])

  if (phase === 'play') {
    if (way === 'ladder') return <SumTrailLadder key={run} clock={clock} onDone={ladderDone} />
    if (way === 'clear') return <SumTrailClear key={run} onDone={clearDone} />
    return <Run key={run} onDone={done} />
  }
  if (phase === 'done' && out?.way === 'climb') {
    const best = getData().best[BEST_KEY] ?? out.r.stars
    return (
      <Celebrate best={out.isNew} reward={out.reward} mood={out.isNew ? 'starstruck' : out.r.stars >= 24 ? 'party' : 'proud'} kicker={out.isNew ? 'NEW BEST!' : 'SUM TRAIL'}
        headline={`${out.r.stars} stars!`}
        sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : 'Your first full run') : `Best: ${best} of ${RUN * 3} · ${formatMs(out.r.durationMs)}`}
        onAgain={start}
        tiles={<>
          <PopTile label="STARS" tone="sun">{out.r.stars}/{RUN * 3}</PopTile>
          <PopTile label="AT PAR" tone="mint">{out.r.atPar}/{RUN}</PopTile>
          <PopTile label="POPS" tone="pink">{out.r.pops}</PopTile>
        </>}>
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why the longest trail is hard</div>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-body">Small numbers stretch a trail and big ones end it, so the longest trail strings together the smallest numbers it can reach, and its last few numbers must land exactly on the target. Each target was checked against every trail on its board, so par is always the true longest.</p>
        </Card>
      </Celebrate>
    )
  }
  if (phase === 'done' && out?.way === 'ladder') {
    const best = getData().best[ladderKey(out.r.clock)] ?? out.r.reached
    const why = out.r.why === 'time' ? 'Time ran out' : out.r.why === 'over' ? 'The last line went past' : 'The last line came up short'
    return (
      <Celebrate best={out.isNew} reward={out.reward} mood={out.isNew ? 'starstruck' : out.r.reached >= 25 ? 'party' : 'proud'} kicker={out.isNew ? 'NEW BEST!' : 'THE LADDER'}
        headline={out.r.reached ? `Up to ${out.r.reached}!` : 'Not up yet'}
        sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : `${why}. Your first ladder.`) : `${why}. Best: ${best}`}
        onAgain={start} againLabel="Again from 10"
        tiles={<>
          <PopTile label="REACHED" tone="lilac">{out.r.reached || '—'}</PopTile>
          <PopTile label="POPS" tone="pink">{out.r.pops}</PopTile>
          <PopTile label="TIME" tone="sky">{formatMs(out.r.durationMs)}</PopTile>
        </>}>
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why it gets harder</div>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-body">Each target is one more than the last, so the lines you need get longer: around 10 takes three or four numbers, around 30 takes eight or nine. After every clear the board was checked so some line makes the next target, so every miss was a line that was there to find.</p>
        </Card>
      </Celebrate>
    )
  }

  if (phase === 'done' && out?.way === 'clear') {
    const best = getData().best[CLEAR_KEY] ?? out.r.stars
    return (
      <Celebrate best={out.isNew} reward={out.reward} mood={out.isNew ? 'starstruck' : out.r.atPar === CLEAR_RUN ? 'party' : 'proud'} kicker={out.isNew ? 'NEW BEST!' : 'CLEAR THE BOARD'}
        headline={`${out.r.stars} stars!`}
        sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : 'Your first four boards') : `Best: ${best} of ${CLEAR_RUN * 3} · ${formatMs(out.r.durationMs)}`}
        onAgain={start}
        tiles={<>
          <PopTile label="STARS" tone="sun">{out.r.stars}/{CLEAR_RUN * 3}</PopTile>
          <PopTile label="AT PAR" tone="mint">{out.r.atPar}/{CLEAR_RUN}</PopTile>
          <PopTile label="TIME" tone="sky">{formatMs(out.r.durationMs)}</PopTile>
        </>}>
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why order matters</div>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-body">With one target and nothing popping, every way of clearing a board takes the same number of lines: its total divided by the target. Twins are the only way to save lines, and since the numbers above fall after each clear, the line you take first decides who ends up touching whom. Par was found by trying every order of lines on each board.</p>
        </Card>
      </Celebrate>
    )
  }

  const ladderBest = getData().best[ladderKey(clock)]
  return (
    <div className="mx-auto max-w-md">
      <AnimatePresence>{help.open && <SumTrailHowTo onClose={help.close} />}</AnimatePresence>
      <AnimatePresence>{ladderHelp && !help.open && <SumTrailHowTo ladder onClose={() => setLadderHelp(false)} />}</AnimatePresence>
      <AnimatePresence>{clearHelp && !help.open && <SumTrailClearHowTo onClose={() => setClearHelp(false)} />}</AnimatePresence>
      <PageTitle title="Sum Trail" sub="Make the target with one line." action={<HowToBtn onClick={way === 'ladder' ? () => setLadderHelp(true) : way === 'clear' ? () => setClearHelp(true) : help.show} />} />
      <div className="mb-3 flex justify-center">
        <Segmented value={way} onChange={pickWay} options={[{ v: 'climb', label: 'The climb' }, { v: 'ladder', label: 'The ladder' }, { v: 'clear', label: 'Clear' }]} />
      </div>
      {way === 'climb' ? (
        <Card className="space-y-4">
          <div>
            <div className="mb-2 font-display text-lg font-semibold">The climb</div>
            <div className="grid grid-cols-4 gap-2">
              {RUNGS.map((r, i) => {
                const [face, side, ink] = PALETTE[RUNG_TONES[i]]
                return (
                  <div key={r.label} className="rounded-2xl py-2 text-center text-xs font-extrabold" style={{ background: face, color: ink, boxShadow: `0 4px 0 ${side}` }}>
                    <div className="num text-lg">{['1–3', '4–6', '7–9', '10'][i]}</div>{i === 3 ? 'The hunt' : r.label}
                  </div>
                )
              })}
            </div>
          </div>
          <p className="text-sm font-semibold text-muted">Ten targets. Use as many numbers as you can: the most possible is par, worth 3 stars. Numbers touching your line that match one in it pop too, then everything falls. On target 10 there's only one longest trail, and it waits until you find it.</p>
        </Card>
      ) : way === 'clear' ? (
        <Card className="space-y-3">
          <div className="font-display text-lg font-semibold">Clear the board</div>
          <p className="text-sm font-semibold text-muted">Four calm boards, 3×3 then 4×3. Every line must make the target, and you're done when the board is empty. Matching neighbours pop and the numbers above fall, but no new numbers come in, so the order of your lines decides how few you need. Par is the fewest: 3 stars. Undo is free.</p>
        </Card>
      ) : (
        <Card className="space-y-3">
          <div className="font-display text-lg font-semibold">The ladder</div>
          <p className="text-sm font-semibold text-muted">Targets go up by one: {LADDER_START}, {LADDER_START + 1}, {LADDER_START + 2} and on. Any line that makes the target counts. Matching neighbours pop, then everything falls. One line that comes up short or goes past ends the round, and your score is the highest target you made.</p>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-ink">Clock</span>
            <Segmented value={clock ? 'on' : 'off'} onChange={v => setClock(v === 'on')} options={[{ v: 'off', label: 'None' }, { v: 'on', label: `${LADDER_CLOCK_MS / 1000} s` }]} />
          </div>
        </Card>
      )}
      <div className="mt-3 text-center font-bold text-muted">Best: <span className="num text-ink">{way === 'climb'
        ? (getData().best[BEST_KEY] !== undefined ? `${getData().best[BEST_KEY]} ★` : '—')
        : way === 'clear'
          ? (getData().best[CLEAR_KEY] !== undefined ? `${getData().best[CLEAR_KEY]} of ${CLEAR_RUN * 3} ★` : '—')
          : (ladderBest !== undefined ? `up to ${ladderBest}` : '—')}</span></div>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
      <Strategy mode="sumtrail">
        <p className="mt-2 font-semibold leading-relaxed text-body">Small numbers stretch a trail; big ones end it. Look for a chain of small numbers that touch, then work out the gap: for 23, a chain worth 17 needs 6 more at one of its ends.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Rule numbers out before you draw. A 9 boxed in by 8s can rarely be part of a long trail, so start somewhere it can't block you. That's what the first hint shows.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Between two trails of the same length, take the one next to more twins: the dashed rings show what would pop if you lifted now.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">In Clear the board, a line can only save you lines through its twins. Before you lift, look at what the gap will pull down: the best first line often leaves the rest falling straight into the next one.</p>
      </Strategy>
    </div>
  )
}

// ---------------------------------------------------------------------------
// One run: ten targets, START to the hunt.
// ---------------------------------------------------------------------------
interface Target extends Solution { board: number[]; ids: number[]; target: number; rung: number }
function deal(k: number, board: number[], ids: number[]): Target {
  const { target, rung } = pickTarget(Math.random, board, k)
  return { board, ids, target, rung, ...solve(Math.random, board, target) }
}

function Run({ onDone }: { onDone: (r: Result) => void }) {
  const [k, setK] = useState(0)
  const [t, setT] = useState<Target>(() => { const b = randomBoard(Math.random); return deal(0, b, freshIds(b.length)) })
  const [src, setSrc] = useState<number[] | null>(null)
  const [over, setOver] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  const [sparks, setSparks] = useState<Burst | null>(null)
  const [popTotal, setPopTotal] = useState(0)
  const [stars, setStars] = useState<number[]>([])
  const [stamp, setStamp] = useState<{ len: number; par: number; stars: number } | null>(null)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [found, setFound] = useState<number[] | null>(null)
  const [rung, setRung] = useState<string | null>(null)
  const [hint, setHint] = useState(0)
  const [hintOpen, setHintOpen] = useState(false)
  const [now, setNow] = useState(() => performance.now())
  const [pi, react] = usePi(hintOpen && hint === 0 ? 'think' : 'focus')

  const reached = useRef(false)
  const busy = useRef(false)
  const card = useAnimationControls()
  const shake = useAnimationControls()
  const startedAt = useRef(performance.now())
  const targetAt = useRef(performance.now())
  const finished = useRef(false)
  const stats = useRef({ stars: 0, atPar: 0, hints: 0, xp: 0, pops: 0 })
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }

  const hunt = k === RUN - 1

  // One clock: the run's time counting up, and how long this target has been up (hints open after HINT_AFTER_MS).
  useEffect(() => {
    const id = setInterval(() => {
      const n = performance.now()
      setNow(n)
      if (n - targetAt.current >= HINT_AFTER_MS) setHintOpen(true)
    }, 250)
    return () => clearInterval(id)
  }, [])

  const showStamp = (s: typeof stamp) => { setStamp(s); later(1000, () => setStamp(null)) }
  const banner = (text: string) => { setRung(text); later(1300, () => setRung(null)) }

  /** A clear: the trail and its twins pop, then gravity, then the next target on the settled board. */
  const next = (cells: number[], got: number) => {
    const popped = pops(t.board, cells)
    const value = popped.reduce((a, i) => a + t.board[i], 0)
    const st = stats.current
    st.stars += got; st.xp += xpForTarget(got) + popXp(popped.length); st.pops += value; if (got === 3) st.atPar++
    setStars(s => [...s, got])
    setReveal({ board: t.board, target: t.target, mine: cells, trail: t.trail, par: t.par })
    const b: Burst = { key: newId(), clear: cells, pop: popped, board: t.board }
    setBurst(b); setSparks(b); later(700, () => setSparks(x => (x?.key === b.key ? null : x)))
    if (popped.length) { later(90, () => sfx.twins(popped.length)); setPopTotal(x => x + value) }
    busy.current = true
    const n = k + 1
    if (n >= RUN) {
      finished.current = true
      later(900, () => onDoneRef.current({ ...stats.current, durationMs: performance.now() - startedAt.current }))
      return
    }
    later(BURST_MS, () => {
      // The hunt gets a fresh board, dealt so its target has exactly one longest trail.
      let nt: Target
      if (n === RUN - 1) { const hb = huntBoard(Math.random); nt = deal(n, hb, freshIds(hb.length)); setSrc(null) }
      else {
        const c = collapse(Math.random, t.board, [...cells, ...popped])
        nt = deal(n, c.board, idsAfter(t.ids, c.src)); setSrc(c.src)
      }
      if (rungOf(n) > rungOf(k)) {
        sfx.tighten(); react('aha')
        banner(n === RUN - 1 ? 'The hunt: only one longest trail' : `Next rung: ${RUNGS[rungOf(n)].label.toLowerCase()} longest trails`)
      }
      setBurst(null); busy.current = false
      setK(n); setT(nt); setFound(null)
      setHint(0); setHintOpen(false); targetAt.current = performance.now()
    })
  }

  const land = (cells: number[]) => {
    const len = cells.length, atPar = len >= t.par, got = starsFor(len, t.par, hint)
    showStamp({ len, par: t.par, stars: got })
    // The hunt waits for its one longest trail: a shorter one stays drawn, and its stars can be taken.
    if (hunt && !atPar) { sfx.retract(); react('aha'); setFound(cells); return }
    const popped = pops(t.board, cells).length
    if (got === 3) { sfx.par(); react('cheer'); blast(0.6) } else { sfx.correct(got); react(popped >= 3 ? 'cheer' : 'correct') }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    next(cells, got)
  }

  const pen = useTrailPen({
    board: t.board, target: t.target,
    locked: () => over || busy.current || finished.current,
    onPress: () => { reached.current = false; setFound(null) },
    // At par length a small ping; if it also makes the target, the board's own lock click says so instead.
    onStep: c => { if (c.length === t.par && !reached.current) { reached.current = true; if (!hits(t.board, c, t.target)) sfx.reach() } },
    onOver: () => {
      // The board snaps the line with its own sound.
      buzz(); react('oops'); setOver(true); setHintOpen(true)
      shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
      later(420, () => { setOver(false); pen.clear() })
    },
    onLift: c => {
      if (!finished.current && hits(t.board, c, t.target)) land(c)
      else if (c.length) sfx.retract()
    },
  })
  const chain = pen.chain
  const sum = chain.reduce((a, i) => a + t.board[i], 0)

  const takeHint = () => {
    if (hint >= HINTS) return
    sfx.tap(); setHint(h => h + 1); stats.current.hints++
  }

  const takeFound = () => {
    if (!found || finished.current || busy.current) return
    const got = starsFor(found.length, t.par, hint)
    sfx.correct(got); react('correct')
    next(found, got)
  }

  const shown = chain.length ? chain : found ?? []
  const elapsed = now - startedAt.current
  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar: quit, progress through the run, time counting up */}
      <div className="flex items-center gap-3">
        <Link to="/" aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full rounded-full bg-lilac" animate={{ width: `${Math.max(k / RUN, 0.02) * 100}%` }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d" aria-label={`Time ${formatMs(elapsed)}`}>
          <Icon name="clock" size={18} />{Math.floor(elapsed / 60000)}:{String(Math.floor((elapsed % 60000) / 1000)).padStart(2, '0')}
        </div>
      </div>

      <RunSlots stars={stars} at={k} rungOf={rungOf} />

      <TargetCard pi={pi} sum={sum} target={t.target} targetKey={`${t.target}-${k}`} parts={chain.map(i => t.board[i])} over={over} card={card} floaters={[]}>
        <Stamp s={stamp} />
        <AnimatePresence>
          {rung && (
            <motion.div initial={{ y: 10, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="pointer-events-none absolute inset-x-0 -bottom-4 z-20 flex justify-center" aria-live="polite">
              <div className="flex items-center gap-1 rounded-full bg-violet px-3 py-1 text-sm font-extrabold text-white shadow-[0_3px_0_#4a2fc4]"><Icon name="ladder" size={15} />{rung}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </TargetCard>
      <ParStrip parWays={t.parWays} par={t.par} len={chain.length} pop={`${t.target}-${k}`} />

      <TrailBoard board={t.board} ids={t.ids} chain={shown} over={over} tip={pen.tip} shake={shake} svgRef={pen.svg}
        onDown={pen.down} onMove={pen.move} onUp={pen.up} src={src} burst={burst} sparks={sparks} target={t.target} par={t.par} lamp={hunt}
        wouldPop={!burst && !over ? pops(t.board, chain) : undefined}
        faded={hint >= 1 ? t.dead : undefined} ring={hint >= 2 ? t.trail[0] : null} next={hint >= 3 ? t.trail[1] : null}
        label={`Number grid, 4 by 4. Make ${t.target} with as many numbers as you can; par is ${t.par}. Numbers that match a number in your line and touch it pop too. Numbers row by row: ${t.board.join(', ')}.`} />

      {/* Hints: nothing until a miss or 20 seconds on this target, then one step at a time. */}
      <div className="mt-3 flex min-h-12 flex-col items-center justify-center gap-1">
        <div className="flex w-full justify-center"><PopCount total={popTotal} /></div>
        <AnimatePresence mode="popLayout">
          {hint > 0 && (
            <motion.p key={`say${hint}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center text-sm font-bold text-ink" aria-live="polite">
              {hint === 1 ? (t.dead.length ? `Faded numbers aren't in any longest trail for ${t.target}.` : 'Every number is in some longest trail here.')
                : hint === 2 ? 'A longest trail starts on the ringed number.' : 'That trail goes here next. The rest is yours.'}
            </motion.p>
          )}
          {hintOpen && hint < HINTS && !found && (
            <motion.div key={`btn${hint}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="flex items-center gap-2">
              <Btn tone="sun" depth={4} className="flex items-center gap-1.5 px-3 py-2 text-sm" silent onClick={takeHint}>
                <Icon name="lightbulb" size={16} />Hint {hint + 1}/{HINTS}: {['Rule out', 'Where to start', 'First step'][hint]}
              </Btn>
              <span className="text-xs font-bold text-muted">{starCap(hint + 1) === 3 ? 'free' : `max ${'★'.repeat(starCap(hint + 1))} here`}</span>
            </motion.div>
          )}
        </AnimatePresence>
        {hunt && (found
          ? <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-muted">{found.length} of {t.par}: a longer one exists</span>
              <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={takeFound}>Take {'★'.repeat(starsFor(found.length, t.par, hint))}</Btn>
            </div>
          : <span className="text-center text-sm font-bold text-muted">The hunt: make {t.target} with {t.par} numbers. Shorter trails stay on the board.</span>)}
      </div>

      <div className="mt-2 min-h-24">
        <AnimatePresence mode="wait">{reveal && <ParReveal key={`${reveal.target}-${k}`} r={reveal} />}</AnimatePresence>
      </div>
    </div>
  )
}
