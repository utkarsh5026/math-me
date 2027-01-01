import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CrypticHowTo from '../components/CrypticHowTo'
import { Bubble } from '../components/PiCheatsPieces'
import { ClueTiles, Letters, Machine, runMs, runSound } from '../components/CrypticPieces'
import { WordShelf } from '../components/WordCard'
import {
  addLetter, clearBuilt, CLUES, dailyIndex, dayKeyOf, fodder, hiddenAt, hintLetter, judge, KIND_DOES, KIND_NAME, meaningOf, partIdx, practiceIndex, program,
  solve, start, starsFor, streak, tagOf, takeBack, tapStart, tapWord, xpFor, type Clue, type Phase, type Play,
} from '../lib/cryptic'
import { loadWords, type Dict, type WordLength } from '../lib/words'
import { dayKey } from '../lib/dates'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Cryptic, the "Machine" design: one hand-written cryptic clue a day. The
 * clue's words are candy tiles. Tap the meaning (it drops into MEANS), the
 * signal (it pulls the machine's lever to Mix, Hidden or Flip) and the letters
 * (LETTERS IN, loading them into the drum, the track or the belt), then run
 * the wordplay yourself: tap the letters into the boxes, or tap where the
 * hidden word starts. Right, and the machine runs the same wordplay on its
 * letters, brings them down the chute and lights MEANS. A slip makes it cough.
 * Practice plays other clues from the bank. Rules and clues: src/lib/cryptic.ts.
 */

type Kind = 'Today' | 'Practice'
const KINDS: readonly Kind[] = ['Today', 'Practice']
const KIND_KEY = 'mathme:cryptic:kind'

export default function Cryptic() {
  const [isWord, setIsWord] = useState<((w: string) => boolean) | null>(null)
  useEffect(() => {
    let live = true
    loadWords().then((d: Record<WordLength, Dict>) => { if (live) setIsWord(() => (w: string) => !!d[w.length as WordLength]?.has(w.toLowerCase())) })
    return () => { live = false }
  }, [])
  const help = useHowTo('cryptic')
  return <>
    {isWord ? <Deal isWord={isWord} onHelp={help.show} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <CrypticHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Cryptic" sub="Take a clue apart, then solve it" action={<HowToBtn onClick={onHelp} />} />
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

/** Days with today's clue solved, from the saved bests. */
const solvedDays = () => new Set(Object.keys(getData().best).filter(k => /^cryptic:\d{4}-/.test(k)).map(k => k.slice(8)))
const niceDay = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

function Deal({ isWord, onHelp }: { isWord: (w: string) => boolean; onHelp: () => void }) {
  const today = dayKey()
  const todayIdx = dailyIndex(today)
  const [kind, setKind] = useState<Kind>(() => loadPref<Kind>(KIND_KEY, 'Today', KINDS))
  const [idx, setIdx] = useState(() => (kind === 'Today' ? todayIdx : practiceIndex(todayIdx)))
  const [round, setRound] = useState(0)
  const go = (k: Kind, next?: number) => {
    savePref(KIND_KEY, k); setKind(k)
    setIdx(i => next ?? (k === 'Today' ? todayIdx : practiceIndex(todayIdx, Math.random, i)))
    setRound(r => r + 1)
  }
  const solved = solvedDays()
  const doneToday = solved.has(today)
  const run = streak(solved, today)
  const info = kind === 'Today'
    ? <span className="whitespace-nowrap">{niceDay(today)}{doneToday ? ` · solved ${'★'.repeat(getData().best[dayKeyOf(today)] ?? 0)}` : ''}{run ? ` · ${run}-day streak` : ''}</span>
    : <span className="whitespace-nowrap">Clues from other days</span>
  return (
    <Game key={round} clue={CLUES[idx]} isWord={isWord} daily={kind === 'Today'} first={kind === 'Today' && !doneToday} today={today} onHelp={onHelp}
      kicker={kind === 'Today' ? `TODAY'S CLUE · ${niceDay(today).toUpperCase()}` : 'PRACTICE CLUE'}
      onNext={() => go('Practice')}
      picker={<LevelBar levels={KINDS} level={kind} onLevel={k => go(k)} tone="pink" newLabel="Practice clue" onNew={() => { markTried('cryptic'); go('Practice') }} info={info} />} />
  )
}

type Note = { text: string; tone?: 'bad' | 'hint' } | null

const ASK: Record<'m' | 's', string> = {
  m: 'Tap the words that mean the answer. They sit at one end.',
  s: 'Now the signal: the word that says what to do.',
}
const WHY = {
  glue: 'That word is only glue between the parts.',
  'not-meaning': 'Not that one. The meaning is a plain word or two at one end.',
  'not-signal': 'Those are the letters. Which word says what to do with them?',
  'not-letters': 'Which letters does the signal work on?',
} as const

function Game({ clue, isWord, daily, first, today, kicker, onHelp, onNext, picker }: {
  clue: Clue; isWord: (w: string) => boolean; daily: boolean; first: boolean; today: string; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const [play, setPlay] = useState<Play>(start)
  const [slips, setSlipsState] = useState(0)
  const [hints, setHintsState] = useState(0)
  // Refs too, so a hint that solves the clue counts itself in the stars.
  const count = useRef({ slips: 0, hints: 0 })
  const setSlips = (f: (n: number) => number) => { count.current.slips = f(count.current.slips); setSlipsState(count.current.slips) }
  const setHints = (f: (n: number) => number) => { count.current.hints = f(count.current.hints); setHintsState(count.current.hints) }
  const [ring, setRing] = useState<number[]>([])
  const [letterRing, setLetterRing] = useState<number | null>(null)
  const [shake, setShake] = useState({ at: -1, n: 0 })
  const [boxShake, setBoxShake] = useState(0)
  const [cough, setCough] = useState(0)
  const [startShake, setStartShake] = useState({ at: -1, n: 0 })
  const [note, setNote] = useState<Note>(null)
  const [running, setRunning] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; run: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, reduce ? Math.min(ms, 300) : ms)) }
  useImmersive(started.current !== null && !celebrate)

  const meaning = meaningOf(clue)
  const f = fodder(clue)
  const buildLine = clue.kind === 'mix' ? `Mix ${f} into a word that means “${meaning}”.`
    : clue.kind === 'flip' ? `Flip ${f}: tap its letters from the last to the first.`
      : `A ${clue.answer.length}-letter word hides across the gap. Tap where it starts.`

  const slip = (text: string) => { sfx.crypticCough(); buzz(40); setCough(n => n + 1); setSlips(s => s + 1); setNote({ text, tone: 'bad' }); react('oops') }

  function finish(next: Play) {
    setPlay(solve(next)); setRing([]); setLetterRing(null); setNote(null); setRunning(true)
    runSound(clue)
    const run = runMs(clue)
    const { slips, hints } = count.current
    const stars = starsFor(slips, hints)
    const ms = performance.now() - (started.current ?? performance.now())
    if (first) setBest(dayKeyOf(today), stars)
    const reward = completeOther('cryptic', {
      correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpFor(first, stars), tag: tagOf(daily),
      stars, helped: hints > 0, par: slips === 0 && hints === 0,
    })
    setWon({ reward, stars, run: streak(solvedDays(), today) })
    // The answer lands in the boxes and the meaning light goes on, then the results.
    later(() => { sfx.solved(stars === 3); if (stars === 3) sfx.crypticBell(); buzz(); react('party'); if (!reduce) blast(0.8) }, run)
    later(() => setCelebrate(true), run + 1500)
  }

  const onWord = (i: number) => {
    started.current ??= performance.now()
    const t = tapWord(clue, play, i)
    if (t.ok === null) return
    if (!t.ok) { setShake(s => ({ at: i, n: s.n + 1 })); slip(WHY[t.why]); return }
    const k = ['m', 's', 'f'].indexOf(play.phase)
    sfx.crypticClank(k); buzz(15); react('correct'); setRing([])
    if (k === 1) later(() => sfx.crypticLever(), 700)
    setPlay(t.play)
    const nx: Phase = t.play.phase
    setNote({ text: nx === 's' ? ASK.s : nx === 'f' ? `${KIND_NAME[clue.kind]}! ${KIND_DOES[clue.kind]}. Now tap the letters it works on.` : buildLine })
  }

  const fullWord = (next: Play, word: string) => {
    const v = judge(clue, word, isWord)
    if (v === 'right') { finish(next); return }
    setPlay(next)
    later(() => {
      setPlay(p => clearBuilt(p)); setBoxShake(n => n + 1)
      slip(v === 'word' ? `${word} is a word, but does it mean “${meaning}”?` : v === 'not-flip' ? `Flip reads ${f} backwards, letter by letter.` : `${word} isn’t a word. Try another order.`)
    }, 280)
  }

  const onTile = (i: number) => {
    const r = addLetter(clue, play, i)
    if (!r) return
    sfx.plink(r.play.built.length); setLetterRing(null)
    if (r.word) fullWord(r.play, r.word); else setPlay(r.play)
  }

  const onStart = (i: number) => {
    const r = tapStart(clue, play, i)
    if (!r) return
    if (r.right) { finish(r.play); return }
    setStartShake(s => ({ at: i, n: s.n + 1 }))
    slip(r.got.length === clue.answer.length && isWord(r.got) ? `${r.got} is a word, but does it mean “${meaning}”?` : `${r.got} doesn’t mean “${meaning}”.`)
  }

  const back = () => { if (play.phase === 'build' && play.built.length) { sfx.retract(); setPlay(takeBack(play)) } }

  /** Hints: the first press on a part shows where to look (a dotted outline), the next finds it for you. Letters: one at a time. */
  const takeHint = () => {
    if (play.phase === 'done') return
    started.current ??= performance.now()
    markTried('cryptic'); setHints(h => h + 1); react('aha')
    if (play.phase === 'build') {
      if (clue.kind === 'hide') {
        if (letterRing === null) { setLetterRing(hiddenAt(clue)); setNote({ text: 'It starts at the dotted letter.', tone: 'hint' }); return }
        onStart(hiddenAt(clue)); return
      }
      const next = hintLetter(clue, play)
      if (!next) return
      sfx.plink(next.built.length)
      const word = next.built.length === clue.answer.length ? next.built.map(j => f[j]).join('') : null
      setNote({ text: 'One letter in.', tone: 'hint' })
      if (word) fullWord(next, word); else setPlay(next)
      return
    }
    const want = partIdx(clue, play.phase as 'm' | 's' | 'f')
    if (ring[0] !== want[0]) {
      setRing(want)
      setNote({
        text: play.phase === 'm' ? `The meaning is the dotted ${want.length > 1 ? 'words' : 'word'} at the ${want[0] === 0 ? 'start' : 'end'}.`
          : play.phase === 's' ? 'The dotted word is the signal: it says what to do with the letters.' : 'The dotted letters are the ones the signal works on.',
        tone: 'hint',
      })
      return
    }
    onWord(want[0])
  }

  // Keyboard: in the wordplay, type a letter to tap the first free tile with it; Backspace takes one back.
  useEffect(() => {
    if (play.phase !== 'build' || clue.kind === 'hide') return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Backspace') { e.preventDefault(); back(); return }
      if (!/^[a-z]$/i.test(e.key)) return
      const j = [...f].findIndex((ch, x) => ch === e.key.toUpperCase() && !play.built.includes(x))
      if (j >= 0) { e.preventDefault(); onTile(j) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const ask = useMemo(() => (play.phase === 'm' ? ASK.m : play.phase === 's' ? ASK.s : play.phase === 'f' ? 'Now tap the letters it works on.' : play.phase === 'build' ? buildLine : 'Solved!'), [play.phase, buildLine])

  if (won && celebrate) {
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} kicker={kicker} headline="Solved!"
        sub={slips + hints === 0 ? 'Every part found with no slips and no hints.' : `${slips} slip${slips === 1 ? '' : 's'}, ${hints} hint${hints === 1 ? '' : 's'}. Fewer next time for 3 stars.`}
        onAgain={onNext} againLabel={daily ? 'Practice a clue' : 'Next clue'}
        tiles={<>
          <PopTile label="SLIPS" tone="pink">{slips}</PopTile>
          <PopTile label="HINTS" tone="sun">{hints}</PopTile>
          {daily ? <PopTile label="STREAK" tone="orange">{won.run}</PopTile> : <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>}
        </>}>
        <Card className="text-left">
          <p className="font-display text-xl font-bold">{clue.words.join(' ')} <span className="text-muted">({clue.answer.length})</span></p>
          <p className="mt-2 font-display text-lg font-bold text-ink">{program(clue)}</p>
          <p className="font-semibold text-body">and it means “{meaning}”. Both halves agree.</p>
          <div className="mt-3"><WordShelf rows={[{ words: [clue.answer.toLowerCase()] }]} tone={() => 'mint'} note="Tap the answer to see what it means." /></div>
          {daily && <p className="mt-3 text-sm font-semibold text-muted">A new clue comes tomorrow. Practice plays clues from other days.</p>}
        </Card>
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <Mascot {...pi} size={64} />
          <Bubble>{note?.text ?? ask}</Bubble>
        </div>
        <ClueTiles clue={clue} play={play} ring={ring} shake={shake} onWord={onWord} still={reduce} />
        <Machine clue={clue} play={play} running={running} shake={boxShake} cough={cough} onBack={back} still={reduce} />
        <Letters clue={clue} play={play} onTile={onTile} onStart={onStart} ring={letterRing} shakeAt={startShake} still={reduce} />
        {(slips > 0 || hints > 0) && play.phase !== 'done' && (
          <p className="text-center text-sm font-bold text-muted">{slips} slip{slips === 1 ? '' : 's'}{hints ? ` · ${hints} hint${hints === 1 ? '' : 's'}` : ''}</p>
        )}
      </div>

      <AnimatePresence>
        {play.phase !== 'done' && <motion.div exit={{ opacity: 0 }} className="mx-auto mt-4 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint}>Hold for a hint</HoldBtn>
          {play.phase === 'build' && clue.kind !== 'hide' && <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!play.built.length} onClick={back}>Take back</Btn>}
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="cryptic">
        <p className="mt-2 font-semibold leading-relaxed text-body">A cryptic clue says the answer twice. One end is a plain meaning; the rest is a little program that builds the same word from letters in the clue. Read it as instructions, not as a sentence.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Learn the signals. Played, broken, messy or wild mean mix the letters. In, inside or some mean the answer hides across words. Back, returning or turned over mean read it backwards.</p>
      </Strategy>
    </div>
  )
}
