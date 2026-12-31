import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import CipherHowTo from '../components/CipherHowTo'
import { Bubble } from '../components/PiCheatsPieces'
import { FreqChart, Keyboard, SayingTiles, tileSize, TopicTag } from '../components/CipherPieces'
import {
  clearLetter, freeLetter, generate, isFull, isSolved, levelKey, LEVELS, loadCipher, lookWord, nextOpen, place, RULES, sentence, startGuess, starsFor, xpFor,
  type Board, type Guess, type Level,
} from '../lib/cipher'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { WordShelf } from '../components/WordCard'
import { wordsIn } from '../lib/defs'

/**
 * Cipher, the "Tiles" design: a short saying where every letter was swapped
 * for another, laid out as lilac candy tiles. Tap a tile, then type or tap the
 * real letter: every copy of it flips over at once. A few letters are given
 * (mint) and can't change. A full board that doesn't read right shakes; the
 * right one bounces mint and shows what the saying means. Hints, held: the
 * letter counts, then the word to start with, then one letter. The rules,
 * sayings and the exact solver live in src/lib/cipher.ts.
 */

const LEVEL_KEY = 'mathme:cipher:level'

export default function Cipher() {
  const [dict, setDict] = useState<Map<string, string[]> | null>(null)
  useEffect(() => { let live = true; loadCipher().then(d => { if (live) setDict(d) }); return () => { live = false } }, [])
  const help = useHowTo('cipher')
  return <>
    {dict ? <Deal dict={dict} onHelp={help.show} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <CipherHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Cipher" sub="Crack the swapped-letter saying" action={<HowToBtn onClick={onHelp} />} />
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

const INFO: Record<Level, string> = { easy: '3 letters given, with a topic', medium: '2 letters given, with a topic', hard: '1 letter given, no topic' }

function Deal({ dict, onHelp }: { dict: Map<string, string[]>; onHelp: () => void }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run
  return (
    <Game key={round} dict={dict} board={board} level={level} kicker={`${level.toUpperCase()} · SAYING ${n}`} onHelp={onHelp}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New saying" tone="lilac" onNew={() => { markTried('cipher'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{INFO[level]}</span>} />} />
  )
}

type Note = { text: string; tone?: 'bad' | 'hint' } | null

function Game({ dict, board, level, kicker, onHelp, onNext, picker }: {
  dict: Map<string, string[]>; board: Board; level: Level; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const [guess, setGuess] = useState<Guess>(() => startGuess(board))
  const [locked, setLocked] = useState<string[]>(board.given)
  const [sel, setSel] = useState<string | null>(() => nextOpen(board, startGuess(board), null))
  const [stamp, setStamp] = useState<{ c: string | null; n: number }>({ c: null, n: 0 })
  const [shake, setShake] = useState(0)
  const [note, setNote] = useState<Note>(null)
  const [hints, setHints] = useState(0)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  const size = useMemo(() => tileSize(board), [board])
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(stamp.n > 0 && !celebrate)

  const named = board.order.filter(c => guess[c]).length
  const glow = useMemo(() => (hints >= 2 && !done ? lookWord(board, guess, locked, dict)?.word ?? null : null), [hints, done, board, guess, locked, dict])

  function finish(next: Guess) {
    setDone(true); setSel(null)
    const stars = starsFor(hints)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('cipher', {
      correct: 1, attempted: 1, durationMs: ms, score: Object.keys(next).length, xp: xpFor(level, stars), tag: levelKey(level),
      stars, helped: hints > 0, par: hints === 0,
    })
    setWon({ reward, stars })
    later(() => { sfx.cipherUnlock(); buzz(); react('party'); if (!reduce) blast(1) }, 300)
    later(() => setCelebrate(true), reduce ? 900 : 2200)
  }

  /** Lays out `next` after the letter for `c` was written, and reacts: the copies flip, a full board is checked. */
  function apply(next: Guess, c: string, why?: Note) {
    started.current ??= performance.now()
    setGuess(next)
    setStamp(s => ({ c, n: s.n + 1 }))
    sfx.cipherStamp()
    if (!reduce) {
      const copies = Math.min([...board.code].filter(x => x === c).length, 6)
      for (let k = 0; k < copies; k++) later(() => sfx.cipherFlip(k), 60 + k * 45)
    }
    if (isSolved(board, next)) { setNote(null); finish(next); return }
    if (isFull(board, next)) {
      setShake(s => s + 1); later(() => sfx.wrong(), 120); buzz(40); react('oops')
      setNote({ text: 'Every letter is in, but it doesn’t read right yet. Change a letter.', tone: 'bad' })
      setSel(c)
      return
    }
    setNote(why ?? null)
    setSel(nextOpen(board, next, c))
  }

  const write = (p: string) => {
    if (done) return
    if (!sel) { sfx.tap(); setNote({ text: 'Tap a letter in the saying first.' }); return }
    if (locked.includes(sel)) { sfx.tap(); setNote({ text: 'That letter is given. It stays put.' }); return }
    const next = place(guess, sel, p, locked)
    if (next === guess) { sfx.tap(); setNote({ text: `${p} is already a given letter, so it can’t stand for ${sel} too.` }); return }
    apply(next, sel)
  }

  const takeBack = () => {
    if (done || !sel) return
    const next = clearLetter(guess, sel, locked)
    if (next === guess) return
    setGuess(next); sfx.retract(); setNote(null)
  }

  const pick = (c: string) => {
    if (done) return
    sfx.tap(); setSel(c)
    setNote(locked.includes(c) ? { text: 'That letter is given. It stays put.' } : null)
  }

  const takeHint = () => {
    if (done) return
    markTried('cipher')
    const h = hints + 1
    setHints(h)
    if (h === 1) { setNote({ text: 'Count the letters. In English, E, T and A are the most common.', tone: 'hint' }); react('aha'); return }
    if (h === 2) {
      const w = lookWord(board, guess, locked, dict)
      if (w) {
        const word = board.code.split(' ')[w.word]
        setNote({ text: word.length === 1 ? 'Start with the ringed word: a one-letter word is A or I.' : `Start with the ringed word: only ${w.fits} everyday word${w.fits === 1 ? ' fits' : 's fit'} it.`, tone: 'hint' })
        react('aha'); return
      }
    }
    const c = freeLetter(board, guess, locked)
    if (!c) return
    const p = board.truth[c]
    const next = place(guess, c, p, locked)
    setLocked(l => [...l, c])
    setSel(c)
    apply(next, c, { text: `${c} is ${p}. It’s locked in now.`, tone: 'hint' })
  }

  const clearAll = () => {
    if (done) return
    const next = startGuess(board)
    for (const c of locked) next[c] = board.truth[c]
    setGuess(next); setSel(nextOpen(board, next, null)); setNote(null); sfx.slide(3); react('shrug')
  }

  // Keyboard: letters write, Backspace takes back, arrows move between code letters, Escape puts the pick down.
  useEffect(() => {
    if (done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[a-z]$/i.test(e.key)) { e.preventDefault(); write(e.key.toUpperCase()); return }
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); takeBack(); return }
      if (e.key === 'Escape') { setSel(null); return }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        const i = sel ? board.order.indexOf(sel) : -1, d = e.key === 'ArrowRight' ? 1 : -1, len = board.order.length
        pick(board.order[(i + d + len) % len])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    return (
      <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} kicker={kicker}
        headline="Cracked it!"
        sub={hints === 0 ? 'Every letter by reasoning alone. No hints!' : `${hints} hint${hints > 1 ? 's' : ''}. Try the next one with fewer.`}
        onAgain={onNext} againLabel="Next saying"
        tiles={<>
          <PopTile label="LETTERS" tone="lilac">{board.order.length}</PopTile>
          <PopTile label="HINTS" tone="sun">{hints}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">“{sentence(board.saying.text)}”</h2>
          <p className="mt-2 font-semibold text-body"><span className="font-extrabold">What it means: </span>{board.saying.meaning}</p>
          <div className="mt-3"><WordShelf rows={[{ words: wordsIn(board.saying.text) }]} tone={() => 'lilac'} note="Tap any word of the saying to see what it means." /></div>
          <p className="mt-3 text-sm font-semibold text-muted">
            Where to start next time: one-letter words (A or I), a three-letter word that comes up twice (often THE), and the letter used most (often E).
          </p>
        </Card>
      </Celebrate>
    )
  }

  const line = note?.text ?? (done ? 'You cracked it!' : sel ? `Now type the real letter for ${sel}.` : 'Tap a letter in the saying.')

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div className="grid gap-3">
        <div className="flex items-center gap-3">
          <Mascot {...pi} size={64} />
          <Bubble>{line}</Bubble>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          {RULES[level].topic && <TopicTag topic={board.saying.topic} still={!!reduce} />}
          <span className="text-sm font-bold text-muted">{named} of {board.order.length} letters{hints > 0 ? ` · ${hints} hint${hints > 1 ? 's' : ''}` : ''}</span>
        </div>
        <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
          <SayingTiles board={board} guess={guess} locked={locked} sel={sel} solved={done} glow={glow} stamp={stamp.c} size={size}
            still={!!reduce} shake={shake} onTile={pick} />
        </div>
        {hints >= 1 && !done && <FreqChart board={board} sel={sel} onPick={pick} />}
        <Keyboard guess={guess} onKey={write} onClear={takeBack} disabled={done} />
      </div>

      <AnimatePresence>
        {!done && <motion.div exit={{ opacity: 0 }} className="mx-auto mt-4 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint}>{hints === 0 ? 'Hold for a hint' : `Hold for hint ${Math.min(hints + 1, 3)}`}</HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={named === locked.length} onClick={clearAll}>Clear</Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="cipher">
        <p className="mt-2 font-semibold leading-relaxed text-body">A letter always swaps to the same letter, so patterns survive: a one-letter word is A or I, a word with a double letter keeps it, and a short word that comes up again and again is likely THE, AND or IS.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Count the letters too. In English, E is the most common, then T and A. Every word is an everyday word, and every saying has exactly one answer, so a word that only one real word fits is a safe place to start.</p>
      </Strategy>
    </div>
  )
}
