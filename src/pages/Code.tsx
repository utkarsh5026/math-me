import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { aliveWorlds, answer, codeOf, digits, FAMILIES, generate, levelKey, LEVELS, RULES, solver, starsFor, whoSaysNo, withoutEach, xpForBoard, type Asked, type Board, type Level } from '../lib/code'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import CodeHowTo from '../components/CodeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { Dial, GRN, OwlCard, OWLS, RED, type Badge, type Bubble, type Mood } from '../components/CodePieces'

/**
 * Code, the "Owls" design: find the secret 3-digit code (digits 1 to 5) by
 * asking a parliament of owls. Each owl knows a topic and hides which of its
 * rules is real, and answers only yes (a nod) or no (a head shake).
 *
 * The owls are a cast with feelings: they watch the dials turn, lean in to
 * think, nod with a happy hoot or shake their heads, roll their eyes when asked
 * the same thing twice, doze off when nobody asks them anything, gasp at a
 * wrong guess while the owl that knew puffs up, wave when the hint picks them,
 * and all flap and hop when the code is cracked. A wrong guess or the second
 * hint caps the stars at 2. The logic, par and the board generator live in
 * src/lib/code.ts; the owls and dials in src/components/CodePieces.tsx, shared
 * with the How to play.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:code:level'
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

export default function Code() {
  const shared = useShared('code')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, board: shared.board, n: 1 }
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('code')

  return (<>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · CODE ${n}`} onNext={shared?.leave ?? (() => deal(level, false))} onHelp={help.show} paused={help.open}
      onRestart={() => { markTried('code'); setRound(x => x + 1) }}
      picker={shared?.strip ?? <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New code" tone="sun" onNew={() => { markTried('code'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.owls} owls · par {parRange(r.par)}{level === 'Hard' ? ' · tricky rules' : level === 'Medium' ? ' · sums' : ''}</span>} />} />
    <AnimatePresence>{help.open && <CodeHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board: b, level, kicker, onNext, onRestart, onHelp, paused, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; onHelp: () => void; paused: boolean; picker: ReactNode }) {
  const shared = useShared('code')
  const reduce = !!useReducedMotion()
  const owls = b.fams.length
  const [dial, setDial] = useState([1, 2, 3])
  const [asked, setAsked] = useState<Asked[]>([])
  const [struck, setStruck] = useState<Set<string>>(() => new Set())
  const [hint, setHint] = useState(0)
  const [nudge, setNudge] = useState<number | null>(null)
  const [wrongGuess, setWrongGuess] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [shake, setShake] = useState(0)
  const [pi, react] = usePi('focus')
  const t = codeOf(dial)
  const capped = gaveMove(hint) || wrongGuess

  // The owls' life: moods, blinks, where they look, hops, speech, the last answer's badge.
  const [moods, setMoods] = useState<(Mood | null)[]>(() => b.fams.map(() => null))
  const [blink, setBlink] = useState<number | null>(null)
  const [look, setLook] = useState<{ x: number; y: number } | null>(null)
  const [dozing, setDozing] = useState<number | null>(null)
  const [hops, setHops] = useState<number[]>(() => b.fams.map(() => 0))
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [badge, setBadge] = useState<Badge | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const ids = useRef(0)
  const streak = useRef({ j: -1, n: 0 })
  const lastAct = useRef(Date.now())
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(asked.length > 0 && !celebrate)

  const mood = useCallback((j: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[j])
    setMoods(a => a.map((x, k) => (k === j ? m : x)))
    if (ms) moodTimers.current[j] = window.setTimeout(() => setMoods(a => a.map((x, k) => (k === j ? null : x))), ms)
  }, [])
  const say = useCallback((j: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a.filter(x => x.j !== j), { id, j, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1600)
  }, delay), [later])
  const hop = (j: number) => setHops(a => a.map((x, k) => (k === j ? x + 1 : x)))
  /** Any action wakes a dozing owl, who startles. */
  const wake = useCallback(() => {
    lastAct.current = Date.now()
    setDozing(d => {
      if (d !== null) { mood(d, 'gasp', 500); say(d, OWLS[d].wake); sfx.ruffle() }
      return null
    })
  }, [mood, say])

  // Between questions: blinks, glances, and after a long quiet spell one owl dozes off.
  useEffect(() => {
    if (end) return
    const id = window.setInterval(() => {
      if (Math.random() < 0.4) { setBlink(Math.floor(Math.random() * owls)); later(() => setBlink(null), 130) }
      if (Date.now() - lastAct.current > 12000) {
        setDozing(d => {
          if (d !== null) return d
          const j = Math.floor(Math.random() * owls)
          say(j, OWLS[j].doze); sfx.ruffle()
          return j
        })
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [end, owls, later, say])

  const alive = useMemo(() => aliveWorlds(b, asked), [b, asked])
  const left = useMemo(() => new Set(alive.map(i => b.worlds[i].code)).size, [b, alive])
  const { best } = useMemo(() => solver(b), [b])

  function turn(i: number, step: number) {
    if (end) return
    started.current ??= performance.now()
    wake()
    const v = ((dial[i] - 1 + step + 5) % 5) + 1
    // The last hint names a code, so turning a dial drops it; the second only names an owl, so it stays.
    sfx.dial(v); buzz(4); if (gaveMove(hint)) setNudge(null)
    setDial(d => d.map((x, k) => (k === i ? v : x)))
    // Every owl glances up at the dial that moved.
    setLook({ x: i - 1, y: -1 }); later(() => setLook(null), 900)
  }
  function ask(j: number) {
    if (end || busy !== null) return
    started.current ??= performance.now()
    wake()
    const prev = asked.find(a => a.code === t && a.owl === j)
    if (prev) {
      mood(j, 'again', 900); say(j, OWLS[j].again); sfx.ruffle(); buzz(20)
      setMsg(`${OWLS[j].name} already answered ${dial.join(' ')}: ${prev.yes ? 'yes' : 'no'}. Asking again won't tell you more.`)
      return
    }
    const yes = answer(b.fams[j], b.truth[j], t)
    streak.current = streak.current.j === j ? { j, n: streak.current.n + 1 } : { j, n: 1 }
    setNudge(null); setBusy(j); mood(j, 'think'); sfx.ponder(); setMsg('')
    // The others turn to watch the owl being asked.
    later(() => {
      setBusy(null); setAsked(a => [...a, { owl: j, code: t, yes }])
      mood(j, yes ? 'yes' : 'no', 1100); hop(j); setBadge({ j, yes, id: ++ids.current })
      sfx.hoot(j, yes); buzz(yes ? 12 : 25)
      say(j, streak.current.n >= 3 ? OWLS[j].pester : line(yes ? OWLS[j].yes : OWLS[j].no))
      react(yes ? 'correct' : 'shrug')
      setMsg(yes ? `${OWLS[j].name} says yes: ${dial.join(' ')} fits ${OWLS[j].name}'s secret rule. Which of its rules could that be?` : `${OWLS[j].name} says no: ${dial.join(' ')} breaks ${OWLS[j].name}'s secret rule. Cross out the rules that would have said yes.`)
      later(() => setBadge(x => (x && x.j === j ? null : x)), 1500)
    }, reduce ? 0 : 520)
  }
  function guess() {
    if (end) return
    started.current ??= performance.now()
    wake()
    markTried('code')
    if (t === b.secret) {
      setEnd(true); setMsg('')
      const stars = starsFor(asked.length, b.par, capped)
      sfx.solved(stars === 3); buzz(30); react(stars === 3 ? 'party' : 'proud')
      later(() => sfx.hootChorus(), 250)
      b.fams.forEach((_, j) => later(() => { mood(j, 'win'); hop(j); if (j % 2 === 0) say(j, OWLS[j].win) }, 150 + j * 110))
      const ms = started.current === null ? 0 : performance.now() - started.current
      const reward = completeOther('code', { paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: asked.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, par: asked.length <= b.par && !capped })
      shared?.finish({ stars, ms, moves: asked.length }, xpForBoard(level, stars))
      setWon({ reward, stars })
      later(() => setCelebrate(true), reduce ? 900 : 2700)
      return
    }
    // A wrong guess: everyone gasps, and the owl that knew puffs up and says so.
    sfx.wrong(); buzz(60); setShake(s => s + 1); setWrongGuess(true); react('oops')
    const j = whoSaysNo(b, t)
    b.fams.forEach((_, k) => k !== j && mood(k, 'gasp', 700))
    mood(j, 'puff', 1200); say(j, OWLS[j].caught, 150); later(() => sfx.hoot(j, false), 150)
    setMsg(`Not ${dial.join(' ')}: ${OWLS[j].name}'s rule says no. Max 2 stars now.`)
  }
  const nextHint = () => {
    if (end || !asked.length || hint >= HINT_STEPS) return
    wake(); markTried('code')
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(left === 1 ? 'Only one code fits every answer, and no owl is wasted. Work it out and try it!' : `${left} codes still fit every answer so far (remember, no owl is wasted). Ask a question that splits them about in half.`)
      return
    }
    const q = best(alive)
    if (hint === 1) {
      setHint(2); react('aha')
      if (!q) { setMsg('You can already pin it down. Which code fits every answer?'); return }
      setNudge(q.owl); mood(q.owl, 'wave', 1600); say(q.owl, OWLS[q.owl].wave); sfx.hoot(q.owl, true)
      setMsg(`Ask ${OWLS[q.owl].name} next. Which of its rules are still possible? Find a code that some of them allow and the others don't.`)
      return
    }
    setHint(3); react('encourage')
    if (!q) { setMsg('You can already pin it down. Which code fits every answer?'); return }
    setDial(digits(q.code)); setNudge(q.owl)
    mood(q.owl, 'wave', 1600); say(q.owl, OWLS[q.owl].wave); sfx.hoot(q.owl, true)
    setMsg(`Ask ${OWLS[q.owl].name} about ${digits(q.code).join(' ')}. Whatever the answer, ${q.left === 1 ? 'you’ll know the code' : `you can finish in ${q.left - 1} more`}.`)
  }
  const strike = (key: string) => {
    sfx.tap(); wake()
    setStruck(s => { const x = new Set(s); if (x.has(key)) x.delete(key); else x.add(key); return x })
  }

  // Keyboard: 1 to 6 ask an owl, Enter tries the code. Not while How to play is open over the board.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (/^[1-6]$/.test(e.key) && +e.key <= owls) ask(+e.key - 1)
      else if (e.key === 'Enter') guess()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const need = withoutEach(b)
    return (
      <Celebrate rang reward={won.reward} kicker={kicker} headline="Code cracked!"
        sub={asked.length > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
        onAgain={onNext} againLabel="Next code"
        {...parResult({ moves: asked.length, par: b.par, stars: won.stars, xp: 0, unit: 'question' })}
        tiles={<>
          <PopTile label="ASKED" tone="sun">{asked.length}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">The code was <span className="tracking-widest">{digits(b.secret).join(' ')}</span></h2>
          <ul className="mt-2 space-y-1">
            {b.fams.map((f, j) => (
              <li key={j} className="flex items-center gap-2 font-semibold text-body">
                <i className="inline-block size-3 shrink-0 rounded-full" style={{ background: OWLS[j].col }} />
                <span><b className="text-ink">{OWLS[j].name}:</b> {FAMILIES[f].rules[b.truth[j]]} <span className="text-muted">(without {OWLS[j].name}, {need[j]} codes fit)</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-3 font-semibold leading-relaxed text-body">Every owl was needed: leave one out and more codes fit. And each yes or no can at best cut the codes in half. {b.codes} codes were possible at the start, so even perfect questions need at least log₂ {b.codes} {Number.isInteger(Math.log2(b.codes)) ? '=' : '≈'} {+Math.log2(b.codes).toFixed(1)} answers. Par is {b.par}: the fewest questions that find the code whatever the owls say.</p>
        </Card>
      </Celebrate>
    )
  }

  const rows = [...new Set(asked.map(a => a.code))]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Code" sub="Find the secret code by asking the owls." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Asked <b className={`num font-display text-lg ${asked.length > b.par ? 'text-coral' : 'text-ink'}`}>{asked.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <span className="text-sm font-extrabold text-muted">Codes left <b className="num font-display text-lg text-ink">{hint >= 1 || end ? left : '?'}</b></span>
        {/* A shared code has no restart: starting over with the answers in hand would make par free. */}
        {!shared && <button type="button" aria-label="Restart this code" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
      </div>

      <motion.div key={shake} animate={shake && !reduce ? { x: [0, -7, 7, -5, 5, 0] } : undefined} transition={{ duration: 0.4 }}
        className="mt-3 flex justify-center gap-3 rounded-3xl bg-card p-3 shadow-[0_6px_0_var(--color-side)]">
        {dial.map((d, i) => <Dial key={i} i={i} value={d} disabled={end} reduce={reduce} onTurn={step => turn(i, step)} />)}
      </motion.div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (end ? 'Cracked it!' : asked.length === 0 ? 'Set the dials, then ask an owl. It nods for yes (your code fits its secret rule) or shakes its head for no.' : 'Ask more owls, or try the code when you know it.')}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-2.5 gap-y-5">
        {b.fams.map((f, j) => {
          const F = FAMILIES[f], again = asked.find(a => a.code === t && a.owl === j), md: Mood = moods[j] ?? (dozing === j ? 'doze' : 'idle')
          // Owls watch the dials when they turn, and the owl being asked when someone else is.
          const eye = busy !== null && busy !== j ? { x: busy > j ? 1 : -1, y: (busy >> 1) - (j >> 1) } : look
          return (
            <OwlCard key={j} j={j} topic={F.topic} rules={F.rules} struck={k => struck.has(`${j}:${k}`)} onStrike={k => strike(`${j}:${k}`)}
              mood={md} blink={blink === j} eye={eye} reduce={reduce} hop={hops[j]} bubbles={bubbles.filter(x => x.j === j)} badge={badge?.j === j ? badge : null}
              nudge={nudge === j} again={again} code={dial.join('')} disabled={end || busy !== null} onAsk={() => ask(j)} />
          )
        })}
      </div>

      <AnimatePresence>
        {!end && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="mint" className="col-span-2" onClick={guess}>Try {dial.join(' ')}</Btn>
          <HintBtn className="col-span-2" step={hint} ready={asked.length > 0} unit="question" onHint={nextHint} />
        </motion.div>}
      </AnimatePresence>

      <h3 className="mt-5 mb-1.5 font-display text-muted">Your questions</h3>
      <div className="overflow-x-auto rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
        {!rows.length ? <p className="p-1 text-sm font-semibold text-muted">Each answer lands here, one row per code you asked about. Tap a row to put that code back on the dials.</p> : (
          <table className="w-full text-center font-display">
            <thead><tr><th className="text-left text-sm text-muted">Code</th>{b.fams.map((_, j) => <th key={j} className="text-sm text-muted">{OWLS[j].name}</th>)}</tr></thead>
            <tbody>{rows.map(code => (
              <tr key={code} className="border-t border-line">
                <td className="cursor-pointer py-1 text-left tracking-widest" onClick={() => { if (!end) { sfx.tap(); setDial(digits(code)) } }}>{digits(code).join('')}</td>
                {b.fams.map((_, j) => { const a = asked.find(x => x.code === code && x.owl === j); return <td key={j} style={{ color: a ? (a.yes ? GRN : RED) : undefined }}>{a ? (a.yes ? '✓' : '✗') : ''}</td> })}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <Strategy mode="code">
        <p className="mt-2 font-semibold leading-relaxed text-body">Each owl's rules split all the codes into groups, and only one group is real. A yes or no can at best cut what's left in half, so ask questions whose answer you can't predict: a question you already know the answer to is wasted.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">No owl is wasted. If the other owls' rules would already pin the code down without one of them, that rule can't be right. Cross out rules as answers come in, and the code falls out of what's left.</p>
      </Strategy>
    </div>
  )
}
