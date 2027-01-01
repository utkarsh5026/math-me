import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { HowToBtn, useHowTo } from '../components/HowTo'
import HiveHowTo from '../components/HiveHowTo'
import { BeeLayer, chipTone, Flower, FlashLine, Meadow, MeadowList, Meter, WordLine, type Flash } from '../components/HivePieces'
import { plant } from '../lib/hiveMeadow'
import { WordShelf } from '../components/WordCard'
import {
  byEnding, check, generate, halfWord, isSeven, lengthsLeft, levelKey, LEVELS, loadHive, RULES, stageOf, STAGES, starsFor, startsLeft, xpFor,
  type Board, type HiveDict, type Level,
} from '../lib/hive'
import { shuffle } from '../lib/rng'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Hive, the "Bloom" design: seven letters as a flower, the middle letter a
 * sun and the other six candy petals. Tap or type words of 4+ letters that
 * use the sun letter; each one fills the meter and is carried down by the bee
 * and planted in the meadow. The rules, generator and hints live in
 * src/lib/hive.ts; the meadow and the bee's moods in src/lib/hiveMeadow.ts.
 */

const LEVEL_KEY = 'mathme:hive:level'
const MAX_WORD = 15

export default function Hive() {
  const [dict, setDict] = useState<HiveDict | null>(null)
  useEffect(() => { let live = true; loadHive().then(d => { if (live) setDict(d) }); return () => { live = false } }, [])
  const help = useHowTo('hive')
  return <>
    {dict ? <Deal dict={dict} onHelp={help.show} paused={help.open} /> : <Loading onHelp={help.show} />}
    <AnimatePresence>{help.open && <HiveHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Title({ onHelp }: { onHelp: () => void }) {
  return <PageTitle title="Hive" sub="How many words from seven letters?" action={<HowToBtn onClick={onHelp} />} />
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

function Deal({ dict, onHelp, paused }: { dict: HiveDict; onHelp: () => void; paused: boolean }) {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'easy', LEVELS)
    return { level: l, board: generate(dict, l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(dict, l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, [lo, hi] = RULES[level].words
  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onHelp={onHelp} paused={paused}
      onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New letters" tone="sun" onNew={() => { markTried('hive'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{lo} to {hi} words a board</span>} />} />
  )
}

function Game({ board, level, kicker, onHelp, paused, onNext, picker }: {
  board: Board; level: Level; kicker: string; onHelp: () => void; paused: boolean; onNext: () => void; picker: ReactNode
}) {
  const reduce = useReducedMotion()
  const outer = [...board.letters].filter(c => c !== board.centre)
  const [ring, setRing] = useState(() => shuffle(Math.random, outer))
  const [word, setWord] = useState('')
  const [found, setFound] = useState<string[]>([])
  const [bonus, setBonus] = useState<string[]>([])
  // Every word planted so far, everyday and bonus together, in the order found: the nth takes the meadow's nth place.
  const [planted, setPlanted] = useState<string[]>([])
  const [list, setList] = useState(false)
  const [flash, setFlash] = useState<Flash>(null)
  const [shake, setShake] = useState(0)
  const [tapped, setTapped] = useState<{ c: string; n: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const n = useRef(0)
  // On a phone the title and level picker push the buttons off the screen, so a board that doesn't fit opens scrolled to the play area.
  const play = useRef<HTMLDivElement>(null)
  const beeStage = useRef<HTMLDivElement>(null), flowerBox = useRef<HTMLDivElement>(null), meadowBox = useRef<HTMLDivElement>(null)
  const plants = useMemo(() => plant(`${board.letters}:${board.centre}`, planted, bonus), [board, planted, bonus])
  const foot = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!foot.current || !play.current) return
    // Just enough to show the buttons, so hiding the tab bar later doesn't shift the board under a finger.
    const over = foot.current.getBoundingClientRect().bottom - window.innerHeight + 16
    if (over > 0) window.scrollBy(0, Math.min(over, play.current.getBoundingClientRect().top - 12))
  }, [])
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive((word.length > 0 || found.length > 0) && !celebrate)

  const total = board.common.length
  const stage = stageOf(found.length, total)
  const left = board.common.filter(w => !found.includes(w))
  const helped = hint >= 3
  const say = (f: Omit<NonNullable<Flash>, 'n'>) => setFlash({ ...f, n: ++n.current })

  const type = (c: string) => {
    if (done || !board.letters.includes(c) || word.length >= MAX_WORD) return
    started.current ??= performance.now()
    sfx.pluck(word.length)
    setWord(w => w + c)
    setTapped({ c, n: ++n.current })
  }
  const back = () => { if (word && !done) { sfx.tap(); setWord(w => w.slice(0, -1)) } }
  const mix = () => {
    if (done) return
    sfx.slide(3)
    setRing(r => { let next = r; while (next.join('') === r.join('')) next = shuffle(Math.random, [...r]); return next })
  }

  /** Ends the board with `list` found: by Finish, or by itself once every word is in. */
  function finish(list: readonly string[]) {
    if (done) return
    setDone(true); setWord('')
    const all = list.length === total, got = list.length
    const stars = starsFor(stageOf(got, total), helped)
    const ms = performance.now() - (started.current ?? performance.now())
    const reward = completeOther('hive', {
      correct: stars ? 1 : 0, attempted: 1, durationMs: ms, score: got, xp: xpFor(level, stars), tag: levelKey(level),
      stars: stars || undefined, helped, par: all && !helped,
    })
    react(all ? 'party' : stars ? 'proud' : 'encourage')
    later(() => setWon({ reward, stars }), 200)
    later(() => setCelebrate(true), reduce ? 400 : all ? 1300 : 500)
  }

  const bounce = (f: Omit<NonNullable<Flash>, 'n'>) => {
    say(f); setShake(s => s + 1); sfx.bump(); buzz(40); react('oops')
    // Not a word: the pollen falls off the bee. Without the middle letter it keeps it and looks back at the middle.
    if (f.kind === 'bad') later(() => sfx.hivePollen(), 90)
  }
  /** The bee carries `w` down to the meadow; it comes up as a flower as the bee gets there. */
  const sow = (w: string, sound = true) => { setPlanted(p => [...p, w]); if (sound) later(() => sfx.hiveBloom(w.length), reduce ? 0 : 380) }

  const submit = () => {
    if (done || !word) return
    const w = word
    setWord('')
    switch (check(board, [...found, ...bonus], w)) {
      case 'short': return bounce({ kind: 'bad', msg: 'Too short: 4 letters or more' })
      case 'letters': return bounce({ kind: 'bad', msg: 'Use only these seven letters' })
      case 'centre': return bounce({ kind: 'centre', msg: `Every word needs ${board.centre.toUpperCase()}` })
      case 'word': return bounce({ kind: 'bad', msg: 'Not in the word list', word: w })
      case 'found': say({ kind: 'dup', msg: 'Found already', word: w }); setShake(s => s + 1); sfx.bump(); return
      case 'bonus':
        setBonus(b => [...b, w]); sow(w); say({ kind: 'bonus', msg: 'Bonus word', word: w }); sfx.plink(4); react('impressed')
        return
      case 'common': {
        const next = [...found, w]
        setFound(next); sow(w, !isSeven(w))
        const st = stageOf(next.length, total)
        if (isSeven(w)) { say({ kind: 'seven', msg: 'Seven! Every letter', word: w }); sfx.seven(); react('starstruck'); if (!reduce) blast(0.6) }
        else { say({ kind: 'good', msg: w.length >= 6 ? 'Lovely long one' : 'Nice', word: w }); sfx.correct(Math.min(next.length, 12)); react('correct') }
        if (st > stage) later(() => { sfx.combo(); react(st === STAGES.length - 1 ? 'party' : 'cheer') }, 280)
        if (next.length === total) finish(next)
      }
    }
  }

  // Keyboard: letters type, Backspace deletes, Enter checks the word, Space shuffles.
  useEffect(() => {
    if (paused || done) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest?.('button') && (e.key === 'Enter' || e.key === ' ')) return
      const k = e.key.toLowerCase()
      if (/^[a-z]$/.test(k)) { e.preventDefault(); type(k) }
      else if (k === 'backspace') { e.preventDefault(); back() }
      else if (k === 'enter') { e.preventDefault(); submit() }
      else if (k === ' ') { e.preventDefault(); mix() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const takeHint = () => {
    if (done || !left.length) return
    markTried('hive')
    setHint(h => Math.min(3, h + 1)); react(hint >= 2 ? 'encourage' : 'aha')
  }

  if (won && celebrate) {
    const all = found.length === total
    const sevens = board.common.filter(isSeven)
    const gotSeven = sevens.some(w => found.includes(w))
    return (
      <Celebrate stars={won.stars} perfect={won.stars === 3} reward={won.reward} mood={all ? 'party' : won.stars ? 'proud' : 'encourage'} party={won.stars > 0} kicker={kicker}
        headline={STAGES[stage].name}
        sub={all ? (helped ? 'Every word, with a hand from Pi' : 'You found every word!') : `You found ${found.length} of ${total} words${won.stars ? '' : '. Halfway earns a star'}.`}
        onAgain={onNext} againLabel="Next letters"
        tiles={<>
          <PopTile label="WORDS" tone="sun">{found.length}/{total}</PopTile>
          <PopTile label="BONUS" tone="lilac">{bonus.length}</PopTile>
          <PopTile label="STARS" tone="pink">{won.stars}/3</PopTile>
        </>}>
        <div className="mb-3 text-left">
          <p className="mb-1.5 text-sm font-extrabold text-muted">Your meadow</p>
          <Meadow plants={plants} wave />
        </div>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Every word on this board</h2>
          <p className="mt-1 text-sm font-semibold text-body">
            {gotSeven ? 'You found the word that uses all seven letters.' : <>The word with all seven letters: <b className="uppercase">{sevens.join(', ')}</b>.</>}
          </p>
          <div className="mt-3">
            <WordShelf rows={byEnding(board.common).map(g => ({ label: g.ending === 'other' ? 'other' : `-${g.ending}`, words: g.words }))}
              tone={chipTone} faded={w => !found.includes(w)}
              note="Coloured words are yours; tap any word to see what it means. Endings like -ING and -ER are where words hide: find one, then try it on other words." />
          </div>
        </Card>
      </Celebrate>
    )
  }

  const half = hint >= 3 ? halfWord(left) : null

  return (
    <div className="mx-auto max-w-xl">
      <Title onHelp={onHelp} />
      {picker}
      <div ref={play} className="mx-auto flex max-w-sm items-center gap-2">
        <div className="-my-2 shrink-0"><Mascot {...pi} size={56} /></div>
        <Meter found={found.length} total={total} bonus={bonus.length} stage={stage} />
      </div>
      <div ref={beeStage} className="relative">
      <WordLine word={word} centre={board.centre} shake={shake} />
      <FlashLine flash={flash} />
      <div className="short:-my-6 short:scale-[0.8]">
        <Flower ring={ring} centre={board.centre} onLetter={c => { if (!done) type(c) }} tapped={tapped} flash={flash} boxRef={flowerBox} />
      </div>

      <div className="mx-auto mt-3 flex max-w-sm gap-2">
        <Btn tone="white" depth={5} className="flex-1 text-base" onClick={back} disabled={done || !word} aria-label="Delete a letter"><Icon name="del" size={22} className="mx-auto" /></Btn>
        <Btn tone="white" depth={5} className="flex-1 text-base" onClick={mix} disabled={done} aria-label="Shuffle the letters"><Icon name="refresh" size={22} className="mx-auto" /></Btn>
        <Btn tone="violet" depth={5} className="flex-[2] text-base" silent onClick={submit} disabled={done}>Enter</Btn>
      </div>

      <div className="mx-auto mt-3 max-w-sm">
        <Meadow plants={plants} boxRef={meadowBox} onToggle={() => { sfx.tap(); setList(o => !o) }} open={list} count={found.length + bonus.length}
          mark={flash?.word && (flash.kind === 'good' || flash.kind === 'seven' || flash.kind === 'bonus' || flash.kind === 'dup') ? { word: flash.word, n: flash.n, point: flash.kind === 'dup' } : null} />
        <AnimatePresence initial={false}>{list && <MeadowList key="list" found={found} bonus={bonus} />}</AnimatePresence>
      </div>
      <BeeLayer flower={flowerBox} meadow={meadowBox} ring={ring} centre={board.centre} word={word} flash={flash} plants={plants} />
      </div>

      <AnimatePresence>
        {!done && <motion.div ref={foot} exit={{ opacity: 0 }} className="mx-auto mt-3 flex max-w-sm gap-2">
          <HoldBtn onDone={takeHint} disabled={hint >= 3}>
            {hint === 0 ? 'Hold for a hint' : hint === 1 ? 'Hold: first letters' : hint === 2 ? 'Hold: half a word (max 2 stars)' : 'No more hints'}
          </HoldBtn>
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!found.length} onClick={() => finish(found)}>Finish</Btn>
        </motion.div>}
      </AnimatePresence>
      <AnimatePresence>
        {hint > 0 && !done && left.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mx-auto mt-3 max-w-sm">
            <Card tone="sun" className="grid gap-1 text-sm font-bold">
              <p>Words left: {lengthsLeft(left).map(([len, c]) => `${c} of ${len} letters`).join(', ')}.</p>
              {hint >= 2 && <p>They start with: {startsLeft(left).map(([s, c]) => `${s.toUpperCase()}${c > 1 ? ` ×${c}` : ''}`).join(', ')}.</p>}
              {half && <p>One of them: <span className="font-display tracking-widest uppercase">{half.shown}</span></p>}
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Strategy mode="hive">
        <p className="mt-2 font-semibold leading-relaxed text-body">Words come in families. Once you have one, try it with an ending: -ING, -ER, -ED. Then try the same ending on other short words. Endings are where most of a board hides.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Move the middle letter around in your head: at the start, at the end, doubled. And shuffle often. A new order breaks the patterns your eyes keep reading, so new words jump out.</p>
      </Strategy>
    </div>
  )
}
