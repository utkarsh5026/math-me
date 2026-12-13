import { useMemo, useState } from 'react'
import { Button, Card, PageTitle, Segmented } from '../components/ui'
import { evaluate, newPuzzle, usesExactly } from '../lib/target'
import { recordSession, setBest, useData } from '../lib/storage'

export default function Target() {
  const d = useData()
  const [max, setMax] = useState(9)
  const [puzzle, setPuzzle] = useState(() => newPuzzle(Math.random, 9))
  const [expr, setExpr] = useState('')
  const [shown, setShown] = useState(false)
  const [solved, setSolved] = useState(false)
  const [streak, setStreak] = useState(0)
  const [startedAt, setStartedAt] = useState(() => performance.now())

  const res = useMemo(() => evaluate(expr), [expr])
  const value = res.ok ? res.value : null
  const usesAll = res.ok && usesExactly(res.used, puzzle.nums)
  const hit = !!value && value[0] === 24 && value[1] === 1 && usesAll

  const fresh = (m = max) => {
    setPuzzle(newPuzzle(Math.random, m)); setExpr(''); setShown(false); setSolved(false); setStartedAt(performance.now())
  }
  const submit = () => {
    if (!hit || solved) return
    setSolved(true)
    const n = streak + 1
    setStreak(n)
    setBest('target-streak', n)
    recordSession({ mode: 'target', durationMs: performance.now() - startedAt, attempted: 1, correct: 1, score: 1, tag: puzzle.nums.join(',') })
  }
  const giveUp = () => { setShown(true); setStreak(0); recordSession({ mode: 'target', durationMs: performance.now() - startedAt, attempted: 1, correct: 0, score: 0 }) }

  const remaining = (() => {
    const left = [...puzzle.nums]
    for (const u of res.ok ? res.used : (expr.match(/\d+/g) ?? []).map(Number)) { const k = left.indexOf(u); if (k >= 0) left.splice(k, 1) }
    return left
  })()

  const fmtVal = value ? (value[1] === 1 ? String(value[0]) : `${value[0]}/${value[1]}`) : null

  return (
    <div className="max-w-3xl">
      <PageTitle back="/" title="Make 24" sub="Use all four numbers exactly once, with + − × ÷ and brackets, to make 24. Fractions along the way are allowed." />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented value={max} onChange={v => { setMax(v); fresh(v) }} options={[{ v: 9, label: 'Numbers 1–9' }, { v: 13, label: '1–13 (harder)' }]} />
          <span className="text-sm text-muted">Streak <span className="num text-ink">{streak}</span> · best <span className="num text-ink">{d.best['target-streak'] ?? 0}</span></span>
        </div>
        <div className="mt-6 flex justify-center gap-3">
          {puzzle.nums.map((n, i) => {
            const usedCount = puzzle.nums.slice(0, i + 1).filter(x => x === n).length
            const avail = remaining.filter(x => x === n).length
            const isUsed = usedCount > avail
            return (
              <button key={i} onClick={() => setExpr(e => e + (e && /\d$/.test(e) ? ' ' : '') + n)} disabled={solved}
                className={`num grid size-16 place-items-center rounded-2xl border text-3xl font-semibold transition sm:size-20 ${isUsed ? 'border-line text-muted opacity-40' : 'border-accent/60 bg-raised text-ink hover:bg-line'}`}>
                {n}
              </button>
            )
          })}
        </div>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {['+', '−', '×', '÷', '(', ')'].map(op => (
            <button key={op} onClick={() => setExpr(e => e + op)} disabled={solved} className="num size-11 rounded-xl bg-raised text-xl hover:bg-line">{op}</button>
          ))}
          <button onClick={() => setExpr(e => e.slice(0, -1))} className="h-11 rounded-xl bg-raised px-4 hover:bg-line" aria-label="Delete">⌫</button>
          <button onClick={() => setExpr('')} className="h-11 rounded-xl bg-raised px-4 text-sm text-muted hover:bg-line">Clear</button>
        </div>
        <form onSubmit={e => { e.preventDefault(); submit() }} className="mt-5">
          <input value={expr} onChange={e => setExpr(e.target.value)} readOnly={solved} autoFocus
            placeholder="e.g. (8 − 2) × (1 + 3)" aria-label="Your expression"
            className="num w-full rounded-xl border border-line bg-bg px-4 py-3 text-center text-2xl outline-none focus:border-accent" />
        </form>
        <div className="mt-3 h-6 text-center text-sm">
          {solved ? <span className="text-good">Solved! {expr} = 24</span>
            : expr && !res.ok ? <span className="text-muted">{res.error}</span>
            : fmtVal ? <span className={hit ? 'text-good' : 'text-muted'}>= <span className="num">{fmtVal}</span>{!usesAll && ' · use each number exactly once'}</span>
            : null}
        </div>
        {shown && <p className="num mt-2 text-center text-accent">One solution: {puzzle.solution} = 24</p>}
        <div className="mt-6 flex justify-center gap-3">
          {solved || shown ? <Button onClick={() => fresh()} autoFocus>Next puzzle</Button> : <>
            <Button variant="ghost" onClick={giveUp}>Show a solution</Button>
            <Button onClick={submit} disabled={!hit}>Submit</Button>
          </>}
        </div>
      </Card>
      <Card className="mt-4 text-sm leading-relaxed text-muted">
        <h2 className="font-medium text-ink">Thinking strategies</h2>
        <p className="mt-2">Work backwards from 24. It is 3 × 8, 4 × 6, 2 × 12, 25 − 1 or 48 ÷ 2. Look for two numbers that build one of those factors, then check whether the other two build its partner. With 6, 6, 2, 3: 2 + 3 = 5, and 6 × 5 = 30, which is 6 too many, so 6 × (2 + 3) − 6 = 24.</p>
        <p className="mt-2">Some puzzles need a fraction along the way. 3, 3, 8, 8 has no whole-number route, but 8 ÷ 3 = 8/3, and 3 − 8/3 = 1/3, and 8 ÷ 1/3 = 24. When you're stuck, ask which division could produce a small fraction.</p>
      </Card>
    </div>
  )
}
