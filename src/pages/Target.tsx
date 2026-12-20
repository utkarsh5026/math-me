import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { evaluate, newPuzzle, usesExactly } from '../lib/target'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { formatMs } from '../lib/dates'
import { sfx } from '../lib/sound'
import TargetHowTo from '../components/TargetHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { TILE } from '../components/TargetPieces'

/** Solving a puzzle earns more XP the faster you are, and more for a longer streak. */
const xpForSolve = (ms: number, streak: number) => 40 + Math.max(0, 40 - Math.floor(ms / 3000)) + 10 * Math.min(streak, 5)

export default function Target() {
  const d = useData()
  const help = useHowTo('target')
  const [max, setMax] = useState(9)
  const [puzzle, setPuzzle] = useState(() => newPuzzle(Math.random, 9))
  const [expr, setExpr] = useState('')
  const [shown, setShown] = useState(false)
  const [solved, setSolved] = useState<null | { ms: number; reward: Reward }>(null)
  const [streak, setStreak] = useState(0)
  const [wobble, setWobble] = useState(0)
  const startedAt = useRef(performance.now())

  const res = useMemo(() => evaluate(expr), [expr])
  const value = res.ok ? res.value : null
  const usesAll = res.ok && usesExactly(res.used, puzzle.nums)
  const hit = !!value && value[0] === 24 && value[1] === 1 && usesAll

  const fresh = (m = max) => {
    setPuzzle(newPuzzle(Math.random, m)); setExpr(''); setShown(false); setSolved(null); startedAt.current = performance.now()
  }
  const submit = () => {
    if (solved) return
    if (!hit) { setWobble(w => w + 1); sfx.wrong(); return }
    const ms = performance.now() - startedAt.current
    const n = streak + 1
    setStreak(n)
    setBest('target-streak', n)
    const reward = completeOther('target', { correct: 1, attempted: 1, durationMs: ms, score: 1, xp: xpForSolve(ms, n), bestCombo: n, tag: puzzle.nums.join(',') })
    sfx.win(); blast(1)
    setSolved({ ms, reward })
  }
  const giveUp = () => {
    setShown(true); setStreak(0); sfx.wrong()
    completeOther('target', { correct: 0, attempted: 1, durationMs: performance.now() - startedAt.current, score: 0, xp: 0 })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (solved || shown || help.open || e.target instanceof HTMLInputElement) return
      if (/^[0-9]$/.test(e.key)) setExpr(x => x + e.key)
      else if ('+-*/()x'.includes(e.key)) setExpr(x => x + ({ '*': '×', x: '×', '/': '÷', '-': '−' }[e.key] ?? e.key))
      else if (e.key === 'Backspace') setExpr(x => x.slice(0, -1))
      else if (e.key === 'Enter') submit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (solved) return (
    <Celebrate reward={solved.reward} kicker={`${expr} = 24`} headline="Solved!" sub={streak > 1 ? `${streak} in a row!` : 'Nice thinking.'} onAgain={() => fresh()} againLabel="Next puzzle"
      tiles={<>
        <PopTile label="TIME" tone="sky">{formatMs(solved.ms)}</PopTile>
        <PopTile label="STREAK" tone="orange">{streak}</PopTile>
        <PopTile label="BEST" tone="sun">{d.best['target-streak'] ?? streak}</PopTile>
      </>} />
  )

  const remaining = (() => {
    const left = [...puzzle.nums]
    for (const u of res.ok ? res.used : (expr.match(/\d+/g) ?? []).map(Number)) { const k = left.indexOf(u); if (k >= 0) left.splice(k, 1) }
    return left
  })()
  const fmtVal = value ? (value[1] === 1 ? String(value[0]) : `${value[0]}/${value[1]}`) : null
  const add = (s: string) => { sfx.tap(); setExpr(e => e + (e && /\d$/.test(e) && /^\d/.test(s) ? ' ' : '') + s) }

  return (
    <div className="mx-auto max-w-xl">
      <AnimatePresence>{help.open && <TargetHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Make 24" sub="Use all four numbers once to make 24." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={max} onChange={v => { setMax(v); fresh(v) }} options={[{ v: 9, label: '1–9' }, { v: 13, label: '1–13 hard' }]} />
        <span className="flex items-center gap-1 rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]"><Icon name="flame" size={18} className="text-orange-d" fill="currentColor" weight={0} /> <span className="num">{streak}</span> <span className="text-muted">· best {d.best['target-streak'] ?? 0}</span></span>
      </div>
      <Card>
        <div className="flex justify-center gap-3">
          {puzzle.nums.map((n, i) => {
            const usedCount = puzzle.nums.slice(0, i + 1).filter(x => x === n).length
            const isUsed = usedCount > remaining.filter(x => x === n).length
            return (
              <motion.button key={`${puzzle.solution}-${i}`} onClick={() => add(String(n))} disabled={shown || isUsed}
                initial={{ scale: 0, rotate: -20 }} animate={{ scale: isUsed ? 0.85 : 1, rotate: 0, opacity: isUsed ? 0.35 : 1 }} whileTap={{ y: 6 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15, delay: i * 0.05 }}
                className={`num grid size-16 place-items-center rounded-2xl text-4xl font-bold text-white sm:size-20 ${TILE[i]}`}>{n}</motion.button>
            )
          })}
        </div>
        <motion.div key={wobble} animate={wobble ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.35 }}
          className={`num mt-6 flex min-h-16 items-center justify-center rounded-2xl border-4 px-3 text-center text-3xl font-bold ${hit ? 'border-mint bg-mint-l' : 'border-line bg-soft'}`} data-testid="expr">
          {expr || <span className="text-xl text-lilac-d">tap numbers and signs</span>}
        </motion.div>
        <div className="mt-2 h-6 text-center font-bold">
          {expr && !res.ok ? <span className="text-muted">{res.error}</span>
            : fmtVal ? <span className={hit ? 'text-mint-d' : 'text-muted'}>= <span className="num">{fmtVal}</span>{!usesAll && ' · use each number once'}</span> : null}
        </div>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {['+', '−', '×', '÷', '(', ')'].map(op => (
            <motion.button key={op} whileTap={{ y: 4 }} onClick={() => add(op)} disabled={shown} className="num h-14 rounded-2xl bg-lilac text-2xl font-bold text-deep shadow-[0_4px_0_#9a85e6]">{op}</motion.button>
          ))}
          <motion.button whileTap={{ y: 4 }} onClick={() => setExpr(e => e.slice(0, -1))} aria-label="Delete" className="grid h-14 place-items-center rounded-2xl bg-card text-ink shadow-[0_4px_0_var(--color-side)]"><Icon name="del" /></motion.button>
          <motion.button whileTap={{ y: 4 }} onClick={() => setExpr('')} className="h-14 rounded-2xl bg-card font-bold text-muted shadow-[0_4px_0_var(--color-side)]">Clear</motion.button>
        </div>
        <AnimatePresence>
          {shown && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} className="mt-4 flex items-center gap-3 rounded-2xl bg-sun/30 p-3 font-bold">
            <Mascot mood="explain" size={56} /><span>One way: <span className="num text-violet-d">{puzzle.solution} = 24</span></span>
          </motion.div>}
        </AnimatePresence>
        <div className="mt-5 flex gap-3">
          {shown ? <Btn tone="violet" onClick={() => fresh()} className="flex-1" autoFocus>Next puzzle</Btn> : <>
            <Btn tone="white" onClick={giveUp} className="flex-1 text-base"><Icon name="lightbulb" size={20} className="mr-1 inline" />Show me</Btn>
            <Btn tone="mint" onClick={submit} className="flex-1" disabled={!hit}>Check</Btn>
          </>}
        </div>
      </Card>
      <Strategy mode="target">
        <p className="mt-2 font-semibold leading-relaxed text-body">Work backwards from 24. It is 3 × 8, 4 × 6, 2 × 12, 25 − 1 or 48 ÷ 2. Look for two numbers that make one of those factors, then check whether the other two make its partner. With 6, 6, 2, 3: 2 + 3 = 5, and 6 × 5 = 30, which is 6 too many, so 6 × (2 + 3) − 6 = 24.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Some puzzles need a fraction on the way. 3, 3, 8, 8 has no whole-number route, but 8 ÷ 3 = 8/3, then 3 − 8/3 = 1/3, and 8 ÷ 1/3 = 24. When you're stuck, ask which division could make a small fraction.</p>
      </Strategy>
    </div>
  )
}
