import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { Hearts, K, KeyTag, Lock, PiSays, Tray, type Flash, type KeyState, type LockState } from '../components/KeysPieces'
import KeysHowTo from '../components/KeysHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import {
  allShut, fresh, generate, HEARTS, levelKey, LEVELS, makeSolver, RULES, spend, starsFor, studyMs, tryPair, whyStuck, xpForVault,
  type Level, type Move, type Pair, type Stuck, type Vault,
} from '../lib/keys'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Keys, one vault at a time: a row of keys shows its numbers for a few
 * seconds, then flips face down and only the pictures stay. Open every lock
 * with two keys whose numbers add up to it. Each key works twice, so plan
 * which pairs to spend. A wrong pair says "too high" or "too low" and costs a
 * heart; three wrong pairs and the vault stays shut.
 *
 * Every vault can be opened. After each lock an exact solver checks that the
 * rest still can; if not, Pi says why in the keys' own pictures and numbers
 * and offers to take the move back, for a star. The rules, the solver and the
 * vault maker live in src/lib/keys.ts; the keys, locks and tray in
 * src/components/KeysPieces.tsx.
 */

/** A first visit opens on Easy, which has no traps; after that, the last level picked. */
const LEVEL_KEY = 'mathme:keys:level'

export default function Keys() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, vault: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const help = useHowTo('keys')
  const deal = (l: Level, first: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, vault: generate(l), n: first ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, vault, n } = run, r = RULES[level]

  return <>
    <Game key={round} vault={vault} level={level} kicker={`${level.toUpperCase()} · VAULT ${n}`} onHelp={help.show}
      onNext={() => deal(level, false)} onRetry={() => setRound(x => x + 1)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New vault"
        onNew={() => { markTried('keys'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{r.keys} keys · {r.locks} locks{level === 'Easy' ? ' · no traps' : ''}</span>} />} />
    <AnimatePresence>{help.open && <KeysHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

type Phase = 'study' | 'play' | 'stuck' | 'won' | 'lost'
/** The board before a lock was opened, so a move that gets stuck can be taken back. */
type Snap = { uses: number[]; shut: number[]; move: Move }

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function Game({ vault, level, kicker, onNext, onRetry, onHelp, picker }: {
  vault: Vault; level: Level; kicker: string; onNext: () => void; onRetry: () => void; onHelp: () => void; picker: ReactNode
}) {
  const { keys, locks } = vault
  const solver = useMemo(() => makeSolver(keys, locks), [keys, locks])
  const reduced = !!useReducedMotion()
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
  const [shake, setShake] = useState(0)
  const [secs, setSecs] = useState(0)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(phase === 'study' ? 'memorize' : phase === 'stuck' ? 'worried' : phase === 'lost' ? 'dizzy' : phase === 'won' ? 'idle' : 'focus')
  useImmersive(!celebrate)

  const timers = useRef<number[]>([])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const ticking = phase === 'play' || phase === 'stuck'
  useEffect(() => { if (!ticking) return; const t = setInterval(() => setSecs(s => s + 1), 1000); return () => clearInterval(t) }, [ticking])

  // The numbers show for a while, then the keys flip face down by themselves.
  const startedAt = useRef(0)
  const hide = () => {
    if (startedAt.current) return
    startedAt.current = Date.now()
    sfx.keysFlip(keys.length)
    setPhase('play')
  }
  useEffect(() => { later(hide, studyMs(keys.length)) }, [])

  const lose = () => { setPhase('lost'); markTried('keys'); later(() => sfx.womp(), 150) }

  const win = (finalSlips: number) => {
    const stars = starsFor(finalSlips)
    const reward = completeOther('keys', {
      correct: 1, attempted: 1, durationMs: Date.now() - startedAt.current, score: stars, xp: xpForVault(level, stars), tag: levelKey(level), stars, helped: false,
    })
    setWon({ reward, stars }); setPhase('won'); react('party')
    later(() => { sfx.tada(); blast(finalSlips === 0 ? 0.9 : 0.5) }, 300)
    later(() => setCelebrate(true), 1900)
  }

  const open = (l: number, pair: Pair) => {
    const nu = spend(uses, pair), ns = shut.filter(x => x !== l)
    setHist(h => [...h, { uses, shut, move: { lock: l, pair } }])
    setUses(nu); setShut(ns); setFlash(null); setPicks([])
    if (nu[pair[0]] === 0 || nu[pair[1]] === 0) later(() => sfx.keysWorn(), 140)
    if (hint?.lock === l) setHint(null)
    if (ns.length === 0) { win(slips); return }
    if (!solver.solve(nu, ns)) {
      // Before this move the vault could still be opened, so the plan from there names a pair for this lock that keeps it so.
      const better = solver.solve(uses, shut)!.find(m => m.lock === l)!
      setStuck(whyStuck(keys, locks, nu, ns)); setHint(better); setPhase('stuck')
      react('oops'); buzz(30); markTried('keys'); later(() => sfx.keysJam(), 220)
      return
    }
    setSel(ns[0])
  }

  const tapKey = (i: number) => {
    if (phase !== 'play' || flash || uses[i] === 0) return
    sfx.tap(); buzz(8)
    if (picks.includes(i)) { setPicks(p => p.filter(x => x !== i)); return }
    if (picks.length === 0) { setPicks([i]); return }
    const pair: Pair = [Math.min(picks[0], i), Math.max(picks[0], i)]
    const said = tryPair(keys, locks[sel], pair)
    setPicks([...pair])
    setFlash({ pair, sum: keys[pair[0]] + keys[pair[1]], ok: said === 'open' })
    if (said === 'open') {
      sfx.keysUnlock(); react('correct')
      later(() => open(sel, pair), 950)
      return
    }
    sfx.wrong(); buzz(40); react('oops'); setShake(s => s + 1); markTried('keys')
    const h = hearts - 1
    setHearts(h); setSlips(s => s + 1)
    later(() => { setFlash(null); setPicks([]); if (h <= 0) lose() }, 1500)
  }

  const tapLock = (l: number) => {
    if (phase !== 'play' || flash || !shut.includes(l) || l === sel) return
    sfx.tap(); setSel(l); setPicks([])
  }

  const takeBack = () => {
    const last = hist[hist.length - 1]
    if (!last || phase !== 'stuck') return
    setHist(h => h.slice(0, -1)); setUses(last.uses); setShut(last.shut); setSel(last.move.lock); setStuck(null); setPicks([])
    setSlips(s => s + 1)
    sfx.keysFlip(2)
    setPhase('play')
  }

  // Keyboard: Enter or Space hides the keys early while they show.
  useEffect(() => {
    if (phase !== 'study') return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); hide() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase])

  const stars = starsFor(slips)

  if (won && celebrate) return (
    <Celebrate rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} mood={won.stars === 3 ? 'starstruck' : 'party'}
      headline="Vault open!"
      sub={slips === 0 ? 'No wrong pairs and no take-backs' : `${slips} ${slips === 1 ? 'slip' : 'slips'}. A wrong pair or a take-back costs a star.`}
      onAgain={onNext} againLabel="Next vault"
      tiles={<>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
        <PopTile label="SLIPS" tone="sun">{slips}</PopTile>
        <PopTile label="TIME" tone="sky">{mmss(secs)}</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">Your pairs</h2>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-[15px] font-semibold text-body">
          {hist.map(({ move: m }) => <span key={m.lock}><b className="num font-display text-lg text-ink">{locks[m.lock]}</b> = <K i={m.pair[0]} keys={keys} show /> + <K i={m.pair[1]} keys={keys} show /></span>)}
        </div>
      </Card>
    </Celebrate>
  )

  // What to show face up and what to mark.
  const slip = phase === 'stuck' ? hist[hist.length - 1]?.move ?? null : null
  const troubleLocks = stuck?.kind === 'none' ? [stuck.lock] : stuck?.kind === 'clash' ? stuck.locks : []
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
  const lockState = (l: number): LockState =>
    !shut.includes(l) ? 'open' : troubleLocks.includes(l) ? 'trouble' : phase === 'play' && l === sel ? 'sel' : 'shut'

  const kk = (i: number, show = false) => <K i={i} keys={keys} show={show} />
  const L = (l: number) => <b className="num font-display text-lg text-ink">{locks[l]}</b>

  const bubble: ReactNode = (() => {
    if (phase === 'study') return <>Remember which <b className="text-ink">picture</b> has which number. They flip over soon.</>
    if (phase === 'won') return <>{slips === 0 ? 'Every lock, no slips. Clean!' : 'All open!'}</>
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
      : <>{kk(flash.pair[0], true)} + {kk(flash.pair[1], true)} = {flash.sum}, {flash.sum > locks[sel] ? 'too high' : 'too low'} for {L(sel)}. That cost a heart.</>
    if (hint && shut.includes(hint.lock)) return <>Try {kk(hint.pair[0], true)} + {kk(hint.pair[1], true)} for {L(hint.lock)}. That keeps every lock open.</>
    if (picks.length === 1) return <>{kk(picks[0])} and one more key for {L(sel)}.</>
    return <>Pick two keys that add up to {L(sel)}.{shut.length > 1 && hist.length === 0 ? ' Tap another lock to switch.' : ''}</>
  })()

  const plan = phase === 'lost' ? solver.solve(fresh(keys), allShut(locks)) : null

  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Keys" sub="Remember the keys, then open every lock with two that add up." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="num text-sm font-extrabold text-muted">Time <b className="font-display text-lg text-ink">{mmss(secs)}</b></span>
        <span className="text-sm font-extrabold text-muted">Open <b className="num font-display text-lg text-ink">{locks.length - shut.length}/{locks.length}</b></span>
        <Hearts n={hearts} />
      </div>

      <div className="mt-3"><PiSays pi={pi}>{bubble}</PiSays></div>

      <div className="mt-3 text-center text-[11px] font-extrabold tracking-widest text-muted">LOCKS</div>
      <div className="flex flex-wrap items-end justify-center gap-x-2 gap-y-1">
        {locks.map((target, l) => <Lock key={l} target={target} state={lockState(l)} shake={l === sel ? shake : 0} onClick={() => tapLock(l)} />)}
      </div>

      <div className="flex min-h-[64px] items-center justify-center">
        {phase === 'play' && <Tray keys={keys} picks={picks} flash={flash} target={locks[sel]} />}
        {phase === 'study' && (
          <div className="w-full max-w-[260px]">
            <div className="mb-1 text-center text-xs font-extrabold tracking-widest text-muted">REMEMBER THE KEYS</div>
            <div className="h-2.5 overflow-hidden rounded-full bg-soft">
              <motion.div className="h-full rounded-full bg-violet" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: studyMs(keys.length) / 1000, ease: 'linear' }} />
            </div>
          </div>
        )}
      </div>

      <div className="grid gap-x-3 gap-y-3" style={{ gridTemplateColumns: `repeat(${keys.length > 4 ? 3 : 4}, minmax(0, 1fr))` }}>
        {keys.map((v, i) => <KeyTag key={i} i={i} value={v} up={isUp(i)} uses={uses[i]} state={keyState(i)} onClick={() => tapKey(i)} />)}
      </div>

      <div className="mt-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={phase} initial={reduced ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 30 }}>
            {phase === 'study' && <Btn tone="violet" onClick={hide} className="w-full text-xl">I’ve got them</Btn>}
            {phase === 'play' && (
              <p className="min-h-12 text-center text-xs font-bold text-muted">
                {hist.length === 0 && !flash ? 'Each key works twice: the dots under it show the uses left.' : ''}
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
            {phase === 'won' && (
              <p className="text-center font-display text-2xl font-bold text-violet-d">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</p>
            )}
            {phase === 'lost' && (
              <div className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
                {plan && (
                  <div className="mb-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-sm font-semibold text-body">
                    {[...plan].sort((a, b) => a.lock - b.lock).map(m => <span key={m.lock}>{L(m.lock)} = {kk(m.pair[0], true)} + {kk(m.pair[1], true)}</span>)}
                  </div>
                )}
                <div className="grid grid-cols-[2fr_1fr] gap-2">
                  <Btn tone="mint" onClick={onNext} className="text-xl">New vault</Btn>
                  <Btn tone="white" onClick={onRetry}>Retry</Btn>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <Strategy mode="keys">
        <p className="mt-2 font-semibold leading-relaxed text-body">While the numbers show, say each pair out loud: star 3, heart 5. Pictures are easier to hold than a row of numbers.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Before you open a lock, look at which keys the other locks need. Start with the lock that has the fewest ways to open, and save a key that two locks need for the one only it can open.</p>
      </Strategy>
    </div>
  )
}
