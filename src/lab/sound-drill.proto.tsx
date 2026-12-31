import { useMemo, useRef, useState } from 'react'
import { LayoutGroup } from 'motion/react'
import DrillScene from '../components/DrillScene'
import { BoxStrip } from '../components/boxStrip'
import { ClimbStrip } from '../components/climbStrip'
import { GardenStrip } from '../components/gardenStrip'
import { PathStrip } from '../components/pathStrip'
import { RunStrip, type MakeScene, type Scene } from '../components/runStrip'
import { SprintStrip } from '../components/sprintStrip'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import type { Op } from '../lib/problems'
import { useData } from '../lib/storage'
import { splashDown, TICKS, VOICES, voiceOf, type Own, type StripId, type Voice, type VoiceId } from './drillVoices'
import { Hundred, Quiz, SoundOff, useCues, type Cue } from './SoundBench'

/** A strip with fake answers. Everything heard comes from what the strip itself does, on the frame it does it. */
interface World {
  make: MakeScene
  right(fast?: boolean): void
  miss(): void
  /** The strip's own moments, one button each. */
  extra: Record<string, () => void>
  /** The run is over: only starting again helps. */
  over(): boolean
}
const OPS: readonly Op[] = ['add', 'mul', 'sub', 'div']

function world(id: StripId, voice: () => Voice): World {
  let run = 0, count = 0, scene: Scene | null = null
  const own = (k: Own, at?: number) => voice().own[k]?.(at)
  /** Listens to a strip: `look` is called after every frame and says what has happened since. */
  const hear = <T extends Scene>(s: T, look: () => void): T => { const update = s.update.bind(s); s.update = dt => { update(dt); look() }; scene = s; return s }
  /** Down again: a landing, or a thud after a miss. */
  const landing = (aloft: () => boolean, fell: () => boolean) => { let was = false; return () => { const now = aloft(); if (was && !now) { if (fell()) voice().thud(); else voice().land(run) } was = now } }
  /** Whether a number has just gone past a mark. */
  const past = (get: () => number) => { let was = get(); return (...marks: [number, () => void][]) => { const now = get(); for (const [at, go] of marks) if (was < at && now >= at) go(); was = now } }
  /** With reduced motion nobody is ever in the air, so the landing is heard at once. Review's comes from the card. */
  const still = () => id !== 'review' && !!(scene as { calm?: boolean } | null)?.calm
  const base = {
    over: () => false,
    // The question only changes after the strip has been told, as in Drill, and after a miss once the answer has been shown.
    right(fast = false) { run++; voice().right(run, fast); scene?.leap(run); if (still()) voice().land(run); count++ },
    miss() { voice().miss(run >= 3); run = 0; scene?.stumble(); if (still()) voice().thud(); const at = count; window.setTimeout(() => { if (count === at) count++ }, 1400) },
  }

  switch (id) {
    case 'sprint': {
      let gap = -30, levels = 0
      const go = (to: number) => { gap = to; scene?.ghost(gap) }
      return {
        ...base,
        make: l => { const s: SprintStrip = new SprintStrip(l, e => own(e === 'passed' ? 'pass' : 'passed', 0.12)); s.level(1); s.ghost(gap); const down = landing(() => s.z > 0, () => s.trip > 0); return hear(s, down) },
        right(fast) { base.right(fast); go(gap + 10) },
        miss() { base.miss(); go(gap - 10) },
        extra: { 'Pass the ghost': () => { go(-10); base.right(); go(10) }, 'It passes you': () => { go(10); go(-10) }, 'New level': () => { own('level'); scene?.level(2 + levels++) } },
      }
    }
    case 'trick': return { ...base, make: l => { const s = new RunStrip(l); return hear(s, landing(() => s.z > 0, () => s.trip > 0)) }, extra: {} }
    case 'survival': {
      let s: ClimbStrip | null = null, solved = 0
      const right = (fast?: boolean) => { base.right(fast); solved++; s?.level(1 + Math.floor(solved / 5)) }
      const miss = () => { if (!s) return; const left = s.hearts - 1; base.miss(); s.heart(left); own('pop', 0.02) }
      return {
        make: l => { const q = (s = new ClimbStrip(l)); let known = 1; const down = landing(() => q.air > 0 && q.gone < 0, () => q.trip > 0), gone = past(() => q.gone); return hear(q, () => { down(); if (q.levels.length > known && q.air <= 0) { known = q.levels.length; own('level', 0.06) } gone([0.3, () => own('chute')]) }) },
        right, miss, over: () => (s?.hearts ?? 1) <= 0,
        extra: { 'New level': () => { solved = Math.ceil((solved + 1) / 5) * 5 - 1; right() }, 'Last balloon': () => { s?.heart(1); miss() } },
      }
    }
    case 'zen': {
      const levels: Partial<Record<Op, number>> = { add: 3, sub: 2.6, mul: 5.2, div: 6 }
      let s: GardenStrip | null = null
      const op = () => OPS[count % 4]
      const right = (fast?: boolean, by = 0.35) => { const o = op(), was = Math.floor(s?.plants.find(p => p.op === o)?.best ?? 10); levels[o] = Math.min(10, levels[o]! + by); base.right(fast); if (Math.floor(levels[o]!) > was) own('level', 0.17) }
      return {
        ...base,
        make: l => { const q = (s = new GardenStrip({ ops: ['add', 'sub', 'mul', 'div'], level: o => levels[o]!, asking: op }, l)); return hear(q, landing(() => q.air > 0, () => q.trip > 0)) },
        right, miss() { const o = op(); levels[o] = Math.max(1, levels[o]! - 0.9); base.miss() },
        extra: { 'New level': () => right(false, 1) },
      }
    }
    case 'daily': {
      const ops = Array.from({ length: 10 }, (_, i) => OPS[i % 4]), been: boolean[] = []
      let s: PathStrip | null = null
      const over = () => (s?.at ?? 0) >= ops.length
      const right = (fast?: boolean) => { if (!over()) base.right(fast) }
      return {
        make: l => { const q = (s = new PathStrip({ ops, soFar: () => been }, l)); const down = landing(() => q.air > 0, () => q.trip > 0), end = past(() => q.end); return hear(q, () => { down(); end([0.01, () => own('flag')], [0.78, () => { if (q.flawless) own('rainbow') }]) }) },
        right, miss() { if (!over()) base.miss() }, over,
        extra: { 'To the flag': () => { if (!s || over()) return; while (s.at < ops.length - 1) s.leap(1); right() } },
      }
    }
    case 'review': {
      let queue = Array.from({ length: 9 }, (_, i) => ({ op: OPS[i % 4] as string, id: i })), turn = 1, solved = 0, gold = false, again = false, up: { op: string; id: number } | null = queue.shift()!
      const missed = new Set<number>()
      const next = () => { turn++; up = queue.shift() ?? null }
      const right = (fast?: boolean, master = false) => { if (!up) return; solved++; gold = master; base.right(fast); next() }
      let s: BoxStrip | null = null
      return {
        make: l => {
          const q = (s = new BoxStrip({ card: () => up, turn: () => turn, left: () => queue.length, solved: () => solved, mastered: () => gold, again: () => again }, l))
          let boxed = q.boxed, aside = 0
          const end = past(() => q.end)
          return hear(q, () => { if (q.boxed > boxed) { voice().land(run); if (gold) { own('gold'); gold = false } } boxed = q.boxed; if (q.aside.length > aside) own('floor'); aside = q.aside.length; end([0.86, () => own('shut')], [1.6, () => own('nap')]) })
        },
        right, over: () => !up,
        // Drill shows the answer for 1.4 s before the next card.
        miss() { const c = up; if (!c) return; again = !missed.has(c.id); if (again) { missed.add(c.id); queue.push(c) } base.miss(); window.setTimeout(() => { if (up === c) next() }, 1400) },
        extra: { 'A mastered card': () => right(false, true), 'The last card': () => { if (!s || !up) return; queue = []; turn++; right() } },
      }
    }
  }
}

/** Three right, a miss, and six more, which takes the streak to ×3 and ends Daily Mix and Review. */
const RUN: readonly [number, 'right' | 'fast' | 'miss'][] = [[0, 'right'], [1100, 'fast'], [2100, 'right'], [3500, 'miss'], [5300, 'right'], [6400, 'fast'], [7300, 'right'], [8300, 'fast'], [9200, 'fast'], [10100, 'right']]

const STRIPS: readonly { id: StripId; name: string }[] = [
  { id: 'sprint', name: 'Sprint' }, { id: 'survival', name: 'Survival' }, { id: 'zen', name: 'Adaptive' }, { id: 'daily', name: 'Daily Mix' }, { id: 'review', name: 'Review' }, { id: 'trick', name: 'Tricks’ practice' },
]

function Strip({ id, name, pick, onPick }: { id: StripId; name: string; pick?: VoiceId; onPick: (v: VoiceId) => void }) {
  const [v, setV] = useState<VoiceId>('shoes')
  const [life, setLife] = useState(0)
  const now = useRef<Voice>(voiceOf(id, v))
  // Falling in the lake is a splash, whoever plays the rest.
  const hearing = useRef(v)
  const w = useMemo(() => { void life; const made = world(id, () => (id === 'daily' && hearing.current !== 'today' ? { ...now.current, thud: () => splashDown() } : now.current))
    // React may ask for the scene twice in dev; it must be the same one.
    let scene: Scene | null = null
    return { ...made, make: (l => (scene ??= made.make(l))) as MakeScene }
  }, [id, life])
  const current = useRef(w)
  current.current = w
  const { run, stop } = useCues()
  const change = (to: VoiceId) => { hearing.current = to; now.current = voiceOf(id, to); setV(to) }
  const again = () => { stop(); setLife(n => n + 1) }
  const play = (to: VoiceId) => { change(to); again(); run(RUN.map(([ms, what]): Cue => [ms + 500, () => { const q = current.current; if (what === 'miss') q.miss(); else q.right(what === 'fast') }])) }
  const act = (go: () => void) => () => { stop(); if (w.over()) again(); else go() }
  return (
    <Card>
      <h2 className="font-display text-xl font-bold">{name}</h2>
      <DrillScene key={life} make={w.make} ref={null} />
      {/* The pickers all have the same options, so each needs a highlight of its own. */}
      <LayoutGroup id={id}><div className="mt-3 flex justify-center"><Segmented tight value={v} onChange={change} options={VOICES.map(x => ({ v: x.id, label: x.name }))} /></div></LayoutGroup>
      <Btn silent tone="violet" className="mt-3 w-full" onClick={() => play(v)}>Play a run</Btn>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Btn silent tone="mint" onClick={act(() => w.right())}>Right</Btn>
        <Btn silent tone="mint" onClick={act(() => w.right(true))}>Right, fast</Btn>
        <Btn silent tone="white" onClick={act(() => w.miss())}>Miss</Btn>
        {Object.entries(w.extra).map(([k, go]) => <Btn key={k} silent tone="white" onClick={act(go)}>{k}</Btn>)}
        <Btn silent tone="white" onClick={again}>Start again</Btn>
      </div>
      <Btn silent tone={pick === v ? 'sun' : 'white'} className="mt-3 w-full" aria-pressed={pick === v} disabled={v === 'today'} onClick={() => onPick(v)}>{pick === v ? `Picked: ${VOICES.find(x => x.id === v)!.name}` : `Pick ${VOICES.find(x => x.id === v)!.name} for ${name}`}</Btn>
    </Card>
  )
}

export default function SoundDrill() {
  const on = useData().sound
  const [picks, setPicks] = useState<Partial<Record<StripId, VoiceId>>>({})
  const [all, setAll] = useState<VoiceId>('shoes')
  const [tick, setTick] = useState(TICKS[1].name)
  const [digits, setDigits] = useState('')
  const ticks = TICKS.find(t => t.name === tick)!
  const nameOf = (v?: VoiceId) => VOICES.find(x => x.id === v)?.name ?? '–'
  const miss = voiceOf('sprint', all)
  const first = (s: StripId) => () => { const q = voiceOf(s, all); q.right(4, false); window.setTimeout(() => q.land(4), 440) }
  return (
    <div className="mx-auto max-w-md space-y-4">
      <PageTitle title="Drill sounds" sub="Three voices for the six strips, next to today’s. Listen on your phone’s own speaker first." back="/lab" />
      <SoundOff />
      <Card>
        <ul className="space-y-2">{VOICES.map(v => <li key={v.id}><span className="font-display text-lg font-bold">{v.name}. </span><span className="font-semibold text-muted">{v.made}</span></li>)}</ul>
        <p className="mt-3 font-semibold text-muted">Pick one voice for all six, or a different one for each. Bursting balloons, splashes and crumbling rock are the same in all three.</p>
      </Card>
      {STRIPS.map(s => <Strip key={s.id} {...s} pick={picks[s.id]} onPick={v => setPicks(p => ({ ...p, [s.id]: v }))} />)}

      <Card>
        <h2 className="font-display text-xl font-bold">The keypad</h2>
        <p className="font-semibold text-muted">Every digit ticks. A quieter tick lets you hear the answer.</p>
        <div className="mt-3 flex justify-center"><Segmented value={tick} onChange={setTick} options={TICKS.map(t => ({ v: t.name, label: t.name }))} /></div>
        <div className="num mt-3 h-9 text-center text-3xl font-bold">{digits || ' '}</div>
        <div className="mt-2 grid grid-cols-5 gap-2">{[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(n => <Btn key={n} silent tone="white" disabled={!on} onClick={() => { ticks.play(); setDigits(q => (q + n).slice(-6)) }}>{n}</Btn>)}</div>
      </Card>

      <Card>
        <h2 className="font-display text-xl font-bold">The hundredth time, and the quizzes</h2>
        <p className="font-semibold text-muted">Choose the voice these use.</p>
        <div className="mt-3 flex justify-center"><Segmented value={all} onChange={setAll} options={VOICES.filter(x => x.id !== 'today').map(x => ({ v: x.id, label: x.name }))} /></div>
        <div className="mt-3 space-y-3">
          <Hundred name="Right answers" gap={900} play={i => miss.right((i % 13) + 1, i % 3 === 0)} />
          <Hundred name="Keypad" gap={260} play={ticks.play} />
        </div>
      </Card>
      <Quiz key={`g${all}`} note="Eyes shut: which game was that right answer from? Trainers and Marimba sound alike everywhere, so expect this to be hard for them." sounds={{ Sprint: first('sprint'), Survival: first('survival'), Adaptive: first('zen'), 'Daily Mix': first('daily'), Review: first('review') }} />
      <Quiz key={`m${all}`} note="Now the moments. These should be easy in every voice." sounds={{
        Miss: () => miss.miss(true), 'Passed the ghost': () => miss.own.pass?.(), 'New level': () => voiceOf('zen', all).own.level?.(), 'The flag': () => voiceOf('daily', all).own.flag?.(), 'Flag and rainbow': () => { const q = voiceOf('daily', all); q.own.flag?.(); q.own.rainbow?.(0.77) }, 'The box shuts': () => voiceOf('review', all).own.shut?.(),
      }} />

      <Card tone="violet" className="text-white">
        <h2 className="font-display text-xl font-bold">Your picks</h2>
        <ul className="mt-2 font-bold" role="status">{STRIPS.map(s => <li key={s.id} className="flex justify-between"><span>{s.name}</span><span>{nameOf(picks[s.id])}</span></li>)}<li className="flex justify-between"><span>Keypad</span><span>{tick}</span></li></ul>
        <p className="mt-3 font-semibold">Nothing is saved here. Tell Claude what you picked.</p>
      </Card>
    </div>
  )
}
