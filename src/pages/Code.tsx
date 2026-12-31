import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence } from 'motion/react'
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
import { sfx } from '../lib/sound'
import CodeHowTo from '../components/CodeHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { GRN, OwlRow, RED } from '../components/CodePieces'
import CodeStage from '../components/CodeStage'
import { GUESTS, OWLS } from '../components/owlArt'
import type { OwlShow, Tell } from '../components/owlShow'

/**
 * Code: find the secret 3-digit code (digits 1 to 5) by asking a parliament of
 * owls. Each owl knows a topic and hides which of its rules is real, and
 * answers only yes (a nod) or no (a head shake).
 *
 * The code opens a door in the owls' own tree. The three dials are barrels in
 * its lock, and the owls sit on a branch above: the one you ask flies down,
 * looks along the dials its topic is about, and answers. Somebody lives behind
 * the door, and cracking the code lets you see who. A wrong guess or the second
 * hint caps the stars at 2.
 *
 * This page keeps the game and asks the rules (src/lib/code.ts); the show
 * (src/components/owlShow.ts, on CodeStage.tsx) only plays what it is told, and
 * is never told the secret or the owls' real rules.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:code:level'
/** What the dials show when a code comes up. */
const START = [1, 2, 3] as const
/** Who opened the door last: the next one is somebody else. */
let guest = Math.floor(Math.random() * GUESTS.length)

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
  const owls = b.fams.length
  const show = useRef<OwlShow | null>(null)
  const [dial, setDial] = useState<readonly number[]>(START)
  // A question counts the moment it is asked. Its answer goes on the page when the owl has given it, and they answer in turn.
  const [asked, setAsked] = useState<readonly Asked[]>([])
  const [heard, setHeard] = useState(0)
  const said = asked.slice(0, heard)
  const [struck, setStruck] = useState<Set<string>>(() => new Set())
  const [hint, setHint] = useState(0)
  const [nudge, setNudge] = useState<number | null>(null)
  const [wrongGuess, setWrongGuess] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const t = codeOf(dial)
  const capped = gaveMove(hint) || wrongGuess
  const streak = useRef({ j: -1, n: 0 })
  const started = useRef<number | null>(null)
  /** The code the last hint put on the dials. */
  const named = useRef<readonly number[] | null>(null)
  useImmersive(asked.length > 0 && !celebrate)

  const alive = useMemo(() => aliveWorlds(b, asked), [b, asked])
  const left = useMemo(() => new Set(alive.map(i => b.worlds[i].code)).size, [b, alive])
  const { best } = useMemo(() => solver(b), [b])
  useEffect(() => { if (show.current) show.current.nudge = nudge }, [nudge])
  // Which owls have answered for the code on the dials now.
  useEffect(() => { if (show.current) show.current.marks = b.fams.map((_, j) => said.find(a => a.code === t && a.owl === j)?.yes ?? null) })

  function onTell(e: Tell) {
    if (e.k === 'value') {
      started.current ??= performance.now()
      // The last hint names a code, so turning a dial drops it; the second only names an owl, so it stays.
      if (gaveMove(hint) && e.v !== (named.current?.[e.i] ?? 0)) { named.current = null; setNudge(null) }
      setDial(d => d.map((x, k) => (k === e.i ? e.v : x)))
    } else if (e.k === 'answer') {
      const { name } = OWLS[e.j], code = digits(e.code).join(' ')
      setHeard(n => n + 1); react(e.yes ? 'correct' : 'shrug')
      setMsg(e.yes ? `${name} says yes: ${code} fits ${name}'s secret rule. Which of its rules could that be?` : `${name} says no: ${code} breaks ${name}'s secret rule. Cross out the rules that would have said yes.`)
    } else if (e.k === 'open') sfx.solved(won?.stars === 3)
    else if (e.k === 'cheer') sfx.hootChorus(won?.stars === 3)
    else if (e.k === 'done') setCelebrate(true)
  }
  function ask(j: number) {
    const s = show.current
    if (end || !s) return
    started.current ??= performance.now()
    const code = s.now(), prev = asked.findIndex(a => a.code === code && a.owl === j)
    if (prev >= heard) return // it is on its way
    if (prev >= 0) {
      s.again(j)
      setMsg(`${OWLS[j].name} already answered ${digits(code).join(' ')}: ${asked[prev].yes ? 'yes' : 'no'}. Asking again won't tell you more.`)
      return
    }
    const yes = answer(b.fams[j], b.truth[j], code)
    streak.current = streak.current.j === j ? { j, n: streak.current.n + 1 } : { j, n: 1 }
    named.current = null; setNudge(null); setMsg(''); setAsked(a => [...a, { owl: j, code, yes }])
    s.ask(j, yes, streak.current.n >= 3 ? OWLS[j].pester : undefined)
  }
  function guess() {
    const s = show.current
    if (end || !s) return
    started.current ??= performance.now()
    markTried('code')
    const code = s.now()
    if (code === b.secret) {
      setEnd(true); setNudge(null)
      const stars = starsFor(asked.length, b.par, capped)
      react(stars === 3 ? 'party' : 'proud')
      const ms = performance.now() - started.current
      const reward = completeOther('code', { paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: asked.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, par: asked.length <= b.par && !capped })
      shared?.finish({ stars, ms, moves: asked.length }, xpForBoard(level, stars))
      setWon({ reward, stars })
      guest = (guest + 1) % GUESTS.length
      setMsg(`${digits(code).join(' ')} is the code! Behind the door lives ${GUESTS[guest]}.`)
      s.guess(null, stars, guest)
      return
    }
    // A wrong guess: the ring stops dead, everyone gasps, and the owl that knew lands on it and says so.
    const j = whoSaysNo(b, code)
    s.guess(j); setWrongGuess(true); react('oops')
    setMsg(`Not ${digits(code).join(' ')}: ${OWLS[j].name}'s rule says no. Max 2 stars now.`)
  }
  const nextHint = () => {
    const s = show.current
    if (end || !s || !asked.length || hint >= HINT_STEPS) return
    markTried('code')
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(left === 1 ? 'Only one code fits every answer, and no owl is wasted. Work it out and try it!' : `${left} codes still fit every answer so far (remember, no owl is wasted). Ask a question that splits them about in half.`)
      return
    }
    const q = best(alive)
    if (hint === 1) {
      setHint(2); react('aha')
      if (!q) { setMsg('You can already pin it down. Which code fits every answer?'); return }
      setNudge(q.owl); s.hello(q.owl)
      setMsg(`Ask ${OWLS[q.owl].name} next. Which of its rules are still possible? Find a code that some of them allow and the others don't.`)
      return
    }
    setHint(3); react('encourage')
    if (!q) { setMsg('You can already pin it down. Which code fits every answer?'); return }
    named.current = digits(q.code); s.dial(digits(q.code)); setNudge(q.owl); s.hello(q.owl)
    setMsg(`Ask ${OWLS[q.owl].name} about ${digits(q.code).join(' ')}. Whatever the answer, ${q.left === 1 ? 'you’ll know the code' : `you can finish in ${q.left - 1} more`}.`)
  }
  const strike = (key: string) => {
    sfx.tap()
    setStruck(s => { const x = new Set(s); if (x.has(key)) x.delete(key); else x.add(key); return x })
  }

  // Keyboard: arrows pick a dial and turn it, 1 to 6 ask an owl, Enter tries the code. Not while How to play is open over the board.
  const board = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const on = e.target as HTMLElement
      if (paused || e.metaKey || e.ctrlKey || e.altKey || on.closest?.('input, textarea')) return
      if (/^Arrow/.test(e.key)) {
        // A control outside the board keeps its own arrows. A dial that has the focus turns itself.
        if (end || (on.closest?.('button, a, [role=radiogroup]') && !board.current?.contains(on))) return
        const dials = [...(board.current?.querySelectorAll<HTMLElement>('[data-dial]') ?? [])], at = dials.indexOf(on), side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0
        e.preventDefault()
        if (side) dials[at < 0 ? 0 : (at + side + 3) % 3]?.focus()
        else if (at < 0) { dials[0]?.focus(); show.current?.turn(0, e.key === 'ArrowUp' ? 1 : -1) }
      } else if (/^[1-6]$/.test(e.key) && +e.key <= owls) ask(+e.key - 1)
      else if (e.key === 'Enter' && !on.closest?.('button, a')) { if (end) setCelebrate(true); else guess() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const need = withoutEach(b)
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} headline="Code cracked!"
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

  const rows = [...new Set(said.map(a => a.code))]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Code" sub="Ask the owls, open the door." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={board}>
        <CodeStage show={show} fams={b.fams} start={START} dial={dial} over={end} held={paused} onTell={onTell} onAsk={ask} onTry={guess} onDone={() => setCelebrate(true)} />

        <div className="mt-3 flex items-center gap-3">
          <Mascot {...pi} size={52} />
          <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">
            {msg || (asked.length === 0 ? 'Roll the dials, then tap an owl. It nods for yes (your code fits its secret rule) or shakes its head for no.' : 'Ask more owls, or try the code when you know it.')}
          </p>
        </div>

        {end ? <Btn className="mt-3 w-full" onClick={() => setCelebrate(true)}>See my stars</Btn> : (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Btn tone="mint" silent onClick={guess}>Try {dial.join(' ')}</Btn>
            <HintBtn step={hint} ready={asked.length > 0} unit="question" onHint={nextHint} />
          </div>
        )}

        <div className="mt-3 flex items-center justify-between px-2 text-sm font-extrabold text-muted">
          <span>Asked <b className={`num font-display text-lg ${asked.length > b.par ? 'text-coral' : 'text-ink'}`}>{asked.length}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
          <span>Codes left <b className="num font-display text-lg text-ink">{hint >= 1 || end ? left : '?'}</b></span>
          {/* A shared code has no restart: starting over with the answers in hand would make par free. */}
          {!shared && <button type="button" aria-label="Restart this code" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
        </div>

        <ul className="mt-1 grid gap-1.5">
          {b.fams.map((f, j) => (
            <OwlRow key={j} j={j} topic={FAMILIES[f].topic} rules={FAMILIES[f].rules} struck={k => struck.has(`${j}:${k}`)} onStrike={k => strike(`${j}:${k}`)}
              nudge={nudge === j} again={said.find(a => a.code === t && a.owl === j)} code={dial.join(' ')} disabled={end} onAsk={() => ask(j)} />
          ))}
        </ul>
      </div>

      <h3 className="mt-5 mb-1.5 font-display text-muted">Your questions</h3>
      <div className="overflow-x-auto rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
        {!rows.length ? <p className="p-1 text-sm font-semibold text-muted">Each answer lands here, one row per code you asked about. Tap a row to put that code back on the dials.</p> : (
          <table className="w-full text-center font-display">
            <thead><tr><th className="text-left text-sm text-muted">Code</th>{b.fams.map((_, j) => <th key={j} className="text-sm text-muted">{OWLS[j].name}</th>)}</tr></thead>
            <tbody>{rows.map(code => (
              <tr key={code} className="border-t border-line">
                <td className="cursor-pointer py-1 text-left tracking-widest" onClick={() => { if (!end) { sfx.tap(); show.current?.dial(digits(code)) } }}>{digits(code).join('')}</td>
                {b.fams.map((_, j) => { const a = said.find(x => x.code === code && x.owl === j); return <td key={j} style={{ color: a ? (a.yes ? GRN : RED) : undefined }}>{a ? (a.yes ? '✓' : '✗') : ''}</td> })}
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
