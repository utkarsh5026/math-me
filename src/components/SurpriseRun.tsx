import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useEffect, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import confetti from 'canvas-confetti'
import { comboMult, FAST_MS, toNextMult, xpForAnswer } from '../lib/game'
import type { Answer } from '../lib/play'
import { digit, drillSound } from '../lib/drillSound'
import { buzz, sfx } from '../lib/sound'
import {
  BANK_GAIN, BANK_LOSS, BLITZ_MS, card as deal, chainable, check, flashMs, ghostAt, isRight, KINDS, maybeTwist, nextKind, points, ramp, solution,
  SIGNS, startMs, toProblem, twistKind, TWISTS, type Sign, type Card, type Clock, type Given, type Kind, type Mark, type SprintOp, type Twist,
} from '../lib/sprint'
import DrillScene from './DrillScene'
import Mascot, { usePi } from './Mascot'
import type { SceneEvents } from './runStrip'
import { sprintStrip } from './sprintStrip'
import { useRoomy } from './useRoomy'
import { Icon } from './icons'

/** Everything a surprise run hands back when the clock runs out. */
export interface RunResult {
  answers: Answer[]
  /** Parallel to answers: whether that card can go to the review deck (only plain typed sums can). */
  review: boolean[]
  durationMs: number
  bestCombo: number
  xp: number
  points: number
  /** Highest level reached. */
  peak: number
  /** Points and level after each card, for the ghost and the level chart. */
  trail: (Mark & { l: number })[]
  seen: Partial<Record<Kind, number>>
  right: Partial<Record<Kind, number>>
}

interface Props {
  ops: SprintOp[]
  clock: Clock
  /** Surprise mix on: every kind of card and the twists. Off: plain sums, still on the Ramp. */
  mix: boolean
  /** Your best run with these settings, to race. */
  ghost?: Mark[] | null
  onDone: (r: RunResult) => void
  quitTo?: string
}

interface Run {
  level: number; placing: boolean; peak: number; points: number; run: number; best: number; xp: number
  left: number; total: number
  kinds: Kind[]; seen: Partial<Record<Kind, number>>; right: Partial<Record<Kind, number>>; trail: RunResult['trail']
  twist: Twist | null; twistLeft: number; lastTwistAt: number; lastTwist: Twist | null
  card: Card | null; input: string; hidden: boolean; flip: number
  shownAt: number; startedAt: number; lock: boolean; over: boolean
  answers: Answer[]; review: boolean[]
}

const fresh = (clock: Clock): Run => ({
  level: 1, placing: true, peak: 1, points: 0, run: 0, best: 0, xp: 0,
  left: startMs(clock), total: startMs(clock),
  kinds: [], seen: {}, right: {}, trail: [{ t: 0, p: 0, l: 1 }],
  twist: null, twistLeft: 0, lastTwistAt: 0, lastTwist: null,
  card: null, input: '', hidden: false, flip: 0,
  shownAt: 0, startedAt: 0, lock: false, over: false,
  answers: [], review: [],
})

/** Sprint's strip is a running track. */
const SOUND = drillSound('track')
const REVEAL_MS = 1300
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const TWIST_STYLE: Record<Twist, string> = {
  rush: 'bg-mint text-[#0b3d2e] shadow-[0_4px_0_var(--color-mint-d)]',
  double: 'bg-sun text-[#4a2c00] shadow-[0_4px_0_var(--color-sun-d)]',
  blitz: 'bg-coral text-white shadow-[0_4px_0_#c43d3d]',
  chain: 'bg-sky text-[#063a52] shadow-[0_4px_0_var(--color-sky-d)]',
  flip: 'bg-violet text-white shadow-[0_4px_0_#5a3fd6]',
}
/** Keys for the sign buttons: the sign itself, or what a keyboard has for it. */
const SIGN_KEYS: Record<string, Sign> = { '+': '+', '-': '−', '*': '×', x: '×', X: '×', '/': '÷' }
/** Long sums get a smaller font so they fit a phone. */
const size = (text: string) => (text.length <= 9 ? 'text-5xl sm:text-6xl tiny:text-4xl' : text.length <= 13 ? 'text-4xl sm:text-5xl tiny:text-3xl' : 'text-3xl sm:text-4xl tiny:text-2xl')

interface Floater { id: number; text: string; color: string }

/**
 * Surprise Sprint's play screen. The rules live in src/lib/sprint.ts; this file
 * runs the clock, deals the cards and draws them.
 *
 * The run's state sits in a ref and the screen repaints on every tick (10 a
 * second), because the clock, the blitz timer and the Remember-it card all move
 * between answers.
 */
export default function SurpriseRun({ ops, clock, mix, ghost, onDone, quitTo = '/' }: Props) {
  const S = useRef<Run>(fresh(clock))
  const [, paint] = useReducer((x: number) => x + 1, 0)
  const [sheet, setSheet] = useState<null | { title: string; line: string; cost?: string }>(null)
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [pop, setPop] = useState<null | { id: number; text: string }>(null)
  const [pressed, setPressed] = useState<string | null>(null)
  const s = S.current
  const [pi, react] = usePi(s.left < 10000 ? 'nervous' : 'focus')
  const cardCtl = useAnimationControls()
  const floaterId = useRef(0)
  const scene = useRef<SceneEvents>(null)
  const roomy = useRoomy()
  const bank = clock === 'bank'

  const elapsed = () => performance.now() - S.current.startedAt
  const float = (text: string, color: string) => {
    const id = ++floaterId.current
    setFloaters(f => [...f, { id, text, color }])
    setTimeout(() => setFloaters(f => f.filter(x => x.id !== id)), 900)
  }
  const popUp = (text: string) => { const id = ++floaterId.current; setPop({ id, text }); setTimeout(() => setPop(p => (p?.id === id ? null : p)), 1100) }

  function finish() {
    const r = S.current
    if (r.over) return
    r.over = true
    r.trail.push({ t: elapsed(), p: r.points, l: r.level })
    onDoneRef.current({
      answers: r.answers, review: r.review, durationMs: elapsed(), bestCombo: r.best, xp: r.xp,
      points: r.points, peak: r.peak, trail: r.trail, seen: r.seen, right: r.right,
    })
  }

  function next() {
    const r = S.current
    if (!r.twist) {
      const tw = maybeTwist(r.kinds.length, r.lastTwistAt, r.lastTwist, mix, Math.random)
      if (tw) { r.twist = tw; r.twistLeft = TWISTS[tw].cards; r.lastTwistAt = r.kinds.length; r.lastTwist = tw; sfx.twist() }
    }
    // Chain and Upside down deal their own cards; a chain builds on the last answer.
    const kind = twistKind(r.twist, r.card) ?? nextKind(r.kinds, r.level, mix, Math.random)
    const prev = r.kinds.at(-1)
    r.kinds.push(kind)
    r.card = deal(kind, ops, r.level, Math.random, chainable(r.card) ?? undefined)
    r.seen[kind] = (r.seen[kind] ?? 0) + 1
    r.input = ''
    r.hidden = false
    r.lock = false
    r.shownAt = performance.now()
    if (kind !== prev) { r.flip++; if (prev) { if (kind === 'boss') sfx.boss(); else sfx.flip() } }
    paint()
  }

  function after() {
    const r = S.current
    r.trail.push({ t: elapsed(), p: r.points, l: r.level })
    if (r.twist && --r.twistLeft <= 0) r.twist = null
    next()
  }

  function record(c: Card, correct: boolean, ms: number, given: Given | '', xp: number) {
    const r = S.current, { problem, review } = toProblem(c)
    r.answers.push({ problem, correct, ms, given: given === true ? 'true' : given === false ? 'false' : String(given), xp })
    r.review.push(review)
  }

  function answer(given: Given) {
    const r = S.current, c = r.card
    if (r.lock || r.over || !c) return
    if (!isRight(c, given)) return miss(given)
    const ms = performance.now() - r.shownAt
    r.run++
    r.best = Math.max(r.best, r.run)
    const gained = points(c.level, r.run, c.kind, r.twist)
    const xp = xpForAnswer(r.run, ms)
    r.points += gained
    r.xp += xp
    r.right[c.kind] = (r.right[c.kind] ?? 0) + 1
    record(c, true, ms, given, xp)
    let extra = ''
    if (bank || r.twist === 'rush') { r.left += BANK_GAIN; r.total = Math.max(r.total, r.left); extra = ' +2s' }
    float(`+${gained}${extra}`, comboMult(r.run) > 1 || r.twist === 'double' ? '#d6702e' : '#138a66')
    const before = Math.floor(r.level)
    r.level = ramp(r.level, c.kind, true, ms, r.placing)
    r.peak = Math.max(r.peak, r.level)
    if (Math.floor(r.level) > before) { SOUND.cue('level'); popUp(`Level ${Math.floor(r.level)}!`) }
    else if (comboMult(r.run) > comboMult(r.run - 1)) {
      SOUND.right(r.run, ms < FAST_MS)
      popUp(`COMBO x${comboMult(r.run)}!`)
      confetti({ particleCount: 30 + 15 * comboMult(r.run), spread: 70, origin: { y: 0.45 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })
    } else SOUND.right(r.run, ms < FAST_MS)
    react(comboMult(r.run) > comboMult(r.run - 1) ? 'cheer' : ms < FAST_MS ? 'impressed' : 'correct')
    cardCtl.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    scene.current?.leap(r.run)
    after()
  }

  function miss(given: Given | '', slipped = false) {
    const r = S.current, c = r.card
    if (r.lock || r.over || !c) return
    record(c, false, performance.now() - r.shownAt, given, 0)
    SOUND.miss(comboMult(r.run) > 1)
    r.run = 0
    r.placing = false
    if (bank) r.left = Math.max(0, r.left - BANK_LOSS)
    r.level = ramp(r.level, c.kind, false, 0, false)
    r.lock = true
    buzz()
    scene.current?.stumble()
    react(given === '' ? 'shrug' : 'oops')
    setSheet({ title: slipped ? 'Too slow!' : given === '' ? 'Skipped' : 'Not quite!', line: solution(c), cost: bank ? '−5s' : undefined })
    cardCtl.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    paint()
    setTimeout(() => {
      setSheet(null)
      if (S.current.over) return
      if (S.current.left <= 0) finish()
      else after()
    }, REVEAL_MS)
  }

  function type(v: string) {
    const r = S.current, c = r.card
    if (r.lock || r.over || !c || KINDS[c.kind].input !== 'num') return
    r.input = v.replace(/\D/g, '').slice(0, 7)
    paint()
    if (typeof c.answer !== 'number') return
    const verdict = check(r.input, c.answer)
    if (verdict === 'right') answer(c.answer)
    else if (verdict === 'wrong') miss(Number(r.input))
  }

  // Handlers change every render; the clock and the keyboard read the latest through a ref.
  const api = useRef({ next, finish, miss, answer, type })
  api.current = { next, finish, miss, answer, type }
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const began = useRef(false)
  useEffect(() => {
    if (began.current) return // StrictMode runs effects twice in dev; start once
    began.current = true
    S.current.startedAt = performance.now()
    api.current.next()
    let last = performance.now()
    const id = setInterval(() => {
      const r = S.current
      if (r.over) { clearInterval(id); return }
      const now = performance.now(), dt = now - last
      last = now
      // The clock stops while the miss sheet shows the answer, so reading it costs nothing.
      if (r.lock) return
      r.left -= dt
      if (r.left <= 0) { r.left = 0; clearInterval(id); api.current.finish(); return }
      if (r.twist === 'blitz' && r.card && now - r.shownAt > BLITZ_MS) { api.current.miss('', true); return }
      if (r.card?.kind === 'flash' && !r.hidden && now - r.shownAt > flashMs(r.card.level)) r.hidden = true
      paint()
    }, 100)
  }, [])

  // Physical keyboard: digits, Backspace, Enter (check), Esc (skip), Y/N or T/F, ←/→ or 1/2, O/E, + − × ÷, 1/2/3 for a choice.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const r = S.current, input = r.card ? KINDS[r.card.kind].input : null
      let k: string | null = null
      if (e.key === 'Escape') { api.current.miss(''); k = 'skip' }
      else if (input === 'num') {
        if (/^\d$/.test(e.key)) { api.current.type(r.input + e.key); k = e.key }
        else if (e.key === 'Backspace') { api.current.type(r.input.slice(0, -1)); k = 'del' }
        else if (e.key === 'Enter') { if (r.input) api.current.miss(Number(r.input)); k = 'enter' }
      } else if (input === 'yn') {
        if (/^[yt]$/i.test(e.key)) { api.current.answer(true); k = 'yes' }
        else if (/^[nf]$/i.test(e.key)) { api.current.answer(false); k = 'no' }
      } else if (input === 'lr') {
        if (e.key === 'ArrowLeft' || e.key === '1') { api.current.answer('L'); k = 'L' }
        else if (e.key === 'ArrowRight' || e.key === '2') { api.current.answer('R'); k = 'R' }
      } else if (input === 'oe') {
        if (/^[o1]$/i.test(e.key)) { api.current.answer('odd'); k = 'odd' }
        else if (/^[e2]$/i.test(e.key)) { api.current.answer('even'); k = 'even' }
      } else if (input === 'sign') {
        const g = SIGN_KEYS[e.key] ?? (SIGNS.includes(e.key as Sign) ? (e.key as Sign) : null)
        if (g) { api.current.answer(g); k = g }
      } else if (input === 'pick') {
        const c = r.card
        if (/^[123]$/.test(e.key) && c && (c.kind === 'estimate' || c.kind === 'which')) {
          const i = Number(e.key) - 1
          api.current.answer(c.kind === 'which' ? i : c.options[i]); k = `opt${i}`
        }
      }
      if (k) { e.preventDefault(); setPressed(k); setTimeout(() => setPressed(p => (p === k ? null : p)), 110) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const c = s.card
  const low = s.left < 10000
  const mult = comboMult(s.run)
  const level = Math.floor(s.level)
  const kind = c ? KINDS[c.kind] : null
  const g = ghost?.length ? s.points - ghostAt(ghost, s.startedAt ? elapsed() : 0) : null
  // The strip only hears what is already scored. The screen repaints ten times a second, so the ghost keeps running while you think.
  useEffect(() => { if (g !== null) scene.current?.ghost(g) }, [g, roomy])
  useEffect(() => { scene.current?.level(level) }, [level, roomy])
  const blitzLeft = s.twist === 'blitz' && c && !s.lock ? Math.max(0, 1 - (performance.now() - s.shownAt) / BLITZ_MS) : null

  const press = (k: string) => ({
    animate: pressed === k ? { y: 3, boxShadow: '0 1px 0 var(--shade)' } : { y: 0, boxShadow: '0 4px 0 var(--shade)' },
    whileTap: { y: 3, boxShadow: '0 1px 0 var(--shade)' },
    transition: { type: 'spring' as const, stiffness: 800, damping: 30 },
  })
  const key = (k: string, label: ReactNode, onPress: () => void, aria?: string) => (
    <motion.button key={k} type="button" aria-label={aria} onClick={() => { digit(); onPress() }} {...press(k)} style={{ '--shade': 'var(--color-side)' } as CSSProperties}
      className="h-14 rounded-2xl border-2 border-line bg-card font-display text-2xl font-semibold text-ink sm:h-16 short:h-12 tiny:h-11">{label}</motion.button>
  )
  const big = (k: string, label: ReactNode, onPress: () => void, cls: string, shade: string) => (
    <motion.button key={k} type="button" data-testid={`pick-${k}`} onClick={() => { digit(); onPress() }} {...press(k)} style={{ '--shade': shade } as CSSProperties}
      className={`flex min-h-24 flex-col items-center justify-center rounded-3xl px-2 font-display font-bold short:min-h-20 ${cls}`}>{label}</motion.button>
  )

  let question: ReactNode = null
  if (c) {
    if (c.kind === 'missing') {
      const [a, b] = c.text.split('?')
      question = <>{a}<span className={`mx-1 inline-block min-w-[1.6em] rounded-xl border-[3px] px-1 ${s.lock ? 'border-coral bg-coral-l text-bad' : s.input ? 'border-violet bg-soft' : 'border-dashed border-lilac-d bg-soft text-lilac'}`}>{s.lock ? c.answer : s.input || '?'}</span>{b}</>
    } else if (c.kind === 'bigger') {
      question = <span className="text-lilac-d">?</span>
    } else if (c.kind === 'sign') {
      const [a, b] = c.text.split('?')
      question = <>{a}<span className={`mx-1 inline-block min-w-[1.4em] rounded-xl border-[3px] px-1 ${s.lock ? 'border-coral bg-coral-l text-bad' : 'border-dashed border-lilac-d bg-soft text-lilac'}`}>{s.lock ? c.answer : '?'}</span>{b}</>
    } else if (c.kind === 'chain') {
      question = <><span className="mr-1 inline-block rounded-xl bg-sky px-2 text-[0.7em] text-[#063a52]" aria-label="your last answer">ans</span>{c.text.slice(3)}</>
    } else if (c.kind === 'estimate') {
      question = <>{c.text} <span className="text-lilac-d">≈</span></>
    } else if (c.kind === 'flash' && s.hidden) {
      question = <span className="tracking-[0.3em] text-lilac">? ? ?</span>
    } else question = c.text
  }
  const label = c?.kind === 'flash' && s.hidden ? 'WHAT WAS IT?' : s.twist === 'chain' && c?.kind === 'calc' ? 'START THE CHAIN · KEEP THIS ANSWER' : kind?.label

  const comboChip = (
    <AnimatePresence mode="popLayout">
      {s.run > 0 && (
        <motion.span key={mult} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
          className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
          <Icon name="flame" size={15} />{s.run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}
        </motion.span>
      )}
    </AnimatePresence>
  )
  const ghostChip = g !== null && (
    <span className={`rounded-full px-3 py-1 ${g >= 0 ? 'bg-mint-l text-mint-d' : 'bg-coral-l text-bad'}`} data-testid="ghost">
      {g === 0 ? 'Level with best' : g > 0 ? `${g} ahead of best` : `${-g} behind best`}
    </span>
  )
  const bars = Array.from({ length: 10 }, (_, i) => (
    <span key={i} className="relative w-3.5 overflow-hidden rounded-[4px] bg-line" style={{ height: 10 + i * 2.4 }}>
      <motion.i className="absolute inset-x-0 bottom-0 block bg-violet" animate={{ height: `${Math.max(0, Math.min(1, s.level - i)) * 100}%` }} transition={{ type: 'spring', stiffness: 300, damping: 26 }} />
    </span>
  ))
  const levelText = `Level ${level}${s.placing ? ' · finding your level' : ''}`
  const comboText = s.run > 0 && toNextMult(s.run) > 0 ? `${toNextMult(s.run)} more for x${mult + 1}` : ''

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar: quit, clock, points */}
      <div className="flex items-center gap-3">
        <Link to={quitTo} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full rounded-full" animate={{ width: `${Math.max(2, Math.min(100, (s.left / s.total) * 100))}%`, backgroundColor: low ? '#ff6b6b' : '#22c493' }}
            transition={{ duration: 0.1, ease: 'linear' }} style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <span className={`num w-9 text-right text-sm font-extrabold ${low ? 'text-bad' : 'text-muted'}`} aria-label={`${Math.ceil(s.left / 1000)} seconds left`}>{Math.ceil(s.left / 1000)}s</span>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d" aria-label={`${s.points} points`}>
          <Icon name="bolt" size={20} fill="currentColor" weight={0} />
          <motion.span key={s.points} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{s.points}</motion.span>
        </div>
      </div>

      {/* The race. It takes exactly the room of the chips and the level meter it stands in for, so the question is where it always was. */}
      {roomy ? (
        <DrillScene make={sprintStrip} ref={scene} hear={c => SOUND.cue(c, S.current.run)}>
          <span className="flex min-w-0">{comboChip}</span>
          {ghostChip}
        </DrillScene>
      ) : <>
        {/* Short screens: the chips and the level meter instead. One line of fixed height, so a chip appearing never pushes the keypad down. */}
        <div className="mt-2 flex h-7 flex-nowrap items-center justify-center gap-2 text-sm font-extrabold whitespace-nowrap tiny:mt-1.5">
          {comboChip}
          {ghostChip}
        </div>
        <div className="mt-2 flex items-end justify-center gap-1 tiny:mt-1.5" role="img" aria-label={`Level ${level} of 10`}>{bars}</div>
        <div className="mt-1 h-4 text-center text-xs font-extrabold text-muted tiny:hidden">{levelText}{comboText && ` · ${comboText}`}</div>
      </>}

      {/* Twist banner. With the strip up, the level meter waits here between twists. */}
      <div className="relative mt-2 h-12 short:mt-1 short:h-10 tiny:h-9">
        {roomy && !s.twist && (
          <div className="absolute inset-0 flex items-center justify-center gap-3">
            <div className="flex items-end gap-1" role="img" aria-label={`Level ${level} of 10`}>{bars}</div>
            <div className="w-40 text-xs font-extrabold whitespace-nowrap text-muted">{levelText}<div className="h-4">{comboText}</div></div>
          </div>
        )}
        <AnimatePresence mode="wait">
          {s.twist && (
            <motion.div key={s.lastTwistAt} initial={{ scale: 0.4, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className={`flex h-11 items-center justify-center gap-2 rounded-2xl px-3 font-display text-lg font-bold whitespace-nowrap short:h-9 short:text-base tiny:h-8 ${TWIST_STYLE[s.twist]}`} role="status" data-testid="twist">
              {TWISTS[s.twist].title}<span className="min-w-0 truncate font-sans text-xs font-extrabold opacity-80">{TWISTS[s.twist].say}</span><span className="shrink-0 font-sans text-xs font-extrabold opacity-80">· {s.twistLeft} left</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Card */}
      <div className="relative mt-5 short:mt-4 tiny:mt-3">
        {/* Pi is up in the strip; on short screens it watches from the card. */}
        {!roomy && <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} combo={mult} size={64} /></div>}
        <motion.div animate={cardCtl}
          className={`relative rounded-[28px] bg-card px-5 pt-8 pb-6 text-center short:pt-6 short:pb-4 tiny:pt-5 tiny:pb-3 shadow-[0_6px_0_var(--color-side)] transition-[outline-color] ${c?.kind === 'boss' ? 'outline-4 outline-violet' : s.twist === 'double' ? 'outline-4 outline-sun' : 'outline-4 outline-transparent'}`}>
          {blitzLeft !== null && (
            <svg className="absolute top-3 right-3" width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="17" fill="none" stroke="var(--color-line)" strokeWidth="5" />
              <circle cx="20" cy="20" r="17" fill="none" stroke="#ff6b6b" strokeWidth="5" strokeLinecap="round" strokeDasharray="107" strokeDashoffset={107 * (1 - blitzLeft)} transform="rotate(-90 20 20)" />
            </svg>
          )}
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={s.flip} initial={{ rotateX: 90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ duration: 0.25 }}
              className={`text-xs font-extrabold tracking-widest ${c?.kind === 'boss' ? 'text-violet' : 'text-lilac-d'}`} data-testid="kind">{label}</motion.div>
          </AnimatePresence>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={s.kinds.length} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60, scale: 0.9, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 26 }}
              className={`num mt-1 font-bold leading-tight ${c ? size(c.text) : ''}`} aria-live="polite" data-testid="problem">
              {question}
            </motion.div>
          </AnimatePresence>
          {kind?.input === 'num' && c?.kind !== 'missing' && (
            <div data-testid="answer" className={`num mx-auto mt-4 flex h-16 w-48 items-center justify-center rounded-2xl border-[3px] text-4xl short:mt-2 short:h-12 short:text-3xl tiny:h-11 font-bold transition-colors ${s.lock ? 'border-coral bg-coral-l text-bad' : s.input ? 'border-violet bg-soft text-ink' : 'border-line bg-soft text-lilac'}`}>
              {s.lock && c ? String(c.answer) : s.input || '?'}
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-0 top-6" aria-hidden="true">
            <AnimatePresence>
              {floaters.map(f => (
                <motion.div key={f.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }}
                  transition={{ duration: 0.9, ease: 'easeOut' }} className="num absolute right-6 text-3xl font-bold" style={{ color: f.color }}>{f.text}</motion.div>
              ))}
            </AnimatePresence>
          </div>
        </motion.div>
        {/* Only the word grows as it leaves, not a full-width box, so it never pushes the page wider than a phone. */}
        <div className="pointer-events-none absolute inset-x-0 -top-12 z-20 flex justify-center short:-top-10" aria-hidden="true">
          <AnimatePresence>
            {pop && (
              <motion.div key={pop.id} initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.4, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="absolute font-display text-4xl font-bold whitespace-nowrap text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>{pop.text}</motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Answer controls: a keypad, True/False, or the two sums */}
      {kind?.input === 'yn' ? (
        <div className="mt-5 grid grid-cols-2 gap-3 short:mt-3">
          {big('yes', <><span className="text-3xl">True</span><span className="text-xs opacity-70">Y</span></>, () => api.current.answer(true), 'bg-mint text-[#0b3d2e]', 'var(--color-mint-d)')}
          {big('no', <><span className="text-3xl">False</span><span className="text-xs opacity-70">N</span></>, () => api.current.answer(false), 'bg-coral text-white', '#c43d3d')}
        </div>
      ) : kind?.input === 'lr' && c?.kind === 'bigger' ? (
        <div className="mt-5 grid grid-cols-2 gap-3 short:mt-3">
          {big('L', <><span className={`num ${c.left.length > 9 ? 'text-xl' : 'text-2xl'}`}>{c.left}</span><span className="text-xs opacity-70">← is bigger</span></>, () => api.current.answer('L'), 'bg-sky text-[#063a52]', 'var(--color-sky-d)')}
          {big('R', <><span className={`num ${c.right.length > 9 ? 'text-xl' : 'text-2xl'}`}>{c.right}</span><span className="text-xs opacity-70">is bigger →</span></>, () => api.current.answer('R'), 'bg-sun text-[#4a2c00]', 'var(--color-sun-d)')}
        </div>
      ) : kind?.input === 'oe' ? (
        <div className="mt-5 grid grid-cols-2 gap-3 short:mt-3">
          {big('odd', <><span className="text-3xl">Odd</span><span className="text-xs opacity-70">O</span></>, () => api.current.answer('odd'), 'bg-sky text-[#063a52]', 'var(--color-sky-d)')}
          {big('even', <><span className="text-3xl">Even</span><span className="text-xs opacity-70">E</span></>, () => api.current.answer('even'), 'bg-sun text-[#4a2c00]', 'var(--color-sun-d)')}
        </div>
      ) : kind?.input === 'sign' ? (
        <div className="mt-5 grid grid-cols-4 gap-2.5 short:mt-3">
          {SIGNS.map((g, i) => big(g, <span className="text-5xl leading-none">{g}</span>, () => api.current.answer(g),
            ['bg-mint text-[#0b3d2e]', 'bg-sky text-[#063a52]', 'bg-sun text-[#4a2c00]', 'bg-pink text-[#5c1030]'][i],
            ['var(--color-mint-d)', 'var(--color-sky-d)', 'var(--color-sun-d)', 'var(--color-pink-d)'][i]))}
        </div>
      ) : kind?.input === 'pick' && (c?.kind === 'estimate' || c?.kind === 'which') ? (
        <div className="mt-5 grid grid-cols-3 gap-2.5 short:mt-3">
          {(c.kind === 'which' ? c.options : c.options.map(o => o.toLocaleString('en-US'))).map((o, i) => big(`opt${i}`,
            <><span className={`num ${o.length > 7 ? 'text-xl' : 'text-2xl'}`}>{o}</span><span className="text-xs opacity-70">{i + 1}</span></>,
            () => api.current.answer(c.kind === 'which' ? i : c.options[i]),
            ['bg-sky text-[#063a52]', 'bg-sun text-[#4a2c00]', 'bg-mint text-[#0b3d2e]'][i], ['var(--color-sky-d)', 'var(--color-sun-d)', 'var(--color-mint-d)'][i]))}
        </div>
      ) : (
        <div className="mt-5 grid grid-cols-3 gap-2.5 short:mt-3 short:gap-2 tiny:mt-2 tiny:gap-1.5">
          {KEYS.map(d => key(d, d, () => api.current.type(s.input + d)))}
          {key('skip', <span className="text-base text-muted">Skip</span>, () => api.current.miss(''), 'Skip')}
          {key('0', '0', () => api.current.type(s.input + '0'))}
          {key('del', <Icon name="del" size={26} className="mx-auto text-muted" />, () => api.current.type(s.input.slice(0, -1)), 'Delete')}
        </div>
      )}
      {kind?.input !== 'num' && (
        <button type="button" onClick={() => api.current.miss('')} className="mx-auto mt-3 rounded-xl px-4 py-2 font-extrabold text-muted hover:text-ink">Skip</button>
      )}
      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Type on your keyboard · Y or N for true or false · ← or → for bigger · O or E · + − * / for a sign · 1 2 3 to choose · Esc skips</p>

      {/* Miss sheet */}
      <AnimatePresence>
        {sheet && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t-[3px] border-coral bg-coral-l px-5 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]" role="status">
            <div className="mx-auto flex max-w-md items-center gap-3">
              <Mascot mood={sheet.title === 'Not quite!' ? 'encourage' : 'shrug'} size={54} />
              <div>
                <div className="font-display text-2xl font-bold text-bad">{sheet.title}{sheet.cost && <span className="ml-2 text-lg">{sheet.cost}</span>}</div>
                <div className="num text-lg font-semibold text-bad" data-testid="solution">{sheet.line}</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
