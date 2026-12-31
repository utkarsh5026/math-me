import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import FillinHowTo from '../components/FillinHowTo'
import { CardStrip, Grid, Progress, toneOf, useCellSize, type Clash, type Landed } from '../components/FillinPieces'
import { WordShelf } from '../components/WordCard'
import {
  clashes, gapsFor, generate, isSolved, levelKey, LEVELS, loadFillin, RULES, starsFor, sureMove, unplaced, xpFor,
  type Board, type FillDict, type Level, type Placed,
} from '../lib/fillin'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Fill-in, the "Cards" design: a crossword with no clues. Every word is dealt
 * as a candy card; pick one and every gap it fits glows, then tap a gap to drop
 * it in. A word that disagrees with a crossing letter bounces back. Tap a
 * placed word to take it back into your hand. The rules, board maker and hints
 * live in src/lib/fillin.ts.
 */

const LEVEL_KEY = 'mathme:fillin:level'

export default function Fillin() {
  const [dict, setDict] = useState<FillDict | null>(null)
  useEffect(() => { let live = true; loadFillin().then(d => { if (live) setDict(d) }); return () => { live = false } }, [])
  const help = useHowTo('fillin')
  return <>
    {dict ? <Deal dict={dict} onHelp={help.show} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <FillinHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Fill-in" sub="Every word has one home" action={<HowToBtn onClick={onHelp} />} />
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

function Deal({ dict, onHelp }: { dict: FillDict; onHelp: () => void }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, board: generate(dict, l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(dict, l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run
  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · GRID ${n}`} onHelp={onHelp}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New grid" tone="sky" onNew={() => { markTried('fillin'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{RULES[level].words} words a grid</span>} />} />
  )
}

type Note = { text: string; tone?: 'bad' | 'hint' } | null

function Game({ board, level, kicker, onHelp, onNext, picker }: {
  board: Board; level: Level; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const size = useCellSize(board.w, board.h)
  const [placed, setPlaced] = useState<Placed>({})
  const [card, setCard] = useState<string | null>(null)
  const [clash, setClash] = useState<Clash>(null)
  const [landed, setLanded] = useState<Landed>(null)
  const [note, setNote] = useState<Note>(null)
  const [hintGap, setHintGap] = useState<number | null>(null)
  const [hints, setHints] = useState(0)
  const [lifts, setLifts] = useState(0)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const n = useRef(0)
  // On a phone the title and level picker push the cards off the screen, so a grid that doesn't fit opens scrolled to the play area.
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
  useImmersive(Object.keys(placed).length > 0 && !celebrate)

  const total = board.slots.length
  const got = Object.keys(placed).length
  const left = unplaced(board, placed)
  // A hint names one gap for the card it hands you; otherwise every gap the held card fits glows.
  const glow = new Set(card ? (hintGap !== null ? [hintGap] : gapsFor(board, placed, card)) : [])

  const hold = (w: string | null) => { setCard(w); setHintGap(null); setClash(null); setNote(null) }

  function finish(next: Placed) {
    setDone(true); setCard(null)
    const stars = starsFor(hints)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('fillin', {
      correct: 1, attempted: 1, durationMs: ms, score: Object.keys(next).length, xp: xpFor(level, stars), tag: levelKey(level),
      stars, helped: hints > 0, par: hints === 0,
    })
    later(() => { sfx.solved(stars === 3); react('party'); if (!reduce) blast(1) }, 420)
    later(() => setWon({ reward, stars }), 200)
    later(() => setCelebrate(true), reduce ? 600 : 1600)
  }

  /** Drops the held card into gap `id`, or bounces it back with the squares that disagree. */
  function drop(w: string, id: number) {
    const slot = board.slots[id]
    if (w.length !== slot.cells.length) {
      setClash({ cells: slot.cells, n: ++n.current }); setNote({ text: `That gap has ${slot.cells.length} letters, ${w.toUpperCase()} has ${w.length}.`, tone: 'bad' })
      sfx.bump(); buzz(30); react('shrug'); return
    }
    const bad = clashes(board, placed, w, id)
    if (bad.length) {
      setClash({ cells: bad, n: ++n.current }); setNote({ text: `A crossing letter disagrees with ${w.toUpperCase()} there.`, tone: 'bad' })
      sfx.bump(); buzz(40); react('oops'); return
    }
    started.current ??= performance.now()
    const next = { ...placed, [id]: w }
    setPlaced(next); setCard(null); setHintGap(null); setClash(null); setNote(null); setLanded({ id, n: ++n.current })
    for (let i = 0; i < w.length; i++) later(() => sfx.pluck(i), i * 45)
    later(() => sfx.snap(), w.length * 45 + 20)
    if (isSolved(board, next)) { finish(next); return }
    const same = board.words.filter(x => x.length === w.length)
    const used = new Set(Object.values(next))
    if (same.length > 1 && same.every(x => used.has(x))) { later(() => sfx.trio(), w.length * 45 + 120); react('cheer') }
    else react(w.length >= 6 ? 'impressed' : 'correct')
  }

  /** Takes the word in gap `id` back into your hand. */
  function lift(id: number) {
    const w = placed[id]
    const next = { ...placed }
    delete next[id]
    setPlaced(next); setLifts(x => x + 1); setLanded(null); sfx.retract(); react('shrug')
    hold(w)
  }

  const tapCell = (i: number) => {
    if (done) return
    const mine = board.slots.filter(s => s.cells.includes(i))
    if (card) {
      // The gap through this square that the card fits; else one of its length (to show the clash); else any (to show the length).
      const target = mine.find(s => glow.has(s.id)) ?? mine.find(s => !placed[s.id] && s.cells.length === card.length) ?? mine.find(s => s.cells.length === card.length) ?? mine[0]
      drop(card, target.id)
      return
    }
    const filled = mine.filter(s => placed[s.id])
    if (filled.length) lift(filled[filled.length - 1].id)
    else { sfx.tap(); setNote({ text: 'Pick a card first, then tap where it goes.' }) }
  }

  const pick = (w: string) => {
    if (done) return
    sfx.tap()
    hold(card === w ? null : w)
  }

  const takeHint = () => {
    if (done) return
    markTried('fillin')
    setHints(h => h + 1)
    const m = sureMove(board, placed)
    if (!m) {
      hold(null); setNote({ text: 'A word on the grid is in the wrong gap, so nothing is certain yet. Tap one to take it back.', tone: 'hint' }); react('shrug'); return
    }
    setCard(m.word); setHintGap(m.id); setClash(null)
    setNote({ text: m.why === 'gap' ? `Only ${m.word.toUpperCase()} fits the gap that glows.` : `${m.word.toUpperCase()} fits only one gap: the one that glows.`, tone: 'hint' })
    react('aha')
  }

  const clear = () => {
    if (done || !got) return
    sfx.slide(3); setPlaced({}); setLanded(null); hold(null); react('shrug')
  }

  // Keyboard: Escape puts the held card down. Cards and squares are buttons, so Tab and Enter play the rest.
  useEffect(() => {
    if (done) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && card) { e.preventDefault(); hold(null) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} kicker={kicker}
        headline="Every word in"
        sub={hints === 0 ? 'Solved by reasoning alone. No hints!' : `${hints} hint${hints > 1 ? 's' : ''}. Try the next one with fewer.`}
        onAgain={onNext} againLabel="Next grid"
        tiles={<>
          <PopTile label="WORDS" tone="sky">{total}</PopTile>
          <PopTile label="HINTS" tone="lilac">{hints}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">The grid</h2>
          <div className="mt-3 overflow-x-auto"><Grid board={board} placed={placed} glow={new Set()} clash={null} landed={null} size={Math.max(18, Math.min(30, Math.floor((Math.min(window.innerWidth, 576) - 100 - (board.w - 1) * 3) / board.w)))} still label="The finished grid" /></div>
          <div className="mt-3"><WordShelf rows={[{ words: board.words }]} tone={w => toneOf(w.length)} /></div>
          <p className="mt-3 text-sm font-semibold text-body">
            Where to start next time: a length only one word has gives that word one home. Then every word you place hands its crossings a letter, and a letter is often enough to choose between two words of the same length.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const line = note?.text ?? (card ? (glow.size ? `${card.toUpperCase()} fits ${glow.size === 1 ? 'one gap' : `${glow.size} gaps`}. Tap one.` : `${card.toUpperCase()} fits nowhere yet. Take a word out?`)
    : done ? 'Every word is in!' : got ? 'Pick a card. Tap a placed word to take it back.' : 'Pick a card, then tap a gap that glows.')

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div ref={play} className="grid gap-2">
        <Progress got={got} total={total} pi={pi} extra={lifts > 0 ? `${lifts} moved` : undefined} />
        <div className="overflow-x-auto py-1">
          <Grid board={board} placed={placed} glow={glow} clash={clash} landed={landed} size={size} still={!!reduce} onCell={tapCell} />
        </div>
        <p aria-live="polite" className={`min-h-10 text-center text-sm font-bold ${note?.tone === 'bad' ? 'text-bad' : note?.tone === 'hint' ? 'text-sun-d' : 'text-muted'}`}>{line}</p>
        <CardStrip words={left} card={card} onPick={pick} />
      </div>

      <AnimatePresence>
        {!done && <motion.div ref={foot} exit={{ opacity: 0 }} className="mx-auto mt-2 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint}>{hints === 0 ? 'Hold for a hint' : `Hold for hint ${hints + 1}`}</HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!got} onClick={clear}>Clear</Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="fillin">
        <p className="mt-2 font-semibold leading-relaxed text-body">Count the cards of each length. A length only one word has is a free start: that word has exactly one home.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every word you place gives its crossing gaps a letter. Pick up a card and see where it glows: if it fits only one gap, it goes there. If a gap fits only one card, that card goes there. Every grid can be solved this way, with no guessing.</p>
      </Strategy>
    </div>
  )
}
