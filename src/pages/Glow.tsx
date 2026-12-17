import { useEffect, useId, useState, type CSSProperties, type ReactNode } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import { HoldBtn } from '../components/PuzzleKit'
import { AnimatePresence, motion } from 'motion/react'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, chasePlan, hint as hintFrom, isDark, litCount, loopBack, par, press, reach, scramble, SIZES, xpForSolve, type ChaseStep, type Size } from '../lib/glow'
import Mascot from '../components/Mascot'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'
import './glow.css'

/** `seen` is every board of this attempt (the start first), to spot a player going round in circles; `odd` marks the bulbs pressed an odd number of times. */
interface Game { n: Size; start: number[]; board: number[]; par: number; presses: number; startedAt: number | null; last: number | null; seen: number[][]; odd: number[] }
const newGame = (n: Size): Game => {
  const board = scramble(Math.random, n)
  return { n, start: board, board, par: par(board, n)!, presses: 0, startedAt: null, last: null, seen: [board], odd: Array(n * n).fill(0) }
}

/** How long a spark takes to reach a neighbour; the neighbour switches as it lands (matches --glow-land in glow.css). */
const LAND_MS = 170
/** Pi's solve: one press every DEMO_MS, after a longer first pause to read how it chose the top row. */
/** When the goodnight face forms after a solve (matches the delays on .won in glow.css). */
const FACE_MS = 800
const DEMO_MS = 950, DEMO_FIRST_MS = 1800
/** Pi's solve from `from`, the game exactly as the player left it, so Stop can hand it back. */
interface Demo { steps: ChaseStep[]; i: number; tried: number; working: number; playing: boolean; from: Game }
/** A first visit opens on 3×3; after that, the last size you picked. */
const SIZE_KEY = 'mathme:glow:size'

const pct = (x: number) => `${x * 100}%`
/** Spark direction class for a neighbour 1 to the right or left (up and down depend on the board size). */
const DIR: Record<number, string> = { 1: 'R', [-1]: 'L' }

export default function Glow() {
  const d = useData()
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
  // Watching Pi solve the board plays its presses from the start; a solve of this board after that is a helped one.
  const [demo, setDemo] = useState<Demo | null>(null)
  const [watched, setWatched] = useState(false)
  const fresh = (n = g.n) => { tried(); if (n !== g.n) savePref(SIZE_KEY, n); setG(newGame(n)); setWon(null); setCelebrate(false); setHintLevel(0); setLoop(null); setDemo(null); setWatched(false) }
  const [aim, setAim] = useState<number | null>(null)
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
    sfx.tap()
    const level = Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12))
    window.setTimeout(() => (done ? sfx.win() : sfx.correct(level)), LAND_MS)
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
    // A click now, then a chime as the sparks land, pitched higher the darker the board gets.
    sfx.tap(); buzz(15)
    const level = Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12))
    window.setTimeout(() => sfx.correct(level), LAND_MS)
    if (isDark(board)) {
      const ms = t - (next.startedAt ?? t)
      const atPar = next.presses <= g.par && !helped
      const newBest = !helped && setBest(bestKey(g.n), next.presses, true)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: next.presses, xp: xpForSolve(g.n, atPar, newBest), tag: `${g.n}`, par: atPar, helped: hintLevel > 0 || watched })
      // Everyone nods off, then the lights come together as one big face that winks "good job", then the results.
      setWon({ ms, reward, newBest }); window.setTimeout(() => sfx.win(), LAND_MS + 150)
      window.setTimeout(() => sfx.trio(), FACE_MS); window.setTimeout(() => sfx.clink(), FACE_MS + 550)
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
  const parity = g.presses % 2
  const changed = g.last === null ? [] : reach(g.last, n)
  const tip = hintLevel > 0 && !solved && !demo ? hintFrom(g.board, n) : null
  const markOdd = (hintLevel > 0 || demo !== null) && !solved
  // While Pi plays: the next press is ringed, and the band shows the row it is fixing (the top row while choosing it).
  const next = demo && demo.i < demo.steps.length ? demo.steps[demo.i] : null
  const ring = next ? next.pos : tip && hintLevel >= 3 ? tip.cell : null
  const band = next ? (next.kind === 'seed' ? 0 : Math.floor(next.pos / n) - 1) : tip && hintLevel >= 2 ? tip.row : null
  // Threads join each light to the one to its right and the one below. A wire glows while you aim at either end.
  const wires = g.board.flatMap((_, pos) => {
    const r = Math.floor(pos / n), c = pos % n, out: { key: string; hot: boolean; style: CSSProperties }[] = []
    const hot = (q: number) => !solved && aim !== null && (aim === pos || aim === q)
    if (c < n - 1) out.push({ key: `h${pos}`, hot: hot(pos + 1), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), width: pct(1 / n), height: 6, marginTop: -3 } })
    if (r < n - 1) out.push({ key: `v${pos}`, hot: hot(pos + n), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), height: pct(1 / n), width: 6, marginLeft: -3 } })
    return out
  })

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow" sub="Bedtime for the lights! Tap one to flip it and its neighbours: awake ones nod off, sleeping ones wake up. Get them all to sleep in as few taps as you can." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]">{lit} awake · {formatClock(elapsed)}</span>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="PRESSES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text={overPar ? 'var(--color-bad)' : 'light-dark(#8a5a00, #ffc83d)'}>{g.presses}</Stat>
        <Stat label="PAR" face="#22c493" side="#138a66" ink="#0b3d2e" text="light-dark(#0f7a58, #3fd9a6)">{g.par}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="p-4">
        <div className="relative">
        {solved && <div aria-hidden className="glow-bubble">{perfect ? 'Perfect par! Good job!' : 'Good job!'}</div>}
        <div role="group" aria-label={`Lights, ${n} by ${n}, ${lit} awake${solved ? ', all asleep: they make one big face that winks and grins, good job' : ''}`} onPointerLeave={() => setAim(null)}
          className={`glow-board mx-auto aspect-square w-full max-w-md select-none rounded-2xl${solved ? ' won' : ''}`}>
          <span aria-hidden className="glow-moon" />
          <div className="absolute inset-[3%]">
            {band !== null && <span key={`band-${band}`} aria-hidden className="glow-band" style={{ top: pct(band / n), height: pct(1 / n) }} />}
            {wires.map(w => <span key={w.key} aria-hidden className={`glow-wire${w.hot ? ' hot' : ''}`} style={w.style} />)}
            {g.board.map((on, pos) => {
              const r = Math.floor(pos / n), c = pos % n
              const hit = changed.includes(pos), pressed = pos === g.last
              let cls = `glow-bulb ${on ? 'on' : 'off'}`
              if (hit) cls += ` ${on ? 'ign' : 'out'}${parity} ${pressed ? `press${parity}` : 'late'}`
              if (!solved && pos === aim) cls += ' aim'
              const big = solved ? bigPart(n, pos) : null
              if (big) cls += ' win' + big.cls
              if (pos === ring) cls += ' hint'
              return (
                <div key={`${n}-${pos}`} className="glow-slot" style={{ left: pct(c / n), top: pct(r / n), width: pct(1 / n), height: pct(1 / n) }}>
                  <button type="button" className={cls} onClick={() => tap(pos)} disabled={solved || demo !== null}
                    style={{ '--d': `${-((pos * 0.37) % 1.6).toFixed(2)}s`, ...(big ? { '--lift': `${big.lift * 100}%`, animationDelay: `${(r + c) * 60 + LAND_MS}ms` } : {}) } as CSSProperties}
                    onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }}
                    onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                    aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'awake' : 'asleep'}${markOdd && g.odd[pos] ? ', tapped an odd number of times' : ''}${pos === ring ? (demo ? ', Pi taps this next' : ', hint: press this') : ''}`} aria-pressed={!!on}>
                    <span className="fly-hop"><span className="fly-bob"><Face /></span></span>
                    <span aria-hidden className="fly-say fly-pop">!</span><span aria-hidden className="fly-say fly-z">z</span>
                    {markOdd && g.odd[pos] === 1 && <span className="glow-mark" />}
                  </button>
                </div>
              )
            })}
            {solved && BIG_FACE[n] && (() => { const w = BIG_FACE[n].eyes[1]; return (
              <span aria-hidden className="glow-sparkle" style={{ left: pct((w % n + 0.72) / n), top: pct(Math.max(0.02, Math.floor(w / n) - 0.05) / n) }}>✦</span>
            ) })()}
            {g.last !== null && changed.filter(q => q !== g.last).map(q => (
              <span key={`${g.presses}-${q}`} aria-hidden className={`glow-spark ${DIR[q - g.last!] ?? (q - g.last! === n ? 'D' : 'U')}${parity}`}
                style={{ left: pct((g.last! % n) / n), top: pct(Math.floor(g.last! / n) / n), width: pct(1 / n), height: pct(1 / n) }} />
            ))}
          </div>
        </div>
        </div>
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

/** One light: a round glowing blob with a tiny face (dot eyes and a smile awake, closed eyes asleep) that cross-fade. Colours come from CSS. */
function Face() {
  const halo = useId()
  return (
    <svg className="fly" viewBox="0 0 100 100" aria-hidden>
      <defs>
        <radialGradient id={halo}><stop offset="0" stopColor="#fff3a6" stopOpacity=".9" /><stop offset=".55" stopColor="#ffc83d" stopOpacity=".35" /><stop offset="1" stopColor="#ffc83d" stopOpacity="0" /></radialGradient>
      </defs>
      <circle className="fly-halo" cx="50" cy="52" r="50" fill={`url(#${halo})`} />
      <circle className="fly-side" cx="50" cy="56" r="34" />
      <circle className="fly-body" cx="50" cy="51" r="34" />
      <ellipse className="fly-shine" cx="37" cy="35" rx="7" ry="4.5" transform="rotate(-30 37 35)" />
      <g className="fly-awake">
        <g className="fly-eyes"><circle className="fly-ink" cx="41" cy="50" r="4.2" /><circle className="fly-ink" cx="59" cy="50" r="4.2" /></g>
        <path className="fly-line" d="M45 59 Q50 64 55 59" />
      </g>
      <g className="fly-asleep">
        <path className="fly-line" d="M36 51 Q41 55 46 51" /><path className="fly-line" d="M54 51 Q59 55 64 51" />
      </g>
    </svg>
  )
}

/**
 * The "good job" face: once every light is asleep, some of them become one big
 * face across the board (the rest dim). The first eye stays open, the second
 * winks with a sparkle, and the mouth grins and bounces. `lift` raises a mouth
 * light, in its own heights, to bend the grin.
 */
const BIG_FACE: Record<number, { eyes: number[]; mouth: [number, number][] }> = {
  3: { eyes: [0, 2], mouth: [[6, -0.3], [7, 0], [8, -0.3]] },
  4: { eyes: [0, 3], mouth: [[8, 0], [11, 0], [13, 0], [14, 0]] },
  5: { eyes: [6, 8], mouth: [[15, 0], [19, 0], [21, 0], [22, 0], [23, 0]] },
}
function bigPart(n: number, pos: number): { cls: string; lift: number } {
  const f = BIG_FACE[n]
  if (!f) return { cls: ' big-rest', lift: 0 }
  if (pos === f.eyes[0]) return { cls: ' big-eye', lift: 0 }
  if (pos === f.eyes[1]) return { cls: ' big-wink', lift: 0 }
  const m = f.mouth.find(([p]) => p === pos)
  return m ? { cls: ' big-mouth', lift: m[1] } : { cls: ' big-rest', lift: 0 }
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Stat({ label, face, side, ink, text, children }: { label: string; face: string; side: string; ink: string; text: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-1.5 text-xl font-bold tabular-nums" style={{ color: text }}>{children}</div>
    </div>
  )
}
