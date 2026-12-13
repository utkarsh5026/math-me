import { useEffect, useRef, useState } from 'react'
import { Button, Card, PageTitle, Segmented } from '../components/ui'
import { recordSession, setBest, useData } from '../lib/storage'

type Dir = 'forward' | 'backward'
const START = 4

/**
 * Digit span: a classic working-memory test. A sequence flashes up, then you
 * type it back (or reversed). Each success adds a digit; two misses in a row at
 * the same length ends the run.
 */
export default function Memory() {
  const d = useData()
  const [dir, setDir] = useState<Dir>('forward')
  const [phase, setPhase] = useState<'intro' | 'show' | 'recall' | 'feedback' | 'done'>('intro')
  const [len, setLen] = useState(START)
  const [seq, setSeq] = useState('')
  const [pos, setPos] = useState(-1)
  const [input, setInput] = useState('')
  const [strikes, setStrikes] = useState(0)
  const [lastOk, setLastOk] = useState(false)
  const [maxOk, setMaxOk] = useState(0)
  const startedAt = useRef(0)
  const inputRef = useRef<HTMLInputElement>(null)

  const show = (n: number) => {
    let s = ''
    for (let i = 0; i < n; i++) {
      let digit: string
      do { digit = String(Math.floor(Math.random() * 10)) } while (digit === s[s.length - 1]) // no immediate repeats
      s += digit
    }
    setSeq(s); setLen(n); setInput(''); setPos(-1); setPhase('show')
  }

  // Flash digits one at a time: 800ms on, 200ms gap.
  useEffect(() => {
    if (phase !== 'show') return
    let i = -1
    const timers: number[] = []
    const step = () => {
      i++
      if (i >= seq.length) { setPos(-1); setPhase('recall'); return }
      setPos(i)
      timers.push(window.setTimeout(() => setPos(-1), 800))
      timers.push(window.setTimeout(step, 1000))
    }
    timers.push(window.setTimeout(step, 600))
    return () => timers.forEach(clearTimeout)
  }, [phase, seq])

  useEffect(() => { if (phase === 'recall') inputRef.current?.focus() }, [phase])

  const start = () => { startedAt.current = performance.now(); setStrikes(0); setMaxOk(0); show(START) }

  const check = () => {
    const target = dir === 'forward' ? seq : [...seq].reverse().join('')
    const ok = input === target
    setLastOk(ok)
    if (ok) {
      setMaxOk(m => Math.max(m, len)); setStrikes(0); setPhase('feedback')
      setTimeout(() => show(len + 1), 900)
    } else if (strikes + 1 >= 2) {
      const best = Math.max(maxOk, 0)
      setBest(`span:${dir}`, best)
      recordSession({ mode: 'memory', durationMs: performance.now() - startedAt.current, attempted: 1, correct: best ? 1 : 0, score: best, tag: dir })
      setPhase('done')
    } else {
      setStrikes(s => s + 1); setPhase('feedback')
      setTimeout(() => show(len), 1400)
    }
  }

  if (phase === 'show' || phase === 'recall' || phase === 'feedback') return (
    <div className="mx-auto max-w-xl text-center">
      <div className="mb-3 flex justify-between text-sm text-muted">
        <span>{len} digits · {dir}</span><span>{strikes ? 'one miss: same length again' : ' '}</span>
      </div>
      <div className="grid h-56 place-items-center rounded-3xl border border-line bg-surface">
        {phase === 'show' && <div key={pos} className="pop num text-8xl font-semibold text-accent">{pos >= 0 ? seq[pos] : ''}</div>}
        {phase === 'recall' && (
          <form onSubmit={e => { e.preventDefault(); check() }} className="w-full px-6">
            <p className="mb-3 text-sm text-muted">Type the digits {dir === 'backward' ? 'in reverse order' : 'in order'}, then Enter</p>
            <input ref={inputRef} value={input} onChange={e => setInput(e.target.value.replace(/\D/g, ''))} inputMode="numeric" autoComplete="off" aria-label="Digits"
              className="num w-full rounded-xl border border-line bg-bg px-4 py-3 text-center text-4xl tracking-[0.3em] outline-none focus:border-accent" />
          </form>
        )}
        {phase === 'feedback' && (
          <div className={lastOk ? 'text-good' : 'text-bad'}>
            <div className="text-2xl font-semibold">{lastOk ? 'Correct' : 'Not quite'}</div>
            {!lastOk && <div className="num mt-2 text-muted">it was {dir === 'forward' ? seq : [...seq].reverse().join('')}</div>}
          </div>
        )}
      </div>
    </div>
  )

  return (
    <div className="max-w-3xl">
      <PageTitle back="/" title="Digit span" sub="Digits flash one at a time. Hold them in mind and type them back. Every success adds a digit; two misses in a row ends the run." />
      {phase === 'done' && (
        <Card className="pop mb-4 text-center">
          <div className="text-sm uppercase tracking-wider text-muted">Your span</div>
          <div className="num text-7xl font-semibold text-accent">{maxOk}</div>
          <div className="text-sm text-muted">best {dir}: {d.best[`span:${dir}`] ?? maxOk}</div>
        </Card>
      )}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Segmented value={dir} onChange={setDir} options={[{ v: 'forward', label: 'Forwards' }, { v: 'backward', label: 'Backwards' }]} />
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted">Best <span className="num text-ink">{d.best[`span:${dir}`] ?? '—'}</span></span>
            <Button onClick={start} autoFocus>{phase === 'done' ? 'Try again' : 'Start'}</Button>
          </div>
        </div>
        <details className="mt-5 text-sm text-muted">
          <summary className="cursor-pointer text-ink">Why this matters for mental math</summary>
          <div className="mt-2 space-y-2 leading-relaxed">
            <p>Working memory is the mental scratchpad where you hold intermediate results: the carry in 47 × 6, the partial sum in 368 + 457. Most adults can hold about 5–9 digits forwards. Backwards is harder because you have to hold the digits and rearrange them at the same time.</p>
            <p>Practice improves the task you practise, and the evidence that it boosts general intelligence is weak. The practical lever is <span className="text-ink">chunking</span>: grouping digits into familiar units (like 19-84 or 365) so fewer slots get used. Try it here, and use the same habit in calculations.</p>
          </div>
        </details>
      </Card>
    </div>
  )
}
