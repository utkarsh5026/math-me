import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import confetti from 'canvas-confetti'
import type { Problem } from '../lib/problems'
import type { Answer, DrillResult } from '../lib/play'
import { comboMult, FAST_MS, toNextMult, xpForAnswer } from '../lib/game'
import { digit, drillSound, RINGS, type Cue, type Place } from '../lib/drillSound'
import { buzz } from '../lib/sound'
import DrillScene from './DrillScene'
import Mascot, { usePi } from './Mascot'
import type { MakeScene, SceneEvents } from './runStrip'
import { useRoomy } from './useRoomy'
import { Icon } from './icons'

export type { Answer, DrillResult }

interface Props {
  /** Supplies the next problem; return null when there are no more. */
  next: () => Problem | null
  /** Countdown length. Omit for an untimed drill. */
  seconds?: number
  /** Stop after this many answers. */
  count?: number
  /** Survival: start with this many hearts; a miss costs one; zero ends the game. */
  lives?: number
  onAnswer?: (a: Answer) => void
  /** `rang` when the strip has already sounded the end of the run, so the results screen shouldn't. */
  onDone: (r: DrillResult, rang: boolean) => void
  /** What the strip is made of, which is how the answers sound. */
  place: Place
  /** Small label in the chip row (e.g. current level). */
  status?: ReactNode
  /** Show an "End game" button (for endless modes). */
  endable?: boolean
  /** Ask next() again when it repeats the problem just shown. Off for fixed sequences. */
  avoidRepeat?: boolean
  /** Where the X button goes. */
  quitTo?: string
  /** The strip above the question where the answers happen (`plainStrip`, or a mode's own). Drill only tells it what was scored. */
  scene?: MakeScene
  /** The whole level you're on, for a strip that shows it. */
  level?: number
  /** Milliseconds a strip keeps the screen after the last answer, for its finish. Only a run that came to its own end has one, not one stopped by hand. The clock has stopped by then, and a tap or a key skips it. */
  outro?: number
}

const REVEAL_MS = 1400
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

interface Floater { id: number; text: string; color: string }

/**
 * The core game loop.
 *
 * Typing the right number scores instantly (no Enter), so speed is limited only
 * by thinking. Consecutive correct answers build a combo: x2 at 3, x3 at 6,
 * x4 at 10, and each answer's XP is multiplied by it. A miss (Enter on a wrong
 * value, or Skip) breaks the combo, shows the answer, and goes to the review deck.
 */
export default function Drill({ next, seconds, count, lives, onAnswer, onDone, place, status, endable, avoidRepeat = true, quitTo = '/', scene, level, outro = 0 }: Props) {
  const [problem, setProblem] = useState<Problem | null>(null)
  const [idx, setIdx] = useState(0)
  const [input, setInput] = useState('')
  const [reveal, setReveal] = useState<null | { given: string }>(null)
  const [left, setLeft] = useState(seconds ? seconds * 1000 : 0)
  const [run, setRun] = useState(0)
  const [xp, setXp] = useState(0)
  const [hearts, setHearts] = useState(lives ?? 0)
  // Pi watches you work, and gets nervous with under 10 s or one heart left.
  const lastHeart = lives !== undefined && lives > 1 && hearts === 1
  const [pi, react] = usePi((seconds && left < 10000) || lastHeart ? 'nervous' : 'focus')
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [burst, setBurst] = useState<number | null>(null)
  const [pressed, setPressed] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const card = useAnimationControls()
  const answers = useRef<Answer[]>([])
  const bestCombo = useRef(0)
  const startedAt = useRef(performance.now())
  const shownAt = useRef(performance.now())
  const finished = useRef(false)
  const lastText = useRef('')
  const floaterId = useRef(0)
  const strip = useRef<SceneEvents>(null)
  const roomy = useRoomy()
  const make = roomy ? scene : undefined
  useEffect(() => { if (level !== undefined) strip.current?.level(level) }, [level, make])
  // A strip that turns up in the middle of a run hears how many hearts are left.
  useEffect(() => { if (lives !== undefined) strip.current?.heart(live.current.hearts) }, [lives, make])
  const sound = useMemo(() => drillSound(place), [place])
  const rang = useRef(false)
  const hear = useCallback((c: Cue) => { if (RINGS.includes(c)) rang.current = true; sound.cue(c, live.current.run) }, [sound])
  const wait = make ? outro : 0
  const props = useRef({ next, onAnswer, onDone, count, avoidRepeat, wait })
  props.current = { next, onAnswer, onDone, count, avoidRepeat, wait }
  const live = useRef({ run, xp, hearts })
  live.current = { run, xp, hearts }

  const finish = useCallback((complete = false) => {
    if (finished.current) return
    finished.current = true
    setDone(true)
    const result: DrillResult = {
      answers: answers.current, durationMs: performance.now() - startedAt.current,
      bestCombo: bestCombo.current, xp: live.current.xp, livesLeft: lives === undefined ? undefined : live.current.hearts,
    }
    const leave = () => { if (ending.current) { ending.current = null; props.current.onDone(result, rang.current) } }
    ending.current = leave
    if (complete && props.current.wait) setTimeout(leave, props.current.wait)
    else leave()
  }, [lives])
  const ending = useRef<(() => void) | null>(null)
  // Leaving early still counts the run.
  useEffect(() => () => ending.current?.(), [])
  useEffect(() => {
    if (!done || !props.current.wait) return
    const skip = () => ending.current?.()
    // Not the tap that gave the last answer.
    const id = setTimeout(() => { window.addEventListener('pointerdown', skip); window.addEventListener('keydown', skip) }, 350)
    return () => { clearTimeout(id); window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip) }
  }, [done])

  const advance = useCallback(() => {
    const { count, next, avoidRepeat } = props.current
    if (count !== undefined && answers.current.length >= count) return finish(true)
    let p = next()
    for (let tries = 0; avoidRepeat && p && p.text === lastText.current && tries < 8; tries++) p = next()
    if (!p) return finish(true)
    lastText.current = p.text
    setProblem(p)
    setIdx(i => i + 1)
    setInput('')
    setReveal(null)
    shownAt.current = performance.now()
  }, [finish])

  const began = useRef(false)
  useEffect(() => {
    if (began.current) return // StrictMode runs effects twice in dev; start once
    began.current = true
    startedAt.current = performance.now()
    advance()
  }, [advance])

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

  const float = (text: string, color: string) => {
    const id = ++floaterId.current
    setFloaters(f => [...f, { id, text, color }])
    setTimeout(() => setFloaters(f => f.filter(x => x.id !== id)), 900)
  }

  const correct = useCallback((given: string) => {
    if (!problem) return
    const ms = performance.now() - shownAt.current
    const newRun = live.current.run + 1
    const gained = xpForAnswer(newRun, ms)
    const a: Answer = { problem, correct: true, ms, given, xp: gained }
    answers.current.push(a)
    props.current.onAnswer?.(a)
    bestCombo.current = Math.max(bestCombo.current, newRun)
    live.current.xp += gained // so finish() sees it even before React re-renders
    live.current.run = newRun
    setRun(newRun)
    setXp(x => x + gained)
    sound.right(newRun, ms < FAST_MS)
    float(`+${gained}`, comboMult(newRun) > 1 ? '#d6702e' : '#138a66')
    if (comboMult(newRun) > comboMult(newRun - 1)) {
      setBurst(comboMult(newRun))
      setTimeout(() => setBurst(null), 1100)
      confetti({ particleCount: 40 + 20 * comboMult(newRun), spread: 70, origin: { y: 0.45 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })
      react('cheer')
    } else {
      react(ms < FAST_MS ? 'impressed' : 'correct')
    }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    strip.current?.leap(newRun)
    advance()
  }, [problem, advance, card, react, sound])

  const miss = useCallback((given: string) => {
    if (!problem || reveal || finished.current) return
    const a: Answer = { problem, correct: false, ms: performance.now() - shownAt.current, given, xp: 0 }
    answers.current.push(a)
    props.current.onAnswer?.(a)
    sound.miss(comboMult(live.current.run) > 1)
    buzz()
    live.current.run = 0
    setRun(0)
    setReveal({ given })
    strip.current?.stumble()
    card.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    let dead = false
    if (lives !== undefined) {
      const h = live.current.hearts - 1
      live.current.hearts = h
      setHearts(h)
      strip.current?.heart(h)
      dead = h <= 0
    }
    react(dead ? 'deflated' : given ? 'oops' : 'shrug')
    setTimeout(() => {
      if (finished.current) return
      if (dead) finish()
      else advance()
    }, REVEAL_MS)
  }, [problem, reveal, advance, finish, card, lives, react, sound])

  const type = useCallback((v: string) => {
    if (reveal || !problem || finished.current) return
    const clean = v.replace(/[^\d]/g, '').slice(0, 9)
    setInput(clean)
    if (clean !== '' && Number(clean) === problem.answer) correct(clean)
  }, [reveal, problem, correct])

  // Physical keyboard: digits, Backspace, Enter (check), Escape (skip).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      let k: string | null = null
      if (/^\d$/.test(e.key)) { type(input + e.key); k = e.key }
      else if (e.key === 'Backspace') { type(input.slice(0, -1)); k = 'del' }
      else if (e.key === 'Enter') { if (input) miss(input); k = 'enter' }
      else if (e.key === 'Escape') { miss(''); k = 'skip' }
      if (k) { e.preventDefault(); setPressed(k); setTimeout(() => setPressed(p => (p === k ? null : p)), 110) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [input, type, miss])

  if (done && !wait) return null

  const timed = !!seconds
  const progress = timed ? left / (seconds! * 1000) : count ? answers.current.length / count : 0
  const low = timed && left < 10000
  const mult = comboMult(run)

  const key = (k: string, label: ReactNode, onPress: () => void, aria?: string) => (
    <motion.button
      key={k} type="button" aria-label={aria}
      onClick={() => { digit(); onPress() }}
      animate={pressed === k ? { y: 3, boxShadow: '0 1px 0 var(--color-side)' } : { y: 0, boxShadow: '0 4px 0 var(--color-side)' }}
      whileTap={{ y: 3, boxShadow: '0 1px 0 var(--color-side)' }}
      transition={{ type: 'spring', stiffness: 800, damping: 30 }}
      className="h-14 rounded-2xl border-2 border-line bg-card font-display text-2xl font-semibold text-ink sm:h-16">
      {label}
    </motion.button>
  )

  const countChip = (
    <span className={`num shrink-0 rounded-full px-3 py-1 ${low ? 'bg-coral-l text-bad' : 'bg-[light-dark(#fff3d1,#3a2d0d)] text-[light-dark(#8a5a00,#ffd36b)]'}`}>
      {timed ? `${Math.ceil(left / 1000)}s` : count ? `${Math.min(answers.current.length + 1, count)} / ${count}` : `${answers.current.length} answered`}
    </span>
  )
  const comboChip = (
    <AnimatePresence mode="popLayout">
      {run > 0 && (
        <motion.span key={mult} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
          className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
          <Icon name="flame" size={15} />{run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}
        </motion.span>
      )}
    </AnimatePresence>
  )
  const statusChip = status && <span className="min-w-0 truncate rounded-full bg-card px-3 py-1 text-muted">{status}</span>

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar: quit, progress, hearts or XP */}
      <div className="flex items-center gap-3">
        <Link to={quitTo} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          {(timed || count) ? (
            <motion.div className="h-full rounded-full" animate={{ width: `${Math.max(progress, 0.02) * 100}%`, backgroundColor: low ? '#ff6b6b' : '#22c493' }}
              transition={{ duration: timed ? 0.1 : 0.4, ease: timed ? 'linear' : 'easeOut' }}
              style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
          ) : <div className="h-full w-full rounded-full bg-lilac" />}
        </div>
        {lives !== undefined ? (
          <div className="flex gap-0.5" role="img" aria-label={`${hearts} of ${lives} hearts left`}>
            {Array.from({ length: lives }, (_, i) => (
              <motion.span key={i} animate={i < hearts ? { scale: 1, opacity: 1 } : { scale: [1.5, 0.8], opacity: 0.3 }} className={i < hearts ? 'text-coral' : 'text-lilac-d'}>
                <Icon name="heart" size={22} fill="currentColor" weight={0} />
              </motion.span>
            ))}
          </div>
        ) : (
          <div className="num flex items-center gap-1 text-lg font-bold text-sun-d" aria-label={`${xp} XP this game`}>
            <Icon name="star" size={20} fill="currentColor" weight={0} />
            <motion.span key={xp} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{xp}</motion.span>
          </div>
        )}
      </div>

      {/* The strip carries the chips. Without one, and on short screens, they have their own row. */}
      {make ? (
        <DrillScene quiet={done} make={make} ref={strip} hear={hear}>
          <span className="flex min-w-0">{comboChip}</span>
          <span className="flex min-w-0 gap-1.5">{statusChip}{countChip}</span>
        </DrillScene>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-extrabold">
          {countChip}
          {comboChip}
          {statusChip}
        </div>
      )}
      <div className="mt-1 h-4 text-center text-xs font-bold text-muted">{run > 0 && toNextMult(run) > 0 ? `${toNextMult(run)} more for x${mult + 1}` : ''}</div>

      {/* Problem card */}
      <div className={`relative ${make ? 'mt-3' : 'mt-5'}`}>
        {!make && <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} combo={mult} size={64} /></div>}
        <motion.div animate={card} className="relative rounded-[28px] bg-card px-5 pt-8 pb-6 text-center shadow-[0_6px_0_var(--color-side)]">
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">WHAT IS</div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={idx} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60, scale: 0.9, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 26 }}
              className="num mt-1 text-5xl font-bold leading-tight sm:text-6xl" aria-live="polite" data-testid="problem">
              {problem?.text}
            </motion.div>
          </AnimatePresence>
          <div data-testid="answer" className={`num mx-auto mt-4 flex h-16 w-48 items-center justify-center rounded-2xl border-[3px] text-4xl font-bold transition-colors ${reveal ? 'border-coral bg-coral-l text-bad' : input ? 'border-violet bg-soft text-ink' : 'border-line bg-soft text-lilac'}`}>
            {reveal ? problem?.answer : input || '?'}
            {!reveal && <motion.span aria-hidden="true" animate={{ opacity: [1, 0, 1] }} transition={{ duration: 1, repeat: Infinity }} className="ml-0.5 text-violet">|</motion.span>}
          </div>
          {/* Floating XP */}
          <div className="pointer-events-none absolute inset-x-0 top-6" aria-hidden="true">
            <AnimatePresence>
              {floaters.map(f => (
                <motion.div key={f.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }}
                  className="num absolute right-6 text-3xl font-bold" style={{ color: f.color }}>{f.text}</motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
        {/* Combo burst */}
        <AnimatePresence>
          {burst && (
            <motion.div initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 14 }}
              className="pointer-events-none absolute inset-x-0 -top-12 z-20 flex justify-center" aria-hidden="true">
              <div className="font-display text-4xl font-bold text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>COMBO x{burst}!</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Keypad */}
      <div className="mt-5 grid grid-cols-3 gap-2.5">
        {KEYS.map(d => key(d, d, () => type(input + d)))}
        {key('skip', <span className="text-base text-muted">Skip</span>, () => miss(''), 'Skip')}
        {key('0', '0', () => type(input + '0'))}
        {key('del', <Icon name="del" size={26} className="mx-auto text-muted" />, () => type(input.slice(0, -1)), 'Delete')}
      </div>
      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Type on your keyboard · correct answers score instantly · Enter checks · Esc skips</p>
      {endable && <button onClick={() => finish()} className="mx-auto mt-2 rounded-xl px-3 py-2 font-extrabold text-muted hover:text-ink">End game</button>}

      {/* Miss sheet */}
      <AnimatePresence>
        {reveal && problem && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t-[3px] border-coral bg-coral-l px-5 pt-4 pb-6" role="status">
            <div className="mx-auto flex max-w-md items-center gap-3">
              <Mascot mood={reveal.given ? 'encourage' : 'shrug'} size={54} />
              <div>
                <div className="font-display text-2xl font-bold text-bad">{reveal.given ? 'Not quite!' : 'Skipped'}</div>
                <div className="num text-lg font-semibold text-bad">{problem.text} = {problem.answer}{reveal.given && <span className="text-base opacity-80"> (you said {reveal.given})</span>}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
