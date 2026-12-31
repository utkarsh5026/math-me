import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { HoldBtn, LevelBar, parResult, PiWay, type Retry, useRetry } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import LadderHowTo from '../components/LadderHowTo'
import { WordShelf } from '../components/WordCard'
import { Keys, NetworkPic, PairBanner, pairBlend, ParPips, RelayFloors, RelayGauge, WordRow } from '../components/LadderPieces'
import { changedAt, dealRelay, deck, floor, fromGoal, levelKey, LEVELS, loadRelay, network, nextWord, opposites, relayScore, RULES, saveRelay, shortestLadders, starsFor, xpForBoard, type Board, type LegResult, type Level } from '../lib/ladder'
import { checkStep, loadWords, type Dict, type StepCheck, type WordLength } from '../lib/words'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Ladder, the "Climb" design: the start word at the bottom, the goal at the
 * top as a dashed ghost row, and each new word a rung you climb onto, with Pi
 * climbing beside you. Change a letter by tapping its tile and picking a new
 * one, or type the whole next word. The rules, generator and par live in
 * src/lib/ladder.ts, the word lists in src/lib/words.ts.
 *
 * Relays (the Tower look): every ladder is a leg of a five-leg relay, and the
 * goal you reach is handed down to start the next leg. Finished legs stack as
 * floors under the start word, a gauge up the side shows the leg you're on,
 * and the last leg ends on a screen with the whole tower against total par.
 * A relay in progress is kept in storage until it's finished or replaced.
 *
 * Opposite ladders (the Banner look): at a level with pairs, a relay's last leg
 * is one from the hand-made list (src/data/opposites.json), dealt from a
 * shuffled deck so none repeats until all are played. The pair is the board's
 * title, the rails fade from the start's colour to the goal's, and the words
 * meet on a solve.
 */

const LEVEL_KEY = 'mathme:ladder:level'
const INPUT_KEY = 'mathme:ladder:input'
const RELAY_KEY = 'mathme:ladder:relay'
type Input = 'tap' | 'type'
const INPUTS = ['tap', 'type'] as const

const FAIL: Record<Exclude<StepCheck, 'ok'>, string> = {
  same: 'Change a letter first.',
  length: 'Change a letter first.',
  two: 'Change exactly one letter.',
  word: "That's not in the word list.",
}

export default function Ladder() {
  const [dicts, setDicts] = useState<Record<WordLength, Dict> | null>(null)
  useEffect(() => { let live = true; loadWords().then(d => { if (live) setDicts(d) }); return () => { live = false } }, [])
  const help = useHowTo('ladder')
  return <>
    {dicts ? <Deal dicts={dicts} onHelp={help.show} paused={help.open} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <LadderHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Ladder" sub="Climb to the goal word, one letter at a time." action={<HowToBtn onClick={onHelp} />} />
}

function Loading({ onHelp }: { onHelp: () => void }) {
  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      <div className="mt-10 flex flex-col items-center gap-2 text-center">
        <Mascot mood="think" size={84} />
        <p className="font-bold text-muted">Fetching the words…</p>
      </div>
    </div>
  )
}

/** The relay being played: its legs, how each finished leg went, the leg being climbed and which relay of the visit it is. */
interface RelayRun { level: Level; legs: Board[]; results: LegResult[]; leg: number; n: number }

function readSaved(): unknown {
  try { return JSON.parse(localStorage.getItem(RELAY_KEY) ?? 'null') } catch { return null }
}

function Deal({ dicts, onHelp, paused }: { dicts: Record<WordLength, Dict>; onHelp: () => void; paused: boolean }) {
  const dictOf = (l: Level) => dicts[RULES[l].len]
  // Opposite boards left to deal per level; a fresh shuffle when one runs out.
  const decks = useRef<Partial<Record<Level, Board[]>>>({})
  const newRelay = (l: Level, n: number, avoid?: Board): RelayRun => {
    const d = dictOf(l), pairs = opposites(d, l)
    if (pairs.length && !decks.current[l]?.length) decks.current[l] = deck(pairs, Math.random, avoid)
    const dk = decks.current[l] ?? []
    const { legs, pair } = dealRelay(d, l, dk)
    if (pair !== null) dk.splice(pair, 1)
    return { level: l, legs, results: [], leg: 0, n }
  }
  const [run, setRun] = useState<RelayRun>(() => {
    const l = loadPref<Level>(LEVEL_KEY, '4', LEVELS)
    const saved = loadRelay(dictOf(l), l, readSaved())
    return saved ? { level: l, ...saved, leg: saved.results.length } : newRelay(l, 1)
  })
  useEffect(() => {
    try {
      if (run.results.length < run.legs.length) localStorage.setItem(RELAY_KEY, JSON.stringify(saveRelay(run.legs, run.results, run.n)))
      else localStorage.removeItem(RELAY_KEY)
    } catch { /* storage disabled: the relay lasts this visit */ }
  }, [run])
  const [input, setInputNow] = useState<Input>(() => loadPref<Input>(INPUT_KEY, 'tap', INPUTS))
  const setInput = (v: Input) => { savePref(INPUT_KEY, v); setInputNow(v) }
  const [round, setRound] = useState(0)
  const fresh = (l: Level, n: number) => {
    savePref(LEVEL_KEY, l)
    setRun(newRelay(l, n, run.legs[run.legs.length - 1]))
    setRound(r => r + 1)
  }
  const { level, legs, leg, n, results } = run, r = RULES[level], board = legs[leg]
  /** A leg again, for its third star. The relay keeps each leg's first result (onLegDone only adds one). */
  const retry = useRetry(board, () => setRound(x => x + 1))
  return (
    <Game key={`${n}-${leg}-${round}`} dict={dictOf(level)} board={board} level={level} kicker={`${level} LETTERS · RELAY ${n} · LEG ${leg + 1} OF ${legs.length}`}
      input={input} setInput={setInput} onHelp={onHelp} paused={paused} onRestart={() => { markTried('ladder'); setRound(x => x + 1) }} retry={retry}
      relay={{ legs, leg, results }}
      onLegDone={res => setRun(x => (x.results.length === x.leg ? { ...x, results: [...x.results, res] } : x))}
      onNext={() => {
        if (leg + 1 < legs.length) { sfx.floorUp(); setRun(x => ({ ...x, leg: x.leg + 1 })) }
        else fresh(level, n + 1)
      }}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => fresh(l, 1)} newLabel="New relay" tone="pink" onNew={() => { markTried('ladder'); fresh(level, n + 1) }}
        info={<span className="whitespace-nowrap">{r.len}-letter words · par {parRange(r.par)} a leg</span>} />} />
  )
}

function Game({ dict, board, level, kicker, input, setInput, onHelp, paused, onNext, onRestart, retry, picker, relay, onLegDone }: {
  dict: Dict; board: Board; level: Level; kicker: string; input: Input; setInput: (v: Input) => void
  onHelp: () => void; paused: boolean; onNext: () => void; onRestart: () => void; retry: Retry; picker: ReactNode
  /** The relay this board is a leg of: all its legs, which one this is, and how the earlier ones went. */
  relay: { legs: readonly Board[]; leg: number; results: readonly LegResult[] }
  /** Called once when this leg's goal is reached, with how it went. */
  onLegDone: (r: LegResult) => void
}) {
  const reduce = useReducedMotion()
  const [path, setPath] = useState<string[]>([board.start])
  const [sel, setSel] = useState<number | null>(null)
  const [draft, setDraft] = useState('')
  const [shake, setShake] = useState(0)
  const [msg, setMsg] = useState('')
  const [hint, setHint] = useState(0)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const front = path[path.length - 1], steps = path.length - 1, len = board.start.length
  const last = relay.leg === relay.legs.length - 1
  const toGoal = useMemo(() => fromGoal(dict, board.goal), [dict, board.goal])

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(steps > 0 && !celebrate)
  useEffect(() => { setSel(null); setDraft('') }, [input])
  // An opposite board opens with its two-note chime.
  useEffect(() => { if (board.tones) sfx.pair() }, [board])

  const helped = hint >= 3 || retry.seen
  /** The shortest ladder has been opened after the solve. */
  const [looked, setLooked] = useState(false)

  function fail(why: Exclude<StepCheck, 'ok'>) {
    setMsg(FAIL[why]); setShake(s => s + 1)
    if (why === 'same' || why === 'length') return
    sfx.bump(); buzz(40); react('oops')
  }

  /** Try to climb onto `next`. Returns whether it was a legal step. */
  function climb(next: string): boolean {
    if (done) return false
    const why = checkStep(dict, front, next)
    if (why !== 'ok') { fail(why); return false }
    started.current ??= performance.now()
    const at = changedAt(front, next), now = steps + 1
    sfx.flap(at)
    setPath(p => [...p, next]); setSel(null); setMsg('')
    if (next === board.goal) {
      setDone(true); react('party')
      const stars = starsFor(now, board.par, helped)
      const ms = performance.now() - started.current
      const result = { steps: now, helped }
      onLegDone(result)
      // The relay bonus comes with the last leg, so the end screen shows it in the XP.
      const before = relay.results.slice(0, relay.leg)
      const bonus = last && retry.stars === null ? relayScore(relay.legs, [...before, result]).bonus : 0
      const reward = completeOther('ladder', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: now, xp: xpForBoard(level, stars) + bonus, tag: levelKey(level), stars, helped, par: now <= board.par && !helped })
      // The rungs light up bottom to top, a note higher each, then the leg card (or, after the last leg, the end screen).
      const gap = reduce ? 0 : 80
      if (!reduce) for (let i = 0; i <= now; i++) later(() => sfx.plink(i), 120 + i * gap)
      if (board.tones) later(() => sfx.meet(), 200 + (now + 1) * gap)
      if (last) later(() => sfx.relayDone([...before, relay.results[relay.leg] ?? result].map((r, i) => r.steps <= relay.legs[i].par)), reduce ? 300 : 500 + (now + 1) * gap)
      later(() => setWon({ reward, stars }), 200)
      later(() => setCelebrate(true), reduce ? 700 : (last ? 1500 : 900) + now * gap)
      return true
    }
    sfx.plink(now); react('correct')
    if (next[at] === board.goal[at]) later(() => sfx.brim(), 90)
    if (now === board.par) setMsg("That's par used up and you're not there yet. Undo, or finish for fewer stars.")
    return true
  }

  const undo = () => {
    if (done || steps === 0) return
    sfx.retract(); setPath(p => p.slice(0, -1)); setSel(null); setDraft(''); setMsg('')
  }

  const press = (k: string) => {
    if (done) return
    if (input === 'tap') {
      if (sel === null) { setMsg('Tap a letter of your word first.'); setShake(s => s + 1); return }
      climb(front.slice(0, sel) + k + front.slice(sel + 1))
      return
    }
    const d = (draft + k).slice(0, len)
    setDraft(d)
    if (d.length < len) return
    if (climb(d)) setDraft('')
    else later(() => setDraft(''), 380)
  }
  const back = () => { if (input === 'type') setDraft(d => d.slice(0, -1)); else setSel(null) }

  // Keyboard: letters type (or replace the picked tile), Backspace deletes, ← → pick a tile, Escape lets go, Ctrl/⌘+Z undoes.
  useEffect(() => {
    if (paused || done) return
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (/^[a-z]$/.test(k)) { e.preventDefault(); press(k) }
      else if (k === 'backspace') { e.preventDefault(); back() }
      else if (k === 'escape') { setSel(null); setDraft('') }
      else if (input === 'tap' && (k === 'arrowleft' || k === 'arrowright')) { e.preventDefault(); setSel(s => s === null ? (k === 'arrowleft' ? len - 1 : 0) : (s + (k === 'arrowleft' ? len - 1 : 1)) % len) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const takeHint = () => {
    if (done || steps === 0) return
    markTried('ladder')
    setHint(h => Math.min(3, h + 1)); react(hint >= 2 ? 'encourage' : 'aha')
  }
  const left = toGoal.get(front) ?? null
  const best = !done && hint >= 2 ? nextWord(dict, toGoal, front, board.also) : null
  const hintAt = best ? changedAt(front, best) : null

  const result = won && parResult({ moves: steps, par: board.par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'step', seen: looked }, retry, last ? 'Retry the last leg' : 'Retry this leg')
  const hideBest = !!result?.onRetry && !looked && !retry.seen
  const show = () => { sfx.tap(); setLooked(true) }
  /** What this leg counts for in the relay: its first finish. */
  const counted = relay.results[relay.leg] ?? { steps, helped }
  if (won && celebrate && last) {
    const f = floor(board)
    const net = network(dict, board, path)
    const results = [...relay.results.slice(0, relay.leg), counted]
    const score = relayScore(relay.legs, results)
    const over = score.steps - score.par
    return (
      <Celebrate stars={score.stars} rang reward={won.reward} kicker={kicker} headline={score.perfect ? 'A perfect relay!' : 'Relay done!'}
        sub={`${relay.legs[0].start.toUpperCase()} to ${board.goal.toUpperCase()} in ${relay.legs.length} legs`}
        onAgain={onNext} againLabel="Next relay"
        {...result} {...(result?.sub ? { sub: <>Last leg: {result.sub}</> } : {})}
        tiles={<>
          <PopTile label="STEPS" tone="sun">{score.steps}</PopTile>
          <PopTile label="PAR" tone="mint">{score.par}</PopTile>
          <PopTile label="STARS" tone="pink">{score.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Your tower</h2>
          <div className="mt-3"><RelayFloors legs={relay.legs} results={results} big /></div>
          <p className="mt-3 text-sm font-semibold leading-relaxed text-body">
            The relay's par is the sum of its legs' pars: each leg starts where the last one ended, so no leg can save steps for another.{' '}
            {score.perfect ? `Every leg was at par, which earns the relay bonus of ${score.bonus} XP.`
              : over > 0 ? `You took ${over} step${over === 1 ? '' : 's'} more than that in all. Gold floors were at par.`
                : "Every leg was at par, but Pi's word was used, so there's no relay bonus this time."}
          </p>
        </Card>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">{board.tones ? `${board.start.toUpperCase()} became ${board.goal.toUpperCase()}` : 'The last leg'}</h2>
          <div className="mt-2"><WordShelf rows={[{ words: path }]} tone={w => (w === board.start || w === board.goal ? 'sun' : 'sky')} note="Your ladder, start to finish. Tap any word to see what it means." /></div>
          <div className="mt-3"><PiWay hidden={hideBest} onShow={show} label="See the shortest ladders">
          <NetworkPic net={net} len={len} still={!!reduce} />
          <p className="mt-2 text-sm font-semibold leading-relaxed text-body">
            <b className="text-mint-d">Mint</b>: shortest ladders. <b className="text-violet-d">Violet</b>: yours.{' '}
            <span className="uppercase">{board.start}</span> and <span className="uppercase">{board.goal}</span> differ in {f.differ} letter{f.differ === 1 ? '' : 's'}, and a step changes one, so no ladder is shorter than {f.differ}.{' '}
            {f.detour > 0 ? `This one needed a detour: par is ${board.par}, so some letter had to change more than once.` : `Here par is exactly ${f.differ}: every step can fix a letter for good.`}
          </p>
          </PiWay></div>
        </Card>
      </Celebrate>
    )
  }

  // Opposite boards: the rails fade from the goal's colour at the top to the start's at the bottom.
  const rails = board.tones ? { background: `linear-gradient(to bottom, ${pairBlend(board.tones, 1)}, ${pairBlend(board.tones, 0)})` } : undefined
  const size = len <= 3 ? 56 : len === 4 ? 52 : len === 5 ? 46 : 40
  const relayPar = relay.legs.reduce((t, l) => t + l.par, 0)
  const relayTotal = relay.results.slice(0, relay.leg).reduce((t, x) => t + x.steps, 0) + steps
  // The goal row and the next leg's start row share a layoutId, so on the handoff the goal drops to the bottom of the ladder.
  const handoff = (w: string) => (reduce ? undefined : `ladder-relay-${w}`)
  const guide = msg || (done ? 'You made it!' : input === 'tap'
    ? (sel === null ? 'Tap a letter of your word to change it.' : `Pick a new letter ${sel + 1}.`)
    : `Type the next word, one letter different from ${front.toUpperCase()}.`)

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      {board.tones && <PairBanner start={board.start} goal={board.goal} tones={board.tones} won={done} />}
      <div className="mb-3 flex justify-center">
        <Segmented value={input} onChange={setInput} options={[{ v: 'tap', label: 'Tap a tile' }, { v: 'type', label: 'Type word' }]} />
      </div>
      <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <ParPips steps={steps} par={board.par} />
        <span className="num ml-auto whitespace-nowrap text-sm font-extrabold text-muted" aria-label={`Relay: ${relayTotal} steps, par ${relayPar}`}>
          Relay <b className="font-display text-lg text-ink">{relayTotal}</b>/{relayPar}
        </span>
        <button type="button" aria-label="Restart this ladder" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      {/* The ladder: rails behind, the goal at the top, your words climbing up from the start. */}
      <div className="relative mx-auto mt-4 max-w-sm">
        <RelayGauge legs={relay.legs} results={done ? [...relay.results.slice(0, relay.leg), counted] : relay.results.slice(0, relay.leg)} leg={relay.leg} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9%] w-2.5 rounded-full bg-side" style={rails} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[9%] w-2.5 rounded-full bg-side" style={rails} />
        <div className="relative flex flex-col gap-3 py-2">
          <motion.div layoutId={handoff(board.goal)} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
            <WordRow word={board.goal} size={size} state={done ? 'lit' : 'ghost'} label={`Goal: ${board.goal}`} />
          </motion.div>
          <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-lilac-d">{last ? 'Finish line' : `Goal of leg ${relay.leg + 1}`}</p>
          {input === 'type' && !done && <WordRow word={draft} aim={board.goal} size={size} state="draft" shake={shake} label="The word you are typing" />}
          <AnimatePresence initial={false}>
            {[...path].reverse().map((w, ri) => {
              const i = path.length - 1 - ri, isFront = i === path.length - 1
              return (
                <motion.div key={`${i}-${w}`} layout={!reduce} layoutId={i === 0 ? handoff(w) : undefined} initial={reduce ? false : { opacity: 0, y: -24, scale: 0.9 }}
                  animate={{ opacity: isFront || done ? 1 : 0.8, y: 0, scale: done ? [1, 1.08, 1] : 1 }} exit={{ opacity: 0, y: -20 }}
                  transition={done ? { delay: i * 0.08, duration: 0.25 } : { type: 'spring', stiffness: 500, damping: 26 }} className="relative flex items-center justify-center">
                  {isFront && (
                    <motion.div layoutId="ladder-pi" className="pointer-events-none absolute -left-1 bottom-0 z-10" transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
                      <Mascot {...pi} size={48} />
                    </motion.div>
                  )}
                  <WordRow word={w} aim={board.goal} size={isFront && !done ? size : size - 12}
                    sel={isFront && input === 'tap' && !done ? sel : null} hintAt={isFront ? hintAt : null}
                    onTile={isFront && input === 'tap' && !done ? t => { sfx.tap(); setSel(s => (s === t ? null : t)); setMsg('') } : undefined}
                    shake={isFront && input === 'tap' ? shake : undefined} label={isFront ? `Your word: ${w}` : undefined} />
                </motion.div>
              )
            })}
          </AnimatePresence>
          <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-muted">{relay.leg === 0 ? 'Start' : `Handed on from leg ${relay.leg}`}</p>
          <RelayFloors legs={relay.legs} results={relay.results.slice(0, relay.leg)} />
        </div>
      </div>

      {/* Docked to the bottom while playing: each step adds a rung above, which would otherwise push the keys off screen. */}
      {won && celebrate && !last
        ? <LegCard dict={dict} board={board} leg={relay.leg} steps={steps} stars={won.stars} xp={won.reward.xpGained}
            stillPerfect={relayScore(relay.legs, [...relay.results.slice(0, relay.leg), counted]).perfect} onNext={onNext}
            result={result} hideBest={hideBest} onShow={show} retried={retry.stars !== null} />
        : <div className={done ? '' : 'sticky bottom-0 z-20 -mx-4 bg-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur'}>
          <p className={`mt-1 min-h-6 text-center text-sm font-extrabold ${msg ? 'text-bad' : 'text-muted'}`} aria-live="polite">{guide}</p>
          <div className="mt-2">
            <Keys onKey={k => { sfx.tap(); press(k) }} onBack={input === 'type' ? () => { sfx.tap(); back() } : undefined}
              dim={input === 'tap' && sel === null} disabled={done} />
          </div>
        </div>}

      <AnimatePresence>
        {!done && <motion.div exit={{ opacity: 0 }} className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!steps} onClick={undo}>Undo</Btn>
          <HoldBtn onDone={takeHint} disabled={!steps || hint >= 3}>
            {!steps ? 'Hints after 1 step' : hint === 0 ? 'Hold for a hint' : hint === 1 ? 'Hold: where to look' : hint === 2 ? "Hold: Pi's word (max 2 stars)" : 'No more hints'}
          </HoldBtn>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>
        {hint > 0 && !done && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-3">
            <Card tone="sun" className="grid gap-1 text-sm font-bold">
              <p>{left === 0 ? 'You are on the goal.' : `${front.toUpperCase()} is ${left} step${left === 1 ? '' : 's'} from the goal. Watch this number as you climb.`}</p>
              {hint >= 2 && hintAt !== null && hintAt >= 0 && <p>Look at letter {hintAt + 1} (ringed): change that one next.</p>}
              {hint >= 3 && best && <p>Pi would climb to <span className="uppercase">{best}</span>.</p>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Strategy mode="ladder">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every step changes one letter, so a ladder needs at least as many steps as letters that differ between the start and the goal. When par is more than that, the ladder needs a detour: some letter has to change twice.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Words form a network, and vowels are its bridges: swapping a vowel (CARD, CORD, CURD) often opens up more words than swapping a consonant. If you're stuck, change a letter that already matches the goal: stepping away from the goal is sometimes the only way round.</p>
      </Strategy>
    </div>
  )
}

/**
 * What a finished leg earned, shown in place of the keys: steps against par,
 * stars, XP, whether the relay can still finish at par, and one shortest
 * ladder. "Next leg" hands the goal on.
 */
function LegCard({ dict, board, leg, steps, stars, xp, stillPerfect, onNext, result, hideBest, onShow, retried }: {
  dict: Dict; board: Board; leg: number; steps: number; stars: number; xp: number; stillPerfect: boolean; onNext: () => void
  result: ReturnType<typeof parResult> | null; hideBest: boolean; onShow: () => void; retried: boolean
}) {
  const best = useMemo(() => shortestLadders(dict, board.start, board.goal, 1, board.also)[0] ?? [], [dict, board])
  const atPar = steps <= board.par
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
      <Card tone={atPar ? 'sun' : 'lilac'} className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display text-lg font-bold">{result?.headline ?? `Leg ${leg + 1} done: ${steps} steps, par ${board.par}`}</p>
          <p className="whitespace-nowrap font-display font-bold" aria-label={`${stars} stars, ${xp} XP`}>{'★'.repeat(stars)}<span className="opacity-30">{'★'.repeat(3 - stars)}</span> +{xp}</p>
        </div>
        {result?.sub && <p className="text-sm font-bold">{result.sub}</p>}
        <p className="text-sm font-bold">{retried ? 'The relay keeps your first try at each leg.' : stillPerfect ? 'On par, and so is every leg before it: the relay can still finish at par.' : atPar ? 'On par. The relay bonus is gone this time, but every leg still counts.' : 'Over par on this leg, so the relay can\'t finish at par. The next legs still count.'}</p>
        {hideBest && !atPar && <button type="button" onClick={onShow} className="justify-self-start text-left text-sm font-bold underline">See a shortest ladder (a retry then counts for 2 stars at most)</button>}
        {!atPar && !hideBest && best.length > 0 && <p className="text-xs font-bold uppercase tracking-wider opacity-80">Shortest: {best.join(' › ')}</p>}
        {result?.onRetry && <Btn tone="sun" className="mt-1 text-base" onClick={result.onRetry}><Icon name="refresh" size={18} className="mr-1.5 inline" />{result.retryLabel}</Btn>}
        <Btn tone="violet" className="mt-1 text-base" onClick={onNext}>Next leg from {board.goal.toUpperCase()}</Btn>
      </Card>
    </motion.div>
  )
}
