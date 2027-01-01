import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { Btn, Card, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import LadderHowTo from '../components/LadderHowTo'
import { WordShelf } from '../components/WordCard'
import { GoalFlag, Keys, NetworkPic, PairBanner, pairBlend, ParPips, RelayFloors, RelayGauge, RungNotes, SkyScene, SnapRung, WordRow } from '../components/LadderPieces'
import { bestLeg, changedAt, dealRelay, deck, floor, fromGoal, levelKey, LEVELS, loadRelay, network, nextWord, opposites, relayScore, review, RULES, saveRelay, starsFor, xpForBoard, type Board, type LegResult, type Level, type Review } from '../lib/ladder'
import { checkStep, loadWords, type Dict, type StepCheck, type WordLength } from '../lib/words'
import { nearMiss, retryXp } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import { awardRetry, type Reward } from '../lib/game'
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
 * One screen: the goal, your newest word, the keys and Undo always fit the
 * phone's height, and only the older rungs in the middle scroll. A finished leg
 * is looked back over on the same screen (each rung's steps left, and the rung
 * where par slipped), and a leg over par can be tried again until the player
 * asks to see a shortest ladder.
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

const CTRL = 'min-h-10 rounded-2xl bg-card font-display font-semibold text-muted shadow-[0_4px_0_var(--color-side)] hover:text-ink'
const BACK = 'grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink'

/** One slim row, so the board gets the height: back, the name (or, on a short window, the controls in its place), How to play. */
function Title({ onHelp, children }: { onHelp: () => void; children?: ReactNode }) {
  return (
    <header className="flex shrink-0 items-center gap-1">
      <Link to="/" aria-label="Back" className={`${BACK} -ml-2`}><Icon name="back" size={22} /></Link>
      <h1 className={children ? 'sr-only' : 'flex-1 font-display text-2xl font-bold leading-tight'}>Ladder</h1>
      {children && <div className="flex flex-1 items-center justify-between gap-1 text-sm">{children}</div>}
      <HowToBtn onClick={onHelp} />
    </header>
  )
}

/** Window heights where the board gives up its extras: under TIGHT (a phone browser with its bars showing) labels go, under SHORT (a small phone) tiles and keys shrink too. */
const TIGHT = 740, SHORT = 620
const onResize = (cb: () => void) => { window.addEventListener('resize', cb); return () => window.removeEventListener('resize', cb) }
const useUnder = (h: number) => useSyncExternalStore(onResize, () => window.innerHeight < h)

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
  const { level, legs, leg, n, results } = run, board = legs[leg]
  return (
    <Game key={`${n}-${leg}-${round}`} dict={dictOf(level)} board={board} level={level} kicker={`${level} LETTERS · RELAY ${n} · LEG ${leg + 1} OF ${legs.length}`}
      input={input} setInput={setInput} onHelp={onHelp} paused={paused} onRestart={() => { markTried('ladder'); setRound(x => x + 1) }}
      relay={{ legs, leg, results }}
      onLegDone={res => setRun(x => ({ ...x, results: [...x.results.slice(0, x.leg), res] }))}
      onNext={() => {
        if (leg + 1 < legs.length) { sfx.floorUp(); setRun(x => ({ ...x, leg: x.leg + 1 })) }
        else fresh(level, n + 1)
      }}
      onLevel={l => fresh(l, 1)} onNew={() => { markTried('ladder'); fresh(level, n + 1) }} />
  )
}

function Game({ dict, board, level, kicker, input, setInput, onHelp, paused, onNext, onRestart, onLevel, onNew, relay, onLegDone }: {
  dict: Dict; board: Board; level: Level; kicker: string; input: Input; setInput: (v: Input) => void
  onHelp: () => void; paused: boolean; onNext: () => void; onRestart: () => void; onLevel: (l: Level) => void; onNew: () => void
  /** The relay this board is a leg of: all its legs, which one this is, and how the earlier ones went. */
  relay: { legs: readonly Board[]; leg: number; results: readonly LegResult[] }
  /** Called when this leg's goal is reached, with the result the leg keeps (the best of its tries). */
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
  // The leg's kept result and everything it has earned. Still set while the leg is tried again.
  const [won, setWon] = useState<null | { result: LegResult; reward: Reward; gained: number; better: boolean }>(null)
  // After a solve: the look back over the leg, then (last leg only) the relay's end screen.
  const [stage, setStage] = useState<'play' | 'card' | 'end'>('play')
  // The word network is open. Once a shortest ladder has been seen, trying the leg again would only be copying.
  const [net, setNet] = useState(false)
  const [sawNet, setSawNet] = useState(false)
  // A rung that wasn't a word snapped (a counter), and the goal letter answering one just matched.
  const [snap, setSnap] = useState(0)
  const [echo, setEcho] = useState<number | null>(null)
  // When the finish's rung lights start, after the flag and the look down the ladder (ms).
  const [lightAt, setLightAt] = useState(0)
  const glider = useRef(0)
  useEffect(() => () => cancelAnimationFrame(glider.current), [])
  const short = useUnder(SHORT), tight = useUnder(TIGHT)
  const hop = useAnimationControls()
  const rungs = useRef<HTMLDivElement>(null)
  const [pi, react] = usePi('focus')
  const front = path[path.length - 1], steps = path.length - 1, len = board.start.length
  const last = relay.leg === relay.legs.length - 1
  const toGoal = useMemo(() => fromGoal(dict, board.goal), [dict, board.goal])

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(stage !== 'end')
  useEffect(() => { setSel(null); setDraft('') }, [input])
  // An opposite board opens with its two-note chime.
  useEffect(() => { if (board.tones) sfx.pair() }, [board])

  // Hints count for this try only (G1), so a clean retry can still earn 3 stars.
  const helped = hint >= 3
  // Pi hauls itself up onto each new rung: a reach, a pull and a squash on landing. Undo lets it drop back down.
  const prevSteps = useRef(steps)
  useEffect(() => {
    const was = prevSteps.current, up = steps > was
    prevSteps.current = steps
    if (reduce || steps === was) return
    void (up
      ? hop.start({ originX: 0.5, originY: 1, y: [34, 24, -9, 0], scaleY: [1, 1.16, 0.86, 1], scaleX: [1, 0.88, 1.12, 1], rotate: 0 }, { duration: 0.44, times: [0, 0.35, 0.72, 1], ease: 'easeOut' })
      : hop.start({ originX: 0.5, originY: 1, y: [-18, 0], scaleY: 1, scaleX: 1, rotate: 0 }, { type: 'spring', stiffness: 500, damping: 18 }))
  }, [steps, reduce, hop])
  // Keep the newest word in view; on the look back, the rung where par slipped.
  useEffect(() => {
    const box = rungs.current
    if (!box) return
    const slip = stage === 'card' ? box.querySelector<HTMLElement>('[data-slip]') : null
    const top = slip ? box.scrollTop + slip.getBoundingClientRect().top - box.getBoundingClientRect().top - (box.clientHeight - slip.offsetHeight) / 2 : 0
    box.scrollTo({ top, behavior: slip && !reduce ? 'smooth' : 'auto' })
  }, [steps, stage, net, reduce])

  function fail(why: Exclude<StepCheck, 'ok'>) {
    setMsg(FAIL[why]); setShake(s => s + 1)
    if (why === 'same' || why === 'length') return
    buzz(40); react('oops')
    if (why !== 'word') { sfx.bump(); return }
    // Not a word: the rung snaps, and Pi grabs the one below and swings from one hand.
    sfx.rungSnap(); setSnap(n => n + 1)
    if (!reduce) void hop.start({ originX: 0.75, originY: 0.12, rotate: [0, 18, -11, 6, 0], y: [0, 12, 12, 6, 0], scaleY: 1, scaleX: 1 }, { duration: 0.95, ease: 'easeOut' })
  }

  /** Scroll the rungs to the start (`end`) or back to the newest word (`top`), eased, over `ms`. */
  function glide(to: 'end' | 'top', ms: number) {
    const box = rungs.current
    if (!box) return
    const from = box.scrollTop, target = to === 'top' ? 0 : box.scrollHeight - box.clientHeight, t0 = performance.now()
    cancelAnimationFrame(glider.current)
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      box.scrollTop = from + (target - from) * e
      if (k < 1) glider.current = requestAnimationFrame(frame)
    }
    glider.current = requestAnimationFrame(frame)
  }

  /** Try to climb onto `next`. Returns whether it was a legal step. */
  function climb(next: string): boolean {
    if (done) return false
    const why = checkStep(dict, front, next)
    if (why !== 'ok') { fail(why); return false }
    started.current ??= performance.now()
    const at = changedAt(front, next), now = steps + 1
    sfx.flap(at); later(() => sfx.rungKnock(now), 55)
    setPath(p => [...p, next]); setSel(null); setMsg('')
    if (next === board.goal) {
      // Pi plants a flag on the goal, then the view runs down the whole ladder and back up as the rungs light.
      const box = rungs.current, rungH = Math.round((size - 12) * 1.1) + 12
      const deep = !reduce && !!box && box.scrollHeight + rungH - box.clientHeight > 8
      const lead = reduce ? 0 : deep ? 1000 : 300
      setLightAt(lead)
      later(() => sfx.flagPlant(), reduce ? 0 : 90)
      if (deep) { later(() => glide('end', 520), 380); later(() => glide('top', (now + 1) * 80 + 260), lead) }
      setDone(true); react('party')
      const ms = performance.now() - started.current
      const attempt: LegResult = { steps: now, helped }
      const result = won ? bestLeg(board.par, won.result, attempt) : attempt
      const stars = starsFor(result.steps, board.par, result.helped)
      onLegDone(result)
      const before = relay.results.slice(0, relay.leg)
      let reward: Reward, gained: number
      if (won) {
        // Another try only adds what its new stars are worth; the leg already counted as a game.
        gained = retryXp(xpForBoard(level, starsFor(won.result.steps, board.par, won.result.helped)), xpForBoard(level, stars))
        reward = awardRetry(gained, won.reward)
      } else {
        // The relay bonus comes with the last leg, so the end screen shows it in the XP.
        const bonus = last ? relayScore(relay.legs, [...before, result]).bonus : 0
        reward = completeOther('ladder', { correct: 1, attempted: 1, durationMs: ms, score: now, xp: xpForBoard(level, stars) + bonus, tag: levelKey(level), stars, helped, par: now <= board.par && !helped })
        gained = reward.xpGained
      }
      // The rungs light up bottom to top, a note higher each, then the leg card (or, after a last leg at par, the end screen).
      const gap = reduce ? 0 : 80, toEnd = last && now <= board.par
      if (!reduce) for (let i = 0; i <= now; i++) later(() => sfx.plink(i), lead + 120 + i * gap)
      if (board.tones) later(() => sfx.meet(), lead + 200 + (now + 1) * gap)
      if (toEnd) later(() => relaySound(result), reduce ? 300 : lead + 500 + (now + 1) * gap)
      // Par on another try is the bigger party.
      if (won && now <= board.par && !toEnd) later(() => { sfx.par(); blast(0.7) }, reduce ? 300 : lead + 300 + (now + 1) * gap)
      setWon({ result, reward, gained, better: !!won && result !== won.result })
      later(() => setStage(toEnd ? 'end' : 'card'), reduce ? 500 : lead + (toEnd ? 1500 : 700) + now * gap)
      return true
    }
    sfx.plink(now); react('correct')
    // A letter that now matches the goal: the same letter up in the goal row answers it.
    if (next[at] === board.goal[at]) { later(() => sfx.brim(), 90); setEcho(at); later(() => setEcho(e => (e === at ? null : e)), 700) }
    if (now === board.par) setMsg('Par is used up. Undo, or finish for fewer stars.')
    return true
  }

  const relaySound = (result: LegResult) => sfx.relayDone([...relay.results.slice(0, relay.leg), result].map((x, i) => x.steps <= relay.legs[i].par))

  /** The same leg from its start word. What it has earned so far is kept. */
  const again = () => {
    timers.current.forEach(clearTimeout); timers.current = []; cancelAnimationFrame(glider.current)
    started.current = null
    setHint(0); setPath([board.start]); setSel(null); setDraft(''); setMsg(''); setDone(false); setStage('play'); setNet(false)
    react('encourage')
  }
  // Mid-retry, a restart must stay in this retry: starting over from outside would pay for the leg twice.
  const restart = () => { if (won) again(); else onRestart() }
  const canRetry = done && steps > board.par && !sawNet
  const next = () => {
    if (last && won) { relaySound(won.result); setStage('end') } else onNext()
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

  // On the leg card: Enter goes on, R tries again. A focused button handles its own Enter.
  useEffect(() => {
    if (stage !== 'card' || paused) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Enter' && !(e.target instanceof Element && e.target.closest('button, a'))) { e.preventDefault(); next() }
      else if (e.key.toLowerCase() === 'r' && canRetry) { e.preventDefault(); again() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const takeHint = () => {
    if (done || steps === 0) return
    setMsg('')
    markTried('ladder')
    setHint(h => Math.min(3, h + 1)); react(hint >= 2 ? 'encourage' : 'aha')
  }
  const left = toGoal.get(front) ?? null
  const best = !done && hint >= 2 ? nextWord(dict, toGoal, front, board.also) : null
  const hintAt = best ? changedAt(front, best) : null

  if (won && stage === 'end') {
    const f = floor(board)
    const words = network(dict, board, path)
    const results = [...relay.results.slice(0, relay.leg), won.result]
    const score = relayScore(relay.legs, results)
    const over = score.steps - score.par
    return (
      <Celebrate stars={score.stars} rang reward={won.reward} kicker={kicker} headline={score.perfect ? 'A perfect relay!' : 'Relay done!'}
        sub={`${relay.legs[0].start.toUpperCase()} to ${board.goal.toUpperCase()} in ${relay.legs.length} legs`}
        onAgain={onNext} againLabel="Next relay"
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
                : score.helped ? "Every leg was at par, but Pi's word was used, so there's no relay bonus this time."
                  : 'Every leg got to par in the end. The relay bonus is for getting there with no leg tried again.'}
          </p>
        </Card>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">{board.tones ? `${board.start.toUpperCase()} became ${board.goal.toUpperCase()}` : 'The last leg'}</h2>
          <div className="mt-2"><WordShelf rows={[{ words: path }]} tone={w => (w === board.start || w === board.goal ? 'sun' : 'sky')} note="Your ladder, start to finish. Tap any word to see what it means." /></div>
          <div className="mt-3"><NetworkPic net={words} len={len} still={!!reduce} /></div>
          <p className="mt-2 text-sm font-semibold leading-relaxed text-body">
            <b className="text-mint-d">Mint</b>: shortest ladders. <b className="text-violet-d">Violet</b>: yours.{' '}
            <span className="uppercase">{board.start}</span> and <span className="uppercase">{board.goal}</span> differ in {f.differ} letter{f.differ === 1 ? '' : 's'}, and a step changes one, so no ladder is shorter than {f.differ}.{' '}
            {f.detour > 0 ? `This one needed a detour: par is ${board.par}, so some letter had to change more than once.` : `Here par is exactly ${f.differ}: every step can fix a letter for good.`}
          </p>
        </Card>
      </Celebrate>
    )
  }

  // Opposite boards: the rails fade from the goal's colour at the top to the start's at the bottom.
  const rails = board.tones ? { background: `linear-gradient(to bottom, ${pairBlend(board.tones, 1)}, ${pairBlend(board.tones, 0)})` } : undefined
  const size = Math.min(len <= 3 ? 56 : len === 4 ? 52 : len === 5 ? 46 : 40, short ? 42 : 56)
  const frontSize = tight && input === 'type' ? size - 12 : size
  const relayPar = relay.legs.reduce((t, l) => t + l.par, 0)
  const relayTotal = relay.results.slice(0, relay.leg).reduce((t, x) => t + x.steps, 0) + steps
  // The goal row and the next leg's start row share a layoutId, so on the handoff the goal drops to the bottom of the ladder.
  const handoff = (w: string) => (reduce ? undefined : `ladder-relay-${w}`)
  const levels = <Segmented value={level} onChange={onLevel} options={LEVELS.map(l => ({ v: l, label: l }))} />
  const newRelay = <button type="button" aria-label="New relay" onClick={() => { sfx.tap(); onNew() }} className={`${CTRL} px-2.5`}>New</button>
  const look = stage === 'card' ? review(toGoal, path) : null
  const guide = msg || (done ? 'You made it!' : input === 'tap'
    ? (sel === null ? 'Tap a letter of your word to change it.' : `Pick a new letter ${sel + 1}.`)
    : `Type a word one letter from ${front.toUpperCase()}.`)

  return (
    <div className="mx-auto max-w-xl">
      {/* One screen: the height is the window's, less the page's top padding. Only the rungs in the middle give way. */}
      <div className="flex h-[calc(100dvh-1.25rem)] max-h-[860px] min-h-[460px] flex-col pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <Title onHelp={onHelp}>{short && <>
          {levels}
          <button type="button" aria-label={input === 'tap' ? 'Type whole words instead' : 'Tap tiles instead'} onClick={() => { sfx.tap(); setInput(input === 'tap' ? 'type' : 'tap') }} className={`${CTRL} px-2.5`}>{input === 'tap' ? 'Tap' : 'Type'}</button>
          {newRelay}
        </>}</Title>
        {!short && !(tight && look) && (
          <div className="mt-1 flex shrink-0 flex-wrap items-center justify-between gap-x-1 gap-y-2 text-sm">
            {levels}
            <Segmented value={input} onChange={setInput} options={[{ v: 'tap', label: 'Tap' }, { v: 'type', label: 'Type' }]} />
            {newRelay}
          </div>
        )}
        <div className="mt-3 flex shrink-0 items-center justify-between gap-2 rounded-2xl bg-card py-0.5 pl-3 pr-1 shadow-[0_4px_0_var(--color-side)]">
          <ParPips steps={steps} par={board.par} />
          <span className="num ml-auto whitespace-nowrap text-sm font-extrabold text-muted" aria-label={`Relay: ${relayTotal} steps, par ${relayPar}`}>
            Relay <b className="font-display text-lg text-ink">{relayTotal}</b>/{relayPar}
          </span>
          <button type="button" aria-label="Restart this ladder" disabled={done} onClick={() => { sfx.tap(); restart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-30"><Icon name="refresh" size={20} /></button>
        </div>
        {board.tones && !short && !(tight && look) && <PairBanner start={board.start} goal={board.goal} tones={board.tones} won={done} short={tight} />}

        {/* The ladder: rails behind, the goal pinned at the top, then your words from the newest down to the start. */}
        <div className="relative mx-auto mt-3 flex min-h-0 w-full max-w-sm flex-1 flex-col">
          <SkyScene leg={relay.leg} steps={steps} />
          <RelayGauge legs={relay.legs} results={done && won ? [...relay.results.slice(0, relay.leg), won.result] : relay.results.slice(0, relay.leg)} leg={relay.leg} />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9%] w-2.5 rounded-full bg-side" style={rails} />
          <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[9%] w-2.5 rounded-full bg-side" style={rails} />
          <motion.div layoutId={handoff(board.goal)} transition={{ type: 'spring', stiffness: 380, damping: 30 }} className="relative shrink-0 pt-1">
            <WordRow word={board.goal} size={size} state={done ? 'lit' : 'ghost'} echo={done ? null : echo} label={`Goal: ${board.goal}`} />
            {done && <GoalFlag size={size} />}
          </motion.div>
          <p className={`relative mt-2 shrink-0 text-center text-xs font-extrabold uppercase tracking-wider text-lilac-d ${short || (tight && (board.tones || input === 'type')) ? 'sr-only' : ''}`}>{last ? 'Finish line' : `Goal of leg ${relay.leg + 1}`}</p>
          {input === 'type' && !done && <div className="relative mt-2 shrink-0"><WordRow word={draft} aim={board.goal} size={size} state="draft" shake={shake} label="The word you are typing" /></div>}
          <motion.div ref={rungs} layoutScroll className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:none]"
            style={{ maskImage: 'linear-gradient(to bottom, #000 calc(100% - 20px), transparent)' }}>
            {net
              ? <div className="mx-auto max-w-[78%] py-3"><NetworkPic net={network(dict, board, path)} len={len} still={!!reduce} /></div>
              : <div className="relative flex flex-col gap-3 pb-5 pt-2.5">
                {/* One Pi, beside the newest word (always the top row), hopping up with each step. Shared between rows, a word on its way out would leave two. */}
                {!look && <motion.div animate={hop} className="pointer-events-none absolute left-0 z-10" style={{ top: Math.max(0, 10 + Math.round(frontSize * 1.1) - 48) }}><Mascot {...pi} size={48} /></motion.div>}
                {!done && <SnapRung n={snap} width={len * (frontSize + 6)} />}
                <AnimatePresence initial={false}>
                  {[...path].reverse().map((w, ri) => {
                    const i = path.length - 1 - ri, isFront = i === path.length - 1
                    // On the look back, the lit goal row above stands for the last rung.
                    if (look && isFront) return null
                    return (
                      <motion.div key={`${i}-${w}`} data-slip={look?.turn === i ? '' : undefined} layout={!reduce} layoutId={i === 0 ? handoff(w) : undefined} initial={reduce ? false : { opacity: 0, y: -24, scale: 0.9 }}
                        animate={{ opacity: isFront || done ? 1 : 0.8, y: 0, scale: done && !look ? [1, 1.08, 1] : 1 }} exit={{ opacity: 0, y: -20 }}
                        transition={done && !look ? { delay: lightAt / 1000 + i * 0.08, duration: 0.25 } : { type: 'spring', stiffness: 500, damping: 26 }} className="relative flex shrink-0 items-center justify-center">
                        {look && <RungNotes left={look.left[i]} cost={look.cost[i]} />}
                        <WordRow word={w} aim={board.goal} size={isFront && !done ? frontSize : size - 12}
                          sel={isFront && input === 'tap' && !done ? sel : null} hintAt={isFront ? hintAt : null}
                          onTile={isFront && input === 'tap' && !done ? t => { sfx.tap(); setSel(x => (x === t ? null : t)); setMsg('') } : undefined}
                          shake={isFront && input === 'tap' ? shake : undefined}
                          label={look ? `${w}: ${look.left[i]} left${look.cost[i] ? `, cost ${look.cost[i]} extra` : ''}` : isFront ? `Your word: ${w}` : undefined} />
                      </motion.div>
                    )
                  })}
                </AnimatePresence>
                <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-muted">{relay.leg === 0 ? 'Start' : `Handed on from leg ${relay.leg}`}</p>
                <RelayFloors legs={relay.legs} results={relay.results.slice(0, relay.leg)} />
              </div>}
          </motion.div>
        </div>

        {/* The dock: always on screen, the keys while you play and the leg card once you're there. */}
        {won && look
          ? <LegCard board={board} leg={relay.leg} last={last} path={path} look={look} won={won} net={net} canRetry={canRetry}
              stillPerfect={relayScore(relay.legs, [...relay.results.slice(0, relay.leg), won.result]).perfect}
              onNet={() => { setNet(v => !v); setSawNet(true) }} onRetry={again} onNext={next} />
          : <div className="shrink-0">
            {hint > 0 && !msg && !done && (
              <motion.p initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-1 rounded-xl bg-sun px-2 py-0.5 text-center text-sm font-bold text-deep" aria-live="polite">
                {left === 0 ? 'You are on the goal.' : `${front.toUpperCase()}: ${left} step${left === 1 ? '' : 's'} left.`}
                {hint >= 2 && hintAt !== null && hintAt >= 0 && ` Letter ${hintAt + 1} next.`}
                {hint >= 3 && best && ` Try ${best.toUpperCase()}.`}
              </motion.p>
            )}
            {(!hint || msg || done) && <p className={`mt-1 min-h-6 text-center text-sm font-extrabold ${msg ? 'text-bad' : 'text-muted'}`} aria-live="polite">{guide}</p>}
            <div className="mt-1">
              <Keys onKey={k => { sfx.tap(); press(k) }} onBack={input === 'type' ? () => { sfx.tap(); back() } : undefined}
                dim={input === 'tap' && sel === null} disabled={done} short={short} />
            </div>
            <div className={`flex gap-3 ${short ? 'mt-2' : 'mt-3'}`}>
              <Btn tone="white" depth={5} className="flex-1 px-3 py-2 text-base" disabled={!steps || done} onClick={undo}>Undo</Btn>
              <HoldBtn onDone={takeHint} disabled={!steps || hint >= 3 || done}>
                {!steps ? 'Hints after 1 step' : hint === 0 ? 'Hold for a hint' : hint === 1 ? 'Hold: where to look' : hint === 2 ? "Hold: Pi's word (max 2 stars)" : 'No more hints'}
              </HoldBtn>
            </div>
          </div>}
      </div>

      <Strategy mode="ladder">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every step changes one letter, so a ladder needs at least as many steps as letters that differ between the start and the goal. When par is more than that, the ladder needs a detour: some letter has to change twice.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Words form a network, and vowels are its bridges: swapping a vowel (CARD, CORD, CURD) often opens up more words than swapping a consonant. If you're stuck, change a letter that already matches the goal: stepping away from the goal is sometimes the only way round.</p>
      </Strategy>
    </div>
  )
}

/**
 * The look back over a finished leg, in place of the keys: how close to par it
 * came, the word where par slipped, and what it earned. Over par it offers the
 * same leg again. The shortest ladders stay behind a button, since seeing them
 * ends the retry.
 */
function LegCard({ board, leg, last, path, look, won, net, canRetry, stillPerfect, onNet, onRetry, onNext }: {
  board: Board; leg: number; last: boolean; path: readonly string[]; look: Review
  won: { result: LegResult; gained: number; better: boolean }; net: boolean; canRetry: boolean; stillPerfect: boolean
  onNet: () => void; onRetry: () => void; onNext: () => void
}) {
  const steps = path.length - 1, atPar = steps <= board.par
  const stars = starsFor(won.result.steps, board.par, won.result.helped)
  const up = (w: string) => <b className="uppercase">{w}</b>
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-2 shrink-0">
      <Card tone={atPar ? 'sun' : 'lilac'} className="grid gap-1.5 px-4 pb-1.5 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-xl font-bold leading-tight">{nearMiss(steps, board.par, 'step')?.line ?? (won.better ? 'Nailed it!' : `Leg ${leg + 1} at par!`)}</h2>
          <p className="whitespace-nowrap font-display font-bold" aria-label={`${stars} stars, ${won.gained} XP`}>{'★'.repeat(stars)}<span className="opacity-30">{'★'.repeat(3 - stars)}</span>{won.gained > 0 && ` +${won.gained}`}</p>
        </div>
        <p className="text-sm font-bold leading-snug" aria-live="polite">
          {look.turn !== null
            ? <>{up(path[look.turn - 1])} was {look.left[look.turn - 1]} from the goal. {up(path[look.turn])} {look.trap && 'matched a letter, but '}{look.cost[look.turn] === 2 ? `was ${look.left[look.turn]} away` : `was still ${look.left[look.turn]} away`}: that's where par slipped.</>
            : stillPerfect ? `${steps} steps, and every one got closer. The relay can still finish at par.` : `${steps} steps, and every one got closer.`}
        </p>
        <div className="flex gap-2.5">
          {canRetry && <Btn tone="sun" depth={5} className="flex-1 px-2 py-2.5 text-base leading-tight" onClick={onRetry}>Try again</Btn>}
          <Btn tone="violet" depth={5} className="flex-1 px-2 py-2.5 text-base leading-tight" onClick={onNext}>{last ? 'Your tower' : 'Next leg'}</Btn>
        </div>
        <button type="button" onClick={() => { sfx.tap(); onNet() }} aria-pressed={net} className="min-h-9 text-sm font-extrabold underline underline-offset-4">
          {net ? 'Back to your ladder' : canRetry ? 'Show the shortest (ends retries)' : 'See the word network'}
        </button>
      </Card>
    </motion.div>
  )
}
