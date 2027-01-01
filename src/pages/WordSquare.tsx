import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import WordSquareHowTo from '../components/WordSquareHowTo'
import { WordShelf } from '../components/WordCard'
import { flashOf, FREEZE_MS, isDouble, Progress, readoutMs, SquareGrid, statesOf, TileTray, useSquareSize, waveOf, waveStarts, type Flash, type Wave } from '../components/WordSquarePieces'
import { DIAGONAL_FOLD_MS, DIAGONAL_FOLD_TOTAL, diagonalFoldDeg } from '../lib/foldPaper'
import {
  cellsOf, generate, gridOf, inTray, isSolved, levelKey, LEVELS, lineKey, linesOf, loadWordSquare, placeSure, RULES, starsFor, sureTile, tightest,
  wordsFitting, xpFor, type Board, type Level, type Line, type Placed, type SqDict, type SqDicts,
} from '../lib/wordsquare'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Word square, the "Tray" design: fill a small grid so every row and every
 * column is a word. Some letters are given; the rest wait as candy tiles in a
 * tray. Tap a tile, then a square. A line that spells a word turns mint; a full
 * line that isn't a word wobbles. Drop another tile on a square to swap, or tap
 * a placed tile to take it back. The rules, board maker and hints live in
 * src/lib/wordsquare.ts.
 */

const LEVEL_KEY = 'mathme:wordsquare:level'
const FLY = 'wsq'

export default function WordSquare() {
  const [dicts, setDicts] = useState<SqDicts | null>(null)
  useEffect(() => { let live = true; loadWordSquare().then(d => { if (live) setDicts(d) }); return () => { live = false } }, [])
  const help = useHowTo('wordsquare')
  return <>
    {dicts ? <Deal dicts={dicts} onHelp={help.show} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <WordSquareHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Word square" sub="Every row and column a word" action={<HowToBtn onClick={onHelp} />} />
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

const INFO: Record<Level, string> = { easy: '3×3, 3 letters given', medium: '4×4, 6 letters given', hard: '5×5, same words both ways' }

function Deal({ dicts, onHelp }: { dicts: SqDicts; onHelp: () => void }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, board: generate(dicts, l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(dicts, l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run
  return (
    <Game key={round} dict={dicts[board.n]} board={board} level={level} kicker={`${level.toUpperCase()} · SQUARE ${n}`} onHelp={onHelp}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New square" tone="lime" onNew={() => { markTried('wordsquare'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
  )
}

type Note = { text: string; tone?: 'bad' | 'hint' } | null

const nameOf = (l: Line) => `${l.kind === 'row' ? 'row' : 'column'} ${l.i + 1}`
/** The letters on a line, for messages. */
const wordOn = (b: Board, placed: Placed, l: Line) => { const g = gridOf(b, placed); return cellsOf(l, b.n).map(i => g[i] ?? '?').join('').toUpperCase() }

function Game({ dict, board, level, kicker, onHelp, onNext, picker }: {
  dict: SqDict; board: Board; level: Level; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const n = board.n
  const size = useSquareSize(n)
  const [placed, setPlaced] = useState<Placed>({})
  const [sel, setSel] = useState<number | null>(null)
  const [flash, setFlash] = useState<Flash>({})
  const [note, setNote] = useState<Note>(null)
  const [hints, setHints] = useState(0)
  const [wave, setWave] = useState<Wave | null>(null)
  const [readout, setReadout] = useState(0)
  const [fold, setFold] = useState(0)
  const [show, setShow] = useState(false)
  const waves = useRef(0)
  const frame = useRef(0)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const flashes = useRef(0)
  const play = useRef<HTMLDivElement>(null)
  const foot = useRef<HTMLDivElement>(null)
  // On a phone the title and level picker push the tray off the screen, so a board that doesn't fit opens scrolled to the play area.
  useEffect(() => {
    if (!foot.current || !play.current) return
    const over = foot.current.getBoundingClientRect().bottom - window.innerHeight + 16
    if (over > 0) window.scrollBy(0, Math.min(over, play.current.getBoundingClientRect().top - 12))
  }, [])
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); cancelAnimationFrame(frame.current) }, [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(Object.keys(placed).length > 0 && !celebrate)

  const states = useMemo(() => statesOf(dict, board, placed), [dict, board, placed])
  const got = Object.values(states).filter(s => s === 'good').length
  const total = 2 * n
  // Hint 1 shows how many words still fit every line; hint 2 lights the tightest line.
  const counts = useMemo(() => (hints >= 1 && !done ? Object.fromEntries(linesOf(n).map(l => [lineKey(l), wordsFitting(dict, board, placed, l).length])) : null), [hints, done, dict, board, placed, n])
  const hot = useMemo(() => (hints >= 2 && !done ? tightest(dict, board, placed)?.line ?? null : null), [hints, done, dict, board, placed])

  function finish(next: Placed, double: boolean) {
    setDone(true); setSel(null)
    const stars = starsFor(hints)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('wordsquare', {
      correct: 1, attempted: 1, durationMs: ms, score: Object.keys(next).length, xp: xpFor(level, stars), tag: levelKey(level),
      stars, helped: hints > 0, par: hints === 0,
    })
    setWon({ reward, stars })
    if (reduce) { later(() => { sfx.squareWin(n); react('party') }, 250); later(() => setCelebrate(true), 700); return }
    // The last tile's own answer plays first (a double holds still before its two waves), then the square shows why it works.
    const lead = double ? FREEZE_MS + 420 : 380
    setShow(true)
    if (RULES[level].same) {
      // Hard: the same words read both ways, so the square folds along its diagonal and every letter meets its twin.
      later(() => {
        sfx.foldPeel()
        const t0 = performance.now()
        const tick = () => {
          const t = performance.now() - t0
          setFold(diagonalFoldDeg(t))
          if (t < DIAGONAL_FOLD_TOTAL) frame.current = requestAnimationFrame(tick)
        }
        frame.current = requestAnimationFrame(tick)
      }, lead)
      later(() => { sfx.squareMeet(); buzz(25); react('party') }, lead + DIAGONAL_FOLD_MS.down)
      later(() => { sfx.squareWin(n); blast(1) }, lead + DIAGONAL_FOLD_TOTAL)
      later(() => { setShow(false); setCelebrate(true) }, lead + DIAGONAL_FOLD_TOTAL + 1100)
      return
    }
    // Easy and Medium: the rows read themselves out left to right, then the columns top to bottom, one note a line.
    later(() => { setReadout(r => r + 1); sfx.squareWin(n); react('party') }, lead)
    later(() => { setReadout(0); blast(1) }, lead + readoutMs(n) + 60)
    later(() => { setShow(false); setCelebrate(true) }, lead + readoutMs(n) + 1300)
  }

  /** A tap (or a key) anywhere during the end show skips it. */
  const skip = useRef(() => {})
  skip.current = () => {
    timers.current.forEach(clearTimeout); timers.current = []
    cancelAnimationFrame(frame.current)
    setFold(0); setReadout(0); setShow(false); setCelebrate(true)
  }
  useEffect(() => {
    if (!show) return
    const go = (e: Event) => { if (e instanceof KeyboardEvent && e.repeat) return; skip.current() }
    window.addEventListener('pointerdown', go); window.addEventListener('keydown', go)
    return () => { window.removeEventListener('pointerdown', go); window.removeEventListener('keydown', go) }
  }, [show])

  /** Lays out `next` (a tile just landed on `cell`; any tile it replaced went back), then reacts to the lines it finished. */
  function put(next: Record<number, number>, cell: number, why?: Note) {
    started.current ??= performance.now()
    const before = states
    const after = statesOf(dict, board, next)
    const lit = linesOf(n).flatMap(l => {
      const k = lineKey(l)
      return after[k] !== before[k] && after[k] !== 'open' ? [{ line: l, kind: after[k] as 'good' | 'bad' }] : []
    })
    setPlaced(next); setSel(null)
    const fill = Array.from({ length: n }, (_, c) => Math.floor(cell / n) * n + c).filter(i => board.given[i] || next[i] !== undefined).length
    sfx.squarePlink(fill)
    // Both of the square's lines answer: the row, then the column. Only a line that went wrong wobbles through the flash.
    const w = waveOf(++waves.current, cell, n, before, after)
    const at = waveStarts(w, n)
    const double = isDouble(w)
    setWave(w)
    // A line through the tile that is full and still not a word wobbles again, even if it was already crooked.
    const bads = linesOf(n).filter(l => cellsOf(l, n).includes(cell) && after[lineKey(l)] === 'bad').map(line => ({ line, kind: 'bad' as const }))
    if (bads.length) setFlash(f => flashOf({ ...f }, n, bads, ++flashes.current))
    const words = Object.values(after).filter(s => s === 'good').length
    if (double) { later(() => { sfx.squareDouble(words); buzz([15, 30, 25]) }, at.row) }
    else {
      if (w.row === 'word') later(() => sfx.squareWord(words), at.row + 60)
      if (w.col === 'word') later(() => sfx.squareWord(words), at.col + 60)
    }
    if (isSolved(dict, board, next)) { setNote(null); finish(next, double); return }
    const bad = bads[0]
    const good = lit.filter(x => x.kind === 'good')
    if (bad) {
      later(() => sfx.squareBonk(), 90); buzz(40); react('oops')
      setNote(why ?? { text: `${wordOn(board, next, bad.line)} isn’t a word. Drop another tile on a square to swap.`, tone: 'bad' })
    } else if (good.length) {
      react(good.length > 1 ? 'cheer' : 'correct')
      setNote(why ?? { text: good.length > 1 ? `${wordOn(board, next, good[0].line)} and ${wordOn(board, next, good[1].line)}, both ways with one tile!` : `${wordOn(board, next, good[0].line)} is a word.` })
    } else setNote(why ?? null)
  }

  const tapCell = (i: number) => {
    if (done) return
    if (board.given[i]) { sfx.tap(); setNote({ text: 'That letter is given. It stays put.' }); return }
    if (sel !== null) { put({ ...placed, [i]: sel }, i); return }
    const t = placed[i]
    if (t === undefined) { sfx.tap(); setNote({ text: 'Pick a tile from the tray first, then tap a square.' }); return }
    // Taking a tile back keeps it picked up, so the next tap can put it somewhere else.
    const next = { ...placed }
    delete next[i]
    setPlaced(next); setSel(t); setNote(null); sfx.retract(); react('shrug')
  }

  const pick = (t: number) => {
    if (done) return
    sfx.tap(); setNote(null)
    setSel(s => (s === t ? null : t))
  }

  const takeHint = () => {
    if (done) return
    markTried('wordsquare')
    const h = hints + 1
    setHints(h); setSel(null)
    if (h === 1) { setNote({ text: 'Each bubble counts the words that still fit that line, using the tiles left.', tone: 'hint' }); react('aha'); return }
    const tight = tightest(dict, board, placed)
    if (h === 2 && tight) {
      setNote({ text: tight.count === 0 ? `No word fits ${nameOf(tight.line)} any more. Take a tile back from it.` : `Start with ${nameOf(tight.line)}: ${tight.count === 1 ? 'only one word fits' : `only ${tight.count} words fit`}.`, tone: 'hint' })
      react('aha'); return
    }
    const s = sureTile(dict, board, placed)!
    put(placeSure(board, placed, s.cell, s.letter), s.cell, { text: `That ${s.letter.toUpperCase()} is certain: it’s the only letter that fits there.`, tone: 'hint' })
  }

  const clear = () => {
    if (done || !Object.keys(placed).length) return
    sfx.slide(3); setPlaced({}); setSel(null); setNote(null); setFlash({}); setWave(null); react('shrug')
  }

  // Keyboard: typing a letter picks up a tray tile with it, Escape puts it down. Tiles and squares are buttons, so Tab and Enter play the rest.
  useEffect(() => {
    if (done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Escape' && sel !== null) { e.preventDefault(); setSel(null); return }
      if (/^[a-z]$/i.test(e.key)) {
        const free = inTray(board, placed).filter(t => board.tray[t] === e.key.toLowerCase())
        if (!free.length) return
        e.preventDefault(); sfx.tap(); setNote(null)
        setSel(free[(free.indexOf(sel ?? -1) + 1) % free.length])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const cols = Array.from({ length: n }, (_, c) => board.rows.map(r => r[c]).join(''))
    return (
      <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} kicker={kicker}
        headline="Every line a word"
        sub={hints === 0 ? 'Solved by reasoning alone. No hints!' : `${hints} hint${hints > 1 ? 's' : ''}. Try the next one with fewer.`}
        onAgain={onNext} againLabel="Next square"
        tiles={<>
          <PopTile label="WORDS" tone="mint">{RULES[level].same ? n : total}</PopTile>
          <PopTile label="HINTS" tone="lilac">{hints}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">The square</h2>
          <div className="mt-3 flex flex-wrap items-start gap-5">
            <SquareGrid board={board} states={states} placed={placed} size={n === 5 ? 34 : 40} still label="The finished square" />
          </div>
          <div className="mt-3"><WordShelf rows={RULES[level].same ? [{ words: board.rows }] : [{ label: 'Across', words: board.rows }, { label: 'Down', words: cols }]} labelWidth="w-14" tone={() => 'mint'} /></div>
          <p className="mt-3 text-sm font-semibold text-body">
            Where to start next time: the line with the fewest words that fit. A square where its row and its column agree on only one letter is certain.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const line = note?.text ?? (sel !== null ? `Now tap a square for ${board.tray[sel].toUpperCase()}.`
    : done ? (show ? 'Every row and column is a word! Tap to skip.' : 'Every row and column is a word!') : Object.keys(placed).length ? 'Pick a tile. Tap a placed tile to take it back.' : 'Pick a tile, then tap a square.')

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div ref={play} className="grid gap-3">
        <Progress got={got} total={total} pi={pi} extra={hints > 0 ? `${hints} hint${hints > 1 ? 's' : ''}` : undefined} />
        <div className="overflow-x-auto py-1">
          <SquareGrid board={board} states={states} placed={placed} size={size} still={!!reduce} held={sel !== null} flash={flash}
            wave={wave} readout={readout} fold={fold} hot={hot} counts={counts} onCell={tapCell} fly={FLY} />
        </div>
        <p aria-live="polite" className={`min-h-10 text-center text-sm font-bold ${note?.tone === 'bad' ? 'text-bad' : note?.tone === 'hint' ? 'text-sun-d' : 'text-muted'}`}>{line}</p>
        <TileTray board={board} placed={placed} sel={sel} size={Math.min(48, size - 6)} onPick={pick} fly={FLY} still={!!reduce}
          empty={!done && <span className="font-semibold text-muted">Tray empty. Tap a tile on the grid to take it back.</span>} />
      </div>

      <AnimatePresence>
        {!done && <motion.div ref={foot} exit={{ opacity: 0 }} className="mx-auto mt-3 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint}>{hints === 0 ? 'Hold for a hint' : `Hold for hint ${hints + 1}`}</HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!Object.keys(placed).length} onClick={clear}>Clear</Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="wordsquare">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every tile is used exactly once, so the tray tells you which letters are left. Look for the line with the fewest words that fit what is already on it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A square sits in one row and one column. If only one letter fits both, it is certain. Place it, and its row and column get tighter. Every square can be solved this way, with no guessing.</p>
      </Strategy>
    </div>
  )
}
