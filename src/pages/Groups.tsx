import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip as UiChip, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { Hearts, PiSays } from '../components/KeysPieces'
import { Bin, Chip, GROUP_TONES, RuleBook, Word, type BinState } from '../components/GroupsPieces'
import GroupsHowTo from '../components/GroupsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  checkBin, HEARTS, levelKey, LEVELS, makeBoard, makePool, nextPeek, revealBins, RULES, starsFor, twoMeanings, xpForBoard,
  type BinCheck, type Board, type Level,
} from '../lib/groups'
import { chewFor, SPIT_MS } from '../lib/groupsBin'
import { loadWords } from '../lib/words'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { shuffle } from '../lib/rng'
import { WordShelf } from '../components/WordCard'

/**
 * Groups: sort 16 words into 4 bins by rule: how a word is spelled or
 * what it means. Tap a word, then a bin;
 * a bin checks itself when it holds four. The bins are hungry creatures: at
 * four one chews for a second (the same for right and wrong), then gulps a
 * right four or spits a wrong one back. A move made while it chews or spits
 * hurries it along: the answer comes at once and the move is kept. Easy names all four bins, Medium
 * two, Hard none. Some words fit two rules (traps), so count what each bin
 * still needs. A wrong four costs a heart; three and the board is over.
 *
 * Every board has exactly one way to sort it, checked against the whole rule
 * book (src/lib/groups.ts). The word tiles, bins and rule book are
 * src/components/GroupsPieces.tsx.
 */

/** A first visit opens on Easy, where every bin is named; after that, the last level picked. */
const LEVEL_KEY = 'mathme:groups:level'

const SUB = 'Sort the words by spelling or meaning.'
const LOOK = 'Look at the letters, then at what the words mean.'
const INFO: Record<Level, string> = { Easy: 'All 4 rules shown', Medium: '2 of 4 rules shown', Hard: 'Rules hidden' }

export default function Groups() {
  const [level, setLevel] = useState<Level>(() => loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS))
  const [pool, setPool] = useState<string[] | null>(null)
  const [deal, setDeal] = useState<{ board: Board; n: number; round: number } | null>(null)
  const help = useHowTo('groups')
  useEffect(() => { loadWords().then(d => setPool(makePool([3, 4, 5, 6].flatMap(k => d[k as 3].common)))) }, [])
  const next = (l: Level, first: boolean) => {
    if (!pool) return
    savePref(LEVEL_KEY, l); setLevel(l)
    setDeal(d => ({ board: makeBoard(l, pool), n: first || !d ? 1 : d.n + 1, round: (d?.round ?? 0) + 1 }))
  }
  useEffect(() => { if (pool && !deal) next(level, true) }, [pool])

  const picker = (
    <LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} newLabel="New board" tone="pink"
      onNew={() => { markTried('groups'); next(level, false) }} info={<span className="whitespace-nowrap">{INFO[level]} · 3 hearts</span>} />
  )
  return <>
    {deal
      ? <Game key={deal.round} board={deal.board} level={level} kicker={`${level.toUpperCase()} · BOARD ${deal.n}`} onHelp={help.show}
          onNext={() => next(level, false)} onRetry={() => setDeal(d => d && { ...d, round: d.round + 1 })} picker={picker} />
      : <div className="mx-auto max-w-md">
          <PageTitle title="Groups" sub={SUB} action={<HowToBtn onClick={help.show} />} />
          <p className="mt-8 text-center font-bold text-muted">Shuffling the words…</p>
        </div>}
    <AnimatePresence>{help.open && <GroupsHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'play' | 'won' | 'lost'
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Game({ board, level, kicker, onNext, onRetry, onHelp, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onRetry: () => void; onHelp: () => void; picker: ReactNode
}) {
  const reduced = !!useReducedMotion()
  const [order, setOrder] = useState(board.words)
  const [bins, setBins] = useState<string[][]>([[], [], [], []])
  /** The answer group sorted into each bin, once it's right. */
  const [owner, setOwner] = useState<(number | null)[]>([null, null, null, null])
  const [held, setHeld] = useState<string | null>(null)
  const [hearts, setHearts] = useState(HEARTS)
  const [slips, setSlips] = useState(0)
  const [peeked, setPeeked] = useState<number[]>([])
  const [bad, setBad] = useState<number | null>(null)
  /** The bin that is chewing its four, before anyone knows if it's right. */
  const [chew, setChew] = useState<number | null>(null)
  const [flash, setFlash] = useState([0, 0, 0, 0])
  const [phase, setPhase] = useState<Phase>('play')
  const [book, setBook] = useState(false)
  const [secs, setSecs] = useState(0)
  const [line, setLine] = useState<ReactNode>(board.shown === 4 ? 'Tap a word, then the bin whose rule it fits.' : board.shown ? 'Two bins are named. Find the rules of the other two.' : `Every rule is hidden. ${LOOK}`)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [lostHeart, setLostHeart] = useState(0)
  const [pi, react] = usePi(phase === 'lost' ? 'dizzy' : phase === 'won' ? 'idle' : 'focus')
  useImmersive(!celebrate)

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  /** A four being chewed, with its answer already worked out but not shown, and a wrong four on its way back out. */
  const pending = useRef<null | { b: number; c: BinCheck; t: number }>(null)
  const spitting = useRef<null | { b: number; hearts: number; t: number }>(null)
  useEffect(() => () => { timers.current.forEach(clearTimeout); clearTimeout(pending.current?.t); clearTimeout(spitting.current?.t) }, [])
  /**
   * The board as it is right now. A move during a chew settles the chew first
   * and then goes on in the same tap, before React has drawn again, so it reads
   * from here instead of from the last render.
   */
  const live = useRef({ bins: [[], [], [], []] as string[][], owner: [null, null, null, null] as (number | null)[], hearts: HEARTS, slips: 0, over: false })
  const putBins = (x: string[][]) => { live.current.bins = x; setBins(x) }
  const putOwner = (x: (number | null)[]) => { live.current.owner = x; setOwner(x) }
  const addSlip = () => { live.current.slips += 1; setSlips(live.current.slips) }
  const startedAt = useRef(Date.now())
  useEffect(() => { if (phase !== 'play') return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [phase])

  const sorted = owner.filter((o): o is number => o !== null)
  const inBins = new Set(bins.flat())
  const pile = order.filter(w => !inBins.has(w))
  const ended = phase !== 'play'
  const reveal = ended ? revealBins(board, owner) : owner

  const win = (finalSlips: number) => {
    const stars = starsFor(finalSlips)
    const reward = completeOther('groups', {
      correct: 1, attempted: 1, durationMs: Date.now() - startedAt.current, score: stars, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: peeked.length > 0,
    })
    live.current.over = true
    setWon({ reward, stars }); setPhase('won'); react('party')
    setLine(finalSlips === 0 ? 'Every word sorted, no slips. Clean!' : 'All sorted!')
    later(() => { sfx.solved(stars === 3); blast(finalSlips === 0 ? 0.9 : 0.5) }, 450)
    later(() => setCelebrate(true), 2300)
  }

  const drop = (b: number) => {
    if (ended) return
    hurry()
    const L = live.current
    if (L.over || !held) return
    if (L.owner[b] !== null || L.bins[b].length >= 4) return
    const nb = L.bins.map((x, i) => i === b ? [...x, held] : x)
    putBins(nb); setHeld(null); sfx.groupDrop(nb[b].length); buzz(8)
    if (nb[b].length < 4) return
    // The answer is worked out now, but the bin chews on it first, for the same time whether it's right or wrong.
    const c = checkBin(board, b, nb[b], L.owner.filter((o): o is number => o !== null))
    setChew(b); sfx.groupChew(); buzz([6, 300, 6, 300, 6])
    setLine('Munch, munch…')
    pending.current = { b, c, t: window.setTimeout(() => swallowRef.current(), chewFor(reduced)) }
  }

  /** The chewing is over: a right four is gulped, a wrong one is about to be spat out. */
  const swallow = () => {
    const p = pending.current
    if (!p) return
    pending.current = null; clearTimeout(p.t); setChew(null)
    const { b, c } = p, L = live.current
    if (c.ok) {
      const no = L.owner.map((x, i) => i === b ? c.group : x)
      putOwner(no); setFlash(f => f.map((x, i) => i === b ? x + 1 : x))
      sfx.groupGulp(); later(() => sfx.groupSnap(), 260); buzz(25); react('correct')
      const left = 4 - no.filter(x => x !== null).length
      setLine(<><b className="text-ink">{RULES[board.rules[c.group]].name}!</b> {left ? `${left} to go.` : ''}</>)
      if (!left) win(L.slips)
      return
    }
    // Wrong: the bin sticks its tongue out, the words turn red and are spat back to the pile, and a heart goes.
    const h = L.hearts - 1
    L.hearts = h
    setBad(b); setHearts(h); addSlip(); setLostHeart(x => x + 1)
    sfx.groupSpit(); sfx.wrong(); buzz(60); react('oops'); markTried('groups')
    const rule = c.rule ? RULES[c.rule].name : ''
    setLine(c.why === 'wrong-bin' ? <>Right four, wrong bin! Those are <b className="text-ink">{RULES[board.rules[c.group!]].name}</b>.</>
      : c.why === 'trap' ? <>They all fit <b className="text-ink">{rule}</b>, but one of them is needed in another bin. A trap!</>
        : c.why === 'one-away' ? <>One away! Three of those belong together.</>
          : <>Not a group. {LOOK}</>)
    spitting.current = { b, hearts: h, t: window.setTimeout(() => spitRef.current(), SPIT_MS) }
  }

  /** The spat-out words land back in the pile. */
  const spitOut = () => {
    const s = spitting.current
    if (!s) return
    spitting.current = null; clearTimeout(s.t)
    sfx.groupBounce(); putBins(live.current.bins.map((x, i) => i === s.b ? [] : x)); setBad(null)
    if (s.hearts <= 0) lose()
  }
  const swallowRef = useRef(swallow), spitRef = useRef(spitOut)
  swallowRef.current = swallow; spitRef.current = spitOut
  /** A move while a bin chews or spits: show the answer now and let the move go ahead. */
  const hurry = () => { swallow(); spitOut() }

  const lose = () => {
    live.current.over = true
    setPhase('lost'); setHeld(null); markTried('groups')
    setLine('Out of hearts. Here’s how this board sorts.')
    later(() => sfx.womp(), 200)
  }

  const pickWord = (w: string) => {
    if (ended) return
    sfx.tap(); setHeld(h => h === w ? null : w)
  }
  const takeBack = (w: string) => {
    if (ended) return
    hurry()
    const L = live.current
    if (L.over) return
    sfx.tap(); putBins(L.bins.map((x, i) => L.owner[i] === null ? x.filter(y => y !== w) : x))
  }

  const peek = () => {
    if (ended) return
    hurry()
    const g = nextPeek(board, live.current.owner.filter((o): o is number => o !== null), peeked)
    if (g === null || live.current.over) return
    setPeeked(p => [...p, g]); addSlip(); markTried('groups')
    sfx.ponder(); react('aha')
    setLine(<>One of the <b className="text-ink">?</b> bins is <b className="text-ink">{RULES[board.rules[g]].name}</b>: {RULES[board.rules[g]].hint.toLowerCase()}.</>)
  }

  // Keyboard: 1–4 drop the held word into that bin, Escape lets go.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4') drop(Number(e.key) - 1)
      else if (e.key === 'Escape') setHeld(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const stars = starsFor(slips)
  const canPeek = !ended && nextPeek(board, sorted, peeked) !== null
  const traps = useMemo(() => board.traps.map(w => ({ w, home: board.groups.findIndex(g => g.includes(w)), also: board.rules.map((_, i) => i).filter(i => RULES[board.rules[i]].test(w) && !board.groups[i].includes(w)), two: twoMeanings(w, board.rules) })), [board])

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'starstruck' : 'party'}
      headline="All sorted!"
      sub={slips === 0 ? 'No wrong bins and no peeks' : `${slips} ${slips === 1 ? 'slip' : 'slips'}. A wrong bin or a peek costs a star.`}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="SLIPS" tone="sun">{slips}</PopTile>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">The four groups</h2>
        <div className="mt-2"><WordShelf labelAbove rows={board.rules.map((id, i) => ({ label: RULES[id].name, words: board.groups[i] }))}
          tone={w => GROUP_TONES[Math.max(0, board.groups.findIndex(g => g.includes(w)))]} /></div>
      </Card>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">The traps</h2>
        <ul className="mt-2 grid gap-2 text-[15px] font-semibold text-body">
          {traps.map(({ w, home, also, two }, k) => (
            <li key={w} className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-xl bg-soft px-2 py-0.5 text-ink"><Word w={w} rule={board.rules[home]} lit tone={GROUP_TONES[home]} size="sm" /></span>
              <span>fits {also.map(i => RULES[board.rules[i]].name).join(' and ')} too, but only <b className="text-ink">{RULES[board.rules[home]].name}</b> was missing a word.</span>
              {two && <motion.span initial={reduced ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.3 + k * 0.12 }}
                className="w-full rounded-xl bg-soft px-3 py-2 text-sm leading-snug"><b className="text-violet-d">Two meanings:</b> {two[0]}, or {two[1]}.</motion.span>}
            </li>
          ))}
        </ul>
      </Card>
    </Celebrate>
  )

  const binState = (b: number): BinState => bad === b ? 'bad' : chew === b ? 'chew' : reveal[b] !== null ? 'done' : held ? 'open' : 'shut'

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Groups" sub={SUB} action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="relative flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="num text-sm font-extrabold text-muted">Time <b className="font-display text-lg text-ink">{mmss(secs)}</b></span>
        <span className="text-sm font-extrabold text-muted">Sorted <b className="num font-display text-lg text-ink">{sorted.length}/4</b></span>
        <span className="relative">
          <Hearts n={hearts} of={HEARTS} />
          <AnimatePresence>{lostHeart > 0 && !reduced && (
            <motion.span key={lostHeart} className="pointer-events-none absolute -top-1 right-0 font-display text-lg font-bold text-coral"
              initial={{ y: 0, opacity: 1, scale: 0.8 }} animate={{ y: -28, opacity: 0, scale: 1.3 }} transition={{ duration: 0.8 }}>−1 ♥</motion.span>
          )}</AnimatePresence>
        </span>
      </div>

      <div className="mt-3"><PiSays pi={pi}>{line}</PiSays></div>

      <LayoutGroup>
        <motion.div layout className="mt-3 flex min-h-24 flex-wrap content-start justify-center gap-2 rounded-3xl bg-soft p-3">
          {!ended && pile.map((w, i) => <Chip key={w} w={w} order={i} state={held === w ? 'held' : 'idle'} onClick={() => pickWord(w)} />)}
          {!ended && pile.length === 0 && <span className="self-center text-sm font-bold text-muted">Pile empty</span>}
          {ended && (
            <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}
              className="self-center font-display text-2xl font-bold text-violet-d">
              {phase === 'won' ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : 'Here’s the answer'}
            </motion.span>
          )}
        </motion.div>

        {peeked.length > 0 && !ended && (
          <div className="mt-2 flex flex-wrap justify-center gap-1.5">
            {peeked.filter(g => !sorted.includes(g)).map(g => (
              <motion.span key={g} initial={{ scale: 0, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                className="rounded-full bg-lilac px-3 py-1 text-xs font-bold text-deep shadow-[0_3px_0_var(--color-lilac-d)]">? = {RULES[board.rules[g]].name}</motion.span>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map(b => {
            const g = reveal[b]
            const ruleIdx = g ?? (b < board.shown ? b : null)
            const words = ended && g !== null ? board.groups[g] : bins[b]
            return (
              <motion.div key={b} animate={phase === 'won' && !reduced ? { y: [0, -16, 0] } : { y: 0 }}
                transition={phase === 'won' ? { delay: 0.15 + b * 0.09, duration: 0.45, ease: 'easeOut' } : undefined}>
                <Bin name={ruleIdx !== null ? RULES[board.rules[ruleIdx]].name : null} hint={ruleIdx !== null ? RULES[board.rules[ruleIdx]].hint : undefined}
                  tone={GROUP_TONES[ruleIdx ?? b]} who={b} state={binState(b)} glow={!!held && owner[b] === null && bins[b].length < 4} solved={g !== null}
                  flash={flash[b]} onClick={() => drop(b)} onWord={owner[b] === null && !ended ? takeBack : undefined}
                  words={words.map(w => ({ w, rule: g !== null ? board.rules[g] : undefined, lit: g !== null }))} />
              </motion.div>
            )
          })}
        </div>
      </LayoutGroup>

      <div className="mt-4">
        {phase === 'play' && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <UiChip on={false} onClick={() => { sfx.tap(); setOrder(o => shuffle(Math.random, o)) }}><Icon name="refresh" size={16} /> Shuffle</UiChip>
            <UiChip on={book} onClick={() => { sfx.tap(); setBook(x => !x) }}><Icon name="book" size={16} /> Rule book</UiChip>
            {canPeek && <HoldBtn onDone={peek}>Peek a rule (costs a star)</HoldBtn>}
          </div>
        )}
        {phase === 'lost' && (
          <div className="grid grid-cols-[2fr_1fr] gap-2">
            <Btn tone="mint" onClick={onNext} className="text-xl">New board</Btn>
            <Btn tone="white" onClick={onRetry}>Retry</Btn>
          </div>
        )}
        <AnimatePresence>{book && phase === 'play' && (
          <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="mt-3"><RuleBook level={level} /></motion.div>
        )}</AnimatePresence>
        {phase === 'play' && sorted.length === 0 && bins.every(x => x.length === 0) && (
          <p className="mt-3 text-center text-xs font-bold text-muted">Tap a word in a bin to take it back. A bin checks itself at four.</p>
        )}
      </div>

      <Strategy mode="groups">
        <p className="mt-2 font-semibold leading-relaxed text-body">Read each word letter by letter: look for a letter twice in a row, the same letter at both ends, a small word hiding inside.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then read it for what it means: animals, things you wear, vehicles, weather. A word can do both. BOOT is something you wear with double letters, and only one of those bins needs it.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Count. If a rule fits five words, one of them is a trap: find the bin that can only be filled with it, and fill that bin first.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On Hard, sort the group you're surest of first. Each right four names its bin and leaves fewer words to explain.</p>
      </Strategy>
    </div>
  )
}
