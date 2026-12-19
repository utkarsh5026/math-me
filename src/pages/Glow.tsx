import { useEffect, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import { HoldBtn } from '../components/PuzzleKit'
import GlowHowTo from '../components/GlowHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { AnimatePresence, motion } from 'motion/react'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, chasePlan, encore, hint as hintFrom, isDark, litCount, loopBack, par, press, scramble, SIZES, xpForSolve, type ChaseStep, type Size } from '../lib/glow'
import Mascot from '../components/Mascot'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'
import GlowBoard, { FACE_MS, LAND_MS, WAVE_MS } from '../components/GlowBoard'

/** `seen` is every board of this attempt (the start first), to spot a player going round in circles; `odd` marks the bulbs pressed an odd number of times. */
interface Game { n: Size; start: number[]; board: number[]; par: number; presses: number; startedAt: number | null; last: number | null; seen: number[][]; odd: number[]; deal: number }
/** Counts boards dealt, so each new board's lights pop in (a restart keeps the same deal). */
let deals = 0
const newGame = (n: Size): Game => {
  const board = scramble(Math.random, n)
  return { n, start: board, board, par: par(board, n)!, presses: 0, startedAt: null, last: null, seen: [board], odd: Array(n * n).fill(0), deal: ++deals }
}

/** Pi's solve: one press every DEMO_MS, after a longer first pause to read how it chose the top row. */
const DEMO_MS = 950, DEMO_FIRST_MS = 1800
/** Pi's solve from `from`, the game exactly as the player left it, so Stop can hand it back. */
interface Demo { steps: ChaseStep[]; i: number; tried: number; working: number; playing: boolean; from: Game }
/** A first visit opens on 3×3; after that, the last size you picked. */
const SIZE_KEY = 'mathme:glow:size'


export default function Glow() {
  const d = useData()
  // How to play: opens by itself on a first visit to an unplayed Glow, and from the "?" after that.
  const help = useHowTo('glow')
  const [g, setG] = useState(() => newGame(loadPref(SIZE_KEY, 3, SIZES)))
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const solved = won !== null
  useImmersive(g.startedAt !== null && !celebrate)

  // Starting over on a board you've pressed is a try, so the strategy card opens.
  const tried = () => { if (g.presses > 0 && !solved) markTried('glow') }
  // Hints climb in steps (principle 4): a way of looking, then where to look, then one press. They follow the board as it is now.
  const [hintLevel, setHintLevel] = useState(0)
  // Set when a press brings back a board seen earlier in this attempt: the presses in between cancelled out.
  const [loop, setLoop] = useState<null | { back: number; key: number }>(null)
  // Watching Pi solve plays its presses from the board as it is now; a solve of this board after that is a helped one.
  const [demo, setDemo] = useState<Demo | null>(null)
  const [watched, setWatched] = useState(false)
  const fresh = (n = g.n) => { tried(); if (n !== g.n) savePref(SIZE_KEY, n); setG(newGame(n)); setWon(null); setCelebrate(false); setHintLevel(0); setLoop(null); setDemo(null); setWatched(false) }
  const atStart = (x: Game): Game => ({ ...x, board: x.start, presses: 0, startedAt: null, last: null, seen: [x.start], odd: Array(x.n * x.n).fill(0) })
  const restart = () => { sfx.tap(); tried(); setLoop(null); setDemo(null); setG(atStart(g)) }
  // Pi carries on from the board as it is now, not from the start: it shows the way out of where you are.
  const watch = () => {
    const plan = chasePlan(g.board, g.n)
    if (!plan) return
    markTried('glow'); sfx.aim(); buzz(10)
    setWatched(true); setLoop(null)
    setDemo({ ...plan, i: 0, playing: true, from: g })
  }
  const backToMine = () => { if (!demo) return; sfx.tap(); setG(demo.from); setDemo(null) }
  // Pi's presses: the same sparks and chimes as yours, but no score, clock or loop check.
  const demoStep = () => {
    if (!demo || demo.i >= demo.steps.length) return
    const pos = demo.steps[demo.i].pos, board = press(g.board, g.n, pos)!
    const odd = g.odd.slice(); odd[pos] ^= 1
    setG({ ...g, board, presses: g.presses + 1, last: pos, odd })
    const done = demo.i + 1 === demo.steps.length
    setDemo({ ...demo, i: demo.i + 1, playing: demo.playing && !done })
    sfx.glowNote(Math.floor(pos / g.n), pos % g.n, g.n)
    const level = Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12))
    window.setTimeout(() => (done ? sfx.win() : sfx.glowChime(level)), LAND_MS)
  }
  useEffect(() => {
    if (!demo?.playing || demo.i >= demo.steps.length) return
    const id = window.setTimeout(demoStep, demo.i === 0 ? DEMO_FIRST_MS : DEMO_MS)
    return () => clearTimeout(id)
  }, [demo, g.board])
  const takeHint = () => { markTried('glow'); sfx.aim(); buzz(10); setHintLevel(h => Math.min(3, h + 1)) }
  // Only the last step (a single press) costs the par bonus; seeing the mod 2 idea or the right row still leaves the thinking to you.
  const helped = hintLevel >= 3 || watched

  useEffect(() => {
    if (g.startedAt === null || solved) return
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [g.startedAt, solved])

  const tap = (pos: number) => {
    if (solved || demo) return
    const board = press(g.board, g.n, pos)
    if (!board) return
    const t = performance.now()
    const odd = g.odd.slice(); odd[pos] ^= 1
    const back = isDark(board) ? null : loopBack(g.seen, board)
    const next: Game = { ...g, board, presses: g.presses + 1, startedAt: g.startedAt ?? t, last: pos, seen: [...g.seen, board], odd }
    setG(next); setNow(t)
    setLoop(back === null ? null : { back, key: next.presses })
    if (back !== null) window.setTimeout(() => sfx.retract(), LAND_MS)
    // The bulb's own note now (glow-2), then a soft chime as the sparks land, pitched higher the darker the board gets.
    sfx.glowNote(Math.floor(pos / g.n), pos % g.n, g.n); buzz(15)
    const level = Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12))
    window.setTimeout(() => sfx.glowChime(level), LAND_MS)
    if (isDark(board)) {
      const ms = t - (next.startedAt ?? t)
      const atPar = next.presses <= g.par && !helped
      const newBest = !helped && setBest(bestKey(g.n), next.presses, true)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: next.presses, xp: xpForSolve(g.n, atPar, newBest), tag: `${g.n}`, par: atPar, helped: hintLevel > 0 || watched })
      // Everyone nods off, then the faces wink "good job" in a wave, and the bulbs that counted sing their notes again as it reaches them (the encore), then the results.
      setWon({ ms, reward, newBest }); window.setTimeout(() => sfx.win(), LAND_MS + 150)
      window.setTimeout(() => { sfx.glowEncore(encore(next.odd, g.n), g.n, WAVE_MS / 1000); buzz(40) }, FACE_MS); window.setTimeout(() => { sfx.clink(); buzz(20) }, FACE_MS + 550)
      window.setTimeout(() => setCelebrate(true), FACE_MS + 2000)
    }
  }

  const best = d.best[bestKey(g.n)]
  const atPar = g.presses <= g.par
  const perfect = atPar && !helped
  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood={perfect ? 'party' : 'proud'} party kicker={`${g.n}×${g.n} GLOW · ALL ASLEEP`} headline={perfect ? 'Perfect par!' : 'Sweet dreams!'}
      sub={perfect ? `Everyone asleep in the fewest presses possible: ${g.par}.` : atPar ? `Par with Pi's help. Try the next one on your own!` : `Par was ${g.par}. Can you find the shorter way?`}
      onAgain={() => fresh()} againLabel="Next board"
      tiles={<>
        <PopTile label="PRESSES" tone="sun">{g.presses}</PopTile>
        <PopTile label="PAR" tone="mint">{g.par}</PopTile>
        <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
      </>} />
  )

  const n = g.n
  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const lit = litCount(g.board)
  const overPar = g.presses > g.par
  const tip = hintLevel > 0 && !solved && !demo ? hintFrom(g.board, n) : null
  const markOdd = (hintLevel > 0 || demo !== null) && !solved
  // While Pi plays: the next press is ringed, and the band shows the row it is fixing (the top row while choosing it).
  const next = demo && demo.i < demo.steps.length ? demo.steps[demo.i] : null
  const ring = next ? next.pos : tip && hintLevel >= 3 ? tip.cell : null
  const band = next ? (next.kind === 'seed' ? 0 : Math.floor(next.pos / n) - 1) : tip && hintLevel >= 2 ? tip.row : null
  return (
    <div className="mx-auto max-w-xl">
      <AnimatePresence>{help.open && <GlowHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Glow" sub="Put every light to sleep in as few taps as you can." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]"><Bump value={lit} /> awake · {formatClock(elapsed)}</span>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="PRESSES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text={overPar ? 'var(--color-bad)' : 'light-dark(#8a5a00, #ffc83d)'}>{g.presses}</Stat>
        <Stat label="PAR" face="#22c493" side="#138a66" ink="#0b3d2e" text="light-dark(#0f7a58, #3fd9a6)">{g.par}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="p-4">
        <GlowBoard n={n} board={g.board} last={g.last} presses={g.presses} solved={solved} perfect={perfect}
          ring={ring} ringLabel={demo ? 'Pi taps this next' : 'hint: press this'} band={band} odd={markOdd ? g.odd : null}
          deal={g.deal} onTap={tap} disabled={solved || demo !== null} />
        <div className="mt-5 flex gap-3">
          <Btn tone="white" onClick={restart} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved || g.presses === 0}>
            <Icon name="back" size={20} className="mr-1 inline" />Restart
          </Btn>
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New board
          </Btn>
        </div>
        {demo ? <DemoPanel demo={demo} n={n} par={g.par}
          onPlay={() => setDemo({ ...demo, playing: !demo.playing })} onStep={demoStep}
          onBack={backToMine} onRestart={restart} /> : (
          <div className="mt-3 flex gap-3">
            <HoldBtn onDone={takeHint} disabled={solved || g.presses === 0 || hintLevel >= 3}>
              {g.presses === 0 && hintLevel === 0 ? 'Hints after 1 press' : hintLevel === 0 ? 'Hold for a hint' : hintLevel === 1 ? 'Hold: where to look' : hintLevel === 2 ? 'Hold: one press (no par bonus)' : 'No more hints'}
            </HoldBtn>
            <HoldBtn onDone={watch} disabled={solved || g.presses === 0}>
              {g.presses === 0 ? 'Pi solves after 1 press' : 'Hold: watch Pi solve (no par bonus)'}
            </HoldBtn>
          </div>
        )}
        <AnimatePresence mode="popLayout">
          {demo ? null : loop && !solved ? (
            <motion.div key={`loop-${loop.key}`} initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 28 }} className="mt-3" aria-live="polite">
              <Card tone="sky" className="text-center text-sm font-bold">
                <p>↺ Round in a circle! This board is the same as {loop.back === g.presses ? 'the start' : `${loop.back} presses ago`}.</p>
                <p className="mt-1 font-semibold">Those {loop.back} presses cancelled out: two taps on a light undo each other. {hintLevel === 0 ? 'Stuck? Hold for a hint.' : 'The dots show which presses really count.'}</p>
              </Card>
            </motion.div>
          ) : (
            <motion.p key="tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 text-center text-sm font-bold text-muted">
              {overPar ? 'Over par. Restart to try the shorter way.' : 'Each tap flips a light and the ones joined to it · hover or Tab to see who'}
            </motion.p>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {tip && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3">
              <Card tone="sun" className="grid gap-1 text-sm font-bold">
                <p>Tapping a light twice is the same as not tapping it, and the order never matters. So the dots, the lights you've tapped an odd number of times, are all that count. From here, the best way takes <span className="num">{tip.left}</span> more press{tip.left === 1 ? '' : 'es'}.</p>
                {hintLevel >= 2 && <p>One of those presses is in row {tip.row + 1} (shaded).</p>}
                {hintLevel >= 3 && <p>Tap the ringed light.</p>}
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      <Strategy mode="glow">
        <p className="mt-2 font-semibold leading-relaxed text-body">Each light only cares whether it has been flipped an odd or even number of times. That's counting mod 2: two flips cancel. So the order you press in never matters, and pressing a cell twice is wasted. A best solution is just a set of cells, each pressed once.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Chase them down: for every awake light in a row, tap the one directly below it. That clears the row without touching anything above. Repeat to the bottom. Whatever is left on the last row tells you which top-row cells to press first; then chase again. Par is the fewest presses that can possibly work.</p>
      </Strategy>
    </div>
  )
}

/** Pi's solve, one press at a time, with what it is doing and why. */
function DemoPanel({ demo, n, par, onPlay, onStep, onBack, onRestart }: { demo: Demo; n: number; par: number; onPlay: () => void; onStep: () => void; onBack: () => void; onRestart: () => void }) {
  const yours = demo.from.presses, pi = demo.steps.length, total = yours + pi
  const done = demo.i >= demo.steps.length
  const next = done ? null : demo.steps[demo.i]
  const seeds = demo.steps.filter(s => s.kind === 'seed').length
  let say: ReactNode
  if (done) say = <>All asleep! From your board Pi needed <b className="num">{pi}</b> press{pi === 1 ? '' : 'es'}, the fewest possible from there. Your <b className="num">{yours}</b> plus Pi's <b className="num">{pi}</b> make <b className="num">{total}</b>; {total <= par ? <>that's par, so you were on a best path all along!</> : <>par from the start is <b className="num">{par}</b>, so a shorter way exists.</>} Go back and chase them down yourself.</>
  else if (demo.i === 0) say = <>Pi starts from your board. Its trick: once the top row is decided, every other press is forced. So Pi tried all <b className="num">{demo.tried}</b> ways to press the top row, chased down each row for each, and <b className="num">{demo.working}</b> of them put everyone to sleep. It plays the shortest: <b className="num">{pi}</b> press{pi === 1 ? '' : 'es'}{seeds === 0 ? ', none in the top row' : ''}.</>
  else if (next!.kind === 'seed') say = <>Top row first: Pi taps the lights it chose ({seeds} in all).</>
  else { const r = Math.floor(next!.pos / n); say = <>Now chase. Row {r} has awake lights, so tap the one right under each. Row {r} falls asleep and stays asleep: nothing below can reach it.</> }
  return (
    <div className="mt-3" aria-live="polite">
      <Card tone="sky" className="flex items-start gap-3 text-sm font-bold">
        <Mascot mood={done ? 'party' : demo.i === 0 ? 'explain' : 'focus'} size={56} />
        <p className="flex-1 leading-relaxed">{say}</p>
      </Card>
      <div className="mt-3 flex gap-3">
        {done ? <>
          <Btn tone="mint" onClick={onBack} className="flex-1 whitespace-nowrap px-3 text-base">Back to my board</Btn>
          <Btn tone="violet" onClick={onRestart} className="flex-1 whitespace-nowrap px-3 text-base">Start over</Btn>
        </> : <>
          <Btn tone="white" onClick={onPlay} className="flex-1 px-3 text-base">{demo.playing ? 'Pause' : 'Play'}</Btn>
          <Btn tone="white" onClick={onStep} disabled={demo.playing} className="flex-1 px-3 text-base">Step</Btn>
          <Btn tone="violet" onClick={onBack} className="flex-1 px-3 text-base">Stop</Btn>
        </>}
      </div>
    </div>
  )
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** A number that gives a little springy bump each time it changes. */
function Bump({ value }: { value: number }) {
  return <motion.span key={value} className="inline-block" initial={{ scale: 1.35, y: -2 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>{value}</motion.span>
}

function Stat({ label, face, side, ink, text, children }: { label: string; face: string; side: string; ink: string; text: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-1.5 text-xl font-bold tabular-nums" style={{ color: text }}>{typeof children === 'number' ? <Bump value={children} /> : children}</div>
    </div>
  )
}
