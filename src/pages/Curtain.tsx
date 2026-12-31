import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar, parResult, PiWay, type Retry, useRetry } from '../components/PuzzleKit'
import { CardRow, Magician, RowMoves, Spotlight, SwapHandles, Tape, TrickBanner, type Verdict } from '../components/CurtainPieces'
import CurtainHowTo from '../components/CurtainHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { apply, applyAll, generate, isSorted, levelKey, LEVELS, RULES, solve, starsFor, xpForBoard, type Board, type Level, type Move } from '../lib/curtain'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Curtain, in the Cards look: study a row of numbered cards, hide it, watch
 * Pi the magician do a quick trick on the face-down cards (the stage goes
 * dark, a spotlight finds each move), then sort it blind with neighbour
 * swaps, two shifts and Reverse, and reveal it. The rules, the trick and par
 * live in src/lib/curtain.ts; the cards, handles, tapes and the trick's
 * spotlight, banner and top hat in src/components/CurtainPieces.tsx.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:curtain:level'
/** The peek shows the row for this long. */
const PEEK_MS = 1250

export default function Curtain() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const help = useHowTo('curtain')
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board.shown), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  /** The same row and the same trick again. Once Pi's moves have been seen, stars cap at 2. */
  const retry = useRetry(board, () => { markTried('curtain'); setRound(x => x + 1) })

  return <>
    <Game key={round} board={board} level={level} retry={retry} kicker={`${level.toUpperCase()} · ROW ${n}`} onHelp={help.show}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New row" onNew={() => { markTried('curtain'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.n} cards · par {parRange(r.par)}</span>} />} />
    <AnimatePresence>{help.open && <CurtainHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'study' | 'trick' | 'blind' | 'peek' | 'reveal'

const playMove = (m: Move, n: number) => { if (m.k === 'swap') sfx.curtainSwap(); else if (m.k === 'rev') sfx.curtainRev(); else sfx.slide(n); buzz(8) }

function Game({ board, level, retry, kicker, onNext, onHelp, picker }: {
  board: Board; level: Level; retry: Retry; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  /** `shown` is the row you study; Pi's trick turns it into `start`, the row you sort. */
  const { shown, pi: trick } = board, start = board.row, n = start.length, par = board.par
  const [moves, setMoves] = useState<Move[]>([])
  const [phase, setPhase] = useState<Phase>('study')
  const [peeked, setPeeked] = useState(false)
  /** The drumroll is over and the cards have started turning face up. */
  const [up, setUp] = useState(false)
  /** The reveal has finished turning over, so the row can colour in and the verdict lands. */
  const [settled, setSettled] = useState(false)
  /** The ⇄ under the pointer: its two cards lift so you see which places it trades. */
  const [hover, setHover] = useState<number | null>(null)
  /** During the trick: how many of Pi's moves have landed, and the one in the spotlight now. */
  const [done, setDone] = useState(0)
  const [fx, setFx] = useState<null | { m: Move; key: number }>(null)
  /** After a wrong reveal: how many moves of Pi's trick and then Pi's shortest have replayed face up from the row you studied (null when not replaying). */
  const [replay, setReplay] = useState<number | null>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  /** Pi's shortest moves have been opened on the results screen. */
  const [looked, setLooked] = useState(false)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'trick' ? 'smug' : 'focus')
  const row = useMemo(() => applyAll(start, moves), [start, moves])
  const best = useMemo(() => solve(start), [start])
  /** The whole story face up: Pi's trick from the row you studied, then Pi's shortest way back. */
  const story = useMemo(() => [...trick, ...best], [trick, best])
  const ok = isSorted(row), capped = peeked || retry.seen
  useImmersive(phase !== 'study' && !celebrate)

  const startedAt = useRef(performance.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  /** Hide the row, then Pi's trick: the lights go down, a spotlight and a banner for each move, then the cards are yours. */
  const hide = () => {
    if (phase !== 'study') return
    setPhase('trick')
    for (let i = 0; i < n; i++) later(() => sfx.curtainFlick(i), i * 70)
    const t0 = n * 70 + 450, gap = 950
    later(() => { sfx.curtainLights(); sfx.curtainAbra() }, t0)
    trick.forEach((m, i) => later(() => { playMove(m, n); sfx.curtainHit(); setDone(i + 1); setFx({ m, key: i }) }, t0 + 700 + i * gap))
    later(() => { setFx(null); sfx.curtainYours(); setPhase('blind') }, t0 + 700 + (trick.length - 1) * gap + 900)
  }
  const move = (m: Move) => {
    if (phase !== 'blind') return
    playMove(m, n); setMoves(ms => [...ms, m])
  }
  const undo = () => { if (phase === 'blind' && moves.length) { sfx.tap(); setMoves(ms => ms.slice(0, -1)) } }
  const peek = () => {
    if (phase !== 'blind' || peeked) return
    setPeeked(true); setPhase('peek'); sfx.curtainPeek(); react('giggle')
    for (let i = 0; i < n; i++) { later(() => sfx.curtainFlick(i), i * 50); later(() => sfx.curtainFlick(n - i), PEEK_MS + i * 50) }
    later(() => setPhase('blind'), PEEK_MS)
  }
  const reveal = () => {
    if (phase !== 'blind') return
    sfx.drumroll(); setHover(null); setPhase('reveal')
    const wave = reduce ? 0 : n * 90 + 260
    // A short drumroll, then each card turns up left to right with a rising note, then the verdict lands.
    later(() => {
      setUp(true)
      if (!reduce) for (let i = 0; i < n; i++) later(() => sfx.plink(i), i * 90 + 120)
      later(() => {
        setSettled(true)
        const ms = performance.now() - startedAt.current
        if (ok) {
          sfx.tada(); react('party'); blast(0.6)
          const stars = starsFor(moves.length, par, capped)
          const reward = completeOther('curtain', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: moves.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, par: moves.length <= par && !capped })
          setWon({ reward, stars })
          later(() => setCelebrate(true), reduce ? 700 : 1700)
        } else {
          sfx.womp(); react('oops'); markTried('curtain')
          completeOther('curtain', { paid: retry.paid, correct: 0, attempted: 1, durationMs: ms, score: moves.length, xp: 0, tag: levelKey(level) })
        }
      }, wave)
    }, 650)
  }
  /** Wrong reveal: rewind to the row you studied, face up, and play Pi's trick and then Pi's shortest moves one at a time. */
  const watchPi = () => {
    if (replay !== null) return
    setReplay(0)
    story.forEach((m, i) => later(() => { playMove(m, n); if (i < trick.length) sfx.curtainHit(); setReplay(i + 1) }, 900 + i * 800))
    later(() => { sfx.tada(); react('proud') }, 900 + story.length * 800)
  }

  // Keyboard: 1–5 swap that pair, A / D or the arrows shift, R reverses, Z undoes, Enter hides or reveals.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const k = e.key.toLowerCase(), d = Number(k)
      if (d >= 1 && d < n) move({ k: 'swap', i: d - 1 })
      else if (k === 'a' || k === 'arrowleft') move({ k: 'left' })
      else if (k === 'd' || k === 'arrowright') move({ k: 'right' })
      else if (k === 'r') move({ k: 'rev' })
      else if (k === 'z') undo()
      else if (k === 'enter') { e.preventDefault(); if (phase === 'study') hide(); else reveal() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const res = parResult({ moves: moves.length, par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'move', seen: looked }, retry, 'Retry this row')
    return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker}
      headline="Ta-da!"
      sub={moves.length <= par ? (capped ? `On par, with ${peeked ? 'a peek' : "Pi's moves seen"}. Try one with no help.` : 'Right on par') : `Par is ${par}. Can you match it?`}
      onAgain={onNext} againLabel="Next row"
      {...res}
      tiles={<>
        <PopTile label="MOVES" tone="lilac">{moves.length}</PopTile>
        <PopTile label="PAR" tone="sky">{par}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>}>
      <PiWay hidden={!!res.onRetry && !looked && !retry.seen} onShow={() => { sfx.tap(); setLooked(true) }} label="See Pi's shortest moves">
        <PiSees start={start} trick={trick} moves={moves} best={best} />
      </PiWay>
    </Celebrate>
    )
  }

  const replayDone = replay !== null && replay === story.length
  const shownRow = phase === 'study' ? shown : phase === 'trick' ? applyAll(shown, trick.slice(0, done)) : replay === null ? row : story.slice(0, replay).reduce(apply, [...shown])
  const verdict: Verdict = phase === 'reveal' && settled && replay === null ? (ok ? 'ok' : 'bad') : null
  const down = phase === 'trick' || phase === 'blind' || (phase === 'reveal' && !up)
  const turning = phase === 'reveal' && !settled
  const msg = phase === 'study' ? (retry.seen ? "Same row and same trick again. You've seen Pi's moves, so it's 2 stars at most." : retry.stars !== null ? 'Same row and same trick again. Can you do it in par this time?' : `Remember the row. When it hides, I'll do a little trick on it: ${trick.length} move${trick.length === 1 ? '' : 's'}. Follow along!`)
    : phase === 'trick' ? (done === 0 ? 'Abracadabra…' : done < trick.length ? 'Keep your eye on the cards…' : 'Ta-da! Your turn: sort what my trick left.')
    : phase === 'peek' ? 'A quick peek. That caps this row at 2 stars.'
    : replay !== null ? (replayDone ? `That's my trick, then ${best.length} move${best.length === 1 ? '' : 's'} back.` : replay < trick.length ? 'Watch my trick face up…' : 'Then the shortest way back.')
    : phase === 'reveal' ? (turning ? 'Ta…' : ok ? 'Ta-da! Sorted.' : "Not quite. Here's what happened.")
    : moves.length === 0 ? 'Sort it in your head: smallest on the left.' : moves.length >= par ? "That's par used. Reveal when you think it's sorted." : `${par - moves.length} to par.`

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Curtain" sub="Remember the row, then sort it with the cards face down." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
        <span className="text-sm font-extrabold text-muted">Peek <b className="font-display text-lg text-ink">{peeked ? 'used' : '1'}</b></span>
      </div>

      <div className="relative mt-3">
        <CardRow row={shownRow} down={down} deal={phase === 'study' && retry.stars === null}
          wave={phase === 'trick' || phase === 'blind' ? 'down' : phase === 'reveal' && replay === null ? 'reveal' : 'quick'}
          verdict={verdict} glow={replayDone} hover={phase === 'blind' ? hover : null}>
          {(phase === 'trick' || phase === 'blind' || phase === 'peek') && <SwapHandles n={n} onSwap={i => move({ k: 'swap', i })} onHover={setHover} disabled={phase !== 'blind'} />}
        </CardRow>
        <Spotlight on={phase === 'trick'} m={fx?.m ?? null} n={n} />
        <AnimatePresence>{fx && <TrickBanner key={fx.key} m={fx.m} />}</AnimatePresence>
      </div>
      {(phase === 'blind' || phase === 'peek') && <div className="mt-3 rounded-2xl bg-soft px-3 py-2"><Tape title="Your moves" moves={moves} tone="lilac" /></div>}

      <div className="mt-3 flex items-center gap-3">
        {phase === 'trick' ? <Magician pi={pi} wave={done} /> : <Mascot {...pi} size={60} />}
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>

      {phase === 'study' && <Btn tone="violet" className="mt-4 w-full" silent onClick={hide}>Hide the row</Btn>}

      {(phase === 'trick' || phase === 'blind' || phase === 'peek') && <div className="mt-4 grid gap-3">
        <RowMoves onMove={move} disabled={phase !== 'blind'} />
        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-3">
          <Btn tone="white" depth={5} className="px-2 text-base" disabled={!moves.length || phase !== 'blind'} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-2 text-base" silent disabled={peeked || phase !== 'blind'} onClick={peek}>Peek</Btn>
          <Btn tone="sun" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind'} onClick={reveal}>Reveal</Btn>
        </div>
      </div>}

      <AnimatePresence>
        {verdict === 'bad' || (replay !== null) ? <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
          <Card className="text-left">
            <h2 className="font-display text-xl font-bold">Pi's trick, your moves and Pi's</h2>
            <div className="mt-2 grid gap-2">
              <Tape title="Pi's trick" moves={trick} tone="sun" active={replay === null ? undefined : replay <= trick.length ? replay - 1 : trick.length} />
              <Tape title="You" moves={moves} tone="pink" />
              <Tape title="Pi's shortest" moves={best} tone="mint" active={replay === null || replay <= trick.length ? (replay === null ? undefined : -1) : replay - trick.length - 1} />
            </div>
            <Btn tone="mint" depth={5} className="mt-3 w-full px-2 text-base" disabled={replay !== null && !replayDone} onClick={() => { if (replayDone) setReplay(null); else watchPi() }}>
              {replay === null ? 'Watch it face up' : replayDone ? 'Show my row again' : 'Watching…'}
            </Btn>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Btn tone="violet" depth={5} className="px-2 text-base" onClick={() => retry.again({ stars: 0, xp: 0, seen: true })}>Try again</Btn>
              <Btn tone="white" depth={5} className="px-2 text-base" onClick={onNext}>New row</Btn>
            </div>
            <p className="mt-2 text-center text-sm font-bold text-muted">Trying the same row again counts for 2 stars at most.</p>
          </Card>
        </motion.div> : null}
      </AnimatePresence>

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: 1–{n - 1} swap that pair · A / D shift · R reverse · Z undo · Enter hides or reveals</p>

      <Strategy mode="curtain">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't try to remember every card. Shifts and Reverse move the whole row at once and keep its runs together, so look for chunks: a run going backwards (4 3 2) is one Reverse, and a row that starts in the middle (3 4 5 1 2) is a shift or two.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then follow Pi's trick: say each move to yourself as the spotlight lands ("Reverse: now it's 2 1 5 4 3"). The trick is never wasted moves, so each one really changes the row, and you sort what's left, not the row you studied.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Plan the moves before you sort. Then you only have to remember a short list, like "Reverse, then swap the first pair", instead of where five cards are. Watching the moves land on the face-down cards helps you keep your place.</p>
      </Strategy>
    </div>
  )
}

/** The end-screen card: Pi's trick, your moves next to Pi's shortest, and the chunks Pi saw. */
function PiSees({ start, trick, moves, best }: { start: readonly number[]; trick: readonly Move[]; moves: readonly Move[]; best: readonly Move[] }) {
  const whole = best.filter(m => m.k !== 'swap').length
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">How Pi sees {start.join(' ')}</h2>
      <div className="mt-2 grid gap-2">
        <Tape title="Pi's trick" moves={trick} tone="sun" />
        <Tape title="You" moves={moves} tone="lilac" />
        <Tape title="Pi's shortest" moves={best} tone="mint" />
      </div>
      <p className="mt-2 font-semibold leading-relaxed text-body">
        {whole > 0
          ? `${whole === best.length ? 'Every' : `${whole} of`} Pi's moves ${whole === 1 && whole !== best.length ? 'takes' : 'take'} the whole row at once. They keep runs together, so a row is a few chunks to remember, not ${start.length} cards.`
          : 'Here only swaps were needed: the row was nearly in order already.'}
      </p>
    </Card>
  )
}
