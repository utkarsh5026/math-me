import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import Mascot from '../components/Mascot'
import { PairBanner, ParPips, WordRow } from '../components/LadderPieces'
import { getData } from '../lib/storage'

/**
 * Prototype: Ladder relays (docs/hooks/ladder.md, ladder-2). Fake data only.
 *
 * A relay is five ladders in a chain: the goal of one leg is the start of the
 * next, with a total par. It lives inside normal Ladder play (no switch): every
 * ladder you're dealt is a leg of the current relay, and the fifth leg on 3- and
 * 4-letter levels is an opposite pair (here GIVE to TAKE... HOPE to FEAR).
 *
 * Three looks for the relay around the usual board:
 * - Tower: the relay is one tall climb. Finished legs fold into floors under
 *   your start word, and a 5-floor gauge on the side shows how high you are.
 * - Baton: a track of six word stops above the board; Pi carries a baton from
 *   stop to stop.
 * - Departures: a split-flap board lists the five legs; the next goal flaps in
 *   only when you reach it.
 *
 * In every look the handoff is the same core move: the goal you just reached
 * drops from the top of the ladder to the bottom and becomes the next start.
 */

type Look = 'tower' | 'baton' | 'board'

/** A real-looking relay on 4-letter words. `you` is the ladder the fake player climbs (leg 2 takes a detour, one over par). */
const LEGS: { start: string; goal: string; par: number; you: string[]; best: string[]; pair?: boolean }[] = [
  { start: 'cold', goal: 'warm', par: 4, you: ['cord', 'word', 'ward', 'warm'], best: ['cord', 'word', 'ward', 'warm'] },
  { start: 'warm', goal: 'bind', par: 4, you: ['wart', 'want', 'wand', 'band', 'bind'], best: ['ward', 'wand', 'band', 'bind'] },
  { start: 'bind', goal: 'give', par: 4, you: ['find', 'fine', 'five', 'give'], best: ['find', 'fine', 'five', 'give'] },
  { start: 'give', goal: 'hope', par: 4, you: ['live', 'love', 'lope', 'hope'], best: ['live', 'love', 'lope', 'hope'] },
  { start: 'hope', goal: 'fear', par: 6, you: ['hole', 'hold', 'held', 'head', 'hear', 'fear'], best: ['hole', 'hold', 'held', 'head', 'hear', 'fear'], pair: true },
]
const TOTAL_PAR = LEGS.reduce((s, l) => s + l.par, 0)

/* ------------------------------------------------------------------ sounds */

let ctx: AudioContext | null = null
const on = () => { try { return getData().sound } catch { return false } }
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  ctx ??= new AudioContext()
  const c = ctx, o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}

/** Proposed sounds, in the style of src/lib/sound.ts. They move into `sfx` only when the look is built. */
const snd = {
  /** The usual Ladder step (copied from sfx.plink), so the prototype climbs like the real board. */
  step(n: number) { if (on()) tone(392 * Math.pow(2, (Math.min(n, 12) * 2) / 12), 0, 0.09, 'triangle', 0.1) },
  /** Tower: you step up onto a new floor. A quick rising triad G4 B4 D5 and a soft floor thud. */
  floor() { if (!on()) return; [392, 494, 587].forEach((f, i) => tone(f, i * 0.06, 0.1, 'triangle', 0.1)); tone(180, 0.18, 0.12, 'sine', 0.14, 110) },
  /** Baton: the baton is passed. A short whoosh (400 to 1200 Hz glide) and a bright catch ding. */
  baton() { if (!on()) return; tone(400, 0, 0.18, 'sine', 0.08, 1200); tone(1568, 0.17, 0.12, 'triangle', 0.08) },
  /** Departures: the next row flaps in, a click per letter like sfx.flap, then a two-tone station chime (E5 then C5). */
  board(letters = 4) {
    if (!on()) return
    for (let i = 0; i < letters; i++) { tone(1900 - i * 80, i * 0.05, 0.018, 'square', 0.03); tone(260, i * 0.05 + 0.012, 0.05, 'sine', 0.07, 160) }
    tone(659, letters * 0.05 + 0.05, 0.22, 'triangle', 0.1); tone(523, letters * 0.05 + 0.25, 0.3, 'triangle', 0.1)
  },
  /** Relay done (all looks): one note per leg climbing a scale, bright for a leg at par and soft for one over, then a C chord. */
  finish(atPar: boolean[]) {
    if (!on()) return
    const scale = [523, 587, 659, 784, 880]
    atPar.forEach((p, i) => tone(scale[i], i * 0.11, 0.14, p ? 'triangle' : 'sine', p ? 0.11 : 0.05))
    ;[523, 659, 784, 1046].forEach(f => tone(f, atPar.length * 0.11 + 0.08, 0.5, 'triangle', 0.08))
  },
}

/* ------------------------------------------------------------------- state */

interface Run { leg: number; steps: number; done: number[]; legDone: boolean; finished: boolean }
const fresh = (): Run => ({ leg: 0, steps: 0, done: [], legDone: false, finished: false })

export default function RelayProto() {
  const [look, setLook] = useState<Look>('tower')
  const [run, setRun] = useState<Run>(fresh)
  const [pi, setPi] = useState<{ mood: 'focus' | 'correct' | 'party' | 'cheer' | 'proud'; play: number }>({ mood: 'focus', play: 0 })
  const react = (mood: 'correct' | 'party' | 'cheer' | 'proud') => setPi(p => ({ mood, play: p.play + 1 }))
  const leg = LEGS[run.leg]
  const path = [leg.start, ...leg.you.slice(0, run.steps)]
  const total = run.done.reduce((s, n) => s + n, 0) + (run.legDone ? 0 : run.steps)

  const step = () => {
    if (run.legDone || run.finished || run.steps >= leg.you.length) return
    const n = run.steps + 1
    snd.step(n)
    if (n === leg.you.length) {
      react(run.leg === 4 ? 'party' : 'correct')
      setRun(r => ({ ...r, steps: n, legDone: true, done: [...r.done, n] }))
    } else { react('correct'); setRun(r => ({ ...r, steps: n })) }
  }
  const solve = () => { if (run.legDone || run.finished) return; react('correct'); snd.step(leg.you.length); setRun(r => ({ ...r, steps: leg.you.length, legDone: true, done: [...r.done, leg.you.length] })) }
  const next = () => {
    if (!run.legDone) return
    if (run.leg === 4) { snd.finish(run.done.map((n, i) => n <= LEGS[i].par)); react('proud'); setRun(r => ({ ...r, finished: true })); return }
    if (look === 'tower') snd.floor(); else if (look === 'baton') snd.baton(); else snd.board(LEGS[run.leg + 1].goal.length)
    react('cheer')
    setRun(r => ({ ...r, leg: r.leg + 1, steps: 0, legDone: false }))
  }
  const skipToEnd = () => setRun({ leg: 4, steps: LEGS[4].you.length, done: LEGS.map(l => l.you.length), legDone: true, finished: false })
  const reset = () => { setRun(fresh()); setPi({ mood: 'focus', play: 0 }) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Ladder relays" sub="Five ladders in a chain: each goal starts the next leg." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={look} onChange={v => { setLook(v); reset() }} options={[{ v: 'tower', label: 'Tower' }, { v: 'baton', label: 'Baton' }, { v: 'board', label: 'Departures' }]} />
      </div>

      {run.finished
        ? <Finish look={look} done={run.done} onAgain={reset} />
        : <>
          <p className="mb-2 text-center font-display text-xs font-bold uppercase tracking-widest text-muted">4 letters · relay 3 · leg {run.leg + 1} of 5</p>
          {look === 'baton' && <BatonTrack leg={run.leg} done={run.done} legDone={run.legDone} />}
          {look === 'board' && <Departures leg={run.leg} done={run.done} legDone={run.legDone} steps={run.steps} />}
          {leg.pair && <PairBanner start={leg.start} goal={leg.goal} tones={['sun', 'violet']} won={run.legDone} />}
          <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
            <ParPips steps={run.steps} par={leg.par} />
            <span className="num text-sm font-extrabold text-muted">Relay <b className="font-display text-lg text-ink">{total}</b> / {TOTAL_PAR}</span>
          </div>
          <Board look={look} leg={run.leg} path={path} legDone={run.legDone} done={run.done} pi={pi} />
          <AnimatePresence mode="wait">
            {run.legDone
              ? <LegCard key={`card-${run.leg}`} leg={run.leg} steps={run.done[run.leg]} onNext={next} />
              : <motion.p key="guide" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 text-center text-sm font-extrabold text-muted">
                  (The real keyboard sits here. Use the buttons below to climb.)
                </motion.p>}
          </AnimatePresence>
        </>}

      <Card className="mt-6 grid gap-2">
        <p className="font-display text-sm font-bold uppercase tracking-widest text-muted">Try it</p>
        <div className="flex flex-wrap gap-2">
          <Btn tone="mint" depth={4} className="px-3 text-sm" onClick={step} disabled={run.legDone || run.finished}>Climb a step</Btn>
          <Btn tone="sun" depth={4} className="px-3 text-sm" onClick={solve} disabled={run.legDone || run.finished}>Finish this leg</Btn>
          <Btn tone="lilac" depth={4} className="px-3 text-sm" onClick={skipToEnd} disabled={run.finished}>Jump to leg 5</Btn>
          <Btn tone="white" depth={4} className="px-3 text-sm" onClick={reset}>Start over</Btn>
        </div>
        <p className="text-xs font-semibold text-muted">Leg 2 takes a detour (5 steps, par 4) so you can see a leg over par. Leg 5 is an opposite pair.</p>
      </Card>
    </div>
  )
}

/* ------------------------------------------------------------- the board */

/**
 * The usual Ladder board, shrunk to what the prototype needs: the goal as a
 * ghost row on top, your words climbing up from the start. The goal row and
 * the next start share a layoutId, so on the handoff the word drops from the
 * top of the ladder to the bottom.
 */
function Board({ look, leg, path, legDone, done, pi }: { look: Look; leg: number; path: string[]; legDone: boolean; done: number[]; pi: { mood: Parameters<typeof Mascot>[0]['mood']; play: number } }) {
  const reduce = useReducedMotion()
  const { goal } = LEGS[leg]
  const size = 46
  return (
    <div className="relative mx-auto mt-4 max-w-sm">
      {look === 'tower' && <Gauge leg={leg} done={done} legDone={legDone} />}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9%] w-2.5 rounded-full bg-side" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[9%] w-2.5 rounded-full bg-side" />
      <div className="relative flex flex-col gap-3 py-2">
        <motion.div layoutId={reduce ? undefined : `relay-${goal}`} transition={{ type: 'spring', stiffness: 380, damping: 30 }}>
          <WordRow word={goal} size={size} state={legDone ? 'lit' : 'ghost'} label={`Goal: ${goal}`} />
        </motion.div>
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-lilac-d">{leg === 4 ? 'Finish line' : `Goal of leg ${leg + 1}`}</p>
        {[...path].reverse().map((w, ri) => {
          const i = path.length - 1 - ri, isFront = i === path.length - 1, isStart = i === 0
          if (legDone && isFront) return null
          return (
            <motion.div key={`${leg}-${i}-${w}`} layoutId={isStart && !reduce ? `relay-${w}` : undefined}
              initial={isStart || reduce ? false : { opacity: 0, y: -24, scale: 0.9 }} animate={{ opacity: isFront ? 1 : 0.8, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="relative flex items-center justify-center">
              {isFront && <motion.div layoutId="relay-pi" className="pointer-events-none absolute -left-1 bottom-0 z-10"><Mascot mood={pi.mood} play={pi.play} rest="focus" size={44} /></motion.div>}
              {isStart && look === 'baton' && <Baton className="absolute -right-1 bottom-1 z-10" />}
              <WordRow word={w} aim={goal} size={isFront ? size : size - 12} />
            </motion.div>
          )
        })}
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider text-muted">{leg === 0 ? 'Start' : `Handed on from leg ${leg}`}</p>
        {look === 'tower' && <Floors leg={leg} done={done} />}
      </div>
    </div>
  )
}

/** What a leg earned, shown in place of the keyboard once its goal is reached. "Next leg" plays the handoff. */
function LegCard({ leg, steps, onNext }: { leg: number; steps: number; onNext: () => void }) {
  const l = LEGS[leg], atPar = steps <= l.par, stars = atPar ? 3 : steps <= l.par + 2 ? 2 : 1
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="mt-4">
      <Card tone={atPar ? 'sun' : 'lilac'} className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display text-lg font-bold">Leg {leg + 1} done: {steps} steps, par {l.par}</p>
          <p className="font-display font-bold" aria-label={`${stars} stars`}>{'★'.repeat(stars)}<span className="opacity-30">{'★'.repeat(3 - stars)}</span></p>
        </div>
        <p className="text-sm font-bold">{atPar ? 'On par. The relay is still perfect.' : 'One step over, so this relay can\'t finish at par. The next leg still counts.'}</p>
        <p className="text-xs font-bold uppercase tracking-wider opacity-80">Shortest: {[l.start, ...l.best].join(' › ')}</p>
        <Btn tone="violet" className="mt-1 text-base" onClick={onNext}>{leg === 4 ? 'Finish the relay' : `Next leg from ${l.goal.toUpperCase()}`}</Btn>
      </Card>
    </motion.div>
  )
}

/* ------------------------------------------------------------------- Tower */

/** The tower's side gauge: five floors, filled sun at par or lilac over, the current one pulsing. */
function Gauge({ leg, done, legDone }: { leg: number; done: number[]; legDone: boolean }) {
  return (
    <div className="absolute -right-3 top-2 bottom-2 z-10 flex w-6 flex-col-reverse justify-between rounded-full bg-soft py-2" aria-label={`Floor ${leg + 1} of 5`}>
      {LEGS.map((l, i) => {
        const finished = i < done.length, now = i === leg && !legDone
        const fill = finished ? (done[i] <= l.par ? PALETTE.sun[0] : PALETTE.lilac[0]) : 'transparent'
        return (
          <motion.span key={i} className="mx-auto grid size-4 place-items-center rounded-full border-2 text-[9px] font-black text-deep"
            style={{ borderColor: finished ? (done[i] <= l.par ? PALETTE.sun[1] : PALETTE.lilac[1]) : 'var(--color-side)' }}
            animate={{ backgroundColor: fill, scale: now ? [1, 1.25, 1] : 1 }} transition={now ? { repeat: Infinity, duration: 1.2 } : { type: 'spring', stiffness: 500, damping: 20 }}>
            {i + 1}
          </motion.span>
        )
      })}
    </div>
  )
}

/** Finished legs folded into floors below the start word, newest on top, so the relay reads as one tall climb. */
function Floors({ leg, done }: { leg: number; done: number[] }) {
  const legs = LEGS.slice(0, leg)
  return (
    <div className="mx-[12%] grid gap-1.5">
      <AnimatePresence initial={false}>
        {legs.slice().reverse().map((l, ri) => {
          const i = legs.length - 1 - ri, atPar = done[i] <= l.par
          return (
            <motion.div key={i} initial={{ opacity: 0, scaleY: 0.3, y: -30 }} animate={{ opacity: 1, scaleY: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }}
              className="flex items-center justify-between rounded-xl px-3 py-1.5 font-display text-xs font-bold uppercase tracking-wider"
              style={{ background: atPar ? PALETTE.sun[0] : PALETTE.lilac[0], color: PALETTE.sun[2], boxShadow: `0 3px 0 ${atPar ? PALETTE.sun[1] : PALETTE.lilac[1]}` }}>
              <span>Floor {i + 1} · {l.start} › {l.goal}</span><span className="num">{done[i]}/{l.par}</span>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------- Baton */

function Baton({ className = '' }: { className?: string }) {
  return <motion.span aria-hidden layoutId="relay-baton" className={`block h-3 w-9 rotate-[-20deg] rounded-full ${className}`}
    style={{ background: `linear-gradient(90deg, ${PALETTE.coral[0]} 0 33%, ${PALETTE.white[0]} 33% 66%, ${PALETTE.coral[0]} 66%)`, boxShadow: `0 3px 0 ${PALETTE.coral[1]}` }}
    transition={{ type: 'spring', stiffness: 260, damping: 22 }} />
}

/** Six word stops on a track; a leg is the stretch between two. Done stretches fill sun (at par) or lilac (over). */
function BatonTrack({ leg, done, legDone }: { leg: number; done: number[]; legDone: boolean }) {
  const words = [LEGS[0].start, ...LEGS.map(l => l.goal)]
  return (
    <Card className="mb-3 !px-3">
      <div className="flex items-center">
        {words.map((w, i) => {
          const reached = i <= leg || (i === leg + 1 && legDone)
          const hidden = i > leg + 1
          return (
            <div key={i} className="flex flex-1 items-center last:flex-none">
              <motion.span animate={{ scale: i === leg + 1 && legDone ? [1, 1.2, 1] : 1 }}
                className="relative z-10 rounded-lg px-1.5 py-1 font-display text-[11px] font-bold uppercase tracking-wider"
                style={reached ? { background: PALETTE.violet[0], color: PALETTE.violet[2], boxShadow: `0 3px 0 ${PALETTE.violet[1]}` } : { background: 'var(--color-soft)', color: 'var(--color-muted)' }}>
                {hidden ? '????' : w}
              </motion.span>
              {i < words.length - 1 && (
                <span className="relative mx-0.5 h-1.5 flex-1 overflow-hidden rounded-full bg-soft">
                  <motion.span className="absolute inset-y-0 left-0 rounded-full" initial={false}
                    animate={{ width: i < done.length ? '100%' : i === leg ? '35%' : '0%', backgroundColor: i < done.length && done[i] > LEGS[i].par ? PALETTE.lilac[0] : PALETTE.sun[0] }} />
                </span>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}

/* -------------------------------------------------------------- Departures */

/** One split-flap cell: a letter that turns over when it changes, like Ladder's tiles. */
function Flap({ ch, delay = 0 }: { ch: string; delay?: number }) {
  return (
    <span className="relative grid h-6 w-[18px] place-items-center rounded-md bg-ink/90 font-display text-sm font-bold uppercase text-sun [perspective:200px]">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={ch} initial={{ rotateX: -90 }} animate={{ rotateX: 0 }} exit={{ rotateX: 90, opacity: 0 }} transition={{ duration: 0.1, delay }} className="block">{ch}</motion.span>
      </AnimatePresence>
      <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-black/40" />
    </span>
  )
}
const flaps = (s: string, n: number, d = 0) => [...s.padEnd(n, ' ').slice(0, n)].map((c, i) => <Flap key={i} ch={c} delay={d + i * 0.05} />)

/** A departures board: a row per leg. Goals you haven't reached stay blank until their leg starts. */
function Departures({ leg, done, legDone, steps }: { leg: number; done: number[]; legDone: boolean; steps: number }) {
  return (
    <div className="mb-3 rounded-3xl bg-ink p-3 shadow-[0_5px_0_var(--color-side)]" role="table" aria-label="The relay's legs">
      <div className="mb-1.5 flex justify-between px-1 font-display text-[10px] font-bold uppercase tracking-widest text-sun/70"><span>Leg · from · to</span><span>par · you</span></div>
      <div className="grid gap-1">
        {LEGS.map((l, i) => {
          const shown = i <= leg, cur = i === leg
          const you = i < done.length ? String(done[i]) : cur ? String(steps) : ''
          return (
            <motion.div key={i} animate={{ opacity: shown ? 1 : 0.45 }} className={`flex items-center justify-between gap-2 rounded-xl px-1 py-0.5 ${cur && !legDone ? 'bg-white/10' : ''}`}>
              <div className="flex items-center gap-1">
                <span className="w-4 font-display text-sm font-bold text-sun/80">{i + 1}</span>
                <span className="flex gap-0.5">{flaps(shown ? l.start : '', 4)}</span>
                <span className="text-sun/60">›</span>
                <span className="flex gap-0.5">{flaps(shown ? l.goal : '', 4, 0.1)}</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="flex gap-0.5">{flaps(shown ? String(l.par) : '', 1)}</span>
                <span className="flex gap-0.5">{flaps(you, 1)}</span>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- Finish */

/** The end of a relay: the whole chain, total steps against total par, and one line on why. */
function Finish({ look, done, onAgain }: { look: Look; done: number[]; onAgain: () => void }) {
  const reduce = useReducedMotion()
  const total = done.reduce((s, n) => s + n, 0), perfect = total <= TOTAL_PAR
  const stars = perfect ? 3 : total <= TOTAL_PAR + 2 ? 2 : 1
  const chain = [LEGS[0].start, ...LEGS.map(l => l.goal)]
  let body: ReactNode
  if (look === 'tower') {
    body = (
      <div className="mx-auto grid max-w-xs gap-1.5">
        {LEGS.slice().reverse().map((l, ri) => {
          const i = 4 - ri, atPar = done[i] <= l.par
          return (
            <motion.div key={i} initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : (4 - ri) * 0.11, type: 'spring', stiffness: 420, damping: 24 }}
              className="flex items-center justify-between rounded-xl px-3 py-2 font-display text-sm font-bold uppercase tracking-wider"
              style={{ background: atPar ? PALETTE.sun[0] : PALETTE.lilac[0], color: PALETTE.sun[2], boxShadow: `0 4px 0 ${atPar ? PALETTE.sun[1] : PALETTE.lilac[1]}`, marginInline: `${ri * 4}%` }}>
              <span>{i + 1} · {l.start} › {l.goal}</span><span className="num">{done[i]}/{l.par}</span>
            </motion.div>
          )
        })}
        <div className="mx-auto mt-1 h-2 w-2/3 rounded-full bg-side" />
      </div>
    )
  } else if (look === 'baton') {
    body = (
      <p className="text-center font-display text-lg font-bold uppercase leading-relaxed tracking-wider">
        {chain.map((w, i) => (
          <motion.span key={i} initial={reduce ? false : { opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: reduce ? 0 : i * 0.11 }}
            className={i === 0 || i === 5 ? 'text-violet-d' : 'text-ink'}>{w}{i < 5 && <span className="text-muted"> › </span>}</motion.span>
        ))}
      </p>
    )
  } else {
    body = (
      <div className="rounded-3xl bg-ink p-3">
        <p className="mb-2 flex justify-center gap-0.5">{flaps('arrived', 7)}</p>
        <div className="grid gap-1">
          {LEGS.map((l, i) => (
            <div key={i} className="flex justify-between px-1 font-display text-sm font-bold uppercase tracking-wider text-sun">
              <span>{i + 1} {l.start} › {l.goal}</span><span className="num">{done[i]}/{l.par}</span>
            </div>
          ))}
        </div>
      </div>
    )
  }
  return (
    <motion.div initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="grid gap-4">
      <div className="flex flex-col items-center gap-1 text-center">
        <Mascot mood={perfect ? 'proud' : 'cheer'} size={84} />
        <p className="font-display text-xs font-bold uppercase tracking-widest text-muted">Relay 3 · 4 letters</p>
        <h2 className="font-display text-3xl font-bold">{perfect ? 'A perfect relay!' : 'Relay done!'}</h2>
        <p className="font-bold text-muted">{chain[0].toUpperCase()} to {chain[5].toUpperCase()} in five legs</p>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {([['Steps', total, 'sun'], ['Par', TOTAL_PAR, 'mint'], ['Stars', `${stars}/3`, 'pink']] as const).map(([k, v, t]) => (
          <div key={k} className="rounded-2xl py-2" style={{ background: PALETTE[t][0], color: PALETTE[t][2], boxShadow: `0 4px 0 ${PALETTE[t][1]}` }}>
            <p className="text-[10px] font-extrabold tracking-widest">{k.toUpperCase()}</p><p className="font-display text-2xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <Card>{body}</Card>
      <p className="text-center text-sm font-semibold leading-relaxed text-body">
        Total par is the sum of each leg's par: every leg starts where the last one ended, so no leg can borrow steps from another.
        {perfect ? ' You matched every one.' : ` Leg 2 took one step more than its par, so the relay is ${total - TOTAL_PAR} over.`}
      </p>
      <p className="text-center text-xs font-bold text-muted">Relay bonus (proposed): +40 XP for a relay at par, on top of each leg's usual XP.</p>
      <Btn tone="violet" onClick={onAgain}>Next relay</Btn>
    </motion.div>
  )
}
