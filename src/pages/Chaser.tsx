import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { HintBtn, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import ChaserStage from '../components/ChaserStage'
import type { Aids, ChaserShow, Tell } from '../components/chaserShow'
import ChaserTrail from '../components/ChaserTrail'
import { LOOKS } from '../components/chaserArt'
import ChaserHowTo from '../components/ChaserHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import {
  generate, levelKey, nextTrap, pattern, playOut, rulesFor, solve, starsFor, stepTo, trapsIn, turn, WAIT, xpForBoard, type Board, type Kind,
} from '../lib/chaser'
import { firstPlace, isMeeting, onward, PLACES, stopAt, TRAIL, TRAIL_KEY, VISIT } from '../lib/chaserTrail'
import { gaveMove, HINT_STEPS } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Chaser: you are a sweet on a tray of biscuit tiles with licorice walls, and
 * someone much bigger is coming straight at you. Get out of the door. Who it
 * is comes from the trail (src/lib/chaserTrail.ts): Pi first, then a new
 * monster with a move of its own every few escapes, so there is nothing to
 * choose. The rules, par and the board maker live in src/lib/chaser.ts; what a
 * move looks like is in src/components/chaserShow.ts, which plays it and tells
 * this page.
 */

const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

interface Words {
  start: readonly string[]; chase: readonly string[]; stuck: readonly string[]; again: readonly string[]; caught: readonly string[]; won: readonly string[]
  /** The first two hints. */
  next: string; look: string
  /** After an escape: the pattern you just beat. */
  title: string; why: string
  strategy: readonly string[]
}
const WORDS: Record<Kind, Words> = {
  pi: {
    start: ['Two hops for every step of yours!', 'I always come straight for you.', "You can't outrun me."],
    chase: ['Here I come!', 'Closer…', 'Nowhere to run!', 'Hop, hop!'],
    stuck: ['Hey! Licorice in my way!', 'Bonk.', "I can't get round!", 'Who put that there?'],
    again: ['AGAIN?!', 'This stick hates me.', 'I meant to do that.'],
    caught: ["Tag, you're it!", 'Got you!', 'Too slow!'], won: ['My nose!', 'Licorice, my only weakness.', 'Rematch!'],
    next: 'The dashed rings show where Pi hops if you wait. Pi closes the side-to-side gap first, then up and down, and never walks round.',
    look: 'The glowing stick is where Pi gets stuck next on the shortest way out.',
    title: 'Why not just run?',
    why: 'Pi hops twice for every step of yours, so in the open it always catches up. But Pi only ever hops straight at you, sideways first, and never walks round. Put licorice between you and Pi and it pushes into it and stands still.',
    strategy: [
      'Pi is twice as fast as you, so running away in the open never works. But Pi is greedy: each hop goes straight at you, side-to-side first, then up or down. It never goes round anything.',
      'So stand where the straight line from Pi to you crosses a licorice stick. Pi pushes into the stick and stands still while you walk away. Waiting can help too: it lets Pi walk into a trap.',
      "Before each step, picture Pi's two hops. If they land on you, or Pi gets round the stick, pick another square.",
    ],
  },
  gobb: {
    start: ['No brakes!', 'Which way is up?', 'I only do straight lines.'],
    chase: ['Coming throoough!', 'Whee!', 'I meant to stop back there.', 'Clonk.'],
    stuck: ["Who parked that there?", 'Budge!', "I'm wedged."], again: ['Still wedged.', 'Little push, please?'],
    caught: ['Steamrolled!', 'Oh! Was that you?'], won: ["I can't turn round!", 'Come back! Slowly!'],
    next: 'The dashed ring shows where Gobb rolls if you wait. It rolls sideways first, and only a stick or the edge stops it.',
    look: 'The glowing stick is where Gobb ends its next roll on the shortest way out.',
    title: 'Where will it stop?',
    why: "Gobb is fast, but it never stops where it wants to, only against a stick or the edge. So what counts isn't where Gobb is but where its next roll ends. Once it has rolled past you, it's far away again.",
    strategy: [
      'Gobb covers a whole row in one go, so being far away is no safety. Being out of its line is.',
      'Follow its line from where it stands to the first stick or edge. If that line runs through you, move. If it runs past you, Gobb ends up on the far side.',
      'Try to have it roll away from the door just before you go there.',
    ],
  },
  gumbo: {
    start: ['One… two… three…', 'Now where was I?', 'Is it bedtime yet?'],
    chase: ['And hop!', 'So sleepy…', 'I can count to three!', "Don't rush me."],
    stuck: ['Oof. Who put that there?', 'That was not a pillow.'], again: ['Still not a pillow.', 'I need a nap.'],
    caught: ['Cuddle!', 'You make a nice pillow.'], won: ['Five more minutes…', 'I was only resting my eyes!'],
    next: 'The dashed rings show where Gumbo hops if you wait. The bubble shows how many hops: one, two, three, then a nap.',
    look: 'The glowing stick is where Gumbo gets stuck next on the shortest way out.',
    title: 'What comes after three?',
    why: "Gumbo's count goes round every four turns: one, two, three, nap. That's six hops for your four steps, but not spread evenly. Be behind a stick for the big turn, and out in the open for the nap.",
    strategy: [
      'Gumbo hops straight at you like Pi, but the number of hops goes round and round: one, two, three, none.',
      'Plan for the turn of three. That is the one that catches you in the open, so spend it behind a stick.',
      'Then you have the nap and a single hop: two quiet turns in a row to cross the open part.',
    ],
  },
  boing: {
    start: ['Boing!', 'What licorice?', 'I skip every other square.'],
    chase: ['Boing, boing!', 'Up and over!', 'Ribbit.', 'I hate being this close!'],
    stuck: ['Hmph.'], again: ['Hmph.'],
    caught: ['Slurp!', 'Tasty.'], won: ['One square more! Just one!', 'Ribbit…'],
    next: 'The dashed rings show where Boing lands if you wait. Every leap is two squares, sideways first, right over the sticks.',
    look: 'Boing can only ever land on the green squares.',
    title: 'Odd stays odd',
    why: 'Every leap is exactly two squares, so an odd row stays odd and an odd column stays odd. Out of all these squares, Boing can only ever land on the green ones. On any other square you are safe, even right beside it.',
    strategy: [
      "Sticks don't stop Boing, so hiding behind one does nothing.",
      'But a leap is always two squares. Count two, four, six from where it sits, along the rows and down the columns: those are the only squares it can ever reach.',
      "Walk between them. When you have to cross one, do it when Boing isn't a leap or two away.",
    ],
  },
  floss: {
    start: ['Wooo…', 'Walls are for solids.', 'So light. So hungry.'],
    chase: ["I'm right behind you.", 'Drifting closer…', 'Wooo…', 'You cannot lock me out.'],
    stuck: ['Hm.'], again: ['Hm.'],
    caught: ['All wrapped up.', 'Sticky, aren’t I?'], won: ['Doors! I forgot about doors!', 'Wooo… ow.'],
    next: 'The dashed ring shows where Floss floats if you wait: one square, sideways first, straight through the sticks.',
    look: 'Start your turn on a purple square and Floss can’t catch you, unless you wait or walk into it.',
    title: 'What did waiting change?',
    why: "You and Floss both move one square a turn, so the steps between you stay odd, or stay even, until you wait. Start your turn an odd number of steps away and it can't catch you, unless you wait or walk into it. When the number is even, one wait makes it odd.",
    strategy: [
      'Floss is no faster than you, but it takes the straight way while you walk round the sticks.',
      'Count the steps between you, across and down, as if there were no sticks. When you both move, is that number odd or even? And when you wait?',
      'One of the two is safe to start your turn on. If you are on the wrong one, wait while there is still room.',
    ],
  },
}
/** How long the dance on the door goes on before the results, in ms. A tap skips it. */
const DANCE_MS = 1250

interface Run { board: Board; at: number; n: number; sweet: number }
const deal = (at: number, last: Board | null, sweet: number, n = 1): Run => {
  const { kind, level } = stopAt(at, last?.kind ?? null)
  return { board: generate(level, Math.random, last ?? undefined, kind), at, n, sweet }
}
const metKey = (k: Kind) => `mathme:chaser:met:${k}`

export default function Chaser() {
  const [run, setRun] = useState(() => deal(loadPref(TRAIL_KEY, firstPlace(getData().sessions), PLACES), null, Math.floor(Math.random() * 6)))
  const [round, setRound] = useState(0)
  /** The board last played on: seeing it again skips the entrance. */
  const seen = useRef<Board | null>(null)
  const { board, at } = run, { kind, level } = board
  // Pi's sheet opens on a first visit, like every puzzle's. The others' open when you first meet them.
  const first = useHowTo('chaser'), [opened, setOpened] = useState<Kind | null>(null), [closed, setClosed] = useState<Board | null>(null)
  const meeting = kind !== 'pi' && closed !== board && loadPref(metKey(kind), 0, [0, 1]) === 0
  const open = kind === 'pi' ? first.open : meeting || opened === kind
  const close = () => { setOpened(null); setClosed(board); savePref(metKey(kind), 1); first.close() }
  const quick = seen.current === board
  useEffect(() => { seen.current = board }, [board, round])
  const retry = useRetry(board, () => setRound(x => x + 1))

  /** Saved the moment you're out, so leaving from the results keeps it. Escaping the same board again goes no further. */
  const onOut = () => savePref(TRAIL_KEY, onward(at))
  const next = () => { setRun(e => deal(onward(e.at), e.board, e.sweet + 1, e.at < TRAIL.length ? 1 : e.n + 1)); setRound(r => r + 1) }
  const another = () => { markTried('chaser'); setRun(e => ({ ...e, board: generate(level, Math.random, e.board, kind), sweet: e.sweet + 1 })); setRound(r => r + 1) }

  const ahead = onward(at), name = LOOKS[kind].name, r = rulesFor(kind, level)
  const place = at >= TRAIL.length ? `endless ${run.n}` : level === 'Hard' ? 'hard' : `${(at % VISIT.length) + 1} of ${VISIT.length}`
  return <>
    <Game key={round} board={board} sweet={run.sweet} quick={quick} held={open} kicker={`${name} · ${place}`.toUpperCase()} onNext={next} onOut={onOut} onHelp={() => (kind === 'pi' ? first.show() : setOpened(kind))}
      onRestart={() => { markTried('chaser'); setRound(x => x + 1) }} retry={retry}
      ahead={at === TRAIL.length - 1 ? 'end' : isMeeting(ahead) ? 'new' : null}
      top={<>
        <ChaserTrail at={at} kind={kind} />
        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-muted">
          <span className="whitespace-nowrap"><b className="font-display text-base text-ink">{name}</b> · {place} · {r.n}×{r.n}</span>
          <Chip on={false} tone="orange" onClick={another}><span className="whitespace-nowrap">Another board</span></Chip>
        </div>
      </>} />
    <AnimatePresence>{open && <ChaserHowTo key={kind} kind={kind} onClose={close} />}</AnimatePresence>
  </>
}

type Pos = { you: number; pi: number; beat: number }

function Game({ board: b, sweet, quick, held, kicker, onNext, onOut, onRestart, retry, onHelp, ahead, top }: {
  board: Board; sweet: number; quick: boolean; held: boolean; kicker: string; onNext: () => void; onOut: () => void; onRestart: () => void; retry: Retry; onHelp: () => void
  /** What the next stop is: someone new, or the end of the trail. */
  ahead: 'new' | 'end' | null; top: ReactNode
}) {
  const reduce = !!useReducedMotion(), words = WORDS[b.kind], { name } = LOOKS[b.kind]
  const show = useRef<ChaserShow | null>(null)
  const [hist, setHist] = useState<Pos[]>([{ you: b.you, pi: b.pi, beat: 0 }])
  const [out, setOut] = useState<'play' | 'caught' | 'won'>('play')
  /** Pi has landed on you and the banner can come up. */
  const [caught, setCaught] = useState(false)
  const [hint, setHint] = useState(0)
  const [tried, setTried] = useState(false)
  const [say, setSay] = useState(() => line(words.start))
  const [msg, setMsg] = useState('')
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const cur = hist[hist.length - 1], moves = hist.length - 1
  const started = useRef<number | null>(null)
  const timer = useRef(0)
  /** The door has slammed: from here a tap goes straight on to the results, and an eager double tap before it doesn't. */
  const over = useRef(false)
  useEffect(() => () => clearTimeout(timer.current), [])
  useImmersive(moves > 0 && !celebrate)

  const live = out === 'play'
  const aids = useMemo<Aids | null>(() => {
    if (!live || !hint) return null
    const best = gaveMove(hint) ? solve(b, cur.you, cur.pi, cur.beat) : null
    return {
      rings: turn(b, cur.you, cur.pi, WAIT, cur.beat).path.slice(1).filter((c, i, a) => c !== cur.pi && a.indexOf(c) === i),
      trap: hint >= 2 ? nextTrap(b, cur.you, cur.pi, cur.beat) : null,
      tint: hint >= 2 ? pattern(b, cur.pi) ?? undefined : undefined,
      to: best ? (best.moves[0] === WAIT ? cur.you : stepTo(b.n, cur.you, best.moves[0])) : null,
    }
  }, [b, cur, live, hint])
  const lost = live && hint >= 1 && !solve(b, cur.you, cur.pi, cur.beat)

  /** The show reports each moment as it happens on screen. */
  const tell = (e: Tell) => {
    if (e.k === 'turn') {
      const { t, moves: next } = e, from = (started.current ??= performance.now())
      setHist(h => [...h, { you: t.you, pi: t.pi, beat: t.beat }]); setOut(t.out === 'won' || t.out === 'caught' ? t.out : 'play'); setMsg('')
      if (t.out === 'won') {
        onOut()
        const stars = starsFor(next, b.par, gaveMove(hint)), ms = performance.now() - from
        setWon({ stars, reward: completeOther('chaser', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: next, xp: xpForBoard(b.level, stars), tag: levelKey(b.level, b.kind), stars, helped: gaveMove(hint), par: next <= b.par && !gaveMove(hint) }) })
      } else if (t.out === 'caught') { setTried(true); markTried('chaser') }
      else {
        setSay(line(!t.bumps.length ? words.chase : (show.current?.row ?? 0) > 0 ? words.again : words.stuck))
        if (next === b.par) setMsg("That's par used up and you're not out yet. Undo, or finish for fewer stars.")
      }
    } else if (e.k === 'blocked') setMsg("There's licorice in the way.")
    else if (e.k === 'caught') { setCaught(true); setSay(line(words.caught)) }
    else if (e.k === 'won') { over.current = true; setSay(line(words.won)); timer.current = window.setTimeout(() => setCelebrate(true), reduce ? 500 : DANCE_MS) }
    else if (e.k === 'undo') { setHist(h => h.slice(0, -1)); setOut('play'); setCaught(false); setMsg('') }
  }
  const move = (m: number) => { if (over.current) setCelebrate(true); else show.current?.go(m) }
  const undo = () => { show.current?.undo() }
  const nextHint = () => {
    if (!live || (!moves && !tried) || hint >= HINT_STEPS) return
    markTried('chaser')
    const h = hint + 1
    setHint(h)
    setMsg(h === 1 ? words.next : h === 2 ? words.look : 'The green arrow is the best next step. Max 2 stars now.')
  }

  // Keyboard: arrows step, space waits, Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3, ' ': WAIT } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); move(d) }
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const traps = b.kind === 'pi' ? trapsIn(playOut(b, b.you, b.pi, b.solution) ?? []) : 0
    return (
      <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'party' : 'proud'}
        headline="You got out!"
        sub={moves <= b.par ? 'Right on par' : `Par is ${b.par}. Can you lose ${name} sooner?`}
        onAgain={onNext} againLabel={ahead === 'new' ? 'Who’s next?' : 'Next board'}
        {...parResult({ moves, par: b.par, stars: won.stars, xp: xpForBoard(b.level, won.stars), unit: 'move' }, retry)}
        tiles={<>
          <PopTile label="MOVES" tone="orange">{moves}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="sun">{won.stars}/3</PopTile>
        </>}>
        {ahead && (
          <Card tone="orange" className="mb-3 text-deep">
            <p className="font-display text-xl font-bold">{ahead === 'new' ? `That's ${name} worn out.` : 'You got past all five!'}</p>
            <p className="mt-1 font-semibold">{ahead === 'new' ? 'Someone new has smelled sugar, and they don’t move like anyone so far.' : 'From here the trail goes on for ever: hard boards, and you never know who’s next.'}</p>
          </Card>
        )}
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">{words.title}</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">
            {words.why}{traps > 0 && ` The shortest way out of this tray gets Pi stuck ${traps === 1 ? 'once' : `${traps} times`}.`} Par is {b.par}: the computer tried every place you and {name} could be.
          </p>
        </Card>
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chaser" sub="Get out of the door before you’re caught." action={<HowToBtn onClick={onHelp} />} />
      {top}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${moves > b.par ? 'text-coral' : 'text-ink'}`}>{moves}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <p className="my-3 text-center font-display font-semibold" aria-live="polite">
        <motion.span key={say} initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
          className="inline-block rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">{name}: {say}</motion.span>
      </p>

      <ChaserStage show={show} board={b} sweet={sweet} quick={quick} held={held} aids={aids} onTell={tell} onMove={move} label={`Chaser tray, ${b.n} by ${b.n}, with ${name} after you. You have made ${moves} moves.`} />

      <AnimatePresence>
        {caught && (
          <motion.div initial={reduce ? false : { y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="mt-4">
            <Card tone="coral" className="flex items-center gap-3 text-white">
              <div className="min-w-0 flex-1">
                <p className="font-display text-xl font-bold">{name} caught you!</p>
                <p className="font-semibold opacity-90">Undo is free. Where will {name} go next?</p>
              </div>
              <Btn tone="white" onClick={undo}>Undo</Btn>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {(msg || lost) && <p className="mt-3 rounded-2xl bg-soft px-3 py-2 text-center text-[15px] font-bold" aria-live="polite">{lost ? `From here ${name} always catches you. Undo a few moves and look again.` : msg}</p>}

      {out !== 'won' && (
        <div className="mt-4 flex items-center justify-center gap-5">
          <div className="grid grid-cols-3 gap-2">
            <span /><Arrow d={0} onClick={() => move(0)} disabled={!live} /><span />
            <Arrow d={3} onClick={() => move(3)} disabled={!live} />
            <Btn tone="white" depth={4} silent className="grid h-14 w-14 place-items-center !p-0 text-sm" disabled={!live} onClick={() => move(WAIT)}>Wait</Btn>
            <Arrow d={1} onClick={() => move(1)} disabled={!live} />
            <span /><Arrow d={2} onClick={() => move(2)} disabled={!live} /><span />
          </div>
          <div className="grid w-36 gap-2">
            <Btn tone="white" depth={4} className="px-3 py-2.5 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
            <HintBtn step={hint} ready={moves > 0 || tried} unit="move" onHint={nextHint} disabled={!live} />
          </div>
        </div>
      )}
      <p className="mt-3 text-center text-sm font-semibold text-muted">Tap a square next to you to step there, or tap yourself to wait. Arrow keys and space work too.</p>

      <Strategy mode="chaser">
        {words.strategy.map(t => <p key={t} className="mt-2 font-semibold leading-relaxed text-body">{t}</p>)}
      </Strategy>
    </div>
  )
}

function Arrow({ d, onClick, disabled }: { d: number; onClick: () => void; disabled: boolean }) {
  return (
    <Btn tone="orange" depth={4} silent className="grid h-14 w-14 place-items-center !p-0" disabled={disabled} onClick={onClick} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]}>
      <svg viewBox="0 0 24 24" width="24" height="24" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
}
