import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import { CantBtn, HoldBtn, parResult, useRetry } from '../components/PuzzleKit'
import { wrongClaimMsg } from '../lib/puzzle'
import GlowHowTo from '../components/GlowHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { AnimatePresence, motion } from 'motion/react'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, canBeUnclearable, chasePlan, deal, goodnight, hint as hintFrom, isDark, litCount, loopBack, par, press, proof, SIZES, starsFor, xpForBoard, type ChaseStep, type Size } from '../lib/glow'
import Mascot from '../components/Mascot'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import GlowBoard, { FACE_MS, LAND_MS } from '../components/GlowBoard'
import { PLACES, type Place } from '../components/glowArt'
import { seenAt } from '../components/glowShow'

/** `seen` is every board of this attempt (the start first), to spot a player going round in circles; `odd` marks the bulbs pressed an odd number of times. `par` is null on a board that can't be cleared (4×4 and 5×5 deal some). */
interface Game { n: Size; start: number[]; board: number[]; par: number | null; presses: number; startedAt: number | null; last: number | null; seen: number[][]; odd: number[]; deal: number; /** Where these windows turn out to be, once everyone is asleep. */ place: Place }
/** The next place to be found: each solve moves it on, so the board after always hides another one. */
const PLACE_KEY = 'mathme:glow:place'
/** Counts boards dealt, so each new board's windows pop in (a restart keeps the same deal). */
let deals = 0
const newGame = (n: Size): Game => {
  const board = deal(Math.random, n)
  return { n, start: board, board, par: par(board, n), presses: 0, startedAt: null, last: null, seen: [board], odd: Array(n * n).fill(0), deal: ++deals, place: loadPref(PLACE_KEY, PLACES[0], PLACES) }
}

/** Full marks after a proof, in the music box's own voice. */
const VOICE = { perfect: () => sfx.glowRest(true) }

/** Pi's solve: one press every DEMO_MS, after a longer first pause to read how it chose the top row. */
const DEMO_MS = 950, DEMO_FIRST_MS = 1800
/** Pi's solve from `from`, the game exactly as the player left it, so Stop can hand it back. No steps means no top row worked: the board can't be cleared. */
interface Demo { steps: ChaseStep[]; i: number; tried: number; working: number; playing: boolean; from: Game }
/** A first visit opens on 3×3; after that, the last size you picked. */
const SIZE_KEY = 'mathme:glow:size'
/** How long after the last tap a tap on the board can skip the ending. */
const SKIP_MS = 900


export default function Glow() {
  const d = useData()
  // How to play: opens by itself on a first visit to an unplayed Glow, and from the "?" after that.
  const help = useHowTo('glow')
  const [g, setG] = useState(() => newGame(loadPref(SIZE_KEY, 3, SIZES)))
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean; stars: number }>(null)
  // A right "Can't be done": the quiet pattern that proves it, shaded on the board until the player collects.
  const [proved, setProved] = useState<null | { cells: number[]; awake: number }>(null)
  // A wrong "Can't be done" spends the button and caps the stars (the kit's rule).
  const [wrongClaim, setWrongClaim] = useState(false)
  const [claimMsg, setClaimMsg] = useState('')
  const [celebrate, setCelebrate] = useState(false)
  const solved = won !== null || proved !== null
  // The ending is a few seconds long, so leaving the page stops it.
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const skip = useRef<(() => void) | null>(null)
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
  const fresh = (n = g.n) => { tried(); if (n !== g.n) savePref(SIZE_KEY, n); setG(newGame(n)); setWon(null); setProved(null); setWrongClaim(false); setClaimMsg(''); setCelebrate(false); setHintLevel(0); setLoop(null); setDemo(null); setWatched(false) }
  const atStart = (x: Game): Game => ({ ...x, board: x.start, presses: 0, startedAt: null, last: null, seen: [x.start], odd: Array(x.n * x.n).fill(0) })
  const retry = useRetry(g.start, () => { setG(atStart(g)); setWon(null); setWrongClaim(false); setClaimMsg(''); setCelebrate(false); setHintLevel(0); setLoop(null); setDemo(null); setWatched(false) })
  const restart = () => { sfx.tap(); tried(); setLoop(null); setDemo(null); setG(atStart(g)) }
  // Pi carries on from the board as it is now, not from the start: it shows the way out of where you are.
  // On a board that can't be cleared, Pi's search is the proof: every top row tried, none ends dark.
  const watch = () => {
    const plan = chasePlan(g.board, g.n) ?? { steps: [], tried: 1 << g.n, working: 0 }
    markTried('glow'); sfx.aim(); buzz(10)
    setWatched(true); setLoop(null)
    setDemo({ ...plan, i: 0, playing: plan.steps.length > 0, from: g })
  }
  const backToMine = () => { if (!demo) return; sfx.tap(); setG(demo.from); setDemo(null) }
  // Pi's presses: the same sparks and notes as yours, but no score, clock or loop check.
  const demoStep = () => {
    if (!demo || demo.i >= demo.steps.length) return
    const pos = demo.steps[demo.i].pos, board = press(g.board, g.n, pos)!
    const odd = g.odd.slice(); odd[pos] ^= 1
    setG({ ...g, board, presses: g.presses + 1, last: pos, odd })
    const done = demo.i + 1 === demo.steps.length
    setDemo({ ...demo, i: demo.i + 1, playing: demo.playing && !done })
    sfx.glowTap(Math.floor(pos / g.n), pos % g.n, g.n, board[pos] === 1)
    window.setTimeout(() => sfx.glowLand(), LAND_MS)
  }
  useEffect(() => {
    if (!demo?.playing || demo.i >= demo.steps.length) return
    const id = window.setTimeout(demoStep, demo.i === 0 ? DEMO_FIRST_MS : DEMO_MS)
    return () => clearTimeout(id)
  }, [demo, g.board])
  const takeHint = () => { markTried('glow'); sfx.aim(); buzz(10); setHintLevel(h => Math.min(3, h + 1)) }
  // Only the last step (a single press, or on a board that can't be cleared the conclusion) caps the stars; seeing the mod 2 idea or where to look still leaves the thinking to you.
  const helped = hintLevel >= 3 || watched
  const capped = helped || wrongClaim || retry.seen
  // "Can't be done": right, and the proof shows on the board; wrong, and the board carries on with the stars capped.
  const claimCant = () => {
    if (solved || demo || wrongClaim) return
    markTried('glow')
    const ms = g.startedAt === null ? 0 : performance.now() - g.startedAt
    if (g.par === null) {
      const p = proof(g.board, g.n)!
      const stars = starsFor(0, null, capped)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: g.presses, xp: xpForBoard(g.n, stars), paid: retry.paid, tag: `${g.n}`, stars, proved: true, helped: hintLevel > 0 || capped })
      setProved(p); setWon({ ms, reward, newBest: false, stars }); setLoop(null)
      sfx.glowProved(); buzz(30)
    } else {
      sfx.wrong(); buzz(60); setWrongClaim(true); setLoop(null)
      setClaimMsg(wrongClaimMsg(par(g.board, g.n), 'press'))
    }
  }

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
    if (back !== null) window.setTimeout(() => sfx.glowCircle(), LAND_MS)
    // The bulb's own note now (glow-2), up if it wakes and down if it falls asleep, then a tick as the sparks land.
    sfx.glowTap(Math.floor(pos / g.n), pos % g.n, g.n, board[pos] === 1); buzz(15)
    window.setTimeout(() => sfx.glowLand(), LAND_MS)
    if (isDark(board) && g.par !== null) {
      const ms = t - (next.startedAt ?? t)
      const stars = starsFor(next.presses, g.par, capped)
      const atPar = next.presses <= g.par && !capped
      const newBest = !capped && setBest(bestKey(g.n), next.presses, true)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: next.presses, xp: xpForBoard(g.n, stars), paid: retry.paid, tag: `${g.n}`, stars, par: atPar, helped: hintLevel > 0 || capped })
      // Everyone nods off, then the faces wink "good job" in a wave, and the bulbs that counted sing their notes again as it reaches them (the encore), slower and slower like a music box winding down. It comes to rest, then the results.
      setWon({ ms, reward, newBest, stars })
      const { notes, rest } = goodnight(next.odd, g.n), full = stars === 3
      notes.forEach(x => later(() => sfx.glowNight(Math.floor(x.pos / g.n), x.pos % g.n, g.n, x.left), FACE_MS + x.ms))
      savePref(PLACE_KEY, PLACES[(PLACES.indexOf(g.place) + 1) % PLACES.length])
      later(() => buzz(40), FACE_MS)
      // The last chord, once: when the wave comes to rest, or when a tap cuts the ending short.
      let rung = false
      const chord = () => { if (rung) return; rung = true; sfx.glowRest(full); buzz(20) }
      later(chord, FACE_MS + rest)
      // The camera pulls back while they wink, and there is a moment to look at the place before the results.
      later(() => setCelebrate(true), FACE_MS + seenAt(rest) * 1000 + (full ? 1700 : 1100))
      // A tap skips the rest, but not the tap that comes a blink too late.
      skip.current = () => { if (performance.now() - t < SKIP_MS) return; timers.current.forEach(clearTimeout); chord(); setCelebrate(true) }
    }
  }

  const best = d.best[bestKey(g.n)]
  const atPar = g.par !== null && g.presses <= g.par
  const perfect = atPar && !capped
  if (won && celebrate && proved) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} voice={VOICE} reward={won.reward} mood={won.stars === 3 ? 'party' : 'proud'} party kicker={`${g.n}×${g.n} GLOW · PROVED`} headline="Can't be done!"
      sub={`Every press flips an even number of the ${proved.cells.length} shaded lights, so how many of them are awake only ever changes by 2 or 0. It started odd (${proved.awake}), so it can never reach 0.`}
      onAgain={() => fresh()} againLabel="Next board"
      tiles={<>
        <PopTile label="PRESSES" tone="sun">–</PopTile>
        <PopTile label="PAR" tone="mint">–</PopTile>
        <PopTile label="STARS" tone="sky">{won.stars}/3</PopTile>
      </>} />
  )
  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang reward={won.reward} mood={perfect ? 'party' : 'proud'} party kicker={`${g.n}×${g.n} GLOW · ALL ASLEEP`} headline={perfect ? 'Perfect par!' : 'Sweet dreams!'}
      sub={perfect ? `Everyone asleep in the fewest presses possible: ${g.par}.` : atPar ? `Par with help. Try the next one on your own!` : won.stars === 2 ? `Par was ${g.par}, so close! Can you find the shorter way?` : `Par was ${g.par}. Can you find the shorter way?`}
      onAgain={() => fresh()} againLabel="Next board"
      {...parResult({ moves: g.presses, par: g.par, stars: won.stars, xp: xpForBoard(g.n, won.stars), unit: 'press', seen: watched }, retry)}
      tiles={<>
        <PopTile label="PRESSES" tone="sun">{g.presses}</PopTile>
        <PopTile label="PAR" tone="mint">{g.par}</PopTile>
        <PopTile label="STARS" tone="sky">{won.stars}/3</PopTile>
      </>} />
  )

  const n = g.n
  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const lit = litCount(g.board)
  // On 4×4 and 5×5 some boards can't be cleared, so par stays hidden until the board ends: showing it would give the answer away.
  const mayBeStuck = canBeUnclearable(n)
  const hidePar = mayBeStuck && !solved
  const overPar = !hidePar && g.par !== null && g.presses > g.par
  const tip = hintLevel > 0 && !solved && !demo ? hintFrom(g.board, n) : null
  const stuckProof = hintLevel > 0 && !solved && !demo && g.par === null ? proof(g.board, n) : null
  const markOdd = (hintLevel > 0 || demo !== null) && !solved
  // While Pi plays: the next press is ringed, and the band shows the row it is fixing (the top row while choosing it).
  const next = demo && demo.i < demo.steps.length ? demo.steps[demo.i] : null
  const ring = next ? next.pos : tip && hintLevel >= 3 ? tip.cell : null
  const band = next ? (next.kind === 'seed' ? 0 : Math.floor(next.pos / n) - 1) : tip && hintLevel >= 2 ? tip.row : null
  const counted = g.odd.flatMap((v, i) => (v ? [i] : []))
  const shade = proved ? proved.cells : stuckProof && hintLevel >= 2 ? stuckProof.cells : null
  return (
    <div className="mx-auto max-w-xl">
      <AnimatePresence>{help.open && <GlowHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Glow" sub="Every window is a light. Put everyone to sleep in as few taps as you can." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]"><Bump value={lit} /> awake · {formatClock(elapsed)}</span>
      </div>
      {mayBeStuck && <p className="-mt-2 mb-3 text-center text-sm font-bold text-muted">Some {n}×{n} boards can't be cleared. Spot one and tap Can't be done.</p>}
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="PRESSES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text={overPar ? 'var(--color-bad)' : 'light-dark(#8a5a00, #ffc83d)'}>{g.presses}</Stat>
        <Stat label="PAR" face="#22c493" side="#138a66" ink="#0b3d2e" text="light-dark(#0f7a58, #3fd9a6)">{hidePar ? '?' : g.par ?? '–'}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="p-4">
        <GlowBoard n={n} board={g.board} last={g.last} presses={g.presses} solved={solved} perfect={perfect}
          counted={counted} rest={goodnight(g.odd, n).rest} place={g.place} circle={loop?.key ?? null} held={help.open} onSkip={proved ? undefined : () => skip.current?.()}
          ring={ring} ringLabel={demo ? 'Pi taps this next' : 'hint: press this'} band={band} odd={markOdd ? g.odd : null} shade={shade}
          deal={g.deal} onTap={tap} disabled={solved || demo !== null} />
        <div className="mt-5 flex gap-3">
          <Btn tone="white" onClick={restart} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved || g.presses === 0}>
            <Icon name="back" size={20} className="mr-1 inline" />Restart
          </Btn>
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New board
          </Btn>
          {mayBeStuck && <CantBtn className="flex-1" disabled={solved || demo !== null || wrongClaim} onClick={claimCant} />}
        </div>
        {proved && <ProofPanel n={n} cells={proved.cells.length} awake={proved.awake} onCollect={() => setCelebrate(true)} />}
        {proved ? null : demo ? <DemoPanel demo={demo} n={n} par={g.par}
          onPlay={() => setDemo({ ...demo, playing: !demo.playing })} onStep={demoStep}
          onBack={backToMine} onRestart={restart} /> : (
          <div className="mt-3 flex gap-3">
            <HoldBtn onDone={takeHint} disabled={solved || g.presses === 0 || hintLevel >= 3}>
              {g.presses === 0 && hintLevel === 0 ? 'Hints after 1 press' : hintLevel === 0 ? 'Hold for a hint' : hintLevel === 1 ? 'Hold: where to look' : hintLevel === 2 ? 'Hold: last hint (max 2 stars)' : 'No more hints'}
            </HoldBtn>
            <HoldBtn onDone={watch} disabled={solved || g.presses === 0}>
              {g.presses === 0 ? 'Pi solves after 1 press' : 'Hold: watch Pi solve (max 2 stars)'}
            </HoldBtn>
          </div>
        )}
        <AnimatePresence mode="popLayout">
          {demo || proved ? null : claimMsg && !solved ? (
            <motion.div key="claim" initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 28 }} className="mt-3" aria-live="polite">
              <Card tone="coral" className="text-center text-sm font-bold">{claimMsg}</Card>
            </motion.div>
          ) : loop && !solved ? (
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
          {(tip || stuckProof) && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3">
              <Card tone="sun" className="grid gap-1 text-sm font-bold">
                {/* The first step reads the same on every 4×4 and 5×5 board, so it never gives away whether this one can be cleared. */}
                <p>Tapping a light twice is the same as not tapping it, and the order never matters. So the dots, the lights you've tapped an odd number of times, are all that count.{tip && !mayBeStuck && <> From here, the best way takes <span className="num">{tip.left}</span> more press{tip.left === 1 ? '' : 'es'}.</>}</p>
                {tip && hintLevel >= 2 && <p>{mayBeStuck && <>From here, the best way takes <span className="num">{tip.left}</span> more press{tip.left === 1 ? '' : 'es'}. </>}One of them is in row {tip.row + 1} (shaded).</p>}
                {tip && hintLevel >= 3 && <p>Tap the ringed light.</p>}
                {stuckProof && hintLevel >= 2 && <p>Look at the shaded lights. Whatever you press, it flips an even number of them: 0, 2 or 4.</p>}
                {stuckProof && hintLevel >= 3 && <p>So how many shaded lights are awake only ever changes by an even amount. Right now it's <span className="num">{stuckProof.awake}</span>, an odd number, and all asleep would need 0.</p>}
              </Card>
            </motion.div>
          )}
        </AnimatePresence>
      </Card>
      <Strategy mode="glow">
        <p className="mt-2 font-semibold leading-relaxed text-body">Each light only cares whether it has been flipped an odd or even number of times. That's counting mod 2: two flips cancel. So the order you press in never matters, and pressing a cell twice is wasted. A best solution is just a set of cells, each pressed once.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On 4×4 and 5×5 some boards can never go dark. There, a few sets of presses change nothing at all (on 4×4, one is a ring of 8). Any single press flips an even number of that set's lights, so how many of them are awake stays odd or stays even forever. If it's odd, 0 is out of reach: that's when to tap Can't be done.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Chase them down: for every awake light in a row, tap the one directly below it. That clears the row without touching anything above. Repeat to the bottom. Whatever is left on the last row tells you which top-row cells to press first; then chase again. Par is the fewest presses that can possibly work.</p>
      </Strategy>
    </div>
  )
}

/** Pi's solve, one press at a time, with what it is doing and why. */
function DemoPanel({ demo, n, par, onPlay, onStep, onBack, onRestart }: { demo: Demo; n: number; par: number | null; onPlay: () => void; onStep: () => void; onBack: () => void; onRestart: () => void }) {
  const yours = demo.from.presses, pi = demo.steps.length, total = yours + pi
  const done = demo.i >= demo.steps.length
  const next = done ? null : demo.steps[demo.i]
  const seeds = demo.steps.filter(s => s.kind === 'seed').length
  let say: ReactNode
  if (pi === 0) say = <>Pi tried all <b className="num">{demo.tried}</b> ways to press the top row and chased down every row for each. Not one of them puts everyone to sleep, and every solution starts that way, so this board can't be cleared. Go back and tell Pi so.</>
  else if (done) say = <>All asleep! From your board Pi needed <b className="num">{pi}</b> press{pi === 1 ? '' : 'es'}, the fewest possible from there. Your <b className="num">{yours}</b> plus Pi's <b className="num">{pi}</b> make <b className="num">{total}</b>; {par !== null && total <= par ? <>that's par, so you were on a best path all along!</> : <>par from the start is <b className="num">{par}</b>, so a shorter way exists.</>} Go back and chase them down yourself.</>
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
          {pi > 0 && <Btn tone="violet" onClick={onRestart} className="flex-1 whitespace-nowrap px-3 text-base">Start over</Btn>}
        </> : <>
          <Btn tone="white" onClick={onPlay} className="flex-1 px-3 text-base">{demo.playing ? 'Pause' : 'Play'}</Btn>
          <Btn tone="white" onClick={onStep} disabled={demo.playing} className="flex-1 px-3 text-base">Step</Btn>
          <Btn tone="violet" onClick={onBack} className="flex-1 px-3 text-base">Stop</Btn>
        </>}
      </div>
    </div>
  )
}

/** The reveal after a right "Can't be done": the shaded quiet pattern and why it proves the board can't go dark. */
function ProofPanel({ n, cells, awake, onCollect }: { n: number; cells: number; awake: number; onCollect: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }} className="mt-3" aria-live="polite">
      <Card tone="mint" className="flex items-start gap-3 text-sm font-bold">
        <Mascot mood="aha" size={56} />
        <div className="flex-1 leading-relaxed">
          <p>Right, it can't be done! Pressing all {cells} shaded spots at once changes nothing on this {n}×{n} board, and that means any one press flips an even number of the shaded lights.</p>
          <p className="mt-1">So the awake count among them only goes up or down by 2 (or stays). It's <b className="num">{awake}</b> now, odd, and all asleep needs 0.</p>
        </div>
      </Card>
      <Btn tone="mint" onClick={onCollect} className="mt-3 w-full">Collect</Btn>
    </motion.div>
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
