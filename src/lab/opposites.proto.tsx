import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Burst } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { ParPips, WordRow } from '../components/LadderPieces'
import { sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Opposite ladders prototype (docs/hooks/ladder.md, ladder-1): Ladder boards
 * whose start and goal mean something together, like COLD to WARM. The pair is
 * the board's title. This page only compares how that title could look; the
 * board itself plays exactly like today's Ladder.
 *
 * Throwaway lab page with fake data: each pair climbs a fixed, real shortest
 * ladder when you press "Climb a rung". Nothing here touches storage, XP or
 * the real game.
 *
 * Three directions:
 * - Banner (my pick): the pair as a two-colour title; the rails fade from the
 *   start's colour to the goal's as you climb; on a solve the two words meet.
 * - Flip card: a card shows the start word, flips to its opposite, then the
 *   board starts. A shelf of pair stamps fills as you climb them.
 * - Story: a storybook line as the title ("Warm up the COLD"); on a solve the
 *   ladder reads back as a sentence and Pi adds a quip.
 */

interface Pair { start: string; goal: string; ladder: string[]; tones: [Tone, Tone]; line: ReactNode; quip: string }

const up = (w: string) => <b className="uppercase">{w}</b>

// Real shortest ladders from today's word list. COLD→WARM needs CORD, which the
// everyday list leaves out today: see open question 2 in docs/hooks/ladder.md.
const PAIRS: Pair[] = [
  { start: 'cold', goal: 'warm', ladder: ['cold', 'cord', 'word', 'ward', 'warm'], tones: ['sky', 'orange'], line: <>Warm up the {up('cold')}</>, quip: 'Cold to warm. Cosy!' },
  { start: 'head', goal: 'tail', ladder: ['head', 'held', 'hell', 'tell', 'tall', 'tail'], tones: ['sun', 'lilac'], line: <>Get from {up('head')} to {up('tail')}</>, quip: 'Heads, then tails!' },
  { start: 'boat', goal: 'ship', ladder: ['boat', 'coat', 'chat', 'chap', 'chip', 'ship'], tones: ['sky', 'violet'], line: <>Trade the {up('boat')} for a {up('ship')}</>, quip: 'Ahoy, captain!' },
  { start: 'give', goal: 'take', ladder: ['give', 'live', 'like', 'lake', 'take'], tones: ['mint', 'coral'], line: <>Turn {up('give')} into {up('take')}</>, quip: 'A fair trade.' },
  { start: 'hope', goal: 'fear', ladder: ['hope', 'hole', 'hold', 'held', 'head', 'hear', 'fear'], tones: ['lime', 'pink'], line: <>From {up('hope')} to {up('fear')}</>, quip: 'Spooky climb!' },
]

type Dir = 'banner' | 'flip' | 'story'

/* ---- Proposed sounds (move into sfx when built) ---- */
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'triangle', vol = 0.12) {
  try { if (!getData().sound) return } catch { return }
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(freq, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
/** "Pair": a low note for the start word, a high one for its opposite (G4 then G5), when a pair is dealt. */
const pairChime = () => { note(392, 0, 0.14); note(784, 0.12, 0.2) }
/** "Meet": the two notes again, then together with a fifth, when the words meet on a solve. */
const meetChime = () => { note(392, 0, 0.1); note(784, 0.08, 0.1); [523, 784, 1046].forEach(f => note(f, 0.2, 0.4, 'triangle', 0.09)) }

const face = (t: Tone) => PALETTE[t][0]
const side = (t: Tone) => PALETTE[t][1]
const ink = (t: Tone) => PALETTE[t][2]
const mix = (a: Tone, b: Tone, p: number) => `color-mix(in oklab, ${face(a)} ${Math.round((1 - p) * 100)}%, ${face(b)})`

export default function OppositesProto() {
  const [dir, setDir] = useState<Dir>('banner')
  const [pi, setPi] = useState(0)
  const [steps, setSteps] = useState(0)
  const [climbed, setClimbed] = useState<Set<number>>(new Set())
  const [deal, setDeal] = useState(0)
  const pair = PAIRS[pi], par = pair.ladder.length - 1, won = steps === par
  const [mood, react] = usePi('focus')

  const climb = () => {
    if (won) return
    const n = steps + 1
    setSteps(n)
    if (n === par) { react('party'); setClimbed(c => new Set(c).add(pi)); if (dir === 'banner') meetChime(); else sfx.par() }
    else { sfx.plink(n); react('correct') }
  }
  const undo = () => { if (steps && !won) { sfx.retract(); setSteps(s => s - 1) } }
  const solve = () => { setSteps(par); react('party'); setClimbed(c => new Set(c).add(pi)); if (dir === 'banner') meetChime(); else sfx.par() }
  const next = () => { setPi(i => (i + 1) % PAIRS.length); setSteps(0); setDeal(d => d + 1) }
  useEffect(() => { if (dir !== 'flip') pairChime() }, [deal, dir])

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Opposite ladders" sub="Lab: how should the pair look?" back="/lab" />
      <div className="mb-4 flex justify-center">
        <Segmented value={dir} onChange={d => { setDir(d); setSteps(0); setDeal(x => x + 1) }}
          options={[{ v: 'banner', label: 'Banner' }, { v: 'flip', label: 'Flip card' }, { v: 'story', label: 'Story' }]} />
      </div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">
        {dir === 'banner' && 'The pair is a two-colour title. The rails fade from one colour to the other as you climb, and the two words meet when you solve.'}
        {dir === 'flip' && 'A card shows the start word and flips to its opposite, then the board starts. Climbed pairs fill a shelf.'}
        {dir === 'story' && 'A storybook line is the title. When you solve, your ladder reads back as a sentence.'}
      </p>

      {dir === 'flip'
        ? <FlipIntro key={deal} pair={pair}>{body()}</FlipIntro>
        : body()}

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="mint" onClick={climb} disabled={won}>Climb a rung</Btn>
        <Btn tone="white" onClick={undo} disabled={!steps || won}>Undo</Btn>
        <Btn tone="sun" onClick={solve} disabled={won}>Solve</Btn>
        <Btn tone="violet" onClick={next}>Next pair</Btn>
      </div>
      <div className="mt-3 flex justify-center gap-3 text-sm font-bold">
        <button type="button" className="text-violet-d underline" onClick={pairChime}>Play "pair" sound</button>
        <button type="button" className="text-violet-d underline" onClick={meetChime}>Play "meet" sound</button>
      </div>
      {dir === 'flip' && <Shelf climbed={climbed} current={pi} />}
    </div>
  )

  function body() {
    return <>
      {dir === 'banner' && <Banner pair={pair} won={won} />}
      {dir === 'flip' && <p className="mb-2 text-center font-display text-sm font-bold uppercase tracking-widest text-muted">Opposites · {pi + 1} of {PAIRS.length}</p>}
      {dir === 'story' && <StoryTitle key={pi} pair={pair} />}
      <div className="mt-3 flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <ParPips steps={steps} par={par} />
      </div>
      <Board pair={pair} steps={steps} won={won} dir={dir} pi={mood} />
      {dir === 'story' && won && <StoryEnd pair={pair} />}
    </>
  }
}

/* ---- The board, as on the real page, with the colour fade for Banner ---- */
function Board({ pair, steps, won, dir, pi }: { pair: Pair; steps: number; won: boolean; dir: Dir; pi: ReturnType<typeof usePi>[0] }) {
  const reduce = useReducedMotion()
  const path = pair.ladder.slice(0, steps + 1), par = pair.ladder.length - 1
  const [a, b] = pair.tones
  const fade = dir === 'banner'
  const rail: CSSProperties = fade ? { background: `linear-gradient(to top, ${face(a)}, ${face(b)})` } : {}
  return (
    <div className="relative mx-auto mt-4 max-w-sm">
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-[9%] w-2.5 rounded-full bg-side" style={rail} />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-[9%] w-2.5 rounded-full bg-side" style={rail} />
      <div className="relative flex flex-col gap-3 py-2">
        <WordRow word={pair.goal} size={52} state={won ? 'lit' : 'ghost'} label={`Goal: ${pair.goal}`} />
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider" style={{ color: fade ? side(b) : 'var(--color-lilac-d)' }}>Goal</p>
        <AnimatePresence initial={false}>
          {[...path].reverse().map((w, ri) => {
            const i = path.length - 1 - ri, isFront = i === path.length - 1
            return (
              <motion.div key={`${i}-${w}`} layout={!reduce} initial={reduce ? false : { opacity: 0, y: -24, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: won ? [1, 1.08, 1] : 1 }} exit={{ opacity: 0, y: -20 }}
                transition={won ? { delay: i * 0.08, duration: 0.25 } : { type: 'spring', stiffness: 500, damping: 26 }} className="relative flex items-center justify-center">
                {fade && <div aria-hidden className="absolute inset-x-[9%] top-1/2 h-2.5 -translate-y-1/2 rounded-full" style={{ background: mix(a, b, i / par), opacity: 0.85 }} />}
                {isFront && (
                  <motion.div layoutId="opp-pi" className="pointer-events-none absolute -left-1 bottom-0 z-10" transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
                    <Mascot {...pi} size={48} />
                  </motion.div>
                )}
                <div className="relative"><WordRow word={w} aim={pair.goal} size={isFront && !won ? 52 : 40} /></div>
              </motion.div>
            )
          })}
        </AnimatePresence>
        <p className="-mt-1 text-center text-xs font-extrabold uppercase tracking-wider" style={{ color: fade ? side(a) : 'var(--color-muted)' }}>Start</p>
      </div>
    </div>
  )
}

/* ---- A: Banner ---- */
function WordChip({ word, tone }: { word: string; tone: Tone }) {
  return <span className="rounded-2xl px-4 py-2 font-display text-2xl font-bold uppercase tracking-wider" style={{ background: face(tone), color: ink(tone), boxShadow: `0 5px 0 ${side(tone)}` }}>{word}</span>
}

function Banner({ pair, won }: { pair: Pair; won: boolean }) {
  const reduce = useReducedMotion()
  const [a, b] = pair.tones
  return (
    <Card className="relative overflow-hidden text-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p key={won ? 'won' : pair.start} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }}
          className="font-display text-xs font-bold uppercase tracking-widest text-muted">
          {won ? <>{pair.start} became {pair.goal}</> : 'Opposite ladder'}
        </motion.p>
      </AnimatePresence>
      <motion.div key={pair.start} initial={reduce ? false : { scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
        className="relative mt-2 flex items-center justify-center gap-3">
        <motion.div animate={{ x: won && !reduce ? 18 : 0, rotate: won && !reduce ? -4 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}><WordChip word={pair.start} tone={a} /></motion.div>
        <motion.span initial={false} animate={{ opacity: won ? 0 : 1, scale: won ? 0.4 : 1, rotate: 180 }} className="text-muted"><Icon name="back" size={22} /></motion.span>
        <motion.div animate={{ x: won && !reduce ? -18 : 0, rotate: won && !reduce ? 4 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}><WordChip word={pair.goal} tone={b} /></motion.div>
        {won && !reduce && <div className="pointer-events-none absolute left-1/2 top-1/2"><Burst color={face(b)} /></div>}
      </motion.div>
    </Card>
  )
}

/* ---- B: Flip card ---- */
function FlipIntro({ pair, children }: { pair: Pair; children: ReactNode }) {
  const reduce = useReducedMotion()
  const [stage, setStage] = useState<'front' | 'back' | 'play'>(reduce ? 'play' : 'front')
  const timers = useRef<number[]>([])
  useEffect(() => {
    if (reduce) return
    sfx.plink(0)
    timers.current.push(window.setTimeout(() => { setStage('back'); sfx.swish(true) }, 550))
    timers.current.push(window.setTimeout(() => { setStage('play'); sfx.plink(4) }, 1350))
    return () => timers.current.forEach(clearTimeout)
  }, [reduce])
  const [a, b] = pair.tones
  if (stage === 'play') return <>{children}</>
  return (
    <div className="grid h-[380px] place-items-center [perspective:900px]">
      <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotateY: stage === 'back' ? 180 : 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="relative h-52 w-40 [transform-style:preserve-3d]">
        {([['front', pair.start, a, 'This is'], ['back', pair.goal, b, 'Its opposite']] as const).map(([k, w, t, cap]) => (
          <div key={k} className="absolute inset-0 grid place-items-center rounded-3xl [backface-visibility:hidden]"
            style={{ background: face(t), color: ink(t), boxShadow: `0 8px 0 ${side(t)}`, transform: k === 'back' ? 'rotateY(180deg)' : undefined }}>
            <div className="text-center">
              <p className="text-xs font-extrabold uppercase tracking-widest opacity-70">{cap}</p>
              <p className="mt-1 font-display text-4xl font-bold uppercase">{w}</p>
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  )
}

function Shelf({ climbed, current }: { climbed: Set<number>; current: number }) {
  return (
    <Card className="mt-5">
      <h2 className="font-display text-lg font-bold">Pairs climbed <span className="num text-muted">{climbed.size}/{PAIRS.length}</span></h2>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PAIRS.map((p, i) => {
          const got = climbed.has(i)
          return (
            <motion.div key={i} initial={false} animate={{ scale: got ? [1.25, 1] : 1, rotate: got ? [-6, 0] : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="rounded-2xl px-3 py-2 text-center font-display text-sm font-bold uppercase"
              style={got ? { background: face(p.tones[1]), color: ink(p.tones[1]), boxShadow: `0 4px 0 ${side(p.tones[1])}` }
                : { border: '2px dashed var(--color-line)', color: 'var(--color-muted)', outline: i === current ? '3px solid var(--color-lilac-d)' : undefined }}>
              {got ? `${p.start} · ${p.goal}` : '? · ?'}
            </motion.div>
          )
        })}
      </div>
    </Card>
  )
}

/* ---- C: Story ---- */
function StoryTitle({ pair }: { pair: Pair }) {
  const reduce = useReducedMotion()
  return (
    <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 26 }}>
      <Card tone="lilac" className="text-center">
        <p className="text-xs font-extrabold uppercase tracking-widest opacity-70">Chapter {PAIRS.indexOf(pair) + 1}</p>
        <p className="mt-1 font-display text-2xl font-bold">{pair.line}</p>
      </Card>
    </motion.div>
  )
}

function StoryEnd({ pair }: { pair: Pair }) {
  const reduce = useReducedMotion()
  useEffect(() => { if (!reduce) pair.ladder.forEach((_, i) => window.setTimeout(() => sfx.plink(i), 250 + i * 140)) }, [pair, reduce])
  return (
    <Card className="mt-4">
      <p className="font-display text-lg font-bold leading-relaxed">
        {pair.ladder.map((w, i) => (
          <motion.span key={w} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.25 + i * 0.14 }}
            className="inline-block uppercase" style={{ color: i === 0 || i === pair.ladder.length - 1 ? 'var(--color-violet-d)' : undefined }}>
            {w}{i < pair.ladder.length - 1 ? ',\u00a0' : '.'}
          </motion.span>
        ))}
      </p>
      <motion.div initial={reduce ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : 0.4 + pair.ladder.length * 0.14 }}
        className="mt-3 flex items-center gap-2">
        <Mascot mood="proud" size={44} />
        <span className="rounded-2xl bg-soft px-3 py-2 text-sm font-bold">{pair.quip}</span>
      </motion.div>
    </Card>
  )
}
