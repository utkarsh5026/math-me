import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import PiCheatsHowTo from '../components/PiCheatsHowTo'
import { Bubble, Jar, Letters, NumChip, WordChip } from '../components/PiCheatsPieces'
import {
  answer, CAUGHT_LINE, count, firstSlip, full, generate, holdAfter, jars, levelKey, LEVELS, lineFor, RULES, solver, starsFor, xpForBoard,
  type Board, type Jar as JarT, type Level, type Turn,
} from '../lib/picheats'
import { loadWords, type Dict, type WordLength } from '../lib/words'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { WordShelf } from '../components/WordCard'

/**
 * Pi cheats, the "Jars" design. Pi hides one word from the table and answers
 * each guess with how many of its letters sit in the right spot. Each guess
 * sorts the words still in play into jars by that answer, and Pi keeps the
 * jar that helps you least, swapping its word if it has to: it never lies,
 * it just dodges. You win by cornering it with one word left and guessing it.
 * The rules, board maker and exact solver live in src/lib/picheats.ts.
 */

const LEVEL_KEY = 'mathme:picheats:level'
const INTRO = 'I picked a word from these. Try to catch me!'

/** A turn as the page shows it: the lib's turn plus whether Pi had to swap its word. */
type Played = Turn & { swapped: boolean }
type Phase = { kind: 'pick' } | { kind: 'sort' | 'keep'; t: Played; groups: JarT[] }

export default function PiCheats() {
  const [dicts, setDicts] = useState<Record<WordLength, Dict> | null>(null)
  useEffect(() => { let live = true; loadWords().then(d => { if (live) setDicts(d) }); return () => { live = false } }, [])
  const help = useHowTo('picheats')
  return <>
    {dicts ? <Deal dicts={dicts} onHelp={help.show} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <PiCheatsHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Pi cheats" sub="Pi hides a word and dodges. It never lies. Corner it." action={<HowToBtn onClick={onHelp} />} />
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

function Deal({ dicts, onHelp }: { dicts: Record<WordLength, Dict>; onHelp: () => void }) {
  const dictOf = (l: Level) => dicts[RULES[l].len]
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(dictOf(l), l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(dictOf(l), l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · TABLE ${n}`} onHelp={onHelp}
      onNext={() => deal(level, false)} onRestart={() => { markTried('picheats'); setRound(x => x + 1) }}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New table" tone="mint" onNew={() => { markTried('picheats'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.words} words of {r.len} letters · par {parRange(r.par)}</span>} />} />
  )
}

function Game({ board, level, kicker, onHelp, onNext, onRestart, picker }: {
  board: Board; level: Level; kicker: string; onHelp: () => void; onNext: () => void; onRestart: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const { words, par } = board
  const n = words.length, len = words[0].length
  const s = useMemo(() => solver(words), [words])
  const [mask, setMask] = useState(() => full(n))
  const [held, setHeld] = useState(() => Math.floor(Math.random() * n))
  const [turns, setTurns] = useState<Played[]>([])
  const [phase, setPhase] = useState<Phase>({ kind: 'pick' })
  const [say, setSay] = useState(INTRO)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('smug')
  const caught = turns.at(-1)?.f === len

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(turns.length > 0 && !celebrate)

  function guess(g: number) {
    if (caught || phase.kind !== 'pick') return
    const groups = jars(words, mask, g)
    // A guess every word in play answers the same way can't help: say so and don't count it.
    if (groups.length === 1 && groups[0].f !== len) {
      sfx.bump(); buzz(30); react('shrug')
      setSay(`Every word still in play scores ${groups[0].f} against ${words[g].toUpperCase()}, so it tells you nothing. Try another.`)
      return
    }
    started.current ??= performance.now()
    const j = answer(words, s, mask, g)
    const next = holdAfter(held, j.mask)
    const t: Played = { g, before: mask, f: j.f, kept: j.mask, swapped: next !== held }
    const now = turns.length + 1
    setHeld(next); setMask(j.mask); setTurns(ts => [...ts, t])

    if (j.f === len) {
      sfx.piCaught(); react('deflated'); setSay(CAUGHT_LINE); buzz(80)
      const stars = starsFor(now, par, false)
      const ms = performance.now() - started.current
      const reward = completeOther('picheats', { correct: 1, attempted: 1, durationMs: ms, score: now, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: false, par: now <= par })
      later(330, () => sfx.solved(stars === 3))
      if (!reduce) later(300, () => blast(now <= par ? 1.2 : 0.7))
      later(200, () => setWon({ reward, stars }))
      later(reduce ? 900 : 1900, () => setCelebrate(true))
      return
    }

    // Sort: the words fly into jars, one plink per jar. Keep: Pi grabs its jar and answers.
    const gap = reduce ? 0 : 110
    setPhase({ kind: 'sort', t, groups }); setSay('Let me sort these by my answer…')
    groups.forEach((x, i) => later(120 + i * gap, () => sfx.jarDrop(x.f)))
    later(reduce ? 300 : 1150, () => {
      setPhase({ kind: 'keep', t, groups })
      sfx.jarGrab(); sfx.piCount(j.f)
      if (t.swapped) later(420, () => sfx.piSwap())
      if (count(j.mask) < count(mask)) later(700, () => sfx.piOut())
      react(t.swapped ? 'giggle' : 'shrug')
      setSay(lineFor(j.f, now) + (t.swapped ? ' (I may have swapped.)' : ''))
    })
    later(reduce ? 1300 : 2300, () => setPhase({ kind: 'pick' }))
  }

  if (won && celebrate) {
    const slip = firstSlip(s, turns)
    const swaps = turns.filter(t => t.swapped).length
    return (
      <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} headline="You cornered Pi!"
        sub={turns.length <= par ? 'Right on par' : `Par is ${par}. Can you match it?`}
        onAgain={onNext} againLabel="Next table"
        tiles={<>
          <PopTile label="GUESSES" tone="sun">{turns.length}</PopTile>
          <PopTile label="PAR" tone="mint">{par}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">How Pi dodged</h2>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-body">
            Pi ended on <b className="uppercase">{words[held]}</b> and swapped its word {swaps} {swaps === 1 ? 'time' : 'times'}.{' '}
            {slip
              ? <>Your guess {slip.at + 1}, <b className="uppercase">{words[turns[slip.at].g]}</b>, let Pi off easy. <b className="uppercase">{slip.better.map(b => words[b]).join(', ')}</b> would have split the jars more evenly and saved a guess.</>
              : 'Every guess split the jars as evenly as it could: Pi never had an easy way out.'}
          </p>
          <div className="mt-3"><Log words={words} turns={turns} /></div>
          <div className="mt-3"><WordShelf rows={[{ words }]} tone={w => (w === words[held] ? 'sun' : 'lilac')} note="Pi's last word is in gold. Tap any word to see what it means." /></div>
        </Card>
      </Celebrate>
    )
  }

  const sorting = phase.kind !== 'pick' ? phase : null
  const inJars = new Set(sorting ? sorting.groups.flatMap(x => words.filter((_, i) => x.mask & (1 << i))) : [])
  const order = words.map((_, i) => i)

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div className="flex items-center gap-2">
        <Mascot {...pi} size={84} />
        <div className="ml-1"><Bubble>{say}</Bubble></div>
      </div>
      <div className="my-3 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm font-extrabold">
          <span className="num rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]">Guesses {turns.length}</span>
          <span className={`num rounded-full px-3 py-1 ${turns.length > par ? 'bg-coral-l text-bad' : 'bg-[light-dark(#fff3d1,#3a2d0d)] text-[light-dark(#8a5a00,#ffd36b)]'}`}>Par {par}</span>
          <span className="num rounded-full bg-card px-3 py-1 text-muted shadow-[0_3px_0_var(--color-side)]">{count(mask)} left</span>
        </div>
        <button type="button" aria-label="Restart this table" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 shrink-0 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <LayoutGroup>
        <div className="rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
          <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-muted">{caught ? 'Caught!' : sorting ? 'Out of play' : 'Tap a word to guess it'}</div>
          <div className="flex min-h-9 flex-wrap gap-2">
            {order.filter(i => !inJars.has(words[i])).map(i => {
              const w = words[i], out = !(mask & (1 << i))
              return (
                <motion.button key={w} type="button" onClick={() => { sfx.tap(); guess(i) }} disabled={caught || !!sorting} whileTap={{ y: 2 }}
                  aria-label={`Guess ${w}${out ? ', already out' : ''}`} className="disabled:cursor-default">
                  <WordChip w={w} out={out && !(caught && i === held)} id={`pc-${w}`} />
                </motion.button>
              )
            })}
          </div>
        </div>

        <div className="mt-4 flex min-h-40 flex-wrap items-end justify-center gap-1.5 sm:gap-2">
          {sorting && sorting.groups.map(x => {
            const kept = phase.kind === 'keep' && x.f === sorting.t.f
            return (
              <Jar key={x.f} f={x.f} n={count(x.mask)} kept={kept} dumped={phase.kind === 'keep' && !kept} still={!!reduce}>
                {words.filter((_, i) => x.mask & (1 << i)).map(w => <WordChip key={w} w={w} id={`pc-${w}`} tiny />)}
              </Jar>
            )
          })}
          {!sorting && !caught && (
            <p className="max-w-xs self-center text-center text-sm font-bold text-muted">
              {turns.length ? 'Crossed-out words no longer fit, but you can still guess them: a good split beats a lucky shot.'
                : "Your guess sorts the words into jars by Pi's answer. Pi keeps the jar that helps you least, so aim for even jars."}
            </p>
          )}
        </div>
      </LayoutGroup>

      {turns.length > 0 && <div className="mt-2"><Log words={words} turns={turns} /></div>}

      <Strategy mode="picheats">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every guess sorts the words still in play into jars by the number Pi would say, and Pi always keeps the jar that's worst for you. So a guess is only as good as its biggest jar: the best guess makes the jars as even as possible.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A crossed-out word can still be the best guess. It can't be Pi's word, but it may split the words left more evenly than any word that's still in play. Guess a word in play only when it splits as well, since then you might catch Pi too.</p>
      </Strategy>
    </div>
  )
}

/** The guesses so far: the word, Pi's answer, and how many words still fit. */
function Log({ words, turns }: { words: string[]; turns: Played[] }) {
  const len = words[0].length
  return (
    <div className="grid gap-2">
      {turns.map((t, i) => (
        <motion.div key={i} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} className="flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">
          <span className="num w-5 text-sm font-extrabold text-muted">{i + 1}</span>
          <Letters w={words[t.g]} size="sm" />
          <NumChip f={t.f} full={t.f === len} />
          <span className="text-xs font-bold text-muted">{t.f === len ? 'caught!' : `${count(t.kept)} still fit`}{t.swapped ? ' · Pi swapped' : ''}</span>
        </motion.div>
      ))}
    </div>
  )
}
