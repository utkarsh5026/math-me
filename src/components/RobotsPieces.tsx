import type { Piece, PieceKind } from '../lib/robots'
import { COLORS, type Mood } from './robotArt'

/**
 * Robots' pieces around the room: the cast (Zip, Bop and Pip, their lines,
 * and their faces and hats for the piece trail and the debut card), and the
 * pieces as small pictures. The room itself is a canvas: see robotShow.ts,
 * robotArt.ts and RobotStage.tsx.
 */

export { COLORS, type Mood }
export const CAST = [
  { name: 'Zip', trait: 'wants the star, now', hat: 'antenna', go: ['Wheee!', 'Zoom!', 'Here I go!'], blocked: ['Can’t go!', 'Stuck!'], hit: '', help: '', picked: 'Ready!', win: 'I did it!', bonk: ['Ow!', 'Bonk!', 'My nose!'], five: 'Up top!' },
  { name: 'Bop', trait: 'is a bit sleepy', hat: 'cap', go: ['Huh? Okay…', 'Mmkay.', 'Fine, fine.'], blocked: ['Nope.'], hit: 'Oof!', help: 'Glad to help.', picked: 'Hm?', win: 'Yay…', bonk: ['Mmf.', 'Ouch…'], five: 'Teamwork…' },
  { name: 'Pip', trait: 'is very jumpy', hat: 'tuft', go: ['Eek!', 'Whoa whoa!', 'Okay okay!'], blocked: ['Can’t!'], hit: 'Hey!', help: 'You’re welcome!', picked: 'Me?!', win: 'Hooray!', bonk: ['Eep!', 'Yikes!', 'Ow ow ow!'], five: 'Yes yes yes!' },
] as const

/** Each piece: its name, the robot who finds it, the line on its debut card, its rule in one line, and its colours. */
export const PIECE_INFO: Record<PieceKind, { name: string; plural: string; finder: number; found: string; rule: string; look: string; tone: string; side: string }> = {
  bumper: { name: 'Bumper', plural: 'Bumpers', finder: 1, found: 'Bop found a bumper!', rule: 'Slide into a bumper and you turn the way it slants.', look: 'Follow Zip’s slide through each bumper: where does the turn send it?', tone: '#ffc83d', side: '#d99a00' },
  door: { name: 'One-way door', plural: 'One-way doors', finder: 2, found: 'Pip found a one-way door!', rule: 'Doors let robots through the way the arrow points. The other way, they’re a wall.', look: 'A door is a wall from one side only. Which side of each door could Zip stop against?', tone: '#c9b8ff', side: '#9a85e6' },
  portal: { name: 'Portals', plural: 'Portals', finder: 0, found: 'Zip found a pair of portals!', rule: 'Slide into one portal and you come out of the other, still going the same way.', look: 'Think of the two portals as one cell: what lies past each of them?', tone: '#ff8fb8', side: '#d65a8a' },
  pad: { name: 'Sticky pad', plural: 'Sticky pads', finder: 1, found: 'Bop sat on a sticky pad!', rule: 'Slide onto a sticky pad and you stop right there.', look: 'A pad is a stop in open space. Which pad can Zip reach, and where can it go from there?', tone: '#b8f28c', side: '#7cc24a' },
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
