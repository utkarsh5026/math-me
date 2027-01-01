import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import TraceHowTo from '../components/TraceHowTo'
import { chipTone, FlashLine, Garden, Meter, WordLine, type Flash } from '../components/HivePieces'
import { CardSlot, TapWord, useOpenWord } from '../components/WordCard'
import { Hopper, TraceBoard, useTraceDrag, type Exit, type Hop, type Pt } from '../components/TracePieces'
import {
  byEnding, check, findPath, generate, halfPath, heat, hotStart, lengthsLeft, levelKey, LEVELS, loadTrace, MAX_LEN, RULES, spell, stageOf, STAGES,
  starsFor, TIMED_S, timedBestKey, xpFor, type Board, type Level, type TraceDict,
} from '../lib/trace'
import { FLY_LAND, FLY_S, HOP_S, lasts, leave } from '../lib/traceCrawl'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Trace, the "Candy tiles" design: a 4 × 4 (or 5 × 5) board of letter tiles.
 * Drag through touching tiles (diagonals count, each tile once) and lift to
 * check the word; each everyday word fills the meter and grows the garden.
 * Calm by default, or three minutes on the clock. The line is a caterpillar
 * (src/components/TracePieces.tsx): a good word curls up and hops into the
 * garden, the hidden word becomes a butterfly, anything else unrolls back the
 * way it came. The rules, solver, generator and hints live in src/lib/trace.ts.
 */

const LEVEL_KEY = 'mathme:trace:level'
const CLOCK_KEY = 'mathme:trace:clock'
const CLOCKS = ['calm', 'timed'] as const
type Clock = (typeof CLOCKS)[number]

export default function Trace() {
  const [dict, setDict] = useState<TraceDict | null>(null)
  useEffect(() => { let live = true; loadTrace().then(d => { if (live) setDict(d) }); return () => { live = false } }, [])
  const help = useHowTo('trace')
  return <>
    {dict ? <Deal dict={dict} onHelp={help.show} paused={help.open} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <TraceHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Trace" sub="Drag through touching letters to make words." action={<HowToBtn onClick={onHelp} />} />
}

function Loading({ onHelp }: { onHelp: () => void }) {
  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      <div className="mt-10 flex flex-col items-center gap-2 text-center">
        <Mascot mood="think" size={84} />
        <p className="font-bold text-muted">Fetching the words…</p>
      </div>
    </div>
  )
}

function Deal({ dict, onHelp, paused }: { dict: TraceDict; onHelp: () => void; paused: boolean }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, clock: loadPref<Clock>(CLOCK_KEY, 'calm', CLOCKS), board: generate(dict, l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, clock: Clock, fresh: boolean) => {
    savePref(LEVEL_KEY, l); savePref(CLOCK_KEY, clock)
    setRun(e => ({ level: l, clock, board: generate(dict, l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, clock, board, n } = run, { words: [lo, hi], n: side, min } = RULES[level]
  return (
    <Game key={round} board={board} level={level} timed={clock === 'timed'} kicker={`${level.toUpperCase()}${clock === 'timed' ? ' · 3 MINUTES' : ''} · BOARD ${n}`}
      onHelp={onHelp} paused={paused} onNext={() => deal(level, clock, false)}
      picker={<>
        <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, clock, true)} newLabel="New board" tone="violet" onNew={() => { markTried('trace'); deal(level, clock, false) }}
          className="mb-2" info={<span className="whitespace-nowrap">{side}×{side} · {min}+ letters · {lo} to {hi} words</span>} />
        <div className="mb-3 flex items-center gap-2">
          <Chip on={clock === 'calm'} onClick={() => clock !== 'calm' && deal(level, 'calm', true)}>Calm</Chip>
          <Chip on={clock === 'timed'} tone="coral" onClick={() => clock !== 'timed' && deal(level, 'timed', true)}>3 minutes</Chip>
        </div>
      </>} />
  )
}

function Game({ board, level, timed, kicker, onHelp, paused, onNext, picker }: {
  board: Board; level: Level; timed: boolean; kicker: string; onHelp: () => void; paused: boolean; onNext: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const { n, letters } = board, min = RULES[level].min
  const [path, setPath] = useState<number[]>([])
  const [tip, setTip] = useState<Pt | null>(null)
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState<string[]>([])
  const [bonus, setBonus] = useState<string[]>([])
  const [flash, setFlash] = useState<Flash>(null)
  const [shake, setShake] = useState(0)
  const [pop, setPop] = useState<{ cells: number[]; k: number } | null>(null)
  const [glow, setGlow] = useState<number[] | null>(null)
  const [hint, setHint] = useState(0)
  // The caterpillar's goings: the word just lifted leaving the board, words hopping into the garden, and those not landed yet.
  const [exit, setExit] = useState<Exit | null>(null)
  const [hops, setHops] = useState<Hop[]>([])
  const [air, setAir] = useState<string[]>([])
  const wrap = useRef<HTMLDivElement>(null)
  const garden = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(TIMED_S)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; best?: { isNew: boolean; value: number } }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(timed && left <= 10 && !done ? 'nervous' : 'focus')
  const k = useRef(0)
  // On a phone the title and level picker push the board off the screen, so a board that doesn't fit opens scrolled to the play area.
  const play = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!foot.current || !play.current) return
    const over = foot.current.getBoundingClientRect().bottom - window.innerHeight + 16
    if (over > 0) window.scrollBy(0, Math.min(over, play.current.getBoundingClientRect().top - 12))
  }, [])
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive((path.length > 0 || typed.length > 0 || found.length > 0) && !celebrate)

  const total = board.common.length
  const stage = stageOf(found.length, total)
  const wordsLeft = board.common.filter(w => !found.includes(w))
  const helped = hint >= 3
  const say = (f: Omit<NonNullable<Flash>, 'n'>) => setFlash({ ...f, n: ++k.current })
  const begin = () => { started.current ??= performance.now() }

  // The clock starts with the first touch, so reading the board before you start is free.
  const [ticking, setTicking] = useState(false)
  const foundRef = useRef(found)
  foundRef.current = found
  useEffect(() => {
    if (!timed || !ticking || done) return
    const end = performance.now() + left * 1000
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((end - performance.now()) / 1000))
      setLeft(s)
      if (s <= 0) { clearInterval(id); finish(foundRef.current) }
    }, 200)
    return () => clearInterval(id)
  }, [timed, ticking, done])
  const start = () => { begin(); if (timed && !ticking) setTicking(true) }

  /** Ends the board with `list` found: by Finish, by the clock, or by itself once every word is in. */
  function finish(list: readonly string[]) {
    if (done) return
    setDone(true); setPath([]); setTyped(''); setTip(null)
    const all = list.length === total, got = list.length
    const stars = starsFor(stageOf(got, total), helped)
    const ms = performance.now() - (started.current ?? performance.now())
    let best: { isNew: boolean; value: number } | undefined
    if (timed) {
      const key = timedBestKey(level), isNew = got > 0 && setBest(key, got)
      best = { isNew, value: getData().best[key] ?? got }
    }
    const reward = completeOther('trace', {
      correct: stars ? 1 : 0, attempted: 1, durationMs: ms, score: got, xp: xpFor(level, stars), tag: levelKey(level, timed),
      stars: stars || undefined, helped, par: all && !helped,
    })
    react(all ? 'party' : stars ? 'proud' : 'encourage')
    later(() => setWon({ reward, stars, best }), 200)
    later(() => setCelebrate(true), reduce ? 400 : all ? 1300 : 700)
  }

  /**
   * Sends the lifted word's caterpillar off: back the way it came, or curled up
   * (a butterfly for the hidden word) and out under the board into the garden.
   * Only a picture: the word already counts, and the next drag can start at once.
   * A garden word shows in the garden as it lands (`grow`).
   */
  const leaveBoard = (cells: number[], kind: Exit['kind'], word?: string, grow = false) => {
    if (reduce || cells.length < 2) return
    const id = ++k.current
    setExit({ cells, kind, k: id })
    later(() => setExit(e => (e?.k === id ? null : e)), lasts(cells, n, kind) * 1000)
    const w = wrap.current, b = w?.querySelector('[data-board]'), g = garden.current
    if (kind === 'back' || !word || !w || !b || !g) return
    const W = w.getBoundingClientRect(), B = b.getBoundingClientRect(), G = g.getBoundingClientRect()
    const { col, out } = leave(cells.at(-1)!, n, kind === 'fly')
    const from = { x: B.left - W.left + ((col + 0.5) / n) * B.width, y: B.bottom - W.top + 2 }
    const to = { x: G.left - W.left + Math.min(G.width / 2, 8 + word.length * 5.5), y: G.top - W.top }
    const fly = kind === 'fly', land = out + (fly ? FLY_S * FLY_LAND : HOP_S)
    setHops(h => [...h, { id, kind: fly ? 'fly' : 'hop', word, from, to, delay: out }])
    later(() => setHops(h => h.filter(x => x.id !== id)), (out + (fly ? FLY_S : HOP_S + 0.14) + 0.05) * 1000)
    if (grow) { setAir(a => [...a, word]); later(() => setAir(a => a.filter(x => x !== word)), land * 1000) }
  }

  const bounce = (f: Omit<NonNullable<Flash>, 'n'>, cells: number[]) => { say(f); setShake(s => s + 1); sfx.retract(); buzz(40); react('oops'); leaveBoard(cells, 'back') }

  /** What the game does with a traced (or typed) path when the finger lifts. */
  const judge = (cells: number[]) => {
    if (done || cells.length < 2) return
    const w = spell(letters, cells)
    switch (check(board, [...found, ...bonus], cells)) {
      case 'path': return
      case 'short': return bounce({ kind: 'bad', msg: `Words have ${min} letters or more` }, cells)
      case 'long': return bounce({ kind: 'bad', msg: `Words go up to ${MAX_LEN} letters` }, cells)
      case 'word': return bounce({ kind: 'bad', msg: 'Not in the word list', word: w }, cells)
      case 'found': say({ kind: 'dup', msg: 'Found already', word: w }); setShake(s => s + 1); sfx.bump(); leaveBoard(cells, 'back'); return
      case 'bonus':
        setBonus(b => [...b, w]); setPop({ cells, k: ++k.current }); later(() => setPop(null), 450); leaveBoard(cells, 'hop', w)
        say({ kind: 'bonus', msg: 'Bonus word', word: w }); sfx.ripple(w.length); react('impressed')
        return
      case 'common': {
        const next = [...found, w]
        setFound(next)
        setPop({ cells, k: ++k.current }); later(() => setPop(null), 450)
        leaveBoard(cells, w === board.hidden ? 'fly' : 'hop', w, true)
        const st = stageOf(next.length, total)
        if (w === board.hidden) {
          setGlow(cells); later(() => setGlow(null), 1200)
          say({ kind: 'seven', msg: 'Hidden word', word: w }); sfx.seven(); react('starstruck'); if (!reduce) blast(0.6)
        } else { say({ kind: 'good', msg: w.length >= 5 ? 'Lovely long one' : 'Nice', word: w }); sfx.ripple(w.length); react(w.length >= 5 ? 'impressed' : 'correct') }
        if (st > stage) later(() => { sfx.combo(); react(st === STAGES.length - 1 ? 'party' : 'cheer') }, 280)
        if (next.length === total) finish(next)
      }
    }
  }

  const drag = useTraceDrag({
    n, path, setPath, setTip, disabled: done || paused,
    onStep: p => { if (p.length === 1) { start(); setTyped(''); setGlow(null) } sfx.pluck(p.length - 1) },
    onLift: judge,
  })

  // Keyboard: type a word and the board shows where it runs; Enter checks it, Backspace deletes, Escape clears.
  const typedPath = typed ? findPath(letters, n, typed) : null
  useEffect(() => {
    if (paused || done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest?.('button') && e.key === 'Enter') return
      const key = e.key.toLowerCase()
      if (/^[a-z]$/.test(key)) {
        e.preventDefault()
        if (typed.length >= n * n) return
        start(); sfx.pluck(typed.length); setTyped(t => t + key)
      } else if (key === 'backspace') { e.preventDefault(); setTyped(t => t.slice(0, -1)) }
      else if (key === 'escape') setTyped('')
      else if (key === 'enter' && typed) {
        e.preventDefault()
        const p = findPath(letters, n, typed)
        setTyped('')
        if (p) judge(p)
        else bounce({ kind: 'bad', msg: 'Not on the board', word: typed }, [])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const takeHint = () => {
    if (done || !wordsLeft.length) return
    markTried('trace')
    setHint(h => Math.min(3, h + 1)); react(hint >= 2 ? 'encourage' : 'aha')
  }

  if (won && celebrate) return <Reveal board={board} found={found} bonus={bonus} won={won} stage={stage} helped={helped} kicker={kicker} onNext={onNext} />

  const hot = hint >= 2 ? hotStart(board, wordsLeft) : null
  const half = hint >= 3 ? halfPath(board, wordsLeft) : null
  const shown = path.length ? path : typedPath ?? []
  const low = timed && left <= 10

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div ref={play} className="mx-auto flex max-w-sm items-center gap-2">
        <div className="-my-2 shrink-0"><Mascot {...pi} size={56} /></div>
        <Meter found={found.length} total={total} bonus={bonus.length} stage={stage} />
        {timed && (
          <div className={`num shrink-0 rounded-2xl px-3 py-2 font-display text-xl font-bold shadow-[0_4px_0_var(--color-side)] ${low ? 'bg-coral text-white' : 'bg-card'}`} aria-label={`${left} seconds left`}>
            <motion.span key={low ? left : 'calm'} initial={low && !reduce ? { scale: 1.3 } : false} animate={{ scale: 1 }} className="inline-block">
              {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
            </motion.span>
          </div>
        )}
      </div>
      <WordLine word={path.length ? spell(letters, path) : typed} centre="" shake={shake} placeholder="drag across the letters" />
      <FlashLine flash={flash} />
      <div ref={wrap} className="relative">
        <div className="mx-auto max-w-sm">
          <TraceBoard letters={letters} n={n} path={shown} tip={path.length ? tip : null} pop={pop} glow={glow}
            hot={!path.length && hot ? hot.tile : null} half={!path.length ? half?.path : null} exit={exit} hurry={low && !done}
            onDown={drag.onDown} onMove={drag.onMove} onUp={drag.onUp}
            label={`Letter grid, ${n} by ${n}: ${[...letters].join(' ').toUpperCase()}. Drag through touching letters, or type a word and press Enter.`} />
        </div>
        <p className="mt-2 text-center text-xs font-bold text-muted">Touching includes diagonals · each tile once · slide back to undo</p>

        <div ref={garden} className="mx-auto mt-3 max-w-sm"><Garden words={air.length ? found.filter(w => !air.includes(w)) : found} /></div>
        <div aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-x-clip">
          {hops.map(h => <Hopper key={h.id} hop={h} />)}
        </div>
      </div>

      <AnimatePresence>
        {!done && <motion.div ref={foot} exit={{ opacity: 0 }} className="mx-auto mt-3 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint} disabled={hint >= 3}>
            {hint === 0 ? 'Hold for a hint' : hint === 1 ? 'Hold: where to look' : hint === 2 ? 'Hold: half a word (max 2 stars)' : 'No more hints'}
          </HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!found.length} onClick={() => finish(found)}>Finish</Btn>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>
        {hint > 0 && !done && wordsLeft.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto mt-3 max-w-sm">
            <Card tone="sun" className="grid gap-1 text-sm font-bold">
              <p>Words left: {lengthsLeft(wordsLeft).map(([len, c]) => `${c} of ${len} letters`).join(', ')}.</p>
              {hot && <p>The ringed tile starts {hot.count} of them.</p>}
              {half && <p>One {half.word.length}-letter word starts along the dashed line.</p>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Strategy mode="trace">
        <p className="mt-2 font-semibold leading-relaxed text-body">Look for endings first: find -ING, -ED or -ER sitting in a row of touching tiles, then walk backwards from them. One good ending can finish a dozen words.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every word is a path that never visits a tile twice. When a word won't fit, it's usually because two of its letters don't touch, or it needs one tile twice. Short words inside long ones (PLAN in PLANET) are free extra finds.</p>
      </Strategy>
    </div>
  )
}

/** The end screen: the score, then where every word was, with any word's path shown on the board. */
function Reveal({ board, found, bonus, won, stage, helped, kicker, onNext }: {
  board: Board; found: string[]; bonus: string[]; won: { reward: Reward; stars: number; best?: { isNew: boolean; value: number } }
  stage: number; helped: boolean; kicker: string; onNext: () => void
}) {
  const total = board.common.length, all = found.length === total
  const [show, setShow] = useState<string>(() => board.common.find(w => !found.includes(w)) ?? board.hidden)
  const h = heat(board)
  const card = useOpenWord()
  const sub = won.best
    ? (won.best.isNew ? `A new best: ${found.length} words in 3 minutes` : `${found.length} words · your best is ${won.best.value}`)
    : all ? (helped ? 'Every word, with a hand from Pi' : 'You found every word!') : `You found ${found.length} of ${total} words${won.stars ? '' : '. Halfway earns a star'}.`
  return (
    <Celebrate stars={won.stars} best={!!won.best?.isNew} perfect={won.stars === 3} reward={won.reward} mood={all ? 'party' : won.stars ? 'proud' : 'encourage'} party={won.stars > 0 || !!won.best?.isNew} kicker={kicker}
      headline={STAGES[stage].name} sub={sub} onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="WORDS" tone="sun">{found.length}/{total}</PopTile>
        {won.best ? <PopTile label="BEST" tone="orange">{won.best.value}</PopTile> : <PopTile label="BONUS" tone="lilac">{bonus.length}</PopTile>}
        <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">Where the words were</h2>
        <p className="mt-1 text-sm font-semibold text-body">
          {found.includes(board.hidden) ? 'You found the hidden word, ' : 'The hidden word was '}<b className="uppercase">{board.hidden}</b>. Tap any word to see its path and what it means. Gold rings mark the tiles most words pass through.
        </p>
        <div className="mt-3 flex gap-3">
          <div className="w-[44%] shrink-0">
            <TraceBoard letters={board.letters} n={board.n} path={board.paths[show]} heat={h} small
              label={`${show.toUpperCase()} on the board`} />
            <p className="mt-1 text-center font-display text-sm font-bold uppercase tracking-widest text-violet-d">{show}</p>
          </div>
          <div className="grid max-h-64 flex-1 content-start gap-2 overflow-y-auto">
            {byEnding(board.common).map(g => (
              <div key={g.ending}>
                <div className="font-display text-sm font-bold text-violet-d">{g.ending === 'other' ? 'other' : `-${g.ending}`}</div>
                <div className="flex flex-wrap gap-1">
                  {g.words.map(w => (
                    <TapWord key={w} w={w} tone={chipTone(w)} faded={!found.includes(w)} on={show === w}
                      onTap={() => { setShow(w); card.toggle(w) }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <CardSlot word={card.open} tone={card.open ? chipTone(card.open) : 'lilac'} onClose={card.close} />
        <p className="mt-2 text-xs font-bold text-muted">Coloured words are yours. Only words of 3 to {MAX_LEN} letters count, so longer words on a big board don't score.</p>
      </Card>
    </Celebrate>
  )
}
