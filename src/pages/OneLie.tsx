import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import OneLieHowTo, { type Extra } from '../components/OneLieHowTo'
import OneLieRoads from '../components/OneLieRoads'
import { Candy, DASH_S, Lamps, PiStage, RoomCard, SnakePath, snakeAt, Stamp } from '../components/OneLiePieces'
import {
  aliveIn, ALL_LEVELS, answer, bestAsk, damage, generate, hits, HOT, levelKey, liesAt, lineFor, livesOf, pokeLine, RULES, starsFor, upTo, wasted, xpForBoard,
  type Ask, type Board, type Level, type Twist,
} from '../lib/onelie'
import { gaveMove, HINT_STEPS } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * One Lie, the "Shields" design. Pi has a number and may lie once. Drag or tap
 * to pick numbers and ask "is it one of these?". Pi's answer slams down as a
 * stamp and ripples over the board: every number it doesn't fit loses its
 * shell, and one without a shell pops into a ghost. One left standing means
 * Pi is cornered: the card turns over, the lie's lamp owns up and Pi's nose
 * grows. Out of questions, and Pi makes a run for it. On Two lies every number
 * wears a second, gold shell. With Runs only on, the numbers sit along a snake
 * and a question is a run of neighbours, picked by its two ends. The rules, Pi's answers
 * and the exact solver live in src/lib/onelie.ts.
 */

const LEVEL_KEY = 'mathme:onelie:level', RUNS_KEY = 'mathme:onelie:runs'
/** Which rules a How to play sheet explains; each opens by itself the first time its rules come up. */
const seenKey = (k: Extra) => `mathme:onelie:seen:${k}`

export default function OneLie() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', ALL_LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, { sizes, traps, lies } = RULES[level]
  const [runs, setRuns] = useState(() => loadPref(RUNS_KEY, 0, [0, 1]) === 1)
  const help = useHowTo('onelie')
  // The two extra rules have short sheets of their own.
  const [extra, setExtra] = useState<readonly Extra[]>([])
  const firstTime = (k: Extra) => { if (loadPref(seenKey(k), 0, [0, 1])) return; savePref(seenKey(k), 1); setExtra([k]) }
  // The same board under the other rule: its par doesn't change.
  const flip = () => { savePref(RUNS_KEY, runs ? 0 : 1); setRuns(!runs); setRound(r => r + 1); if (!runs) firstTime('runs') }
  return <>
    <Game key={round} board={board} twist={{ lies, runs }} kicker={`${level.toUpperCase()} · NUMBER ${n}`} onHelp={() => (lies === 2 || runs ? setExtra([...(lies === 2 ? ['two' as const] : []), ...(runs ? ['runs' as const] : [])]) : help.show())} paused={help.open || extra.length > 0} onNext={() => deal(level, false)}
      picker={<LevelBar tight levels={ALL_LEVELS} level={level} onLevel={l => { deal(l, true); if (RULES[l].lies === 2) firstTime('two') }} newLabel="New board" tone="pink" onNew={() => { markTried('onelie'); deal(level, false) }}
        info={<><span className="whitespace-nowrap">{traps ? "Some can't be done" : `${sizes[0]}–${sizes[sizes.length - 1]} numbers`}</span><Chip on={runs} tone="lilac" onClick={flip}><span className="whitespace-nowrap">Runs only</span></Chip></>} />} />
    <AnimatePresence>{help.open && <OneLieHowTo onClose={help.close} />}
      {extra.length > 0 && !help.open && <OneLieHowTo key="extra" about={extra} onClose={() => setExtra([])} />}</AnimatePresence>
  </>
}

type Phase = 'ask' | 'thinking' | 'caught' | 'escaped' | 'proved'

function Game({ board, twist, kicker, onHelp, paused, onNext, picker }: { board: Board; twist: Twist; kicker: string; onHelp: () => void; paused: boolean; onNext: () => void; picker: ReactNode }) {
  const { N, q, par, level } = board, { lies, runs } = twist
  const reduce = !!useReducedMotion()
  const [log, setLog] = useState<Ask[]>([])
  const [sel, setSel] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('ask')
  const [say, setSay] = useState(`I have a number from 1 to ${N}. You get ${q} questions, and I may lie ${lies === 2 ? 'twice' : 'once'}!`)
  const [big, setBig] = useState<'yes' | 'no' | null>(null)
  const [stamp, setStamp] = useState<{ yes: boolean; k: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [claimed, setClaimed] = useState(false)
  const [nudge, setNudge] = useState<number[]>([])
  const [unmasked, setUnmasked] = useState(0)
  const [dash, setDash] = useState(0)
  const [blink, setBlink] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const nums = upTo(N), alive = aliveIn(N, log, lies), left = q - log.length
  const rattled = log.length > 0 && alive.length <= HOT
  const over = phase === 'caught' || phase === 'escaped' || phase === 'proved', busy = phase !== 'ask'
  const winner = phase === 'caught' ? alive[0] : null, told = winner !== null ? liesAt(winner, log).slice(0, unmasked) : []
  const [pi, react] = usePi(phase === 'thinking' ? 'think' : phase === 'escaped' ? 'smug' : phase === 'proved' ? 'dizzy' : rattled ? 'nervous' : log.length ? 'smug' : 'idle')
  const capped = claimed || gaveMove(hint)

  const started = useRef<number | null>(null)
  const pokes = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(log.length > 0 && !celebrate)

  // Now and then one candy blinks, so the board feels alive.
  useEffect(() => {
    if (reduce) return
    const id = window.setInterval(() => { setBlink(1 + Math.floor(Math.random() * N)); later(130, () => setBlink(0)) }, 1100)
    return () => clearInterval(id)
  }, [N, reduce])

  const finish = (proved: boolean, asked: number) => {
    const stars = starsFor(asked, proved ? null : par, capped)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('onelie', { correct: 1, attempted: 1, durationMs: ms, score: asked, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...(proved ? { proved: true } : { par: asked === par && !capped }) })
    setWon({ reward, stars })
  }

  function ask() {
    if (busy || !sel.length) return
    if (wasted(N, log, sel, lies)) { sfx.bump(); buzz(20); react('shrug'); setBig(null); setSay('That’s all of them! Of course it is. Leave some out.'); return }
    started.current ??= performance.now()
    setPhase('thinking'); setSay('Hmm…'); setBig(null); setNudge([]); sfx.ponder()
    later(reduce ? 0 : 420, () => {
      const yes = answer(N, log, sel, Math.random, twist), next = [...log, { set: sel, yes }]
      const { crack, pop } = damage(N, log, sel, yes, lies), now = aliveIn(N, next, lies)
      setLog(next); setSel([]); setStamp({ yes, k: next.length }); setBig(yes ? 'yes' : 'no')
      sfx.hoot(3, yes); buzz(pop ? 30 : 12)
      if (crack) later(120, () => sfx.shell(crack))
      if (pop) later(180, () => sfx.pop(Math.min(pop, 12)))
      later(560, () => setStamp(null))
      if (now.length === 1) return corner(next, now[0])
      if (next.length === q) return escape(now.length)
      setPhase('ask'); setSay(lineFor(yes, now.length, next.length - 1))
      if (pop >= 2) react('oops')
    })
  }

  /** One number left: Pi gulps, the card turns over, then the lie comes out and so does the nose. */
  function corner(all: Ask[], n: number) {
    const at = liesAt(n, all)
    setPhase('caught'); setSay('Gulp!'); react('oops'); finish(false, all.length)
    later(reduce ? 0 : 650, () => { sfx.piCaught(); setBig(null); setSay(`You got me! It’s ${n}.`); if (!reduce) blast(0.7) })
    later(reduce ? 500 : 1650, () => {
      setUnmasked(1); buzz(40)
      if (at.length) { sfx.fib(); setSay(`And I lied on question ${at[0] + 1}. Oh no, my nose!`) } else { sfx.correct(6); react('proud'); setSay('And I never lied. Not once! You just couldn’t tell.') }
    })
    // A second lie owns up on its own beat, and the nose grows again.
    if (at.length > 1) later(reduce ? 1500 : 3100, () => { setUnmasked(2); buzz(40); sfx.fib(); setSay(`Fine, on question ${at[1] + 1} too. Not again!`) })
    later((reduce ? 2200 : 4100) + (at.length > 1 ? 1500 : 0), () => setCelebrate(true))
  }

  function escape(n: number) {
    markTried('onelie')
    setPhase('escaped')
    later(reduce ? 0 : 500, () => { setBig(null); setSay('Out of questions. Bye!'); setDash(d => d + 1); sfx.piWins(); if (!reduce) sfx.swish(true) })
    later(reduce ? 0 : 500 + DASH_S * 1000, () => setSay(`Got away! It could still be any of these ${n}.`))
  }

  function restart() {
    timers.current.forEach(clearTimeout); timers.current = []
    markTried('onelie')
    setLog([]); setSel([]); setPhase('ask'); setBig(null); setStamp(null); setNudge([]); setDash(0)
    setSay(`Back again? Same rules. ${q} questions!`); react('ready')
  }

  function claim() {
    if (busy || claimed) return
    markTried('onelie')
    started.current ??= performance.now()
    if (par === null) {
      setPhase('proved'); setSel([]); setBig(null); setSay('You saw through it! I could always get away.'); sfx.win(); buzz(40); finish(true, log.length)
      return
    }
    setClaimed(true); setBig(null); sfx.wrong(); buzz(60); react('giggle')
    setSay('Oh, it can be done! Max 2 stars now.')
  }

  function nextHint() {
    if (busy || !log.length || hint >= HINT_STEPS) return
    markTried('onelie'); setBig(null)
    if (hint === 0) { setHint(1); react('aha'); setSay('I’ll pick whichever answer hurts less. So make a yes and a no hurt about the same!'); return }
    if (hint === 1) { setHint(2); react('aha'); setSay(runs ? 'Shells matter most. Find a run with half of them in it, and half the cracked ones. Compare below.' : lies === 2 ? 'Shells matter most. Halve the gold ones, then the single shells, then the cracked. Compare below.' : 'Shelled numbers matter most. Split those in half, then the cracked ones. Pick some and compare below.'); return }
    const b = bestAsk(N, log, twist)
    setHint(3); react('encourage'); setNudge(b); setSel(b); setSay('Here, I picked a good question for you. Max 2 stars now.')
  }

  // Tap or drag across candies. The first one touched decides whether the drag picks or unpicks.
  const mode = useRef<boolean | null>(null)
  const set = (n: number, on: boolean) => {
    if (busy || !n || !livesOf(n, log, lies) || sel.includes(n) === on) return
    const next = on ? [...sel, n].sort((x, y) => x - y) : sel.filter(x => x !== n)
    sfx.plink(on ? Math.min(sel.length, 12) : 0); buzz(4)
    setSel(next); setNudge([])
  }
  const under = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0)
  // Runs only: the first tap is one end, the next is the other, or drag between them. Tapping a lone end lets go of it.
  const from = useRef(0)
  const setRunTo = (n: number) => {
    const next = upTo(Math.max(from.current, n)).slice(Math.min(from.current, n) - 1)
    if (next.length === sel.length && next[0] === sel[0]) return
    sfx.plink(Math.min(next.length - 1, 12)); buzz(4); setSel(next); setNudge([])
  }
  const end = (n: number) => {
    if (busy) return
    if (sel.length === 1 && sel[0] === n) { sfx.plink(0); setSel([]); return }
    if (sel.length !== 1) from.current = n
    setRunTo(n)
  }
  const onDown = (e: PointerEvent) => { const n = under(e); if (busy || !n) return; if (runs) { end(n); mode.current = true; return } mode.current = !sel.includes(n); set(n, mode.current) }
  const onMove = (e: PointerEvent) => { if (mode.current === null || !e.buttons) return; const n = under(e); if (!runs) set(n, mode.current); else if (n && !busy) { if (!sel.length) from.current = n; setRunTo(n) } }
  const onUp = () => { mode.current = null }
  const cols = N > 16 ? 7 : N === 10 || N > 12 && N < 16 ? 5 : 4, small = cols === 7
  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement, n = Number(el.dataset.n ?? 0)
    if (!n) return
    if (e.key === ' ') { e.preventDefault(); if (runs) end(n); else set(n, !sel.includes(n)) }
    if (runs) {
      const to = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
      if (!to) return
      e.preventDefault()
      const { r, c } = snakeAt(n, cols), m = nums.find(x => { const p = snakeAt(x, cols); return p.r === r + to[0] && p.c === c + to[1] })
      if (m) document.querySelector<HTMLElement>(`[data-n="${m}"]`)?.focus()
      return
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]
    if (!step) return
    e.preventDefault()
    for (let m = n + step; m >= 1 && m <= N; m += step) if (livesOf(m, log, lies)) { document.querySelector<HTMLElement>(`[data-n="${m}"]`)?.focus(); return }
  }
  // Enter asks, from anywhere but another button.
  useEffect(() => {
    const go = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Enter' || paused || e.repeat) return
      const el = (e.target as Element).closest?.('button, a, input') as HTMLElement | null
      if (el && !el.dataset.n) return
      e.preventDefault(); ask()
    }
    window.addEventListener('keydown', go)
    return () => window.removeEventListener('keydown', go)
  })

  if (won && celebrate) {
    const proved = phase === 'proved', at = proved ? [] : liesAt(alive[0], log)
    return (
      <Celebrate stars={won.stars} rang={proved} perfect={!proved && won.stars === 3} reward={won.reward} kicker={kicker} headline={proved ? 'You can’t be fooled!' : 'You cornered Pi!'} mood={proved ? 'dizzy' : 'party'} party
        sub={proved ? `${N} numbers in ${q} questions can’t be done` : `It was ${alive[0]}. ${at.length === 2 ? `The lies were questions ${at[0] + 1} and ${at[1] + 1}.` : at.length ? `The lie was question ${at[0] + 1}.` : 'Pi never lied!'}${log.length > par! ? ` Par is ${par}. Can you match it?` : ''}`}
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label="ASKED" tone="sun">{log.length}</PopTile>
          <PopTile label="PAR" tone="lilac">{par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        {!proved && <OneLieRoads N={N} log={log} twist={twist} par={par!} />}
        <RoomCard N={N} q={proved ? q : par!} lies={lies} still={proved} />
      </Celebrate>
    )
  }

  // How far a candy is from the middle of the board, so an answer ripples outwards from the stamp.
  const rows = Math.ceil(N / cols)
  const delay = (n: number) => { const p = runs ? snakeAt(n, cols) : { r: Math.floor((n - 1) / cols), c: (n - 1) % cols }; return 0.06 + Math.hypot(p.c - (cols - 1) / 2, p.r - (rows - 1) / 2) * (small ? 0.04 : 0.055) }
  const shelled = alive.filter(n => livesOf(n, log, lies) > 1).length
  const wide = N > 8 && cols === 4, picked = sel.filter(n => livesOf(n, log, lies)).length

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="One Lie" sub={`Find Pi’s number. Pi may lie ${lies === 2 ? 'twice' : 'once'}.`} action={<HowToBtn onClick={onHelp} />} />
      {picker}
      {/* Pi and the lamps stay in view while a big board scrolls under them. */}
      <div className="sticky top-0 z-40 -mx-2 mb-3 bg-bg px-2 pb-1">
      <PiStage pi={told.length ? { mood: 'giggle' } : pi} say={say} big={big} card={{ n: winner, open: winner !== null && big === null && say !== 'Gulp!' }} dash={dash} lied={told.length} rattled={rattled && !over}
        onPoke={busy ? undefined : () => { setBig(null); setSay(pokeLine(pokes.current++, lies)); sfx.squish(pokes.current) }} />
      <div className="mt-2 flex items-center justify-center gap-1">
        <Lamps q={q} log={log} lies={told} />
        {log.length > 0 && !over && <button type="button" aria-label="Start over" disabled={busy} onClick={() => { sfx.tap(); restart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
      </div>
      </div>

      {phase === 'proved' ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }} className="grid gap-4">
          <RoomCard N={N} q={q} lies={lies} />
          <Btn tone="mint" onClick={() => setCelebrate(true)}>Collect stars</Btn>
        </motion.div>
      ) : <>
        <motion.div animate={stamp ? { x: [0, -5, 5, -3, 0] } : { x: 0 }} transition={{ duration: 0.28, delay: 0.05 }}
          className={`relative rounded-3xl bg-card ${runs ? 'p-2' : lies === 2 ? 'p-6' : 'p-4'} shadow-[0_6px_0_var(--color-side)]`}>
          <div role="group" aria-label={runs ? 'Numbers. Pick the two ends of a run.' : 'Numbers. Pick the ones to ask about.'} className="relative grid select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
            style={{ touchAction: 'none', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: runs ? 0 : lies === 2 ? (small ? '20px 15px' : cols === 5 ? 24 : 26) : small ? '13px 9px' : cols === 5 ? 14 : 16 }}>
            {runs && <SnakePath N={N} cols={cols} run={sel} ratio={wide ? 0.8 : 1} />}
            {nums.map(n => {
              const l = livesOf(n, log, lies), on = sel.includes(n) && l > 0, win = winner === n, at = snakeAt(n, cols)
              return (
                <button key={n} type="button" data-n={n} disabled={!l && !runs} aria-pressed={sel.includes(n)} style={runs ? { gridRow: at.r + 1, gridColumn: at.c + 1 } : undefined} aria-label={`${n}, ${l === 3 ? 'in both shells' : l === 2 ? (lies === 2 ? 'in its last shell' : 'in its shell') : l === 1 ? 'one hit from out' : 'out'}`} className={`relative ${wide ? 'aspect-[5/4]' : 'aspect-square'}`}>
                  <span className={runs ? `pointer-events-none absolute ${lies === 2 ? (small ? 'inset-[9px]' : 'inset-[14px]') : small ? 'inset-[5px]' : 'inset-[9px]'}` : 'contents'}><Candy n={n} lives={l} max={lies === 2 ? 3 : 2} on={on} winner={win} small={small} blink={blink === n} nudge={nudge.includes(n)} still={reduce}
                    delay={log.length && hits(n, log[log.length - 1]) ? delay(n) : 0}
                    face={win ? 'winner' : on ? 'keen' : phase === 'thinking' ? 'up' : l === 1 ? 'worried' : 'calm'} /></span>
                </button>
              )
            })}
          </div>
          <AnimatePresence>{stamp && <Stamp key={stamp.k} yes={stamp.yes} />}</AnimatePresence>
        </motion.div>

        {hint >= 2 && phase === 'ask' && <Compare N={N} log={log} sel={sel} lies={lies} />}

        {phase === 'escaped' ? (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.8 }} className="mt-4 grid gap-3">
            <Btn tone="violet" onClick={restart}>Try this board again</Btn>
            <p className="text-center font-semibold text-muted">Was there a better way, or could nobody have done it?</p>
          </motion.div>
        ) : phase !== 'caught' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Btn tone="violet" className="col-span-2" silent onClick={ask} disabled={busy || !picked}>
              {sel.length ? (sel.length === 1 ? `Is it ${sel[0]}?` : runs ? `Is it from ${sel[0]} to ${sel[sel.length - 1]}?` : `Is it one of these ${sel.length}?`) : log.length ? `${left} ${left === 1 ? 'question' : 'questions'} left. Pick ${runs ? 'a run' : 'some'}` : runs ? 'Drag a run of numbers' : 'Pick some numbers'}
            </Btn>
            <CantBtn onClick={claim} disabled={busy || claimed} />
            <HintBtn step={hint} ready={log.length > 0} unit="question" onHint={nextHint} disabled={busy} />
          </div>
        )}
        <p className="sr-only" aria-live="polite">{alive.length} numbers left, {shelled} in their shells.</p>
      </>}

      <Strategy mode="onelie">
        <p className="mt-2 font-semibold leading-relaxed text-body">With no lies, a yes or no can at best cut the numbers in half. A possible lie makes that slower, because one hit proves nothing: the answer might be the lie. That's why each number has a shell. Pi gives whichever answer helps you less, so make both answers do the same damage: half the shelled numbers and half the cracked ones, asked about together.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">To know if a board can be done, count. Each question doubles the ways Pi's answers can come out: 2, 4, 8, 16, 32… Every number needs its own share of them: one if Pi stays honest, and one for each question it could lie on. With 5 questions that is 6 for each number out of 32, so 4 numbers fit and 8 can't.</p>
        {lies === 2 && <p className="mt-2 font-semibold leading-relaxed text-body">With two lies there are two shells, and each number's share grows by one for every pair of questions Pi could lie on. With 9 questions that is 1 + 9 + 36 = 46 out of 512, so 12 numbers can't fit.</p>}
        {runs && <p className="mt-2 font-semibold leading-relaxed text-body">With runs only, every board still takes the same par as with free questions. The hard part is finding one run that holds half the shelled numbers and half the cracked ones at once. A number that is already out can sit inside a run, so gaps close up as you go.</p>}
      </Strategy>
    </div>
  )
}

/** The second hint: what a yes and a no would each do to the numbers, for the ones picked now. */
function Compare({ N, log, sel, lies }: { N: number; log: readonly Ask[]; sel: readonly number[]; lies: number }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      {[true, false].map(yes => {
        const d = damage(N, log, sel, yes, lies)
        return (
          <div key={String(yes)} className={`rounded-2xl px-3 py-2 text-center ${yes ? 'bg-mint-l' : 'bg-coral-l'}`}>
            <div className="font-display font-bold">If {yes ? 'yes' : 'no'}</div>
            <div className="num text-sm font-bold text-body">{sel.length ? `${d.crack} crack · ${d.pop} pop` : 'pick some first'}</div>
          </div>
        )
      })}
    </div>
  )
}
