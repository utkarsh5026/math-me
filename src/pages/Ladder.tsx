import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import LadderHowTo from '../components/LadderHowTo'
import { Keys, NetworkPic, PairBanner, pairBlend, ParPips, WordRow } from '../components/LadderPieces'
import { changedAt, deck, floor, fromGoal, generate, levelKey, LEVELS, network, nextWord, oppositeLevels, opposites, RULES, starsFor, xpForBoard, type Board, type Level } from '../lib/ladder'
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
 * Opposite ladders (the Banner look): with Opposites picked, boards come from
 * the hand-made pair list (src/data/opposites.json), dealt in a shuffled deck
 * so none repeats until all are played. The pair is the board's title, the
 * rails fade from the start's colour to the goal's, and the words meet on a solve.
 */

const LEVEL_KEY = 'mathme:ladder:level'
const INPUT_KEY = 'mathme:ladder:input'
type Input = 'tap' | 'type'
const INPUTS = ['tap', 'type'] as const
const KIND_KEY = 'mathme:ladder:kind'
type Kind = 'random' | 'opposites'
const KINDS = ['random', 'opposites'] as const
const OPP_LEVELS = oppositeLevels()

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

function Deal({ dicts, onHelp, paused }: { dicts: Record<WordLength, Dict>; onHelp: () => void; paused: boolean }) {
  const dictOf = (l: Level) => dicts[RULES[l].len]
  // Opposite boards left to deal per level; a fresh shuffle when one runs out.
  const decks = useRef<Partial<Record<Level, Board[]>>>({})
  const levelsFor = (k: Kind): readonly Level[] => (k === 'opposites' ? OPP_LEVELS : LEVELS)
  const fit = (k: Kind, l: Level) => (levelsFor(k).includes(l) ? l : levelsFor(k).includes('4') ? '4' : levelsFor(k)[0])
  const dealBoard = (k: Kind, l: Level, avoid?: Board): Board => {
    if (k === 'random') return generate(dictOf(l), l, Math.random, avoid)
    if (!decks.current[l]?.length) decks.current[l] = deck(opposites(dictOf(l), l), Math.random, avoid)
    return decks.current[l]!.shift()!
  }
  const [kind, setKindNow] = useState<Kind>(() => (OPP_LEVELS.length ? loadPref<Kind>(KIND_KEY, 'random', KINDS) : 'random'))
  const [run, setRun] = useState(() => {
    const l = fit(kind, loadPref<Level>(LEVEL_KEY, '4', LEVELS))
    return { level: l, board: dealBoard(kind, l), n: 1 }
  })
  const [input, setInputNow] = useState<Input>(() => loadPref<Input>(INPUT_KEY, 'tap', INPUTS))
  const setInput = (v: Input) => { savePref(INPUT_KEY, v); setInputNow(v) }
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean, k: Kind = kind) => {
    savePref(LEVEL_KEY, l)
    const board = dealBoard(k, l, run.board)
    setRun(e => ({ level: l, board, n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const setKind = (k: Kind) => { savePref(KIND_KEY, k); setKindNow(k); deal(fit(k, run.level), true, k) }
  const { level, board, n } = run, r = RULES[level]
  // Opposite boards have their own pars, so the bar shows the range across the pair list.
  const oppPar = useMemo(() => {
    const pars = opposites(dictOf(level), level).map(b => b.par)
    return [Math.min(...pars), Math.max(...pars)] as const
  }, [level]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Game key={round} dict={dictOf(level)} board={board} level={level} kicker={`${level} LETTERS · ${board.tones ? 'OPPOSITE' : 'LADDER'} ${n}`} input={input} setInput={setInput}
      onHelp={onHelp} paused={paused} onNext={() => deal(level, false)} onRestart={() => { markTried('ladder'); setRound(x => x + 1) }}
      picker={<>
        {OPP_LEVELS.length > 0 && <div className="mb-2 flex justify-center">
          <Segmented value={kind} onChange={setKind} options={[{ v: 'random', label: 'Random' }, { v: 'opposites', label: 'Opposites' }]} />
        </div>}
        <LevelBar levels={levelsFor(kind)} level={level} onLevel={l => deal(l, true)} newLabel="New ladder" tone="pink" onNew={() => { markTried('ladder'); deal(level, false) }}
          info={<span className="whitespace-nowrap">{r.len}-letter words · par {kind === 'opposites' ? parRange(oppPar) : parRange(r.par)}</span>} />
      </>} />
  )
}

function Game({ dict, board, level, kicker, input, setInput, onHelp, paused, onNext, onRestart, picker }: {
  dict: Dict; board: Board; level: Level; kicker: string; input: Input; setInput: (v: Input) => void
  onHelp: () => void; paused: boolean; onNext: () => void; onRestart: () => void; picker: ReactNode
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
  const toGoal = useMemo(() => fromGoal(dict, board.goal), [dict, board.goal])

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(steps > 0 && !celebrate)
  useEffect(() => { setSel(null); setDraft('') }, [input])
  // An opposite board opens with its two-note chime.
  useEffect(() => { if (board.tones) sfx.pair() }, [board])

  const helped = hint >= 3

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
      const reward = completeOther('ladder', { correct: 1, attempted: 1, durationMs: ms, score: now, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped, par: now <= board.par && !helped })
      // The rungs light up bottom to top, a note higher each, then the end screen.
      const gap = reduce ? 0 : 80
      if (!reduce) for (let i = 0; i <= now; i++) later(() => sfx.plink(i), 120 + i * gap)
      if (board.tones) later(() => sfx.meet(), 200 + (now + 1) * gap)
      later(() => setWon({ reward, stars }), 200)
      later(() => setCelebrate(true), reduce ? 700 : 900 + now * gap)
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

  if (won && celebrate) {
    const f = floor(board)
    const net = network(dict, board, path)
    return (
      <Celebrate reward={won.reward} kicker={kicker} headline={board.tones ? `${board.start.toUpperCase()} became ${board.goal.toUpperCase()}!` : 'You climbed it!'}
        sub={steps <= board.par ? (helped ? 'At par, with a hand from Pi' : 'Right on par') : `Par is ${board.par}. Can you match it?`}
        onAgain={onNext} againLabel="Next ladder"
        tiles={<>
          <PopTile label="STEPS" tone="sun">{steps}</PopTile>
          <PopTile label="PAR" tone="mint">{board.par}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Your ladder</h2>
          <p className="mt-1 font-display font-bold uppercase tracking-widest text-violet-d">{path.join(' › ')}</p>
          <div className="mt-3"><NetworkPic net={net} len={len} still={!!reduce} /></div>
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
  const size = len <= 3 ? 56 : len === 4 ? 52 : len === 5 ? 46 : 40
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
        <button type="button" aria-label="Restart this ladder" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      {/* The ladder: rails behind, the goal at the top, your words climbing up from the start. */}
      <div className="relative mx-auto mt-4 max-w-sm">
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9%] w-2.5 rounded-full bg-side" style={rails} />
        <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[9%] w-2.5 rounded-full bg-side" style={rails} />
        <div className="relative flex flex-col gap-3 py-2">
          <WordRow word={board.goal} size={size} state={done ? 'lit' : 'ghost'} label={`Goal: ${board.goal}`} />
          <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-lilac-d">Goal</p>
          {input === 'type' && !done && <WordRow word={draft} aim={board.goal} size={size} state="draft" shake={shake} label="The word you are typing" />}
          <AnimatePresence initial={false}>
            {[...path].reverse().map((w, ri) => {
              const i = path.length - 1 - ri, isFront = i === path.length - 1
              return (
                <motion.div key={`${i}-${w}`} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -24, scale: 0.9 }}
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
          <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-muted">Start</p>
        </div>
      </div>

      {/* Docked to the bottom while playing: each step adds a rung above, which would otherwise push the keys off screen. */}
      <div className={done ? '' : 'sticky bottom-0 z-20 -mx-4 bg-bg/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur'}>
        <p className={`mt-1 min-h-6 text-center text-sm font-extrabold ${msg ? 'text-bad' : 'text-muted'}`} aria-live="polite">{guide}</p>
        <div className="mt-2">
          <Keys onKey={k => { sfx.tap(); press(k) }} onBack={input === 'type' ? () => { sfx.tap(); back() } : undefined}
            dim={input === 'tap' && sel === null} disabled={done} />
        </div>
      </div>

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
