import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { PiSays } from '../components/KeysPieces'
import { DigitKeys, Door, RuleCard, Strip, TrioTiles, type DoorMood, type Fly } from '../components/RulePieces'
import RuleHowTo from '../components/RuleHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  at, book, knockouts, levelKey, LEVELS, makeBoard, makeProof, passes, PROOF, ruleOf, show, SPARE, standing, starsFor, xpForBoard, yesRun,
  type Board, type Level, type Trio,
} from '../lib/rule'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Rule (the 2-4-6 task), in the Door look: trios of number buddies queue at a
 * club, and Bruno the doorman lets in only the ones that fit a hidden rule.
 * Send any trio you like, watch who gets in, and when you think you know the
 * rule, take over the door and judge six tricky trios. A wrong call wakes
 * Bruno and sends you back to testing, a star down.
 *
 * Easy crosses ruled-out rules off the rule book by itself; after that the
 * book is yours to mark. The rules, par and the proof live in src/lib/rule.ts;
 * the door and its buddies in src/components/RulePieces.tsx.
 */

const LEVEL_KEY = 'mathme:rule:level'
const INFO: Record<Level, string> = {
  Easy: `${book('Easy').length} possible rules`, Medium: `${book('Medium').length} possible rules`, Hard: `${book('Hard').length} possible rules`,
}

export default function Rule() {
  const [run, setRun] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level, board: makeBoard(level), n: 1, round: 0 }
  })
  const help = useHowTo('rule')
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    setRun(r => ({ level, board: makeBoard(level, Math.random, r.board.rule), n: fresh ? 1 : r.n + 1, round: r.round + 1 }))
  }
  return <>
    <Game key={run.round} board={run.board} level={run.level} kicker={`${run.level.toUpperCase()} · RULE ${run.n}`} onHelp={help.show} paused={help.open} onNext={() => deal(run.level, false)}
      picker={<LevelBar levels={LEVELS} level={run.level} onLevel={l => deal(l, true)} newLabel="New rule" tone="lilac"
        onNew={() => { markTried('rule'); deal(run.level, false) }} info={<span className="whitespace-nowrap">{INFO[run.level]}</span>} />} />
    <AnimatePresence>{help.open && <RuleHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'test' | 'prove' | 'won' | 'shown'

/** What each test ruled out, what none of them did, and one way to do it in par. */
function Story({ board, tests }: { board: Board; tests: readonly Trio[] }) {
  const outs = knockouts(board, tests), left = standing(board.suspects, board.rule, tests).filter(i => i !== board.rule)
  const names = (ids: readonly string[]) => ids.map(i => ruleOf(i).name).join(' · ')
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">What your tests ruled out</h2>
      <ul className="mt-2 grid gap-2 text-[15px] font-semibold leading-snug text-body">
        {tests.map((t, i) => {
          const ok = passes(board.rule, t)
          return (
            <motion.li key={show(t)} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.08 }} className="flex items-start gap-2">
              <TrioTiles t={t} />
              <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full text-deep" style={{ background: PALETTE[ok ? 'mint' : 'coral'][0] }}><Icon name={ok ? 'check' : 'x'} size={13} weight={4} /></span>
              <span className={outs[i].length ? '' : 'text-muted'}>{outs[i].length ? names(outs[i]) : 'Nothing new'}</span>
            </motion.li>
          )
        })}
      </ul>
      {left.length > 0 && <p className="mt-3 rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold leading-snug text-body">Never ruled out: <b className="text-ink">{names(left)}</b>.</p>}
      <p className="mt-3 text-[15px] font-semibold leading-relaxed text-body">
        Par {board.par}: {board.best.map((t, i) => <span key={show(t)}>{i > 0 && ' and '}<TrioTiles t={t} /></span>)} would have ruled out every other rule.
      </p>
    </Card>
  )
}

function Game({ board, level, kicker, onNext, onHelp, paused, picker }: { board: Board; level: Level; kicker: string; paused: boolean; onNext: () => void; onHelp: () => void; picker: ReactNode }) {
  const still = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('test')
  const [trio, setTrio] = useState<Trio>(board.open)
  const [sel, setSel] = useState(0)
  const [tests, setTests] = useState<Trio[]>([])
  /** Trios you judged at the door before a wrong call: you know their answers now, but they aren't tests. */
  const [judged, setJudged] = useState<Trio[]>([])
  const [proof, setProof] = useState<Trio[]>([])
  const [k, setK] = useState(0)
  const [slips, setSlips] = useState(0)
  const [fly, setFly] = useState<Fly | null>(null)
  const [bruno, setBruno] = useState<DoorMood>('idle')
  const [hop, setHop] = useState(0)
  const [bookOpen, setBookOpen] = useState(false)
  const [marked, setMarked] = useState<ReadonlySet<string>>(() => new Set())
  const [line, setLine] = useState<ReactNode>(<><b className="text-ink">{show(board.open)}</b> gets in. Which trio would you send next?</>)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  useImmersive(!celebrate)
  const startedAt = useRef(Date.now())

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  /** What happens once the trio on its way has gone. Typing the next one skips the walk, so nobody waits for it. */
  const landing = useRef<(() => void) | null>(null)
  const ids = useRef(0)
  const land = () => {
    const f = landing.current
    if (!f) return
    timers.current.forEach(clearTimeout); timers.current = []; landing.current = null
    setFly(null); setBruno('idle'); setHop(n => n + 1); f()
  }
  const send = (t: Trio, ask: boolean, label: string | undefined, after: () => void, ms = 950) => {
    const ok = passes(board.rule, t), id = ++ids.current
    landing.current = after
    const go = () => { setFly({ id, t, ok, stage: 'go', label }); setBruno(ok ? 'yes' : 'no'); if (ok) sfx.ruleIn(); else sfx.ruleAway(); buzz(ok ? 20 : 35) }
    if (ask) { setFly({ id, t, ok, stage: 'ask' }); setBruno('think'); sfx.ruleKnock(); later(go, 380); later(land, 380 + ms) }
    else { go(); later(land, ms) }
  }
  useEffect(() => () => { timers.current.forEach(clearTimeout); timers.current = []; landing.current = null }, [])
  // The first trio walks in by itself, so you see what a yes looks like before you touch anything (and once How to play is out of the way).
  const greeted = useRef(false)
  useEffect(() => {
    if (paused || greeted.current) return
    const id = window.setTimeout(() => {
      if (greeted.current || landing.current) return
      greeted.current = true
      send(board.open, false, undefined, () => {}, 1000)
    }, 450)
    return () => clearTimeout(id)
  }, [paused])

  // A narrow rule's proof can bring back a trio you'd already seen, so each shows once.
  const seen = [...new Map([board.open, ...tests, ...judged].map(t => [at(t), t])).values()]
  const rules = book(level), left = standing(rules, board.rule, seen)
  /** Easy crosses rules off for you; on the other levels that's your job. */
  const auto = level === 'Easy'
  const tried = seen.some(t => at(t) === at(trio))
  const ended = phase === 'won' || phase === 'shown'

  const key = (v: number) => {
    if (phase !== 'test') return
    greeted.current = true
    land()
    sfx.ruleDigit(v); buzz(5)
    setTrio(t => t.map((x, i) => (i === sel ? v : x)) as unknown as Trio)
    setSel(s => (s + 1) % 3)
  }

  const test = () => {
    if (phase !== 'test' || tried || landing.current) return
    const t = trio, ok = passes(board.rule, t)
    send(t, true, undefined, () => {
      const now = [...tests, t], gone = left.length - standing(left, board.rule, [t]).length, run = yesRun(board.rule, now)
      setTests(now)
      if (bookOpen && auto && gone) sfx.ruleFlip(gone)
      if (!ok) { react('aha'); setLine(<>A no! What’s different about that one?</>) }
      else if (run >= 3) { react('shrug'); setLine(<>{run} in a row got in. Which trio would your rule turn <b className="text-ink">away</b>?</>) }
      else { react('correct'); setLine(<>In they go. Your rule, or a simpler one?</>) }
    })
  }

  const takeDoor = () => {
    if (phase !== 'test' || !tests.length) return
    // A test still on its way in counts as seen too.
    const last = fly ? [fly.t] : []
    land()
    setProof(makeProof(board, [...tests, ...last, ...judged])); setK(0); setPhase('prove'); setHop(n => n + 1)
    sfx.ruleYours(); react('ready')
    setLine(<>Bruno’s on his break. <b className="text-ink">You’re on the door:</b> who gets in?</>)
  }

  const judge = (say: boolean) => {
    if (phase !== 'prove' || landing.current) return
    const t = proof[k], ok = passes(board.rule, t)
    if (say === ok) {
      send(t, false, 'Right!', () => {
        if (k + 1 < PROOF) { setK(k + 1); setLine(<>{PROOF - k - 1} to go.</>); return }
        win()
      }, 640)
      return
    }
    markTried('rule')
    setSlips(s => s + 1); react('oops'); sfx.wrong(); buzz(60)
    setLine(<><b className="text-ink">{show(t)}</b> {ok ? 'fits the rule' : 'doesn’t fit the rule'}. So yours isn’t quite it. Test some more.</>)
    send(t, false, ok ? 'Should get in!' : 'Shouldn’t get in!', () => { setJudged(j => [...j, ...proof.slice(0, k + 1)]); setPhase('test'); setTrio(t); setSel(0) }, 1700)
  }

  const win = () => {
    const stars = starsFor(tests.length, board.par, slips)
    const reward = completeOther('rule', {
      correct: 1, attempted: 1, durationMs: Date.now() - startedAt.current, score: stars, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: false,
    })
    setWon({ reward, stars }); setPhase('won'); react('party')
    setLine(<>That’s it: <b className="text-ink">{ruleOf(board.rule).name}</b>!</>)
    sfx.solved(stars === 3); blast(stars === 3 ? 0.9 : 0.5); buzz(40)
    later(() => setCelebrate(true), 2600)
  }

  const giveUp = () => {
    if (phase !== 'test') return
    land(); markTried('rule'); setPhase('shown'); sfx.womp(); react('encourage')
    setLine(<>The rule was <b className="text-ink">{ruleOf(board.rule).name}</b>. Here’s what your tests said.</>)
  }

  // Keyboard: digits fill the trio, arrows move along it, Enter tries it; at the door, ← turns away and → lets in.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key >= '1' && e.key <= '9') key(Number(e.key))
      else if (e.key === 'ArrowLeft') { if (phase === 'prove') judge(false); else setSel(s => (s + 2) % 3) }
      else if (e.key === 'ArrowRight') { if (phase === 'prove') judge(true); else setSel(s => (s + 1) % 3) }
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) test()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const name = ruleOf(board.rule).name
  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'starstruck' : 'party'} headline={name}
      sub={slips ? 'You found it. Each wrong call at the door costs a star.' : tests.length > board.par + SPARE ? `You found it. ${board.par + SPARE} tests or fewer earn 3 stars.` : 'You found the rule and proved it.'}
      onAgain={onNext} againLabel="Next rule"
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="TESTS" tone="mint">{tests.length}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par}</PopTile>
      </>}>
      <Story board={board} tests={tests} />
    </Celebrate>
  )

  // Bruno only dozes while you're doing his job right.
  const wrongCall = phase === 'prove' && !!fly?.label && fly.label !== 'Right!'
  const size = Math.min(448, typeof window === 'undefined' ? 358 : window.innerWidth - 32)
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Rule" sub="Work out who gets in, then prove it." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="mb-3 flex items-center justify-between rounded-3xl bg-card px-4 py-2 text-sm font-extrabold text-muted shadow-[0_5px_0_var(--color-side)]">
        <span>Tests <motion.b key={tests.length} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="num inline-block font-display text-lg text-ink">{tests.length}</motion.b></span>
        <span>Par <b className="num font-display text-lg text-ink">{board.par}</b></span>
        <span className="flex items-center gap-0.5" aria-label={`${starsFor(tests.length, board.par, slips)} stars in reach`}>
          {[1, 2, 3].map(s => {
            const on = s <= starsFor(tests.length, board.par, slips)
            return <motion.span key={s} initial={false} animate={{ scale: on ? 1 : 0.75, rotate: on ? 0 : -25, opacity: on ? 1 : 0.35 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }} className="text-sun">
              <Icon name="star" size={22} fill="currentColor" /></motion.span>
          })}
        </span>
      </div>

      <Door size={size} still={still} onSel={phase === 'test' ? i => { sfx.tap(); setSel(i) } : undefined} v={{
        trio: phase === 'prove' ? proof[k] : trio, sel: phase === 'test' ? sel : null, fly, bruno, n: hop,
        sign: ended ? name : null, proving: phase === 'prove' && !wrongCall, party: phase === 'won', waiting: phase === 'prove' ? PROOF - k - 1 : 0,
      }} />

      <div className="mt-3"><PiSays pi={pi}>{line}</PiSays></div>

      {phase === 'test' && <>
        <div className="mt-3"><DigitKeys onKey={key} /></div>
        <div className="mt-3 grid grid-cols-[3fr_2fr] gap-2">
          <Btn tone="mint" silent onClick={test} disabled={tried} className="px-2 text-xl">{tried ? `${show(trio)}: seen it` : `Try ${show(trio)}`}</Btn>
          <Btn tone="sun" silent onClick={takeDoor} disabled={!tests.length} className="px-2">I know it!</Btn>
        </div>
      </>}
      {phase === 'prove' && <>
        <div className="mt-3 flex justify-center gap-1.5" aria-label={`Trio ${k + 1} of ${PROOF}`}>
          {proof.map((t, i) => <motion.span key={show(t)} initial={false} className="size-3.5 rounded-full" animate={{ scale: i === k ? 1.35 : 1, background: i < k ? PALETTE.mint[0] : i === k ? PALETTE.sun[0] : '#9a85e6', opacity: i > k ? 0.35 : 1 }} />)}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Btn tone="coral" silent onClick={() => judge(false)} className="text-xl">Turn away</Btn>
          <Btn tone="mint" silent onClick={() => judge(true)} className="text-xl">Let in</Btn>
        </div>
      </>}
      {phase === 'shown' && <>
        <div className="mt-3"><Btn tone="mint" className="w-full text-xl" onClick={onNext}>New rule</Btn></div>
        {tests.length > 0 && <div className="mt-4"><Story board={board} tests={tests} /></div>}
      </>}

      <div className="mt-4 grid gap-2">
        <Strip ok trios={seen.filter(t => passes(board.rule, t))} still={still} />
        <Strip ok={false} trios={seen.filter(t => !passes(board.rule, t))} still={still} />
      </div>

      {!ended && (
        <div className="mt-3 flex items-center justify-center gap-2">
          <Chip on={bookOpen} onClick={() => setBookOpen(o => !o)}><Icon name="book" size={16} className="mr-1 inline" />Rule book</Chip>
          {phase === 'test' && tests.length > 0 && <HoldBtn onDone={giveUp}>Hold to see the rule</HoldBtn>}
        </div>
      )}
      <AnimatePresence>
        {bookOpen && !ended && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="mt-3">
            <p className="mb-2 text-center text-sm font-bold text-muted">{auto ? `It’s one of these. ${left.length} still ${left.length === 1 ? 'fits' : 'fit'}.` : 'It’s one of these. Tap a rule to cross it off.'}</p>
            <div className="grid grid-cols-2 gap-2">
              {rules.map((id, i) => (
                <RuleCard key={id} name={ruleOf(id).name} eg={ruleOf(id).eg} k={i} still={still} out={auto ? !left.includes(id) : marked.has(id)}
                  onClick={auto ? undefined : () => { sfx.ruleFlip(); setMarked(m => { const s = new Set(m); if (!s.delete(id)) s.add(id); return s }) }} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Strategy mode="rule">
        <p className="mt-2 font-semibold leading-relaxed text-body">A yes to a trio you expected to pass teaches you very little, because lots of other rules say yes to it too. If you think the rule is "all even", 2-6-8 can’t tell you whether you’re wrong. 3-5-7 can.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">So test against yourself. Say your rule out loud, then send a trio that breaks it. If it gets in, your rule is wrong and you’ve saved yourself a wrong call. If it’s turned away, you have real evidence.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Change one thing at a time: the order, then even or odd, then the size. And before you take the door, ask whether a simpler rule would have let in the same trios.</p>
      </Strategy>
    </div>
  )
}
