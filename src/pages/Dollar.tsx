import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { BANDS, generate, hintTap, LADDER, layout, levelKey, LEVELS, levelOf, nextRung, solve, solved, starsFor, tap, total, xpForBoard, type Board, type Level } from '../lib/dollar'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * The Dollar Game, the "Villagers" design: each dot is a villager holding some
 * money (a negative amount is a debt). Tap a villager and they give $1 along
 * each of their lines; coins fly to the neighbours. Get everyone out of debt.
 *
 * The villagers are a cast with faces that show how they feel about their
 * money: a grin when rich, a worried wobble in debt, tears deep in debt. They
 * blink, watch where the coins go, wince as they give, catch what they get,
 * cheer when they climb out of debt and all celebrate at the end. A wrong
 * "Can't be done" or the second hint caps the stars at 2, as in Roll.
 * Difficulty is a ladder: each level is a band of rungs, and a run climbs a
 * rung after a board at par with no help and steps back after a 1-star or
 * helped one. Each level remembers its rung between visits.
 * The logic, par, the ladder and the board generator live in src/lib/dollar.ts.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:dollar:level'
/** Where each level's climb got to. */
const rungKey = (l: Level) => `mathme:dollar:rung:${l}`
const bandOf = (l: Level) => Array.from({ length: BANDS[l][1] - BANDS[l][0] + 1 }, (_, i) => BANDS[l][0] + i)
const loadRung = (l: Level) => loadPref<number>(rungKey(l), BANDS[l][0], bandOf(l))
/** The village's drawing box: room above for names and hats, below for the money tags. */
const VB_TOP = -9, VB_H = 118
/** The name and money sit together in a tag below the body, so nothing covers a face. Villagers are drawn at this size, so their faces read on a phone. */
const FACE = 1.3
const RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)', INK = '#2a1f5c'

type Hat = 'bow' | 'cap' | 'glasses' | 'flower' | 'beanie' | 'curl' | 'tophat'
const CAST: { name: string; col: string; side: string; hat: Hat; got: string[]; give: string[]; broke: string[]; free: string; owe: string; win: string }[] = [
  { name: 'Ada', col: '#7b61ff', side: '#4a2fc4', hat: 'bow', got: ['Thank you!', 'Ooh!'], give: ['Here you go!', 'Sharing!'], broke: ['Oh no…', 'Uh oh.'], free: 'Phew!', owe: 'I owe money…', win: 'Hooray!' },
  { name: 'Bo', col: '#ff6b6b', side: '#d64545', hat: 'cap', got: ['Nice!', 'Sweet!'], give: ['Catch!', 'Take it!'], broke: ['Hey, wait…', 'Hmm.'], free: 'Back in the black!', owe: 'Anyone? A dollar?', win: 'Woo!' },
  { name: 'Cy', col: '#6fd3ff', side: '#2a9fd6', hat: 'glasses', got: ['Noted. +1.', 'Excellent.'], give: ['Fair is fair.', 'For you.'], broke: ['Miscalculated…', 'Oh dear.'], free: 'Balanced!', owe: 'My sums are red…', win: 'Splendid!' },
  { name: 'Dee', col: '#22c493', side: '#138a66', hat: 'flower', got: ['Yay!', 'For me?!'], give: ['Share and care!', 'Have one!'], broke: ['Eep!', 'Oh no!'], free: 'I’m free!', owe: 'I feel so poor…', win: 'Yippee!' },
  { name: 'Eli', col: '#ff9f43', side: '#d9761a', hat: 'beanie', got: ['Cool, thanks!', 'Score!'], give: ['No worries!', 'Go on!'], broke: ['Welp.', 'Bummer.'], free: 'All good now!', owe: 'Kinda broke here…', win: 'Let’s go!' },
  { name: 'Fay', col: '#ff7ac6', side: '#d14b97', hat: 'curl', got: ['Lovely!', 'Aww, thanks!'], give: ['A gift!', 'Here, darling!'], broke: ['Oh my…', 'Tsk.'], free: 'Fabulous!', owe: 'This is awkward…', win: 'Marvellous!' },
  { name: 'Gus', col: '#b4e05a', side: '#7ea82a', hat: 'tophat', got: ['Much obliged.', 'Indeed!'], give: ['Charity!', 'On me.'], broke: ['Most irregular!', 'Hmph.'], free: 'Solvent again!', owe: 'I am… short.', win: 'Bravo!' },
]
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]
const fmt = (x: number) => (x < 0 ? `−$${-x}` : `$${x}`)

/** A villager's look for a moment: reactions override the mood their money sets. */
type Mood = 'rich' | 'happy' | 'calm' | 'worried' | 'cry' | 'give' | 'got' | 'free' | 'win' | 'gloom'
const moodOf = (m: number): Mood => (m <= -3 ? 'cry' : m < 0 ? 'worried' : m === 0 ? 'calm' : m >= 3 ? 'rich' : 'happy')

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

  return (
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · RUNG ${step}/${band.length} · BOARD ${n}`} onNext={rung => deal(level, false, rung)}
      onRestart={() => { markTried('dollar'); setRound(x => x + 1) }}
      picker={<>
        <div className="mb-2 flex justify-center"><Segmented value={level} onChange={l => deal(l, true)} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
        <div className="mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-muted">
          <RungMeter band={band} rung={board.rung} />
          <span className="whitespace-nowrap">{r.n} villagers · par {r.par[0]}–{r.par[1]}{r.impossible ? ' · some can’t be done' : ''}</span>
          <Chip on={false} tone="sun" onClick={() => { sfx.tap(); markTried('dollar'); deal(level, false) }}><span className="whitespace-nowrap">New board</span></Chip>
        </div>
      </>} />
  )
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
function Climb({ from, to }: { from: number; to: number }) {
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
      <p className="mt-1 font-semibold leading-relaxed text-body">{why} Next: {R.n} villagers, par {R.par[0]}–{R.par[1]}{R.spare[1] < 0 ? ', and less money than loops' : ''}.</p>
    </Card>
  )
}

type Flight = { id: number; from: number; to: number; i: number }
type Float = { id: number; v: number; text: string; bad: boolean }
type Bubble = { id: number; v: number; text: string }

function Game({ board: b, kicker, onNext, onRestart, picker }: { board: Board; kicker: string; onNext: (rung: number) => void; onRestart: () => void; picker: ReactNode }) {
  const level = b.level
  const reduce = !!useReducedMotion()
  const pts = layout(b.n)
  const [money, setMoney] = useState<number[]>(() => [...b.money])
  const [shown, setShown] = useState<number[]>(() => [...b.money])
  const [log, setLog] = useState<number[]>([])
  const [hint, setHint] = useState(0)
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

  const capped = hint >= 2 || wrongClaim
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
        sfx.win(); react(stars === 3 ? 'party' : 'proud'); buzz(30)
        b.money.forEach((_, j) => later(() => { mood(j, 'win'); hop(j); if (j % 2 === 0) bubble(j, CAST[j].win) }, j * 110))
        const ms = started.current === null ? 0 : performance.now() - started.current
        const reward = completeOther('dollar', { correct: 1, attempted: 1, durationMs: ms, score: log.length + 1, xp: xpForBoard(b.rung, stars), tag: levelKey(level), stars, helped: capped, par: b.par !== null && log.length + 1 <= b.par && !capped })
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
    if (end || !taps) return
    markTried('dollar')
    if (hint === 0) { setHint(1); react('aha'); setMsg(`Add up everyone's money: ${fmt(total(money))}. A tap only moves money around, so that total never changes.`); return }
    setHint(2); react('encourage')
    const v = hintTap(money, b.adj)
    if (v === null) setMsg(`The total is ${fmt(total(money))}. Could everyone have $0 or more with that much between them?`)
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
      setMsg(left ? `It can be done: ${left.par} more tap${left.par === 1 ? '' : 's'} from here. Max 2 stars now.` : 'It can be done from the start. Undo a few taps and look again. Max 2 stars now.')
    }
  }
  const collectProof = () => {
    const stars = starsFor(0, null, capped)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('dollar', { correct: 1, attempted: 1, durationMs: ms, score: taps, xp: xpForBoard(b.rung, stars), tag: levelKey(level), stars, helped: capped, proved: true })
    setWon({ reward, stars }); sfx.win()
    later(() => setCelebrate(true), 50)
  }
  const nudge = hint >= 2 && !end ? hintTap(money, b.adj) : null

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
    const after = nextRung(b.rung, won.stars, capped)
    const per = b.money.map((_, v) => log.filter(x => x === v).length)
    return (
      <Celebrate reward={won.reward} kicker={kicker}
        headline={end === 'cant' ? "Can't be done!" : 'Nobody is in debt!'}
        sub={end === 'cant' ? `The money adds up to ${fmt(total(b.money))}, and taps never change that.` : b.par !== null && taps > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
        onAgain={() => onNext(after)} againLabel={after > b.rung ? 'Next board ▲' : 'Next board'}
        tiles={<>
          <PopTile label="TAPS" tone="sun">{end === 'cant' ? '–' : taps}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par ?? '–'}</PopTile>
          <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>
        </>}>
        <Climb from={b.rung} to={after} />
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
      <PageTitle title="Dollar Game" sub="Tap a villager to give $1 along each of their lines. Get everyone out of debt. (Uses negative numbers.)" />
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
            {b.edges.map(([u, v]) => <line key={`${u}-${v}`} x1={pts[u][0]} y1={pts[u][1]} x2={pts[v][0]} y2={pts[v][1]} stroke="var(--color-line)" strokeWidth={1.8} strokeLinecap="round" />)}
            {flights.map(fl => {
              const [x1, y1] = pts[fl.from], [x2, y2] = pts[fl.to]
              const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12 - 4
              return (
                <motion.g key={fl.id} initial={{ x: x1, y: y1, scale: 0.4, rotate: 0 }} animate={{ x: [x1, mx, x2], y: [y1, my, y2], scale: [0.4, 1.2, 0.7], rotate: [0, 180, 360] }}
                  transition={{ duration: 0.42, delay: fl.i * 0.045, ease: [0.4, 0, 0.3, 1] }} onAnimationComplete={() => setFlights(f => f.filter(x => x.id !== fl.id))}>
                  <circle r={2.8} fill="#ffc83d" stroke="#d99a00" strokeWidth={0.6} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={3.4} fontWeight={700} fill="#8a5a00" className="font-display">$</text>
                </motion.g>
              )
            })}
            {pts.map(([x, y], v) => {
              const m = shown[v], sad = m < 0, md = moods[v] ?? moodOf(m)
              // Eyes follow the action: the giver watches their coins go, everyone else watches the giver, and those in debt eye the richest neighbour.
              const target = look !== null && look !== v ? look : look === v ? null : sad ? b.adj[v].reduce((a, u) => (shown[u] > shown[a] ? u : a), b.adj[v][0]) : null
              const gx = target === null ? 0 : pts[target][0] - x, gy = target === null ? 0 : pts[target][1] - y
              const len = Math.hypot(gx, gy) || 1
              return (
                <g key={v} transform={`translate(${x} ${y})`} role="button" tabIndex={0} className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-violet"
                  aria-label={`${CAST[v].name}: ${sad ? `owes $${-m}` : `has $${m}`}`}
                  onPointerDown={e => { e.preventDefault(); press(v) }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); press(v) } }}>
                  <circle r={13.4} fill="transparent" stroke={nudge === v ? '#ffc83d' : 'transparent'} strokeWidth={1.6} strokeDasharray="3 2" />
                  <motion.g key={bounce[v]} initial={reduce || !bounce[v] ? false : md === 'give' ? { scaleX: 1.12, scaleY: 0.8, y: 1.5 } : { y: -3, scale: 1.08 }}
                    animate={{ scaleX: 1, scaleY: 1, scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 11 }}>
                    <g transform={`scale(${FACE})`}><motion.g animate={!reduce && md === 'cry' && !end ? { x: [0, -0.5, 0.5, -0.4, 0] } : !reduce && md === 'rich' && !end ? { rotate: [0, -4, 4, 0] } : { x: 0, rotate: 0 }}
                      transition={md === 'cry' ? { duration: 0.35, repeat: Infinity, repeatDelay: 0.9 } : { duration: 1.2, repeat: Infinity, repeatDelay: 2 + v * 0.3 }}>
                      <Villager v={v} mood={md} blink={blink === v} px={(gx / len) * 0.75} py={(gy / len) * 0.6} reduce={reduce} />
                    </motion.g></g>
                  </motion.g>
                  <g transform="translate(0 16.4)"><motion.g key={`t${m}`} initial={reduce ? false : { scale: 1.2 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 15 }}>
                    <rect x={-11} y={-2.9} width={22} height={5.8} rx={2.9} fill={sad ? RED_BG : 'var(--color-card)'} stroke={sad ? RED : 'var(--color-line)'} strokeWidth={0.5} />
                    <text x={-1} textAnchor="end" dominantBaseline="central" fontSize={3.3} fontWeight={600} fill="var(--color-muted)" className="font-display">{CAST[v].name}</text>
                    <text x={0.6} textAnchor="start" dominantBaseline="central" fontSize={4.6} fontWeight={700} fill={sad ? RED : 'var(--color-ink)'} className="font-display">{fmt(m)}</text>
                  </motion.g></g>
                </g>
              )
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
              <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={!taps || hint >= 2} onClick={nextHint}>
                <Icon name="lightbulb" size={18} className="mr-1 inline" />{!taps ? 'Hints after 1 tap' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
              </Btn>
              {LADDER[b.rung].impossible > 0 && <Btn tone="coral" depth={5} className="col-span-2 px-3 text-base" disabled={wrongClaim} onClick={claimCant}>Can't be done</Btn>}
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
      <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 font-display text-xl font-bold">
        {b.money.map((x, i) => (
          <motion.span key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="inline-flex items-center gap-1">
            {i > 0 && <span className="text-muted">{x < 0 ? '−' : '+'}</span>}
            <span className="rounded-lg px-1.5" style={{ background: `${CAST[i].col}33`, color: x < 0 ? RED : undefined }}>{i === 0 && x < 0 ? `−${-x}` : Math.abs(x)}</span>
          </motion.span>
        ))}
        <motion.span initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + b.n * 0.12, type: 'spring' }}>= <span style={{ color: RED }}>{fmt(total(b.money))}</span></motion.span>
      </div>
      <p className="mx-auto mt-3 max-w-[36ch] font-semibold text-body">Each tap moves $1 from one villager to another, so the total never changes. If nobody were in debt, the total would be $0 or more. It's stuck at {fmt(total(b.money))}, so somebody is always in debt.</p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}

/** A villager: body, hat, and a face whose eyes follow (px, py) and whose look follows the mood. */
function Villager({ v, mood, blink, px, py, reduce }: { v: number; mood: Mood; blink: boolean; px: number; py: number; reduce: boolean }) {
  const C = CAST[v], ink = { fill: 'none', stroke: INK, strokeWidth: 0.95, strokeLinecap: 'round' } as const
  const closed = mood === 'win' || mood === 'free' || mood === 'rich'
  const squeeze = mood === 'give'
  const wide = mood === 'got'
  const brows = mood === 'worried' || mood === 'cry' || mood === 'gloom'
  const blush = mood === 'got' || mood === 'free' || mood === 'win' || mood === 'rich'
  const mouth = {
    rich: <path d="M-3.4 1.6 Q0 6.2 3.4 1.6 Z" fill={INK} />,
    happy: <path d="M-3 2.2 Q0 5 3 2.2" {...ink} />,
    calm: <path d="M-2 2.9 Q0 3.9 2 2.9" {...ink} />,
    worried: <path d="M-2.6 3.6 q.85 -.9 1.7 0 t1.7 0 t1.7 0" {...ink} />,
    cry: <path d="M-2.4 4.4 Q0 1.6 2.4 4.4 Z" fill={INK} />,
    gloom: <path d="M-2.6 4 Q0 2 2.6 4" {...ink} />,
    give: <ellipse cy={3.2} rx={1.1} ry={0.9} fill={INK} />,
    got: <ellipse cy={3} rx={1.6} ry={1.9} fill={INK} />,
    free: <path d="M-3.4 1.8 Q0 6.4 3.4 1.8 Z" fill={INK} />,
    win: <path d="M-3.6 1.6 Q0 7 3.6 1.6 Z" fill={INK} />,
  }[mood]
  return (
    <g>
      <circle r={8.6} cy={0.9} fill={C.side} />
      <circle r={8.6} fill={C.col} />
      <circle r={3} cx={-3.6} cy={-3.6} fill="#fff" opacity={0.25} />
      {C.hat !== 'glasses' && <HatShape hat={C.hat} side={C.side} />}
      {blush && <><ellipse cx={-5} cy={1.6} rx={1.6} ry={0.9} fill="#ff8fb8" opacity={0.7} /><ellipse cx={5} cy={1.6} rx={1.6} ry={0.9} fill="#ff8fb8" opacity={0.7} /></>}
      {brows && <><path d="M-4.8 -4.6 L-1.9 -3.5" {...ink} /><path d="M4.8 -4.6 L1.9 -3.5" {...ink} /></>}
      {closed ? <><path d="M-4.2 -1 Q-3 -2.6 -1.8 -1" {...ink} /><path d="M1.8 -1 Q3 -2.6 4.2 -1" {...ink} /></>
        : squeeze ? <><path d="M-4.2 -2.4 L-2 -1.4 L-4.2 -0.4" {...ink} /><path d="M4.2 -2.4 L2 -1.4 L4.2 -0.4" {...ink} /></>
        : [-3, 3].map(ex => (
          <g key={ex}>
            <circle cx={ex} cy={-1.4} r={wide ? 2.3 : 1.9} fill="#fff" />
            <circle cx={ex + px} cy={-1.4 + py} r={wide ? 1.1 : 1} fill={INK} style={{ transition: 'cx .18s, cy .18s' }} />
            {blink && <rect x={ex - 2.4} y={-3.8} width={4.8} height={4.8} fill={C.col} />}
          </g>))}
      {mood === 'rich' && !reduce && <motion.path d="M6.6 -7.4 l.5 1.1 1.1 .5 -1.1 .5 -.5 1.1 -.5 -1.1 -1.1 -.5 1.1 -.5z" fill="#ffc83d" animate={{ opacity: [0, 1, 0], scale: [0.6, 1.2, 0.6] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      {mouth}
      {C.hat === 'glasses' && <HatShape hat={C.hat} side={C.side} />}
      {(mood === 'worried' || mood === 'gloom') && <motion.path d="M6.4 -6.6 q1.6 2.4 0 3.2 q-1.6 -.8 0 -3.2z" fill="#6fd3ff" animate={reduce ? undefined : { y: [0, 2.5, 3], opacity: [1, 1, 0] }} transition={{ duration: 1.4, repeat: Infinity }} />}
      {mood === 'cry' && [-3, 3].map(ex => (
        <motion.path key={ex} d={`M${ex} 0.6 q.8 1.4 0 2 q-.8 -.6 0 -2z`} fill="#6fd3ff" animate={reduce ? undefined : { y: [0, 4.5], opacity: [1, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: ex > 0 ? 0.45 : 0 }} />
      ))}
    </g>
  )
}

/** Ada's bow, Bo's cap, Cy's glasses, Dee's flower, Eli's beanie, Fay's curl, Gus's top hat. */
function HatShape({ hat, side }: { hat: Hat; side: string }) {
  switch (hat) {
    case 'bow': return <g transform="translate(-4.6 -7.4) rotate(-20)"><path d="M0 0 L-2.6 -1.6 L-2.6 1.6 Z M0 0 L2.6 -1.6 L2.6 1.6 Z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth={0.4} /><circle r={0.8} fill="#d65a8a" /></g>
    case 'cap': return <g><path d="M-6.4 -5.2 Q0 -11 6.4 -5.2 Z" fill={side} /><path d="M3 -5.4 L9.4 -5 Q9.6 -4 8 -4.2 L3 -4.6Z" fill={side} /></g>
    case 'glasses': return <g fill="none" stroke={INK} strokeWidth={0.55}><circle cx={-3} cy={-1.4} r={2.6} /><circle cx={3} cy={-1.4} r={2.6} /><path d="M-0.4 -1.6 h0.8" /></g>
    case 'flower': return <g transform="translate(5.2 -6.2)">{[0, 72, 144, 216, 288].map(a => <ellipse key={a} rx={1} ry={1.8} cy={-1.4} fill="#fff" transform={`rotate(${a})`} />)}<circle r={1} fill="#ffc83d" /></g>
    case 'beanie': return <g><path d="M-6.6 -4.6 Q0 -12 6.6 -4.6 Z" fill={side} /><rect x={-6.8} y={-5.6} width={13.6} height={1.8} rx={0.9} fill="#fff" opacity={0.85} /><circle cy={-9.6} r={1.4} fill="#fff" /></g>
    case 'curl': return <path d="M-1 -8.4 q2.6 -2.4 3.4 0.2 q0.4 1.8 -1.4 1.6" fill="none" stroke={side} strokeWidth={1.2} strokeLinecap="round" />
    case 'tophat': return <g><rect x={-3.6} y={-13.4} width={7.2} height={5.6} rx={0.6} fill={INK} /><rect x={-5.6} y={-8.2} width={11.2} height={1.4} rx={0.7} fill={INK} /><rect x={-3.6} y={-9.6} width={7.2} height={1} fill="#d64545" /></g>
  }
}
