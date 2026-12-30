import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { GROUND, has, W, type Drawing, type Who } from '../lib/cut'
import { fallDone, startFall, stepFall, type Fall as Sim, type FallEvent } from '../lib/cutFall'
import { CutLab, ends, hiss, PiOnFloor, tone, useSim, VB_H, type BoardProps, type Fall } from './cutLab'

/**
 * Cut, look 1: Building site. Wooden beams bolted together on a dirt lot,
 * yours painted yellow and Pi's purple. A cut is a saw: two quick strokes and
 * sawdust, a crack, then each beam comes down on its own, heavy, with a thud
 * and a puff of dust that shakes the ground and what still stands. Pi wears a
 * hard hat and carries its own saw.
 */

const PAINT: Record<Who, { face: string; edge: string; grain: string }> = {
  you: { face: '#f7c548', edge: '#c48f14', grain: '#dba525' },
  pi: { face: '#927bff', edge: '#5539d6', grain: '#7b63f2' },
}
const DIRT = '#c98b52'

export default function CutScaffold() {
  return <CutLab title="Cut · Building site" sub="Wooden beams bolted together. A saw cuts, beams crash down one by one, and the ground feels it."
    Board={Site} fallMs={2600}
    note={<>
      <p><b>What it costs:</b> the most weight of the three. Every landing shakes the lot, scaled by how hard it hit. Beams can plant upright in the dirt for a moment.</p>
      <p className="mt-2"><b>Try:</b> Big fall, then Pi’s turn now (Pi walks over with its own saw). Hover one of your beams: it bows and what hangs from it rattles.</p>
    </>} />
}

const curve = (d: Drawing, i: number, bow: number) => {
  const [a, b] = ends(d, i), len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const cx = (a.x + b.x) / 2 + ((a.y - b.y) / len) * bow * 2, cy = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bow * 2
  return `M${a.x} ${a.y}Q${cx} ${cy} ${b.x} ${b.y}`
}

function Beam({ path, who, animate }: { path: string; who: Who; animate: boolean }) {
  const p = PAINT[who]
  const P = (props: { stroke: string; strokeWidth: number; strokeDasharray?: string; transform?: string; strokeOpacity?: number }) =>
    animate ? <motion.path initial={false} animate={{ d: path }} transition={{ type: 'spring', stiffness: 340, damping: 14 }} fill="none" strokeLinecap="butt" {...props} />
      : <path d={path} fill="none" strokeLinecap="butt" {...props} />
  return <>
    {P({ stroke: '#000', strokeOpacity: 0.12, strokeWidth: 13, transform: 'translate(2 4)' })}
    {P({ stroke: p.edge, strokeWidth: 13 })}
    {P({ stroke: p.face, strokeWidth: 10 })}
    {P({ stroke: p.grain, strokeWidth: 1.4, strokeDasharray: '16 5 4 9', transform: 'translate(0 -2)' })}
    {P({ stroke: p.grain, strokeWidth: 1.2, strokeDasharray: '7 11 12 6', transform: 'translate(0 2)' })}
  </>
}

export function Site({ d, mask, falls, lit, litWho, bend, onTap, onHover, pi, youSnap, reduce }: BoardProps) {
  const [jolt, setJolt] = useState(0)
  const joints = d.nodes.flatMap((n, k) => (!n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  const feet = d.nodes.flatMap((n, k) => (n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  return (
    <div className="relative overflow-hidden rounded-2xl">
      <svg viewBox={`0 0 ${W} ${VB_H}`} className="block w-full touch-manipulation select-none">
        <defs><clipPath id="sc-above"><rect x={-200} y={-400} width={W + 400} height={400 + GROUND + 8} /></clipPath></defs>
        <rect width={W} height={VB_H} fill="#e9f5ff" />
        {/* A crane far away, for depth. */}
        <g stroke="#c9dbea" strokeWidth={4} fill="none" strokeLinecap="round">
          <path d="M300 250V40M300 44H200M300 44H330M210 44v30" /><path d="M300 60l-12 -16M300 80l-12-16" strokeWidth={2} />
        </g>
        <motion.g key={jolt} initial={{ y: 0 }} animate={reduce || !jolt ? { y: 0 } : { y: [0, 3, -2, 1, 0] }} transition={{ duration: 0.28 }}>
          <rect x={0} y={GROUND} width={W} height={VB_H - GROUND} fill={DIRT} />
          <rect x={0} y={GROUND} width={W} height={5} fill="#a86d3a" />
          {Array.from({ length: 16 }, (_, k) => <ellipse key={k} cx={(k * 53) % W + 8} cy={GROUND + 14 + ((k * 17) % 34)} rx={3 + (k % 3)} ry={2} fill="#a8703d" />)}
          {feet.map(k => <rect key={k} x={d.nodes[k].x - 13} y={GROUND - 3} width={26} height={9} rx={2} fill="#b8bcc6" stroke="#8e939e" />)}
          <g clipPath="url(#sc-above)" style={{ pointerEvents: 'none' }}>
            {falls.map(f => <Crash key={f.key} d={d} f={f} left={mask} reduce={reduce} onLand={hard => setJolt(j => (hard > 0.35 ? j + 1 : j))} />)}
          </g>
          {d.sticks.map((s, i) => has(mask, i) && (
            <motion.g key={i} role={onTap && s.who === 'you' ? 'button' : undefined} tabIndex={onTap && s.who === 'you' ? 0 : undefined}
              aria-label={onTap && s.who === 'you' ? `Saw your beam ${i + 1}` : undefined}
              onClick={onTap && s.who === 'you' ? () => onTap(i) : undefined}
              onKeyDown={e => { if (onTap && s.who === 'you' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap(i) } }}
              onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(i)} onBlur={() => onHover(null)}
              animate={has(lit, i) && bend !== i && !reduce ? { x: [0, 1.2, -1.2, 0.6, 0] } : { x: 0 }}
              transition={has(lit, i) && bend !== i && !reduce ? { duration: 0.16, repeat: Infinity } : { duration: 0.1 }}
              style={{ cursor: onTap && s.who === 'you' ? 'pointer' : 'default', outline: 'none' }}>
              {has(lit, i) && <path d={curve(d, i, bend === i && !reduce ? 4 : 0)} stroke={PAINT[litWho].face} strokeOpacity={0.35} strokeWidth={24} fill="none" />}
              <Beam path={curve(d, i, bend === i && !reduce ? 4 : 0)} who={s.who} animate={!reduce} />
              <path d={curve(d, i, 0)} stroke="transparent" strokeWidth={30} fill="none" />
            </motion.g>
          ))}
          {joints.map(k => {
            const p = d.nodes[k]
            return <g key={k} style={{ pointerEvents: 'none' }}>
              <polygon points={hex(p.x, p.y + 1.5, 7.5)} fill="#7d8592" />
              <polygon points={hex(p.x, p.y, 7.5)} fill="#c3c9d3" stroke="#7d8592" strokeWidth={1} />
              <circle cx={p.x} cy={p.y} r={2.6} fill="#7d8592" />
            </g>
          })}
          {falls.map(f => !reduce && <Saw key={`saw${f.key}`} d={d} i={f.at} who={f.who} />)}
          {youSnap > 0 && <g key={`y${youSnap}`} transform="translate(70 70) scale(1.5)"><SawTool who="you" strokes={2} /></g>}
          <PiOnFloor pi={pi} y={VB_H - 2} reduce={reduce} wear={<HardHat />} tool={<g transform="scale(0.8) rotate(-30)"><SawTool key={pi.snap} who="pi" strokes={pi.snap ? 2 : 0} /></g>} />
        </motion.g>
      </svg>
    </div>
  )
}

const hex = (x: number, y: number, r: number) => Array.from({ length: 6 }, (_, k) => `${x + r * Math.cos((k * Math.PI) / 3 + Math.PI / 6)},${y + r * Math.sin((k * Math.PI) / 3 + Math.PI / 6)}`).join(' ')

function HardHat() {
  return <g>
    <path d="M22 31Q52 -4 82 31Z" fill="#ffc83d" stroke="#d99a00" strokeWidth={2} />
    <rect x={15} y={29} width={74} height={7} rx={3.5} fill="#ffc83d" stroke="#d99a00" strokeWidth={2} />
    <path d="M52 6V30" stroke="#d99a00" strokeWidth={3} />
  </g>
}

/** A hand saw, blade along +x from the handle at 0,0. `strokes` back-and-forths, then rest. */
function SawTool({ who, strokes }: { who: Who; strokes: number }) {
  return (
    <motion.g initial={{ x: 0 }} animate={strokes ? { x: Array.from({ length: strokes * 2 + 1 }, (_, k) => (k % 2 ? 9 : -3)) } : { x: 0 }}
      transition={{ duration: 0.09 * strokes * 2 || 0.1, ease: 'linear' }}>
      <path d="M4 -5L30 -3L30 4L4 5Z" fill="#dfe5ee" stroke="#8a95a8" strokeWidth={1} />
      <path d={`M5 5${Array.from({ length: 9 }, (_, k) => `L${7 + k * 2.8} 7.5L${8.4 + k * 2.8} 5`).join('')}`} fill="#8a95a8" />
      <rect x={-8} y={-6} width={12} height={12} rx={4} fill={PAINT[who].face} stroke={PAINT[who].edge} strokeWidth={2} />
      <rect x={-4.5} y={-2.5} width={5} height={5} rx={1.5} fill="#fff" fillOpacity={0.8} />
    </motion.g>
  )
}

/** The saw at the cut: two quick strokes across the beam, a spray of sawdust, then a crack. */
function Saw({ d, i, who }: { d: Drawing; i: number; who: Who }) {
  const [a, b] = ends(d, i), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90
  useEffect(() => {
    for (let k = 0; k < 2; k++) hiss(k * 0.085, 0.07, 0.12, 2800, 900, 'bandpass')
    const t = window.setTimeout(() => { hiss(0, 0.06, 0.25, 6000, 1200); tone(95, 0, 0.09, 'square', 0.05, 45) }, 170)
    return () => clearTimeout(t)
  }, [])
  return (
    <motion.g initial={{ opacity: 1 }} animate={{ opacity: [1, 1, 0] }} transition={{ duration: 0.5, times: [0, 0.5, 1] }} style={{ pointerEvents: 'none' }}>
      <g transform={`translate(${mx} ${my}) rotate(${deg}) translate(-16 0)`}><SawTool who={who} strokes={2} /></g>
      {Array.from({ length: 8 }, (_, k) => (
        <motion.circle key={k} cx={mx} cy={my} r={1.8} fill="#e8c98f" initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: (k - 3.5) * 5, y: [0, -8 - (k % 3) * 3, 18], opacity: [1, 1, 0] }} transition={{ duration: 0.45, delay: 0.03 * k }} />
      ))}
    </motion.g>
  )
}

type Dust = { x: number; age: number; size: number }

/** The beams a cut brought down, each its own heavy body, with dust where they land. */
function Crash({ d, f, left, reduce, onLand }: { d: Drawing; f: Fall; left: number; reduce: boolean; onLand: (hard: number) => void }) {
  const sim = useSim<{ fall: Sim; dust: Dust[] }>(
    () => ({ fall: startFall(d, f.mask, left & ~f.mask, f.at, (Math.random() * 2 ** 32) >>> 0), dust: [] }),
    (s, dt) => {
      const ev: FallEvent[] = stepFall(s.fall, dt)
      for (const e of ev) {
        const c = s.fall.canes.find(x => x.i === e.i)
        if (c && e.hard > 0.15) s.dust.push({ x: c.x, age: 0, size: 10 + 22 * e.hard })
        if (e.hard > 0.2) { tone(110 - 40 * e.hard, 0, 0.16, 'sine', 0.12 + 0.2 * e.hard, 50); hiss(0, 0.1, 0.06 + 0.12 * e.hard, 700, 120) }
        onLand(e.hard)
      }
      s.dust.forEach(p => { p.age += dt }); s.dust = s.dust.filter(p => p.age < 0.6)
      return !fallDone(s.fall) || s.dust.length > 0
    }, !reduce)
  if (reduce) return <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }}>{d.sticks.map((s, i) => has(f.mask, i) && <Beam key={i} path={curve(d, i, 0)} who={s.who} animate={false} />)}</motion.g>
  return <g>
    {sim.fall.canes.map(c => c.phase !== 'gone' && (
      <g key={c.i} transform={`translate(${c.x} ${c.y}) rotate(${(c.a * 180) / Math.PI})`} opacity={c.alpha}>
        <Beam path={`M${-c.len / 2} 0L${c.len / 2} 0`} who={d.sticks[c.i].who} animate={false} />
      </g>
    ))}
    {sim.dust.map((p, k) => <circle key={k} cx={p.x} cy={GROUND - 4 - p.age * 18} r={p.size * (0.4 + p.age * 1.4)} fill="#d9c2a3" opacity={0.55 * (1 - p.age / 0.6)} />)}
  </g>
}

