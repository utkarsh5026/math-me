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
import { ChunkCard, TileShow, TileSlots } from '../components/MemoryPieces'
import { CHUNK, chunks, expected, makeDigits, offersChunks, spanKey, START, startLength, tilesRight, type Dir } from '../lib/memory'

const COLORS = ['#7b61ff', '#ff8fb8', '#22c493', '#ffa76b', '#6fd3ff', '#ffc83d']

/**
 * Digit span: a classic working-memory test. Digits flash one by one, then you
 * type them back (or reversed). Each success adds a digit; two misses in a row ends the run.
 * After a plateau the player unlocks Chunks, where the digits arrive in tiles of three.
 */
export default function Memory() {
  const d = useData()
  const [dir, setDir] = useState<Dir>('forward')
  const [phase, setPhase] = useState<'intro' | 'card' | 'show' | 'recall' | 'feedback' | 'done'>('intro')
  const [len, setLen] = useState(START)
  const [seq, setSeq] = useState('')
  const [pos, setPos] = useState(-1)
  const [input, setInput] = useState('')
  const [strikes, setStrikes] = useState(0)
  const [lastOk, setLastOk] = useState(false)
  const [out, setOut] = useState<{ reward: Reward; span: number; record: boolean; offer: boolean } | null>(null)
  const maxOk = useRef(0)
  const xp = useRef(0)
  const startedAt = useRef(0)
  useImmersive(phase !== 'intro' && phase !== 'card')
  const tiles = dir === 'chunks'

  const show = (n: number) => {
    setSeq(makeDigits(n)); setLen(n); setInput(''); setPos(-1); setPhase('show')
  }

  // Flash digits one at a time: 800ms on, 200ms gap. In Chunks a digit stays until its tile is full, at the same pace.
  useEffect(() => {
    if (phase !== 'show') return
    let i = -1
    const timers: number[] = []
    const step = () => {
      i++
      if (i >= seq.length) { setPos(-1); setPhase('recall'); return }
      setPos(i)
      if (tiles) {
        sfx.plink((i % CHUNK) * 2)
        if (i % CHUNK === CHUNK - 1 || i === seq.length - 1) sfx.snap()
      } else {
        sfx.tap()
        timers.push(window.setTimeout(() => setPos(-1), 800))
      }
      timers.push(window.setTimeout(step, 1000))
    }
    timers.push(window.setTimeout(step, 700))
    return () => timers.forEach(clearTimeout)
  }, [phase, seq, tiles])

  const start = (way: Dir = dir) => { setDir(way); startedAt.current = performance.now(); maxOk.current = 0; xp.current = 0; setStrikes(0); setOut(null); show(startLength(way, d.best[spanKey('forward')])) }

  const check = () => {
    if (phase !== 'recall' || !input) return
    const ok = input === expected(seq, dir)
    setLastOk(ok)
    if (ok) {
      maxOk.current = Math.max(maxOk.current, len); xp.current += len * 5
      setStrikes(0); setPhase('feedback'); sfx.correct(len - START + 1)
      setTimeout(() => show(len + 1), 900)
    } else if (strikes + 1 >= 2) {
      const span = maxOk.current
      const record = span > 0 && setBest(spanKey(dir), span)
      const reward = completeOther('memory', { correct: span ? 1 : 0, attempted: 1, durationMs: performance.now() - startedAt.current, score: span, xp: xp.current, tag: dir })
      const offer = dir === 'forward' && offersChunks(getData())
      if (offer) unlockChunks()
      sfx.wrong(); setOut({ reward, span, record, offer })
      if (tiles) { setStrikes(2); setPhase('feedback'); buzz(150); setTimeout(() => setPhase('done'), 2000) } // see which tile slipped first
      else setPhase('done')
    } else {
      setStrikes(s => s + 1); setPhase('feedback'); sfx.wrong(); buzz(150)
      setTimeout(() => show(len), tiles ? 2000 : 1500)
    }
  }

  /** Tiles have a place for each digit, so there is nowhere to type more. */
  const type = (k: string) => setInput(x => (tiles && x.length >= seq.length ? x : x + k))

  useEffect(() => {
    if (phase !== 'recall') return
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) type(e.key)
      else if (e.key === 'Backspace') setInput(x => x.slice(0, -1))
      else if (e.key === 'Enter') check()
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
      headline={`${out.span} digits`} sub="Next, the digits come one by one again. Group them in your head." onAgain={() => start('forward')} againLabel="Try it without tiles"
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
        <span className="rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]"><span className="num">{len}</span> digits · {tiles ? <><span className="num">{chunks(seq).length}</span> chunks</> : dir === 'forward' ? 'in order' : 'reversed'}</span>
        <span className="flex gap-1">{[0, 1].map(i => <Icon key={i} name="heart" size={22} fill="currentColor" weight={0} className={i < 2 - strikes ? 'text-coral' : 'text-line'} />)}</span>
      </div>
      <div className={`relative grid ${tiles ? 'min-h-64' : 'h-64'} place-items-center overflow-hidden rounded-[32px] bg-card shadow-[0_6px_0_var(--color-side)]`}>
        {phase === 'show' && tiles && <>{pos < 0 && <Mascot mood="memorize" size={90} />}<TileShow key={seq} seq={seq} pos={pos} /></>}
        {phase === 'show' && !tiles && (
          <>
            <div className="absolute inset-x-0 top-4 flex justify-center gap-1.5">{[...seq].map((_, i) => <span key={i} className={`size-2.5 rounded-full ${i <= pos ? 'bg-violet' : 'bg-line'}`} />)}</div>
            <AnimatePresence mode="popLayout">
              {pos >= 0 && <motion.div key={pos} initial={{ scale: 0.2, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} exit={{ scale: 1.6, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="num text-[9rem] font-bold leading-none" style={{ color: COLORS[pos % COLORS.length] }}>{seq[pos]}</motion.div>}
            </AnimatePresence>
            {pos < 0 && <Mascot mood="memorize" size={90} />}
          </>
        )}
        {phase === 'recall' && tiles && <div className="px-3 py-5"><p className="mb-4 font-bold text-muted">Type them in order</p><TileSlots seq={seq} input={input} /></div>}
        {phase === 'feedback' && tiles && (
          <div className="px-3 py-5">
            <div className="flex items-center justify-center gap-2">
              <Mascot mood={lastOk ? 'correct' : 'oops'} rest={lastOk ? 'idle' : 'worried'} size={64} />
              <div className={`font-display text-2xl font-bold ${lastOk ? 'text-mint-d' : 'text-bad'}`}>{lastOk ? 'Got it!' : tilesRight(seq, input).filter(r => !r).length === 1 ? 'This one slipped' : 'These slipped'}</div>
            </div>
            <div className="mt-4"><TileSlots seq={seq} input={input} check /></div>
          </div>
        )}
        {phase === 'recall' && !tiles && (
          <div className="w-full px-6">
            <p className="mb-3 font-bold text-muted">Type them {dir === 'backward' ? 'in reverse order' : 'in order'}</p>
            <div className="num flex min-h-20 flex-wrap items-center justify-center gap-1.5 text-5xl font-bold" data-testid="recall">
              {[...input].map((c, i) => <motion.span key={i} initial={{ y: -20, scale: 0.5 }} animate={{ y: 0, scale: 1 }} style={{ color: COLORS[i % COLORS.length] }}>{c}</motion.span>)}
              <span className="h-12 w-1 animate-pulse rounded bg-violet" />
            </div>
          </div>
        )}
        {phase === 'feedback' && !tiles && (
          <motion.div initial={{ scale: 0.5 }} animate={{ scale: 1 }}>
            <Mascot mood={lastOk ? 'correct' : 'oops'} rest={lastOk ? 'idle' : 'worried'} size={100} />
            <div className={`font-display text-3xl font-bold ${lastOk ? 'text-mint-d' : 'text-bad'}`}>{lastOk ? 'Got it!' : 'Not quite'}</div>
            {!lastOk && <div className="num mt-1 text-lg font-bold text-muted">it was {expected(seq, dir)}</div>}
          </motion.div>
        )}
      </div>
      {phase === 'recall' && (
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
            <motion.button key={k} whileTap={{ y: 5 }} onClick={() => { sfx.tap(); if (k === 'del') setInput(x => x.slice(0, -1)); else if (k === 'ok') check(); else type(k) }}
              className={`num grid h-16 place-items-center rounded-2xl text-3xl font-bold ${k === 'ok' ? 'bg-mint text-white shadow-[0_5px_0_#138a66]' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
              {k === 'del' ? <Icon name="del" /> : k === 'ok' ? <Icon name="check" weight={3} /> : k}
            </motion.button>
          ))}
        </div>
      )}
    </div>
  )

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Digit span" sub="Digits flash one at a time. Hold them in mind, then type them back. Each success adds a digit. Two misses in a row ends the run." />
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
      <div className="mt-4 flex justify-center"><Segmented value={dir} onChange={setDir} options={[{ v: 'forward', label: 'Forwards' }, { v: 'backward', label: 'Backwards' }, ...(d.chunks ? [{ v: 'chunks' as const, label: 'Chunks' }] : [])]} /></div>
      <Btn tone="mint" onClick={() => start()} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
      {tiles && <button type="button" onClick={() => { sfx.tap(); setPhase('card') }} className="mx-auto mt-4 block px-4 py-1 font-bold text-muted">What are chunks?</button>}
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">Why this matters for mental math</h2>
        <div className="mt-2 space-y-2 font-semibold leading-relaxed text-body">
          <p>Working memory is the mental scratchpad where you keep partial results: the carry in 47 × 6, the running total in 368 + 457. Most adults hold about 5–9 digits forwards. Backwards is harder, because you hold the digits and rearrange them at the same time.</p>
          <p>Practice makes you better at the task you practise. The evidence that it raises general intelligence is weak. {d.chunks
            ? <>The useful habit is <b className="text-ink">chunking</b>: grouping digits into familiar pieces (like 19-84 or 365) so they take fewer slots. Try it here, and use it when you calculate.</>
            : 'What helps is a better way of holding the digits, and there’s one to find here once you get stuck.'}</p>
        </div>
      </Card>
    </div>
  )
}
