import { useEffect, useMemo } from 'react'
import { motion } from 'motion/react'
import { GROUND, has, W, type Drawing, type Who } from '../lib/cut'
import { fallDone, startFall, stepFall, type Fall as Sim } from '../lib/cutFall'
import { CutLab, ends, hiss, PiOnFloor, tone, useSim, VB_H, type BoardProps, type Fall } from './cutLab'

/**
 * Cut, look 3: Icicles. The drawing hangs upside down from a snowy ledge,
 * made of icicles frozen together; yours are honey ice, Pi's grape ice. The
 * rule reads the same with the ledge as the ground: whatever is no longer
 * joined to the ledge falls. A cut cracks the ice, and each piece drops and
 * shatters on the snow below into skittering shards. Pi stands in the snow in
 * a woolly hat and cuts by throwing a snowball.
 */

const ICE: Record<Who, { face: string; edge: string }> = { you: { face: '#ffe28a', edge: '#e0a91c' }, pi: { face: '#bcaaff', edge: '#6a50e6' } }
const LEDGE = 38
const SNOW = GROUND - 2

/** The drawing hung from the ledge: the ground becomes the ledge, and up becomes down. */
const hang = (d: Drawing): Drawing => ({ ...d, nodes: d.nodes.map(n => ({ ...n, y: LEDGE + (GROUND - n.y) * 0.86 })) })

export default function CutIcicles() {
  return <CutLab title="Cut · Icicles" sub="Icicles frozen together, hanging from a snowy ledge. Crack one, and whatever no longer hangs from the ledge drops and shatters."
    Board={Cave} fallMs={2600}
    note={<>
      <p><b>What it costs:</b> the drawing is upside down, so the rule reads as “what still hangs from the ledge”. That's a new way to see the same game, but players used to towers have to flip it in their heads once. The shatter is the biggest reward of the three.</p>
      <p className="mt-2"><b>Try:</b> Big fall, then Pi’s turn now (Pi throws a snowball). Hover one of yours: hairline cracks run along it and what hangs below shivers.</p>
    </>} />
}

const zig = (d: Drawing, i: number, n = 5, amp = 3) => {
  const [a, b] = ends(d, i), len = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (a.y - b.y) / len, ny = (b.x - a.x) / len
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = 0.2 + (0.6 * k) / n, s = k % 2 ? amp : -amp
    return `${k ? 'L' : 'M'}${a.x + (b.x - a.x) * t + nx * s} ${a.y + (b.y - a.y) * t + ny * s}`
  }).join('')
}

function Icicle({ path, who }: { path: string; who: Who }) {
  const c = ICE[who]
  return <>
    <path d={path} stroke="#5aa8d8" strokeOpacity={0.55} strokeWidth={15} strokeLinecap="round" fill="none" />
    <path d={path} stroke={c.edge} strokeOpacity={0.8} strokeWidth={13} strokeLinecap="round" fill="none" />
    <path d={path} stroke={c.face} strokeOpacity={0.95} strokeWidth={10} strokeLinecap="round" fill="none" />
    <path d={path} stroke="#fff" strokeOpacity={0.85} strokeWidth={2} strokeLinecap="round" fill="none" transform="translate(-2 -1)" />
    <path d={path} stroke="#fff" strokeOpacity={0.5} strokeWidth={1.2} strokeDasharray="2 7" fill="none" transform="translate(2 1)" />
  </>
}

export function Cave({ d: raw, mask, falls, lit, litWho, bend, onTap, onHover, pi, youSnap, reduce }: BoardProps) {
  const d = useMemo(() => hang(raw), [raw])
  const knots = d.nodes.flatMap((n, k) => (!n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  const holds = d.nodes.flatMap((n, k) => (n.ground && d.sticks.some((s, i) => has(mask, i) && (s.a === k || s.b === k)) ? [k] : []))
  // A few drips from the lowest knots.
  const drips = [...knots].sort((a, b) => d.nodes[b].y - d.nodes[a].y).slice(0, 3)
  return (
    <div className="relative overflow-hidden rounded-2xl">
      <svg viewBox={`0 0 ${W} ${VB_H}`} className="block w-full touch-manipulation select-none">
        <rect width={W} height={VB_H} fill="#dcefff" />
        {!reduce && Array.from({ length: 10 }, (_, k) => (
          <motion.circle key={k} cx={(k * 37 + 15) % W} r={1.6 + (k % 3) * 0.6} fill="#fff" initial={{ cy: -10 }} animate={{ cy: SNOW }}
            transition={{ duration: 6 + (k % 4), repeat: Infinity, delay: k * 0.7, ease: 'linear' }} />
        ))}
        {/* The ledge */}
        <rect x={0} y={0} width={W} height={LEDGE - 6} fill="#ffffff" />
        {Array.from({ length: 13 }, (_, k) => <circle key={k} cx={k * 30 + 8} cy={LEDGE - 6} r={k % 2 ? 9 : 12} fill="#b9dcf5" />)}
        {Array.from({ length: 13 }, (_, k) => <circle key={`w${k}`} cx={k * 30 + 8} cy={LEDGE - 9} r={k % 2 ? 9 : 12} fill="#ffffff" />)}
        {falls.map(f => <Shatter key={f.key} d={d} f={f} left={mask} reduce={reduce} />)}
        {/* The snow below */}
        <path d={`M0 ${SNOW}Q90 ${SNOW - 8} 180 ${SNOW}T360 ${SNOW}V${VB_H}H0Z`} fill="#ffffff" />
        <path d={`M0 ${SNOW + 4}Q90 ${SNOW - 4} 180 ${SNOW + 4}T360 ${SNOW + 4}`} stroke="#b9dcf5" strokeWidth={3} fill="none" />
        {holds.map(k => <ellipse key={k} cx={d.nodes[k].x} cy={LEDGE - 2} rx={9} ry={5} fill="#d9efff" />)}
        {d.sticks.map((s, i) => has(mask, i) && (
          <motion.g key={i} role={onTap && s.who === 'you' ? 'button' : undefined} tabIndex={onTap && s.who === 'you' ? 0 : undefined}
            aria-label={onTap && s.who === 'you' ? `Crack your icicle ${i + 1}` : undefined}
            onClick={onTap && s.who === 'you' ? () => onTap(i) : undefined}
            onKeyDown={e => { if (onTap && s.who === 'you' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onTap(i) } }}
            onMouseEnter={() => onHover(i)} onMouseLeave={() => onHover(null)} onFocus={() => onHover(i)} onBlur={() => onHover(null)}
            animate={has(lit, i) && bend !== i && !reduce ? { x: [0, 0.9, -0.9, 0] } : { x: 0 }}
            transition={has(lit, i) && bend !== i && !reduce ? { duration: 0.12, repeat: Infinity } : { duration: 0.1 }}
            style={{ cursor: onTap && s.who === 'you' ? 'pointer' : 'default', outline: 'none' }}>
            {has(lit, i) && <path d={line(d, i)} stroke={ICE[litWho].face} strokeOpacity={0.45} strokeWidth={22} strokeLinecap="round" fill="none" />}
            <Icicle path={line(d, i)} who={s.who} />
            {bend === i && !reduce && <motion.path d={zig(d, i)} stroke="#fff" strokeWidth={1.4} fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />}
            <path d={line(d, i)} stroke="transparent" strokeWidth={30} fill="none" />
          </motion.g>
        ))}
        {knots.map(k => {
          const p = d.nodes[k]
          return <g key={k} style={{ pointerEvents: 'none' }}>
            <circle cx={p.x} cy={p.y} r={7} fill="#e6f5ff" stroke="#9fd3f0" strokeWidth={1.5} />
            {[0, 60, 120].map(a => <path key={a} d={`M${p.x - 5} ${p.y}H${p.x + 5}`} stroke="#9fd3f0" strokeWidth={1.4} transform={`rotate(${a} ${p.x} ${p.y})`} />)}
          </g>
        })}
        {!reduce && drips.map((k, n) => (
          <motion.circle key={`drip${k}`} cx={d.nodes[k].x} r={2} fill="#9fd3f0" initial={{ cy: d.nodes[k].y + 6, opacity: 0 }}
            animate={{ cy: [d.nodes[k].y + 6, d.nodes[k].y + 6, SNOW], opacity: [0, 1, 0.4] }}
            transition={{ duration: 2.6, times: [0, 0.6, 1], repeat: Infinity, delay: n * 0.9, ease: 'easeIn' }} />
        ))}
        {falls.map(f => !reduce && <Crack key={`c${f.key}`} d={d} i={f.at} who={f.who} fromX={pi.x} />)}
        {youSnap > 0 && <g key={`y${youSnap}`}><Tinks x={70} y={120} /></g>}
        <PiOnFloor pi={pi} y={VB_H - 4} reduce={reduce} wear={<Beanie />} tool={<motion.circle key={pi.snap} r={5} fill="#fff" stroke="#cfe3f3" strokeWidth={1.5}
          initial={{ y: 0 }} animate={pi.snap ? { y: [0, -10, 0, -10, 0] } : { y: 0 }} transition={{ duration: 0.5 }} />} />
      </svg>
    </div>
  )
}

const line = (d: Drawing, i: number) => { const [a, b] = ends(d, i); return `M${a.x} ${a.y}L${b.x} ${b.y}` }

function Beanie() {
  return <g>
    <path d="M22 33Q52 -2 82 33Z" fill="#ff8fb8" />
    <rect x={20} y={27} width={64} height={9} rx={4.5} fill="#fff" />
    <circle cx={52} cy={4} r={7} fill="#fff" />
  </g>
}

/** Two little sparkles of ice at nothing: you tapped, and there was nothing of yours to crack. */
function Tinks({ x, y }: { x: number; y: number }) {
  useEffect(() => { tone(2600, 0, 0.05, 'triangle', 0.06); tone(2600, 0.22, 0.05, 'triangle', 0.06) }, [])
  return <>{[0, 0.22].map((delay, k) => (
    <motion.path key={k} d={`M${x + k * 18} ${y - 7}L${x + k * 18 + 2} ${y - 2}L${x + k * 18 + 7} ${y}L${x + k * 18 + 2} ${y + 2}L${x + k * 18} ${y + 7}L${x + k * 18 - 2} ${y + 2}L${x + k * 18 - 7} ${y}L${x + k * 18 - 2} ${y - 2}Z`}
      fill="#9fd3f0" initial={{ opacity: 0, scale: 0.3 }} animate={{ opacity: [0, 1, 0], scale: [0.3, 1.2, 1.4] }} transition={{ duration: 0.35, delay }}
      style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />
  ))}</>
}

/** The cut: a crack runs across the icicle, a freeze, a glassy snap. Pi's comes from a snowball. */
function Crack({ d, i, who, fromX }: { d: Drawing; i: number; who: Who; fromX: number }) {
  const [a, b] = ends(d, i), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
  useEffect(() => {
    const t = window.setTimeout(() => { hiss(0, 0.05, 0.2, 9000, 3000, 'highpass'); tone(1900, 0, 0.06, 'triangle', 0.07, 1400) }, 170)
    if (who === 'pi') hiss(0, 0.12, 0.05, 3000, 1200)
    return () => clearTimeout(t)
  }, [who])
  return <g style={{ pointerEvents: 'none' }}>
    {who === 'pi' && <>
      <motion.circle r={5} fill="#fff" stroke="#cfe3f3" strokeWidth={1.5} initial={{ cx: fromX + 22, cy: VB_H - 26 }}
        animate={{ cx: [fromX + 22, (fromX + mx) / 2, mx], cy: [VB_H - 26, Math.min(my, VB_H - 26) - 40, my], opacity: [1, 1, 0] }} transition={{ duration: 0.17, ease: 'linear' }} />
      {Array.from({ length: 7 }, (_, k) => <motion.circle key={k} cx={mx} cy={my} r={2.2} fill="#fff" initial={{ opacity: 0 }}
        animate={{ x: Math.cos(k) * 12, y: Math.sin(k) * 12, opacity: [0, 1, 0] }} transition={{ duration: 0.35, delay: 0.17 }} />)}
    </>}
    <motion.path d={zig(d, i, 4, 6)} stroke="#fff" strokeWidth={2.4} fill="none" strokeLinecap="round" initial={{ pathLength: 0, opacity: 1 }}
      animate={{ pathLength: 1, opacity: [1, 1, 0] }} transition={{ duration: 0.35, times: [0, 0.6, 1], delay: who === 'pi' ? 0.15 : 0 }} />
  </g>
}

type Shard = { x: number; y: number; vx: number; vy: number; r: number; w: number; age: number; who: Who; size: number }

/** What a crack brought down: each piece drops on its own and shatters on the snow. */
function Shatter({ d, f, left, reduce }: { d: Drawing; f: Fall; left: number; reduce: boolean }) {
  const sim = useSim<{ fall: Sim; shards: Shard[] }>(
    () => ({ fall: startFall(d, f.mask, left & ~f.mask, f.at, (Math.random() * 2 ** 32) >>> 0), shards: [] }),
    (s, dt) => {
      for (const e of stepFall(s.fall, dt)) {
        const c = s.fall.canes.find(x => x.i === e.i)
        if (!c || c.phase === 'gone' || e.hard < 0.12) continue
        // Shatter: the piece is gone and shards skitter over the snow.
        c.phase = 'gone'
        const n = Math.min(9, 4 + Math.round(c.len / 12))
        for (let k = 0; k < n; k++) {
          const t = k / (n - 1) - 0.5
          s.shards.push({ x: c.x + Math.cos(c.a) * c.len * t, y: c.y + Math.sin(c.a) * c.len * t, vx: (Math.random() - 0.5) * 260 + t * 120, vy: -(60 + Math.random() * 200) * e.hard - 40,
            r: Math.random() * 360, w: (Math.random() - 0.5) * 900, age: 0, who: d.sticks[c.i].who, size: 3 + Math.random() * 4 })
        }
        for (let k = 0; k < 3; k++) tone(1800 + Math.random() * 1600, k * 0.04, 0.07, 'triangle', 0.05 + 0.05 * e.hard)
        hiss(0, 0.08, 0.1 * e.hard, 5000, 1500, 'highpass')
      }
      for (const p of s.shards) {
        p.age += dt; p.vy += 900 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.w * dt
        if (p.y > SNOW - 2) { p.y = SNOW - 2; p.vy *= -0.3; p.vx *= 0.6; p.w *= 0.5 }
      }
      s.shards = s.shards.filter(p => p.age < 1)
      return !fallDone(s.fall) || s.shards.length > 0
    }, !reduce)
  if (reduce) return <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }}>{d.sticks.map((s, i) => has(f.mask, i) && <Icicle key={i} path={line(d, i)} who={s.who} />)}</motion.g>
  return <g style={{ pointerEvents: 'none' }}>
    {sim.fall.canes.map(c => c.phase !== 'gone' && (
      <g key={c.i} transform={`translate(${c.x} ${c.y}) rotate(${(c.a * 180) / Math.PI})`} opacity={c.alpha}><Icicle path={`M${-c.len / 2} 0L${c.len / 2} 0`} who={d.sticks[c.i].who} /></g>
    ))}
    {sim.shards.map((p, k) => (
      <path key={k} d={`M0 ${-p.size}L${p.size * 0.7} ${p.size * 0.6}L${-p.size * 0.6} ${p.size * 0.4}Z`} fill={ICE[p.who].face} stroke="#fff" strokeWidth={0.8}
        opacity={1 - p.age} transform={`translate(${p.x} ${p.y}) rotate(${p.r})`} />
    ))}
  </g>
}
