import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Mascot, { usePi } from '../components/Mascot'
import { makeCanvas, useShow, type Show } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { generate, LEVELS, MAX_LOOPS, type Level } from '../lib/chime'
import { sfx } from '../lib/sound'
import { useData } from '../lib/storage'
import { Beat } from './chime-beat'
import { H, W, type Look, type Sky } from './chime-art'
import { PLAY_AT, Round } from './chime-round'
import { ChimeShow } from './chime-show'

/** Lab: Chime as a bell tower. Three looks in three lights, on the real rules (src/lib/chime.ts). Nothing here saves anything. */
const LOOKS: { v: Look; label: string; note: string }[] = [
  { v: 'tower', label: 'Bell tower', note: "Sleepy bells under a roof, and the wheel is the tower's clock. On the last lap the tower rocks and the birds leave." },
  { v: 'machine', label: 'Music machine', note: "The wheel turns instead of a hand. Every note you lock is a peg on it, and a peg that passes the arm pulls its bell's rope." },
  { v: 'ringers', label: 'Bell ringers', note: 'Sweets on the ropes. The bell pulls its ringer off the floor on every note, and the wheel is a round window.' },
]
const SKIES: { v: Sky; label: string }[] = [{ v: 'evening', label: 'Warm evening' }, { v: 'day', label: 'Light day' }, { v: 'blue', label: 'Dark blue' }]
type Jump = 'lock' | 'early' | 'late' | 'empty' | 'bell' | 'all' | 'out'
const JUMPS: { k: Jump; label: string }[] = [
  { k: 'lock', label: 'Lock a note' }, { k: 'early', label: 'Too early' }, { k: 'late', label: 'Too late' }, { k: 'empty', label: 'No note there' },
  { k: 'bell', label: 'Wrong bell' }, { k: 'all', label: 'Every note in' }, { k: 'out', label: 'Out of loops' },
]

export default function ChimeTowerLab() {
  const [look, setLook] = useState<Look>('tower')
  const [sky, setSky] = useState<Sky>('evening')
  const [level, setLevel] = useState<Level>('Easy')
  /** Every press of a button starts a fresh groove, at the moment it asks for. */
  const [run, setRun] = useState<{ n: number; first: Jump | 'play' | null }>({ n: 0, first: null })
  const again = (first: Jump | 'play' | null = null) => setRun(r => ({ n: r.n + 1, first }))
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Chime: bell towers" sub="Three looks, three lights, today's rules. Pick one of each." back="/lab" />
      <div className="grid gap-2">
        <Segmented value={look} onChange={v => { again(); setLook(v) }} options={LOOKS} />
        <Segmented value={sky} onChange={setSky} options={SKIES} />
        <Segmented value={level} onChange={v => { again(); setLevel(v) }} options={LEVELS.map(v => ({ v, label: v }))} />
      </div>
      <Stage key={run.n} look={look} sky={sky} level={level} first={run.first} onAgain={again} />
      <p className="mt-3 font-semibold text-body">{LOOKS.find(l => l.v === look)!.note}</p>
    </div>
  )
}

function Stage({ look, sky, level, first, onAgain }: { look: Look; sky: Sky; level: Level; first: Jump | 'play' | null; onAgain: (j?: Jump | 'play' | null) => void }) {
  const calm = !!useReducedMotion(), sound = useData().sound
  const [, redraw] = useReducer((n: number) => n + 1, 0)
  const [groove] = useState(() => generate(level))
  const [beat] = useState(() => new Beat())
  const [show] = useState(() => new ChimeShow({ look, sky, bells: groove.bells, now: () => beat.now(), calm, make: makeCanvas }))
  const [round] = useState(() => new Round(groove, beat, show, redraw))
  // The round moves on with the picture, on the same frame.
  const stage = useRef<Show | null>(null)
  useEffect(() => { stage.current = { update: dt => { round.frame(); show.update(dt) }, draw: (c, w, h) => show.draw(c, w, h), get resting() { return show.resting } } }, [round, show])
  const cv = useShow(stage)
  useEffect(() => { show.setLook(sky, calm) }, [show, sky, calm])
  const tilt = useTilt(at => { show.tilt = at }, calm)
  const [pi] = usePi(round.phase === 'listen' ? 'memorize' : round.phase === 'play' ? 'focus' : 'idle')
  const spots = useMemo(() => ChimeShow.spots(look, groove.bells), [look, groove.bells])

  const go = (j: Jump | 'play') => {
    if (j === 'play') { round.start(); return }
    if (j === 'out') { round.jump(Math.min(2, groove.notes.length - 1), PLAY_AT + MAX_LOOPS * 8 - 5); return }
    round.jump(j === 'all' ? groove.notes.length - 1 : Math.min(2, groove.notes.length - 1), PLAY_AT - 1)
    round.book(j)
  }
  useEffect(() => { if (first) go(first); return () => round.stop() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const tap = (b: number, at: number) => round.tap(b, Math.min(0.1, Math.max(0, (performance.now() - at) / 1000)))
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const b = '12345'.indexOf(e.key); if (b >= 0 && b < groove.bells && e.key.length === 1 && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); tap(b, e.timeStamp) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const { phase, locked, said, slips } = round, n = groove.notes.length
  const msg: ReactNode = phase === 'ready' ? 'Pi rings a groove twice. Then you ring it back, each bell on its beat.'
    : phase === 'count' ? 'Get ready…' : phase === 'listen' ? 'Listen to Pi, and watch which bell comes over.'
      : phase === 'play' ? (locked.length ? `${locked.length} of ${n} locked. They ring by themselves now.` : 'Your turn! Ring each bell on its beat.')
        : phase === 'win' ? 'Every note is in. Here it comes, once more!' : round.won === null ? `Out of loops: ${locked.length} of ${n} locked. The pale notes are the ones you missed.` : `${'★'.repeat(round.stars)}${'☆'.repeat(3 - round.stars)} All ${n} notes in loop ${round.won + 1}.`
  return (
    <>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-card px-4 py-1.5 text-sm font-extrabold text-muted shadow-[0_4px_0_var(--color-side)]">
        <span>Loop <b className="num font-display text-lg text-ink">{phase === 'play' || phase === 'win' ? round.loop : '–'}</b> of {MAX_LOOPS}</span>
        <span className="h-6 text-center" role="status">
          <AnimatePresence mode="popLayout">{said && phase === 'play' && <motion.span key={said.n} initial={calm ? { opacity: 0 } : { y: 8, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="inline-block font-display text-base font-bold" style={{ color: said.good ? 'var(--color-mint-d)' : 'var(--color-bad)' }}>{said.text}</motion.span>}</AnimatePresence>
        </span>
        <span>Slips <b className="num font-display text-lg text-ink">{slips}</b></span>
      </div>
      <div className="relative mx-auto mt-3 w-full max-w-[min(430px,56svh)] select-none"
        onPointerMove={e => { if (e.pointerType !== 'mouse' || calm) return; const b = e.currentTarget.getBoundingClientRect(); show.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
        onPointerLeave={e => { if (e.pointerType === 'mouse') show.tilt = null }}>
        <canvas ref={cv} role="img" aria-label={`${groove.bells} bells over a beat wheel. ${locked.length} of ${n} notes locked.`} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }} />
        {spots.map((at, b) => <button key={b} type="button" aria-label={`Bell ${b + 1}`} className="absolute rounded-2xl" style={{ ...at, touchAction: 'manipulation' }}
          onPointerDown={e => { e.preventDefault(); tap(b, e.timeStamp) }}
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) tap(b, e.timeStamp) } }} />)}
        {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }} className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</button>}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={48} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>
      {phase === 'ready' ? <Btn tone="mint" className="mt-3 w-full" silent onClick={() => go('play')}>Play</Btn> : <Btn tone="violet" className="mt-3 w-full" silent onClick={() => onAgain('play')}>New groove</Btn>}
      {!sound && <p className="mt-2 text-center text-sm font-bold text-muted">Sound is off. Can you still follow the groove by eye?</p>}
      <div className="mt-4 text-xs font-extrabold tracking-wider text-muted">JUMP TO A MOMENT</div>
      <div className="mt-2 grid grid-cols-2 gap-2.5 sm:grid-cols-4">{JUMPS.map(j => <Btn key={j.k} tone="white" depth={4} silent className="px-2 py-2.5 text-sm" onClick={() => onAgain(j.k)}>{j.label}</Btn>)}</div>
    </>
  )
}
