import { useEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode } from 'react'
import { DIRS, innerWalls, type Piece, type PieceKind, type Step, type WallSeg } from '../lib/robots'

/**
 * Robots' pieces: the cast (Zip, Bop and Pip with their faces and hats), the
 * board's cells, star, brick walls and glowing spots, and the bumpers, doors,
 * portals and pads. The page (src/pages/Robots.tsx) and the How to play sheet
 * (RobotsHowTo.tsx) both draw with them, so the demo looks exactly like the game.
 */

/** Face and side colours: Zip red, Bop blue, Pip green. */
export const COLORS = [['#ff6b6b', '#d64545'], ['#6fd3ff', '#2a9fd6'], ['#22c493', '#138a66']] as const
/** Brick walls: face, mortar and dust. */
const BRICK = '#ffa76b', MORTAR = '#a8521c', DUST = '#d6c3a8'
/** A slide's length on screen: quick for one cell, a little longer for each cell after. */
export const travel = (cells: number) => 110 + cells * 55

export type Mood = 'idle' | 'sleepy' | 'wow' | 'happy' | 'cross' | 'dizzy'
export const CAST = [
  { name: 'Zip', trait: 'wants the star, now', hat: 'antenna', go: ['Wheee!', 'Zoom!', 'Here I go!'], blocked: ['Can’t go!', 'Stuck!'], hit: '', help: '', picked: 'Ready!', win: 'I did it!' },
  { name: 'Bop', trait: 'is a bit sleepy', hat: 'cap', go: ['Huh? Okay…', 'Mmkay.', 'Fine, fine.'], blocked: ['Nope.'], hit: 'Oof!', help: 'Glad to help.', picked: 'Hm?', win: 'Yay…' },
  { name: 'Pip', trait: 'is very jumpy', hat: 'tuft', go: ['Eek!', 'Whoa whoa!', 'Okay okay!'], blocked: ['Can’t!'], hit: 'Hey!', help: 'You’re welcome!', picked: 'Me?!', win: 'Hooray!' },
] as const

/** Each piece: its name, the robot who finds it, the line on its debut card, its rule in one line, and its colours. */
export const PIECE_INFO: Record<PieceKind, { name: string; plural: string; finder: number; found: string; rule: string; look: string; tone: string; side: string }> = {
  bumper: { name: 'Bumper', plural: 'Bumpers', finder: 1, found: 'Bop found a bumper!', rule: 'Slide into a bumper and you turn the way it slants.', look: 'Follow Zip’s slide through each bumper: where does the turn send it?', tone: '#ffc83d', side: '#d99a00' },
  door: { name: 'One-way door', plural: 'One-way doors', finder: 2, found: 'Pip found a one-way door!', rule: 'Doors let robots through the way the arrow points. The other way, they’re a wall.', look: 'A door is a wall from one side only. Which side of each door could Zip stop against?', tone: '#c9b8ff', side: '#9a85e6' },
  portal: { name: 'Portals', plural: 'Portals', finder: 0, found: 'Zip found a pair of portals!', rule: 'Slide into one portal and you come out of the other, still going the same way.', look: 'Think of the two portals as one cell: what lies past each of them?', tone: '#ff8fb8', side: '#d65a8a' },
  pad: { name: 'Sticky pad', plural: 'Sticky pads', finder: 1, found: 'Bop sat on a sticky pad!', rule: 'Slide onto a sticky pad and you stop right there.', look: 'A pad is a stop in open space. Which pad can Zip reach, and where can it go from there?', tone: '#b8f28c', side: '#7cc24a' },
}

/** A cell's box on an n × n board, in percent. */
export const pct = (n: number, k: number) => `${(k * 100) / n}%`
export const cellBox = (n: number, c: number) => ({ left: pct(n, c % n), top: pct(n, Math.floor(c / n)), width: pct(n, 1), height: pct(n, 1) })

/** The board's card and the clipped square the cells sit in. `over` sits on top of the square, unclipped (speech bubbles). */
export function BoardFrame({ className = '', style, label, onClick, over, children }: {
  className?: string; style?: CSSProperties; label?: string; onClick?: (e: MouseEvent<HTMLDivElement>) => void; over?: ReactNode; children: ReactNode
}) {
  return (
    <div className={`relative mx-auto aspect-square w-full max-w-[440px] rounded-3xl bg-card p-2 shadow-[0_6px_0_var(--color-side)] select-none ${className}`} style={style}
      role="group" aria-label={label}>
      <div className="relative h-full w-full overflow-hidden rounded-2xl" onClick={onClick}>{children}</div>
      {over}
    </div>
  )
}

/** The checkerboard cells; `glow` cells light up yellow (the first hint). */
export function Cells({ n, glow }: { n: number; glow: readonly number[] }) {
  return <>{Array.from({ length: n * n }, (_, c) => {
    const r = Math.floor(c / n), k = c % n
    return <div key={c} className="absolute" style={{ ...cellBox(n, c), background: glow.includes(c) ? '#ffc83d88' : (r + k) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} />
  })}</>
}

/** The star Zip is trying to reach. */
export function Star({ n, cell }: { n: number; cell: number }) {
  return (
    <div className="absolute grid place-items-center" style={cellBox(n, cell)}>
      <svg viewBox="0 0 24 24" aria-hidden className="h-[72%] w-[72%] drop-shadow-[0_2px_0_#d64545]"><path fill="#ff6b6b" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
    </div>
  )
}

/**
 * The glowing spots where the picked robot `i`, standing on `from`, can stop,
 * each with a faint straight trail to it (`trails`; a board with pieces draws
 * PathTrails instead). `spotRef` lets the How to play hand point at a spot.
 */
export function Spots({ n, i, from, spots, trails, reduce, spotRef }: {
  n: number; i: number; from: number; spots: readonly { dir: number; to: number }[]; trails: boolean; reduce: boolean
  spotRef?: (cell: number) => (el: HTMLElement | null) => void
}) {
  const color = COLORS[i][0]
  return <>{spots.map(s => {
    const r1 = Math.floor(from / n), k1 = from % n, r2 = Math.floor(s.to / n), k2 = s.to % n, w = 100 / n
    return [
      !trails ? null :
      <div key={`t${s.dir}`} className="pointer-events-none absolute z-[2] rounded-full opacity-30" style={{ background: color, top: `${Math.min(r1, r2) * w + w * 0.4}%`, left: `${Math.min(k1, k2) * w + w * 0.4}%`, height: `${Math.abs(r1 - r2) * w + w * 0.2}%`, width: `${Math.abs(k1 - k2) * w + w * 0.2}%` }} />,
      <div key={`s${s.dir}`} ref={spotRef?.(s.to)} className="absolute z-[4] grid cursor-pointer place-items-center" style={cellBox(n, s.to)} aria-label={`Slide ${CAST[i].name} ${['up', 'right', 'down', 'left'][s.dir]}`}>
        <i className={`h-[38%] w-[38%] rounded-full border-[3px] border-dashed ${reduce ? '' : 'animate-pulse'}`} style={{ borderColor: color, background: `${color}38` }} />
      </div>,
    ]
  })}</>
}

/**
 * Robot `i` on its cell, gliding there over `t` ms. `ring` outlines it: picked
 * (solid) or the robot the last hint says to move (dashed, with its arrow).
 */
export function RobotToken({ i, n, cell, t, ring, arrow, mood, blink, gx, gy, reduce, bodyRef, tokenRef }: {
  i: number; n: number; cell: number; t: number; ring?: 'picked' | 'hint'; arrow?: number; mood: Mood; blink: boolean; gx: number; gy: number; reduce: boolean
  bodyRef?: (el: HTMLDivElement | null) => void; tokenRef?: (el: HTMLElement | null) => void
}) {
  const r = Math.floor(cell / n), k = cell % n
  return (
    <div ref={tokenRef} className="absolute left-0 top-0 z-[5] cursor-pointer" aria-label={`${CAST[i].name}, ${CAST[i].trait}`}
      style={{ width: pct(n, 1), height: pct(n, 1), transform: `translate(${k * 100}%, ${r * 100}%)`, transition: `transform ${t}ms cubic-bezier(.2,.8,.25,1)` }}>
      <div ref={bodyRef} className="absolute inset-[9%] rounded-[28%]"
        style={{ background: COLORS[i][0], boxShadow: `inset 0 -5px 0 ${COLORS[i][1]}, 0 3px 0 rgba(0,0,0,.18)`, outline: ring === 'hint' ? '3px dashed #ffc83d' : ring === 'picked' ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2 }}>
        <Hat kind={CAST[i].hat} side={COLORS[i][1]} hero={i === 0} reduce={reduce} />
        <Face mood={mood} blink={blink} color={COLORS[i][0]} gx={gx} gy={gy} />
        {ring === 'hint' && arrow != null && <span className="absolute inset-0 grid place-items-center font-display text-2xl font-bold text-[#ffc83d] [text-shadow:0_2px_0_#d99a00]">{'↑→↓←'[arrow]}</span>}
      </div>
    </div>
  )
}

/** A robot's face. Eyes follow (gx, gy); the mood swaps eyes and mouth; blink closes the lids. */
export function Face({ mood, gx, gy, blink, color }: { mood: Mood; gx: number; gy: number; blink: boolean; color: string }) {
  const len = Math.hypot(gx, gy) || 1, px = (gx / len) * 2.4, py = (gy / len) * 2.4
  const lid = blink ? 1 : mood === 'sleepy' ? 0.55 : 0
  const ink = { fill: 'none', stroke: '#2a1f5c', strokeWidth: 2.3, strokeLinecap: 'round' } as const
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
      {mood === 'happy' ? <path d="M9 18q4-5 8 0M23 18q4-5 8 0" {...ink} />
        : mood === 'dizzy' ? <path d="M10 14l6 6M16 14l-6 6M24 14l6 6M30 14l-6 6" {...ink} />
        : [13, 27].map(x => (
          <g key={x} style={{ transformBox: 'fill-box', transformOrigin: 'center', transform: mood === 'wow' ? 'scale(1.15)' : undefined }}>
            <circle cx={x} cy={17} r={5.6} fill="#fff" />
            <circle cx={x} cy={17} r={2.7} fill="#2a1f5c" style={{ transform: `translate(${px}px, ${py}px)`, transition: 'transform .18s ease-out' }} />
            <rect x={x - 6} y={11} width={12} height={12} fill={color} style={{ transformBox: 'fill-box', transformOrigin: '50% 0', transform: `scaleY(${lid})`, transition: 'transform .09s' }} />
          </g>))}
      {mood === 'cross' && <path d="M8 10l9 3M32 10l-9 3" {...ink} />}
      {mood === 'wow' ? <ellipse cx={20} cy={28.5} rx={3} ry={3.6} fill="#2a1f5c" />
        : mood === 'happy' ? <path d="M13 25.5h14q-1 7-7 7t-7-7z" fill="#2a1f5c" />
        : <path d={{ idle: 'M15 27q5 4 10 0', sleepy: 'M16 28h8', cross: 'M15 30q5-4 10 0', dizzy: 'M13 28q2-2 4 0t4 0t4 0t4 0' }[mood]} {...ink} />}
    </svg>
  )
}

/** Zip's glowing antenna, Bop's cap, Pip's tuft. */
export function Hat({ kind, side, hero, reduce }: { kind: string; side: string; hero: boolean; reduce: boolean }) {
  if (kind === 'cap') return <span className="absolute left-[20%] top-[-8%] h-[16%] w-[60%] rounded-t-full rounded-b-sm" style={{ background: side }} />
  if (kind === 'tuft') return <span className="absolute left-[30%] top-[-10%] flex h-[18%] w-[40%] justify-between">{[0, 1, 2].map(k => <i key={k} className="h-full w-[22%] rounded-t-full" style={{ background: side }} />)}</span>
  return <span className={`absolute left-1/2 top-[-6%] h-[16%] w-[16%] -translate-x-1/2 rounded-full ${hero && !reduce ? 'animate-pulse' : ''}`} style={{ background: hero ? '#ffc83d' : side, boxShadow: hero ? '0 0 0 2px #d99a00' : undefined }} />
}

/** A wall's two ends, in cells. */
const ends = (n: number, w: WallSeg) => {
  const r = Math.floor(w.cell / n), c = w.cell % n
  return w.side === 'r' ? [c + 1, r, c + 1, r + 1] : [c, r + 1, c + 1, r + 1]
}

/**
 * The inner walls as brick walls, two bricks a cell on a darker mortar line,
 * drawn in one SVG in cell units so the bricks of an L meet cleanly. Each wall
 * is a group the board can jolt; `dust` puffs come off the side a robot hit.
 */
export function BrickWalls({ n, walls, dust, reduce, refs }: { n: number; walls: readonly number[]; dust: { id: number; seg: WallSeg; d: number }[]; reduce: boolean; refs: Map<string, SVGGElement | null> }) {
  const segs = innerWalls(n, walls)
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 z-[3] h-full w-full overflow-visible" aria-hidden>
      {segs.map(w => {
        const [x1, y1, x2, y2] = ends(n, w)
        return <line key={`m${w.cell}${w.side}`} x1={x1} y1={y1 + 0.06} x2={x2} y2={y2 + 0.06} stroke={MORTAR} strokeWidth={0.22} strokeLinecap="round" />
      })}
      {segs.map(w => {
        const [x1, y1] = ends(n, w), h = w.side === 'd'
        return (
          <g key={`${w.cell}${w.side}`} ref={el => { refs.set(`${w.cell}${w.side}`, el) }}>
            {[0, 1].map(k => {
              const a = (h ? x1 : y1) + k * 0.5 - (k === 0 ? 0.08 : 0), len = 0.54
              const r = h ? { x: a + 0.02, y: y1 - 0.11, width: len, height: 0.2 } : { x: x1 - 0.11, y: a + 0.02, width: 0.22, height: len }
              return <g key={k}><rect {...r} rx={0.04} fill={BRICK} /><rect x={r.x + 0.03} y={r.y + 0.03} width={r.width - 0.06} height={0.035} rx={0.02} fill="#fff" fillOpacity={0.4} /></g>
            })}
          </g>
        )
      })}
      {!reduce && dust.map(p => {
        const [x1, y1, x2, y2] = ends(n, p.seg), D = DIRS[p.d], cx = (x1 + x2) / 2 - D.dc * 0.12, cy = (y1 + y2) / 2 - D.dr * 0.12
        return [-0.25, 0, 0.25].map((o, k) => <Puff key={`${p.id}-${k}`} x={cx + (D.dc ? 0 : o)} y={cy + (D.dr ? 0 : o)} dx={D.dc ? -D.dc * 0.22 : o * 0.6} dy={D.dr ? -D.dr * 0.22 : o * 0.6} />)
      })}
    </svg>
  )
}

/** One puff of brick dust, drifting off and fading once. */
function Puff({ x, y, dx, dy }: { x: number; y: number; dx: number; dy: number }) {
  const el = useRef<SVGCircleElement>(null)
  useEffect(() => { el.current?.animate?.([{ translate: '0 0', opacity: 0.9 }, { translate: `${dx}px ${dy}px`, opacity: 0 }], { duration: 420, easing: 'ease-out', fill: 'forwards' }) }, [dx, dy])
  return <circle ref={el} cx={x} cy={y} r={0.06} fill={DUST} />
}

/** The faint trail to each spot on a board with pieces: a slide may bend at a bumper or jump through a portal, so each is a polyline in cell units. */
export function PathTrails({ n, color, paths }: { n: number; color: string; paths: Step[][] }) {
  const xy = (c: number) => `${(c % n) + 0.5},${Math.floor(c / n) + 0.5}`
  return (
    <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 z-[2] h-full w-full opacity-30" aria-hidden>
      {paths.flatMap((path, k) => {
        // Split at portals, so the trail doesn't draw a line through the board between the two rings.
        const parts: number[][] = [[]]
        path.forEach(st => { if (st.event === 'warp-out') parts.push([]); parts[parts.length - 1].push(st.cell) })
        return parts.map((cells, j) => <polyline key={`${k}-${j}`} points={cells.map(xy).join(' ')} fill="none" stroke={color} strokeWidth={0.2} strokeLinecap="round" strokeLinejoin="round" />)
      })}
    </svg>
  )
}

/** A piece placed on the board. Portals draw both rings; a door sits on the edge it guards. */
export function PieceOnBoard({ piece: p, n, reduce, refs }: { piece: Piece; n: number; reduce: boolean; refs: (els: (HTMLDivElement | null)[]) => void }) {
  const els = useRef<(HTMLDivElement | null)[]>([])
  useEffect(() => { refs(els.current) })
  const box = (c: number) => ({ left: `${((c % n) * 100) / n}%`, top: `${(Math.floor(c / n) * 100) / n}%`, width: `${100 / n}%`, height: `${100 / n}%` })
  const cells = p.kind === 'portal' ? [p.a, p.b] : [p.cell]
  return <>{cells.map((c, k) => {
    // A door is centred on the edge between its cell and the next one.
    const style = p.kind === 'door'
      ? { ...box(c), left: `${(((c % n) + [0, 0.5, 0, -0.5][p.dir]) * 100) / n}%`, top: `${((Math.floor(c / n) + [-0.5, 0, 0.5, 0][p.dir]) * 100) / n}%` }
      : box(c)
    return <div key={k} ref={el => { els.current[k] = el }} className={`pointer-events-none absolute ${p.kind === 'door' ? 'z-[3]' : 'z-[1]'}`} style={style}><PieceArt piece={p} reduce={reduce} /></div>
  })}</>
}

/** How a piece looks: a sun-yellow bumper bar, a lilac door flap with its arrow, a pink swirling ring, a lime blob of goo. */
export function PieceArt({ piece: p, reduce }: { piece: Piece; reduce: boolean }) {
  const I = PIECE_INFO[p.kind]
  if (p.kind === 'bumper') {
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label={`Bumper, slanting ${p.slant === '/' ? 'up to the right' : 'up to the left'}`} style={{ transform: p.slant === '\\' ? 'scaleX(-1)' : undefined }}>
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.side} strokeWidth={8} strokeLinecap="round" transform="translate(0 2)" />
        <line x1={8} y1={32} x2={32} y2={8} stroke={I.tone} strokeWidth={8} strokeLinecap="round" />
        <circle cx={8} cy={32} r={3} fill="#fff" fillOpacity={0.7} /><circle cx={32} cy={8} r={3} fill="#fff" fillOpacity={0.7} />
      </svg>
    )
  }
  if (p.kind === 'door') {
    // Drawn passing right, then turned to the door's direction.
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full overflow-visible" aria-label={`One-way door, through going ${['up', 'right', 'down', 'left'][p.dir]}`} style={{ transform: `rotate(${(p.dir - 1) * 90}deg)` }}>
        <rect x={17} y={4} width={6} height={32} rx={3} fill={I.side} />
        <rect x={16} y={3} width={6} height={32} rx={3} fill={I.tone} />
        <path d="M24 14l7 6-7 6" fill="none" stroke="#2a1f5c" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    )
  }
  if (p.kind === 'portal') {
    return (
      <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Portal">
        <circle cx={20} cy={20} r={14} fill={`${I.tone}55`} stroke={I.side} strokeWidth={3} />
        <circle cx={20} cy={20} r={9} fill="none" stroke={I.tone} strokeWidth={3} strokeDasharray="6 5" className={reduce ? '' : 'origin-center animate-[spin_3s_linear_infinite]'} />
        <circle cx={20} cy={20} r={3} fill="#fff" fillOpacity={0.8} />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 40 40" className="absolute inset-0 h-full w-full" aria-label="Sticky pad">
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.side} transform="translate(0 2)" />
      <path d="M8 26q-3-10 6-13q6-6 13 0q9 3 5 13q-2 6-12 6t-12-6z" fill={I.tone} />
      <circle cx={15} cy={19} r={2.2} fill="#fff" fillOpacity={0.6} /><circle cx={25} cy={23} r={1.6} fill="#fff" fillOpacity={0.6} />
    </svg>
  )
}
