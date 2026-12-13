import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Card, PageTitle } from '../components/ui'
import { makePair, type Pair } from '../lib/compare'
import { getData, recordSession, setBest } from '../lib/storage'

const SECONDS = 60
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3))

export default function Compare() {
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [pair, setPair] = useState<Pair>(() => makePair(Math.random))
  const [left, setLeft] = useState(SECONDS * 1000)
  const [score, setScore] = useState({ right: 0, wrong: 0 })
  const [flash, setFlash] = useState<null | 'good' | 'bad'>(null)
  const [log, setLog] = useState<{ pair: Pair; picked: 'left' | 'right'; ok: boolean }[]>([])
  const [record, setRecord] = useState(false)
  const scoreRef = useRef(score)
  scoreRef.current = score

  const start = () => { setScore({ right: 0, wrong: 0 }); setLog([]); setPair(makePair(Math.random)); setLeft(SECONDS * 1000); setPhase('play') }

  useEffect(() => {
    if (phase !== 'play') return
    const end = performance.now() + SECONDS * 1000
    const id = setInterval(() => {
      const ms = end - performance.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) {
        clearInterval(id)
        const s = scoreRef.current
        const net = s.right - s.wrong
        setRecord(net > 0 && setBest('compare', net))
        recordSession({ mode: 'compare', durationMs: SECONDS * 1000, attempted: s.right + s.wrong, correct: s.right, score: net })
        setPhase('done')
      }
    }, 100)
    return () => clearInterval(id)
  }, [phase])

  const choose = useCallback((side: 'left' | 'right') => {
    if (phase !== 'play') return
    const ok = side === 'left' ? pair.left.value > pair.right.value : pair.right.value > pair.left.value
    setScore(s => ok ? { ...s, right: s.right + 1 } : { ...s, wrong: s.wrong + 1 })
    setLog(l => [...l, { pair, picked: side, ok }])
    setFlash(ok ? 'good' : 'bad')
    setTimeout(() => setFlash(null), 180)
    setPair(makePair(Math.random))
  }, [phase, pair])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'play' && (e.key === 'ArrowLeft' || e.key === 'a')) choose('left')
      if (phase === 'play' && (e.key === 'ArrowRight' || e.key === 'd')) choose('right')
      if (phase !== 'play' && e.key === 'Enter') start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (phase === 'play') return (
    <div className="mx-auto max-w-2xl select-none">
      <div className="mb-3 flex justify-between text-sm text-muted">
        <span className="num">{Math.ceil(left / 1000)}s</span>
        <span>Tap the bigger one · ← →</span>
        <span className="num"><span className="text-good">{score.right}</span> / <span className="text-bad">{score.wrong}</span></span>
      </div>
      <div className="mb-8 h-1 overflow-hidden rounded-full bg-line"><div className="h-full bg-accent" style={{ width: `${(left / (SECONDS * 1000)) * 100}%` }} /></div>
      <div className={`grid grid-cols-2 gap-3 rounded-3xl p-1 transition ${flash === 'good' ? 'bg-good/20' : flash === 'bad' ? 'bg-bad/20' : ''}`}>
        {(['left', 'right'] as const).map(side => (
          <button key={side + pair[side].text} onClick={() => choose(side)}
            className="pop num rounded-2xl border border-line bg-surface px-3 py-16 text-3xl font-semibold transition hover:border-accent sm:text-4xl">
            {pair[side].text}
          </button>
        ))}
      </div>
    </div>
  )

  if (phase === 'done') return (
    <div className="pop mx-auto max-w-2xl text-center">
      <div className="text-sm uppercase tracking-wider text-muted">Net score</div>
      <div className="num text-7xl font-semibold text-accent">{score.right - score.wrong}</div>
      <div className="mt-1 text-sm text-muted">{score.right} right, {score.wrong} wrong · {record ? 'New best!' : `best ${getData().best.compare ?? '—'}`}</div>
      {log.some(l => !l.ok) && (
        <Card className="mt-6 text-left">
          <h3 className="text-sm font-medium">Where your estimate slipped</h3>
          <ul className="mt-2 space-y-1 text-sm">
            {log.filter(l => !l.ok).slice(0, 8).map((l, i) => (
              <li key={i} className="num flex justify-between gap-4"><span>{l.pair.left.text} <span className="text-muted">vs</span> {l.pair.right.text}</span><span className="text-muted">{fmt(l.pair.left.value)} vs {fmt(l.pair.right.value)}</span></li>
            ))}
          </ul>
        </Card>
      )}
      <Button className="mt-6" onClick={start}>Play again ↵</Button>
    </div>
  )

  return (
    <div className="max-w-3xl">
      <PageTitle back="/" title="Which is bigger?" sub="Two expressions, close in value. Pick the larger one, quickly. Calculating exactly is too slow, so you have to estimate. Score = right − wrong, so guessing doesn't pay." />
      <Card>
        <h2 className="text-sm font-medium uppercase tracking-wider text-muted">Estimation strategies</h2>
        <ul className="mt-2 space-y-2 text-sm leading-relaxed">
          <li><span className="text-ink">Products with a similar sum:</span> for a fixed sum, a product is biggest when the two numbers are equal. 30 × 30 = 900 beats 20 × 40 = 800. Compare how "balanced" the factors are.</li>
          <li><span className="text-ink">Fractions:</span> compare each to ½ or 1 first. If both are on the same side, cross-multiply: a/b vs c/d means compare a·d with c·b.</li>
          <li><span className="text-ink">Percentages:</span> round to friendly anchors. 18% of 150 is a bit under 20% of 150 = 30.</li>
          <li><span className="text-ink">Powers and roots:</span> know your landmarks. 2¹⁰ = 1024 ≈ 10³, 3⁴ = 81, √n lies between the perfect squares around n.</li>
        </ul>
        <div className="mt-6 flex justify-between">
          <span className="self-center text-sm text-muted">{SECONDS} seconds · best {getData().best.compare ?? '—'}</span>
          <Button onClick={start} autoFocus>Start</Button>
        </div>
      </Card>
    </div>
  )
}
