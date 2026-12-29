import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { getData, setBest, unlockChunks, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'
import { ChunkCard } from '../components/MemoryPieces'
import MemoryHowTo from '../components/MemoryHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import TrainStage, { useTrain } from '../components/TrainStage'
import type { Tell } from '../components/trainShow'
import { CHUNK, chunks, expected, makeDigits, offersChunks, spanKey, START, startLength, type Dir } from '../lib/memory'

/** How long an answer stays before the next round: a right one, a wrong one, and a wrong one in Chunks. */
const AFTER = { right: 900, wrong: 1500, chunks: 2000 }

/** The sound of each moment on the rails. */
function play(e: Tell, len: number, tiles: boolean) {
  switch (e.k) {
    case 'arrive': sfx.trainArrive(); break
    // As before the train, so the digits sound the same whatever they are.
    case 'digit': if (tiles) { sfx.plink((e.i % CHUNK) * 2); if (e.i % CHUNK === CHUNK - 1 || e.i === len - 1) sfx.snap() } else sfx.tap(); break
    case 'joint': sfx.trainJoint(); break
    case 'tunnel': sfx.trainTunnel(); break
    case 'roll': sfx.trainRoll(e.no); buzz(8); break
    case 'back': sfx.trainBack(); break
    case 'none': sfx.trainNone(); buzz(20); break
    case 'right': sfx.trainRight(len, e.best); buzz(e.best ? 60 : 30); break
    case 'ride': sfx.trainRide(e.i); break
    case 'leave': sfx.trainLeave(); break
    case 'brake': sfx.trainBrake(e.close); buzz(e.close ? 60 : 110); break
    case 'bump': sfx.trainBump(e.i); break
    case 'truth': sfx.trainTruth(); break
  }
}

/**
 * Digit span: a classic working-memory test, played with a toy train. Each
 * digit rides past in a wagon and into a tunnel, then you call the wagons back
 * by typing them, in order or (reversed) last one first. Each success adds a
 * wagon; two misses in a row ends the run. After a plateau the player unlocks
 * Chunks, where the wagons are coupled in threes.
 */
export default function Memory() {
  const d = useData()
  const [dir, setDir] = useState<Dir>('forward')
  const [phase, setPhase] = useState<'intro' | 'card' | 'show' | 'recall' | 'feedback' | 'done'>('intro')
  const [len, setLen] = useState(START)
  const [input, setInput] = useState('')
  const [strikes, setStrikes] = useState(0)
  const [msg, setMsg] = useState('')
  const [out, setOut] = useState<{ reward: Reward; span: number; record: boolean; offer: boolean } | null>(null)
  const maxOk = useRef(0)
  const xp = useRef(0)
  const startedAt = useRef(0)
  const timer = useRef(0)
  useImmersive(phase !== 'intro' && phase !== 'card')
  const help = useHowTo('memory')
  const tiles = dir === 'chunks', best = d.best[spanKey(dir)] ?? 0
  const train = useTrain(e => { play(e, len, tiles); if (e.k === 'ready') setPhase('recall') })

  const wait = (ms: number, go: () => void) => { clearTimeout(timer.current); timer.current = window.setTimeout(go, ms) }
  useEffect(() => () => clearTimeout(timer.current), [])
  // On the start screen the train waits where it will come out: the far tunnel, or (reversed) the near one.
  useEffect(() => { if (phase === 'intro') train.current?.wait(startLength(dir, d.best[spanKey('forward')]), dir, best) }, [phase, dir, best, train, d.best])

  /** The train brings `n` digits. When each is up is in src/lib/memoryTime.ts. */
  const show = (n: number, way: Dir = dir) => { setLen(n); setInput(''); setMsg(''); setPhase('show'); train.current?.round(makeDigits(n), way) }

  const start = (way: Dir = dir) => {
    const n = startLength(way, d.best[spanKey('forward')])
    setDir(way); startedAt.current = performance.now(); maxOk.current = 0; xp.current = 0; setStrikes(0); setOut(null)
    train.current?.wait(n, way, d.best[spanKey(way)] ?? 0); show(n, way)
  }

  const check = () => {
    const s = train.current
    if (phase !== 'recall' || !s) return
    const ok = s.check(), was = chunks(expected(s.seq, dir)).join(' ')
    if (ok === null) return
    setPhase('feedback'); setMsg(ok ? 'Got it!' : `It was ${tiles ? was : [...expected(s.seq, dir)].join(' ')}`)
    if (ok) {
      maxOk.current = Math.max(maxOk.current, len); xp.current += len * 5
      setStrikes(0); wait(AFTER.right, () => show(len + 1))
    } else if (strikes + 1 >= 2) {
      const span = maxOk.current
      const record = span > 0 && setBest(spanKey(dir), span)
      const reward = completeOther('memory', { correct: span ? 1 : 0, attempted: 1, durationMs: performance.now() - startedAt.current, score: span, xp: xp.current, tag: dir })
      const offer = dir === 'forward' && offersChunks(getData())
      if (offer) unlockChunks()
      setOut({ reward, span, record, offer }); setStrikes(2)
      wait(tiles ? AFTER.chunks : AFTER.wrong, () => setPhase('done')) // see which wagon slipped first
    } else {
      setStrikes(s => s + 1)
      wait(tiles ? AFTER.chunks : AFTER.wrong, () => show(len))
    }
  }

  const press = (k: string) => {
    const s = train.current
    if (phase !== 'recall' || !s) return
    if (k === 'ok') check()
    else { if (k === 'del') s.del(); else s.type(k); setInput(s.typed) }
  }
  /** The run is over and the player has seen enough of the last train. */
  const results = () => { if (phase === 'feedback' && out) { clearTimeout(timer.current); setPhase('done') } }

  useEffect(() => {
    if (phase !== 'recall' && phase !== 'feedback') return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('del')
      else if (e.key === 'Enter') { e.preventDefault(); if (phase === 'recall') press('ok'); else results() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (phase === 'card') return (
    <div className="mx-auto max-w-md">
      <ChunkCard title={out?.offer ? `Stuck at ${d.best[spanKey('forward')]}? Try chunks` : 'Try chunks'} onTry={() => start('chunks')} onSkip={() => { setOut(null); setPhase('intro') }} />
    </div>
  )

  if (phase === 'done' && out && tiles) return (
    <Celebrate best={out.record} reward={out.reward} mood={out.record ? 'starstruck' : out.span >= 7 ? 'party' : out.span >= 5 ? 'proud' : 'encourage'} kicker={out.record ? 'NEW BEST IN CHUNKS!' : 'IN CHUNKS'}
      headline={`${out.span} digits`} sub="Next, the digits come one by one again. Group them in your head." onAgain={() => start('forward')} againLabel="Try it without threes"
      tiles={<>
        <PopTile label="THIS RUN" tone="sky">{out.span}</PopTile>
        <PopTile label="CHUNKS BEST" tone="sun">{d.best[spanKey('chunks')] ?? '—'}</PopTile>
        <PopTile label="FORWARD BEST" tone="lilac">{d.best[spanKey('forward')] ?? '—'}</PopTile>
      </>}>
      <Btn tone="sky" className="w-full" onClick={() => start('chunks')}>Chunks again</Btn>
    </Celebrate>
  )

  if (phase === 'done' && out) return (
    <Celebrate best={out.record} reward={out.reward} mood={out.record ? 'starstruck' : out.span >= 7 ? 'party' : out.span >= 5 ? 'proud' : 'encourage'} kicker={out.record ? 'NEW BEST SPAN!' : `YOUR SPAN · ${dir.toUpperCase()}`}
      headline={`${out.span} digits`} sub="Most adults hold 5 to 9 forwards." onAgain={() => start()}
      tiles={<>
        <PopTile label="SPAN" tone="lilac">{out.span}</PopTile>
        <PopTile label="BEST" tone="sun">{d.best[spanKey(dir)] ?? out.span}</PopTile>
        <PopTile label="MODE" tone="sky">{dir === 'forward' ? '→' : '←'}</PopTile>
      </>}>
      {out.offer && (
        <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26, delay: 0.6 }}>
          <Card tone="sun" className="flex items-center gap-3">
            <div className="flex-1"><div className="font-display text-xl font-bold">Stuck at {d.best[spanKey('forward')]}?</div><div className="font-semibold">There’s a trick for that.</div></div>
            <Btn onClick={() => setPhase('card')}>Show me</Btn>
          </Card>
        </motion.div>
      )}
    </Celebrate>
  )

  if (phase !== 'intro') return (
    <div className="mx-auto max-w-md select-none text-center">
      <div className="mb-3 flex items-center justify-between font-bold">
        <span className="rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]"><span className="num">{len}</span> digits · {tiles ? 'in threes' : dir === 'forward' ? 'in order' : 'reversed'}</span>
        <span className="flex gap-1">{[0, 1].map(i => <Icon key={i} name="heart" size={22} fill="currentColor" weight={0} className={i < 2 - strikes ? 'text-coral' : 'text-line'} />)}</span>
      </div>
      <TrainStage show={train} onTap={results} height="clamp(236px, calc(100svh - 440px), 330px)"
        label={phase === 'show' ? 'A toy train rides past with one digit on each wagon' : `${input.length} of ${len} wagons called back${input ? `: ${[...input].join(' ')}` : ''}`} />
      <p className={`my-2 min-h-7 text-lg font-bold ${phase === 'feedback' ? 'text-ink' : 'text-muted'}`} aria-live="polite">
        {phase === 'show' ? 'Remember the digits' : phase === 'feedback' ? msg : input ? '' : dir === 'backward' ? 'Last wagon first: type them backwards' : 'Type them in order'}
      </p>
      <div className={`grid grid-cols-3 gap-2.5 transition-opacity ${phase === 'recall' ? '' : 'opacity-40'}`}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
          <motion.button key={k} type="button" disabled={phase !== 'recall'} aria-label={k === 'del' ? 'Delete' : k === 'ok' ? 'Check' : k} whileTap={{ y: 5 }} onClick={() => press(k)}
            className={`num grid h-14 place-items-center rounded-2xl text-3xl font-bold [@media(min-height:720px)]:h-16 ${k === 'ok' ? 'bg-mint text-white shadow-[0_5px_0_#138a66]' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
            {k === 'del' ? <Icon name="del" /> : k === 'ok' ? <Icon name="check" weight={3} /> : k}
          </motion.button>
        ))}
      </div>
    </div>
  )

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Digit span" sub="Each digit rides past in a wagon. Remember them, then call the wagons back. Every right answer adds a wagon, and two misses in a row end the run."
        action={<HowToBtn onClick={help.show} />} />
      <TrainStage show={train} held={help.open} height="clamp(170px, 27svh, 230px)" label={dir === 'backward' ? 'A toy train waits to back out of a tunnel, last wagon first' : 'A toy train waits in a tunnel, engine first'} />
      <div className="my-4 flex justify-center"><Segmented value={dir} onChange={setDir} options={[{ v: 'forward', label: 'Forwards' }, { v: 'backward', label: 'Backwards' }, ...(d.chunks ? [{ v: 'chunks' as const, label: 'Chunks' }] : [])]} /></div>
      <Btn tone="mint" onClick={() => start()} className="mb-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      {tiles && <button type="button" onClick={() => { sfx.tap(); setPhase('card') }} className="mx-auto -mt-2 mb-4 block px-4 py-1 font-bold text-muted">What are chunks?</button>}
      <Card tone="orange" className="flex items-center gap-4">
        <Mascot mood="ready" size={90} />
        <div className="flex-1">
          <div className="font-bold opacity-80">Best span</div>
          {d.chunks
            ? <div className="mt-1 flex justify-between gap-2 text-center">{([['forward', 'forward'], ['backward', 'back'], ['chunks', 'chunks']] as const).map(([k, l]) => (
                <div key={k}><div className="num text-4xl font-bold">{d.best[spanKey(k)] ?? '—'}</div><div className="font-display font-bold">{l}</div></div>
              ))}</div>
            : <div className="num text-4xl font-bold">{d.best['span:forward'] ?? '—'} <span className="text-lg">forward</span> · {d.best['span:backward'] ?? '—'} <span className="text-lg">back</span></div>}
        </div>
      </Card>
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">Why this matters for mental math</h2>
        <div className="mt-2 space-y-2 font-semibold leading-relaxed text-body">
          <p>Working memory is the mental scratchpad where you keep partial results: the carry in 47 × 6, the running total in 368 + 457. Most adults hold about 5–9 digits forwards. Backwards is harder, because you hold the digits and rearrange them at the same time.</p>
          <p>Practice makes you better at the task you practise. The evidence that it raises general intelligence is weak. {d.chunks
            ? <>The useful habit is <b className="text-ink">chunking</b>: grouping digits into familiar pieces (like 19-84 or 365) so they take fewer slots. Try it here, and use it when you calculate.</>
            : 'What helps is a better way of holding the digits, and there’s one to find here once you get stuck.'}</p>
        </div>
      </Card>
      <AnimatePresence>{help.open && <MemoryHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
