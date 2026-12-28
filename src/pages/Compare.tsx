import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { makePair, type Pair } from '../lib/compare'
import { getData, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import { comboMult, xpForAnswer, type Reward } from '../lib/game'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

const SECONDS = 60
const fmt = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3))
type Side = 'left' | 'right'

export default function Compare() {
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [pair, setPair] = useState<Pair>(() => makePair(Math.random))
  const [left, setLeft] = useState(SECONDS * 1000)
  const [score, setScore] = useState({ right: 0, wrong: 0 })
  const [flash, setFlash] = useState<{ side: Side; ok: boolean; id: number } | null>(null)
  const [log, setLog] = useState<{ pair: Pair; ok: boolean }[]>([])
  const [out, setOut] = useState<{ reward: Reward; record: boolean } | null>(null)
  const live = useRef({ right: 0, wrong: 0, run: 0, best: 0, xp: 0, t: 0 })
  const [run, setRun] = useState(0)
  useImmersive(phase !== 'intro')

  const start = () => {
    live.current = { right: 0, wrong: 0, run: 0, best: 0, xp: 0, t: performance.now() }
    setScore({ right: 0, wrong: 0 }); setRun(0); setLog([]); setPair(makePair(Math.random)); setLeft(SECONDS * 1000); setPhase('play')
  }

  useEffect(() => {
    if (phase !== 'play') return
    const end = performance.now() + SECONDS * 1000
    const id = setInterval(() => {
      const ms = end - performance.now()
      setLeft(Math.max(0, ms))
      if (ms <= 0) {
        clearInterval(id)
        const s = live.current
        const net = s.right - s.wrong
        const record = net > 0 && setBest('compare', net)
        const reward = completeOther('compare', { correct: s.right, attempted: s.right + s.wrong, durationMs: SECONDS * 1000, score: net, xp: s.xp, bestCombo: s.best })
        setOut({ reward, record }); setPhase('done')
      }
    }, 100)
    return () => clearInterval(id)
  }, [phase])

  const choose = useCallback((side: Side) => {
    if (phase !== 'play') return
    const ok = side === 'left' ? pair.left.value > pair.right.value : pair.right.value > pair.left.value
    const L = live.current
    const now = performance.now()
    if (ok) { L.right++; L.run++; L.best = Math.max(L.best, L.run); L.xp += xpForAnswer(L.run, now - L.t); sfx.correct(L.run) }
    else { L.wrong++; L.run = 0; sfx.wrong(); buzz(120) }
    L.t = now
    setScore({ right: L.right, wrong: L.wrong }); setRun(L.run)
    setLog(l => [...l, { pair, ok }])
    setFlash({ side, ok, id: now })
    setPair(makePair(Math.random))
  }, [phase, pair])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phase === 'play' && (e.key === 'ArrowLeft' || e.key === 'a')) choose('left')
      if (phase === 'play' && (e.key === 'ArrowRight' || e.key === 'd')) choose('right')
      if (phase === 'intro' && e.key === 'Enter') start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (phase === 'play') {
    const mult = comboMult(run)
    return (
      <div className="mx-auto max-w-2xl select-none">
        <div className="mb-3 flex items-center justify-between font-bold">
          <span className="num flex items-center gap-1 rounded-full bg-card px-3 py-1 text-lg shadow-[0_3px_0_var(--color-side)]"><Icon name="timer" size={18} className="text-violet" />{Math.ceil(left / 1000)}s</span>
          <AnimatePresence mode="popLayout">
            {mult > 1 && <motion.span key={mult} initial={{ scale: 0 }} animate={{ scale: 1 }} className="rounded-full bg-orange px-3 py-1 font-display text-white shadow-[0_3px_0_#d6702e]">x{mult} COMBO</motion.span>}
          </AnimatePresence>
          <span className="num rounded-full bg-card px-3 py-1 text-lg shadow-[0_3px_0_var(--color-side)]"><span className="text-mint-d">{score.right}</span> · <span className="text-bad">{score.wrong}</span></span>
        </div>
        <div className="mb-6 h-4 overflow-hidden rounded-full bg-card shadow-inner"><div className="h-full rounded-full bg-gradient-to-r from-sky to-violet transition-[width] duration-100" style={{ width: `${(left / (SECONDS * 1000)) * 100}%` }} /></div>
        <p className="mb-4 text-center font-display text-2xl font-bold text-violet-d">Which is bigger?</p>
        <div className="grid grid-cols-2 gap-4">
          {(['left', 'right'] as const).map(side => {
            const f = flash?.side === side ? flash : null
            return (
              <motion.button key={side + pair[side].text} onClick={() => choose(side)} data-testid={`pick-${side}`}
                initial={{ scale: 0.7, opacity: 0, rotate: side === 'left' ? -6 : 6 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} whileTap={{ y: 6 }}
                transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                className={`num relative rounded-[28px] px-3 py-14 text-3xl font-bold text-white sm:text-4xl ${side === 'left' ? 'bg-sky shadow-[0_8px_0_#2a9fd6]' : 'bg-pink shadow-[0_8px_0_#d65a8a]'}`}>
                {pair[side].text}
                {f && <motion.span key={f.id} initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -50 }} transition={{ duration: 0.6 }} className={`absolute inset-x-0 top-2 text-2xl ${f.ok ? 'text-white' : 'text-[#5c0f30]'}`}>{f.ok ? '✓' : '✗'}</motion.span>}
              </motion.button>
            )
          })}
        </div>
        <p className="mt-6 text-center font-bold text-muted">Tap a side, or press ← →</p>
      </div>
    )
  }

  if (phase === 'done' && out) {
    const net = score.right - score.wrong
    const slips = log.filter(l => !l.ok)
    return (
      <Celebrate best={out.record} over reward={out.reward} mood={out.record ? 'starstruck' : net >= 15 ? 'party' : net > 5 ? 'proud' : 'encourage'} kicker={out.record ? 'NEW BEST!' : 'NET SCORE'} headline={net}
        sub={`best ${getData().best.compare ?? '—'}`} onAgain={start}
        tiles={<>
          <PopTile label="RIGHT" tone="mint">{score.right}</PopTile>
          <PopTile label="WRONG" tone="pink">{score.wrong}</PopTile>
          <PopTile label="BEST COMBO" tone="orange">{live.current.best}</PopTile>
        </>}>
        {slips.length > 0 && (
          <details className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
            <summary className="cursor-pointer font-display text-lg font-semibold">Where your estimate slipped ({slips.length})</summary>
            <ul className="mt-2 space-y-1 font-bold">
              {slips.slice(0, 8).map((l, i) => <li key={i} className="num flex justify-between gap-3"><span>{l.pair.left.text} vs {l.pair.right.text}</span><span className="text-muted">{fmt(l.pair.left.value)} vs {fmt(l.pair.right.value)}</span></li>)}
            </ul>
          </details>
        )}
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Bigger?" sub="Two expressions, close in value. Tap the bigger one, fast. Working it out exactly is too slow, so you have to estimate. Score = right − wrong, so guessing doesn't pay." />
      <div className="mb-4 grid grid-cols-2 gap-3">
        <div className="num rounded-3xl bg-sky py-8 text-center text-2xl font-bold text-white shadow-[0_6px_0_#2a9fd6]">23 × 27</div>
        <div className="num rounded-3xl bg-pink py-8 text-center text-2xl font-bold text-white shadow-[0_6px_0_#d65a8a]">25 × 25</div>
      </div>
      <Btn tone="mint" onClick={start} className="w-full py-4 text-2xl" autoFocus>START · {SECONDS}s</Btn>
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">Estimation tricks</h2>
        <ul className="mt-2 space-y-3 font-semibold leading-relaxed text-body">
          <li><b className="text-ink">Same sum?</b> When two numbers add to the same total, the product is biggest when they're equal. 25 × 25 = 625 beats 23 × 27 = 621, because (a−d)(a+d) = a² − d².</li>
          <li><b className="text-ink">Fractions:</b> compare each one to ½ or 1 first. If both are on the same side, cross-multiply: a/b vs c/d means compare a·d with c·b.</li>
          <li><b className="text-ink">Percentages:</b> round to friendly anchors. 18% of 150 is a bit under 20% of 150, which is 30.</li>
          <li><b className="text-ink">Powers and roots:</b> learn some landmarks. 2¹⁰ = 1024 ≈ 10³, and √n sits between the perfect squares on either side of n.</li>
        </ul>
        <p className="mt-3 font-bold text-muted">Best: <span className="num text-ink">{getData().best.compare ?? '—'}</span></p>
      </Card>
    </div>
  )
}
