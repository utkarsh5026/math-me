import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import OneLieHowTo from '../components/OneLieHowTo'
import { Candy, DASH_S, Lamps, PiStage, RoomCard, Stamp } from '../components/OneLiePieces'
import {
  aliveIn, answer, bestAsk, damage, generate, hits, HOT, levelKey, LEVELS, lieAt, lineFor, livesOf, POKES, RULES, starsFor, tally, upTo, wasted, xpForBoard,
  type Ask, type Board, type Level,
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
 * grows. Out of questions, and Pi makes a run for it. The rules, Pi's answers
 * and the exact solver live in src/lib/onelie.ts.
 */

const LEVEL_KEY = 'mathme:onelie:level'

export default function OneLie() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, { sizes, traps } = RULES[level]
  const help = useHowTo('onelie')
  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · NUMBER ${n}`} onHelp={help.show} paused={help.open} onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New board" tone="pink" onNew={() => { markTried('onelie'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{sizes[0]}–{sizes[sizes.length - 1]} numbers{traps ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <OneLieHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'ask' | 'thinking' | 'caught' | 'escaped' | 'proved'

function Game({ board, kicker, onHelp, paused, onNext, picker }: { board: Board; kicker: string; onHelp: () => void; paused: boolean; onNext: () => void; picker: ReactNode }) {
  const { N, q, par, level } = board
  const reduce = !!useReducedMotion()
  const [log, setLog] = useState<Ask[]>([])
  const [sel, setSel] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('ask')
  const [say, setSay] = useState(`I have a number from 1 to ${N}. You get ${q} questions, and I may lie once!`)
  const [big, setBig] = useState<'yes' | 'no' | null>(null)
  const [stamp, setStamp] = useState<{ yes: boolean; k: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [claimed, setClaimed] = useState(false)
  const [nudge, setNudge] = useState<number[]>([])
  const [unmasked, setUnmasked] = useState(false)
  const [dash, setDash] = useState(0)
  const [blink, setBlink] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)

  const nums = upTo(N), alive = aliveIn(N, log), left = q - log.length
  const rattled = log.length > 0 && alive.length <= HOT
  const over = phase === 'caught' || phase === 'escaped' || phase === 'proved', busy = phase !== 'ask'
  const winner = phase === 'caught' ? alive[0] : null, lie = winner !== null && unmasked ? lieAt(winner, log) : -1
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
    if (wasted(N, log, sel)) { sfx.bump(); buzz(20); react('shrug'); setBig(null); setSay('That’s all of them! Of course it is. Leave some out.'); return }
    started.current ??= performance.now()
    setPhase('thinking'); setSay('Hmm…'); setBig(null); setNudge([]); sfx.ponder()
    later(reduce ? 0 : 420, () => {
      const yes = answer(N, log, sel), next = [...log, { set: sel, yes }]
      const { crack, pop } = damage(N, log, sel, yes), now = aliveIn(N, next)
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
    const at = lieAt(n, all)
    setPhase('caught'); setSay('Gulp!'); react('oops'); finish(false, all.length)
    later(reduce ? 0 : 650, () => { sfx.piCaught(); setBig(null); setSay(`You got me! It’s ${n}.`); if (!reduce) blast(0.7) })
    later(reduce ? 500 : 1650, () => {
      setUnmasked(true); buzz(40)
      if (at >= 0) { sfx.fib(); setSay(`And I lied on question ${at + 1}. Oh no, my nose!`) } else { sfx.correct(6); react('proud'); setSay('And I never lied. Not once! You just couldn’t tell.') }
    })
    later(reduce ? 2200 : 4100, () => setCelebrate(true))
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
    if (hint === 1) { setHint(2); react('aha'); setSay('Shelled numbers matter most. Split those in half, then the cracked ones. Pick some and compare below.'); return }
    const b = bestAsk(N, log)
    setHint(3); react('encourage'); setNudge(b); setSel(b); setSay('Here, I picked a good question for you. Max 2 stars now.')
  }

  // Tap or drag across candies. The first one touched decides whether the drag picks or unpicks.
  const mode = useRef<boolean | null>(null)
  const set = (n: number, on: boolean) => {
    if (busy || !n || !livesOf(n, log) || sel.includes(n) === on) return
    const next = on ? [...sel, n].sort((x, y) => x - y) : sel.filter(x => x !== n)
    sfx.plink(on ? Math.min(sel.length, 12) : 0); buzz(4)
    setSel(next); setNudge([])
  }
  const under = (e: PointerEvent) => Number((document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-n]') as HTMLElement | null)?.dataset.n ?? 0)
  const onDown = (e: PointerEvent) => { const n = under(e); if (busy || !n) return; mode.current = !sel.includes(n); set(n, mode.current) }
  const onMove = (e: PointerEvent) => { if (mode.current !== null && e.buttons) set(under(e), mode.current) }
  const onUp = () => { mode.current = null }
  const cols = N > 16 ? 7 : N === 10 || N > 12 && N < 16 ? 5 : 4, small = cols === 7
  const onKey = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement, n = Number(el.dataset.n ?? 0)
    if (!n) return
    if (e.key === ' ') { e.preventDefault(); set(n, !sel.includes(n)) }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key]
    if (!step) return
    e.preventDefault()
    for (let m = n + step; m >= 1 && m <= N; m += step) if (livesOf(m, log)) { document.querySelector<HTMLElement>(`[data-n="${m}"]`)?.focus(); return }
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
    const proved = phase === 'proved', at = proved ? -1 : lieAt(alive[0], log)
    return (
      <Celebrate reward={won.reward} kicker={kicker} headline={proved ? 'You can’t be fooled!' : 'You cornered Pi!'} mood={proved ? 'dizzy' : 'party'} party
        sub={proved ? `${N} numbers in ${q} questions can’t be done` : `It was ${alive[0]}. ${at >= 0 ? `The lie was question ${at + 1}.` : 'Pi never lied!'}${log.length > par! ? ` Par is ${par}. Can you match it?` : ''}`}
        onAgain={onNext} againLabel="Next board"
        tiles={<>
          <PopTile label="ASKED" tone="sun">{log.length}</PopTile>
          <PopTile label="PAR" tone="lilac">{par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <RoomCard N={N} q={proved ? q : par!} still={proved} />
      </Celebrate>
    )
  }

  // How far a candy is from the middle of the board, so an answer ripples outwards from the stamp.
  const rows = Math.ceil(N / cols)
  const delay = (n: number) => 0.06 + Math.hypot(((n - 1) % cols) - (cols - 1) / 2, Math.floor((n - 1) / cols) - (rows - 1) / 2) * (small ? 0.04 : 0.055)
  const { a } = tally(N, log)

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="One Lie" sub="Find Pi’s number. Pi may lie once." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      {/* Pi and the lamps stay in view while a big board scrolls under them. */}
      <div className="sticky top-0 z-40 -mx-2 mb-3 bg-bg px-2 pb-1">
      <PiStage pi={lie >= 0 ? { mood: 'giggle' } : pi} say={say} big={big} card={{ n: winner, open: winner !== null && big === null && say !== 'Gulp!' }} dash={dash} lied={lie >= 0} rattled={rattled && !over}
        onPoke={busy ? undefined : () => { setBig(null); setSay(POKES[pokes.current++ % POKES.length]); sfx.squish(pokes.current) }} />
      <div className="mt-2 flex items-center justify-center gap-1">
        <Lamps q={q} log={log} lie={lie} />
        {log.length > 0 && !over && <button type="button" aria-label="Start over" disabled={busy} onClick={() => { sfx.tap(); restart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
      </div>
      </div>

      {phase === 'proved' ? (
        <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }} className="grid gap-4">
          <RoomCard N={N} q={q} />
          <Btn tone="mint" onClick={() => setCelebrate(true)}>Collect stars</Btn>
        </motion.div>
      ) : <>
        <motion.div animate={stamp ? { x: [0, -5, 5, -3, 0] } : { x: 0 }} transition={{ duration: 0.28, delay: 0.05 }}
          className="relative rounded-3xl bg-card p-4 shadow-[0_6px_0_var(--color-side)]">
          <div role="group" aria-label="Numbers. Pick the ones to ask about." className="grid select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
            style={{ touchAction: 'none', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: small ? '13px 9px' : cols === 5 ? 14 : 16 }}>
            {nums.map(n => {
              const l = livesOf(n, log), on = sel.includes(n), win = winner === n
              return (
                <button key={n} type="button" data-n={n} disabled={!l} aria-pressed={on} aria-label={`${n}, ${l === 2 ? 'in its shell' : l === 1 ? 'hit once' : 'out'}`} className={`relative ${N > 8 && cols === 4 ? 'aspect-[5/4]' : 'aspect-square'}`}>
                  <Candy n={n} lives={l} on={on} winner={win} small={small} blink={blink === n} nudge={nudge.includes(n)} still={reduce}
                    delay={log.length && hits(n, log[log.length - 1]) ? delay(n) : 0}
                    face={win ? 'winner' : on ? 'keen' : phase === 'thinking' ? 'up' : l === 1 ? 'worried' : 'calm'} />
                </button>
              )
            })}
          </div>
          <AnimatePresence>{stamp && <Stamp key={stamp.k} yes={stamp.yes} />}</AnimatePresence>
        </motion.div>

        {hint >= 2 && phase === 'ask' && <Compare N={N} log={log} sel={sel} />}

        {phase === 'escaped' ? (
          <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.8 }} className="mt-4 grid gap-3">
            <Btn tone="violet" onClick={restart}>Try this board again</Btn>
            <p className="text-center font-semibold text-muted">Was there a better way, or could nobody have done it?</p>
          </motion.div>
        ) : phase !== 'caught' && (
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Btn tone="violet" className="col-span-2" silent onClick={ask} disabled={busy || !sel.length}>
              {sel.length ? (sel.length === 1 ? `Is it ${sel[0]}?` : `Is it one of these ${sel.length}?`) : log.length ? `${left} ${left === 1 ? 'question' : 'questions'} left. Pick some` : 'Pick some numbers'}
            </Btn>
            <CantBtn onClick={claim} disabled={busy || claimed} />
            <HintBtn step={hint} ready={log.length > 0} unit="question" onHint={nextHint} disabled={busy} />
          </div>
        )}
        <p className="sr-only" aria-live="polite">{alive.length} numbers left, {a} in their shells.</p>
      </>}

      <Strategy mode="onelie">
        <p className="mt-2 font-semibold leading-relaxed text-body">With no lies, a yes or no can at best cut the numbers in half. A possible lie makes that slower, because one hit proves nothing: the answer might be the lie. That's why each number has a shell. Pi gives whichever answer helps you less, so make both answers do the same damage: half the shelled numbers and half the cracked ones, asked about together.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">To know if a board can be done, count. Each question doubles the ways Pi's answers can come out: 2, 4, 8, 16, 32… Every number needs its own share of them: one if Pi stays honest, and one for each question it could lie on. With 5 questions that is 6 for each number out of 32, so 4 numbers fit and 8 can't.</p>
      </Strategy>
    </div>
  )
}

/** The second hint: what a yes and a no would each do to the numbers, for the ones picked now. */
function Compare({ N, log, sel }: { N: number; log: readonly Ask[]; sel: readonly number[] }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-3">
      {[true, false].map(yes => {
        const d = damage(N, log, sel, yes)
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
