import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { BANDS, generate, hintTap, LADDER, layout, levelKey, LEVELS, levelOf, nextRung, sitsOut, solve, solved, starsFor, tap, total, xpForBoard, type Board, type Level } from '../lib/dollar'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { CAST, CoinFlight, Dweller, fmt, Lines, MoneySum, moodOf, RED, VB_H, VB_TOP, type Mood } from '../components/DollarPieces'
import DollarHowTo from '../components/DollarHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'

/**
 * The Dollar Game, the "Villagers" design: each dot is a villager holding some
 * money (a negative amount is a debt). Tap a villager and they give $1 along
 * each of their lines; coins fly to the neighbours. Get everyone out of debt.
 *
 * The villagers are a cast with faces that show how they feel about their
 * money: a grin when rich, a worried wobble in debt, tears deep in debt. They
 * blink, watch where the coins go, wince as they give, catch what they get,
 * cheer when they climb out of debt and all celebrate at the end. A wrong
 * "Can't be done" or the last hint caps the stars at 2, as in Roll.
 * Difficulty is a ladder: each level is a band of rungs, and a run climbs a
 * rung after a board at par with no help and steps back after a 1-star or
 * helped one. Each level remembers its rung between visits.
 * The logic, par, the ladder and the board generator live in src/lib/dollar.ts;
 * the villagers, lines, coins and the reveal's sum in src/components/DollarPieces.tsx,
 * shared with How to play (DollarHowTo.tsx).
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:dollar:level'
/** Where each level's climb got to. */
const rungKey = (l: Level) => `mathme:dollar:rung:${l}`
const bandOf = (l: Level) => Array.from({ length: BANDS[l][1] - BANDS[l][0] + 1 }, (_, i) => BANDS[l][0] + i)
const loadRung = (l: Level) => loadPref<number>(rungKey(l), BANDS[l][0], bandOf(l))
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

export default function Dollar() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(loadRung(l)), n: 1 }
  })
  const [round, setRound] = useState(0)
  /** Deal on `rung` of level `l` (a fresh run starts at that level's saved rung). */
  const deal = (l: Level, fresh: boolean, rung = fresh ? loadRung(l) : run.board.rung) => {
    savePref(LEVEL_KEY, l); savePref(rungKey(l), rung)
    setRun(e => ({ level: l, board: generate(rung, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = LADDER[board.rung], band = bandOf(level)
  const step = band.indexOf(board.rung) + 1
  const help = useHowTo('dollar')
  const retry = useRetry(board, () => setRound(x => x + 1))
  /** Where the first finish of a board sends the climb; a retry of that board doesn't change it. */
  const climb = useRef<{ board: Board; to: number } | null>(null)
  const climbTo = (to: number) => {
    if (climb.current?.board !== board) climb.current = { board, to }
    return climb.current.to
  }

  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · RUNG ${step}/${band.length} · BOARD ${n}`} onNext={rung => deal(level, false, rung)} onHelp={help.show}
      onRestart={() => { markTried('dollar'); setRound(x => x + 1) }} retry={retry} climbTo={climbTo}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} tone="sun" onNew={() => { markTried('dollar'); deal(level, false) }}
        info={<><RungMeter band={band} rung={board.rung} /><span className="whitespace-nowrap">{r.n} villagers · par {parRange(r.par)}{r.impossible ? ' · some can’t be done' : ''}</span></>} />} />
    <AnimatePresence>{help.open && <DollarHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

/** The level's rungs as pips, lit up to the current one; a pip pops as it lights. */
function RungMeter({ band, rung, size = 10 }: { band: readonly number[]; rung: number; size?: number }) {
  const reduce = useReducedMotion()
  return (
    <span className="inline-flex items-end gap-1" role="img" aria-label={`Rung ${band.indexOf(rung) + 1} of ${band.length}`}>
      {band.map((x, i) => (
        <motion.i key={`${x}-${x <= rung}`} initial={reduce ? false : { scale: x <= rung ? 0.4 : 1 }} animate={{ scale: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 14, delay: i * 0.05 }} className="inline-block rounded-full"
          style={{ width: size, height: size * (0.7 + i * 0.3), background: x <= rung ? (x === rung ? 'var(--color-coral)' : 'var(--color-sun)') : 'var(--color-line)' }} />
      ))}
    </span>
  )
}

/** After a board: which way the climb goes, so the player knows what the next board will be. */
function Climb({ from, to, retried }: { from: number; to: number; retried: boolean }) {
  const level = levelOf(from), band = bandOf(level), top = to === band[band.length - 1], R = LADDER[to]
  const nextLevel = LEVELS[LEVELS.indexOf(level) + 1]
  const [head, why] = to > from ? ['Climbing! The next village is tougher', 'You matched par with no help.']
    : to < from ? ['Down a rung', 'Well over par, or with help. Match par with no help to climb back.']
    : top ? [`Top rung of ${level}`, nextLevel ? `This is as hard as ${level} gets. Ready for ${nextLevel}?` : 'This is as hard as it gets. Match par to prove it wasn’t luck.']
    : ['Same rung next', 'Match par with no help to climb.']
  return (
    <Card className="text-left">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold">{head}</h2>
        <RungMeter band={band} rung={to} size={12} />
      </div>
      <p className="mt-1 font-semibold leading-relaxed text-body">{retried ? 'Your first try at a board sets the climb.' : why} Next: {R.n} villagers, par {parRange(R.par)}{R.spare[1] < 0 ? ', and less money than loops' : ''}.</p>
    </Card>
  )
}

type Flight = { id: number; from: number; to: number; i: number }
type Float = { id: number; v: number; text: string; bad: boolean }
type Bubble = { id: number; v: number; text: string }

function Game({ board: b, kicker, onNext, onRestart, retry, climbTo, onHelp, picker }: { board: Board; kicker: string; onNext: (rung: number) => void; onRestart: () => void; retry: Retry; climbTo: (to: number) => number; onHelp: () => void; picker: ReactNode }) {
  const level = b.level
  const reduce = !!useReducedMotion()
  const pts = layout(b.n)
  const [money, setMoney] = useState<number[]>(() => [...b.money])
  const [shown, setShown] = useState<number[]>(() => [...b.money])
  const [log, setLog] = useState<number[]>([])
  const [hint, setHint] = useState(0)
  /** Hint 2: a villager who never has to give. */
  const [rests, setRests] = useState<number | null>(null)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<null | 'won' | 'cant'>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const taps = log.length

  // The cast's life: reactions, where each villager looks, blinks, bounces, coins in the air, speech.
  const [moods, setMoods] = useState<(Mood | null)[]>(() => b.money.map(() => null))
  const [look, setLook] = useState<number | null>(null)
  const [blink, setBlink] = useState<number | null>(null)
  const [bounce, setBounce] = useState<number[]>(() => b.money.map(() => 0))
  const [flights, setFlights] = useState<Flight[]>([])
  const [floats, setFloats] = useState<Float[]>([])
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const ids = useRef(0)
  const lastAct = useRef(Date.now())

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(taps > 0 && !celebrate)

  const capped = gaveMove(hint) || wrongClaim
  const mood = useCallback((v: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[v])
    setMoods(a => a.map((x, j) => (j === v ? m : x)))
    if (ms) moodTimers.current[v] = window.setTimeout(() => setMoods(a => a.map((x, j) => (j === v ? null : x))), ms)
  }, [])
  const bubble = useCallback((v: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a.filter(x => x.v !== v), { id, v, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1400)
  }, delay), [later])
  const floatText = useCallback((v: number, text: string, bad: boolean) => {
    const id = ++ids.current
    setFloats(a => [...a, { id, v, text, bad }])
    later(() => setFloats(a => a.filter(x => x.id !== id)), 900)
  }, [later])
  const hop = (v: number) => setBounce(a => a.map((x, j) => (j === v ? x + 1 : x)))

  // Between taps: blinks, glances, villagers in debt shivering and now and then saying so.
  useEffect(() => {
    if (end) return
    const id = window.setInterval(() => {
      if (Math.random() < 0.35) { setBlink(Math.floor(Math.random() * b.n)); later(() => setBlink(null), 130) }
      const idle = Date.now() - lastAct.current
      if (idle > 9000 && idle % 8000 < 400) {
        const poor = shownRef.current.map((m, v) => (m < 0 ? v : -1)).filter(v => v >= 0)
        if (poor.length) { const v = poor[Math.floor(Math.random() * poor.length)]; bubble(v, CAST[v].owe); sfx.villager(v, false) }
      }
    }, 400)
    return () => window.clearInterval(id)
  }, [end, b.n, bubble, later])
  const shownRef = useRef(shown)
  shownRef.current = shown

  function press(v: number) {
    if (end) return
    lastAct.current = Date.now()
    started.current ??= performance.now()
    const nb = b.adj[v], before = money, after = tap(money, b.adj, v)
    setMoney(after); setLog(l => [...l, v]); setMsg('')
    sfx.give(nb.length); buzz(8)
    setShown(s => s.map((x, j) => (j === v ? x - nb.length : x)))
    floatText(v, `−$${nb.length}`, true)
    mood(v, 'give', 380); hop(v); setLook(v); later(() => setLook(null), 700)
    if (before[v] >= 0 && after[v] < 0) {
      later(() => { sfx.intoDebt(); sfx.villager(v, false); mood(v, 'gloom', 900); bubble(v, line(CAST[v].broke)) }, 260)
    } else if (Math.random() < 0.4) { bubble(v, line(CAST[v].give)); sfx.villager(v) }
    const landAt = reduce ? 0 : 420
    if (!reduce) setFlights(f => [...f, ...nb.map((u, i) => ({ id: ++ids.current, from: v, to: u, i }))])
    nb.forEach((u, i) => later(() => land(u, i, before[u] < 0 && after[u] >= 0), landAt + i * 45))
    if (solved(after)) {
      setEnd('won')
      const stars = starsFor(log.length + 1, b.par, capped)
      later(() => {
        sfx.solved(stars === 3); react(stars === 3 ? 'party' : 'proud'); buzz(30)
        b.money.forEach((_, j) => later(() => { mood(j, 'win'); hop(j); if (j % 2 === 0) bubble(j, CAST[j].win) }, j * 110))
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('dollar', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: log.length + 1, xp: xpForBoard(b.rung, stars), tag: levelKey(level), stars, helped: capped, par: b.par !== null && log.length + 1 <= b.par && !capped })
        setWon({ reward, stars })
      }, landAt + 300)
      later(() => setCelebrate(true), landAt + (reduce ? 900 : 2600))
    }
  }

  /** A coin arrives: the number ticks up, the villager catches it, and cheers if that cleared their debt. */
  function land(u: number, i: number, freed: boolean) {
    setShown(s => s.map((x, j) => (j === u ? x + 1 : x)))
    sfx.coinLand(i); hop(u); floatText(u, '+$1', false)
    if (freed) { later(() => { sfx.outOfDebt(); sfx.villager(u) }, 60); mood(u, 'free', 1100); bubble(u, CAST[u].free) }
    else { mood(u, 'got', 450); if (Math.random() < 0.25) bubble(u, line(CAST[u].got)) }
  }

  const reset = (m: number[]) => {
    timers.current.forEach(clearTimeout); timers.current = []
    setFlights([]); setMoney(m); setShown(m); setMsg(''); lastAct.current = Date.now()
  }
  const undo = () => {
    if (end || !taps) return
    sfx.tap()
    const l = log.slice(0, -1)
    setLog(l); reset(l.reduce((m, v) => tap(m, b.adj, v), [...b.money]))
  }
  const nextHint = () => {
    if (end || !taps || hint >= HINT_STEPS) return
    markTried('dollar')
    if (hint === 0) { setHint(1); react('aha'); setMsg(`Add up everyone's money: ${fmt(total(money))}. A tap only moves money around, so that total never changes.`); return }
    const stuck = `The total is ${fmt(total(money))}. Could everyone have $0 or more with that much between them?`
    if (hint === 1) {
      setHint(2); react('aha')
      const out = sitsOut(money, b.adj)
      setRests(out)
      if (out === null) setMsg(stuck)
      else { setMsg(`If everybody gave once, nothing would change, so somebody can always sit out. Here ${CAST[out].name} never has to give. Who should?`); bubble(out, "I'll sit out!"); sfx.villager(out) }
      return
    }
    setHint(3); react('encourage')
    const v = hintTap(money, b.adj)
    if (v === null) setMsg(stuck)
    else { setMsg(`Pi says: tap ${CAST[v].name}.`); bubble(v, 'Me? Okay!'); sfx.villager(v) }
  }
  const claimCant = () => {
    if (end || wrongClaim) return
    markTried('dollar')
    if (b.par === null) {
      setEnd('cant'); sfx.correct(); react('aha')
      b.money.forEach((_, j) => later(() => mood(j, 'gloom'), j * 80))
    } else {
      sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true)
      const left = solve(money, b.adj)
      setMsg(wrongClaimMsg(left?.par ?? null, 'tap'))
    }
  }
  const collectProof = () => {
    const stars = starsFor(0, null, capped)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('dollar', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: taps, xp: xpForBoard(b.rung, stars), tag: levelKey(level), stars, helped: capped, proved: true })
    setWon({ reward, stars })
    later(() => setCelebrate(true), 50)
  }
  // The second hint's villager stays faded while there is still a shortest finish without them.
  const resting = useMemo(() => (rests !== null && !end && solve(money, b.adj)?.sigma[rests] === 0 ? rests : null), [rests, end, money, b])
  const nudge = gaveMove(hint) && !end ? hintTap(money, b.adj) : null

  // Keyboard: 1 to 7 tap a villager, Z undoes.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (/^[1-7]$/.test(e.key) && +e.key <= b.n) press(+e.key - 1)
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const after = climbTo(nextRung(b.rung, won.stars, capped))
    const per = b.money.map((_, v) => log.filter(x => x === v).length)
    return (
      <Celebrate stars={won.stars} rang={end === 'won'} perfect={end !== 'won' && won.stars === 3} reward={won.reward} kicker={kicker}
        headline={end === 'cant' ? "Can't be done!" : 'Nobody is in debt!'}
        sub={end === 'cant' ? `The money adds up to ${fmt(total(b.money))}, and taps never change that.` : b.par !== null && taps > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
        onAgain={() => onNext(after)} againLabel={after > b.rung ? 'Next board ▲' : 'Next board'}
        {...parResult({ moves: taps, par: b.par, stars: won.stars, xp: xpForBoard(b.rung, won.stars), unit: 'tap' }, retry)}
        tiles={<>
          <PopTile label="TAPS" tone="sun">{end === 'cant' ? '–' : taps}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>
        </>}>
        <Climb from={b.rung} to={after} retried={retry.stars !== null} />
        {end === 'won' && <Card className="text-left">
          <h2 className="font-display text-xl font-bold">Does the order of taps matter?</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">No. Your taps were:</p>
          <div className="my-2 flex flex-wrap gap-1.5">{per.map((k, v) => k ? <span key={v} className="rounded-full bg-soft px-2.5 py-0.5 font-display font-semibold"><i className="mr-1.5 inline-block size-2.5 rounded-full" style={{ background: CAST[v].col }} />{CAST[v].name} × {k}</span> : null)}</div>
          <p className="font-semibold leading-relaxed text-body">Each tap just takes $1 here and adds $1 there, and adding works in any order. So the same taps in any order end on the same board: all that counts is how many times each villager gives. Par is {b.par}: the computer tried every way to share out the taps.</p>
        </Card>}
      </Celebrate>
    )
  }

  const debts = money.filter(x => x < 0).length
  const at = (v: number, dy = 0, dx = 0) => ({ left: `${pts[v][0] + dx}%`, top: `${((pts[v][1] + dy - VB_TOP) / VB_H) * 100}%` })
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Dollar Game" sub="Get everyone out of debt. (Uses negative numbers.)" action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Taps <b className={`num font-display text-lg ${b.par !== null && taps > b.par ? 'text-coral' : 'text-ink'}`}>{taps}</b></span>
        <span className="text-sm font-extrabold text-muted">In debt <b className={`num font-display text-lg ${debts ? 'text-bad' : 'text-ink'}`}>{debts}</b></span>
        <span className="text-sm font-extrabold text-muted">Total <b className="num font-display text-lg text-ink">{hint >= 1 || end ? fmt(total(money)) : '?'}</b></span>
        <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="relative mx-auto mt-3 w-full max-w-[440px] rounded-3xl bg-card p-1.5 shadow-[0_6px_0_var(--color-side)] select-none" style={{ touchAction: 'manipulation' }}>
        <div className="relative">
          <svg viewBox={`0 ${VB_TOP} 100 ${VB_H}`} className="block h-auto w-full overflow-visible" role="group" aria-label={`Village of ${b.n}. ${debts} in debt.`}>
            <Lines pts={pts} edges={b.edges} />
            {flights.map(fl => <CoinFlight key={fl.id} a={pts[fl.from]} b={pts[fl.to]} i={fl.i} onDone={() => setFlights(f => f.filter(x => x.id !== fl.id))} />)}
            {pts.map(([x, y], v) => {
              const m = shown[v], sad = m < 0, md = moods[v] ?? moodOf(m)
              // Eyes follow the action: the giver watches their coins go, everyone else watches the giver, and those in debt eye the richest neighbour.
              const target = look !== null && look !== v ? look : look === v ? null : sad ? b.adj[v].reduce((a, u) => (shown[u] > shown[a] ? u : a), b.adj[v][0]) : null
              const gx = target === null ? 0 : pts[target][0] - x, gy = target === null ? 0 : pts[target][1] - y
              const len = Math.hypot(gx, gy) || 1
              return <Dweller key={v} v={v} x={x} y={y} money={m} mood={md} blink={blink === v} px={(gx / len) * 0.75} py={(gy / len) * 0.6}
                bounce={bounce[v]} nudge={nudge === v} rests={resting === v} reduce={reduce} settled={!!end} onPress={() => press(v)} />
            })}
          </svg>
          <div aria-live="polite" className="pointer-events-none absolute inset-0">
            <AnimatePresence>
              {floats.map(f => (
                <motion.span key={f.id} initial={{ opacity: 0, y: 0 }} animate={{ opacity: [0, 1, 1, 0], x: reduce ? 0 : 10, y: reduce ? 0 : -6 }} transition={{ duration: 0.85 }}
                  className="absolute -translate-y-1/2 font-display text-sm font-bold" style={{ ...at(f.v, 16.4, 12), color: f.bad ? RED : '#18a37a' }}>{f.text}</motion.span>
              ))}
              {bubbles.map(bb => {
                const top = pts[bb.v][1] < 30
                return (
                  <motion.span key={bb.id} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                    className={`absolute z-10 -translate-x-1/2 whitespace-nowrap rounded-xl bg-soft px-2 py-1 font-display text-[13px] font-semibold text-ink shadow-[0_3px_0_var(--color-side)] ${top ? '' : '-translate-y-full'}`}
                    style={at(bb.v, top ? 21 : -21)}><span className="sr-only">{CAST[bb.v].name}: </span>{bb.text}</motion.span>
                )
              })}
            </AnimatePresence>
          </div>
        </div>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (end === 'won' ? 'Everyone is out of debt!' : end === 'cant' ? 'Right: this village can never get out of debt.' : taps === 0 ? 'Tap a villager to make them give $1 to everyone they’re linked to. Get everyone to $0 or more.' : 'Get everyone to $0 or more.')}
        </p>
      </div>

      {end === 'cant'
        ? <Proof board={b} onCollect={collectProof} />
        : <AnimatePresence>
            {!end && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
              <Btn tone="white" depth={5} className="px-3 text-base" disabled={!taps} onClick={undo}>Undo</Btn>
              <HintBtn step={hint} ready={taps > 0} unit="tap" onHint={nextHint} />
              {LADDER[b.rung].impossible > 0 && <CantBtn className="col-span-2" disabled={wrongClaim} onClick={claimCant} />}
            </motion.div>}
          </AnimatePresence>}

      <Strategy mode="dollar">
        <p className="mt-2 font-semibold leading-relaxed text-body">A tap never makes or destroys money: it only moves it along the lines. So add everyone up first. If the total is below $0, somebody will always be in debt, whatever you do: press "Can't be done".</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The order of taps doesn't matter, only how many times each villager gives, and it's fine to go deeper into debt on the way. Rich villagers with few lines are good givers. Villagers deep in debt want their neighbours to give, not to give themselves.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Count the loops (lines beyond what it takes to link everyone). With at least as many dollars in total as loops, a village can always get out of debt. Higher rungs give you less than that: with so little to spare, only a few tap counts work, so plan who gives how often before you start.</p>
      </Strategy>
    </div>
  )
}

/** The reveal for a correct "Can't be done": everyone's money, added up. */
function Proof({ board: b, onCollect }: { board: Board; onCollect: () => void }) {
  return (
    <Card className="mt-3 text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <MoneySum money={b.money} />
      <p className="mx-auto mt-3 max-w-[36ch] font-semibold text-body">Each tap moves $1 from one villager to another, so the total never changes. If nobody were in debt, the total would be $0 or more. It's stuck at {fmt(total(b.money))}, so somebody is always in debt.</p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}
