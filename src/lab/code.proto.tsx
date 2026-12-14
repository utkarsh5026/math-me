import { useEffect, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Code: prototype (design stage only, see `.claude/commands/prototype-mode.md`).
 *
 * A secret 3-digit code uses the digits 1 to 5 (125 codes). Each card has a known topic
 * ("▲ compared with 3") and a few possible rules ("▲ < 3", "▲ = 3", "▲ > 3"); exactly one
 * is its real rule, which stays hidden. Set the dials to a test code and ask a card: it says
 * only yes (your code fits its rule) or no. Together the real rules allow exactly one code,
 * and no card is wasted. Find the code in as few questions as par.
 *
 * The ideas to discover: a yes-or-no answer can at best halve what's still possible, so a good
 * question splits the codes in half (binary search, log₂); and "no card is wasted" rules out
 * any rule that the other cards already imply.
 *
 * Two looks, both phone-first:
 * - Owls: each card is an owl who leans in to think, then nods (yes) or shakes its head (no).
 * - Vault: the same game as a safe, with round dials and a lamp per card that glows green or red.
 *
 * Fake, self-contained logic below (no new src/lib module, no storage writes). When the mode is
 * built it moves to `src/lib/code.ts`. Par is exact: the fewest questions that find the code
 * whatever the cards answer (a minimax search over every way the cards' rules could be set).
 */

type Level = 'Easy' | 'Medium' | 'Hard'
type Look = 'owls' | 'vault'
type Family = { topic: string; rules: string[]; of: (c: number[]) => number }
type World = { rules: number[]; code: number }
type Board = { fams: number[]; secret: number; truth: number[]; worlds: World[]; par: number; codes: number }

// ---- Throwaway logic ----
const CODES: number[][] = []
for (let a = 1; a <= 5; a++) for (let b = 1; b <= 5; b++) for (let c = 1; c <= 5; c++) CODES.push([a, b, c])
const D = ['▲', '■', '●']
const ev = (x: number) => x % 2 === 0
const cmp = (x: number, y: number) => (x < y ? 0 : x === y ? 1 : 2)
const sum = (c: number[]) => c[0] + c[1] + c[2]
const FAMILIES: Family[] = [
  ...[0, 1, 2].map(i => ({ topic: `${D[i]} compared with 3`, rules: [`${D[i]} < 3`, `${D[i]} = 3`, `${D[i]} > 3`], of: (c: number[]) => cmp(c[i], 3) })),
  ...[[0, 1], [1, 2], [0, 2]].map(([i, j]) => ({ topic: `${D[i]} compared with ${D[j]}`, rules: [`${D[i]} < ${D[j]}`, `${D[i]} = ${D[j]}`, `${D[i]} > ${D[j]}`], of: (c: number[]) => cmp(c[i], c[j]) })),
  ...[0, 1, 2].map(i => ({ topic: `${D[i]} even or odd`, rules: [`${D[i]} is even`, `${D[i]} is odd`], of: (c: number[]) => (ev(c[i]) ? 0 : 1) })),
  { topic: 'How many even digits', rules: ['No even digits', 'One even digit', 'Two even digits', 'Three even digits'], of: c => c.filter(ev).length },
  { topic: 'The sum compared with 9', rules: ['Sum < 9', 'Sum = 9', 'Sum > 9'], of: c => cmp(sum(c), 9) },
  { topic: 'The sum even or odd', rules: ['Sum is even', 'Sum is odd'], of: c => (ev(sum(c)) ? 0 : 1) },
  { topic: 'Repeated digits', rules: ['All different', 'Exactly two match', 'All three match'], of: c => { const s = new Set(c).size; return s === 3 ? 0 : s === 2 ? 1 : 2 } },
  { topic: 'How many 1s', rules: ['No 1s', 'One 1', 'Two or more 1s'], of: c => Math.min(2, c.filter(x => x === 1).length) },
  { topic: 'Where the biggest digit is', rules: [`${D[0]} is biggest`, `${D[1]} is biggest`, `${D[2]} is biggest`, 'Biggest is shared'], of: c => { const m = Math.max(...c); const w = [0, 1, 2].filter(i => c[i] === m); return w.length > 1 ? 3 : w[0] } },
]
const answer = (f: number, rule: number, t: number) => FAMILIES[f].of(CODES[t]) === rule
const allowed = (fams: number[], rules: number[], skip = -1) => CODES.map((_, t) => t).filter(t => fams.every((f, j) => j === skip || answer(f, rules[j], t)))

/** Every way the rules could be set so the cards allow exactly one code and no card is wasted. */
function worldsOf(fams: number[]): World[] {
  const out: World[] = [], pick: number[] = []
  const rec = (i: number) => {
    if (i === fams.length) {
      const ok = allowed(fams, pick)
      if (ok.length !== 1) return
      if (fams.some((_, j) => allowed(fams, pick, j).length === 1)) return
      out.push({ rules: [...pick], code: ok[0] })
      return
    }
    for (let r = 0; r < FAMILIES[fams[i]].rules.length; r++) { pick[i] = r; rec(i + 1) }
  }
  rec(0)
  return out
}
/** can(s, d): can the worlds `s` always be narrowed to one code within d questions? (memoised minimax) */
function solver(fams: number[], ws: World[]) {
  const memo = new Map<string, boolean>()
  const can = (s: number[], d: number): boolean => {
    if (s.every(i => ws[i].code === ws[s[0]].code)) return true
    if (d === 0) return false
    const key = `${s.join(',')}|${d}`
    const hit = memo.get(key); if (hit !== undefined) return hit
    const seen = new Set<string>()
    let ok = false
    for (let j = 0; j < fams.length && !ok; j++) for (let t = 0; t < 125 && !ok; t++) {
      const a = s.filter(i => answer(fams[j], ws[i].rules[j], t)), b = s.filter(i => !answer(fams[j], ws[i].rules[j], t))
      if (!a.length || !b.length || seen.has(a.join(','))) continue
      seen.add(a.join(','))
      ok = can(a, d - 1) && can(b, d - 1)
    }
    memo.set(key, ok)
    return ok
  }
  const best = (s: number[]) => {
    for (let d = 1; d <= 9; d++) for (let j = 0; j < fams.length; j++) for (let t = 0; t < 125; t++) {
      const a = s.filter(i => answer(fams[j], ws[i].rules[j], t)), b = s.filter(i => !answer(fams[j], ws[i].rules[j], t))
      if (a.length && b.length && can(a, d - 1) && can(b, d - 1)) return { card: j, code: t, left: d }
    }
    return null
  }
  return { can, best }
}
const RULES: Record<Level, { cards: number; par: [number, number]; codes: number }> = { Easy: { cards: 4, par: [2, 3], codes: 4 }, Medium: { cards: 5, par: [3, 4], codes: 6 }, Hard: { cards: 6, par: [4, 6], codes: 8 } }
function generate(level: Level): Board {
  const R = RULES[level]
  for (;;) {
    const fams = FAMILIES.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, R.cards).sort((x, y) => x - y)
    const secret = Math.floor(Math.random() * 125)
    const truth = fams.map(f => FAMILIES[f].of(CODES[secret]))
    if (allowed(fams, truth).length !== 1 || fams.some((_, j) => allowed(fams, truth, j).length === 1)) continue
    const worlds = worldsOf(fams), codes = new Set(worlds.map(w => w.code)).size
    if (codes < R.codes) continue
    const { can } = solver(fams, worlds), all = worlds.map((_, i) => i)
    let par = 0
    while (par <= R.par[1] && !can(all, par)) par++
    if (par < R.par[0] || par > R.par[1]) continue
    return { fams, secret, truth, worlds, par, codes }
  }
}
const starsFor = (asked: number, par: number, capped: boolean) => Math.min(capped ? 2 : 3, asked <= par ? 3 : asked <= par + 2 ? 2 : 1)

// ---- Proposed new sounds, played locally until the mode is built (then they move into sfx) ----
let ctx: AudioContext | null = null
function tone(f: number, start: number, dur: number, type: OscillatorType, vol = 0.1, to?: number) {
  try {
    if (!getData().sound) return
    ctx ??= new AudioContext()
    const c = ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
    o.type = type; o.frequency.setValueAtTime(f, t)
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
  } catch { /* no audio */ }
}
const codeSfx = {
  /** A dial clicks round: a tiny tick, a little higher for bigger digits. */
  click(d: number) { tone(1200 + d * 60, 0, 0.025, 'square', 0.03) },
  /** The card thinks: two soft blips. */
  think() { tone(600, 0, 0.05, 'sine', 0.05); tone(700, 0.08, 0.05, 'sine', 0.05) },
  /** Yes: a rising two-note "hoo-hoo" (owls) or a chime (vault). */
  yes(owl: boolean) { if (owl) { tone(500, 0, 0.12, 'sine', 0.12, 560); tone(560, 0.15, 0.16, 'sine', 0.12, 620) } else { tone(784, 0, 0.08, 'triangle', 0.1); tone(1046, 0.08, 0.12, 'triangle', 0.1) } },
  /** No: the same, falling. */
  no(owl: boolean) { if (owl) { tone(470, 0, 0.12, 'sine', 0.12, 430); tone(420, 0.15, 0.18, 'sine', 0.12, 340) } else { tone(392, 0, 0.09, 'square', 0.04); tone(294, 0.09, 0.14, 'square', 0.04) } },
}

const OWLS: [string, string, string][] = [['Olive', '#a58bff', '#6d53d6'], ['Hugo', '#6fd3ff', '#2a9fd6'], ['Wren', '#22c493', '#138a66'], ['Juno', '#ff9f43', '#d9761a'], ['Pip', '#ff7ac6', '#d14b97'], ['Sage', '#b4e05a', '#7ea82a']]
const DIAL = [['#ff8a8a', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#ffc83d', '#d99a00']]
const GRN = 'light-dark(#138a66,#5fe0b0)', GRN_BG = 'light-dark(#dcf8ee,#123d33)', RED = 'light-dark(#d64545,#ff8a8a)', RED_BG = 'light-dark(#ffe3e3,#4a1f33)'
const LETTER = 'ABCDEF'
const LOOKS: { v: Look; label: string }[] = [{ v: 'owls', label: 'Owls' }, { v: 'vault', label: 'Vault' }]
const intro = (look: Look) => look === 'owls'
  ? 'Set the dials, then ask an owl. It only says yes or no: does your code fit its secret rule?'
  : 'Set the dials, then press a lamp. It glows green if your code fits its secret rule, red if not.'
type Asked = { t: number; j: number; yes: boolean }
type Reply = { j: number; yes: boolean; id: number } | null

export default function CodeProto() {
  const reduce = !!useReducedMotion()
  const [look, setLook] = useState<Look>('owls')
  const [level, setLevel] = useState<Level>('Easy')
  const [b, setB] = useState<Board>(() => generate('Easy'))
  const [dial, setDial] = useState([1, 2, 3])
  const [asked, setAsked] = useState<Asked[]>([])
  const [struck, setStruck] = useState<Set<string>>(new Set())
  const [thinking, setThinking] = useState<number | null>(null)
  const [reply, setReply] = useState<Reply>(null)
  const [hint, setHint] = useState(0)
  const [nudge, setNudge] = useState<number | null>(null)
  const [capped, setCapped] = useState(false)
  const [won, setWon] = useState<number | null>(null)
  const [shake, setShake] = useState(0)
  const [blink, setBlink] = useState<number | null>(null)
  const [say, setSay] = useState(intro('owls'))
  const [pi, react] = usePi('focus')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => {
    const id = window.setInterval(() => { setBlink(Math.floor(Math.random() * 6)); window.setTimeout(() => setBlink(null), 140) }, 900)
    return () => clearInterval(id)
  }, [])

  const { best } = useMemo(() => solver(b.fams, b.worlds), [b])
  const t = (dial[0] - 1) * 25 + (dial[1] - 1) * 5 + (dial[2] - 1)
  const alive = useMemo(() => b.worlds.map((_, i) => i).filter(i => asked.every(a => answer(b.fams[a.j], b.worlds[i].rules[a.j], a.t) === a.yes)), [b, asked])
  const left = new Set(alive.map(i => b.worlds[i].code)).size
  const name = (j: number) => (look === 'owls' ? OWLS[j][0] : `Lamp ${LETTER[j]}`)
  const done = won !== null

  function fresh(l: Level = level) {
    timers.current.forEach(clearTimeout); timers.current = []
    setLevel(l); setB(generate(l)); setDial([1, 2, 3]); setAsked([]); setStruck(new Set()); setThinking(null); setReply(null)
    setHint(0); setNudge(null); setCapped(false); setWon(null); setSay(intro(look))
  }
  function turn(i: number, step: number) {
    if (done) return
    const v = ((dial[i] - 1 + step + 5) % 5) + 1
    codeSfx.click(v); buzz(5); setNudge(null)
    setDial(d => d.map((x, k) => (k === i ? v : x)))
  }
  function ask(j: number) {
    if (done || thinking !== null) return
    const prev = asked.find(a => a.t === t && a.j === j)
    if (prev) { setSay(`${name(j)} already answered ${dial.join('')}: ${prev.yes ? 'yes' : 'no'}. Asking again won't tell you more.`); return }
    const yes = answer(b.fams[j], b.truth[j], t)
    setNudge(null); setThinking(j); codeSfx.think()
    later(() => {
      setThinking(null); setAsked(a => [...a, { t, j, yes }]); setReply({ j, yes, id: Date.now() })
      if (yes) codeSfx.yes(look === 'owls'); else codeSfx.no(look === 'owls')
      buzz(yes ? 12 : 25); react(yes ? 'correct' : 'shrug')
      setSay(yes ? `${name(j)} says yes: ${dial.join(' ')} fits its rule. Which of its rules still could?` : `${name(j)} says no: ${dial.join(' ')} breaks its rule. Cross out the rules that would have said yes.`)
      later(() => setReply(null), 1400)
    }, reduce ? 0 : 420)
  }
  function tryCode() {
    if (done) return
    if (t === b.secret) {
      setWon(starsFor(asked.length, b.par, capped)); sfx.win(); buzz(30); react('party')
      setSay('Cracked it!')
      return
    }
    sfx.wrong(); buzz(60); setShake(s => s + 1); setCapped(true)
    const why = b.fams.findIndex((f, j) => !answer(f, b.truth[j], t))
    setSay(`Not ${dial.join('')}. ${name(why)} would say no to it. Max 2 stars now.`)
  }
  function nextHint() {
    if (done) return
    if (!asked.length) { setSay('Ask a card something first. Hints open after your first question.'); return }
    if (hint === 0) { setHint(1); react('aha'); setSay(left === 1 ? 'Only one code fits every answer, and no card is wasted. Work it out and try it!' : `${left} codes still fit every answer so far, as long as no card is wasted. Pick a question that splits them about in half.`); return }
    const q = best(alive)
    if (!q) { setSay('You can already pin it down. Which code fits every card?'); return }
    setHint(2); setCapped(true); setDial([...CODES[q.code]]); setNudge(q.card)
    setSay(`Ask ${name(q.card)} about ${CODES[q.code].join(' ')}. Whatever it says, ${q.left === 1 ? 'you’ll know the code' : `you can finish in ${q.left - 1} more`}. Max 2 stars now.`)
  }
  const rows = [...new Set(asked.map(a => a.t))]
  const need = b.fams.map((_, j) => allowed(b.fams, b.truth, j).length)

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Code (prototype)" sub="Find the secret code. Each card knows one hidden rule and answers only yes or no." back="/lab" />
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={v => { setLook(v); setSay(intro(v)) }} options={LOOKS} />
        <Segmented value={level} onChange={v => fresh(v)} options={(['Easy', 'Medium', 'Hard'] as Level[]).map(v => ({ v, label: v }))} />
      </div>
      <p className="mb-2 text-sm font-semibold text-muted">{RULES[level].cards} cards · par {RULES[level].par[0]}–{RULES[level].par[1]} questions</p>
      <div className="grid grid-cols-3 gap-2 text-center">
        <Card className="!py-2"><div className={`num font-display text-2xl font-bold ${asked.length > b.par ? 'text-coral' : ''}`}>{asked.length}</div><div className="text-xs text-muted">questions</div></Card>
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{b.par}</div><div className="text-xs text-muted">par</div></Card>
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{hint || done ? left : '?'}</div><div className="text-xs text-muted">codes left</div></Card>
      </div>
      <div className="my-3 flex items-center gap-3">
        <Mascot {...pi} size={64} />
        <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold" aria-live="polite">{say}</p>
      </div>

      <motion.div key={shake} animate={shake && !reduce ? { x: [0, -6, 6, -6, 6, 0] } : undefined} transition={{ duration: 0.4 }}
        className="flex justify-center gap-3 rounded-3xl p-3 shadow-[0_6px_0_var(--color-side)]"
        style={{ background: look === 'vault' ? 'linear-gradient(light-dark(#e9e6f2,#2b2650), light-dark(#c9c3dc,#16122e))' : 'var(--color-card)' }}>
        {dial.map((d, i) => (
          <div key={i} className="flex max-w-24 flex-1 flex-col items-center gap-1">
            <span className="font-display font-bold" style={{ color: DIAL[i][1] }}>{D[i]}</span>
            <button type="button" aria-label={`${D[i]} is ${d}, tap to turn`} onClick={() => turn(i, 1)}
              className={`relative grid w-full place-items-center overflow-hidden font-display text-5xl font-bold text-deep ${look === 'vault' ? 'aspect-square rounded-full' : 'aspect-[1/1.05] rounded-2xl'}`}
              style={{ background: DIAL[i][0], boxShadow: `0 5px 0 ${DIAL[i][1]}` }}>
              <motion.span key={d} initial={reduce ? false : { y: '60%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 30 }}>{d}</motion.span>
              {look === 'vault' && <span className="absolute inset-1.5 rounded-full border-2 border-dashed border-deep/25" />}
            </button>
            <div className="flex w-full gap-1.5">
              <button type="button" aria-label={`${D[i]} down`} onClick={() => turn(i, -1)} className="min-h-9 flex-1 rounded-xl bg-soft font-display text-lg font-bold">−</button>
              <button type="button" aria-label={`${D[i]} up`} onClick={() => turn(i, 1)} className="min-h-9 flex-1 rounded-xl bg-soft font-display text-lg font-bold">+</button>
            </div>
          </div>
        ))}
      </motion.div>

      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {b.fams.map((f, j) => {
          const F = FAMILIES[f], again = asked.find(a => a.t === t && a.j === j), r = reply?.j === j ? reply : null
          return (
            <div key={j} className="relative flex flex-col gap-1.5 rounded-3xl bg-card p-2.5 shadow-[0_5px_0_var(--color-side)]">
              {r && <motion.span key={r.id} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
                className="absolute -top-2.5 right-2 z-10 rounded-full px-2.5 py-0.5 font-display text-sm font-bold" style={{ background: r.yes ? GRN_BG : RED_BG, color: r.yes ? GRN : RED }}>{look === 'owls' ? (r.yes ? 'Yes! ✓' : 'Nope ✗') : r.yes ? '✓' : '✗'}</motion.span>}
              <div className="flex items-center gap-2">
                {look === 'owls'
                  ? <Owl j={j} think={thinking === j} reply={r} blink={blink === j} cheer={done} reduce={reduce} />
                  : <Lamp j={j} think={thinking === j} on={done ? true : r ? r.yes : null} />}
                <div><div className="font-display font-bold leading-tight">{name(j)}</div><div className="text-[12.5px] leading-tight text-muted">{F.topic}</div></div>
              </div>
              <div className="flex flex-wrap gap-1">
                {F.rules.map((rule, k) => {
                  const key = `${j}:${k}`, x = struck.has(key), real = done && b.truth[j] === k
                  return <button key={k} type="button" aria-pressed={x} onClick={() => { sfx.tap(); setStruck(s => { const n = new Set(s); if (x) n.delete(key); else n.add(key); return n }) }}
                    className={`min-h-6 rounded-full px-2 font-display text-[12.5px] font-semibold ${x && !real ? 'line-through opacity-40' : ''}`}
                    style={real ? { background: GRN_BG, color: GRN, boxShadow: `0 0 0 2px ${GRN}` } : { background: 'var(--color-soft)' }}>{rule}</button>
                })}
              </div>
              <Btn tone={nudge === j ? 'sun' : 'violet'} depth={4} className="min-h-10 text-[15px]" disabled={done} onClick={() => ask(j)}>
                {again ? (again.yes ? 'Said yes ✓' : 'Said no ✗') : `Ask about ${dial.join('')}`}
              </Btn>
            </div>
          )
        })}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <Btn tone="mint" className="col-span-2" disabled={done} onClick={tryCode}>Try this code</Btn>
        <Btn tone="sun" depth={5} disabled={done} onClick={nextHint}>Hint</Btn>
        <Btn tone="white" depth={5} onClick={() => fresh()}>New code</Btn>
      </div>

      {done && (
        <Card className="mt-4">
          <h2 className="font-display text-2xl font-bold">{look === 'owls' ? 'Cracked it!' : 'The vault is open!'}</h2>
          <p className="text-3xl tracking-widest text-sun-d">{'★'.repeat(won)}<span className="text-line">{'★'.repeat(3 - won)}</span></p>
          <p className="font-semibold">The code was <b className="font-display text-xl tracking-widest">{CODES[b.secret].join(' ')}</b>, found in {asked.length} question{asked.length === 1 ? '' : 's'} (par {b.par}).</p>
          <div className="mt-2 rounded-2xl bg-soft p-3 text-[15px] font-semibold text-body">
            <b className="text-ink">Why every card was needed.</b> The real rules are marked green. Leave any card out and more codes fit:
            <ul className="mt-1 list-disc pl-5">{need.map((c, j) => <li key={j}>Without {name(j)}: {c} codes</li>)}</ul>
          </div>
          <div className="mt-2 rounded-2xl bg-soft p-3 text-[15px] font-semibold text-body">
            <b className="text-ink">The idea:</b> a yes-or-no answer can at best cut the codes in half. {b.codes} codes were possible at the start, so even perfect questions need about log₂ {b.codes} ≈ {Math.log2(b.codes).toFixed(1)} answers. Par is the fewest questions that find the code whatever the cards say.
          </div>
          <Btn className="mt-3 w-full" onClick={() => fresh()}>Next code</Btn>
        </Card>
      )}

      <h3 className="mt-4 mb-1.5 font-display text-muted">Your questions</h3>
      <div className="overflow-x-auto rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
        {!rows.length ? <p className="p-1 text-sm text-muted">No questions yet. Each answer appears here, one row per code you tried.</p> : (
          <table className="w-full text-center font-display">
            <thead><tr><th className="text-left text-muted">Code</th>{b.fams.map((_, j) => <th key={j} className="text-muted">{look === 'owls' ? OWLS[j][0].slice(0, 2) : LETTER[j]}</th>)}</tr></thead>
            <tbody>{rows.map(code => (
              <tr key={code} className="border-t border-line">
                <td className="cursor-pointer text-left tracking-widest" onClick={() => !done && setDial([...CODES[code]])}>{CODES[code].join('')}</td>
                {b.fams.map((_, j) => { const a = asked.find(x => x.t === code && x.j === j); return <td key={j} style={{ color: a ? (a.yes ? GRN : RED) : undefined }}>{a ? (a.yes ? '✓' : '✗') : ''}</td> })}
              </tr>
            ))}</tbody>
          </table>
        )}
      </div>

      <Card className="mt-6 !bg-soft text-sm">
        <b>Prototype controls</b> (not part of the game)
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn tone="white" depth={4} className="text-sm" onClick={() => { setDial([...CODES[b.secret]]); setWon(starsFor(asked.length, b.par, capped)); sfx.win() }}>Show finish</Btn>
          <Btn tone="white" depth={4} className="text-sm" onClick={() => codeSfx.yes(look === 'owls')}>Play yes</Btn>
          <Btn tone="white" depth={4} className="text-sm" onClick={() => codeSfx.no(look === 'owls')}>Play no</Btn>
        </div>
      </Card>
    </div>
  )
}

/** An owl card: leans in to think, nods for yes, shakes its head for no, blinks, and hops when the code is found. */
function Owl({ j, think, reply, blink, cheer, reduce }: { j: number; think: boolean; reply: Reply; blink: boolean; cheer: boolean; reduce: boolean }) {
  const [, c, s] = OWLS[j]
  const head = reduce ? {} : think ? { rotate: -8, y: 1 } : reply ? (reply.yes ? { y: [0, 4, -1, 4, 0] } : { rotate: [0, -14, 12, -9, 4, 0] }) : { rotate: 0, y: 0 }
  return (
    <motion.svg viewBox="0 0 52 52" className="size-13 flex-none overflow-visible" aria-hidden
      animate={cheer && !reduce ? { y: [0, -8, 0, -8, 0] } : { y: 0 }} transition={{ duration: 1, delay: j * 0.07 }}>
      <ellipse cx="11" cy="34" rx="6" ry="11" fill={s} /><ellipse cx="41" cy="34" rx="6" ry="11" fill={s} />
      <ellipse cx="26" cy="34" rx="16" ry="16" fill={c} /><ellipse cx="26" cy="39" rx="9" ry="9" fill="#fff" opacity=".35" />
      <motion.g key={reply?.id ?? 'still'} animate={head} transition={{ duration: think ? 0.2 : 0.55 }} style={{ transformBox: 'fill-box', originX: '50%', originY: '90%' }}>
        <path d="M12 14 L15 4 L21 12Z M40 14 L37 4 L31 12Z" fill={s} /><ellipse cx="26" cy="19" rx="16" ry="13" fill={c} />
        <circle cx="19" cy="19" r="7" fill="#fff" /><circle cx="33" cy="19" r="7" fill="#fff" />
        {cheer
          ? <path d="M14.5 20 Q19 15 23.5 20 M28.5 20 Q33 15 37.5 20" fill="none" stroke="#2a1f5c" strokeWidth="1.8" strokeLinecap="round" />
          : <><circle cx="19.5" cy="20" r="3.4" fill="#2a1f5c" /><circle cx="33.5" cy="20" r="3.4" fill="#2a1f5c" /></>}
        {blink && !cheer && <><rect x="12" y="12" width="14" height="14" fill={c} /><rect x="26" y="12" width="14" height="14" fill={c} /></>}
        <path d="M23.5 25 L28.5 25 L26 30Z" fill="#ff9f43" />
      </motion.g>
    </motion.svg>
  )
}

/** A vault lamp: flickers while it thinks, then glows green (yes) or red (no). */
function Lamp({ j, think, on }: { j: number; think: boolean; on: boolean | null }) {
  const col = think ? '#ffc83d' : on === true ? '#22c493' : on === false ? '#ff6b6b' : 'light-dark(#c9c3dc,#16122e)'
  return (
    <span className="grid size-9 flex-none place-items-center rounded-full font-display text-sm font-bold text-white transition-[background,box-shadow] duration-150"
      style={{ background: col, boxShadow: `0 0 0 4px light-dark(#e9e6f2,#2b2650)${on !== null && !think ? `, 0 0 18px ${col}` : ''}` }}>{LETTER[j]}</span>
  )
}
