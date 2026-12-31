import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import PiCheatsHowTo from '../components/PiCheatsHowTo'
import { Bubble, Cover, Innocent, Jar, Letters, NumChip, Paw, Roll, Whistle, WordChip } from '../components/PiCheatsPieces'
import {
  answer, CAUGHT_LINE, count, firstSlip, full, generate, holdAfter, jars, levelKey, LEVELS, lineFor, pawPath, RULES, slack, solver, starsFor, xpForBoard,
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
 * it just dodges. Its paw comes round the table to take that jar, and tries
 * the others first only as much as your split deserves (`slack` and `pawPath`
 * in the lib, the same numbers as the end screen's slip). You win by cornering it with one word left and guessing it.
 * The rules, board maker and exact solver live in src/lib/picheats.ts.
 */

const LEVEL_KEY = 'mathme:picheats:level'
const INTRO = 'I picked a word from these. Try to catch me!'

/** A turn as the page shows it: the lib's turn plus whether Pi had to swap its word. */
type Played = Turn & { swapped: boolean }
/** The jar show after a guess: the words sort into jars, Pi's paw tries `path[at]` (`wag` when it doesn't like it), then keeps its jar. */
type Phase = { kind: 'pick' } | { kind: 'sort' | 'paw' | 'keep'; t: Played; groups: JarT[]; path: number[]; at: number; wag: boolean }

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
  // Pi's face over its mood: a halo after a swap, a whistle when it got away over par.
  const [innocent, setInnocent] = useState(0)
  const [halo, setHalo] = useState(false)
  const [whistle, setWhistle] = useState(false)
  const [lit, setLit] = useState<number | null>(null)
  const caught = turns.at(-1)?.f === len
  const cornered = !caught && phase.kind === 'pick' && count(mask) === 1

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const settle = useRef<(() => void) | null>(null)
  // The halo has its own timer: cutting the show short must not leave it on.
  const haloT = useRef<number | undefined>(undefined)
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearTimeout(haloT.current) }, [])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(turns.length > 0 && !celebrate)
  useEffect(() => { if (cornered) sfx.jarCover() }, [cornered])

  // Where each jar stands in the row, for the paw.
  const row = useRef<HTMLDivElement>(null)
  const jarEls = useRef(new Map<number, HTMLDivElement>())
  const [spots, setSpots] = useState<{ w: number; at: Record<number, { x: number; y: number }> }>({ w: 0, at: {} })
  const groupsNow = phase.kind === 'pick' ? null : phase.groups
  useLayoutEffect(() => {
    if (!groupsNow || !row.current) return
    const at: Record<number, { x: number; y: number }> = {}
    for (const x of groupsNow) { const el = jarEls.current.get(x.f); if (el) at[x.f] = { x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop } }
    setSpots({ w: row.current.clientWidth, at })
  }, [groupsNow])

  /** Cuts the jar show short: Pi's answer lands at once and the table is yours. */
  function hurry() {
    timers.current.forEach(clearTimeout); timers.current = []
    settle.current?.(); settle.current = null
    setPhase({ kind: 'pick' })
  }

  function guess(g: number) {
    if (caught) return
    if (phase.kind !== 'pick') hurry()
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
      sfx.piCaught(); setSay(CAUGHT_LINE); buzz(80)
      const stars = starsFor(now, par, false)
      const ms = performance.now() - started.current
      const reward = completeOther('picheats', { correct: 1, attempted: 1, durationMs: ms, score: now, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: false, par: now <= par })
      later(330, () => sfx.solved(stars === 3))
      if (!reduce) later(300, () => blast(now <= par ? 1.2 : 0.7))
      later(200, () => setWon({ reward, stars }))
      const slip = now > par ? firstSlip(s, [...turns, t]) : null
      if (slip) {
        // Over par: Pi whistles as if nothing happened, then points at the guess that let it slip.
        later(600, () => { setWhistle(true); sfx.piWhistle(); setSay('♪ Fweet fweet…') })
        later(1500, () => { setLit(slip.at); setSay(`Your guess ${slip.at + 1}, ${words[turns.concat(t)[slip.at].g].toUpperCase()}, let me slip.`) })
        later(reduce ? 2400 : 3600, () => setCelebrate(true))
      } else {
        react('deflated')
        later(reduce ? 900 : 1900, () => setCelebrate(true))
      }
      return
    }

    // How good the split was, by the end screen's own numbers. Only this moves the paw.
    const sl = slack(s, t)
    const path = pawPath(groups.map(x => x.f), j.f, sl)
    const line = (sl === 0 ? 'Hmph. None of these suit me. ' : sl === 1 ? "That one'll do. " : 'Easy pick! ') + lineFor(j.f, now) + (t.swapped ? ' (I may have swapped.)' : '')
    const lastOne = count(j.mask) === 1
    const land = (loud: boolean) => {
      if (loud) {
        sfx.jarGrab(); sfx.piCount(j.f)
        if (t.swapped) later(420, () => sfx.piSwap())
        if (count(j.mask) < count(mask)) later(reduce ? 500 : 650, () => sfx.piOut())
        if (sl === 0 && !t.swapped) react('oops')
      }
      if (t.swapped) { setInnocent(k => k + 1); setHalo(true); clearTimeout(haloT.current); haloT.current = window.setTimeout(() => setHalo(false), 1900) }
      setSay(lastOne ? `${lineFor(j.f, now)} Uh oh, only one word fits now…` : line)
    }
    settle.current = () => land(false)

    setPhase({ kind: 'sort', t, groups, path, at: 0, wag: false }); setSay('Let me sort these by my answer…')
    if (reduce) {
      groups.forEach(x => later(120, () => sfx.jarDrop(x.f)))
      later(300, () => { settle.current = null; setPhase({ kind: 'keep', t, groups, path, at: path.length - 1, wag: false }); land(true) })
      later(1300, () => setPhase({ kind: 'pick' }))
      return
    }
    groups.forEach((x, i) => later(120 + i * 110, () => sfx.jarDrop(x.f)))
    // The paw comes round the table, tries jars as the split deserves, then takes Pi's.
    const enter = 1000, step = sl === 0 ? 470 : 330
    later(enter, () => setSay('Now, which jar helps you least…'))
    path.forEach((_, i) => {
      const sour = i < path.length - 1
      later(enter + i * step, () => { setPhase({ kind: 'paw', t, groups, path, at: i, wag: false }); sfx.pawHover() })
      if (sour) later(enter + i * step + step * 0.5, () => { setPhase({ kind: 'paw', t, groups, path, at: i, wag: true }); sfx.pawHover(true) })
    })
    const grab = enter + path.length * step + 80
    later(grab, () => { settle.current = null; setPhase({ kind: 'keep', t, groups, path, at: path.length - 1, wag: false }); land(true) })
    later(grab + 1250, () => setPhase({ kind: 'pick' }))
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
          <div className="mt-3"><Log words={words} turns={turns} lit={slip?.at} /></div>
          <div className="mt-3"><WordShelf rows={[{ words }]} tone={w => (w === words[held] ? 'sun' : 'lilac')} note="Pi's last word is in gold. Tap any word to see what it means." /></div>
        </Card>
      </Celebrate>
    )
  }

  const sorting = phase.kind !== 'pick' ? phase : null
  const inJars = new Set(sorting ? sorting.groups.flatMap(x => words.filter((_, i) => x.mask & (1 << i))) : [])
  const order = words.map((_, i) => i)
  const jarH = sorting ? Math.max(96, 48 + Math.max(...sorting.groups.map(x => count(x.mask))) * 21) : 96
  const mood = halo || whistle ? 'idle' : cornered && pi.mood === pi.rest ? 'nervous' : pi.mood
  // The paw: off the right edge until it comes in, over the jar it is trying, then closed on the one Pi takes.
  const pawAt = sorting && sorting.kind !== 'sort' && !reduce ? spots.at[sorting.path[sorting.at]] : undefined
  const grabbing = sorting?.kind === 'keep'

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div className="flex items-center gap-2">
        <motion.div className="relative" animate={reduce ? undefined : cornered ? { x: -10, scale: 0.9, rotate: -5 } : halo ? { x: [0, -5, 5, -5, 5, 0], scale: 1, rotate: 0 } : { x: 0, scale: 1, rotate: 0 }}
          transition={halo ? { duration: 0.5 } : { type: 'spring', stiffness: 300, damping: 18 }}>
          <Mascot {...pi} mood={mood} size={84} />
          {halo && !reduce && <Innocent play={innocent} />}
          {whistle && !reduce && <Whistle />}
        </motion.div>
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
          <div className="mb-2 text-xs font-extrabold uppercase tracking-wider text-muted">{caught ? 'Caught!' : sorting ? 'Out of play' : cornered ? 'Pi is cornered: guess its word' : 'Tap a word to guess it'}</div>
          <div className="flex min-h-9 flex-wrap gap-2">
            {order.filter(i => !inJars.has(words[i])).map(i => {
              const w = words[i], out = !(mask & (1 << i)), last = cornered && !out
              return (
                <motion.button key={w} type="button" onClick={() => { sfx.tap(); guess(i) }} disabled={caught} whileTap={{ y: 2 }}
                  aria-label={`Guess ${w}${out ? ', already out' : last ? ", the last word that fits" : ''}`} className="relative disabled:cursor-default">
                  <WordChip w={w} out={out && !(caught && i === held)} id={`pc-${w}`} />
                  {last && <Cover still={!!reduce} />}
                </motion.button>
              )
            })}
          </div>
        </div>

        <div ref={row} onClick={sorting ? hurry : undefined} className="relative mt-2 flex min-h-48 flex-wrap items-end justify-center gap-1.5 overflow-x-clip pb-1 pt-12 sm:gap-2">
          {sorting && sorting.groups.map(x => {
            const kept = sorting.kind === 'keep' && x.f === sorting.t.f
            const dumped = sorting.kind === 'keep' && !kept
            const tip = dumped && !reduce ? (x.f < sorting.t.f ? -1 : 1) : 0
            return (
              <Jar key={x.f} f={x.f} n={count(x.mask)} h={jarH} kept={kept} dumped={dumped} tip={tip} still={!!reduce}
                jarRef={el => { if (el) jarEls.current.set(x.f, el); else jarEls.current.delete(x.f) }}>
                {words.filter((_, i) => x.mask & (1 << i)).map((w, k) => (
                  <Roll key={w} dir={tip} i={k} on={!!tip}><WordChip w={w} id={`pc-${w}`} tiny /></Roll>
                ))}
              </Jar>
            )
          })}
          <AnimatePresence>
            {pawAt && <Paw key="paw" x={pawAt.x} y={grabbing ? pawAt.y - 4 : pawAt.y - 26} from={spots.w + 60}
              act={grabbing ? 'grab' : sorting?.wag ? 'no' : 'hover'} />}
          </AnimatePresence>
          {!sorting && !caught && (
            <p className="max-w-xs self-center text-center text-sm font-bold text-muted">
              {cornered ? 'Only one word still fits every answer Pi gave. Guess it to catch Pi.'
                : turns.length ? 'Crossed-out words no longer fit, but you can still guess them: a good split beats a lucky shot.'
                : "Your guess sorts the words into jars by Pi's answer. Pi's paw takes the jar that helps you least, so aim for even jars."}
            </p>
          )}
        </div>
      </LayoutGroup>

      {turns.length > 0 && <div className="mt-2"><Log words={words} turns={turns} lit={lit ?? undefined} /></div>}
      {won && !celebrate && <button type="button" aria-label="See the results" onClick={() => setCelebrate(true)} className="fixed inset-0 z-30 cursor-default" />}

      <Strategy mode="picheats">
        <p className="mt-2 font-semibold leading-relaxed text-body">Every guess sorts the words still in play into jars by the number Pi would say, and Pi always keeps the jar that's worst for you. So a guess is only as good as its biggest jar: the best guess makes the jars as even as possible.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Watch Pi's paw: after the best possible split it tries every jar and likes none of them. When it goes straight for one, your guess left it an easy way out.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">A crossed-out word can still be the best guess. It can't be Pi's word, but it may split the words left more evenly than any word that's still in play. Guess a word in play only when it splits as well, since then you might catch Pi too.</p>
      </Strategy>
    </div>
  )
}

/** The guesses so far: the word, Pi's answer, and how many words still fit. `lit` marks the guess that let Pi slip. */
function Log({ words, turns, lit }: { words: string[]; turns: Played[]; lit?: number }) {
  const len = words[0].length
  return (
    <div className="grid gap-2">
      {turns.map((t, i) => (
        <motion.div key={i} initial={{ x: -20, opacity: 0 }} animate={i === lit ? { x: [0, -6, 6, -3, 0], opacity: 1 } : { x: 0, opacity: 1 }}
          className={`flex items-center gap-3 rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)] ${i === lit ? 'ring-[3px] ring-pink' : ''}`}>
          <span className="num w-5 text-sm font-extrabold text-muted">{i + 1}</span>
          <Letters w={words[t.g]} size="sm" />
          <NumChip f={t.f} full={t.f === len} />
          <span className="text-xs font-bold text-muted">{t.f === len ? 'caught!' : `${count(t.kept)} still fit`}{t.swapped ? ' · Pi swapped' : ''}</span>
          {i === lit && <span className="ml-auto whitespace-nowrap rounded-full bg-pink px-2 py-0.5 text-[10px] font-extrabold text-deep">let Pi slip</span>}
        </motion.div>
      ))}
    </div>
  )
}
