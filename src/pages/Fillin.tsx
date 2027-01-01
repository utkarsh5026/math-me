import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import FillinHowTo from '../components/FillinHowTo'
import {
  CardStrip, DROP_FALL, DROP_STEP, Grid, INK_S, PrintSheet, Progress, toneOf, useCellSize, type Clash, type Landed, type Print, type StripDrag,
} from '../components/FillinPieces'
import { WordShelf } from '../components/WordCard'
import {
  clashes, crossingsIn, gapsFor, generate, isSolved, levelKey, LEVELS, loadFillin, RULES, starsFor, sureMove, targetAt, unplaced, xpFor,
  type Board, type FillDict, type Level, type Placed,
} from '../lib/fillin'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Fill-in, the "heavy type" design: a crossword with no clues. Every word is a
 * strip of metal letters in the tray; pick one (or drag it) and every gap it
 * fits glows, then tap a gap to drop it in, letter by letter, a knock each. A
 * letter two words share rings. A letter that disagrees bumps heads with the
 * one already there and the strip goes back to the tray. Tap a placed word to
 * take it back into your hand. A full grid is inked and printed. The rules,
 * board maker and hints live in src/lib/fillin.ts; the pieces in
 * src/components/FillinPieces.tsx.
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
  const [print, setPrint] = useState<Print>(null)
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

  /** Every word is in: the last word lands, the roller inks the type, the press comes down once, and then the results. */
  function finish(next: Placed, letters: number) {
    setDone(true); setCard(null)
    const stars = starsFor(hints)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('fillin', {
      correct: 1, attempted: 1, durationMs: ms, score: Object.keys(next).length, xp: xpFor(level, stars), tag: levelKey(level),
      stars, helped: hints > 0, par: hints === 0,
    })
    if (reduce) {
      later(() => setPrint('press'), 200)
      later(() => { sfx.solved(stars === 3); react('party') }, 420)
      later(() => setWon({ reward, stars }), 200)
      later(() => setCelebrate(true), 900)
      return
    }
    const landed = ((letters - 1) * DROP_STEP + DROP_FALL) * 1000 + 250
    later(() => { setPrint('ink'); sfx.typeInk(INK_S) }, landed)
    later(() => { setPrint('press'); sfx.typePress() }, landed + INK_S * 1000 + 80)
    later(() => { sfx.solved(stars === 3); react('party'); blast(1) }, landed + INK_S * 1000 + 520)
    later(() => setWon({ reward, stars }), 200)
    later(() => setCelebrate(true), landed + INK_S * 1000 + 1900)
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
      // Only the letters that disagree bump heads; then the strip slides back to the tray.
      setClash({ cells: bad, n: ++n.current, letters: bad.map(i => w[slot.cells.indexOf(i)]) })
      setNote({ text: `A crossing letter disagrees with ${w.toUpperCase()} there.`, tone: 'bad' })
      later(() => sfx.typeClash(), reduce ? 0 : 210); buzz(40); react('oops')
      later(() => { setCard(c => (c === w ? null : c)); setHintGap(null); sfx.typeSlide() }, reduce ? 150 : 520)
      return
    }
    started.current ??= performance.now()
    const next = { ...placed, [id]: w }
    setPlaced(next); setCard(null); setHintGap(null); setClash(null); setNote(null); setLanded({ id, n: ++n.current })
    // A knock as each letter lands, and a ring where it meets a word already there: seven letters, seven things landing.
    const rings = new Set(crossingsIn(board, next, id))
    let rung = 0
    for (let k = 0; k < w.length; k++) {
      const at = (k * DROP_STEP + DROP_FALL) * 1000
      const ring = rings.has(k) ? rung++ : -1
      later(() => { sfx.typeKnock(k); if (ring >= 0) sfx.typeRing(ring) }, at)
    }
    const end = ((w.length - 1) * DROP_STEP + DROP_FALL) * 1000
    if (isSolved(board, next)) { finish(next, w.length); return }
    const same = board.words.filter(x => x.length === w.length)
    const used = new Set(Object.values(next))
    if (same.length > 1 && same.every(x => used.has(x))) { later(() => sfx.trio(), end + 160); react('cheer') }
    else react(w.length >= 6 ? 'impressed' : 'correct')
  }

  /** Takes the word in gap `id` back into your hand. */
  function lift(id: number) {
    const w = placed[id]
    const next = { ...placed }
    delete next[id]
    setPlaced(next); setLifts(x => x + 1); setLanded(null); sfx.typePick(); react('shrug')
    hold(w)
  }

  /** The gaps lit up for word `w`: the one a hint named, if it's the hinted word, else every gap it fits. */
  const litFor = (w: string) => new Set(w === card && hintGap !== null ? [hintGap] : gapsFor(board, placed, w))

  const tapCell = (i: number) => {
    if (done) return
    if (card) {
      // The gap through this square that the card fits; else one of its length (to show the clash); else any (to show the length).
      const target = targetAt(board, placed, card, i, glow)
      if (target) drop(card, target.id)
      return
    }
    const mine = board.slots.filter(s => s.cells.includes(i))
    const filled = mine.filter(s => placed[s.id])
    if (filled.length) lift(filled[filled.length - 1].id)
    else { sfx.tap(); setNote({ text: 'Pick a card first, then tap where it goes.' }) }
  }

  const pick = (w: string) => {
    if (done) return
    if (card === w) { sfx.typeSlide(); hold(null) } else { sfx.typePick(); hold(w) }
  }

  /** Dragging a strip onto the grid, on top of tapping: it lies down a gap that runs down, and drops like a tap where it's let go. */
  const drag: StripDrag = {
    start: w => { if (done) return; if (card !== w) { sfx.typePick(); hold(w) } },
    lie: (w, i) => (i === null ? 'a' : targetAt(board, placed, w, i, litFor(w))?.dir ?? 'a'),
    turn: () => sfx.typeTurn(),
    drop: (w, i) => {
      if (done) return
      const target = i === null ? undefined : targetAt(board, placed, w, i, litFor(w))
      if (target) drop(w, target.id)
      else { sfx.typeSlide(); hold(null) }
    },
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
          <h2 className="font-display text-xl font-bold">The print</h2>
          <div className="mt-3 overflow-x-auto py-2" role="img" aria-label="The finished grid, printed">
            <PrintSheet board={board} placed={placed} size={Math.max(18, Math.min(30, Math.floor((Math.min(window.innerWidth, 576) - 110 - (board.w - 1) * 3) / board.w)))} />
          </div>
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
        <div className="overflow-x-auto py-2">
          <Grid board={board} placed={placed} glow={glow} clash={clash} landed={landed} size={size} still={!!reduce} onCell={tapCell} print={print} />
        </div>
        <p aria-live="polite" className={`min-h-10 text-center text-sm font-bold ${note?.tone === 'bad' ? 'text-bad' : note?.tone === 'hint' ? 'text-sun-d' : 'text-muted'}`}>{line}</p>
        <CardStrip words={left} card={card} onPick={pick} drag={done ? undefined : drag} />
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
