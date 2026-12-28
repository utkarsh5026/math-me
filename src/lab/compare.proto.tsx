import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Pal } from '../components/Pal'
import { isClose, makePair, tipMotion, tipOf, type Pair } from '../lib/compare'
import { getData } from '../lib/storage'

/**
 * Bigger?, three looks for the same answer (Kirti: "we can make it much
 * better"). Every look plays on the real pairs from src/lib/compare.ts and acts
 * out the same facts: which side really was heavier, how far apart they were,
 * whether it was close, whether you were right, and your streak.
 *
 * - Seesaw pals: two characters on a playground seesaw hold the sums up. The
 *   heavy one sinks; on a clear win the light one is flung up and drops back.
 * - Candy scales: brass scales on a table with the sums on candy jars. A slam
 *   shakes the table and spills sweets; a close call wobbles before it settles.
 * - Tug of war: two pullers with the sums on their shirts, Pi refereeing. The
 *   ribbon moves toward the heavier side by the gap; a clear win pulls the other
 *   over, a close one is a long strain.
 *
 * Fake play only: nothing is saved and no XP is given. Sounds are a local
 * helper in sound.ts's style and move into `sfx` for the look that is picked.
 */

type PanSide = 'left' | 'right'
interface Tip { id: number; heavy: PanSide; ok: boolean; tip: number; close: boolean; run: number }
type LookProps = { pair: Pair; tip: Tip | null; onPick: (s: PanSide) => void }

// ---------- sounds, in the style of src/lib/sound.ts ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())
const soundOn = () => { try { return getData().sound } catch { return false } }
function tone(f: number, at: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!soundOn()) return
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(at: number, dur: number, vol: number) {
  if (!soundOn()) return
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + at
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(140, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** The answer itself, the same in every look: a chime that climbs with the streak, or a low buzz. */
function answer(ok: boolean, run: number) {
  if (ok) { const b = 520 * 2 ** (Math.min(run, 12) / 12); tone(b, 0, 0.12, 'triangle'); tone(b * 1.5, 0.06, 0.14, 'triangle', 0.1) }
  else { tone(180, 0, 0.18, 'square', 0.07); tone(140, 0.09, 0.22, 'square', 0.07) }
}
const thud = (at: number, t: number, run: number) => { const s = Math.min(run, 10); tone(170 - 5 * s - 30 * t, at, 0.16 + 0.1 * t, 'sine', 0.12 + 0.14 * t + 0.012 * s, 55); if (t > 0.5) hiss(at, 0.1, 0.06 + 0.12 * t) }
const SOUND: Record<Look, (t: Tip, land: number) => void> = {
  /** Seesaw: a wooden creak on the way, a bump, and on a clear win a springy boing as the light pal flies. */
  seesaw: (t, land) => { tone(150, 0, land, 'sawtooth', 0.02, 110); thud(land, t.tip, t.run); if (t.tip > 0.5) tone(300, land, 0.3, 'sine', 0.08, 900) },
  /** Candy: a heavy thud and, on a slam, sweets clattering out a few notes apart; a close one ticks as it wobbles. */
  candy: (t, land) => {
    thud(land, t.tip, t.run)
    if (t.tip > 0.5) [1900, 2300, 1700, 2600, 2100].forEach((f, i) => tone(f, land + 0.05 + i * 0.05, 0.05, 'triangle', 0.05))
    if (t.close) [0, 0.18, 0.34].forEach(a => tone(900, land + a, 0.04, 'triangle', 0.05))
  },
  /** Tug: the rope groans the whole way; a clear win ends in a whoosh and a flop. */
  tug: (t, land) => {
    tone(120, 0, land + 0.1, 'sawtooth', 0.03, 95)
    if (t.tip > 0.5) { hiss(land, 0.18, 0.12); tone(240, land + 0.12, 0.12, 'sine', 0.16, 90) } else tone(420, land, 0.06, 'triangle', 0.06)
  },
}

/** Down for the landing plus the hold, then level again. */
function useDown(tip: Tip | null) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    if (!tip) return
    setDown(true)
    const m = tipMotion(tip.tip, tip.close)
    const t = window.setTimeout(() => setDown(false), (m.land + m.hold) * 1000)
    return () => clearTimeout(t)
  }, [tip])
  return down
}
const sign = (t: Tip | null) => (t?.heavy === 'right' ? 1 : -1)
const fall = (t: Tip) => { const m = tipMotion(t.tip, t.close); return t.tip > 0.5 ? { duration: m.land, ease: 'easeIn' as const } : { duration: m.land, ease: 'easeOut' as const } }
const BACK = { type: 'spring' as const, stiffness: 220, damping: 15 }

/** The two halves of a look, one tap each, so a moving piece never costs a point. */
function Halves({ pair, onPick }: { pair: Pair; onPick: (s: PanSide) => void }) {
  return <>{(['left', 'right'] as const).map(s => (
    <button key={s} type="button" aria-label={`${s} side: ${pair[s].text}`} onClick={() => onPick(s)}
      className={`absolute inset-y-0 z-20 w-1/2 rounded-3xl outline-offset-[-4px] focus-visible:outline-4 focus-visible:outline-violet ${s === 'left' ? 'left-0' : 'right-0'}`} />
  ))}</>
}
/** A sum that drops in when the pair changes. */
function Sum({ text, className = '' }: { text: string; className?: string }) {
  return (
    <AnimatePresence initial={false} mode="popLayout">
      <motion.span key={text} initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0, transition: { duration: 0.12 } }}
        transition={{ type: 'spring', stiffness: 700, damping: 32 }} className={`num block whitespace-nowrap font-bold ${text.length > 8 ? 'text-base sm:text-xl' : 'text-xl sm:text-2xl'} ${className}`}>{text}</motion.span>
    </AnimatePresence>
  )
}

// ---------- A. Seesaw pals ----------
function SeesawPals({ pair, tip, onPick }: LookProps) {
  const down = useDown(tip), s = sign(tip), m = tip && tipMotion(tip.tip, tip.close)
  const angle = down && m ? s * m.angle * 1.2 : 0
  const fling = (side: PanSide) => down && tip && tip.ok && tip.tip > 0.5 && side !== tip.heavy
  return (
    <div className="relative mx-auto h-[270px] w-full max-w-[520px]">
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2" style={{ borderLeft: '30px solid transparent', borderRight: '30px solid transparent', borderBottom: '46px solid var(--color-violet)' }} />
      <motion.div className="absolute bottom-[44px] left-[6%] h-4 w-[88%] rounded-full" style={{ background: 'linear-gradient(#ffa76b, #d6702e)', boxShadow: '0 3px 0 rgba(0,0,0,.15)' }}
        animate={{ rotate: angle }} transition={down && tip ? fall(tip) : BACK}>
        {(['left', 'right'] as const).map(side => (
          <motion.div key={side} className={`absolute bottom-full flex w-[42%] flex-col items-center ${side === 'left' ? 'left-0' : 'right-0'}`}
            animate={{ rotate: -angle, y: fling(side) ? [0, -80, 0] : 0 }}
            transition={fling(side) ? { y: { duration: 0.7, times: [0, 0.4, 1], ease: ['easeOut', 'easeIn'] }, rotate: fall(tip!) } : down && tip ? fall(tip) : BACK}>
            <div className={`mb-1 rounded-2xl border-4 bg-card px-2 py-1.5 text-ink shadow-[0_4px_0_var(--color-side)] ${side === 'left' ? 'border-sky' : 'border-pink'}`}><Sum text={pair[side].text} /></div>
            <div className="h-6 w-0.5 bg-muted" />
            <Pal to={side === 'left' ? 'bigger-lefty' : 'bigger-righty'} tone={side === 'left' ? 'sky' : 'pink'} size={64}
              mood={!down || !tip ? 'awake' : fling(side) ? 'fall' : side === tip.heavy ? 'found' : 'look'} />
          </motion.div>
        ))}
      </motion.div>
      <Halves pair={pair} onPick={onPick} />
    </div>
  )
}

// ---------- B. Candy scales ----------
const CANDY = ['#ff8fb8', '#ffc83d', '#6fd3ff', '#22c493', '#b49cff', '#ffa76b']
function CandyScales({ pair, tip, onPick }: LookProps) {
  const down = useDown(tip), s = sign(tip), m = tip && tipMotion(tip.tip, tip.close)
  const to = down && m ? s * m.angle : 0
  const slam = !!tip && tip.tip > 0.5
  const rot = down && tip?.close ? [0, to * 1.6, to * 0.4, to * 1.2, to] : to
  const trans = down && tip ? (tip.close ? { duration: (m!.land + 0.4), ease: 'easeInOut' as const } : fall(tip)) : BACK
  return (
    <motion.div className="relative mx-auto h-[270px] w-full max-w-[520px]" key={slam && down ? tip!.id : 'still'}
      animate={slam && down ? { x: [0, 0, -7, 6, -3, 0] } : { x: 0 }} transition={{ duration: m ? m.land + 0.25 : 0.2, times: m ? [0, m.land / (m.land + 0.25), 0.8, 0.88, 0.95, 1] : undefined }}>
      <div className="absolute inset-x-[4%] bottom-0 h-7 rounded-xl bg-[#c98a4b] shadow-[0_5px_0_#8f5a2b]" />
      <div className="absolute bottom-7 left-1/2 h-[178px] w-3 -translate-x-1/2 rounded-full bg-sun shadow-[inset_-3px_0_0_#d99a00]" />
      <div className="absolute bottom-7 left-1/2 h-3 w-20 -translate-x-1/2 rounded-full bg-[#d99a00]" />
      <motion.div className="absolute left-[16%] top-[64px] h-3 w-[68%] rounded-full bg-sun shadow-[0_3px_0_#d99a00]" animate={{ rotate: rot }} transition={trans}>
        {(['left', 'right'] as const).map(side => (
          <motion.div key={side} className="absolute top-full flex w-[56%] flex-col items-center" style={{ left: side === 'left' ? '-28%' : '72%', originY: 0 }}
            animate={{ rotate: Array.isArray(rot) ? rot.map(r => -r) : -rot }} transition={trans}>
            <svg viewBox="0 0 100 96" className="h-[96px] w-[92%]" preserveAspectRatio="none" aria-hidden="true"><path d="M50 0L4 96M50 0L96 96" stroke="#d99a00" strokeWidth="2" vectorEffect="non-scaling-stroke" fill="none" /></svg>
            <div className="h-2.5 w-full rounded-full bg-sun shadow-[0_3px_0_#d99a00]" />
            {/* The jar sits in the pan, so it is drawn above it. */}
            <div className="relative -mt-[86px] mb-[10px] flex h-[76px] w-[86%] flex-col items-center">
              <div className="h-3 w-[70%] rounded-t-lg bg-lilac" />
              <div className="grid w-full flex-1 place-items-center rounded-2xl border-2 border-white/70 text-ink" style={{ background: side === 'left' ? 'color-mix(in srgb, var(--color-sky) 35%, var(--color-card))' : 'color-mix(in srgb, var(--color-pink) 35%, var(--color-card))' }}>
                <Sum text={pair[side].text} />
              </div>
            </div>
            {slam && down && side === tip!.heavy && CANDY.map((c, i) => (
              <motion.span key={`${tip!.id}-${i}`} className="absolute top-[86px] size-3 rounded-full" style={{ background: c }}
                initial={{ x: 0, y: 0, opacity: 0 }} animate={{ x: (i - 2.5) * 22, y: [0, -40 - (i % 3) * 14, 70], opacity: [0, 1, 1, 0] }}
                transition={{ delay: m!.land, duration: 0.7, ease: 'easeOut' }} />
            ))}
          </motion.div>
        ))}
      </motion.div>
      <Halves pair={pair} onPick={onPick} />
    </motion.div>
  )
}

// ---------- C. Tug of war ----------
function TugOfWar({ pair, tip, onPick }: LookProps) {
  const down = useDown(tip), s = sign(tip)
  const pull = down && tip ? s * (14 + 90 * tip.tip) : 0
  const trans = down && tip ? fall(tip) : BACK
  const over = (side: PanSide) => down && tip && tip.tip > 0.5 && side !== tip.heavy
  return (
    <div className="relative mx-auto h-[270px] w-full max-w-[520px] overflow-hidden">
      <div className="absolute inset-x-0 bottom-0 h-12 rounded-t-3xl bg-mint/40" />
      <div className="absolute bottom-0 left-1/2 h-14 w-1.5 -translate-x-1/2 rounded-full bg-white/80" />
      <motion.div className="absolute inset-x-0 bottom-[96px]" animate={{ x: pull }} transition={trans}>
        <div className="mx-[6%] h-2 rounded-full" style={{ background: 'repeating-linear-gradient(90deg, #d6a46b 0 10px, #b9844a 10px 20px)' }} />
        <motion.div className="absolute left-1/2 top-[-10px] h-7 w-3 -translate-x-1/2 rounded-sm bg-coral" animate={down && tip?.close ? { rotate: [0, -12, 12, -8, 0] } : { rotate: 0 }} transition={{ duration: 0.6 }} />
        {(['left', 'right'] as const).map(side => (
          <motion.div key={side} className={`absolute top-[-58px] flex flex-col items-center ${side === 'left' ? 'left-[2%]' : 'right-[2%]'}`}
            animate={{ rotate: over(side) ? (side === 'left' ? 70 : -70) : down && tip ? (side === tip.heavy ? (side === 'left' ? -18 : 18) : (side === 'left' ? 12 : -12)) : (side === 'left' ? -8 : 8), y: over(side) ? 46 : 0 }}
            transition={over(side) ? { duration: 0.35, delay: tipMotion(tip!.tip, tip!.close).land, ease: 'easeIn' } : trans} style={{ originY: 1 }}>
            <Pal to={side === 'left' ? 'bigger-lefty' : 'bigger-righty'} tone={side === 'left' ? 'sky' : 'pink'} size={58}
              mood={!down || !tip ? 'awake' : over(side) ? 'fall' : side === tip.heavy ? 'found' : 'look'} />
            <div className={`-mt-1 rounded-xl px-2 py-1 text-white shadow-[0_4px_0_var(--color-side)] ${side === 'left' ? 'bg-sky' : 'bg-pink'}`}><Sum text={pair[side].text} /></div>
          </motion.div>
        ))}
      </motion.div>
      <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2"><Mascot mood={down && tip ? (tip.close ? 'aha' : 'idle') : 'focus'} size={52} /></div>
      <Halves pair={pair} onPick={onPick} />
    </div>
  )
}

type Look = 'seesaw' | 'candy' | 'tug'
const LOOKS: Record<Look, (p: LookProps) => React.ReactElement> = { seesaw: SeesawPals, candy: CandyScales, tug: TugOfWar }

/** Fixed pairs for the moment buttons, so each big moment can be seen on demand. */
const MOMENTS: Record<string, Pair> = {
  clear: { left: { text: '2^10', value: 1024 }, right: { text: '30 × 31', value: 930 } },
  close: { left: { text: '62%', value: 0.62 }, right: { text: '5/8', value: 0.625 } },
  middle: { left: { text: '18% of 150', value: 27 }, right: { text: '45% of 62', value: 27.9 } },
}

export default function CompareProto() {
  const [look, setLook] = useState<Look>('seesaw')
  const [pair, setPair] = useState<Pair>(() => makePair(Math.random))
  const [tip, setTip] = useState<Tip | null>(null)
  const [score, setScore] = useState({ right: 0, wrong: 0, run: 0 })
  const [pi, piReact] = usePi('focus')
  const runRef = useRef(0)

  /** Act out one answer to `p`, picked on `side`, then deal the next pair. */
  const play = useCallback((p: Pair, side: PanSide, run?: number) => {
    const heavy: PanSide = p.left.value > p.right.value ? 'left' : 'right', ok = side === heavy
    runRef.current = run ?? (ok ? runRef.current + 1 : 0)
    const t: Tip = { id: performance.now(), heavy, ok, tip: tipOf(p), close: isClose(p), run: runRef.current }
    answer(ok, t.run); SOUND[look](t, tipMotion(t.tip, t.close).land)
    piReact(ok ? (t.close ? 'impressed' : 'correct') : 'oops')
    setScore(s => ({ right: s.right + (ok ? 1 : 0), wrong: s.wrong + (ok ? 0 : 1), run: runRef.current }))
    setTip(t); setPair(makePair(Math.random))
  }, [look, piReact])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft') play(pair, 'left'); if (e.key === 'ArrowRight') play(pair, 'right') }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const Stage = LOOKS[look]
  const heavyOf = (p: Pair): PanSide => (p.left.value > p.right.value ? 'left' : 'right')
  const lightOf = (p: Pair): PanSide => (heavyOf(p) === 'left' ? 'right' : 'left')
  return (
    <div className="mx-auto max-w-2xl select-none">
      <PageTitle title="Bigger? looks" sub="Three ways to act out how close it really was. Tap a side (or ← →) on real pairs, or use the buttons to jump to each moment." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={look} onChange={l => { setLook(l); setTip(null) }} options={[{ v: 'seesaw', label: 'Seesaw pals' }, { v: 'candy', label: 'Candy scales' }, { v: 'tug', label: 'Tug of war' }]} />
      </div>
      <div className="mb-1 flex items-center justify-between font-bold">
        {look !== 'tug' ? <Mascot {...pi} combo={score.run >= 3 ? Math.min(4, Math.floor(score.run / 3) + 1) : 1} size={48} /> : <span />}
        <span className="num rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]"><span className="text-mint-d">{score.right}</span> · <span className="text-bad">{score.wrong}</span> · streak {score.run}</span>
      </div>
      <p className="mb-1 text-center font-display text-2xl font-bold text-violet-d">Which is heavier?</p>
      <Stage pair={pair} tip={tip} onPick={side => play(pair, side)} />
      <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Btn tone="mint" onClick={() => play(MOMENTS.clear, heavyOf(MOMENTS.clear))}>Clear win</Btn>
        <Btn tone="sky" onClick={() => play(MOMENTS.close, heavyOf(MOMENTS.close))}>Close call</Btn>
        <Btn tone="coral" onClick={() => play(MOMENTS.middle, lightOf(MOMENTS.middle))}>Wrong</Btn>
        <Btn tone="orange" onClick={() => play(MOMENTS.clear, heavyOf(MOMENTS.clear), 8)}>Streak ×8</Btn>
      </div>
    </div>
  )
}
