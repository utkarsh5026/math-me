import { PALETTE, type Tone } from './ui'
import MiniFlower from './MiniFlower'
import MiniGrid from './MiniGrid'
import MiniTrace from './MiniTrace'
import { MiniAdaptive, MiniBoss, MiniCheckout, MiniDeckRun, MiniShop, MiniCompare, MiniGates, MiniPop, MiniBeat, MiniMemory, MiniSprint, MiniSurvival, MiniTricks } from './MiniTraining'

/**
 * The little picture on each Home banner: a tiny, still board of the game in
 * its own pieces (Slide's tiles, Glow's bulbs, Pour's jugs, Sprint's stopwatch...). Plain shapes
 * only, kept apart from the games so Home doesn't load them.
 */

const S = 56
const tile = (t: Tone) => ({ background: PALETTE[t][0], boxShadow: `0 1.5px 0 ${PALETTE[t][1]}` })
const WHITE = { background: 'rgba(255,255,255,.9)', boxShadow: '0 1.5px 0 rgba(0,0,0,.15)' }
const DIM = { background: 'rgba(0,0,0,.14)' }

/** A 3×3 grid of 15px squares, the shape most boards share. */
function Grid3({ cells }: { cells: (i: number) => React.ReactNode }) {
  return <span className="grid shrink-0 grid-cols-3 gap-[3px]">{Array.from({ length: 9 }, (_, i) => cells(i))}</span>
}
const sq = 'num grid size-[15px] place-items-center rounded-[4px] text-[9px] font-bold leading-none text-deep'

const Slide = () => (
  <Grid3 cells={i => i === 8 ? <span key={i} className="size-[15px] rounded-[4px]" style={DIM} />
    : <span key={i} className={sq} style={WHITE}>{[1, 2, 3, 4, 5, 6, 7, 8][i]}</span>} />
)

const LIT = new Set([1, 3, 4, 5, 7])
const Glow = () => (
  <Grid3 cells={i => <span key={i} className="size-[15px] rounded-full"
    style={LIT.has(i) ? { background: '#fff8d6', boxShadow: '0 0 6px 1px rgba(255,255,255,.9), 0 1.5px 0 rgba(0,0,0,.12)' } : DIM} />} />
)

const TRAIL = [0, 1, 4, 7, 8]
const at = (i: number) => `${(i % 3) * 18 + 7.5},${Math.floor(i / 3) * 18 + 7.5}`
const SumTrail = () => (
  <span className="relative block shrink-0" style={{ width: 51, height: 51 }}>
    <svg viewBox="0 0 51 51" className="absolute inset-0 size-full">
      <polyline points={TRAIL.map(at).join(' ')} fill="none" stroke={PALETTE.sun[0]} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
    <span className="relative"><Grid3 cells={i => <span key={i} className={sq}
      style={TRAIL.includes(i) ? { ...tile('sun'), transform: 'scale(.9)' } : WHITE}>{[2, 3, 1, 4, 1, 5, 2, 2, 4][i]}</span>} /></span>
  </span>
)

function Jug({ w, h, fill }: { w: number; h: number; fill: number }) {
  return (
    <span className="relative block overflow-hidden rounded-b-lg rounded-t-sm border-2 border-white/90 bg-white/25" style={{ width: w, height: h }}>
      <span className="absolute inset-x-0 bottom-0" style={{ height: `${fill * 100}%`, background: PALETTE.violet[0] }} />
      {Array.from({ length: Math.round(h / 9) - 1 }, (_, k) => <span key={k} className="absolute left-0 h-[1.5px] w-1.5 bg-white/80" style={{ bottom: (k + 1) * 9 }} />)}
    </span>
  )
}
const Pour = () => <span className="flex shrink-0 items-end gap-1.5"><Jug w={24} h={50} fill={0.6} /><Jug w={18} h={32} fill={0.3} /></span>

const CANDY: Tone[] = ['pink', 'sky', 'mint', 'sun', 'violet']
const Nim = () => (
  <span className="flex shrink-0 items-end gap-1.5">
    {[2, 4, 3].map((n, h) => (
      <span key={h} className="flex flex-col-reverse gap-[3px]">
        {Array.from({ length: n }, (_, k) => <span key={k} className="size-3 rounded-full" style={tile(CANDY[(h + k) % CANDY.length])} />)}
      </span>
    ))}
  </span>
)

/** Three frames of bolted beams on a strip of dirt: yellow ones, and purple ones on top. */
const Cut = () => (
  <svg viewBox="0 0 54 40" width={54} height={40} className="shrink-0" aria-hidden>
    <rect x={2} y={33} width={50} height={5} rx={1.5} fill="#a86d3a" />
    {([[10, 33, 10, 19, 'sun'], [10, 19, 10, 6, 'violet'], [27, 33, 27, 17, 'sun'], [27, 17, 18, 7, 'violet'], [27, 17, 36, 7, 'sun'], [44, 33, 44, 17, 'violet']] as const).map(([x1, y1, x2, y2, t], k) => (
      <g key={k}>
        <path d={`M${x1} ${y1 + 1}L${x2} ${y2 + 1}`} stroke={PALETTE[t][1]} strokeWidth={5.5} />
        <path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={PALETTE[t][0]} strokeWidth={5} />
      </g>
    ))}
    {[[10, 19], [10, 6], [27, 17], [18, 7], [36, 7], [44, 17]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r={2.8} fill="#eef1f6" stroke="#7d8592" strokeWidth={1.2} />)}
  </svg>
)

/** A 3×3 rhombus of hexes with your yellow chain running top to bottom and two of Pi's purple hexes. */
const HEX_CELLS = [0, 2, 1, 2, 1, 0, 1, 2, 0]
const Hex = () => (
  <svg viewBox="0 0 54 34" width={54} height={34} className="shrink-0" aria-hidden>
    {HEX_CELLS.map((v, i) => {
      const r = Math.floor(i / 3), c = i % 3, x = 7 + 12.1 * (c + r / 2), y = 7 + 10.5 * r
      const pts = Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 30); return `${x + 6.6 * Math.cos(a)},${y + 6.6 * Math.sin(a)}` }).join(' ')
      return <polygon key={i} points={pts} fill={v === 1 ? PALETTE.sun[0] : v === 2 ? PALETTE.violet[0] : 'rgba(255,255,255,.9)'} stroke={v ? 'none' : 'rgba(0,0,0,.12)'} />
    })}
  </svg>
)

const coin = (x: number, y: number) => <g key={`${x}${y}`}><circle cx={x} cy={y + 1} r={3.6} fill={PALETTE.sun[1]} /><circle cx={x} cy={y} r={3.6} fill={PALETTE.sun[0]} /></g>
const Balance = () => (
  <svg viewBox="0 0 60 50" width={58} height={48} className="shrink-0">
    <path d="M30 8v36M20 46h20" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
    <path d="M8 13L52 5" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
    <path d="M8 13v12M52 5v12" stroke="rgba(255,255,255,.8)" strokeWidth={1.2} />
    {coin(5, 21)}{coin(11, 21)}{coin(8, 16)}
    {coin(49, 13)}{coin(55, 13)}
    <path d="M0 25h16q-8 6-16 0zM44 17h16q-8 6-16 0z" fill="#fff" />
    <circle cx={30} cy={9} r={3} fill="#fff" />
  </svg>
)

/** Dots' prism cards: each a hexagon cut into wedges, some coloured. */
const WEDGE: Tone[] = ['coral', 'sky', 'sun', 'violet', 'mint', 'pink']
function Prism({ on, x, y }: { on: number[]; x: number; y: number }) {
  const p = (k: number) => { const a = (k * Math.PI) / 3 - Math.PI / 2; return `${x + Math.cos(a) * 11},${y + Math.sin(a) * 11}` }
  return (
    <g>
      {WEDGE.map((t, k) => <polygon key={t} points={`${x},${y} ${p(k)} ${p(k + 1)}`} fill={on.includes(k) ? PALETTE[t][0] : 'rgba(255,255,255,.85)'} stroke="rgba(0,0,0,.12)" strokeWidth={0.8} />)}
    </g>
  )
}
const Dots = () => (
  <svg viewBox="0 0 56 52" width={S} height={52} className="shrink-0">
    <Prism on={[0, 2]} x={14} y={13} /><Prism on={[1, 2, 4]} x={42} y={13} /><Prism on={[0, 1, 4]} x={28} y={38} />
  </svg>
)

const PIPS = [0, 2, 4, 6, 8]
const Roll = () => (
  <span className="flex shrink-0 items-center gap-[3px]">
    <span className="grid size-[20px] -rotate-6 grid-cols-3 grid-rows-3 place-items-center rounded-[6px] bg-white p-[2px] shadow-[0_2.5px_0_rgba(0,0,0,.2)]">
      {Array.from({ length: 9 }, (_, i) => <span key={i} className="size-[3.5px] rounded-full" style={{ background: PIPS.includes(i) ? '#2a1f5c' : 'transparent' }} />)}
    </span>
    {[0, 1].map(k => <span key={k} className="size-[13px] rounded-[4px]" style={DIM} />)}
    <span className="grid size-[17px] place-items-center rounded-[4px] text-[12px] leading-none text-white" style={{ background: 'rgba(255,255,255,.3)', outline: '2px dashed rgba(255,255,255,.9)', outlineOffset: -2 }}>★</span>
  </span>
)

const BATTER = 'linear-gradient(to bottom,#e0a148,#fbe0a0 45%,#e0a148)'
const Pancakes = () => (
  <span className="flex shrink-0 flex-col items-center gap-[2px]">
    {[30, 50, 22, 42, 36].map((w, i) => <span key={i} className="h-[8px] rounded-full" style={{ width: w, background: BATTER, boxShadow: '0 1.5px 0 #a8641c' }} />)}
    <span className="h-[3px] w-[54px] rounded-full bg-white/80" />
  </span>
)

const Curtain = () => (
  <span className="flex shrink-0 gap-[3px]">
    {['3', '?', '?', '1'].map((c, i) => (
      <span key={i} className="grid h-[22px] w-[15px] place-items-center rounded-[4px] font-display text-[11px] font-bold leading-none"
        style={c === '?' ? { background: 'linear-gradient(160deg,#c9b8ff,#9a85e6)', color: 'rgba(255,255,255,.9)', boxShadow: '0 2px 0 #7a66c9', rotate: i === 1 ? '-6deg' : '5deg' } : { background: '#fff', color: '#2a1f5c', boxShadow: '0 2px 0 rgba(0,0,0,.2)' }}>{c}</span>
    ))}
  </span>
)

/** Liars: an honest face with a halo beside a liar with horns. */
const Liars = () => (
  <svg width="54" height="30" viewBox="0 0 54 30" className="shrink-0" aria-hidden="true">
    <ellipse cx="14" cy="5" rx="7" ry="2.2" fill="none" stroke="#ffc83d" strokeWidth="2.2" />
    <circle cx="14" cy="18" r="10" fill="#fff" />
    <path d="M10 20 Q14 24 18 20" fill="none" stroke="#2a1f5c" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="10.5" cy="16" r="1.3" fill="#2a1f5c" /><circle cx="17.5" cy="16" r="1.3" fill="#2a1f5c" />
    <path d="M33 10 L31.5 3 L37 7.5 Z M47 10 L48.5 3 L43 7.5 Z" fill="#ff6b6b" stroke="#d64545" strokeWidth="1.2" strokeLinejoin="round" />
    <circle cx="40" cy="18" r="10" fill="#fff" />
    <path d="M35 14.5 L38.5 16 M45 14.5 L41.5 16" stroke="#2a1f5c" strokeWidth="1.6" strokeLinecap="round" />
    <circle cx="37" cy="17.5" r="1.2" fill="#2a1f5c" /><circle cx="43" cy="17.5" r="1.2" fill="#2a1f5c" />
    <path d="M36 22.5 Q41 23.5 44 20" fill="none" stroke="#2a1f5c" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)

/** Four candy dots with faces on rubber bands, one pair still crossed. */
const UNTANGLE_DOTS: [number, number, Tone][] = [[7, 7, 'violet'], [37, 7, 'sun'], [37, 25, 'pink'], [7, 25, 'sky']]
const Untangle = () => (
  <svg width={44} height={32} viewBox="0 0 44 32" className="shrink-0" aria-hidden>
    {[[0, 1], [1, 3], [3, 2], [2, 0]].map(([a, b]) => <line key={`${a}${b}`} x1={UNTANGLE_DOTS[a][0]} y1={UNTANGLE_DOTS[a][1]} x2={UNTANGLE_DOTS[b][0]} y2={UNTANGLE_DOTS[b][1]} stroke="#9a85e6" strokeWidth={3} strokeLinecap="round" />)}
    <circle cx={22} cy={16} r={2.6} fill="#ff6b6b" />
    {UNTANGLE_DOTS.map(([x, y, t]) => <g key={t}>
      <circle cx={x} cy={y + 1.2} r={5.5} fill={PALETTE[t][1]} /><circle cx={x} cy={y} r={5.5} fill={PALETTE[t][0]} />
      <circle cx={x - 1.8} cy={y - 0.6} r={0.9} fill="#2a1f5c" /><circle cx={x + 1.8} cy={y - 0.6} r={0.9} fill="#2a1f5c" />
      <path d={`M${x - 1.6} ${y + 1.6}q1.6 1.4 3.2 0`} fill="none" stroke="#2a1f5c" strokeWidth={0.8} strokeLinecap="round" />
    </g>)}
  </svg>
)

/** Dominoes: a 3 × 2 tray with a hole in one corner, a pink domino lying across and a sky one standing up. */
const Dominoes = () => (
  <svg width={44} height={32} viewBox="0 0 44 32" className="shrink-0" aria-hidden>
    <rect x={3} y={3} width={38} height={26} rx={5} fill="rgba(255,255,255,.55)" />
    <rect x={30} y={6} width={8} height={9} rx={2} fill="rgba(0,0,0,.14)" />
    <rect x={6} y={7} width={22} height={9} rx={2.5} fill={PALETTE.pink[1]} /><rect x={6} y={6} width={22} height={9} rx={2.5} fill={PALETTE.pink[0]} />
    <line x1={17} y1={7.5} x2={17} y2={13.5} stroke="rgba(0,0,0,.18)" strokeWidth={1} />
    <circle cx={11.5} cy={10.5} r={1.3} fill="#fff" /><circle cx={22.5} cy={10.5} r={1.3} fill="#fff" />
    <rect x={6} y={18} width={22} height={9} rx={2.5} fill={PALETTE.lime[1]} /><rect x={6} y={17} width={22} height={9} rx={2.5} fill={PALETTE.lime[0]} />
    <line x1={17} y1={18.5} x2={17} y2={24.5} stroke="rgba(0,0,0,.18)" strokeWidth={1} />
    <circle cx={11.5} cy={21.5} r={1.3} fill="#fff" /><circle cx={22.5} cy={21.5} r={1.3} fill="#fff" />
    <rect x={30} y={17} width={8} height={9} rx={2} fill="rgba(255,255,255,.9)" stroke="#ff6b6b" strokeWidth={1.4} strokeDasharray="2 1.5" />
  </svg>
)

const KEY_TAGS: [number, Tone][] = [[19, 'pink'], [27, 'violet'], [35, 'sky']]
/** Keys: a padlock showing 8, a key face up showing 3 and two face down, showing only their pictures. */
const Keys = () => (
  <svg width={44} height={32} viewBox="0 0 44 32" className="shrink-0" aria-hidden>
    <path d="M5 12V9a4 4 0 0 1 8 0v3" fill="none" stroke="#a99ad8" strokeWidth={2.4} strokeLinecap="round" />
    <rect x={2.5} y={13} width={13} height={11} rx={3} fill={PALETTE.sun[1]} /><rect x={2.5} y={12} width={13} height={11} rx={3} fill={PALETTE.sun[0]} />
    <text x={9} y={20.6} textAnchor="middle" fontSize={8.5} fontWeight={800} fill={PALETTE.sun[2]} fontFamily="inherit">8</text>
    {KEY_TAGS.map(([x, t], i) => <g key={t}>
      <rect x={x - 3.5} y={9} width={7.5} height={13} rx={2} fill={PALETTE[t][1]} />
      <rect x={x - 3.5} y={8} width={7.5} height={13} rx={2} fill={PALETTE[t][0]} />
      <circle cx={x + 0.25} cy={10} r={0.9} fill="#fff" />
      {i === 0
        ? <text x={x + 0.25} y={18.4} textAnchor="middle" fontSize={7} fontWeight={800} fill={PALETTE[t][2]} fontFamily="inherit">3</text>
        : <circle cx={x + 0.25} cy={15.6} r={2} fill="#fff" />}
      <circle cx={x - 1.2} cy={25} r={0.9} fill="#ffc83d" /><circle cx={x + 1.7} cy={25} r={0.9} fill={i === 0 ? '#ffc83d' : '#e3dcf5'} />
    </g>)}
  </svg>
)

const NET_SQS: [number, number][] = [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [1, 3]]
/** Fold: a flat cross of paper with a sleeping face in the middle, next to the box pal it folds into, wide awake with its ears up. */
const Fold = () => (
  <svg width={44} height={32} viewBox="0 0 44 32" className="shrink-0" aria-hidden>
    {NET_SQS.map(([x, y]) => <rect key={`${x}${y}`} x={1 + x * 6.5} y={3 + y * 6.5} width={6} height={6} rx={1.2} fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth={0.8} />)}
    <path d="M8.6 12.2q0.7 0.8 1.4 0M11.1 12.2q0.7 0.8 1.4 0" fill="none" stroke="#2a1f5c" strokeWidth={0.7} strokeLinecap="round" />
    <path d="M25 13l1.5-6.5 4 4.5zM40 13l-1.5-6.5-4 4.5z" fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth={0.8} strokeLinejoin="round" />
    <rect x={24} y={10} width={17} height={17} rx={3.6} fill={PALETTE.coral[0]} stroke={PALETTE.coral[1]} strokeWidth={0.9} />
    <circle cx={29} cy={17} r={2.1} fill="#fff" /><circle cx={36} cy={17} r={2.1} fill="#fff" />
    <circle cx={29.4} cy={17} r={1.1} fill="#2a1f5c" /><circle cx={35.6} cy={17} r={1.1} fill="#2a1f5c" />
    <path d="M30.2 21.4q2.3 2.6 4.6 0z" fill="#8a2b57" />
    <path d="M27 27.4v1.8M38 27.4v1.8" stroke={PALETTE.coral[1]} strokeWidth={2.4} strokeLinecap="round" />
  </svg>
)

/** Traffic: a little lot, your coral car in the exit's row, a yellow car standing across its road and a sky car parked above that one. */
const TRAFFIC_CARS: [number, number, number, number, Tone][] = [[4, 13, 12, 6, 'coral'], [20, 8, 6, 12, 'sun'], [15, 3.5, 12, 4.5, 'sky'], [9, 23, 18, 5, 'violet']]
const Traffic = () => (
  <svg width={44} height={32} viewBox="0 0 44 32" className="shrink-0" aria-hidden>
    <rect x={1} y={1.5} width={34} height={29} rx={5} fill="#e9e3fb" />
    <rect x={33} y={13} width={4} height={6} fill="#e9e3fb" />
    <path d="M38 13.5l3.5 2.5-3.5 2.5" fill="none" stroke={PALETTE.mint[1]} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    {TRAFFIC_CARS.map(([x, y, w, h, t]) => <g key={t}>
      <rect x={x} y={y + 1} width={w} height={h} rx={1.6} fill={PALETTE[t][1]} />
      <rect x={x} y={y} width={w} height={h} rx={1.6} fill={PALETTE[t][0]} />
    </g>)}
  </svg>
)

const PAD_LIT = new Set([1, 3, 5, 6, 8])
const Pattern = () => (
  <span className="grid shrink-0 grid-cols-3 gap-[3px] rounded-md p-[3px]" style={{ background: '#2a1f5c' }}>
    {Array.from({ length: 9 }, (_, i) => {
      const [face, side] = PALETTE[(['pink', 'sun', 'mint'] as Tone[])[Math.floor(i / 3)]]
      return <span key={i} className="size-[13px] rounded-[3px]" style={{ background: face, boxShadow: PAD_LIT.has(i) ? `0 1.5px 0 ${side}, 0 0 5px ${face}` : `0 1.5px 0 ${side}`, opacity: PAD_LIT.has(i) ? 1 : 0.35 }}>
        {PAD_LIT.has(i) && <svg viewBox="0 0 13 13" className="block"><path d="M4.200 5v.1M8.800 5v.1M4.200 8.200q2.300 2 4.600 0" fill="none" stroke="#2a1f5c" strokeWidth={1.5} strokeLinecap="round" /></svg>}
      </span>
    })}
  </span>
)

/** Chime: a little belfry, with one of its bells right over on its note. */
const Chime = () => (
  <svg width={46} height={46} viewBox="0 0 46 46" className="shrink-0" aria-hidden="true">
    <path d="M6 15v29a1.5 1.5 0 0 0 1.5 1.5h31A1.5 1.5 0 0 0 40 44V15z" fill="#fff1dc" />
    <path d="M2.5 14.5L20.3 2.2a4.7 4.7 0 0 1 5.4 0L43.5 14.5a1.5 1.5 0 0 1-.8 2.7H3.3a1.5 1.5 0 0 1-.8-2.7z" fill={PALETTE.coral[0]} />
    <rect x={9} y={19} width={28} height={3} rx={1.5} fill="#b97a4a" />
    {([[15.5, 'pink', 0], [30.5, 'mint', -24]] as const).map(([x, t, over]) => (
      <g key={t} transform={`rotate(${over} ${x} 20)`}>
        <circle cx={x} cy={37} r={2.2} fill={PALETTE[t][1]} />
        <path d={`M${x - 4} 27a4 4.5 0 0 1 8 0c0 4 .8 5.5 2.5 8.5h-13c1.7-3 2.5-4.5 2.5-8.5z`} fill={PALETTE[t][0]} />
        <path d={`M${x - 2.3} 29.3v.1M${x + 2.3} 29.3v.1M${x - 1.4} 31.6q1.4 1.2 2.8 0`} fill="none" stroke="#4b3560" strokeWidth={1.5} strokeLinecap="round" />
      </g>
    ))}
  </svg>
)

const Robots = () => (
  <span className="relative grid shrink-0 grid-cols-4 gap-[2px] rounded-md bg-white/40 p-[3px]">
    {Array.from({ length: 16 }, (_, i) => <span key={i} className="size-[11px] rounded-[2px]" style={{ background: (i + Math.floor(i / 4)) % 2 ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.8)' }} />)}
    <span className="absolute left-[3px] top-[3px] size-[11px] rounded-[3px]" style={{ background: '#ff6b6b', boxShadow: 'inset 0 -2.5px 0 #d64545' }} />
    <span className="absolute size-[11px] rounded-[3px]" style={{ left: 42, top: 29, background: '#22c493', boxShadow: 'inset 0 -2.5px 0 #138a66' }} />
    <span className="absolute grid size-[11px] place-items-center text-[11px] leading-none" style={{ left: 42, top: 3, color: '#ff6b6b' }}>★</span>
    <span className="absolute h-[2px] rounded-full bg-[#ff6b6b]" style={{ left: 14, top: 8, width: 26 }} />
  </span>
)

const VILLAGE: [number, number, number][] = [[12, 12, 2], [44, 10, -1], [28, 42, 1], [50, 40, -2]]
const Dollar = () => (
  <svg viewBox="0 0 62 54" width={58} height={50} className="shrink-0">
    {[[0, 1], [0, 2], [1, 2], [1, 3], [2, 3]].map(([a, b]) => <line key={`${a}${b}`} x1={VILLAGE[a][0]} y1={VILLAGE[a][1]} x2={VILLAGE[b][0]} y2={VILLAGE[b][1]} stroke="rgba(255,255,255,.85)" strokeWidth={2.5} />)}
    {VILLAGE.map(([x, y, v], i) => (
      <g key={i}>
        <circle cx={x} cy={y + 1.5} r={9} fill={v < 0 ? PALETTE.coral[1] : PALETTE.sun[1]} />
        <circle cx={x} cy={y} r={9} fill={v < 0 ? PALETTE.coral[0] : PALETTE.sun[0]} />
        <text x={x} y={y + 3.5} textAnchor="middle" fontSize={10} fontWeight={800} fill={v < 0 ? '#fff' : '#4a2c00'} fontFamily="inherit">{v}</text>
      </g>
    ))}
  </svg>
)

const Code = () => (
  <span className="flex shrink-0 flex-col items-center gap-1.5">
    <span className="flex gap-[3px]">
      {['3', '?', '7', '?'].map((c, i) => <span key={i} className={`${sq} size-[13px]! text-[9px]`} style={c === '?' ? { ...DIM, color: 'rgba(255,255,255,.95)' } : WHITE}>{c}</span>)}
    </span>
    <span className="flex gap-1">
      {[0, 1, 2].map(k => (
        <svg key={k} viewBox="0 0 16 16" width={16} height={16}>
          <path d="M2 4l3 2h6l3-2v8q-6 5-12 0z" fill={k === 1 ? PALETTE.sun[0] : 'rgba(255,255,255,.9)'} />
          <circle cx={5.5} cy={8} r={1.8} fill="#2a1f5c" /><circle cx={10.5} cy={8} r={1.8} fill="#2a1f5c" />
        </svg>
      ))}
    </span>
  </span>
)

const FAMILY: Tone[] = ['sky', 'pink', 'sun']
const WRAP = [0, 1, 3, 4, 2, 5, 6, 8, 7]
const Wrap = () => (
  <Grid3 cells={i => { const t = WRAP[i]; return <span key={i} className={`${sq} rounded-full`} style={{ ...tile(FAMILY[Math.floor(t / 3)]) }}>{t + 1}</span> }} />
)

const MINE = ['1', '1', '', '•', '2', '1', '1', '2', '•']
const Mines = () => (
  <Grid3 cells={i => {
    const c = MINE[i]
    return <span key={i} className={sq} style={c === '•' ? { ...tile('sun'), color: PALETTE.coral[1] } : c ? WHITE : { background: 'rgba(255,255,255,.45)' }}>{c === '•' ? '✿' : c}</span>
  }} />
)

const LOOP_AT = (r: number, c: number) => `${6 + c * 14},${6 + r * 14}`
const LOOP_PATH = [[0, 0], [0, 2], [2, 2], [2, 3], [3, 3], [3, 1], [1, 1], [1, 0]]
const LOOP_CLUES: [number, number, number][] = [[0, 0, 3], [1, 0, 2], [1, 2, 2], [0, 2, 1]]
const Loop = () => (
  <svg viewBox="0 0 54 54" width={52} height={52} className="shrink-0">
    {Array.from({ length: 16 }, (_, i) => <circle key={i} cx={6 + (i % 4) * 14} cy={6 + Math.floor(i / 4) * 14} r={1.8} fill="rgba(255,255,255,.75)" />)}
    <polygon points={LOOP_PATH.map(([r, c]) => LOOP_AT(r, c)).join(' ')} fill="rgba(255,255,255,.22)" stroke={PALETTE.pink[0]} strokeWidth={3.5} strokeLinejoin="round" />
    {LOOP_CLUES.map(([r, c, v]) => <text key={`${r}${c}`} x={13 + c * 14} y={16.5 + r * 14} textAnchor="middle" fontSize={10} fontWeight={800} fill="#fff">{v}</text>)}
  </svg>
)

const Target = () => (
  <span className="flex shrink-0 items-center gap-1.5">
    <span className="grid grid-cols-2 gap-[3px]">
      {[3, 8, 3, 8].map((n, i) => <span key={i} className={`${sq} size-[17px] text-[11px]`} style={WHITE}>{n}</span>)}
    </span>
    <span className="num grid h-[22px] place-items-center rounded-md px-1 text-[13px] font-bold text-deep" style={tile('sun')}>24</span>
  </span>
)

const Ladder = () => (
  <span className="flex flex-col gap-1">
    {['warm', 'ward', 'card', 'cold'].map((w, i) => (
      <span key={w} className="rounded-lg px-1.5 text-center font-display text-xs font-bold uppercase tracking-widest" style={{ background: 'rgba(255,255,255,.7)', opacity: 1 - i * 0.15 }}>{w}</span>
    ))}
  </span>
)

/** Pi cheats: three little jars, words sorted by Pi's number on each lid, the middle one lifted (Pi keeps it). */
const PiCheats = () => (
  <span className="flex items-end gap-[3px]">
    {[[0, 1], [1, 3], [2, 2]].map(([f, n]) => (
      <span key={f} className="flex flex-col items-center" style={{ transform: f === 1 ? 'translateY(-3px)' : undefined }}>
        <span className="num rounded-t-[4px] px-1 text-[9px] font-bold leading-[11px] text-deep" style={{ background: PALETTE.sun[0] }}>{f}</span>
        <span className="flex h-7 w-4 flex-col justify-end gap-[2px] rounded-b-[6px] p-[2px]" style={{ background: 'rgba(255,255,255,.75)', boxShadow: f === 1 ? `0 0 0 1.5px ${PALETTE.pink[0]}` : undefined }}>
          {Array.from({ length: n }, (_, i) => <span key={i} className="h-[3px] rounded-full" style={{ background: 'rgba(0,0,0,.25)' }} />)}
        </span>
      </span>
    ))}
  </span>
)

/** One Lie: four candies, two in their shells, one cracked and worried, one popped. */
const OneLie = () => (
  <span className="grid shrink-0 grid-cols-2 gap-[6px]">
    {([[3, 2], [7, 1], [5, 0], [8, 2]] as const).map(([n, l]) => (
      <span key={n} className="num grid size-[20px] place-items-center rounded-[6px] text-[11px] font-bold text-deep"
        style={l ? { ...tile(l === 2 ? 'sky' : 'orange'), outline: l === 2 ? '2px solid rgba(255,255,255,.85)' : undefined, outlineOffset: 1, transform: l === 1 ? 'rotate(-8deg)' : undefined } : { background: 'rgba(255,255,255,.25)', opacity: 0.6, transform: 'scale(.75)' }}>{n}</span>
    ))}
  </span>
)

const SQUARE = 'catagopen'
const WordSquare = () => (
  <Grid3 cells={i => <span key={i} className={`${sq} font-display uppercase`} style={i < 3 || i % 3 === 0 ? tile('sun') : WHITE}>{SQUARE[i]}</span>} />
)

const GROUP_BINS: [Tone, string][] = [['sun', 'LL'], ['mint', 'ABC'], ['sky', 'ONE'], ['pink', '?']]
/** Compass: a little night dome with three buddies and a coral pin. */
const Compass = () => (
  <span className="relative grid size-[38px] shrink-0 place-items-center rounded-full" style={{ background: 'radial-gradient(circle at 50% 38%, #3a2f86, #241c5c 72%)', boxShadow: '0 2px 0 #120d33' }}>
    <span className="grid grid-cols-2 gap-[2px]">
      {(['pink', 'sky', 'sun', null] as (Tone | null)[]).map((t, i) => (
        <span key={i} className="relative size-[11px] rounded-full" style={t ? { background: PALETTE[t][0], boxShadow: `0 1.5px 0 ${PALETTE[t][1]}` } : undefined}>
          {t && <span className="absolute left-[2.5px] top-[4px] h-[2px] w-[6px] rounded-full" style={{ borderTop: '1.5px dotted #2a1f5c' }} />}
        </span>
      ))}
    </span>
    <span className="absolute right-[5px] top-[4px] size-[7px] rounded-full" style={{ background: '#ff6b6b', boxShadow: '0 1px 0 #d64545' }} />
  </span>
)

/** Rule: 2, 4 and 6 in a row, each as tall as its number, and the club door. */
const Rule = () => (
  <svg viewBox="0 0 66 48" width={64} height={47} className="shrink-0">
    <path d="M44 45V19a10 10 0 0 1 20 0v26z" fill="#ffc83d" /><path d="M46.5 45V19a7.5 7.5 0 0 1 15 0v26z" fill="#138a66" /><path d="M48.5 45V19a5.5 5.5 0 0 1 11 0v26z" fill="#22c493" /><circle cx={51} cy={32} r={1.4} fill="#ffc83d" />
    {([[2, 'sky', 22], [4, 'mint', 28], [6, 'lilac', 34]] as [number, Tone, number][]).map(([v, t, h], i) => (
      <g key={v} transform={`translate(${1 + i * 14} ${45 - h})`}>
        <rect y={1.5} width={12.5} height={h} rx={5} fill={PALETTE[t][1]} /><rect width={12.5} height={h} rx={5} fill={PALETTE[t][0]} />
        <circle cx={4} cy={6.5} r={1.9} fill="#fff" /><circle cx={8.5} cy={6.5} r={1.9} fill="#fff" /><circle cx={4.3} cy={6.5} r={1} fill="#2a1f5c" /><circle cx={8.8} cy={6.5} r={1} fill="#2a1f5c" />
        <text x={6.25} y={h - 3} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize={10} fill="#2a1f5c">{v}</text>
      </g>
    ))}
  </svg>
)

/** Groups: four rule bins, each with a letter clue on it. */
const Groups = () => (
  <span className="grid shrink-0 grid-cols-2 gap-[3px]">
    {GROUP_BINS.map(([t, c]) => <span key={t} className="grid h-[15px] w-[22px] place-items-center rounded-[4px] font-display text-[8px] font-bold leading-none text-deep" style={tile(t)}>{c}</span>)}
  </span>
)

/** Cipher: a saying in candy tiles, the letters already named turned over white. */
const CIPHER: [string, boolean][][] = [[['A', true]], [['T', true], ['Q', false], ['E', true]], [['K', false], ['A', true], ['Y', false]]]
const Cipher = () => (
  <span className="flex flex-col items-center gap-[3px]">
    {[CIPHER.slice(0, 2), CIPHER.slice(2)].map((line, li) => (
      <span key={li} className="flex gap-[6px]">
        {line.map((w, wi) => <span key={wi} className="flex gap-[2px]">{w.map(([c, up], i) => <span key={i} className={`${sq} font-display`} style={up ? WHITE : tile('sun')}>{c}</span>)}</span>)}
      </span>
    ))}
  </span>
)

/** Alibi: three candy visit bars on a timeline, two overlapping and one caught. */
const Alibi = () => (
  <span className="flex flex-col gap-[3px]">
    <span className="ml-[2px] h-[7px] w-[26px] rounded-[3px]" style={tile('pink')} />
    <span className="ml-[16px] h-[7px] w-[24px] rounded-[3px]" style={tile('sky')} />
    <span className="ml-[8px] h-[7px] w-[20px] rounded-[3px]" style={{ ...tile('mint'), outline: '2px solid #ff6b6b', outlineOffset: '1px' }} />
  </span>
)

/** Kitchen: the hungry oven with something in its mouth, and the sleeping pan. */
const Kitchen = () => (
  <svg width={54} height={46} viewBox="0 0 54 46" aria-hidden>
    <rect x={24} y={3} width={28} height={40} rx={6} fill="#ff8fb8" stroke="#d65a8a" strokeWidth={1.5} /><circle cx={32} cy={13} r={2.4} fill="#2a1f5c" /><circle cx={44} cy={13} r={2.4} fill="#2a1f5c" />
    <rect x={28} y={20} width={20} height={18} rx={5} fill="#ff9a3d" stroke="#b03a6a" strokeWidth={1.5} /><circle cx={38} cy={30} r={6} fill="#ffd84d" stroke="#a8621c" strokeWidth={1.2} /><circle cx={36} cy={29} r={1.4} fill="#c23a2b" /><circle cx={40} cy={32} r={1.4} fill="#c23a2b" />
    <path d="M31 20h4v3h-4zM41 20h4v3h-4z" fill="#fff" />
    <rect x={2} y={29} width={20} height={14} rx={4} fill="#fff1dc" stroke="#d6a05c" strokeWidth={1.5} /><path d="M7 36q2 2 4 0M14 36q2 2 4 0" fill="none" stroke="#2a1f5c" strokeWidth={1.4} strokeLinecap="round" />
    <path d="M3 23h17v2q0 4-4 4H7q-4 0-4-4zM20 23l5-3" fill="#4a3d70" stroke="#4a3d70" strokeWidth={2} strokeLinecap="round" />
  </svg>
)

/** Borders: a cake cut into pink and blue areas, with a berry and a blueberry on it. */
const Borders = () => (
  <svg width={52} height={42} viewBox="0 0 52 42" aria-hidden>
    <path d="M4 14h44v18q0 4-4 4H8q-4 0-4-4z" fill="#dda45c" /><path d="M4 24h44v4H4z" fill="#fffaf0" />
    <path d="M8 6h14v12h8v8H4V10q0-4 4-4z" fill="#ffb4ce" stroke="#ff82ae" strokeWidth={1.5} /><path d="M24 6h20q4 0 4 4v16H32V16h-8z" fill="#aedcff" stroke="#6cb7f4" strokeWidth={1.5} />
    <path d="M13 22c-5-1-8-8-7-11q7-4 14 0c1 3-2 10-7 11z" fill="#ff5277" stroke="#c92b52" strokeWidth={1.2} /><path d="M13 7l-5 3h10z" fill="#4fbf5f" />
    <circle cx={38} cy={14} r={7} fill="#5b86f0" stroke="#3558b8" strokeWidth={1.2} />
    <g fill="#2a1f5c"><circle cx={11} cy={14} r={1.2} /><circle cx={15} cy={14} r={1.2} /><circle cx={36} cy={14} r={1.2} /><circle cx={40} cy={14} r={1.2} /></g>
  </svg>
)

/** Cryptic: the signal chip over the letters it works on. */
const Cryptic = () => (
  <span className="flex flex-col items-center gap-[3px]">
    <span className="rounded-[4px] px-[5px] font-display text-[8px] font-bold leading-[13px] text-deep" style={tile('sun')}>MIX</span>
    <span className="flex gap-[2px]">{[...'NOTES'].map((c, i) => <span key={i} className={`${sq} font-display`} style={tile('mint')}>{c}</span>)}</span>
  </span>
)

/** Gears: a sky gear with a happy rider, turning a small sun one. */
const cog = (cx: number, cy: number, r: number, n: number, t: Tone, rot = 0) => {
  const pts = Array.from({ length: n * 4 }, (_, i) => {
    const a = (i / (n * 4)) * 2 * Math.PI + rot, d = i % 4 < 2 ? r + 2 : r - 1.5
    return `${(cx + d * Math.cos(a)).toFixed(1)},${(cy + d * Math.sin(a)).toFixed(1)}`
  }).join(' ')
  return <g key={`${cx},${cy}`}><polygon points={pts} transform="translate(0 1.5)" fill={PALETTE[t][1]} /><polygon points={pts} fill={PALETTE[t][0]} /><circle cx={cx} cy={cy} r={r * 0.3} fill={PALETTE[t][1]} /></g>
}
const Gears = () => (
  <svg viewBox="0 0 56 52" width={56} height={52}>
    {cog(20, 30, 14, 10, 'sky')}
    {cog(38, 17, 8, 6, 'sun', 0.3)}
    <circle cx={20} cy={30} r={9.5} fill="#ffd3e3" stroke={PALETTE.pink[1]} strokeWidth={1.5} />
    <path d="M14.5 29q2-3.5 4 0M21.5 29q2-3.5 4 0M16.5 32.5q3.5 4 7 0" fill="none" stroke="#2a1f5c" strokeWidth={1.8} strokeLinecap="round" />
  </svg>
)

/** Chaser: a biscuit tray, a licorice stick, big Pi stuck behind it, and the mint gumdrop off to the door. */
const Chaser = () => (
  <svg viewBox="0 0 54 54" width={52} height={52} className="shrink-0">
    <rect x={2} y={2} width={50} height={50} rx={8} fill="#ffe8c4" stroke="#ff8fb8" strokeWidth={3} />
    <path d="M27 3.5v47M3.5 27h47" stroke="#8a2a5c" strokeWidth={1.2} opacity={0.5} />
    {[[10, 12, '#7b61ff'], [40, 40, '#22c493'], [14, 42, '#ffc83d']].map(([x, y, c]) => <rect key={String(c)} x={Number(x)} y={Number(y)} width={6} height={2.5} rx={1.2} fill={String(c)} transform={`rotate(30 ${x} ${y})`} />)}
    <rect x={38} y={30} width={12} height={20} rx={3} fill="#6fd3ff" stroke="#2a9fd6" strokeWidth={1.5} />
    <line x1={8} y1={27} x2={30} y2={27} stroke="#1c0d14" strokeWidth={5} strokeLinecap="round" />
    <line x1={8} y1={26} x2={30} y2={26} stroke="#3b1f2b" strokeWidth={5} strokeLinecap="round" />
    <line x1={8} y1={26} x2={30} y2={26} stroke="#ff6b6b" strokeWidth={1.2} strokeDasharray="3 3" />
    <circle cx={19} cy={15} r={7} fill="#ff8fb8" stroke="#d65a8a" strokeWidth={1.5} />
    <path d="M15 44c0-10 3-14 7-14s7 4 7 14z" fill="#22c493" stroke="#138a66" strokeWidth={1.5} />
  </svg>
)

/** Past Me: a strip of film with two takes of Pi in the snow, the earlier one a snowman, and the red playhead. */
const PastMe = () => (
  <svg viewBox="0 0 58 50" width={58} height={50} className="shrink-0">
    <rect x={1} y={4} width={56} height={42} rx={6} fill="#2a1f5c" />
    {[8, 39].map(y => <line key={y} x1={6} y1={y + 1.5} x2={54} y2={y + 1.5} stroke="#fff" strokeWidth={3} strokeDasharray="4 4" opacity={0.7} />)}
    <rect x={5} y={14} width={23} height={22} rx={3} fill="#c9b9ee" /><rect x={31} y={14} width={22} height={22} rx={3} fill="#c9b9ee" />
    <path d="M12 18l-3-4M21 18l3-4" stroke="#8a5a48" strokeWidth={1.6} strokeLinecap="round" /><circle cx={16.5} cy={24} r={7.5} fill="#fff" stroke="#a99bd8" strokeWidth={1.5} /><path d="M15.5 25.5h5l-5 2z" fill="#ff8a3c" />
    <circle cx={42} cy={24} r={7.5} fill="#ff8fb8" stroke="#d65a8a" strokeWidth={1.5} />
    {[14, 19, 39.5, 44.5].map(x => <circle key={x} cx={x} cy={23.5} r={1.3} fill="#2a1f5c" />)}
    <line x1={29.5} y1={2} x2={29.5} y2={48} stroke="#ff6b6b" strokeWidth={3} strokeLinecap="round" />
  </svg>
)

/** Bridges: a cat, a bear and a pig on their islands, joined by planks. */
const Bridges = () => (
  <svg viewBox="0 0 58 50" width={58} height={50} className="shrink-0">
    <rect x={1} y={1} width={56} height={46} rx={9} fill="#bdeaff" />
    <g stroke="#8a3f12" strokeWidth={5}><path d="M14 11.5h30M14 18.5h30M14 15v20" /></g>
    <g stroke="#ffa76b" strokeWidth={5} strokeDasharray="3 1"><path d="M14 11.5h30M14 18.5h30M14 15v20" /></g>
    {([[14, 14, 'orange', 'M-8 -3l1 -8l6 3zM8 -3l-1 -8l-6 3z'], [44, 14, 'sun', 'M-9.5 -6a3.5 3.5 0 1 1 7 0a3.5 3.5 0 1 1 -7 0zM2.5 -6a3.5 3.5 0 1 1 7 0a3.5 3.5 0 1 1 -7 0z'], [14, 37, 'pink', 'M-8 -2l-1 -7l7 2zM8 -2l1 -7l-7 2z']] as const).map(([x, y, t, ears]) => <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
      <circle cy={2} r={10} fill={PALETTE.mint[1]} /><path d={ears} fill={PALETTE[t][0]} stroke={PALETTE[t][1]} strokeWidth={1} strokeLinejoin="round" />
      <circle cy={1.5} r={8.5} fill={PALETTE[t][1]} /><circle r={8.5} fill={PALETTE[t][0]} />
      <g fill="#2a1f5c"><circle cx={-3} cy={-1} r={1.4} /><circle cx={3} cy={-1} r={1.4} /></g><path d="M-3 2.5q3 3 6 0" fill="none" stroke="#2a1f5c" strokeWidth={1.4} strokeLinecap="round" />
    </g>)}
  </svg>
)

/** Achoo: a pig mid-sneeze in a comic panel, and a cake in the way. */
const Achoo = () => (
  <svg viewBox="0 0 58 50" width={58} height={50} className="shrink-0">
    <rect x={2} y={4} width={54} height={42} rx={7} fill="#fff" stroke="#2a1f5c" strokeWidth={3} />
    <g stroke="#2a1f5c" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round">
      <path d="M9 19l-1-7 6 3M21 19l1-7-6 3" fill="#ff8fb8" /><circle cx={15} cy={25} r={9} fill="#ff8fb8" /><rect x={20} y={22} width={6} height={7} rx={2.5} fill="#ffc0d8" />
      <path d="M12 21l4 2-4 2M29 25h3" fill="none" /><circle cx={35} cy={25} r={2.5} fill="#e6fbd2" />
      <path d="M40 27h12v9H40z" fill="#ffe3ae" /><path d="M39 27q0-6 7-6t7 6q-2 4-4 0-3 4-6 0-2 4-4 0z" fill="#ff8fb8" /><circle cx={46} cy={18} r={2.6} fill="#ff6b6b" />
    </g>
  </svg>
)

const ART: Record<string, () => React.ReactNode> = {
  '/slide': Slide, '/glow': Glow, '/sumtrail': SumTrail, '/pour': Pour, '/nim': Nim, '/hex': Hex, '/cut': Cut, '/balance': Balance,
  '/dots': Dots, '/roll': Roll, '/pancakes': Pancakes, '/robots': Robots, '/dollar': Dollar, '/code': Code, '/rule': Rule,
  '/wrap': Wrap, '/mines': Mines, '/liars': Liars, '/alibi': Alibi, '/loop': Loop, '/bridges': Bridges, '/curtain': Curtain, '/pattern': Pattern, '/compass': Compass, '/chime': Chime, '/untangle': Untangle, '/dominoes': Dominoes, '/keys': Keys, '/fold': Fold, '/traffic': Traffic, '/chaser': Chaser, '/pastme': PastMe, '/achoo': Achoo, '/borders': Borders, '/kitchen': Kitchen, '/gears': Gears, '/target': Target,
  '/ladder': Ladder, '/hive': MiniFlower, '/fillin': MiniGrid, '/trace': MiniTrace, '/wordsquare': WordSquare, '/cipher': Cipher, '/cryptic': Cryptic, '/picheats': PiCheats, '/onelie': OneLie, '/groups': Groups,
  '/sprint': MiniSprint, '/survival': MiniSurvival, '/zen': MiniAdaptive, '/compare': MiniCompare, '/pop': MiniPop, '/gates': MiniGates, '/beat': MiniBeat, '/checkout': MiniCheckout, '/shop': MiniShop, '/boss': MiniBoss, '/deckrun': MiniDeckRun, '/memory': MiniMemory, '/tricks': MiniTricks,
}

/** The picture for a game's banner, by its route; nothing for a game without one. */
export default function MiniArt({ to }: { to: string }) {
  const A = ART[to]
  return A ? <span aria-hidden className="mr-1 grid min-w-14 shrink-0 place-items-center"><A /></span> : null
}

export const hasArt = (to: string) => to in ART
