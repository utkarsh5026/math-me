import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Icon } from '../components/icons'
import { useShow } from '../components/show/stage'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { expected, makeDigits, type Dir } from '../lib/memory'
import { showEnds } from '../lib/memoryTime'
import { useTheme } from '../lib/theme'
import { AFTER_RIGHT, TrainShow, type Look, type Tell } from './train-show'
import { play } from './train-sound'

/**
 * Lab: Digit span as a train, three ways (docs/feel, Digit span). The digits,
 * the order and the time each is up are the real ones; nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'toy', label: 'Toy table' }, { v: 'station', label: 'Station' }, { v: 'climb', label: 'Mountain line' }]
const ABOUT: Record<Look, string> = {
  toy: 'The whole track on a table. In order, the train comes out of the far tunnel. Reversed, it backs out of the one it went into.',
  station: 'You stand on the platform. In order, you walk to the far end of the tunnel. Reversed, you stay and it backs out.',
  climb: 'The station, on a line up a mountain. Every right answer takes the train one stop higher.',
}
const DIRS: { v: Dir; label: string }[] = [{ v: 'forward', label: 'Forwards' }, { v: 'backward', label: 'Backwards' }, { v: 'chunks', label: 'Chunks' }]
type Jump = 'right' | 'best' | 'wrong' | 'short' | 'over'
const JUMPS: { v: Jump; label: string }[] = [{ v: 'right', label: 'All right' }, { v: 'best', label: 'A new best' }, { v: 'wrong', label: 'One wrong' }, { v: 'short', label: 'Two missing' }, { v: 'over', label: 'One digit too many' }]
type Phase = 'idle' | 'show' | 'call' | 'answer'

export default function DigitTrain() {
  const [look, setLook] = useState<Look>('toy')
  const [dir, setDir] = useState<Dir>('forward')
  const [from, setFrom] = useState(4)
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Digit span on rails" sub={ABOUT[look]} back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} options={LOOKS} onChange={setLook} /></div>
      <Game key={`${look}${dir}${from}`} look={look} dir={dir} from={from} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">How it's typed back</h2>
      <Segmented value={dir} options={DIRS} onChange={setDir} />
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">First train</h2>
      <Segmented value={from} options={[4, 6, 8, 10].map(v => ({ v, label: `${v} digits` }))} onChange={setFrom} />
    </div>
  )
}

function Game({ look, dir, from }: { look: Look; dir: Dir; from: number }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<TrainShow | null>(null), cv = useShow(show), timers = useRef<number[]>([])
  const [phase, setPhase] = useState<Phase>('idle')
  const [len, setLen] = useState(from)
  const [typed, setTyped] = useState('')
  const [strikes, setStrikes] = useState(0)
  const [msg, setMsg] = useState('')

  const later = (ms: number, go: () => void) => { timers.current.push(window.setTimeout(go, ms)) }
  const sync = () => setTyped(show.current?.typed ?? '')
  useEffect(() => {
    const tell = (e: Tell) => { play(e); if (e.k === 'ready') setPhase('call') }
    const s = new TrainShow({ look, dark, calm, best: null, tell, now: () => performance.now() })
    s.wait(makeDigits(from), dir); show.current = s
    const t = timers.current
    return () => { t.forEach(clearTimeout); t.length = 0; show.current = null }
    // One show per look and way to play; the theme and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, dir, from])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  const next = (n: number) => { setLen(n); setTyped(''); setMsg(''); setPhase('show'); show.current?.round(makeDigits(n), dir) }
  const start = () => { setStrikes(0); next(from) }
  const check = () => {
    const s = show.current
    if (!s || s.phase !== 'call' || !s.typed) return
    const n = s.seq.length, ok = s.check(); setPhase('answer')
    if (ok) { setStrikes(0); setMsg('All aboard!'); later(AFTER_RIGHT, () => next(n + 1)); return }
    setMsg(`It was ${[...expected(s.seq, dir)].join(' ')}`); setStrikes(strikes + 1)
    if (strikes >= 1) later(2000, () => { setMsg(n > from ? `End of the line: ${n - 1} digits` : 'End of the line'); setPhase('idle') })
    else later(dir === 'chunks' ? 2000 : 1500, () => next(n))
  }
  const press = (k: string) => { const s = show.current; if (!s || phase !== 'call') return; if (k === 'ok') check(); else { if (k === 'del') s.del(); else s.type(k); sync() } }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (/^[0-9]$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); else if (e.key === 'Enter' && phase === 'call') { e.preventDefault(); press('ok') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /** Skips the digits, calls the train back by itself and stops at a moment. */
  const jump = (j: Jump) => {
    const s = show.current; if (!s) return
    timers.current.forEach(clearTimeout); timers.current.length = 0
    s.o.best = j === 'best' ? Math.max(1, from - 1) : 99
    setStrikes(0); setLen(from); setMsg(''); setPhase('answer'); s.wait(makeDigits(from), dir)
    const want = expected(s.seq, dir), at = Math.floor(from / 2) - 1
    const text = j === 'wrong' ? want.slice(0, at) + ((+want[at] + 3) % 10) + want.slice(at + 1) : j === 'short' ? want.slice(0, -2) : want
    ;[...text].forEach((d, i) => later(200 + i * 150, () => { s.type(d); sync() }))
    const end = 200 + text.length * 150 + 450
    if (j === 'over') { later(end, () => s.type('7')); later(end + 900, () => setPhase('call')); return }
    later(end, () => { const ok = s.check(); setMsg(ok ? 'All aboard!' : `It was ${[...want].join(' ')}`); later(ok ? AFTER_RIGHT : 2000, () => { s.o.best = null; setPhase('idle') }) })
  }

  return (<>
    <div className="mb-3 flex items-center justify-between font-bold">
      <span className="rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]"><span className="num">{len}</span> digits · {dir === 'backward' ? 'reversed' : dir === 'chunks' ? 'in threes' : 'in order'}</span>
      <span className="flex gap-1">{[0, 1].map(i => <Icon key={i} name="heart" size={22} fill="currentColor" weight={0} className={i < 2 - strikes ? 'text-coral' : 'text-line'} />)}</span>
    </div>
    <div className="relative">
      <canvas ref={cv} role="img" aria-label={phase === 'show' ? 'A train passes with one digit on each wagon' : `${typed.length} of ${len} wagons called back${typed ? `: ${[...typed].join(' ')}` : ''}`}
        className="block w-full select-none rounded-[32px] shadow-[0_6px_0_var(--color-side)]" style={{ height: 'clamp(236px, calc(100svh - 430px), 300px)' }} />
      {phase === 'idle' && <div className="absolute inset-0 grid place-items-center"><Btn tone="mint" className="px-8 text-2xl" onClick={start}>{msg ? 'Again' : 'START'}</Btn></div>}
    </div>
    <p className="my-2 min-h-6 text-center font-bold text-muted" aria-live="polite">{msg || (phase === 'call' ? (typed ? '' : dir === 'backward' ? 'Last wagon first. What was on it?' : 'Call the wagons back in order.') : phase === 'show' ? 'Remember the wagons.' : '')}</p>
    <div className="grid grid-cols-3 gap-2.5 transition-opacity" style={{ opacity: phase === 'call' ? 1 : 0.45 }}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
        <button key={k} type="button" disabled={phase !== 'call'} aria-label={k === 'del' ? 'Send the last wagon back' : k === 'ok' ? 'Check' : k} onClick={() => press(k)}
          className={`num grid h-14 place-items-center rounded-2xl text-3xl font-bold transition-transform active:translate-y-1 ${k === 'ok' ? 'bg-mint text-white shadow-[0_5px_0_#138a66]' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
          {k === 'del' ? <Icon name="del" /> : k === 'ok' ? <Icon name="check" weight={3} /> : k}
        </button>
      ))}
    </div>
    <h2 className="mb-2 mt-6 font-display text-lg font-bold">Jump to a moment</h2>
    <div className="flex flex-wrap gap-2">{JUMPS.map(j => <Chip key={j.v} on={false} onClick={() => jump(j.v)}>{j.label}</Chip>)}</div>
    <p className="mt-2 text-sm font-semibold text-muted">{len} digits take {(showEnds(len, dir) / 1000).toFixed(1)} s to pass. Each is up for {dir === 'chunks' ? 'as long as its tile was' : '0.8 s'}, the same as today.</p>
  </>)
}
