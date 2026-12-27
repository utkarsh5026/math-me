import { createContext, type ReactNode } from 'react'
import type { CrewId } from './HexFolk'

/** Where the pond is: its colors are in hexPond.css, what grows and floats behind the board is here. */
export type Place = 'lagoon' | 'garden' | 'sunset' | 'clouds'
export const PLACES: readonly { id: Place; name: string }[] = [
  { id: 'lagoon', name: 'Lagoon' }, { id: 'garden', name: 'Garden' }, { id: 'sunset', name: 'Sunset' }, { id: 'clouds', name: 'Clouds' },
]
/** 'mix': a new place as you move along the road, each picked so its rival stands out. */
export const PlaceContext = createContext<Place | 'mix'>('mix')
export const HOME: Record<CrewId, Place> = { you: 'lagoon', pip: 'lagoon', dash: 'garden', swipe: 'sunset', twins: 'clouds', hoot: 'garden', pi: 'sunset' }

type Frame = { x: number; y: number; w: number; h: number }
const at = (x: number, y: number, s: number, kids: ReactNode, drift = '') => <g key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(${s})`}><g className={drift || undefined}>{kids}</g></g>
const cloud = (fill: string) => <path d="M-26 9a10 10 0 0 1 3 -19.500a15 15 0 0 1 27 -4a12 12 0 0 1 17 9a8 8 0 0 1 3 14.500z" fill={fill} />
const pad = <><path d="M0 0L17 -5A18 11 0 1 0 17 5z" fill="#5fcf9a" /><path d="M0 0L-12 -4M0 0L-10 5M0 0L2 -9M0 0L3 9" fill="none" stroke="#3fae7c" strokeWidth="1.600" strokeLinecap="round" /></>
const bloom = (petal: string, heart: string) => <>{[0, 72, 144, 216, 288].map(a => <ellipse key={a} cx="0" cy="-6" rx="4.200" ry="6" transform={`rotate(${a})`} fill={petal} />)}<circle r="3.600" fill={heart} /></>
const tuft = <path d="M-9 6Q-9 -4 -13 -9M-3 6Q-3 -8 -3 -13M3 6Q4 -5 9 -11" fill="none" stroke="#5fae5a" strokeWidth="3" strokeLinecap="round" />
const spark = (fill: string) => <path d="M0 -9Q1.500 -1.500 9 0Q1.500 1.500 0 9Q-1.500 1.500 -9 0Q-1.500 -1.500 0 -9z" fill={fill} />
const wave = (w: number, col: string) => <path d={`M0 0q${w / 4} -6 ${w / 2} 0t${w / 2} 0`} fill="none" stroke={col} strokeWidth="3" strokeLinecap="round" />

/** Everything sits in the four corners the board leaves free. */
export function Scenery({ place, f }: { place: Place; f: Frame }) {
  const X = (a: number) => Math.round(f.x + a * f.w), Y = (b: number) => Math.round(f.y + b * f.h)
  const put = (a: number, b: number, s: number, kids: ReactNode, drift = '') => at(X(a), Y(b), s, kids, drift)
  if (place === 'garden') return <g aria-hidden>
    {put(0.07, 0.36, 1, tuft)}{put(0.94, 0.38, 0.9, tuft)}{put(0.3, 0.93, 1, tuft)}{put(0.72, 0.95, 0.9, tuft)}{put(0.05, 0.7, 0.9, tuft)}{put(0.96, 0.69, 1, tuft)}
    {put(0.09, 0.27, 1, bloom('#ffffff', '#ffc83d'), 'hx-sway')}{put(0.92, 0.29, 0.9, bloom('#ff9fc4', '#fff3b0'), 'hx-sway')}{put(0.35, 0.03, 0.8, bloom('#c9b8ff', '#fff3b0'), 'hx-sway')}{put(0.66, 0.03, 0.8, bloom('#ffffff', '#ffc83d'), 'hx-sway')}
    {put(0.09, 0.77, 1.1, bloom('#ff9fc4', '#fff3b0'), 'hx-sway')}{put(0.36, 0.965, 0.9, bloom('#ffffff', '#ffc83d'), 'hx-sway')}{put(0.92, 0.76, 1, bloom('#c9b8ff', '#fff3b0'), 'hx-sway')}
  </g>
  if (place === 'sunset') return <g aria-hidden>
    {put(0.5, 1, 1, <><circle r={f.w * 0.62} fill="#fff1b8" opacity=".35" /><circle r={f.w * 0.44} fill="#ffe08a" opacity=".45" /></>)}
    {put(0.12, 0.3, 0.9, cloud('#fff4ea'), 'hx-float')}{put(0.9, 0.34, 0.75, cloud('#ffe3dc'), 'hx-float')}{put(0.1, 0.74, 0.8, cloud('#ffe9d8'), 'hx-float')}{put(0.9, 0.7, 0.95, cloud('#fff4ea'), 'hx-float')}
    {put(0.33, 0.045, 0.6, cloud('#ffe3dc'), 'hx-float')}
  </g>
  if (place === 'clouds') return <g aria-hidden>
    {put(0.11, 0.31, 1, cloud('#ffffff'), 'hx-float')}{put(0.91, 0.33, 0.85, cloud('#ffffff'), 'hx-float')}{put(0.1, 0.72, 0.85, cloud('#ffffff'), 'hx-float')}{put(0.9, 0.7, 1.05, cloud('#ffffff'), 'hx-float')}{put(0.35, 0.96, 0.7, cloud('#ffffff'), 'hx-float')}
    {put(0.34, 0.05, 0.8, spark('#fff3b0'), 'hx-sway')}{put(0.05, 0.22, 0.7, spark('#ffffff'), 'hx-sway')}{put(0.95, 0.8, 0.8, spark('#fff3b0'), 'hx-sway')}{put(0.67, 0.965, 0.7, spark('#ffffff'), 'hx-sway')}
  </g>
  // The lagoon.
  return <g aria-hidden>
    {[[0.14, 0.3, 26], [0.8, 0.72, 34], [0.12, 0.86, 22], [0.86, 0.36, 20]].map(([a, b, w]) => put(a, b, 1, wave(w, 'var(--hx-foam)'), 'hx-float'))}
    {put(0.07, 0.75, 1, pad, 'hx-sway')}{put(0.93, 0.28, 0.9, pad, 'hx-sway')}{put(0.34, 0.95, 0.8, pad, 'hx-sway')}{put(0.075, 0.735, 0.7, bloom('#ffc4da', '#fff3b0'), 'hx-sway')}
  </g>
}
