import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Problem } from '../lib/problems'

export interface Answer { problem: Problem; correct: boolean; ms: number; given: string }
export interface DrillResult { answers: Answer[]; durationMs: number }

interface Props {
  /** Supplies the next problem; return null when there are no more. */
  next: () => Problem | null
  /** Countdown length. Omit for an untimed drill. */
  seconds?: number
  /** Stop after this many answers. */
  count?: number
  onAnswer?: (a: Answer) => void
  onDone: (r: DrillResult) => void
  /** Extra info rendered above the problem (e.g. current level). */
  status?: ReactNode
  /** Show an "End" button (for endless modes). */
  endable?: boolean
  /** Ask next() again when it repeats the problem just shown. Off for fixed sequences. */
  avoidRepeat?: boolean
}

const REVEAL_MS = 1100
const coarse = () => typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

/**
 * The core practice loop.
 *
 * Typing the right number advances instantly, with no Enter needed, so the only
 * thing that limits speed is how fast you think. Enter on a wrong value, or Esc
 * to skip, reveals the answer briefly; that miss feeds the review deck.
 */
export default function Drill({ next, seconds, count, onAnswer, onDone, status, endable, avoidRepeat = true }: Props) {
  const [problem, setProblem] = useState<Problem | null>(null)
  const [input, setInput] = useState('')
  const [reveal, setReveal] = useState(false)
  const [shakeKey, setShakeKey] = useState(0)
  const [left, setLeft] = useState(seconds ? seconds * 1000 : 0)
  const [done, setDone] = useState(false)

  const answers = useRef<Answer[]>([])
  const startedAt = useRef(performance.now())
  const shownAt = useRef(performance.now())
  const finished = useRef(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const touch = useRef(coarse())
  const props = useRef({ next, onAnswer, onDone, count, avoidRepeat })
  props.current = { next, onAnswer, onDone, count, avoidRepeat }
  const lastText = useRef('')

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    setDone(true)
    props.current.onDone({ answers: answers.current, durationMs: performance.now() - startedAt.current })
  }, [])

  const advance = useCallback(() => {
    const { count, next, avoidRepeat } = props.current
    if (count !== undefined && answers.current.length >= count) return finish()
    let p = next()
    for (let tries = 0; avoidRepeat && p && p.text === lastText.current && tries < 8; tries++) p = next()
    if (!p) return finish()
    lastText.current = p.text
    setProblem(p)
    setInput('')
    setReveal(false)
    shownAt.current = performance.now()
  }, [finish])

  // First problem
  const began = useRef(false)
  useEffect(() => {
    if (began.current) return // StrictMode runs effects twice in dev; only start once
    began.current = true
    startedAt.current = performance.now()
    advance()
  }, [advance])

  // Countdown
  useEffect(() => {
    if (!seconds) return
    const end = startedAt.current + seconds * 1000
    const id = setInterval(() => {
      const ms = end - performance.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) { clearInterval(id); finish() }
    }, 100)
    return () => clearInterval(id)
  }, [seconds, finish])

  const record = useCallback((correct: boolean, given: string) => {
    if (!problem) return
    const a: Answer = { problem, correct, ms: performance.now() - shownAt.current, given }
    answers.current.push(a)
    props.current.onAnswer?.(a)
  }, [problem])

  const miss = useCallback((given: string) => {
    if (!problem || reveal) return
    record(false, given)
    setReveal(true)
    setShakeKey(k => k + 1)
    setTimeout(() => { if (!finished.current) advance() }, REVEAL_MS)
  }, [problem, reveal, record, advance])

  const change = useCallback((v: string) => {
    if (reveal || !problem || finished.current) return
    const clean = v.replace(/[^\d]/g, '').slice(0, 9)
    setInput(clean)
    if (clean !== '' && Number(clean) === problem.answer) {
      record(true, clean)
      advance()
    }
  }, [reveal, problem, record, advance])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && input) { e.preventDefault(); miss(input) }
    else if (e.key === 'Escape') { e.preventDefault(); miss('') }
  }

  useEffect(() => { if (!reveal) inputRef.current?.focus() }, [reveal, problem])

  if (done) return null
  const timed = !!seconds
  const progress = timed ? left / (seconds! * 1000) : count ? answers.current.length / count : 0
  const correct = answers.current.filter(a => a.correct).length

  return (
    <div className="mx-auto max-w-xl select-none">
      <div className="mb-3 flex items-center justify-between text-sm text-muted">
        <span className="num">{timed ? `${Math.ceil(left / 1000)}s` : count ? `${answers.current.length} / ${count}` : `${answers.current.length} answered`}</span>
        <span>{status}</span>
        <span className="num text-good">{correct} ✓</span>
      </div>
      {(timed || count) && (
        <div className="mb-8 h-1 overflow-hidden rounded-full bg-line" aria-hidden>
          <div className="h-full bg-accent transition-[width] duration-100 ease-linear" style={{ width: `${progress * 100}%` }} />
        </div>
      )}

      <div className="rounded-3xl border border-line bg-surface px-6 py-12 text-center">
        <div key={problem?.text + String(answers.current.length)} className="pop num text-5xl font-semibold tracking-tight sm:text-6xl" aria-live="polite">
          {problem?.text}
        </div>
        <div key={shakeKey} className={shakeKey ? 'shake' : ''}>
          <input
            ref={inputRef}
            value={reveal ? String(problem?.answer) : input}
            onChange={e => change(e.target.value)}
            onKeyDown={onKey}
            readOnly={touch.current || reveal}
            inputMode="numeric"
            autoComplete="off"
            aria-label="Your answer"
            placeholder="?"
            className={`num mt-8 w-full max-w-xs rounded-xl border bg-bg px-4 py-3 text-center text-4xl outline-none transition placeholder:text-line ${reveal ? 'border-bad text-bad' : 'border-line focus:border-accent'}`}
          />
        </div>
        <p className="mt-4 h-5 text-xs text-muted">
          {reveal ? 'The answer is shown above. Next problem coming…' : touch.current ? '' : 'Just type: correct answers advance on their own · Enter = check · Esc = skip'}
        </p>
      </div>

      {touch.current && (
        <div className="mt-4 grid grid-cols-3 gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(d => (
            <button key={d} onClick={() => change(input + d)} className="num rounded-xl bg-raised py-4 text-2xl active:bg-line">{d}</button>
          ))}
          <button onClick={() => miss(input)} className="rounded-xl bg-raised py-4 text-sm text-muted active:bg-line">Skip</button>
          <button onClick={() => change(input + '0')} className="num rounded-xl bg-raised py-4 text-2xl active:bg-line">0</button>
          <button onClick={() => change(input.slice(0, -1))} className="rounded-xl bg-raised py-4 text-xl active:bg-line" aria-label="Delete">⌫</button>
        </div>
      )}

      <div className="mt-4 flex justify-center gap-2">
        {!touch.current && <button onClick={() => miss('')} className="text-sm text-muted hover:text-ink">Skip (Esc)</button>}
        {endable && <button onClick={finish} className="ml-4 text-sm text-muted hover:text-ink">End session</button>}
      </div>
    </div>
  )
}
