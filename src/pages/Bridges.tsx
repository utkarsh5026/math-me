import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Strategy from '../components/Strategy'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BridgesHowTo from '../components/BridgesHowTo'
import { marchOf, OddProof, Sea, useBeat, type Laid } from '../components/BridgesPieces'
import { advise, cutOff, degrees, generate, GENTLE, levelKey, LEVELS, maker, press, solved, SPEC, starsFor, tightest, toward, xpForBoard, type Board, type Level } from '../lib/bridges'
import { CAPPED_STARS, gaveMove, HINT_STEPS } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import { formatMs } from '../lib/dates'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Bridges (Hashiwokakero), the Islands design with an animal living on every
 * island: drag plank bridges between them until every number is met and
 * everyone is linked. One drag can go on through several islands. Finishing a
 * group while others are still outside cuts it off, which costs a star. The
 * rules, the solver and the board maker live in src/lib/bridges.ts.
 */

const LEVEL_KEY = 'mathme:bridges:level'
/** Seconds after the last bridge until the stars can be collected. Pi may still be walking: nobody has to wait for it. */
const CARD_IN = 1.2

/** Someone new to Easy gets boards that counting alone finishes first. */
const isNew = () => getData().sessions.filter(s => s.mode === 'bridges' && s.correct > 0).length < GENTLE

/**
 * Boards made ahead while you play, a few milliseconds at a time: a phone can
 * take most of a second to find a Hard one. Easy ones are quick, and depend on
 * how many you have solved, so those are made when they are asked for.
 */
function useDealer() {
  const ready = useRef(new Map<Level, Board>()), [dealt, setDealt] = useState(0)
  useEffect(() => {
    const todo = LEVELS.filter(l => l !== 'Easy' && !ready.current.has(l)).map(l => ({ l, make: maker(l) }))
    let t = 0
    const go = () => {
      const job = todo[0], until = performance.now() + 4
      if (!job) return
      let b: Board | null = null
      while (!b && performance.now() < until) b = job.make()
      if (b) { ready.current.set(job.l, b); todo.shift() }
      t = window.setTimeout(go, 40)
    }
    t = window.setTimeout(go, 1500)
    return () => clearTimeout(t)
  }, [dealt])
  return (level: Level) => {
    const b = ready.current.get(level)
    ready.current.delete(level); setDealt(d => d + 1)
    return b ?? generate(level, Math.random, level === 'Easy' && isNew())
  }
}

export default function Bridges() {
  const take = useDealer()
  const [deck, setDeck] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level, board: generate(level, Math.random, level === 'Easy' && isNew()), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, level)
    const board = take(level)
    setDeck(e => ({ level, board, n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = deck
  const help = useHowTo('bridges')

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · BOARD ${n}`} paused={help.open} onHelp={help.show} onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => deal(level, false)} tone="mint"
        info={<span>{board.isles.length} islands · {SPEC[level].odd ? "some can't be done" : 'one answer, no guessing'}</span>} />} />
    <AnimatePresence>{help.open && <BridgesHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type End = null | 'won' | 'proved'

function Game({ board: b, kicker, paused, onHelp, onNext, picker }: { board: Board; kicker: string; paused: boolean; onHelp: () => void; onNext: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [laid, setLaid] = useState<Laid>(() => ({ v: b.gaps.map(() => 0), from: b.gaps.map(g => g[0]) }))
  const [hist, setHist] = useState<Laid[]>([])
  // The board and the groups cut off as they are this instant: one drag can lay several bridges before the page is drawn again.
  const now = useRef(laid), lost = useRef(0), over = useRef(false)
  const [cuts, setCuts] = useState(0)
  const [hint, setHint] = useState(0)
  const [ring, setRing] = useState<number | null>(null)
  const [claimed, setClaimed] = useState(false)
  const [end, setEnd] = useState<End>(null)
  const [msg, setMsg] = useState('')
  const [beat, feel] = useBeat()
  const [done, setDone] = useState<null | { reward: Reward; stars: number; ms: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const started = useRef(performance.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, s: number) => { timers.current.push(window.setTimeout(fn, s * 1000)) }
  const [acted, setActed] = useState(false)
  // The page only moves once the finger is up, or the islands would slide away under a long drag.
  const holding = useRef(false)
  const onHold = (held: boolean) => { holding.current = held; if (!held && now.current.v.some(Boolean)) setActed(true) }
  // Once you play, the tab bar goes and the board scrolls up, so the board and the buttons share one screen.
  const top = useRef<HTMLDivElement>(null), busy = acted && !celebrate
  useImmersive(busy)
  useEffect(() => { if (busy) top.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }) }, [busy, reduce])
  // The clock runs from first sight of the board, since spotting an odd total takes no moves; reading How to play first doesn't count.
  useEffect(() => { if (!paused && !acted) started.current = performance.now() }, [paused, acted])

  const { v } = laid, deg = degrees(b, v), happy = deg.filter((d, i) => d === b.isles[i][2]).length
  const capped = claimed || gaveMove(hint), stars = starsFor(cuts, capped)

  function finish(how: Exclude<End, null>) {
    const ms = performance.now() - started.current, stars = starsFor(lost.current, capped)
    over.current = true; setEnd(how); setRing(null)
    setDone({ stars, ms, reward: completeOther('bridges', { correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: capped, ...(how === 'proved' ? { proved: true } : {}) }) })
  }

  /** Put the board in a new state and react to it. */
  function put(next: Laid) {
    const was = now.current, had = degrees(b, was.v), has = degrees(b, next.v), met = b.isles.map((x, i) => has[i] === x[2])
    now.current = next
    if (!holding.current) setActed(true)
    setHist(h => [...h, was]); setLaid(next); setRing(null); setMsg('')
    if (met.some((m, i) => m && had[i] !== b.isles[i][2])) sfx.bridgeFull(met.filter(Boolean).length - 1)
    if (solved(b, next.v)) {
      finish('won'); react('party'); buzz(30); setMsg(reduce ? 'Everyone is linked!' : 'Everyone is linked! Here comes Pi.')
      if (reduce) return
      // Each islander sings out as Pi gets there.
      const march = marchOf(b, next.v), first = b.isles.map((_, i) => i).sort((x, y) => march.at[x] - march.at[y])
      first.forEach((i, n) => later(() => { sfx.plink(Math.min(n, 11)); if (n % 2) sfx.islander(i, 'yay') }, march.at[i]))
      later(() => blast(0.7), march.end)
      return
    }
    const before = cutOff(b, was.v), stray = cutOff(b, next.v).find(g => !before.includes(g))
    if (stray !== undefined) {
      setCuts(++lost.current); markTried('bridges'); sfx.bridgeCut(); later(() => sfx.islander(stray, 'ow'), 0.35); buzz(60); react('oops')
      setMsg('Cut off! Those islands are full, but others are still outside. That costs a star.')
    }
  }
  const refuse = (no: readonly number[], gap: number, text: string) => { sfx.bump(); buzz(20); if (no.length) sfx.islander(no[0], 'no'); feel({ no, gap }); setMsg(text); return false }

  /** One go at a gap. When one drag runs on through several islands, a gap that can't take more is walked over, not cleared. False when it was refused. */
  function build(k: number, from: number, run = false): boolean {
    if (over.current) return false
    const old = now.current, p = press(b, old.v, k), to = b.gaps[k][0] === from ? b.gaps[k][1] : b.gaps[k][0]
    if (!p.ok) return p.why === 'cross' ? refuse([], p.gap, "Bridges can't cross.") : refuse(p.isles, -1, p.isles.length > 1 ? 'Both of those are full.' : 'That island is full.')
    if (run && p.v[k] < old.v[k]) return true
    if (p.v[k]) { sfx.bridgeLay(p.v[k]); buzz(8); later(() => sfx.islander(to, 'yay'), 0.16); feel({ yay: [from, to], run: p.v[k] === 1 ? [from, to] : null }) } else sfx.retract()
    put({ v: p.v, from: old.from.map((x, o) => (o === k ? from : x)) })
    return !over.current
  }
  const drag = (i: number, dr: number, dc: number, run: boolean) => {
    const k = toward(b, i, dr, dc)
    return k < 0 ? refuse([i], -1, 'Nobody lives that way.') : build(k, i, run)
  }
  const show = (to: Laid) => { now.current = to; setLaid(to); sfx.retract(); feel({}); setRing(null); setMsg('') }
  const undo = () => { if (!hist.length || end) return; setHist(h => h.slice(0, -1)); show(hist[hist.length - 1]) }
  const clear = () => { if (end || !v.some(Boolean)) return; setHist(h => [...h, laid]); show({ ...laid, v: v.map(() => 0) }) }

  const cant = () => {
    if (end || claimed) return
    setActed(true); markTried('bridges')
    if (!b.answer) { finish('proved'); react('proud'); buzz(40); setMsg('You proved it!'); return }
    setClaimed(true); sfx.wrong(); buzz(60); react('encourage')
    setMsg(`It can be done, and there's exactly one way. Max ${CAPPED_STARS} stars now.`)
  }

  function askHint() {
    if (end) return
    markTried('bridges'); react('aha')
    if (hint === 0) { setHint(1); setMsg('Compare each number with the most its neighbours could give. Nobody gives more than 2.'); return }
    if (hint === 1) {
      const i = tightest(b, v)
      setHint(2); setRing(i)
      setMsg(i === null ? "Every number is met, but they aren't all linked. Something has to come undone." : 'Look at the ringed island. It has the least room to spare.')
      return
    }
    setHint(HINT_STEPS)
    const a = advise(b, v)
    if (!a) { setMsg('Pi says: add up all the numbers. How many ends does a bridge have?'); return }
    if (a.to) sfx.bridgeLay(a.to); else sfx.retract()
    if (a.to > v[a.gap]) feel({ yay: b.gaps[a.gap] })
    const next = v.map((x, k) => (k === a.gap ? a.to : x))
    put({ ...laid, v: next })
    if (!solved(b, next)) setMsg(a.to < v[a.gap] ? "Pi took up a bridge that didn't belong." : 'Pi put one gap right for you.')
  }

  // Keyboard: arrows on a focused island build; Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (!paused && !celebrate && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'z') undo() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (done && celebrate) return (
    <Celebrate stars={done.stars} perfect={done.stars === 3} reward={done.reward} kicker={kicker} mood={done.stars === 3 ? 'party' : 'proud'} headline={end === 'proved' ? "It can't be done!" : 'Every island linked!'}
      sub={end === 'proved' ? 'One end is always left over' : cuts ? 'Can you do one without cutting anyone off?' : 'Nobody was ever cut off'} onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="TIME" tone="sky">{formatMs(done.ms)}</PopTile>
        <PopTile label="CUT OFF" tone="pink">{cuts}</PopTile>
        <PopTile label="STARS" tone="sun">{done.stars}/3</PopTile>
      </>} />
  )

  const collect = <Btn tone="mint" className="mt-4 w-full" onClick={() => { timers.current.forEach(clearTimeout); setCelebrate(true) }}>Collect stars</Btn>
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Bridges" sub="Fit every number. Link every island." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div ref={top} className="mb-2 flex scroll-mt-2 items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="grid min-h-14 flex-1 items-center text-[15px] font-bold leading-snug" aria-live="polite">{msg || (v.some(Boolean) ? 'Who has no choice left?' : 'Drag from one islander to the next. Keep going to build a whole row.')}</p>
      </div>
      <div className="mx-auto max-w-[440px]">
        <div className="mb-2 flex items-center justify-between text-sm font-bold text-muted">
          <span><b className="num text-ink">{happy}</b>/{b.isles.length} happy</span>
          <span className="flex items-center gap-0.5" role="img" aria-label={`Worth ${stars} stars so far`}>{[0, 1, 2].map(s => <Icon key={s} name="star" size={18} className={s < stars ? 'text-sun' : 'text-line'} fill="currentColor" />)}</span>
          <button type="button" aria-label="Clear the board" disabled={!!end} onClick={clear} className="grid size-11 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-50"><Icon name="refresh" size={20} /></button>
        </div>
        <Sea b={b} w={b.w} h={b.h} laid={laid} won={end === 'won'} still={reduce} alive beat={beat} ring={ring} onGap={end ? undefined : k => build(k, b.gaps[k][0])} onDrag={end ? undefined : drag} onHold={onHold} />
      </div>

      {end ? (
        <motion.div className="mt-5" initial={reduce ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce || end === 'proved' ? 0 : CARD_IN, type: 'spring', stiffness: 320, damping: 26 }}>
          {end === 'proved' ? <OddProof b={b} reduce={reduce}>{collect}</OddProof> : <Card className="text-center"><p className="font-semibold text-body">{v.reduce((s, x) => s + x, 0)} bridges, and Pi can walk to every island.</p>{collect}</Card>}
        </motion.div>
      ) : <>
        <div className={`mt-5 grid gap-3 ${SPEC[b.level].odd ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <Btn tone="white" depth={5} silent className="px-3 text-base" disabled={!hist.length} onClick={undo}>Undo</Btn>
          <HintBtn step={hint} ready={hist.length > 0} unit="bridge" onHint={askHint} again={hint >= HINT_STEPS ? 'Hold: one more' : undefined} />
          {SPEC[b.level].odd > 0 && <CantBtn onClick={cant} disabled={claimed} />}
        </div>
        <p className="mt-4 text-center text-sm font-semibold text-muted">Drag again for a second bridge, and again to clear it. Finishing a group while others are outside costs a star.</p>
      </>}

      <Strategy mode="bridges">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start where there's no choice. A neighbour gives at most 2, so a 4 in a corner takes both bridges on both sides, and so does a 6 with three neighbours. One less than full still tells you something: a 3 in a corner needs at least one bridge each way.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then think about who gets left out. Two 1s joined together are finished, and so are two 2s joined twice, so while other islands are waiting that can never be right. Each bridge you lay also blocks whatever wanted to cross it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">No choice left anywhere? Ask "what if?" Pick one gap and imagine a bridge in it. If that leaves some number short, or shuts a group off from everyone else, it can't be there, and now you know something for sure. Most Easy boards need at least one of those, Medium two and Hard three.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">And before you start, think about ends. Every bridge has two of them, and each end adds one to some island's number. So what kind of number must all the islands add up to?</p>
      </Strategy>
    </div>
  )
}
