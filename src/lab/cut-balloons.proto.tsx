import { useEffect } from 'react'
import { motion } from 'motion/react'
import { GROUND, has, W, type Drawing, type Who } from '../lib/cut'
import { CutLab, ends, PiOnFloor, tone, useSim, VB_H, type BoardProps, type Fall } from './cutLab'

/**
 * Cut, look 2: Balloons. The drawing is ribbons tied to pegs in the grass,
 * with a balloon at every knot; yours are yellow ribbons, Pi's purple. A cut
 * snips a ribbon, and everything no longer tied down floats up, each bunch
 * drifting its own way, and pops at the top in a burst of confetti. The tower
 * falls up instead of down. Pi wears a party hat and carries a pin.
 */

const RIB: Record<Who, readonly [string, string]> = { you: ['#ffc83d', '#d99a00'], pi: ['#7b61ff', '#4a2fc4'] }
const BALLOON = ['#ff8fb8', '#6fd3ff', '#b8f28c', '#ff9f7a', '#ffe17a', '#c4b2ff']
const BR = 11
const TOP = 14

export default function CutBalloons() {
  return <CutLab title="Cut · Balloons" sub="Ribbons and balloons tied to the grass. Snip a ribbon, and whatever isn't tied down floats away and pops."
    Board={Garden} fallMs={3600}
    note={<>
      <p><b>What it costs:</b> the falls go up, so they're slower and gentler than a crash, and the reward is the pops at the top. Each bunch drifts its own way and pops balloon by balloon, so no two look alike.</p>
      <p className="mt-2"><b>Try:</b> Big fall. Hover one of your ribbons: it pulls taut and the balloons it would free tug upward.</p>
    </>} />
}

/** Stick i as a ribbon: a gentle S that sways, or straight when it's pulled taut. */
const ribbon = (d: Drawing, i: number, bow: number) => {
  const [a, b] = ends(d, i), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (a.y - b.y) / len, ny = (b.x - a.x) / len
  const c1x = a.x + (b.x - a.x) / 3 + nx * bow, c1y = a.y + (b.y - a.y) / 3 + ny * bow
  const c2x = a.x + ((b.x - a.x) * 2) / 3 - nx * bow, c2y = a.y + ((b.y - a.y) * 2) / 3 - ny * bow
  return `M${a.x} ${a.y}C${c1x} ${c1y} ${c2x} ${c2y} ${b.x} ${b.y}`
}

function Ribbon({ d, i, who, taut, reduce, sway = true }: { d: Drawing; i: number; who: Who; taut: boolean; reduce: boolean; sway?: boolean }) {
  const [face, edge] = RIB[who]
  const bow = taut || reduce || !sway ? 0 : 5
  const props = (still: boolean) => still || taut
    ? { d: ribbon(d, i, bow) }
    : { initial: { d: ribbon(d, i, bow) }, animate: { d: [ribbon(d, i, bow), ribbon(d, i, -bow), ribbon(d, i, bow)] }, transition: { duration: 2.4 + (i % 4) * 0.35, repeat: Infinity, ease: 'easeInOut' as const } }
  const still = reduce || !sway
  return <>
    <motion.path {...props(still)} stroke={edge} strokeWidth={6.5} fill="none" strokeLinecap="round" />
    <motion.path {...props(still)} stroke={face} strokeWidth={4.5} fill="none" strokeLinecap="round" />
    <motion.path {...props(still)} stroke="#fff" strokeOpacity={0.6} strokeWidth={1.2} fill="none" strokeDasharray="10 8" />
  </>
}

function Balloon({ x, y, k, tug = false, reduce }: { x: number; y: number; k: number; tug?: boolean; reduce: boolean }) {
  const c = BALLOON[k % BALLOON.length]
  return (
    <motion.g initial={false} animate={{ y: tug && !reduce ? [-5, -7, -5] : 0 }} transition={tug && !reduce ? { duration: 0.3, repeat: Infinity } : { type: 'spring', stiffness: 300, damping: 14 }}>
      <path d={`M${x - 3} ${y + BR + 3}L${x} ${y + BR - 1}L${x + 3} ${y + BR + 3}Z`} fill={c} />
      <ellipse cx={x} cy={y} rx={BR} ry={BR * 1.12} fill={c} />
      <ellipse cx={x} cy={y} rx={BR} ry={BR * 1.12} fill="#000" fillOpacity={0.08} transform={`translate(2 2)`} style={{ mixBlendMode: 'multiply' }} />
      <ellipse cx={x} cy={y} rx={BR} ry={BR * 1.12} fill={c} transform="translate(-0.5 -0.5)" />
      <ellipse cx={x - 4} cy={y - 5} rx={3} ry={4.5} fill="#fff" fillOpacity={0.7} transform={`rotate(-25 ${x - 4} ${y - 5})`} />
    </motion.g>
  )
}

export function Garden({ d, mask, falls, lit, litWho, bend, onTap, onHover, pi, youSnap, reduce }: BoardProps) {
  const knots = d.nodes.flatMap((n, k) => (!n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  const pegs = d.nodes.flatMap((n, k) => (n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  const tug = (k: number) => d.sticks.every((s, i) => !has(mask, i) || (s.a !== k && s.b !== k) || has(lit, i))
  return (
    <div className="relative overflow-hidden rounded-2xl">
      <svg viewBox={`0 0 ${W} ${VB_H}`} className="block w-full touch-manipulation select-none">
        <rect width={W} height={VB_H} fill="#e8f6ff" />
        <g fill="#ffffff" opacity={0.9}>
          <ellipse cx={70} cy={40} rx={34} ry={11} /><ellipse cx={92} cy={33} rx={20} ry={12} />
          <ellipse cx={285} cy={70} rx={30} ry={10} /><ellipse cx={268} cy={64} rx={16} ry={10} />
        </g>
        {falls.map(f => <Float key={f.key} d={d} f={f} left={mask} reduce={reduce} />)}
        <rect x={0} y={GROUND} width={W} height={VB_H - GROUND} fill="#8fd46b" />
        <rect x={0} y={GROUND} width={W} height={4} fill="#6fbf4a" />
        {Array.from({ length: 30 }, (_, k) => <path key={k} d={`M${k * 12 + 4} ${GROUND + 2}l2 -6l2 6`} fill="#6fbf4a" />)}
        {pegs.map(k => <g key={k}><rect x={d.nodes[k].x - 2.5} y={GROUND - 4} width={5} height={14} rx={1.5} fill="#9aa1ad" /><circle cx={d.nodes[k].x} cy={GROUND - 4} r={3.5} fill="none" stroke="#9aa1ad" strokeWidth={2} /></g>)}
        {d.sticks.map((s, i) => has(mask, i) && (
          <motion.g key={i} role={onTap && s.who === 'you' ? 'button' : undefined} tabIndex={onTap && s.who === 'you' ? 0 : undefined}
            aria-label={onTap && s.who === 'you' ? `Snip your ribbon ${i + 1}` : undefined}
            onClick={onTap && s.who === 'you' ? () => onTap(i) : undefined}
            onKeyDown={e => { if (onTap && s.who === 'you' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap(i) } }}
            onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(i)} onBlur={() => onHover(null)}
            animate={{ y: has(lit, i) && bend !== i && !reduce ? -4 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 14 }}
            style={{ cursor: onTap && s.who === 'you' ? 'pointer' : 'default', outline: 'none' }}>
            {has(lit, i) && <path d={ribbon(d, i, 0)} stroke={RIB[litWho][0]} strokeOpacity={0.35} strokeWidth={20} fill="none" strokeLinecap="round" />}
            <Ribbon d={d} i={i} who={s.who} taut={bend === i} reduce={reduce} />
            <path d={ribbon(d, i, 0)} stroke="transparent" strokeWidth={30} fill="none" />
          </motion.g>
        ))}
        {knots.map(k => <g key={k} style={{ pointerEvents: 'none' }}><Balloon x={d.nodes[k].x} y={d.nodes[k].y} k={k} tug={lit !== 0 && tug(k)} reduce={reduce} /></g>)}
        {falls.map(f => !reduce && <Snip key={`s${f.key}`} d={d} i={f.at} who={f.who} />)}
        {youSnap > 0 && <g key={`y${youSnap}`} transform="translate(60 120) scale(1.6)"><Scissors who="you" snaps={2} fade /></g>}
        <PiOnFloor pi={pi} y={VB_H - 2} reduce={reduce} lookUp wear={<PartyHat />} tool={<g key={pi.snap} transform="rotate(-50)"><Pin pokes={pi.snap ? 2 : 0} /></g>} />
      </svg>
    </div>
  )
}

function PartyHat() {
  return <g>
    <path d="M38 24L52 -16L66 24Z" fill="#6fd3ff" stroke="#2a9fd6" strokeWidth={2} strokeLinejoin="round" />
    <path d="M42 13L60 8M46 1L57 -3" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
    <circle cx={52} cy={-17} r={5} fill="#ff8fb8" />
  </g>
}

function Pin({ pokes }: { pokes: number }) {
  return <motion.g initial={{ x: 0 }} animate={pokes ? { x: [0, 8, 0, 8, 0] } : { x: 0 }} transition={{ duration: 0.45 }}>
    <path d="M0 0L22 0" stroke="#9aa1ad" strokeWidth={1.8} strokeLinecap="round" />
    <circle cx={0} cy={0} r={4} fill="#ff6b6b" />
  </motion.g>
}

function Scissors({ who, snaps, fade = false }: { who: Who; snaps: number; fade?: boolean }) {
  const open = Array.from({ length: snaps * 2 + 1 }, (_, k) => (k % 2 ? 2 : 24))
  return (
    <motion.g initial={{ opacity: 1 }} animate={fade ? { opacity: [1, 1, 0] } : { opacity: 1 }} transition={{ duration: 0.9, times: [0, 0.6, 1] }}>
      {[-1, 1].map(s => (
        <motion.g key={s} initial={{ rotate: s * 24 }} animate={{ rotate: open.map(o => s * o) }} transition={{ duration: 0.11 * snaps * 2 || 0.1 }}>
          {/* An invisible frame centred on the pivot, so the blade turns about it. */}
          <rect x={-24} y={-10} width={48} height={20} fill="transparent" />
          <path d="M0 -2L21 -0.5Q23 0 21 0.5L0 2Z" fill="#e9eef6" stroke="#8f9bb0" strokeWidth={1} />
          <ellipse cx={-9} cy={s * 5} rx={5.5} ry={4} fill="none" stroke={RIB[who][0]} strokeWidth={3} />
        </motion.g>
      ))}
    </motion.g>
  )
}

/** The snip: scissors close across the ribbon, and its two cut ends curl. */
function Snip({ d, i, who }: { d: Drawing; i: number; who: Who }) {
  const [a, b] = ends(d, i), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90
  useEffect(() => { tone(2400, 0, 0.025, 'triangle', 0.09); tone(1700, 0.045, 0.04, 'triangle', 0.08, 1300) }, [])
  return <motion.g initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.45, times: [0, 0.55, 1] }} style={{ pointerEvents: 'none' }}>
    <g transform={`translate(${mx} ${my}) rotate(${deg}) translate(-10 0)`}><Scissors who={who} snaps={1} /></g>
  </motion.g>
}

type Bunch = { sticks: number[]; balloons: number[]; popped: Set<number>; y: number; vy: number; lift: number; amp: number; w: number; ph: number; rot: number; fall: boolean; alpha: number }
type Bit = { x: number; y: number; vx: number; vy: number; age: number; c: string }

/** What a snip set free: each bunch floats up its own way and pops balloon by balloon at the top. */
function Float({ d, f, left, reduce }: { d: Drawing; f: Fall; left: number; reduce: boolean }) {
  const sim = useSim<{ t: number; bunches: Bunch[]; bits: Bit[] }>(() => {
    const free = d.sticks.flatMap((_, i) => (has(f.mask, i) ? [i] : []))
    const held = new Set(d.sticks.flatMap((s, i) => (has(left, i) && !has(f.mask, i) ? [s.a, s.b] : [])))
    // Bunches: freed ribbons joined through a knot above the grass.
    const seen = new Set<number>(), bunches: Bunch[] = []
    for (const i of free) {
      if (seen.has(i)) continue
      const group = [i]; seen.add(i)
      for (let g = 0; g < group.length; g++) {
        const s = d.sticks[group[g]]
        for (const j of free) {
          if (seen.has(j)) continue
          const t = d.sticks[j]
          if ([t.a, t.b].some(n => !d.nodes[n].ground && (n === s.a || n === s.b))) { seen.add(j); group.push(j) }
        }
      }
      const balloons = [...new Set(group.flatMap(j => [d.sticks[j].a, d.sticks[j].b]))].filter(n => !d.nodes[n].ground && !held.has(n))
      bunches.push({
        sticks: group, balloons, popped: new Set(), y: 0, vy: 0, lift: 180 + Math.random() * 160, amp: 6 + Math.random() * 12,
        w: 1.4 + Math.random() * 1.2, ph: Math.random() * 6.3, rot: (Math.random() - 0.5) * 16, fall: balloons.length === 0, alpha: 1,
      })
    }
    return { t: 0, bunches, bits: [] }
  }, (s, dt) => {
    s.t += dt
    if (s.t < 0.12) return true
    for (const b of s.bunches) {
      if (b.fall) { b.vy += 260 * dt; b.y += b.vy * dt; b.alpha = Math.max(0, b.alpha - dt * 1.4); continue }
      b.vy -= b.lift * dt; b.vy *= 1 - 0.6 * dt; b.y += b.vy * dt
      const dx = Math.sin(s.t * b.w + b.ph) * b.amp
      for (const n of b.balloons) {
        if (b.popped.has(n) || d.nodes[n].y + b.y > TOP) continue
        b.popped.add(n)
        const x = d.nodes[n].x + dx
        for (let k = 0; k < 14; k++) s.bits.push({ x, y: TOP, vx: (Math.random() - 0.5) * 220, vy: -60 - Math.random() * 140, age: 0, c: k % 2 ? BALLOON[n % BALLOON.length] : RIB[d.sticks[b.sticks[0]].who][0] })
        tone(520 + Math.random() * 200, 0, 0.07, 'sine', 0.18, 1150); tone(2100, 0.01, 0.025, 'triangle', 0.05)
      }
      if (b.popped.size === b.balloons.length) b.alpha = Math.max(0, b.alpha - dt * 1.5)
    }
    for (const p of s.bits) { p.age += dt; p.vy += 300 * dt; p.vx *= 1 - 1.5 * dt; p.x += p.vx * dt; p.y += p.vy * dt }
    s.bits = s.bits.filter(p => p.age < 1.1)
    return s.bunches.some(b => b.alpha > 0) || s.bits.length > 0
  }, !reduce)
  if (reduce) return <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }}>{d.sticks.map((s, i) => has(f.mask, i) && <Ribbon key={i} d={d} i={i} who={s.who} taut reduce />)}</motion.g>
  return <g style={{ pointerEvents: 'none' }}>
    {sim.bunches.map((b, k) => {
      const dx = b.fall ? 0 : Math.sin(sim.t * b.w + b.ph) * b.amp
      const cx = b.sticks.reduce((a, i) => a + (d.nodes[d.sticks[i].a].x + d.nodes[d.sticks[i].b].x) / 2, 0) / b.sticks.length
      return <g key={k} opacity={b.alpha} transform={`translate(${dx} ${b.y}) rotate(${b.fall ? 0 : Math.sin(sim.t * b.w * 0.7 + b.ph) * b.rot} ${cx} ${GROUND})`}>
        {b.sticks.map(i => <Ribbon key={i} d={d} i={i} who={d.sticks[i].who} taut={false} reduce sway={false} />)}
        {b.balloons.filter(n => !b.popped.has(n)).map(n => <Balloon key={n} x={d.nodes[n].x} y={d.nodes[n].y} k={n} reduce />)}
      </g>
    })}
    {sim.bits.map((p, k) => <rect key={k} x={p.x} y={p.y} width={4} height={6} rx={1} fill={p.c} opacity={1 - p.age / 1.1} transform={`rotate(${p.age * 600 + k * 40} ${p.x + 2} ${p.y + 3})`} />)}
  </g>
}
