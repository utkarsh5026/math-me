import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { aliveWorlds, answer, codeOf, DIALS, digits, FAMILIES, generate, levelKey, LEVELS, RULES, solver, starsFor, whoSaysNo, withoutEach, xpForBoard, type Asked, type Board, type Level } from '../lib/code'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Code, the "Owls" design: find the secret 3-digit code (digits 1 to 5) by
 * asking a parliament of owls. Each owl knows a topic and hides which of its
 * rules is real, and answers only yes (a nod) or no (a head shake).
 *
 * The owls are a cast with feelings: they watch the dials turn, lean in to
 * think, nod with a happy hoot or shake their heads, roll their eyes when asked
 * the same thing twice, doze off when nobody asks them anything, gasp at a
 * wrong guess while the owl that knew puffs up, wave when the hint picks them,
 * and all flap and hop when the code is cracked. A wrong guess or the second
 * hint caps the stars at 2. The logic, par and the board generator live in
 * src/lib/code.ts.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:code:level'
const GRN = 'light-dark(#138a66,#5fe0b0)', GRN_BG = 'light-dark(#dcf8ee,#123d33)', RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)', INK = '#2a1f5c'
const DIAL_TONE = [['#ff8a8a', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00']]

type Extra = 'glasses' | 'brows' | 'blush' | 'flower' | 'tuft' | 'nightcap'
const OWLS: { name: string; col: string; side: string; extra: Extra; yes: string[]; no: string[]; again: string; pester: string; doze: string; wake: string; win: string; wave: string; caught: string }[] = [
  { name: 'Olive', col: '#a58bff', side: '#6d53d6', extra: 'glasses', yes: ['Indeed, yes.', 'Quite right.'], no: ['I’m afraid not.', 'No, dear.'], again: 'As I said before…', pester: 'Ask the others, dear.', doze: 'Mm, a little rest…', wake: 'Hm? Oh!', win: 'Well reasoned!', wave: 'Ask me, dear.', caught: 'That breaks my rule!' },
  { name: 'Hugo', col: '#6fd3ff', side: '#2a9fd6', extra: 'brows', yes: ['Yes. Fine.', 'Hmph, yes.'], no: ['No.', 'Nope. Next.'], again: 'I ALREADY said.', pester: 'Bother someone else!', doze: 'Wake me when it’s good.', wake: 'What?! I’m up.', win: 'Not bad. Not bad.', wave: 'Fine, ask me.', caught: 'Wrong! My rule says no.' },
  { name: 'Wren', col: '#22c493', side: '#138a66', extra: 'blush', yes: ['Um, yes!', 'Yes… I think so!'], no: ['Sorry, no…', 'N-no.'], again: 'I said that already…', pester: 'Maybe ask the others?', doze: 'So sleepy…', wake: 'Eep! Sorry!', win: 'We did it!', wave: 'M-me?', caught: 'Um, that breaks my rule…' },
  { name: 'Juno', col: '#ff9f43', side: '#d9761a', extra: 'flower', yes: ['Yes yes yes!', 'Totally yes!'], no: ['Nope, sorry!', 'Nuh-uh!'], again: 'Same answer, silly!', pester: 'Share the questions!', doze: 'Five more minutes…', wake: 'I’m awake!', win: 'Woohoo!', wave: 'Ooh, ask me!', caught: 'Nope! Not my rule!' },
  { name: 'Pip', col: '#ff7ac6', side: '#d14b97', extra: 'tuft', yes: ['Yes! Yes!', 'Yep yep!'], no: ['No no no!', 'Nopey!'], again: 'Again? Still the same!', pester: 'Pip is tired of you!', doze: 'Zzz… cookies…', wake: 'Wha? Pip’s up!', win: 'Pip helped!', wave: 'Pick Pip!', caught: 'No! Pip says no!' },
  { name: 'Sage', col: '#b4e05a', side: '#7ea82a', extra: 'nightcap', yes: ['Yes… yes.', 'Mm, yes.'], no: ['Mm… no.', 'Not that one.'], again: '…As before.', pester: 'Others know things too.', doze: 'Zzz…', wake: '…I was listening.', win: 'Splendid… zzz.', wave: '…Me?', caught: 'Mm, my rule says no.' },
]
const line = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

/** An owl's look for a moment. */
type Mood = 'idle' | 'think' | 'yes' | 'no' | 'again' | 'doze' | 'gasp' | 'puff' | 'wave' | 'win'

export default function Code() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]

  return (
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · CODE ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('code'); setRound(x => x + 1) }}
      picker={<>
        <div className="mb-2 flex justify-center"><Segmented value={level} onChange={l => deal(l, true)} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
        <div className="mb-3 flex items-center justify-center gap-3 text-sm font-bold text-muted">
          <span className="whitespace-nowrap">{r.owls} owls · par {r.par[0] === r.par[1] ? r.par[0] : `${r.par[0]}–${r.par[1]}`}{level === 'Hard' ? ' · tricky rules' : level === 'Medium' ? ' · sums' : ''}</span>
          <Chip on={false} tone="sun" onClick={() => { sfx.tap(); markTried('code'); deal(level, false) }}><span className="whitespace-nowrap">New code</span></Chip>
        </div>
      </>} />
  )
}

type Bubble = { id: number; j: number; text: string }

function Game({ board: b, level, kicker, onNext, onRestart, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const owls = b.fams.length
  const [dial, setDial] = useState([1, 2, 3])
  const [asked, setAsked] = useState<Asked[]>([])
  const [struck, setStruck] = useState<Set<string>>(() => new Set())
  const [hint, setHint] = useState(0)
  const [nudge, setNudge] = useState<number | null>(null)
  const [wrongGuess, setWrongGuess] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [shake, setShake] = useState(0)
  const [pi, react] = usePi('focus')
  const t = codeOf(dial)
  const capped = hint >= 2 || wrongGuess

  // The owls' life: moods, blinks, where they look, hops, speech, the last answer's badge.
  const [moods, setMoods] = useState<(Mood | null)[]>(() => b.fams.map(() => null))
  const [blink, setBlink] = useState<number | null>(null)
  const [look, setLook] = useState<{ x: number; y: number } | null>(null)
  const [dozing, setDozing] = useState<number | null>(null)
  const [hops, setHops] = useState<number[]>(() => b.fams.map(() => 0))
  const [bubbles, setBubbles] = useState<Bubble[]>([])
  const [badge, setBadge] = useState<{ j: number; yes: boolean; id: number } | null>(null)
  const [busy, setBusy] = useState<number | null>(null)
  const ids = useRef(0)
  const streak = useRef({ j: -1, n: 0 })
  const lastAct = useRef(Date.now())
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  const moodTimers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach(clearTimeout); moodTimers.current.forEach(clearTimeout) }, [])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useImmersive(asked.length > 0 && !celebrate)

  const mood = useCallback((j: number, m: Mood | null, ms?: number) => {
    clearTimeout(moodTimers.current[j])
    setMoods(a => a.map((x, k) => (k === j ? m : x)))
    if (ms) moodTimers.current[j] = window.setTimeout(() => setMoods(a => a.map((x, k) => (k === j ? null : x))), ms)
  }, [])
  const say = useCallback((j: number, text: string, delay = 0) => later(() => {
    const id = ++ids.current
    setBubbles(a => [...a.filter(x => x.j !== j), { id, j, text }])
    later(() => setBubbles(a => a.filter(x => x.id !== id)), 1600)
  }, delay), [later])
  const hop = (j: number) => setHops(a => a.map((x, k) => (k === j ? x + 1 : x)))
  /** Any action wakes a dozing owl, who startles. */
  const wake = useCallback(() => {
    lastAct.current = Date.now()
    setDozing(d => {
      if (d !== null) { mood(d, 'gasp', 500); say(d, OWLS[d].wake); sfx.ruffle() }
      return null
    })
  }, [mood, say])

  // Between questions: blinks, glances, and after a long quiet spell one owl dozes off.
  useEffect(() => {
    if (end) return
    const id = window.setInterval(() => {
      if (Math.random() < 0.4) { setBlink(Math.floor(Math.random() * owls)); later(() => setBlink(null), 130) }
      if (Date.now() - lastAct.current > 12000) {
        setDozing(d => {
          if (d !== null) return d
          const j = Math.floor(Math.random() * owls)
          say(j, OWLS[j].doze); sfx.ruffle()
          return j
        })
      }
    }, 500)
    return () => window.clearInterval(id)
  }, [end, owls, later, say])

  const alive = useMemo(() => aliveWorlds(b, asked), [b, asked])
  const left = useMemo(() => new Set(alive.map(i => b.worlds[i].code)).size, [b, alive])
  const { best } = useMemo(() => solver(b), [b])

  function turn(i: number, step: number) {
    if (end) return
    started.current ??= performance.now()
    wake()
    const v = ((dial[i] - 1 + step + 5) % 5) + 1
    sfx.dial(v); buzz(4); setNudge(null)
    setDial(d => d.map((x, k) => (k === i ? v : x)))
    // Every owl glances up at the dial that moved.
    setLook({ x: i - 1, y: -1 }); later(() => setLook(null), 900)
  }
  function ask(j: number) {
    if (end || busy !== null) return
    started.current ??= performance.now()
    wake()
    const prev = asked.find(a => a.code === t && a.owl === j)
    if (prev) {
      mood(j, 'again', 900); say(j, OWLS[j].again); sfx.ruffle(); buzz(20)
      setMsg(`${OWLS[j].name} already answered ${dial.join(' ')}: ${prev.yes ? 'yes' : 'no'}. Asking again won't tell you more.`)
      return
    }
    const yes = answer(b.fams[j], b.truth[j], t)
    streak.current = streak.current.j === j ? { j, n: streak.current.n + 1 } : { j, n: 1 }
    setNudge(null); setBusy(j); mood(j, 'think'); sfx.ponder(); setMsg('')
    // The others turn to watch the owl being asked.
    later(() => {
      setBusy(null); setAsked(a => [...a, { owl: j, code: t, yes }])
      mood(j, yes ? 'yes' : 'no', 1100); hop(j); setBadge({ j, yes, id: ++ids.current })
      sfx.hoot(j, yes); buzz(yes ? 12 : 25)
      say(j, streak.current.n >= 3 ? OWLS[j].pester : line(yes ? OWLS[j].yes : OWLS[j].no))
      react(yes ? 'correct' : 'shrug')
      setMsg(yes ? `${OWLS[j].name} says yes: ${dial.join(' ')} fits ${OWLS[j].name}'s secret rule. Which of its rules could that be?` : `${OWLS[j].name} says no: ${dial.join(' ')} breaks ${OWLS[j].name}'s secret rule. Cross out the rules that would have said yes.`)
      later(() => setBadge(x => (x && x.j === j ? null : x)), 1500)
    }, reduce ? 0 : 520)
  }
  function guess() {
    if (end) return
    started.current ??= performance.now()
    wake()
    markTried('code')
    if (t === b.secret) {
      setEnd(true); setMsg('')
      const stars = starsFor(asked.length, b.par, capped)
      sfx.win(); buzz(30); react(stars === 3 ? 'party' : 'proud')
      later(() => sfx.hootChorus(), 250)
      b.fams.forEach((_, j) => later(() => { mood(j, 'win'); hop(j); if (j % 2 === 0) say(j, OWLS[j].win) }, 150 + j * 110))
      const ms = started.current === null ? 0 : performance.now() - started.current
      const reward = completeOther('code', { correct: 1, attempted: 1, durationMs: ms, score: asked.length, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, par: asked.length <= b.par && !capped })
      setWon({ reward, stars })
      later(() => setCelebrate(true), reduce ? 900 : 2700)
      return
    }
    // A wrong guess: everyone gasps, and the owl that knew puffs up and says so.
    sfx.wrong(); buzz(60); setShake(s => s + 1); setWrongGuess(true); react('oops')
    const j = whoSaysNo(b, t)
    b.fams.forEach((_, k) => k !== j && mood(k, 'gasp', 700))
    mood(j, 'puff', 1200); say(j, OWLS[j].caught, 150); later(() => sfx.hoot(j, false), 150)
    setMsg(`Not ${dial.join(' ')}: ${OWLS[j].name}'s rule says no. Max 2 stars now.`)
  }
  const nextHint = () => {
    if (end || !asked.length) return
    wake(); markTried('code')
    if (hint === 0) {
      setHint(1); react('aha')
      setMsg(left === 1 ? 'Only one code fits every answer, and no owl is wasted. Work it out and try it!' : `${left} codes still fit every answer so far (remember, no owl is wasted). Ask a question that splits them about in half.`)
      return
    }
    const q = best(alive)
    setHint(2); react('encourage')
    if (!q) { setMsg('You can already pin it down. Which code fits every answer?'); return }
    setDial(digits(q.code)); setNudge(q.owl)
    mood(q.owl, 'wave', 1600); say(q.owl, OWLS[q.owl].wave); sfx.hoot(q.owl, true)
    setMsg(`Ask ${OWLS[q.owl].name} about ${digits(q.code).join(' ')}. Whatever the answer, ${q.left === 1 ? 'you’ll know the code' : `you can finish in ${q.left - 1} more`}.`)
  }
  const strike = (key: string) => {
    sfx.tap(); wake()
    setStruck(s => { const x = new Set(s); if (x.has(key)) x.delete(key); else x.add(key); return x })
  }

  // Keyboard: 1 to 6 ask an owl, Enter tries the code.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (/^[1-6]$/.test(e.key) && +e.key <= owls) ask(+e.key - 1)
      else if (e.key === 'Enter') guess()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) {
    const need = withoutEach(b)
    return (
      <Celebrate reward={won.reward} kicker={kicker} headline="Code cracked!"
        sub={asked.length > b.par ? `Par is ${b.par}. Can you match it?` : 'Right on par'}
        onAgain={onNext} againLabel="Next code"
        tiles={<>
          <PopTile label="ASKED" tone="sun">{asked.length}</PopTile>
          <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
          <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>
        </>}>
        <Card className="text-left">
          <h2 className="font-display text-xl font-bold">The code was <span className="tracking-widest">{digits(b.secret).join(' ')}</span></h2>
          <ul className="mt-2 space-y-1">
            {b.fams.map((f, j) => (
              <li key={j} className="flex items-center gap-2 font-semibold text-body">
                <i className="inline-block size-3 shrink-0 rounded-full" style={{ background: OWLS[j].col }} />
                <span><b className="text-ink">{OWLS[j].name}:</b> {FAMILIES[f].rules[b.truth[j]]} <span className="text-muted">(without {OWLS[j].name}, {need[j]} codes fit)</span></span>
              </li>
            ))}
          </ul>
          <p className="mt-3 font-semibold leading-relaxed text-body">Every owl was needed: leave one out and more codes fit. And each yes or no can at best cut the codes in half. {b.codes} codes were possible at the start, so even perfect questions need at least log₂ {b.codes} {Number.isInteger(Math.log2(b.codes)) ? '=' : '≈'} {+Math.log2(b.codes).toFixed(1)} answers. Par is {b.par}: the fewest questions that find the code whatever the owls say.</p>
        </Card>
      </Celebrate>
    )
  }

  const rows = [...new Set(asked.map(a => a.code))]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Code" sub="Find the secret code. Each owl hides one rule and answers only yes or no about the code on the dials." />
      {picker}
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Asked <b className={`num font-display text-lg ${asked.length > b.par ? 'text-coral' : 'text-ink'}`}>{asked.length}</b></span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
        <span className="text-sm font-extrabold text-muted">Codes left <b className="num font-display text-lg text-ink">{hint >= 1 || end ? left : '?'}</b></span>
        <button type="button" aria-label="Restart this code" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <motion.div key={shake} animate={shake && !reduce ? { x: [0, -7, 7, -5, 5, 0] } : undefined} transition={{ duration: 0.4 }}
        className="mt-3 flex justify-center gap-3 rounded-3xl bg-card p-3 shadow-[0_6px_0_var(--color-side)]">
        {dial.map((d, i) => (
          <div key={i} className="flex max-w-24 flex-1 flex-col items-center gap-1">
            <span className="font-display text-lg font-bold" style={{ color: DIAL_TONE[i][1] }}>{DIALS[i]}</span>
            <button type="button" aria-label={`${DIALS[i]} is ${d}. Tap to turn it up.`} disabled={end} onClick={() => turn(i, 1)}
              className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-2xl font-display text-5xl font-bold text-deep"
              style={{ background: DIAL_TONE[i][0], boxShadow: `0 5px 0 ${DIAL_TONE[i][1]}` }}>
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span key={d} initial={reduce ? false : { y: '70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={reduce ? undefined : { y: '-70%', opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 30 }}>{d}</motion.span>
              </AnimatePresence>
            </button>
            <div className="flex w-full gap-1.5">
              <button type="button" aria-label={`${DIALS[i]} down`} disabled={end} onClick={() => turn(i, -1)} className="min-h-10 flex-1 rounded-xl bg-soft font-display text-xl font-bold">−</button>
              <button type="button" aria-label={`${DIALS[i]} up`} disabled={end} onClick={() => turn(i, 1)} className="min-h-10 flex-1 rounded-xl bg-soft font-display text-xl font-bold">+</button>
            </div>
          </div>
        ))}
      </motion.div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (end ? 'Cracked it!' : asked.length === 0 ? 'Set the dials, then ask an owl. It nods for yes (your code fits its secret rule) or shakes its head for no.' : 'Ask more owls, or try the code when you know it.')}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-2.5 gap-y-5">
        {b.fams.map((f, j) => {
          const F = FAMILIES[f], again = asked.find(a => a.code === t && a.owl === j), md: Mood = moods[j] ?? (dozing === j ? 'doze' : 'idle')
          // Owls watch the dials when they turn, and the owl being asked when someone else is.
          const eye = busy !== null && busy !== j ? { x: busy > j ? 1 : -1, y: (busy >> 1) - (j >> 1) } : look
          return (
            <div key={j} className="relative flex flex-col gap-1.5 rounded-3xl bg-card p-2.5 pt-1 shadow-[0_5px_0_var(--color-side)]" style={nudge === j ? { boxShadow: '0 0 0 3px #ffc83d, 0 5px 0 var(--color-side)' } : undefined}>
              <AnimatePresence>
                {bubbles.filter(x => x.j === j).map(x => (
                  <motion.span key={x.id} initial={{ opacity: 0, scale: 0.6, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                    className="absolute -top-4 left-14 z-20 max-w-[9.5rem] rounded-xl bg-soft px-2 py-1 font-display text-[13px] font-semibold leading-tight text-ink shadow-[0_3px_0_var(--color-side)]">
                    <span className="sr-only">{OWLS[j].name}: </span>{x.text}
                  </motion.span>
                ))}
                {badge?.j === j && (
                  <motion.span key={badge.id} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16 }}
                    className="absolute -top-2 right-2 z-10 rounded-full px-2.5 py-0.5 font-display text-sm font-bold" style={{ background: badge.yes ? GRN_BG : RED_BG, color: badge.yes ? GRN : RED }}>
                    {badge.yes ? 'Yes ✓' : 'No ✗'}
                  </motion.span>
                )}
              </AnimatePresence>
              <div className="flex items-end gap-1.5">
                <motion.div key={hops[j]} initial={reduce || !hops[j] ? false : { y: -6, scale: 1.06 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 12 }} className="shrink-0">
                  <Owl j={j} mood={md} blink={blink === j} eye={eye} reduce={reduce} />
                </motion.div>
                <div className="min-w-0 pb-1">
                  <div className="font-display font-bold leading-tight">{OWLS[j].name}</div>
                  <div className="text-[12.5px] font-semibold leading-tight text-muted">{F.topic}</div>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {F.rules.map((rule, k) => {
                  const key = `${j}:${k}`, x = struck.has(key)
                  return <button key={k} type="button" aria-pressed={x} aria-label={`${rule}${x ? ', crossed out' : ''}`} onClick={() => strike(key)}
                    className={`min-h-7 rounded-full bg-soft px-2 font-display text-[12.5px] font-semibold transition-opacity ${x ? 'line-through opacity-40' : ''}`}>{rule}</button>
                })}
              </div>
              <Btn tone={nudge === j ? 'sun' : again ? 'white' : 'violet'} depth={4} className="mt-auto min-h-10 px-2 text-[15px]" disabled={end || busy !== null} onClick={() => ask(j)}>
                {again ? (again.yes ? 'Said yes ✓' : 'Said no ✗') : <>Ask about <span className="num tracking-wider">{dial.join('')}</span></>}
              </Btn>
            </div>
          )
        })}
      </div>

      <AnimatePresence>
        {!end && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="mint" className="col-span-2" onClick={guess}>Try {dial.join(' ')}</Btn>
          <Btn tone="white" depth={5} className="col-span-2 px-3 text-base leading-tight" disabled={!asked.length || hint >= 2} onClick={nextHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{!asked.length ? 'Hints after 1 question' : hint === 0 ? 'Hint' : 'Hint 2 (max 2 stars)'}
          </Btn>
        </motion.div>}
      </AnimatePresence>

      <h3 className="mt-5 mb-1.5 font-display text-muted">Your questions</h3>
      <div className="overflow-x-auto rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
        {!rows.length ? <p className="p-1 text-sm font-semibold text-muted">Each answer lands here, one row per code you asked about. Tap a row to put that code back on the dials.</p> : (
          <table className="w-full text-center font-display">
            <thead><tr><th className="text-left text-sm text-muted">Code</th>{b.fams.map((_, j) => <th key={j} className="text-sm text-muted">{OWLS[j].name}</th>)}</tr></thead>
            <tbody>{rows.map(code => (
              <tr key={code} className="border-t border-line">
                <td className="cursor-pointer py-1 text-left tracking-widest" onClick={() => { if (!end) { sfx.tap(); setDial(digits(code)) } }}>{digits(code).join('')}</td>
                {b.fams.map((_, j) => { const a = asked.find(x => x.code === code && x.owl === j); return <td key={j} style={{ color: a ? (a.yes ? GRN : RED) : undefined }}>{a ? (a.yes ? '✓' : '✗') : ''}</td> })}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <Strategy mode="code">
        <p className="mt-2 font-semibold leading-relaxed text-body">Each owl's rules split all the codes into groups, and only one group is real. A yes or no can at best cut what's left in half, so ask questions whose answer you can't predict: a question you already know the answer to is wasted.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">No owl is wasted. If the other owls' rules would already pin the code down without one of them, that rule can't be right. Cross out rules as answers come in, and the code falls out of what's left.</p>
      </Strategy>
    </div>
  )
}

/**
 * An owl: body, wings, feet, and a head with ear tufts whose eyes follow `eye`
 * and whose face follows the mood. Nods for yes, shakes for no, leans in to
 * think, rolls its eyes when asked twice, droops when dozing, puffs up when it
 * catches a wrong guess, waves when the hint picks it, and flaps when it wins.
 */
function Owl({ j, mood, blink, eye, reduce }: { j: number; mood: Mood; blink: boolean; eye: { x: number; y: number } | null; reduce: boolean }) {
  const O = OWLS[j], ink = { fill: 'none', stroke: INK, strokeWidth: 1.6, strokeLinecap: 'round' } as const
  const happy = mood === 'yes' || mood === 'win'
  const lids = mood === 'doze' ? 0.8 : mood === 'think' ? 0.4 : mood === 'no' || mood === 'puff' ? 0.3 : 0
  const wide = mood === 'gasp' || mood === 'wave'
  const px = mood === 'again' ? 0 : (eye?.x ?? 0) * 1.6, py = mood === 'again' ? -2.4 : mood === 'think' ? 1 : (eye?.y ?? 0) * 1.2
  const head = reduce ? {} : mood === 'think' ? { rotate: -10, y: 2 } : mood === 'yes' ? { y: [0, 4, -1, 4, 0], rotate: 0 } : mood === 'no' ? { rotate: [0, -16, 14, -10, 5, 0], y: 0 } : mood === 'again' ? { rotate: [0, 8, 8, 0], y: 0 } : mood === 'doze' ? { rotate: 10, y: [2, 3, 2] } : mood === 'gasp' ? { y: -2, rotate: 0 } : mood === 'wave' ? { rotate: [0, 6, -4, 0], y: 0 } : { rotate: 0, y: 0 }
  const headT = mood === 'doze' ? { duration: 2.4, repeat: Infinity } : mood === 'think' ? { duration: 0.25 } : { duration: 0.6 }
  const wingL = reduce ? {} : mood === 'win' ? { rotate: [0, 40, 0, 40, 0] } : mood === 'yes' ? { rotate: [0, 30, 0] } : mood === 'gasp' ? { rotate: 25 } : { rotate: 0 }
  const wingR = reduce ? {} : mood === 'win' ? { rotate: [0, -40, 0, -40, 0] } : mood === 'yes' ? { rotate: [0, -30, 0] } : mood === 'wave' ? { rotate: [0, -70, -50, -70, -50, 0] } : mood === 'gasp' ? { rotate: -25 } : { rotate: 0 }
  const body = reduce ? {} : mood === 'puff' ? { scale: [1, 1.14, 1.1] } : mood === 'win' ? { y: [0, -8, 0, -8, 0] } : mood === 'doze' ? { scale: [1, 1.03, 1] } : { scale: 1, y: 0 }
  const bodyT = mood === 'doze' ? { duration: 2.4, repeat: Infinity } : mood === 'win' ? { duration: 1, delay: j * 0.08 } : { duration: 0.35 }
  return (
    <motion.svg viewBox="-30 -36 60 64" className="block h-[68px] w-[64px] overflow-visible" aria-hidden animate={body} transition={bodyT} style={{ transformOrigin: '50% 90%' }}>
      {/* Feet */}
      <path d="M-8 24 l-2 3 M-8 24 v3.4 M-8 24 l2 3 M8 24 l-2 3 M8 24 v3.4 M8 24 l2 3" stroke="#ff9f43" strokeWidth={1.6} strokeLinecap="round" />
      {/* Wings: separate so they can flap and wave, pivoting at the shoulder */}
      <motion.g animate={wingL} transition={{ duration: mood === 'win' ? 0.9 : 0.5 }} style={{ originX: '90%', originY: '10%', transformBox: 'fill-box' }}>
        <path d="M-15 0 Q-24 10 -16 22 Q-11 14 -12 2 Z" fill={O.side} />
      </motion.g>
      <motion.g animate={wingR} transition={{ duration: mood === 'wave' ? 1.3 : mood === 'win' ? 0.9 : 0.5 }} style={{ originX: '10%', originY: '10%', transformBox: 'fill-box' }}>
        <path d="M15 0 Q24 10 16 22 Q11 14 12 2 Z" fill={O.side} />
      </motion.g>
      {/* Body and belly */}
      <ellipse cy={12} rx={15} ry={14} fill={O.col} />
      <ellipse cy={15} rx={9} ry={9} fill="#fff" opacity={0.4} />
      <path d="M-4 12 q2 2 4 0 q2 2 4 0 M-6 17 q2 2 4 0 q2 2 4 0 q2 2 4 0" fill="none" stroke={O.side} strokeWidth={0.9} opacity={0.6} />
      {/* Head */}
      <motion.g animate={head} transition={headT} style={{ originX: '50%', originY: '95%', transformBox: 'fill-box' }}>
        <path d="M-15 -14 L-12 -29 L-5 -19Z M15 -14 L12 -29 L5 -19Z" fill={O.side} />
        {O.extra === 'tuft' && <path d="M-2 -23 q2 -7 5 -4 q-2 0 -3 4z" fill={O.side} />}
        <ellipse cy={-12} rx={17} ry={14} fill={O.col} />
        {O.extra === 'nightcap' && <g><path d="M-14 -19 Q0 -32 14 -19 Z" fill="#6d53d6" /><path d="M10 -24 Q22 -26 20 -12" fill="none" stroke="#6d53d6" strokeWidth={3} strokeLinecap="round" /><circle cx={20} cy={-11} r={2.4} fill="#fff" /></g>}
        {O.extra === 'flower' && <g transform="translate(-12 -22)">{[0, 72, 144, 216, 288].map(a => <ellipse key={a} rx={1.6} ry={2.8} cy={-2.2} fill="#fff" transform={`rotate(${a})`} />)}<circle r={1.6} fill="#ffc83d" /></g>}
        {/* Eye discs, eyes, lids */}
        {[-7, 7].map(ex => (
          <g key={ex}>
            <circle cx={ex} cy={-12} r={7} fill="#fff" />
            {happy ? <path d={`M${ex - 4} -11 Q${ex} -16 ${ex + 4} -11`} {...ink} />
              : <>
                <circle cx={ex + px} cy={-12 + py} r={wide ? 2.6 : 3.4} fill={INK} style={{ transition: 'cx .18s, cy .18s' }} />
                <circle cx={ex + px + 1.1} cy={-13.2 + py} r={1} fill="#fff" />
                {(lids > 0 || blink) && <rect x={ex - 7.5} y={-19.5} width={15} height={blink ? 15 : 15 * lids} fill={O.col} />}
              </>}
          </g>
        ))}
        {O.extra === 'glasses' && <g fill="none" stroke={INK} strokeWidth={0.9}><circle cx={-7} cy={-12} r={7.6} /><circle cx={7} cy={-12} r={7.6} /></g>}
        {(O.extra === 'brows' || mood === 'no' || mood === 'puff') && !happy && <g {...ink} strokeWidth={2}><path d={mood === 'no' || mood === 'puff' || O.extra === 'brows' ? 'M-13 -21 L-3 -18' : 'M-12 -20 L-3 -20'} /><path d={mood === 'no' || mood === 'puff' || O.extra === 'brows' ? 'M13 -21 L3 -18' : 'M12 -20 L3 -20'} /></g>}
        {(O.extra === 'blush' || happy) && <><ellipse cx={-12} cy={-4} rx={2.6} ry={1.4} fill="#ff8fb8" opacity={0.75} /><ellipse cx={12} cy={-4} rx={2.6} ry={1.4} fill="#ff8fb8" opacity={0.75} /></>}
        {/* Beak: opens to hoot */}
        <path d={mood === 'yes' || mood === 'win' || mood === 'gasp' || mood === 'wave' ? 'M-3 -5 L3 -5 L0 1Z M-2.4 -3 L2.4 -3' : 'M-3 -5 L3 -5 L0 0Z'} fill="#ff9f43" stroke="#d9761a" strokeWidth={0.5} strokeLinejoin="round" />
      </motion.g>
      {/* Extras around the owl */}
      {mood === 'think' && !reduce && [0, 1, 2].map(k => <motion.circle key={k} cx={-18 + k * 4} cy={-30 - k * 3} r={1.2 + k * 0.4} fill="var(--color-muted)" animate={{ opacity: [0.2, 1, 0.2] }} transition={{ duration: 0.6, repeat: Infinity, delay: k * 0.15 }} />)}
      {mood === 'doze' && !reduce && <motion.text x={14} y={-28} fontSize={8} fontWeight={700} fill="var(--color-muted)" className="font-display" animate={{ y: [-26, -36], opacity: [0, 1, 0] }} transition={{ duration: 2, repeat: Infinity }}>z</motion.text>}
      {mood === 'again' && <text x={-25} y={-26} fontSize={9} fontWeight={700} fill={INK} className="font-display">…</text>}
      {mood === 'gasp' && <text x={17} y={-24} fontSize={10} fontWeight={800} fill={RED} className="font-display">!</text>}
      {(mood === 'yes' || mood === 'win') && !reduce && <motion.path d="M19 -26 l1 2.2 2.2 1 -2.2 1 -1 2.2 -1 -2.2 -2.2 -1 2.2 -1z" fill="#ffc83d" animate={{ scale: [0.4, 1.3, 0.4], opacity: [0, 1, 0] }} transition={{ duration: 0.8, repeat: mood === 'win' ? Infinity : 0 }} />}
    </motion.svg>
  )
}
