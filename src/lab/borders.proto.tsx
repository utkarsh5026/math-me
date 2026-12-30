import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented, Tile } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import { blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { boom, hiss, tone } from '../lib/audio'
import { buzz, sfx } from '../lib/sound'
import { getData, useData } from '../lib/storage'
import { useImmersive } from '../lib/immersive'

/**
 * Prototype: Borders. Berries and blueberries are scattered on a tray that is
 * split into equal, joined-up areas. Berries are outnumbered, but if the lines
 * go in the right places they still win most of the areas.
 *
 * Two ways to play (trade squares on a losing map, or draw the areas) and two
 * looks (cake, picnic), so any pair can be tried. Fixed trays: par and Pi's way
 * were worked out offline with an exact search over all 4,006 maps.
 */

type Play = 'trade' | 'draw'
type Look = 'cake' | 'picnic'
type Level = 'Learn' | 'Easy' | 'Medium' | 'Hard'
/** votes: 1 is a berry. start: which area each square is in. par 0: berries can't win. */
interface Tray { votes: string; start: string; par: number; way: [number, number][] }

const LEVELS: readonly Level[] = ['Learn', 'Easy', 'Medium', 'Hard']
const TRAYS: Record<Level, Tray[]> = {
  Learn: [
    { votes: '011010001', start: '000111222', par: 1, way: [[3, 8]] },
    { votes: '100100101', start: '011012022', par: 2, way: [[5, 4], [4, 6]] },
    { votes: '110000110', start: '011021022', par: 1, way: [[8, 1]] },
  ],
  Easy: [
    { votes: '0111011000011101011000001', start: '0111201332014320043244432', par: 2, way: [[0, 11], [12, 23]] },
    { votes: '0010010101010011001111010', start: '0112201122001324033344443', par: 2, way: [[15, 16], [8, 2]] },
    { votes: '0011110001100110100100001', start: '0111200122001324433244433', par: 3, way: [[13, 19], [16, 23], [4, 12]] },
    { votes: '0110000001110101011101000', start: '0011100121033223344234442', par: 2, way: [[8, 9], [6, 2]] },
  ],
  Medium: [
    { votes: '0110000011000011010000111', start: '0011102221023210433344443', par: 4, way: [[11, 1], [1, 14], [14, 12], [16, 15]] },
    { votes: '0000100010010100010001011', start: '0012201122031120333344444', par: 0, way: [] },
    { votes: '1101010000011011000001100', start: '0001100111223332234324444', par: 3, way: [[11, 17], [17, 21], [16, 22]] },
    { votes: '0010110101001011000010001', start: '0011203112033120332244444', par: 4, way: [[16, 1], [24, 18], [4, 13], [20, 16]] },
  ],
  Hard: [
    { votes: '1101110000100010000100100', start: '0000011112134223344233442', par: 5, way: [[13, 23], [8, 12], [12, 15], [22, 9], [7, 0]] },
    { votes: '1010100011010000110000001', start: '0001102113021432244324433', par: 6, way: [[6, 10], [11, 5], [23, 13], [24, 18], [16, 21], [9, 12]] },
    { votes: '1000100000010001010011010', start: '0000011112312223333244444', par: 0, way: [] },
    { votes: '1010110000001010010101010', start: '0111201122002234033344443', par: 5, way: [[0, 6], [4, 7], [6, 12], [17, 23], [12, 15]] },
  ],
}

// ---------- rules, just enough to play the fixed trays ----------
const FREE = -1
const nextTo = (c: number, n: number) => [c >= n ? c - n : -1, c < n * (n - 1) ? c + n : -1, c % n ? c - 1 : -1, c % n < n - 1 ? c + 1 : -1].filter(x => x >= 0)
const cellsOf = (map: number[], a: number) => map.flatMap((x, c) => (x === a ? [c] : []))
/** The joined-up pieces a set of squares falls into, biggest first. */
function pieces(cells: number[], n: number): number[][] {
  const left = new Set(cells), out: number[][] = []
  while (left.size) {
    const p = [left.values().next().value as number]
    left.delete(p[0])
    for (const c of p) for (const d of nextTo(c, n)) if (left.delete(d)) p.push(d)
    out.push(p)
  }
  return out.sort((a, b) => b.length - a.length)
}
const swapped = (map: number[], a: number, b: number) => map.map((x, c) => (c === a ? map[b] : c === b ? map[a] : x))
/** The squares that would come loose if a and b were traded: none means the trade is allowed. */
function loose(map: number[], a: number, b: number, n: number) {
  const m = swapped(map, a, b)
  return [map[a], map[b]].flatMap(x => pieces(cellsOf(m, x), n).slice(1).flat())
}
const berriesIn = (votes: boolean[], cells: number[]) => cells.filter(c => votes[c]).length

// ---------- proposed sounds ----------
const on = () => getData().sound
const C5 = [523, 587, 659, 784, 880, 1046]
const snd = {
  /** A square picked up: a fork tapping a plate. */
  pick() { if (!on()) return; tone(1240, 0, 0.05, 'triangle', 0.07); tone(3100, 0, 0.03, 'sine', 0.02) },
  /** Two squares trade: one plop falling, one rising, crossing in the middle. */
  trade() { if (!on()) return; tone(520, 0, 0.13, 'sine', 0.12, 290); tone(290, 0.05, 0.13, 'sine', 0.12, 520); hiss(0.14, 0.05, 0.05, 1500, 300) },
  /** An area turns to berries: a tiny two-voice "ooh!" going up. */
  ours() { if (!on()) return; tone(659, 0.14, 0.09, 'triangle', 0.09, 740); tone(988, 0.22, 0.17, 'triangle', 0.1) },
  /** An area turns to blueberries: the same two voices sinking. */
  theirs() { if (!on()) return; tone(494, 0.14, 0.09, 'triangle', 0.08, 440); tone(330, 0.22, 0.17, 'triangle', 0.08) },
  /** Not allowed, the area would fall apart: two dull crumbs. */
  crumble() { if (!on()) return; hiss(0, 0.07, 0.09, 1100, 200); tone(190, 0, 0.09, 'sine', 0.12, 120); hiss(0.09, 0.05, 0.05, 800, 200) },
  /** Drawing: each square joining the area is a step higher. */
  draw(k: number) { if (!on()) return; tone(C5[Math.min(k, 5)] / 2, 0, 0.08, 'triangle', 0.09) },
  /** The area is full and lands. */
  seal() { if (!on()) return; boom(170, 0, 0.13, 0.16, 80) },
  /** The count: each area we won stands up with its own note of one chord. */
  stand(k: number) { if (!on()) return; const f = [523, 659, 784][k] ?? 1046; boom(150 + 30 * k, 0, 0.12, 0.14, 80); tone(f, 0.03, 0.28, 'triangle', 0.13); tone(f * 2, 0.03, 0.2, 'sine', 0.04) },
  /** Can't be done: berries line up in threes, and the last group stops one short. */
  trio(full: boolean) { if (!on()) return; [523, 659, 784].slice(0, full ? 3 : 2).forEach((f, i) => tone(f, i * 0.09, 0.13, 'triangle', 0.1)); if (!full) tone(311, 0.34, 0.3, 'sine', 0.08, 262) },
}

// ---------- the crowd ----------
const INK = '#2a1f5c'
type Feel = 'calm' | 'glad' | 'sad' | 'cheer'
/** Everybody gets their own eyes, mouth and something to wear, picked by their square. */
function Fruit({ berry, seed, feel, lx = 0, ly = 0 }: { berry: boolean; seed: number; feel: Feel; lx?: number; ly?: number }) {
  const eye = seed % 3, mouth = Math.floor(seed / 2) % 3, wear = (seed * 5 + 2) % 7
  const gap = 8 + eye * 1.5, er = 5.4 + (eye === 1 ? 1.2 : 0), happy = feel === 'glad' || feel === 'cheer'
  return <g>
    <ellipse cx="0" cy="27" rx="19" ry="4.5" fill={INK} opacity=".16" />
    {berry
      ? <>
        <path d="M0 27C-11 25-26 8-25-7-24-19-12-22 0-20 12-22 24-19 25-7 26 8 11 25 0 27Z" fill="#ff5277" stroke="#c92b52" strokeWidth="2.5" />
        {[[-17, -6], [17, -7], [-13, 11], [12, 12], [0, 20]].map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx="1.5" ry="2.3" fill="#ffd9a0" />)}
        <path d="M0-28C-4-22-14-25-17-19-10-15-5-17 0-14 5-17 10-15 17-19 14-25 4-22 0-28Z" fill="#4fbf5f" stroke="#2f8f45" strokeWidth="2" strokeLinejoin="round" />
      </>
      : <>
        <circle cy="2" r="24" fill="#5b86f0" stroke="#3558b8" strokeWidth="2.5" />
        <path d="M-10-20-5-15 0-22 5-15 10-20 8-12Q0-9-8-12Z" fill="#3558b8" stroke="#2b489c" strokeWidth="1.5" strokeLinejoin="round" />
        <ellipse cx="-12" cy="-7" rx="4" ry="2.5" fill="#fff" opacity=".45" transform="rotate(-35 -12 -7)" />
      </>}
    {feel === 'cheer' || (feel === 'glad' && mouth === 1)
      ? <path d={`M${-gap - 5} 1q5-7 10 0M${gap - 5} 1q5-7 10 0`} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      : [-1, 1].map(s => <g key={s} className="borders-blink" style={{ animationDelay: `${-(seed * 0.73) % 5}s` }}>
        <circle cx={s * gap} cy="0" r={er} fill="#fff" />
        <circle cx={s * gap + lx * 2.2} cy={ly * 2.2 + (feel === 'sad' ? 1.6 : 0)} r={er * 0.52} fill={INK} />
        {feel === 'sad' && <path d={`M${s * gap - s * 6} -5L${s * gap + s * 6} -1`} stroke={berry ? '#c92b52' : '#3558b8'} strokeWidth="3.5" strokeLinecap="round" />}
      </g>)}
    {happy
      ? mouth === 2 || feel === 'cheer' ? <path d="M-6 8Q0 9 6 8 5 17 0 17-5 17-6 8Z" fill={INK} /> : <path d="M-6 9q6 6 12 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      : feel === 'sad' ? <path d={mouth ? 'M-5 13q5-5 10 0' : 'M-6 12q3-4 6 0t6 0'} fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
        : <path d={mouth === 1 ? 'M-2.5 10.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0' : 'M-4 11h8'} fill={mouth === 1 ? INK : 'none'} stroke={INK} strokeWidth="3" strokeLinecap="round" />}
    {wear === 0 && <g fill="none" stroke={INK} strokeWidth="2"><circle cx={-gap} cy="0" r="8" /><circle cx={gap} cy="0" r="8" /><path d={`M${8 - gap} 0H${gap - 8}`} /></g>}
    {wear === 3 && <path d="M12-21l9-5v10zM12-21l-9-5v10z" fill="#ffc83d" stroke="#d99a00" strokeWidth="1.5" strokeLinejoin="round" />}
    {wear === 5 && <path d="M-9-17L0-37 9-17Q0-13-9-17Z" fill="#c9b8ff" stroke="#9a85e6" strokeWidth="2" strokeLinejoin="round" />}
  </g>
}

// ---------- the board ----------
type Side = 'ours' | 'theirs' | 'open'
const SKIN: Record<Look, Record<Side, { top: string; layers: string[] }>> = {
  cake: {
    ours: { top: '#ffc2d6', layers: ['#c98a4b', '#f3cf96', '#ff8fb8'] },
    theirs: { top: '#bfe4ff', layers: ['#c98a4b', '#f3cf96', '#6fb4ec'] },
    open: { top: '#ffe9a8', layers: ['#c98a4b', '#f3cf96', '#ffc83d'] },
  },
  picnic: {
    ours: { top: 'url(#gingham-ours)', layers: ['#c94f7e'] },
    theirs: { top: 'url(#gingham-theirs)', layers: ['#3b7fc4'] },
    open: { top: '#ffe9a8', layers: ['#d99a00'] },
  },
}
const DEEP: Record<Look, number> = { cake: 6, picnic: 5 }

/** One area as a single shape: a rounded square for each cell, with bridges to its neighbours. */
function Shape({ cells, n, fill, dy = 0 }: { cells: number[]; n: number; fill: string; dy?: number }) {
  const has = new Set(cells), H = 78
  return <g fill={fill} transform={`translate(0 ${dy})`}>
    {cells.map(c => {
      const x = (c % n) * 100, y = Math.floor(c / n) * 100, r = c % n < n - 1 && has.has(c + 1), d = has.has(c + n)
      return <g key={c}>
        <rect x={x + 7} y={y + 3} width="86" height={H} rx="22" />
        {r && <rect x={x + 50} y={y + 3} width="100" height={H} />}
        {d && <rect x={x + 7} y={y + 42} width="86" height="100" />}
        {r && d && has.has(c + n + 1) && <rect x={x + 50} y={y + 42} width="100" height="100" />}
      </g>
    })}
  </g>
}

interface BoardProps {
  n: number; votes: boolean[]; map: number[]; look: Look
  /** Areas still being drawn have no winner yet. */
  open?: number | null
  picked?: number | null; may?: number[]
  shake?: { cells: number[]; k: number }
  up?: number[]; hop?: number[]; ended?: boolean
  label: (c: number) => string
  onDown: (c: number) => void; onOver?: (c: number) => void; onUp?: (c: number | null) => void; onKey: (c: number) => void
}
function Board({ n, votes, map, look, open = null, picked = null, may = [], shake, up = [], hop = [], ended, label, onDown, onOver, onUp, onKey }: BoardProps) {
  const box = useRef<HTMLDivElement>(null), last = useRef<number | null>(null)
  const areas = [...new Set(map)].filter(a => a !== FREE).sort((a, b) => Number(up.includes(a)) - Number(up.includes(b)) || a - b)
  const side = (a: number): Side => { const cs = cellsOf(map, a); return a === open || cs.length < n ? 'open' : berriesIn(votes, cs) * 2 > n ? 'ours' : 'theirs' }
  const at = (e: PointerEvent) => {
    const b = box.current!.getBoundingClientRect(), x = Math.floor(((e.clientX - b.left) / b.width) * n), y = Math.floor(((e.clientY - b.top) / b.height) * n)
    return x < 0 || y < 0 || x >= n || y >= n ? null : y * n + x
  }
  const key = (e: KeyboardEvent, c: number) => {
    const d = { ArrowUp: 0, ArrowDown: 1, ArrowLeft: 2, ArrowRight: 3 }[e.key]
    if (d !== undefined) {
      e.preventDefault()
      const to = [c >= n ? c - n : c, c < n * (n - 1) ? c + n : c, c % n ? c - 1 : c, c % n < n - 1 ? c + 1 : c][d]
      box.current!.querySelectorAll('button')[to]?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onKey(c) }
  }
  const feel = (c: number): Feel => {
    const a = map[c]
    if (a === FREE || side(a) === 'open') return 'calm'
    const won = (side(a) === 'ours') === votes[c]
    return ended && votes[c] && up.length ? 'cheer' : won ? 'glad' : 'sad'
  }
  const look2 = (c: number) => {
    if (picked === null || picked === c) return [0, 0]
    const dx = (picked % n) - (c % n), dy = Math.floor(picked / n) - Math.floor(c / n), l = Math.hypot(dx, dy)
    return [dx / l, dy / l]
  }
  const rise = { type: 'spring', stiffness: 340, damping: 15 } as const
  return (
    <div className="mx-auto w-full max-w-[420px] rounded-[32px] p-3" style={look === 'cake'
      ? { background: '#fff6e9', boxShadow: '0 7px 0 #dcb98c, inset 0 0 0 4px #f0d9b8' }
      : { background: '#9bd97a', boxShadow: '0 7px 0 #5fa544, inset 0 0 0 4px #b8ec9a' }}>
      <div ref={box} className="relative touch-none select-none" style={{ aspectRatio: 1 }}
        onPointerDown={e => { const c = at(e); if (c === null) return; e.currentTarget.setPointerCapture(e.pointerId); last.current = c; onDown(c) }}
        onPointerMove={e => { if (last.current === null) return; const c = at(e); if (c !== null && c !== last.current) { last.current = c; onOver?.(c) } }}
        onPointerUp={e => { if (last.current === null) return; last.current = null; onUp?.(at(e)) }}
        onPointerCancel={() => { last.current = null; onUp?.(null) }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            {([['ours', '#ffe3ec', '#ff9dbd'], ['theirs', '#e4f3ff', '#86c1f2']] as const).map(([id, a, b]) => (
              <pattern key={id} id={`gingham-${id}`} width="25" height="25" patternUnits="userSpaceOnUse">
                <rect width="25" height="25" fill={a} /><rect width="12.5" height="25" fill={b} opacity=".5" /><rect width="25" height="12.5" fill={b} opacity=".5" />
              </pattern>))}
          </defs>
          {map.map((a, c) => a === FREE && (
            <rect key={c} x={(c % n) * 100 + 8} y={Math.floor(c / n) * 100 + 8} width="84" height="80" rx="22"
              fill={look === 'cake' ? '#f5e3c8' : '#86c966'} stroke={look === 'cake' ? '#e2c69c' : '#6fb351'} strokeWidth="3" strokeDasharray="10 9" />))}
          {areas.map(a => {
            const cs = cellsOf(map, a), s = side(a), skin = SKIN[look][s], hit = shake && cs.some(c => shake.cells.includes(c))
            return (
              <motion.g key={a} initial={{ scale: 0.8 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                animate={{ y: up.includes(a) ? -20 : ended && up.length ? 5 : 0, scale: 1, x: hit ? [0, -7 - (shake.k % 2), 7, -4, 0] : 0 }}
                transition={{ ...rise, x: { duration: 0.26 } }}>
                {skin.layers.map((f, i) => <Shape key={i} cells={cs} n={n} fill={f} dy={(skin.layers.length - i) * DEEP[look]} />)}
                {/* Keyed by side, so the new colour washes in when an area changes hands. */}
                <motion.g key={s} initial={{ opacity: 0.15 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}><Shape cells={cs} n={n} fill={skin.top} /></motion.g>
              </motion.g>)
          })}
          {may.map(c => <circle key={c} cx={(c % n) * 100 + 82} cy={Math.floor(c / n) * 100 + 16} r="7" fill="#ffc83d" stroke="#d99a00" strokeWidth="2.5" />)}
          {picked !== null && <motion.rect key={picked} initial={{ opacity: 0 }} animate={{ opacity: 1 }} x={(picked % n) * 100 + 7} y={Math.floor(picked / n) * 100 + 3} width="86" height="78" rx="22" fill="#ffc83d" fillOpacity=".35" stroke="#ffc83d" strokeWidth="7" />}
          {votes.map((berry, c) => {
            const lifted = up.includes(map[c]), hopping = hop.includes(c), loosened = shake?.cells.includes(c), [lx, ly] = look2(c)
            return (
              <g key={c} transform={`translate(${(c % n) * 100 + 50} ${Math.floor(c / n) * 100 + 44})`}>
                <motion.g style={{ transformBox: 'fill-box', transformOrigin: 'center bottom' }}
                  animate={{ y: lifted ? [-20, -48, -20] : hopping ? [0, -34, 0] : c === picked ? -12 : 0, scaleY: hopping || lifted ? [1, 1.12, 0.86, 1] : 1, rotate: loosened ? [0, -13 - (shake!.k % 2), 13, 0] : 0 }}
                  transition={lifted || hopping ? { duration: lifted ? 0.42 : 0.26, ease: 'easeOut' } : { ...rise, rotate: { duration: 0.28 } }}>
                  <Fruit berry={berry} seed={c * 11 + (berry ? 3 : 1)} feel={feel(c)} lx={lx} ly={ly} />
                </motion.g>
              </g>)
          })}
        </svg>
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, gridTemplateRows: `repeat(${n}, 1fr)` }}>
          {map.map((_, c) => <button key={c} type="button" aria-label={label(c)} onKeyDown={e => key(e, c)} className="rounded-2xl outline-offset-[-4px]" />)}
        </div>
      </div>
    </div>
  )
}

/** The race: one place for each area, ours filling from the left and theirs from the right. */
function Race({ n, ours, theirs }: { n: number; ours: number; theirs: number }) {
  const need = (n + 1) / 2
  return (
    <div className="mx-auto mb-3 flex max-w-[420px] items-center justify-center gap-2" role="status" aria-label={`Berries ${ours}, blueberries ${theirs}. Berries need ${need}.`}>
      {Array.from({ length: n }, (_, i) => {
        const who = i < ours ? 'ours' : i >= n - theirs ? 'theirs' : null
        return <div key={i} className="relative grid h-12 w-12 place-items-center rounded-2xl bg-soft" style={i < need ? { boxShadow: 'inset 0 0 0 3px #ff8fb8' } : undefined}>
          <AnimatePresence mode="popLayout">
            {who && <motion.svg key={who} viewBox="-32 -40 64 74" className="h-10 w-10" initial={{ scale: 0, y: -14 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
              <Fruit berry={who === 'ours'} seed={who === 'ours' ? 10 : 8} feel="glad" />
            </motion.svg>}
          </AnimatePresence>
        </div>
      })}
    </div>
  )
}

const Mini = ({ berry, feel, size = 30 }: { berry: boolean; feel: Feel; size?: number }) =>
  <svg viewBox="-28 -30 56 62" width={size} height={size} aria-hidden="true"><Fruit berry={berry} seed={berry ? 10 : 8} feel={feel} /></svg>

/** Why it worked: each area as a row of its fruit, the ones that changed nothing faded. */
function Why({ n, votes, map }: { n: number; votes: boolean[]; map: number[] }) {
  const need = (n + 1) / 2
  const rows = [...new Set(map)].map(a => berriesIn(votes, cellsOf(map, a))).sort((a, b) => b - a)
  const spare = (me: boolean) => rows.reduce((s, b) => { const mine = me ? b : n - b; return s + (mine >= need ? mine - need : mine) }, 0)
  return (
    <Card>
      <h3 className="font-display text-lg font-bold">Why the smaller team won</h3>
      <div className="mt-2 space-y-1.5">
        {rows.map((b, i) => {
          const ours = b >= need
          return <div key={i} className="flex items-center gap-2 rounded-2xl px-2 py-1" style={{ background: ours ? '#ffd9e5' : '#d5ecff' }}>
            {Array.from({ length: n }, (_, k) => {
              const berry = ours ? k < b : k >= n - b, used = berry === ours && k < need
              return <span key={k} style={{ opacity: used ? 1 : 0.35 }}><Mini berry={berry} feel={berry === ours ? 'glad' : 'sad'} /></span>
            })}
            <span className="num ml-auto pr-1 text-lg font-bold text-deep">{ours ? `${b}–${n - b}` : `${n - b}–${b}`}</span>
          </div>
        })}
      </div>
      <p className="mt-3 font-semibold text-body">An area only takes {need} to win. Every faded fruit made no difference: <b>{spare(false)}</b> blueberries wasted, {spare(true) ? <>but only <b>{spare(true)}</b> {spare(true) === 1 ? 'berry' : 'berries'}</> : 'but not one berry'}.</p>
    </Card>
  )
}

/** Why it can't be done: the berries line up in threes, one area each, and run out. */
function Short({ count, need, soft }: { count: number; need: number; soft?: boolean }) {
  return (
    <Card>
      <h3 className="font-display text-lg font-bold">{need} areas, {need} berries each</h3>
      <div className="mt-3 flex justify-center gap-2">
        {Array.from({ length: need }, (_, g) => (
          <motion.div key={g} initial={soft ? false : { opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: g * 0.42, type: 'spring', stiffness: 400, damping: 20 }}
            className="flex rounded-2xl p-1.5" style={{ background: (g + 1) * need <= count ? '#ffd9e5' : 'var(--color-soft)', boxShadow: (g + 1) * need <= count ? undefined : 'inset 0 0 0 3px #ff6b6b' }}>
            {Array.from({ length: need }, (_, k) => g * need + k < count
              ? <Mini key={k} berry feel={(g + 1) * need <= count ? 'glad' : 'sad'} size={29} />
              : <span key={k} className="grid h-[29px] w-[29px] place-items-center rounded-full border-[3px] border-dashed border-bad font-display text-sm font-bold text-bad">?</span>)}
          </motion.div>))}
      </div>
      <p className="mt-3 font-semibold text-body">{need} × {need} = {need * need}, and there are only {count} berries. No lines can fix that.</p>
    </Card>
  )
}

// ---------- the game ----------
type End = null | { how: 'won' | 'cant'; stars: number }
function Game({ tray, play, look, level, onNext }: { tray: Tray; play: Play; look: Look; level: Level; onNext: () => void }) {
  const votes = [...tray.votes].map(v => v === '1'), n = Math.sqrt(votes.length), need = (n + 1) / 2, count = votes.filter(Boolean).length
  const first = play === 'trade' ? [...tray.start].map(Number) : votes.map(() => FREE)
  const [map, setMap] = useState(first)
  const [past, setPast] = useState<number[][]>([])
  const [redo, setRedo] = useState(0)
  const [picked, setPicked] = useState<number | null>(null)
  const [drawing, setDrawing] = useState<number | null>(null)
  const [shake, setShake] = useState<{ cells: number[]; k: number }>()
  const [hop, setHop] = useState<number[]>([])
  const [up, setUp] = useState<number[]>([])
  const [end, setEnd] = useState<End>(null)
  const [done, setDone] = useState(false)
  const [wrongCant, setWrongCant] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [pi, react] = usePi('focus')
  const timers = useRef<number[]>([]), pressed = useRef(false), downOn = useRef<number | null>(null), live = useRef({ map: first, drawing: null as number | null })
  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout) }, [])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }
  const keep = (m: number[], d: number | null) => { live.current = { map: m, drawing: d }; setMap(m); setDrawing(d) }

  const full = (m: number[], d: number | null) => [...new Set(m)].filter(a => a !== FREE && a !== d && cellsOf(m, a).length === n)
  const winners = (m: number[], d: number | null) => full(m, d).filter(a => berriesIn(votes, cellsOf(m, a)) >= need)
  const ours = winners(map, drawing).length, theirs = full(map, drawing).length - ours

  const no = (cells: number[], why: string) => { setShake(s => ({ cells, k: (s?.k ?? 0) + 1 })); setMsg(why); snd.crumble(); buzz(25) }
  const jump = (cells: number[]) => { setHop(cells); later(280, () => setHop([])) }

  /** The rules have said berries win: stage it, one area at a time. */
  function finish(m: number[], stars: number) {
    setEnd({ how: 'won', stars }); setPicked(null); setMsg(null)
    const w = winners(m, null)
    w.forEach((_, k) => later(380 + k * 260, () => { setUp(w.slice(0, k + 1)); snd.stand(Math.min(k, 2)); buzz(30) }))
    later(380 + w.length * 260 + 120, () => { react('party'); if (stars === 3) { sfx.perfect(); blast(1.1) } else sfx.win() })
    later(380 + w.length * 260 + 900, () => setDone(true))
  }

  // Trading
  const may = picked === null || play !== 'trade' ? [] : map.flatMap((a, c) => (a !== map[picked] && !loose(map, picked, c, n).length ? [c] : []))
  function trade(a: number, b: number) {
    const bad = loose(map, a, b, n)
    if (bad.length) { no(bad, bad.length === 1 ? 'Nope! That square would be cut off from its area.' : 'Nope! That would break an area in two.'); setPicked(null); return }
    const m = swapped(map, a, b), was = winners(map, null).length, now = winners(m, null).length, moves = past.length + 1
    setPast([...past, map]); keep(m, null); setPicked(null); setMsg(null); jump([a, b]); snd.trade()
    if (now > was) { snd.ours(); react(now >= need ? 'cheer' : 'correct') } else if (now < was) { snd.theirs(); react('oops') }
    if (now >= need) { const s = moves <= tray.par ? 3 : moves <= tray.par + 2 ? 2 : 1; finish(m, wrongCant ? Math.min(2, s) : s) }
  }
  function tapTrade(c: number) {
    if (picked === null) { setPicked(c); snd.pick(); setMsg(null) }
    else if (picked === c) setPicked(null)
    else if (map[picked] === map[c]) { setPicked(c); snd.pick() }
    else trade(picked, c)
  }

  // Drawing: an area takes squares until it is full, and then it lands
  function paint(c: number, startNew: boolean) {
    const { map: m, drawing: d } = live.current
    if (m[c] !== FREE) return
    const cur = d === null ? [] : cellsOf(m, d)
    if (d !== null && !nextTo(c, n).some(x => cur.includes(x))) { if (startNew) no([c], 'An area is all in one piece. Pick a square that touches it.'); return }
    const id = d ?? [0, 1, 2, 3, 4].find(a => !m.includes(a))!, nm = m.map((x, i) => (i === c ? id : x)), size = cur.length + 1
    setMsg(null); snd.draw(size - 1)
    if (size < n) { keep(nm, id); return }
    keep(nm, null); jump(cellsOf(nm, id)); snd.seal(); buzz(20)
    const won = berriesIn(votes, cellsOf(nm, id)) >= need
    if (won) snd.ours(); else snd.theirs()
    const pockets = pieces(cellsOf(nm, FREE), n), stuck = pockets.filter(p => p.length % n).flat()
    if (stuck.length) { later(300, () => { setShake(s => ({ cells: stuck, k: (s?.k ?? 0) + 1 })); setMsg(`These squares can't make areas of ${n} any more. Tap an area to lift it.`) }); return }
    if (pockets.length) return
    const got = winners(nm, null).length
    if (got >= need) finish(nm, wrongCant ? Math.min(2, redo ? 2 : 3) : redo === 0 ? 3 : redo <= 2 ? 2 : 1)
    else { react('encourage'); setMsg(`Berries won ${got} of ${n}. Lift an area and draw it again.`) }
  }
  function downDraw(c: number) {
    const { map: m, drawing: d } = live.current
    if (m[c] === FREE) { pressed.current = true; paint(c, true); return }
    if (m[c] === d) { pressed.current = true; return }
    lift(m[c])
  }
  function lift(a: number) { keep(live.current.map.map(x => (x === a ? FREE : x)), live.current.drawing); setRedo(r => r + 1); setMsg(null); sfx.retract() }

  function undo() {
    if (play === 'trade') { if (past.length) { keep(past[past.length - 1], null); setPast(past.slice(0, -1)); setPicked(null); setMsg(null); snd.pick() } }
    else if (drawing !== null) { keep(map.map(x => (x === drawing ? FREE : x)), null); setMsg(null); sfx.retract() }
  }
  function restart() { timers.current.forEach(clearTimeout); setPast([]); setRedo(0); keep(first, null); setPicked(null); setEnd(null); setDone(false); setUp([]); setHop([]); setMsg(null); setShake(undefined) }
  function cant() {
    if (tray.par) { setWrongCant(true); sfx.wrong(); react('oops'); setMsg('This one can be done! Your stars stop at 2 now.'); return }
    setEnd({ how: 'cant', stars: wrongCant ? 2 : 3 }); setDone(true); react('aha')
    for (let g = 0; g < need; g++) later(g * 420, () => snd.trio((g + 1) * need <= count))
    later(need * 420 + 200, () => { sfx.perfect(); blast(0.8) })
  }
  const act = (f: () => void) => { if (!end) f() }

  const where = (c: number) => `Row ${Math.floor(c / n) + 1}, column ${(c % n) + 1}, ${votes[c] ? 'berry' : 'blueberry'}, ${map[c] === FREE ? 'no area' : `area ${map[c] + 1}`}`
  return (
    <div>
      <Race n={n} ours={ours} theirs={theirs} />
      <div className="mx-auto mb-3 flex max-w-[420px] items-center gap-3">
        <Mascot {...pi} size={58} />
        <p aria-live="polite" className="min-w-0 flex-1 font-display text-lg font-semibold leading-snug">
          {end?.how === 'won' ? `${count} beat ${n * n - count}!` : msg ?? (play === 'trade'
            ? picked === null ? `Help berries win ${need} areas.` : 'Now tap a square in another area to trade.'
            : drawing === null ? `Draw ${n} areas of ${n}. Help berries win ${need}.` : `${cellsOf(map, drawing).length} of ${n}`)}
        </p>
      </div>
      <div onClickCapture={() => { if (end?.how === 'won' && !done) setDone(true) }}>
        <Board n={n} votes={votes} map={map} look={look} open={drawing} picked={picked} may={may} shake={shake} up={up} hop={hop} ended={!!end} label={where}
          onDown={c => act(() => { if (play === 'draw') downDraw(c); else { downOn.current = c; tapTrade(c) } })}
          onOver={c => act(() => { if (play === 'draw' && pressed.current) paint(c, false) })}
          onUp={c => { const from = downOn.current; pressed.current = false; downOn.current = null; act(() => { if (play === 'trade' && c !== null && from !== null && c !== from && picked === from && map[c] !== map[from]) trade(from, c) }) }}
          onKey={c => act(() => { if (play === 'draw') { downDraw(c); pressed.current = false } else tapTrade(c) })} />
      </div>
      <div className="mx-auto mt-5 max-w-[420px]">
        {!done ? <>
          <div className="mb-3 flex justify-center gap-5 font-display font-bold text-muted">
            <span className="flex items-center gap-1"><Mini berry feel="glad" size={26} />{count}</span>
            <span className="flex items-center gap-1"><Mini berry={false} feel="glad" size={26} />{n * n - count}</span>
            {/* A par here would say that the tray can be won, so an impossible level shows none until the end. */}
            <span className="num">{play === 'trade' ? `Trades ${past.length}${level === 'Learn' || level === 'Easy' ? ` / par ${tray.par}` : ''}` : `Lifted ${redo}`}</span>
          </div>
          <div className="flex gap-3">
            <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!!end || (play === 'trade' ? !past.length : drawing === null)} onClick={undo}>Undo</Btn>
            <Btn tone="white" depth={5} className="flex-1 px-3 text-base" disabled={!!end} onClick={restart}>Restart</Btn>
            {(level === 'Medium' || level === 'Hard') && <CantBtn className="flex-1" disabled={wrongCant || !!end} onClick={cant} />}
          </div>
        </> : (
          <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 26 }} className="space-y-4">
            <div className="flex justify-center gap-1.5" aria-label={`${end?.stars} stars`}>
              {[1, 2, 3].map(s => <motion.span key={s} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: s * 0.12, type: 'spring', stiffness: 500, damping: 15 }} style={{ color: s <= (end?.stars ?? 0) ? '#ffc83d' : 'var(--color-line)' }}><Icon name="star" size={s === 2 ? 50 : 40} /></motion.span>)}
            </div>
            {end?.how === 'won' && <div className="grid grid-cols-2 gap-3">
              <Tile label={play === 'trade' ? 'TRADES' : 'LIFTED'} tone="pink">{play === 'trade' ? past.length : redo}</Tile>
              <Tile label={play === 'trade' ? 'PAR' : 'AREAS WON'} tone="sun">{play === 'trade' ? tray.par : ours}</Tile>
            </div>}
            {end?.how === 'won' ? <Why n={n} votes={votes} map={map} /> : <Short count={count} need={need} />}
            <div className="flex gap-3">
              {end?.how === 'won' && end.stars < 3 && <Btn tone="white" className="flex-1" onClick={restart}>Retry</Btn>}
              <Btn tone="mint" className="flex-1" onClick={onNext}>Next tray</Btn>
            </div>
          </motion.div>)}
      </div>
    </div>
  )
}

// ---------- the lab page ----------
const SOUNDS: [string, () => void][] = [
  ['Pick a square', snd.pick], ['Trade', snd.trade], ['Area turns to berries', () => { snd.trade(); snd.ours() }], ['Area turns to blueberries', () => { snd.trade(); snd.theirs() }],
  ['Not allowed', snd.crumble], ['Draw an area', () => { for (let k = 0; k < 5; k++) setTimeout(() => snd.draw(k), k * 110); setTimeout(snd.seal, 460) }],
  ['The count', () => [0, 1, 2].forEach(k => setTimeout(() => snd.stand(k), k * 260))], ['One berry short', () => [0, 1, 2].forEach(g => setTimeout(() => snd.trio(g < 2), g * 420))],
]
const FEELS: [Feel, string][] = [['calm', 'Waiting'], ['glad', 'Winning'], ['sad', 'Outvoted'], ['cheer', 'The end']]

export default function Borders() {
  const [play, setPlay] = useState<Play>('trade')
  const [look, setLook] = useState<Look>('cake')
  const [level, setLevel] = useState<Level>('Learn')
  const [i, setI] = useState(0)
  const soundOn = useData().sound
  const tray = TRAYS[level][i % TRAYS[level].length], n = Math.sqrt(tray.votes.length)
  useImmersive(true)
  return (
    <div className="mx-auto max-w-2xl">
      <style>{'@keyframes borders-blink{0%,95%,100%{transform:scaleY(1)}97.5%{transform:scaleY(.08)}}.borders-blink{transform-box:fill-box;transform-origin:center;animation:borders-blink 5s infinite}@media(prefers-reduced-motion:reduce){.borders-blink{animation:none}}'}</style>
      <PageTitle title="Borders" back="/lab" action={<Segmented value={look} onChange={setLook} options={[{ v: 'cake', label: 'Cake' }, { v: 'picnic', label: 'Picnic' }]} />} />
      <div className="-mt-2 mb-3 flex justify-center"><Segmented value={play} onChange={setPlay} options={[{ v: 'trade', label: 'A: Trade squares' }, { v: 'draw', label: 'B: Draw areas' }]} /></div>
      <LevelBar levels={LEVELS} level={level} onLevel={l => { setLevel(l); setI(0) }} tone="pink" newLabel="New tray" onNew={() => setI(i + 1)}
        info={<span>{n}×{n}{level === 'Medium' || level === 'Hard' ? " · some can't be done" : ''}</span>} />
      <Game key={`${play}${level}${i}`} tray={tray} play={play} look={look} level={level} onNext={() => setI(i + 1)} />

      <div className="mt-12 space-y-4">
        <Card>
          <h2 className="font-display text-lg font-bold">Sounds</h2>
          {!soundOn && <p className="mt-1 font-semibold text-bad">Sound is off in the app.</p>}
          <div className="mt-3 flex flex-wrap gap-2">{SOUNDS.map(([name, f]) => <Chip key={name} on={false} onClick={f}>{name}</Chip>)}</div>
        </Card>
        <Card>
          <h2 className="font-display text-lg font-bold">Faces</h2>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-sm font-bold text-muted">
            {FEELS.map(([f, name]) => <div key={f}><div className="flex justify-center"><Mini berry feel={f} size={38} /><Mini berry={false} feel={f} size={38} /></div>{name}</div>)}
          </div>
        </Card>
      </div>
    </div>
  )
}
