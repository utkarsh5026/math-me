import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, CountUp, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { BossArt, type BossMood } from '../components/BossPieces'
import { avgTarget, BOSSES, BOSS_OPS, levelsFrom, SYM, type BossOp, type Shape } from '../lib/bossBattle'
import { getData } from '../lib/storage'
import { sfx } from '../lib/sound'

/**
 * Prototype for boss-1, Boss Battle's endless tower (docs/hooks/boss.md).
 * Three looks for the floors after Grumble and for the boss collection:
 * Gear (the four bosses return wearing gear), New monsters (four new
 * creatures, then stars) and Ribbon (a rank ribbon only). Fake data only:
 * nothing here writes to storage or awards XP.
 */

type Dir = 'gear' | 'monsters' | 'ribbon'
type Screen = 'setup' | 'intro' | 'climb' | 'collection' | 'results'

// ---------- the proposed scaling (shared by all three looks) ----------

const lapOf = (floor: number) => Math.floor((floor - 1) / 4)
const baseOf = (floor: number) => BOSSES[(floor - 1) % 4]
const hpAt = (floor: number) => Math.round((baseOf(floor).hp * (1 + 0.3 * lapOf(floor))) / 10) * 10
const paceAt = (floor: number) => Math.max(1.6, baseOf(floor).pace * Math.pow(0.9, lapOf(floor)))
const SAMPLE = levelsFrom({ add: 4, sub: 4, mul: 4, div: 4 })
const strikeSec = (floor: number) => (paceAt(floor) * avgTarget(BOSS_OPS, SAMPLE)) / 1000

// ---------- a little local sound helper, in sound.ts's style ----------

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType, vol: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
/** Proposed sfx.bossClimb: you step up a floor, four quick rising notes (C5 E5 G5 C6, triangle). */
const climbSound = () => [523, 659, 784, 1046].forEach((f, i) => note(f, i * 0.06, 0.09, 'triangle', 0.09))
/** Proposed sfx.bossCollect: a new boss joins the collection, a sparkle (E6 G6 C7, sine) over a soft G5. */
const collectSound = () => { note(784, 0, 0.35, 'sine', 0.05); [1318, 1568, 2093].forEach((f, i) => note(f, 0.04 + i * 0.05, 0.12, 'sine', 0.07)) }

// ---------- Gear: the four bosses with gear on ----------

const HEAD: Record<Shape, number> = { blob: 26, crab: 44, owl: 36, golem: 30 }
const LAP_NAME = ['', 'Horned', 'Armoured', 'King', 'Blazing']
const gearOf = (lap: number) => {
  const l = Math.min(lap, 4)
  return { horns: l === 1 || l === 2, armour: l >= 2, crown: l >= 3, flames: l >= 4 }
}

function Geared({ shape, tone, lap, mood = 'idle', size = 120, dark = false }: { shape: Shape; tone: Tone; lap: number; mood?: BossMood; size?: number; dark?: boolean }) {
  const reduce = useReducedMotion()
  const g = gearOf(lap), t = HEAD[shape]
  const side = PALETTE[tone][1]
  if (dark) return <Silhouette size={size}><BossArt shape={shape} tone={tone} mood="idle" size={size} /></Silhouette>
  return (
    <div className="relative" style={{ width: size, height: size }}>
      {g.flames && (
        <motion.svg viewBox="0 0 120 120" className="absolute inset-0 size-full" style={{ transformOrigin: '50% 90%' }}
          animate={reduce ? undefined : { scaleY: [1, 1.07, 0.97, 1] }} transition={{ duration: 0.9, repeat: Infinity }}>
          <path d="M24 84 Q12 46 32 22 Q32 44 44 46 Q40 18 60 4 Q80 18 76 46 Q88 44 88 22 Q108 46 96 84Z" fill="#ff6b6b" />
          <path d="M34 84 Q26 56 40 38 Q42 54 50 54 Q48 32 60 20 Q72 32 70 54 Q78 54 80 38 Q94 56 86 84Z" fill="#ffc83d" />
        </motion.svg>
      )}
      <div className="absolute inset-0"><BossArt shape={shape} tone={tone} mood={mood} size={size} /></div>
      <svg viewBox="0 0 120 120" className="absolute inset-0 size-full" aria-hidden>
        {g.armour && (
          <g>
            <path d="M40 86 Q60 81 80 86 V99 Q60 106 40 99Z" fill="#c9c3e6" stroke="#8d84b8" strokeWidth="3" strokeLinejoin="round" />
            {[48, 60, 72].map(x => <circle key={x} cx={x} cy="92" r="2.2" fill="#8d84b8" />)}
          </g>
        )}
        {g.horns && [-1, 1].map(d => {
          const x = 60 + d * 15
          return <path key={d} d={`M${x - d * 6} ${t + 4} Q${x + d * 8} ${t - 4} ${x + d * 14} ${t - 16} Q${x + d * 2} ${t - 8} ${x - d * 8} ${t - 1}Z`} fill="#fff4d6" stroke={side} strokeWidth="3" strokeLinejoin="round" />
        })}
        {g.crown && (
          <g>
            <path d={`M45 ${t + 2} L44 ${t - 13} L52 ${t - 5} L60 ${t - 17} L68 ${t - 5} L76 ${t - 13} L75 ${t + 2}Z`} fill="#ffc83d" stroke="#d99a00" strokeWidth="3" strokeLinejoin="round" />
            <circle cx="60" cy={t - 4} r="3" fill="#ff6b6b" />
          </g>
        )}
      </svg>
    </div>
  )
}

const gearName = (floor: number) => `${LAP_NAME[Math.min(lapOf(floor), 4)]} ${baseOf(floor).name}`.trim()

// ---------- New monsters: four new creatures ----------

type Kind = Shape | 'bat' | 'cube' | 'urchin' | 'ghost'
interface Monster { kind: Kind; name: string; tone: Tone; weak: BossOp; shield: BossOp | null; line: string }
const NEW: Monster[] = [
  { kind: 'bat', name: 'Flap', tone: 'violet', weak: 'sub', shield: 'add', line: 'Swoops in fast.' },
  { kind: 'cube', name: 'Blox', tone: 'mint', weak: 'add', shield: 'mul', line: 'Six sides, no soft one. Almost.' },
  { kind: 'urchin', name: 'Prickle', tone: 'pink', weak: 'div', shield: 'sub', line: 'Spiky all round.' },
  { kind: 'ghost', name: 'Wisp', tone: 'lilac', weak: 'mul', shield: 'div', line: 'Now you see it.' },
]
const EIGHT: Monster[] = [...BOSSES.map(b => ({ kind: b.shape as Kind, name: b.name, tone: b.tone as Tone, weak: b.weak, shield: b.shield, line: b.line })), ...NEW]
const monsterAt = (floor: number) => EIGHT[(floor - 1) % 8]
const starsAt = (floor: number) => Math.floor((floor - 1) / 8)

const SPIKES = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2, r = i % 2 ? 32 : 46
  return `${60 + r * Math.cos(a)} ${66 + r * Math.sin(a)}`
}).join(' L')
const NEW_BODY: Record<'bat' | 'cube' | 'urchin' | 'ghost', { d: string; ey: number; er: number }> = {
  bat: { d: 'M60 36 Q88 36 88 68 Q88 100 60 100 Q32 100 32 68 Q32 36 60 36Z M36 60 Q14 38 4 58 Q14 62 12 76 Q22 70 26 84 Q30 74 36 78Z M84 60 Q106 38 116 58 Q106 62 108 76 Q98 70 94 84 Q90 74 84 78Z M42 44 L40 24 L54 38Z M78 44 L80 24 L66 38Z', ey: 62, er: 9 },
  cube: { d: 'M30 34 Q30 26 38 26 H82 Q90 26 90 34 V96 Q90 104 82 104 H38 Q30 104 30 96Z', ey: 56, er: 9 },
  urchin: { d: `M${SPIKES}Z`, ey: 62, er: 8 },
  ghost: { d: 'M28 102 V58 Q28 22 60 22 Q92 22 92 58 V102 L82 94 L72 102 L60 94 L48 102 L38 94Z', ey: 54, er: 10 },
}

function Creature({ kind, tone, mood = 'idle', size = 120, dark = false }: { kind: Kind; tone: Tone; mood?: BossMood; size?: number; dark?: boolean }) {
  if (kind === 'blob' || kind === 'crab' || kind === 'owl' || kind === 'golem') {
    const art = <BossArt shape={kind} tone={tone} mood={dark ? 'idle' : mood} size={size} />
    return dark ? <Silhouette size={size}>{art}</Silhouette> : art
  }
  const [face, side] = PALETTE[tone]
  const { d, ey, er } = NEW_BODY[kind]
  const deep = '#2a1f5c'
  const art = (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="112" rx="38" ry="5" fill="rgb(42 31 92 / .15)" />
      {kind === 'cube' && <path d="M60 26 V12" stroke={side} strokeWidth="4" strokeLinecap="round" />}
      {kind === 'cube' && <circle cx="60" cy="10" r="6" fill="#ff6b6b" />}
      <path d={d} fill={side} transform="translate(0 6)" />
      <path d={d} fill={face} />
      {kind === 'cube' && <path d="M38 32 H82" stroke="#fff" strokeOpacity=".4" strokeWidth="4" strokeLinecap="round" />}
      {[46, 74].map((x, k) => mood === 'hurt'
        ? <path key={x} d={k === 0 ? `M${x - 7} ${ey - 5} L${x + 5} ${ey} L${x - 7} ${ey + 5}` : `M${x + 7} ${ey - 5} L${x - 5} ${ey} L${x + 7} ${ey + 5}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        : <g key={x}><circle cx={x} cy={ey} r={er} fill="#fff" /><circle cx={x + (k === 0 ? 2 : -2)} cy={ey + 2} r={er * 0.5} fill={deep} /></g>)}
      {kind === 'bat' && [54, 66].map(x => <path key={x} d={`M${x - 3} ${ey + 16} L${x} ${ey + 22} L${x + 3} ${ey + 16}`} fill="#fff" />)}
      <path d={`M50 ${ey + 16} Q60 ${ey + 22} 70 ${ey + 16}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" />
    </svg>
  )
  return dark ? <Silhouette size={size}>{art}</Silhouette> : art
}

function Stars({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span className="inline-flex items-center gap-0.5 rounded-full bg-sun px-2 py-0.5 font-display text-sm font-bold text-deep shadow-[0_2px_0_#d99a00]">
      {n <= 3 ? Array.from({ length: n }, (_, i) => <Icon key={i} name="star" size={13} fill="currentColor" weight={0} />) : <><Icon name="star" size={13} fill="currentColor" weight={0} />×{n}</>}
    </span>
  )
}

// ---------- shared bits ----------

function Silhouette({ size, children }: { size: number; children: ReactNode }) {
  return <div style={{ width: size, height: size, filter: 'brightness(0)', opacity: 0.18 }}>{children}</div>
}

function bossFor(dir: Dir, floor: number, size: number, mood: BossMood = 'idle', dark = false) {
  if (dir === 'gear') { const b = baseOf(floor); return <Geared shape={b.shape} tone={b.tone} lap={lapOf(floor)} mood={mood} size={size} dark={dark} /> }
  if (dir === 'monsters') { const m = monsterAt(floor); return <Creature kind={m.kind} tone={m.tone} mood={mood} size={size} dark={dark} /> }
  const b = baseOf(floor)
  return <BossArt shape={b.shape} tone={b.tone} mood={mood} size={size} />
}
function nameFor(dir: Dir, floor: number) {
  if (dir === 'gear') return gearName(floor)
  if (dir === 'monsters') return monsterAt(floor).name
  return baseOf(floor).name
}
function rankFor(dir: Dir, floor: number): ReactNode {
  if (dir === 'monsters') return <Stars n={starsAt(floor)} />
  if (dir === 'ribbon' && lapOf(floor) > 0) return <Stars n={lapOf(floor)} />
  return null
}
function matchFor(dir: Dir, floor: number) {
  if (dir === 'monsters') { const m = monsterAt(floor); return { weak: m.weak, shield: m.shield } }
  const b = baseOf(floor)
  return { weak: b.weak, shield: b.shield }
}

const FAKE_BEST = 7

// ---------- screens ----------

function Setup({ dir, open }: { dir: Dir; open: (s: Screen) => void }) {
  return (
    <div>
      <PageTitle title="Boss Battle" sub="Answer sums to hit the boss before it hits you." back={false} />
      <Card className="flex items-center gap-3">
        {bossFor(dir, 1, 64)}
        <div className="flex-1">
          <div className="font-display text-lg font-bold">An endless tower</div>
          <p className="text-sm font-semibold text-body">
            {dir === 'gear' && 'After Grumble the bosses come back stronger, with new gear each time round. How high can you climb?'}
            {dir === 'monsters' && 'After Grumble come new monsters, then every boss returns with a star. How high can you climb?'}
            {dir === 'ribbon' && 'After Grumble the four bosses come back stronger, a star more each time round. How high can you climb?'}
          </p>
        </div>
      </Card>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best floor: {FAKE_BEST}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best damage: 1,840</span>
      </div>
      {dir === 'ribbon'
        ? <Shelf />
        : (
          <button type="button" onClick={() => { sfx.tap(); open('collection') }} className="mt-4 flex w-full items-center gap-3 rounded-3xl bg-card p-3 text-left shadow-[0_4px_0_var(--color-side)]">
            <div className="flex -space-x-4">{[1, 5, 6].map(f => <div key={f}>{bossFor(dir, f, 44)}</div>)}</div>
            <div className="flex-1">
              <div className="font-display font-bold">{dir === 'gear' ? 'Boss collection' : 'Sticker album'}</div>
              <div className="text-sm font-semibold text-muted">{dir === 'gear' ? '7 of 20 looks' : '7 of 8 monsters'}</div>
            </div>
            <Icon name="back" size={20} className="rotate-180 text-muted" />
          </button>
        )}
      <Btn tone="violet" onClick={() => open('intro')} className="mt-5 w-full py-4 text-2xl">START</Btn>
    </div>
  )
}

/** Ribbon's collection: the four heads on a shelf, each with the most stars you've beaten it at. */
function Shelf() {
  const best = [2, 1, 1, 0]
  return (
    <Card className="mt-4 !p-3">
      <div className="text-[11px] font-extrabold tracking-widest text-muted">TROPHY SHELF</div>
      <div className="mt-1 grid grid-cols-4 items-end gap-1 border-b-[6px] border-side pb-1">
        {BOSSES.map((b, i) => (
          <div key={b.name} className="flex flex-col items-center">
            <BossArt shape={b.shape} tone={b.tone} mood="idle" size={56} />
            <div className="min-h-5"><Stars n={best[i]} /></div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function Intro({ dir, floor, onFight }: { dir: Dir; floor: number; onFight: () => void }) {
  const reduce = useReducedMotion()
  const m = matchFor(dir, floor)
  const isNew = dir === 'monsters' ? floor >= 5 && floor <= 8 : dir === 'gear' ? floor >= 5 && floor <= 20 : false
  return (
    <Card className="text-center">
      <div className="flex items-center justify-center gap-2">
        {dir === 'ribbon'
          ? <span className="rounded-full bg-violet px-3 py-1 font-display font-bold text-white shadow-[0_3px_0_#4a2fc4]">Floor {floor}</span>
          : <span className="text-[11px] font-extrabold tracking-widest text-muted">FLOOR {floor} · BEST {FAKE_BEST}</span>}
        {isNew && <span className="rounded-full bg-sun px-2 py-0.5 text-[11px] font-extrabold tracking-widest text-deep shadow-[0_2px_0_#d99a00]">NEW BOSS</span>}
      </div>
      <motion.div key={`${dir}${floor}`} initial={reduce ? false : { scale: 0.4, y: 30, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className="mx-auto my-1 w-fit">
        {bossFor(dir, floor, 140)}
      </motion.div>
      <div className="flex items-center justify-center gap-2">
        <span className="font-display text-3xl font-bold">{nameFor(dir, floor)}</span>
        {rankFor(dir, floor)}
      </div>
      <div className="font-semibold text-muted">
        {dir === 'monsters' ? monsterAt(floor).line : baseOf(floor).line} {hpAt(floor)} health.
      </div>
      {lapOf(floor) > 0 && (
        <div className="mt-2 rounded-2xl bg-soft p-2 text-sm font-bold text-body">
          Stronger than last time: more health and a faster red bar. It strikes about every {Math.round(strikeSec(floor))} seconds.
        </div>
      )}
      <div className="mt-3 grid gap-2 text-left">
        <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
          <span className="rounded-full bg-sun px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#d99a00]">×2</span>
          <span className="font-semibold"><b>Weak to {SYM[m.weak]}.</b> {SYM[m.weak]} cards hit twice as hard.</span>
        </div>
        {m.shield && (
          <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
            <span className="rounded-full bg-lilac px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#9a85e6]">½</span>
            <span className="font-semibold"><b>Shielded against {SYM[m.shield]}.</b> {SYM[m.shield]} cards hit half as hard.</span>
          </div>
        )}
      </div>
      <Btn tone="coral" className="mt-4 w-full" onClick={onFight}>Fight!</Btn>
    </Card>
  )
}

/** Between floors: you step up one. */
function Climb({ dir, floor, onNext }: { dir: Dir; floor: number; onNext: () => void }) {
  const reduce = useReducedMotion()
  if (dir === 'gear') {
    // A window of the tower: floors stacked, you on the new one, a flag at your best.
    const top = Math.max(floor + 1, 5)
    const floors = Array.from({ length: 5 }, (_, i) => top - i).filter(f => f >= 1)
    return (
      <Card className="text-center">
        <div className="text-[11px] font-extrabold tracking-widest text-muted">{baseOf(floor - 1).name.toUpperCase()} BEATEN</div>
        <div className="font-display text-2xl font-bold">Up to floor {floor}</div>
        <div className="mx-auto mt-3 grid w-64 gap-1.5">
          {floors.map(f => {
            const here = f === floor, done = f < floor
            return (
              <motion.div key={f} layout className={`relative flex items-center gap-2 rounded-2xl px-3 py-1.5 ${here ? 'bg-violet text-white shadow-[0_4px_0_#4a2fc4]' : 'bg-soft'}`}>
                <span className="num w-8 font-display text-lg font-bold">{f}</span>
                <div className={done ? 'opacity-60' : ''}>{bossFor('gear', f, 36, done ? 'ko' : 'idle', f > floor)}</div>
                <span className="flex-1 truncate text-left text-sm font-bold">{f > floor ? '?' : gearName(f)}</span>
                {f === FAKE_BEST && <span className="text-coral"><Icon name="trophy" size={18} /></span>}
                {here && (
                  <motion.div initial={reduce ? false : { y: 46, scale: 0.8 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}>
                    <Mascot mood="cheer" size={34} />
                  </motion.div>
                )}
              </motion.div>
            )
          })}
        </div>
        <Btn tone="violet" className="mt-4 w-full" onClick={onNext}>Meet the next boss</Btn>
      </Card>
    )
  }
  if (dir === 'monsters') {
    const m = monsterAt(floor - 1)
    return (
      <Card className="text-center">
        <div className="text-[11px] font-extrabold tracking-widest text-muted">FLOOR {floor - 1} CLEARED</div>
        <div className="font-display text-2xl font-bold">{m.name} joins your album</div>
        <motion.div initial={reduce ? { opacity: 0 } : { scale: 2.2, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }}
          className="mx-auto mt-3 w-fit rounded-3xl border-4 border-white bg-soft p-2 shadow-[0_5px_0_var(--color-side)]">
          <Creature kind={m.kind} tone={m.tone} size={110} />
          <div className="font-display font-bold">{m.name} <Stars n={starsAt(floor - 1)} /></div>
        </motion.div>
        <Btn tone="violet" className="mt-4 w-full" onClick={onNext}>Up to floor {floor}</Btn>
      </Card>
    )
  }
  return (
    <Card className="text-center">
      <div className="text-[11px] font-extrabold tracking-widest text-muted">{baseOf(floor - 1).name.toUpperCase()} BEATEN</div>
      <div className="my-3 font-display text-7xl font-bold text-violet"><CountUp from={floor - 1} to={floor} duration={0.5} /></div>
      <div className="font-display text-xl font-bold">Floor {floor}</div>
      <Btn tone="violet" className="mt-4 w-full" onClick={onNext}>Meet the next boss</Btn>
    </Card>
  )
}

function Collection({ dir }: { dir: Dir }) {
  const got = (f: number) => f <= FAKE_BEST
  if (dir === 'monsters') {
    return (
      <Card>
        <div className="font-display text-xl font-bold">Sticker album</div>
        <p className="text-sm font-semibold text-muted">Beat a monster to stick it in. Stars show the highest you've beaten it at.</p>
        <div className="mt-3 grid grid-cols-4 gap-2">
          {EIGHT.map((m, i) => (
            <div key={m.name} className={`flex flex-col items-center rounded-2xl p-1 ${got(i + 1) ? 'bg-soft' : 'border-2 border-dashed border-line'}`} style={{ rotate: got(i + 1) ? `${(i % 3) - 1}deg` : undefined }}>
              <Creature kind={m.kind} tone={m.tone} size={62} dark={!got(i + 1)} />
              <div className="text-xs font-bold">{got(i + 1) ? m.name : `Floor ${i + 1}`}</div>
            </div>
          ))}
        </div>
      </Card>
    )
  }
  return (
    <Card>
      <div className="font-display text-xl font-bold">Boss collection</div>
      <p className="text-sm font-semibold text-muted">Each time round, the bosses come back with new gear. Beat a look to keep it.</p>
      <div className="mt-3 grid gap-1">
        {[0, 1, 2, 3, 4].map(lap => (
          <div key={lap} className="flex items-center gap-1">
            <span className="w-16 shrink-0 text-[11px] font-extrabold tracking-wider text-muted">{lap === 0 ? 'FIRST' : LAP_NAME[lap].toUpperCase()}</span>
            {BOSSES.map((b, i) => {
              const f = lap * 4 + i + 1
              return (
                <div key={b.name} className="flex flex-1 flex-col items-center">
                  <Geared shape={b.shape} tone={b.tone} lap={lap} size={52} dark={!got(f)} />
                  <span className="num text-[10px] font-bold text-muted">{got(f) ? '' : `Floor ${f}`}</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </Card>
  )
}

function Results({ dir, record }: { dir: Dir; record: boolean }) {
  const floor = 9
  return (
    <div className="text-center">
      <div className="text-[11px] font-extrabold tracking-widest text-coral">{record ? 'NEW BEST FLOOR!' : `${nameFor(dir, floor).toUpperCase()} WON THIS ONE`}</div>
      <div className="font-display text-4xl font-bold">Floor {floor - 1} cleared</div>
      <div className="mx-auto mt-2 w-fit">{bossFor(dir, floor, 96)}</div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <PopTile label="FLOORS" tone="sun">{floor - 1}</PopTile>
        <PopTile label="DAMAGE" tone="pink">1,960</PopTile>
        <PopTile label="BEST COMBO" tone="orange">9</PopTile>
      </div>
      {dir !== 'ribbon' && (
        <Card className="mt-3 !p-3 text-left">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">{dir === 'gear' ? 'NEW IN YOUR COLLECTION' : 'NEW IN YOUR ALBUM'}</div>
          <div className="mt-1 flex gap-2">
            {[5, 6, 7, 8].map(f => <div key={f} className="flex flex-col items-center">{bossFor(dir, f, 52)}<span className="text-xs font-bold">{nameFor(dir, f)}</span></div>)}
          </div>
        </Card>
      )}
    </div>
  )
}

function ScalingTable() {
  return (
    <Card className="!p-3">
      <div className="font-display text-lg font-bold">How the floors scale (proposed)</div>
      <p className="text-sm font-semibold text-muted">Health × (1 + 0.3 per lap). Pace × 0.9 per lap, never below 1.6. Strike times at level 4 in all four sums; your real time follows your levels.</p>
      <table className="mt-2 w-full text-sm">
        <thead><tr className="text-left text-[11px] tracking-widest text-muted"><th>FLOOR</th><th>BOSS</th><th className="text-right">HEALTH</th><th className="text-right">STRIKES EVERY</th></tr></thead>
        <tbody className="num font-bold">
          {Array.from({ length: 16 }, (_, i) => i + 1).concat([20, 24, 40]).map(f => (
            <tr key={f} className={lapOf(f) % 2 ? 'bg-soft' : ''}>
              <td className="px-1">{f}</td><td>{baseOf(f).name}{lapOf(f) ? ` (lap ${lapOf(f) + 1})` : ''}</td><td className="text-right">{hpAt(f)}</td><td className="px-1 text-right">{strikeSec(f).toFixed(1)} s</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  )
}

export default function BossTowerProto() {
  const [dir, setDir] = useState<Dir>('gear')
  const [screen, setScreen] = useState<Screen>('setup')
  const [floor, setFloor] = useState(5)
  const [record, setRecord] = useState(true)

  const go = (s: Screen) => { setScreen(s); if (s === 'climb') climbSound() }
  const beat = () => { setFloor(f => f + 1); go('climb') }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Endless tower" sub="boss-1 prototype: the floors after Grumble, and the boss collection." back="/lab" />
      <div className="mb-2 flex justify-center">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'gear', label: 'Gear' }, { v: 'monsters', label: 'New monsters' }, { v: 'ribbon', label: 'Ribbon' }]} />
      </div>
      <div className="mb-3 flex flex-wrap justify-center gap-1.5">
        {(['setup', 'intro', 'climb', 'collection', 'results'] as Screen[]).filter(s => !(dir === 'ribbon' && s === 'collection')).map(s => (
          <button key={s} type="button" onClick={() => go(s)} className={`rounded-full px-3 py-1 text-sm font-extrabold ${screen === s ? 'bg-violet text-white' : 'bg-card text-muted shadow-[0_2px_0_var(--color-side)]'}`}>{s}</button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
        <button type="button" className="rounded-full bg-card px-3 py-1 shadow-[0_2px_0_var(--color-side)]" onClick={() => setFloor(f => Math.max(1, f - 1))}>Floor −</button>
        <span className="num">Floor {floor}</span>
        <button type="button" className="rounded-full bg-card px-3 py-1 shadow-[0_2px_0_var(--color-side)]" onClick={() => setFloor(f => f + 1)}>Floor +</button>
        <button type="button" className="rounded-full bg-mint px-3 py-1 text-deep shadow-[0_2px_0_#138a66]" onClick={beat}>Beat boss</button>
        <button type="button" className="rounded-full bg-sun px-3 py-1 text-deep shadow-[0_2px_0_#d99a00]" onClick={collectSound}>Play: new in collection</button>
        <button type="button" className="rounded-full bg-sky px-3 py-1 text-deep shadow-[0_2px_0_#2a9fd6]" onClick={climbSound}>Play: climb</button>
        {screen === 'results' && <button type="button" className="rounded-full bg-card px-3 py-1 shadow-[0_2px_0_var(--color-side)]" onClick={() => setRecord(r => !r)}>{record ? 'Not a record' : 'New record'}</button>}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={dir + screen} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {screen === 'setup' && <Setup dir={dir} open={go} />}
          {screen === 'intro' && <Intro dir={dir} floor={floor} onFight={beat} />}
          {screen === 'climb' && <Climb dir={dir} floor={Math.max(2, floor)} onNext={() => go('intro')} />}
          {screen === 'collection' && <Collection dir={dir} />}
          {screen === 'results' && <Results dir={dir} record={record} />}
        </motion.div>
      </AnimatePresence>

      <div className="mt-6"><ScalingTable /></div>
    </div>
  )
}
