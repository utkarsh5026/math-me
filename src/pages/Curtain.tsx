import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar, parResult, PiWay, type Retry, useRetry } from '../components/PuzzleKit'
import { placesOf, RowMoves, Tape } from '../components/CurtainPieces'
import CurtainStage, { useTalk } from '../components/CurtainStage'
import { isUp, type Act, type Scene } from '../components/curtainScene'
import CurtainHowTo from '../components/CurtainHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { applyAll, generate, isSorted, levelKey, LEVELS, RULES, solve, starsFor, xpForBoard, type Board, type Level, type Move } from '../lib/curtain'
import { call, type Who } from '../lib/curtainTalk'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Curtain: study a row of numbered cards, hide it, watch Ip the magician do a
 * quick trick on the face-down cards, then sort it blind with neighbour swaps,
 * two shifts and Reverse, and reveal it. Pi watches from the audience with you.
 * The rules, the trick and par live in src/lib/curtain.ts, what the two of them
 * say in src/lib/curtainTalk.ts, and the theatre in src/components/CurtainStage.tsx.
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
  /** The same row and the same trick again. Once Pi's shortest moves have been seen, stars cap at 2. */
  const retry = useRetry(board, () => { markTried('curtain'); setRound(x => x + 1) })

  return <>
    <Game key={round} board={board} level={level} held={help.open} first={round === 0} retry={retry} kicker={`${level.toUpperCase()} · ROW ${n}`} onHelp={help.show}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New row" onNew={() => { markTried('curtain'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.n} cards · par {parRange(r.par)}</span>} />} />
    <AnimatePresence>{help.open && <CurtainHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'study' | 'trick' | 'blind' | 'peek' | 'reveal'

const playMove = (m: Move, n: number) => { if (m.k === 'swap') sfx.curtainSwap(); else if (m.k === 'rev') sfx.curtainRev(); else sfx.slide(n); buzz(8) }

function Game({ board, level, held, first, retry, kicker, onNext, onHelp, picker }: {
  board: Board; level: Level; /** How to play lies over it. */ held: boolean; /** The first row of this visit. */ first: boolean; retry: Retry; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  /** `shown` is the row you study; Ip's trick turns it into `start`, the row you sort. */
  const { shown, trick } = board, start = board.row, n = start.length, par = board.par
  const [moves, setMoves] = useState<Move[]>([])
  const [phase, setPhase] = useState<Phase>('study')
  const [peeked, setPeeked] = useState(false)
  /** On the reveal: how many cards have turned up, from the left. */
  const [up, setUp] = useState(0)
  /** The reveal has finished turning over, so the row can colour in and the verdict lands. */
  const [settled, setSettled] = useState(false)
  /** The ⇄ under the pointer: its two cards lift so you see which places it trades. */
  const [hover, setHover] = useState<number | null>(null)
  /** During the trick: how many of Ip's moves have landed, and the places in the spotlight now. */
  const [done, setDone] = useState(0)
  const [spot, setSpot] = useState<readonly [number, number] | null>(null)
  /** After a wrong reveal: how many moves of Ip's trick and then Pi's shortest have replayed face up from the row you studied (null when not replaying). */
  const [replay, setReplay] = useState<number | null>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  /** Pi's shortest moves have been opened on the results screen. */
  const [looked, setLooked] = useState(false)
  const { said, say, tell, hush } = useTalk(), seen = { peeked }
  const row = useMemo(() => applyAll(start, moves), [start, moves])
  const best = useMemo(() => solve(start), [start])
  /** The whole story face up: Ip's trick from the row you studied, then Pi's shortest way back. */
  const story = useMemo(() => [...trick, ...best], [trick, best])
  const ok = isSorted(row), capped = peeked || retry.seen
  // A short phone has no room for the tab bar under the theatre either.
  const [short] = useState(() => window.matchMedia('(max-height:720px)').matches)
  useImmersive((phase !== 'study' || short) && !celebrate)

  const startedAt = useRef(performance.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  // The curtain opens, and they say hello. Never over How to play.
  const greet = useRef(() => { sfx.curtainCloth(); say(retry.stars !== null ? 'again' : first ? 'welcome' : 'open', { peeked: false }, 700) }), greeted = useRef(false)
  useEffect(() => { if (held || greeted.current) return; const t = window.setTimeout(() => { greeted.current = true; greet.current() }, 60); return () => { clearTimeout(t) } }, [held])
  // Left to think for a while, somebody says something: at most three times a row, and never about the cards.
  const idles = useRef(0)
  useEffect(() => {
    if (phase !== 'blind' || held) return
    const t = window.setInterval(() => { if (idles.current++ < 3) say('idle', { peeked }) }, 16000)
    return () => { clearInterval(t) }
  }, [phase, held, moves, peeked, say])

  /** Hide the row, then Ip's trick: the lights go down, the spotlight finds each move as Ip calls it, then the cards are yours. */
  const hide = () => {
    if (phase !== 'study') return
    greeted.current = true; setPhase('trick'); say('hide', seen)
    for (let i = 0; i < n; i++) later(() => sfx.curtainFlick(i), i * 70)
    const t0 = n * 70 + 450, gap = 950
    later(() => { sfx.curtainLights(); sfx.curtainAbra() }, t0)
    trick.forEach((m, i) => later(() => { playMove(m, n); sfx.curtainHit(); setDone(i + 1); setSpot(placesOf(m, n)); tell(call(m)) }, t0 + 700 + i * gap))
    later(() => { setSpot(null); sfx.curtainYours(); setPhase('blind'); say('yours', seen) }, t0 + 700 + (trick.length - 1) * gap + 900)
  }
  const move = (m: Move) => {
    if (phase !== 'blind') return
    playMove(m, n); setMoves([...moves, m])
    if (moves.length + 1 === par) say('par', seen)
  }
  const undo = () => { if (phase === 'blind' && moves.length) { sfx.tap(); setMoves(ms => ms.slice(0, -1)) } }
  const peek = () => {
    if (phase !== 'blind' || peeked) return
    setPeeked(true); setPhase('peek'); sfx.curtainPeek(); say('peek', seen)
    for (let i = 0; i < n; i++) { later(() => sfx.curtainFlick(i), i * 50); later(() => sfx.curtainFlick(n - i), PEEK_MS + i * 50) }
    later(() => setPhase('blind'), PEEK_MS)
  }
  const reveal = () => {
    if (phase !== 'blind') return
    sfx.drumroll(700); setHover(null); setPhase('reveal'); say('roll', seen)
    // The drumroll stops, a beat of silence, and only then the first card, each with a rising note. The verdict lands last.
    const t0 = 1150, gap = reduce ? 0 : 200
    for (let i = 0; i < n; i++) later(() => { setUp(i + 1); if (!reduce) sfx.plink(i) }, t0 + i * gap)
    later(() => {
      setSettled(true)
      const ms = performance.now() - startedAt.current
      if (ok) {
        const stars = starsFor(moves.length, par, capped)
        sfx.tada(); sfx.curtainClap(stars); blast(0.6); buzz(40)
        if (stars === 3) later(() => { sfx.curtainHat() }, 750)
        const reward = completeOther('curtain', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: moves.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, par: moves.length <= par && !capped })
        setWon({ reward, stars }); say(stars === 3 ? 'perfect' : 'ok', seen, 350)
        later(() => { setCelebrate(true) }, 4200)
      } else {
        const home = row.filter((v, i) => v === i + 1).length
        sfx.womp(); sfx.curtainCloth(); markTried('curtain'); say('bad', { ...seen, home, off: n - home }, 350)
        completeOther('curtain', { paid: retry.paid, correct: 0, attempted: 1, durationMs: ms, score: moves.length, xp: 0, tag: levelKey(level) })
      }
    }, t0 + (n - 1) * gap + 500)
  }
  /** Wrong reveal: rewind to the row you studied, face up, and play Ip's trick and then Pi's shortest moves one at a time. */
  const watch = () => {
    if (replay !== null) return
    setReplay(0); say('replay', seen)
    const t0 = 1700, gap = 900, turn = t0 + trick.length * gap, back = turn + 700
    trick.forEach((m, i) => later(() => { playMove(m, n); sfx.curtainHit(); setReplay(i + 1); tell(call(m)) }, t0 + i * gap))
    later(() => { say('back', seen) }, turn)
    best.forEach((m, i) => later(() => { playMove(m, n); setReplay(trick.length + i + 1) }, back + i * gap))
    later(() => { sfx.tada(); say('done', seen) }, back + best.length * gap)
  }
  const poke = (who: Who | null) => { if (!who || phase === 'trick' || (phase === 'reveal' && !settled)) return; sfx.squish(); say(who === 'ip' ? 'pokeIp' : 'pokePi', seen) }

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
      else if (k === 'enter') { e.preventDefault(); if (phase === 'study') hide(); else if (won) setCelebrate(true); else reveal() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const replayDone = replay !== null && replay === story.length
  const onStage = phase === 'study' ? shown : phase === 'trick' ? applyAll(shown, trick.slice(0, done)) : replay === null ? row : applyAll(shown, story.slice(0, replay))
  const act: Act = replay !== null ? 'replay' : phase !== 'reveal' ? phase : !settled ? 'roll' : ok ? 'ok' : 'bad', stars = won?.stars ?? 0
  const key = onStage.join()
  const scene = useMemo<Scene>(() => ({ row: key.split(',').map(Number), act, up, spot, hover, stars }), [key, act, up, spot, hover, stars])
  const open = scene.row.map((v, i) => (isUp(scene, i) ? v : null)), label = open.every(v => v === null) ? `${n} cards, face down` : open.includes(null) ? 'The cards are turning up' : `Cards, left to right: ${open.join(', ')}`
  const msg = act === 'study' ? (retry.seen ? "The same row and trick. You've seen Pi's moves, so it's 2 stars at most." : retry.stars !== null ? 'The same row and trick. Can you do it in par?' : `Remember the row. Then Ip does a trick on it: ${trick.length} move${trick.length === 1 ? '' : 's'}.`)
    : act === 'ok' ? (moves.length <= par ? 'Sorted, right on par!' : 'Sorted! Smallest to largest.')
    : act === 'bad' ? 'Not sorted yet: the red ones are misplaced.'
    : act === 'replay' ? (replayDone ? `Ip's trick, then ${best.length} move${best.length === 1 ? '' : 's'} back.` : replay! < trick.length ? "Ip's trick, face up…" : "Then Pi's shortest way back…")
    : ''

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

  return (
    <div className="mx-auto max-w-xl">
      {/* On a short phone the game needs the room while you sort. */}
      <div className={settled || phase === 'study' ? '' : '[@media(max-height:720px)]:hidden'}>
        <PageTitle title="Curtain" sub="Remember the row. Sort it blind." action={<HowToBtn onClick={onHelp} />} />
        {picker}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-3xl bg-card min-h-13 px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        {act === 'study' ? <p role="status" className="w-full text-center text-[15px] font-bold leading-tight">{msg}</p> : <>
          <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{moves.length}</b></span>
          <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
          <span className="text-sm font-extrabold text-muted">Peek <b className="font-display text-lg text-ink">{peeked ? 'used' : '1'}</b></span>
        </>}
      </div>

      <CurtainStage className="mt-2.5 max-w-[min(480px,max(min(40svh,282px),calc(100svh-500px)))]" scene={scene} said={held ? null : said} label={label} held={held} onPoke={poke}
        onSwap={phase === 'trick' || phase === 'blind' || phase === 'peek' ? i => { move({ k: 'swap', i }) } : undefined} onHover={setHover} open={phase === 'blind'}>
        {act === 'study' ? <Btn tone="violet" depth={5} className="w-full" silent onClick={hide}>Hide the row</Btn> : <p role="status">{msg}</p>}
      </CurtainStage>

      {act === 'ok' && <Btn tone="violet" className="mt-3 w-full" onClick={() => { hush(); setCelebrate(true) }}>See my stars</Btn>}

      {(phase === 'trick' || phase === 'blind' || phase === 'peek' || act === 'roll') && <div className="mt-2.5 grid gap-2.5">
        <RowMoves onMove={move} disabled={phase !== 'blind'} />
        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-3">
          <Btn tone="white" depth={5} className="px-2 text-base" disabled={!moves.length || phase !== 'blind'} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-2 text-base" silent disabled={peeked || phase !== 'blind'} onClick={peek}>Peek</Btn>
          <Btn tone="sun" depth={5} className="px-2 text-base" silent disabled={phase !== 'blind'} onClick={reveal}>Reveal</Btn>
        </div>
        <div className="rounded-2xl bg-soft px-3 py-2"><Tape title="Your moves" moves={moves} tone="lilac" /></div>
      </div>}

      <AnimatePresence>
        {act === 'bad' || act === 'replay' ? <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="mt-4">
          <Card className="text-left">
            <Btn tone="mint" depth={5} className="w-full px-2 text-base" disabled={replay !== null && !replayDone} onClick={() => { if (replayDone) setReplay(null); else watch() }}>
              {replay === null ? 'See how Ip did it' : replayDone ? 'Show my row again' : 'Watching…'}
            </Btn>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <Btn tone="violet" depth={5} className="px-2 text-base" onClick={() => retry.again({ stars: 0, xp: 0, seen: true })}>Try again</Btn>
              <Btn tone="white" depth={5} className="px-2 text-base" onClick={onNext}>New row</Btn>
            </div>
            <p className="mt-2 text-center text-sm font-bold text-muted">Trying the same row again counts for 2 stars at most.</p>
            <h2 className="mt-3 font-display text-xl font-bold">Ip's trick, your moves and Pi's</h2>
            <div className="mt-2 grid gap-2">
              <Tape title="Ip's trick" moves={trick} tone="sun" active={replay === null ? undefined : replay <= trick.length ? replay - 1 : trick.length} />
              <Tape title="You" moves={moves} tone="pink" />
              <Tape title="Pi's shortest" moves={best} tone="mint" active={replay === null || replay <= trick.length ? (replay === null ? undefined : -1) : replay - trick.length - 1} />
            </div>
          </Card>
        </motion.div> : null}
      </AnimatePresence>

      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: 1–{n - 1} swap that pair · A / D shift · R reverse · Z undo · Enter hides or reveals</p>

      <Strategy mode="curtain">
        <p className="mt-2 font-semibold leading-relaxed text-body">Don't try to remember every card. Shifts and Reverse move the whole row at once and keep its runs together, so look for chunks: a run going backwards (4 3 2) is one Reverse, and a row that starts in the middle (3 4 5 1 2) is a shift or two.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then follow Ip's trick: say each move to yourself as the spotlight lands ("Reverse: now it's 2 1 5 4 3"). The trick is never wasted moves, so each one really changes the row, and you sort what's left, not the row you studied.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Plan the moves before you sort. Then you only have to remember a short list, like "Reverse, then swap the first pair", instead of where five cards are. Watching the moves land on the face-down cards helps you keep your place.</p>
      </Strategy>
    </div>
  )
}

/** The end-screen card: Ip's trick, your moves next to Pi's shortest, and the chunks Pi saw. */
function PiSees({ start, trick, moves, best }: { start: readonly number[]; trick: readonly Move[]; moves: readonly Move[]; best: readonly Move[] }) {
  const whole = best.filter(m => m.k !== 'swap').length
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">How Pi sees {start.join(' ')}</h2>
      <div className="mt-2 grid gap-2">
        <Tape title="Ip's trick" moves={trick} tone="sun" />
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
