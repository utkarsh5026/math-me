import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { Btn, Card, Chip, CountUp, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import { HallSays, Hearts, K, KeyTag, type KeyState } from '../components/KeysPieces'
import KeysStage from '../components/KeysStage'
import KeysSea, { playSea, useSea } from '../components/KeysSea'
import KeysHowTo from '../components/KeysHowTo'
import TiltBtn from '../components/KeysTilt'
import { PRIZES } from '../components/keysArt'
import type { Hung } from '../components/keysStation'
import { H, W, type KeysShow } from '../components/keysShow'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import {
  allShut, fresh, generate, HEARTS, levelKey, LEVELS, makeSolver, spend, starsFor, studyMs, tryPair, whyStuck, xpForVault,
  type Level, type Move, type Pair, type Stuck, type Vault,
} from '../lib/keys'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import { chestAvailable, type Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Keys, one room after another: a row of keys shows its numbers for a few
 * seconds, then flips face down and only the pictures stay. Open every lock on
 * the door with two keys whose numbers add up to it. Each key works twice, so
 * plan which pairs to spend. A wrong pair says "too high" or "too low" and
 * costs a heart; three wrong pairs and the door bolts shut.
 *
 * Every vault can be opened. After each lock an exact solver checks that the
 * rest still can; if not, a bar drops across the door, Pi says why in the
 * keys' own pictures and numbers and offers to take the move back, for a star.
 * Once it opens you walk through to the next door, which waits: its numbers
 * only show when the player says so.
 *
 * The rules, the solver and the vault maker live in src/lib/keys.ts, the hall
 * in src/components/keysShow.ts, seen as a station on the sea bed in 3D
 * (KeysSea.tsx) or, where that can't be shown, as a flat hall (KeysStage.tsx).
 * State here changes the moment a key is
 * tapped, so the next tap never waits for the show.
 */

/** A first visit opens on Easy, which has no traps; after that, the last level picked. */
const LEVEL_KEY = 'mathme:keys:level'
/** How long a tried pair stays face up, unless the player goes on sooner. */
const SHOW_RIGHT = 950, SHOW_WRONG = 1500

export default function Keys() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, vault: generate(l), room: 1, stars: 0, prize: Math.floor(Math.random() * PRIZES.length) }
  })
  const [round, setRound] = useState(0)
  const help = useHowTo('keys')
  /** A new vault: behind the next door after a win, behind this one otherwise, and back at room 1 on another level. */
  const deal = (l: Level, won: number | null) => {
    savePref(LEVEL_KEY, l)
    setRun(e => l !== e.level ? { ...e, level: l, vault: generate(l), room: 1, stars: 0 }
      : { ...e, vault: generate(l), ...(won === null ? {} : { room: e.room + 1, stars: e.stars + won, prize: (e.prize + 1) % PRIZES.length }) })
    setRound(r => r + 1)
  }
  const { level, vault, room, stars, prize } = run

  return <>
    <Game key={round} vault={vault} level={level} room={room} prize={prize} soFar={stars} held={help.open} onHelp={help.show}
      onNext={won => deal(level, won)} onRetry={() => setRound(x => x + 1)}
      picker={
        <div className="mb-1.5 flex items-center justify-center gap-2">
          <Segmented tight value={level} onChange={l => deal(l, null)} options={LEVELS.map(l => ({ v: l, label: l }))} />
          <Chip on={false} tone="sky" onClick={() => { markTried('keys'); deal(level, null) }}><span className="whitespace-nowrap">New vault</span></Chip>
        </div>} />
    <AnimatePresence>{help.open && <KeysHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'study' | 'play' | 'stuck' | 'won' | 'lost'
/** The board before a lock was opened, so a move that gets stuck can be taken back. */
type Snap = { uses: number[]; shut: number[]; move: Move }
/** Two keys just tried on a lock. */
type Flash = { pair: Pair; lock: number; sum: number; ok: boolean }

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Game({ vault, level, room, prize, soFar, held, onNext, onRetry, onHelp, picker }: {
  vault: Vault; level: Level; room: number; prize: number
  /** Stars earned in the rooms before this one. */
  soFar: number
  /** How to play is open on top. */
  held: boolean
  onNext: (won: number | null) => void; onRetry: () => void; onHelp: () => void; picker: ReactNode
}) {
  const { keys, locks } = vault
  const solver = useMemo(() => makeSolver(keys, locks), [keys, locks])
  const reduced = !!useReducedMotion()
  const show = useRef<KeysShow | null>(null)
  const [phase, setPhase] = useState<Phase>('study')
  const [uses, setUses] = useState<number[]>(() => fresh(keys))
  const [shut, setShut] = useState<number[]>(() => allShut(locks))
  const [sel, setSel] = useState(0)
  const [picks, setPicks] = useState<number[]>([])
  const [flash, setFlash] = useState<Flash | null>(null)
  const [hearts, setHearts] = useState(HEARTS)
  const [slips, setSlips] = useState(0)
  const [hist, setHist] = useState<Snap[]>([])
  const [stuck, setStuck] = useState<Stuck | null>(null)
  const [hint, setHint] = useState<Move | null>(null)
  const [wornTap, setWornTap] = useState<number | null>(null)
  const [secs, setSecs] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; big: boolean }>(null)
  /** You stand in front of the next door. */
  const [there, setThere] = useState(false)
  useImmersive(!(there && won?.big))
  // The sea or the flat hall. Until one of them is up there is nothing to remember yet, so nothing starts.
  const view = useSea(() => ({ locks, room, prize, tell: e => { playSea(e); if (e.k === 'done') setThere(true) } }), { held }), sea = view.picture !== 'flat', waiting = view.picture === 'wait'

  const cols = keys.length > 4 ? 3 : 4
  /** Where a key's tag is, seen from the picture above it. */
  const from = (i: number) => ({ x: ((i % cols) + 0.5) * (W / cols), y: H + 30 })

  // A short phone may have scrolled down to the last room's results.
  useEffect(() => { window.scrollTo(0, 0) }, [])

  const flashing = useRef(0), losing = useRef(0)
  useEffect(() => () => { clearTimeout(flashing.current); clearTimeout(losing.current) }, [])
  const ticking = (phase === 'play' || phase === 'stuck') && !held
  useEffect(() => { if (!ticking) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [ticking])

  // The numbers show for a while, then the keys flip face down by themselves. Not while How to play covers them.
  const startedAt = useRef(0)
  const hide = () => {
    if (startedAt.current || waiting) return
    startedAt.current = Date.now()
    if (sea) sfx.seaFlip(keys.length); else sfx.keysFlip(keys.length)
    show.current?.select(0); setPhase('play')
  }
  useEffect(() => {
    if (phase !== 'study' || held || waiting) return
    const t = setTimeout(hide, studyMs(keys.length)); return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, held, waiting])

  const reveal = (f: Flash) => { clearTimeout(flashing.current); setFlash(f); flashing.current = window.setTimeout(() => setFlash(null), f.ok ? SHOW_RIGHT : SHOW_WRONG) }

  const win = () => {
    const stars = starsFor(slips)
    const reward = completeOther('keys', {
      correct: 1, attempted: 1, durationMs: Date.now() - startedAt.current, score: stars, xp: xpForVault(level, stars), tag: levelKey(level), stars, helped: false,
    })
    // A level, a badge or the daily chest gets the whole results screen. Otherwise a card, and on to the next door.
    setWon({ reward, stars, big: reward.leveledUp || reward.badges.length > 0 || chestAvailable(getData()) }); setPhase('won')
    return stars
  }

  const tapKey = (i: number) => {
    if (phase !== 'play' || hearts <= 0) return
    setWornTap(null)
    if (uses[i] === 0) { show.current?.bump(); setWornTap(i); return }
    // Going on puts the pair just tried face down again.
    if (flash) { clearTimeout(flashing.current); setFlash(null) }
    if (sea) sfx.seaPick(); else sfx.keysPick()
    if (picks.includes(i)) { setPicks([]); show.current?.pick([], from); return }
    show.current?.pick([...picks, i], from)
    if (picks.length === 0) { setPicks([i]); return }
    const pair: Pair = [Math.min(picks[0], i), Math.max(picks[0], i)], sum = keys[pair[0]] + keys[pair[1]], ok = tryPair(keys, locks[sel], pair) === 'open'
    setPicks([]); reveal({ pair, lock: sel, sum, ok })
    if (!ok) {
      markTried('keys')
      const h = hearts - 1
      setHearts(h); setSlips(s => s + 1); show.current?.bad(sel, sum, h <= 0)
      if (h <= 0) losing.current = window.setTimeout(() => setPhase('lost'), SHOW_WRONG)
      return
    }
    const nu = spend(uses, pair), ns = shut.filter(x => x !== sel), worn = pair.filter(k => nu[k] === 0)
    setHist(h => [...h, { uses, shut, move: { lock: sel, pair } }]); setUses(nu); setShut(ns)
    if (hint?.lock === sel) setHint(null)
    if (ns.length === 0) { show.current?.good(sel, worn, 0, win()); return }
    show.current?.good(sel, worn, ns.length)
    if (!solver.solve(nu, ns)) {
      // Before this move the vault could still be opened, so the plan from there names a pair for this lock that keeps it so.
      const why = whyStuck(keys, locks, nu, ns)
      setStuck(why); setHint(solver.solve(uses, shut)!.find(m => m.lock === sel)!); setPhase('stuck'); markTried('keys')
      show.current?.stuck(why.kind === 'none' ? [why.lock] : why.kind === 'clash' ? why.locks : [])
      return
    }
    setSel(ns[0]); show.current?.select(ns[0])
  }

  const tapLock = (l: number) => {
    if (phase !== 'play' || hearts <= 0) return
    if (!shut.includes(l)) { show.current?.bump(); return }
    if (l === sel) return
    sfx.tap(); setSel(l); setPicks([]); show.current?.pick([], from); show.current?.select(l)
  }

  const takeBack = () => {
    const last = hist[hist.length - 1]
    if (!last || phase !== 'stuck') return
    clearTimeout(flashing.current); setFlash(null)
    setHist(h => h.slice(0, -1)); setUses(last.uses); setShut(last.shut); setSel(last.move.lock); setStuck(null); setPicks([])
    setSlips(s => s + 1); setPhase('play')
    show.current?.takeBack(last.move.lock); show.current?.select(last.move.lock)
  }

  // On a short phone, bring what to do next into view once the scene has been seen. Where it already fits, nothing moves.
  const below = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (phase === 'study' || phase === 'play' || (phase === 'won' && !there)) return
    const t = setTimeout(() => below.current?.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' }), 1400)
    return () => clearTimeout(t)
  }, [phase, there, reduced])

  // Keyboard: Enter or Space hides the keys early, 1 to 6 pick a key, and the arrows go from lock to lock.
  const onKey = useRef<(e: KeyboardEvent) => void>(() => {})
  useEffect(() => {
    onKey.current = e => {
      if (held || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const go = e.key === 'Enter' || e.key === ' ', n = +e.key, d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (phase === 'study' && go && !(e.target as Element).closest?.('button, a')) { e.preventDefault(); hide() }
      else if (phase === 'won' && !there && go) { e.preventDefault(); show.current?.skip() }
      else if (n >= 1 && n <= keys.length) tapKey(n - 1)
      else if (d && phase === 'play' && !(e.target as Element).closest?.('[role=radiogroup]')) { e.preventDefault(); tapLock(shut[(shut.indexOf(sel) + d + shut.length) % shut.length]) }
    }
  })
  useEffect(() => {
    const hear = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', hear)
    return () => window.removeEventListener('keydown', hear)
  }, [])

  const kk = (i: number, open = false) => <K i={i} keys={keys} show={open} />
  const L = (l: number) => <b className="num font-display text-lg text-ink">{locks[l]}</b>
  const pairs = <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[15px] font-semibold text-body">{hist.map(({ move: m }) => <span key={m.lock}>{L(m.lock)} = {kk(m.pair[0], true)} + {kk(m.pair[1], true)}</span>)}</div>
  const slipLine = slips === 0 ? 'No wrong pairs and no take-backs' : `${slips} ${slips === 1 ? 'slip' : 'slips'}. A wrong pair or a take-back costs a star.`

  if (won?.big && there) return (
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={`${level.toUpperCase()} · ROOM ${room}`} mood={won.stars === 3 ? 'starstruck' : 'party'}
      headline="Door open!" sub={slipLine} onAgain={() => onNext(won.stars)} againLabel={`On to room ${room + 1}`}
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="SLIPS" tone="sun">{slips}</PopTile>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
      </>}>
      <Card><h2 className="mb-2 font-display text-xl font-bold">Your pairs</h2>{pairs}</Card>
    </Celebrate>
  )

  // What to show face up and what to mark.
  const slip = phase === 'stuck' ? hist[hist.length - 1]?.move ?? null : null
  const troubleKeys = stuck?.kind === 'none' ? (stuck.worn !== null ? [stuck.worn] : []) : stuck?.kind === 'clash' ? [stuck.key] : []
  const shownInStuck = new Set<number>([...troubleKeys, ...(slip?.pair ?? []), ...(hint?.pair ?? []), ...(stuck?.kind === 'none' && stuck.need ? stuck.need : [])])
  const inFlash = (i: number) => flash !== null && (flash.pair[0] === i || flash.pair[1] === i)
  const ended = phase === 'won' || phase === 'lost'
  const isUp = (i: number) => phase === 'study' || ended || inFlash(i) || (phase === 'stuck' && shownInStuck.has(i))
  const keyState = (i: number): KeyState =>
    ended ? (uses[i] === 0 ? 'worn' : 'idle')
      : inFlash(i) ? (flash!.ok ? 'good' : 'bad')
        : uses[i] === 0 ? 'worn'
          : troubleKeys.includes(i) ? 'trouble'
            : picks.includes(i) ? 'picked' : 'idle'
  const hung = keys.map((v, i): Hung => { const s = keyState(i); return { value: isUp(i) ? v : null, uses: uses[i], state: s === 'trouble' ? 'bad' : s === 'worn' ? 'idle' : s } })
  const bubble: ReactNode = (() => {
    if (phase === 'study') return <>Remember which <b className="text-ink">picture</b> has which number. They flip over soon.</>
    if (phase === 'won') return there ? <>That was {PRIZES[prize]}! And here’s another door.</> : <>{slips === 0 ? 'Every lock, no slips. Clean!' : 'All open!'} In we go.</>
    if (phase === 'lost') return <>Out of hearts. Here’s one way to open them all.</>
    if (phase === 'stuck' && stuck) {
      if (stuck.kind === 'none') return stuck.need && stuck.worn !== null
        ? <>Stuck! {L(stuck.lock)} needs {kk(stuck.need[0], true)} + {kk(stuck.need[1], true)}, but {kk(stuck.worn, true)} is worn out.</>
        : <>Stuck! No two keys left add up to {L(stuck.lock)}.</>
      if (stuck.kind === 'clash') return <>Stuck! {stuck.locks.map((l, k) => <span key={l}>{k > 0 && (k === stuck.locks.length - 1 ? ' and ' : ', ')}{L(l)}</span>)} each need {kk(stuck.key, true)}, but it has {stuck.left === 0 ? 'no uses' : 'one use'} left.</>
      return <>Stuck! The keys left can’t open every lock.</>
    }
    if (flash) return flash.ok
      ? <>{kk(flash.pair[0], true)} + {kk(flash.pair[1], true)} = {flash.sum}. It opens!</>
      : <>{kk(flash.pair[0], true)} + {kk(flash.pair[1], true)} = {flash.sum}, {flash.sum > locks[flash.lock] ? 'too high' : 'too low'} for {L(flash.lock)}. That cost a heart.</>
    if (wornTap !== null) return <>{kk(wornTap)} is worn out. It has done its two.</>
    if (hint && shut.includes(hint.lock)) return <>Try {kk(hint.pair[0], true)} + {kk(hint.pair[1], true)} for {L(hint.lock)}. That keeps every lock open.</>
    if (picks.length === 1) return <>{kk(picks[0])} and one more key for {L(sel)}.</>
    return <>Pick two keys that add up to {L(sel)}.{shut.length > 1 && hist.length === 0 ? ' Tap another lock to switch.' : ''}</>
  })()

  const plan = phase === 'lost' ? solver.solve(fresh(keys), allShut(locks)) : null

  return (
    <div className="mx-auto max-w-md select-none">
      {/* One short row, so the door and every key fit on a phone together. */}
      <div className="mb-2 flex items-center gap-1">
        <Link to="/" aria-label="Back" className="-ml-2 grid size-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="back" size={22} /></Link>
        <h1 className="flex-1 font-display text-2xl font-bold leading-tight">Keys</h1>
        <HowToBtn onClick={onHelp} />
      </div>
      {picker}

      <div className="mb-1 flex items-center justify-between px-1 text-sm font-extrabold text-muted">
        <span className="num">Time <b className="font-display text-lg text-ink">{mmss(secs)}</b></span>
        <span aria-label={`${soFar + (there && won ? won.stars : 0)} stars so far`}><Icon name="star" size={18} className="mr-0.5 inline -translate-y-0.5 text-[#ffc83d]" /><b className="num font-display text-lg text-ink">{soFar + (there && won ? won.stars : 0)}</b></span>
        <Hearts n={hearts} />
      </div>

      {sea && <KeysSea view={view} show={show} locks={locks} shut={shut} sel={phase === 'play' ? sel : -1} room={room} prize={prize} won={phase === 'won'} there={there} hung={hung} onLock={tapLock} onKey={tapKey} />}
      {!sea && <KeysStage show={show} locks={locks} shut={shut} sel={phase === 'play' ? sel : -1} room={room} prize={prize} won={phase === 'won'} held={held} onLock={tapLock} onDone={() => setThere(true)} />}
      <div className={`mt-3.5 ${phase === 'study' ? '[@media(max-height:700px)]:hidden' : ''}`}><HallSays>{bubble}</HallSays></div>

      {!there && !sea && (
        <div className="mt-3 grid gap-x-3 gap-y-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {keys.map((v, i) => <KeyTag key={i} i={i} value={v} up={isUp(i)} uses={uses[i]} state={keyState(i)} onClick={() => tapKey(i)} />)}
        </div>
      )}

      <div ref={below} className="mt-3 scroll-mb-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={there ? 'there' : phase} initial={reduced ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            {phase === 'study' && <>
              <div className="mb-2 h-2.5 overflow-hidden rounded-full bg-soft">
                <motion.div key={String(held || waiting)} className="h-full rounded-full bg-violet" initial={{ width: '100%' }} animate={{ width: held || waiting ? '100%' : '0%' }} transition={{ duration: studyMs(keys.length) / 1000, ease: 'linear' }} />
              </div>
              <Btn tone="violet" silent onClick={hide} className="w-full text-xl">I’ve got them</Btn>
            </>}
            {phase === 'play' && (
              <p className="min-h-12 text-center text-xs font-bold text-muted">
                {hist.length === 0 && !flash ? (sea ? 'Each key works twice: its teeth are the uses it has left.' : 'Each key works twice: the dots under it show the uses left.') : ''}
              </p>
            )}
            {phase === 'stuck' && slip && hint && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                <p className="text-sm font-semibold text-body">
                  The slip was {kk(slip.pair[0], true)} + {kk(slip.pair[1], true)} for {L(slip.lock)}. {kk(hint.pair[0], true)} + {kk(hint.pair[1], true)} opens it and leaves a way through.
                </p>
                <Btn tone="sun" onClick={takeBack} className="mt-2 w-full text-xl">Take it back <span className="text-base opacity-80">(costs a star)</span></Btn>
              </div>
            )}
            {there && won && (
              <div className="rounded-3xl bg-card p-4 text-center shadow-[0_4px_0_var(--color-side)]">
                <div className="flex items-center justify-center gap-1" role="img" aria-label={`${won.stars} of 3 stars`}>
                  {[1, 2, 3].map(k => (
                    <motion.span key={k} initial={reduced ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: k * 0.1 }} className={k <= won.stars ? 'text-[#ffc83d]' : 'text-line'}>
                      <Icon name="star" size={38} style={{ fill: k <= won.stars ? '#ffc83d' : 'transparent' }} />
                    </motion.span>
                  ))}
                  <b className="num ml-3 font-display text-xl text-mint-d">+<CountUp to={won.reward.xpGained} /> XP</b>
                </div>
                <p className="mb-2 mt-1 text-sm font-bold text-muted">{slipLine}</p>
                {pairs}
                <Btn tone="mint" autoFocus onClick={() => onNext(won.stars)} className="mt-4 w-full text-xl">On to room {room + 1}</Btn>
              </div>
            )}
            {phase === 'lost' && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                {plan && (
                  <div className="mb-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm font-semibold text-body">
                    {[...plan].sort((a, b) => a.lock - b.lock).map(m => <span key={m.lock}>{L(m.lock)} = {kk(m.pair[0], true)} + {kk(m.pair[1], true)}</span>)}
                  </div>
                )}
                <div className="grid grid-cols-[2fr_1fr] gap-2">
                  <Btn tone="mint" onClick={() => onNext(null)} className="text-xl">New vault</Btn>
                  <Btn tone="white" onClick={onRetry}>Retry</Btn>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Under the picture: every part of the panel is a key you have to see. */}
      {sea && !there && <div className="mb-2 mt-3 flex justify-center"><TiltBtn show={show} className="" /></div>}

      <Strategy mode="keys">
        <p className="mt-2 font-semibold leading-relaxed text-body">While the numbers show, say each pair out loud: star 3, heart 5. Pictures are easier to hold than a row of numbers.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Before you open a lock, look at which keys the other locks need. Start with the lock that has the fewest ways to open, and save a key that two locks need for the one only it can open.</p>
      </Strategy>
    </div>
  )
}
