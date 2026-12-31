import { memo, useCallback, type KeyboardEvent } from 'react'
import { PALETTE, type Tone } from './ui'
import type { Pt } from '../lib/untangle'
import { B } from '../lib/untangleFree'
import { CHARACTERS, draw, MOODS, PARTS as FACE, type Attrs, type Look, type Part } from '../lib/untangleFaces'

/**
 * Free play's pieces: the balls with their faces, and the rubber bands. React
 * draws each once; after that the board's frame loop (UntangleFree.tsx) moves
 * them and changes their faces through `set` and `setBand`, without React.
 * How to play (UntangleFreeHowTo.tsx) draws with the same pieces.
 */

export const CANDY: Tone[] = ['pink', 'sky', 'sun', 'mint', 'lilac', 'orange', 'lime', 'violet', 'coral']
const toneOf = (id: number) => PALETTE[CANDY[id % CANDY.length]]
const INK = '#2a1f5c'
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** A band's colour goes from lilac to pink to yellow as it tightens: [face, side]. */
function tint(t: number): [string, string] {
  const [a, b, k] = t < 0.5 ? [[164, 143, 240, 125, 104, 214], [255, 143, 184, 214, 90, 138], t * 2] as const : [[255, 143, 184, 214, 90, 138], [255, 200, 61, 217, 154, 0], t * 2 - 1] as const
  const c = a.map((x, i) => Math.round(mix(x, b[i], k)))
  return [`rgb(${c[0]} ${c[1]} ${c[2]})`, `rgb(${c[3]} ${c[4]} ${c[5]})`]
}

/** Draws a band from a to b: thinner and warmer as it stretches (`tight` 0 to 1), bowed sideways by `off` at its middle while it wobbles. */
export function setBand(g: SVGGElement, a: Pt, b: Pt, tight: number, off: number) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, [face, side] = tint(Math.max(0, Math.min(1, tight)))
  const width = Math.max(11, Math.min(28, 6200 / d)), path = `M${a.x.toFixed(1)} ${a.y.toFixed(1)}Q${((a.x + b.x) / 2 - (dy / d) * off * 2).toFixed(1)} ${((a.y + b.y) / 2 + (dx / d) * off * 2).toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`
  const [under, top, shine] = Array.from(g.children)
  for (const e of [under, top, shine]) e.setAttribute('d', path)
  under.setAttribute('stroke', side); under.setAttribute('stroke-width', width.toFixed(1)); under.setAttribute('transform', `translate(0 ${(width * 0.35).toFixed(1)})`)
  top.setAttribute('stroke', face); top.setAttribute('stroke-width', width.toFixed(1))
  shine.setAttribute('stroke-width', (width * 0.26).toFixed(1)); shine.setAttribute('transform', `translate(0 ${(-width * 0.16).toFixed(1)})`)
}

type Parts = Record<Part, SVGElement>
export interface BallDom { g: SVGElement; shadow: SVGElement; body: SVGElement; face: SVGElement; parts: Parts; was: Map<string, string> }
/** Writes only what changed. */
export function set(dom: BallDom, el: SVGElement, key: string, attrs: Attrs) {
  for (const k in attrs) {
    const v = String(attrs[k]), at = `${key}.${k}`
    if (dom.was.get(at) === v) continue
    dom.was.set(at, v); el.setAttribute(k, v)
  }
}

/** A ball, drawn once: the frame loop moves it and changes its face from then on. */
export const BallArt = memo(function BallArt({ id, doms, label, onKey, x, y, look }: {
  id: number; doms?: Map<number, BallDom>; label?: string; onKey?: (e: KeyboardEvent<SVGGElement>, id: number) => void; x: number; y: number; look?: Look
}) {
  const [face, side] = toneOf(id), a = draw(look ?? MOODS[CHARACTERS[id % CHARACTERS.length]], 0, 0, 0)
  const keep = useCallback((g: SVGGElement | null) => {
    if (!doms) return
    if (!g) { doms.delete(id); return }
    const at = (k: string) => g.querySelector(`[data-k="${k}"]`) as SVGElement
    doms.set(id, { g, shadow: at('shadow'), body: at('body'), face: at('face'), parts: Object.fromEntries(FACE.map(p => [p.part, at(p.part)])) as Parts, was: new Map() })
  }, [doms, id])
  return (
    <g ref={keep} transform={`translate(${x} ${y})`} tabIndex={onKey ? 0 : undefined} role={onKey ? 'button' : undefined} aria-label={label}
      onKeyDown={onKey ? e => onKey(e, id) : undefined} className="cursor-grab outline-none">
      {onKey && <circle r={B + 16} fill="none" stroke={PALETTE.violet[0]} strokeWidth={6} strokeDasharray="14 10" className="opacity-0 [:focus-visible>&]:opacity-100" />}
      <ellipse data-k="shadow" cy={B + 8} rx={B * 0.86} ry={13} fill={INK} opacity={0.15} />
      <g data-k="body">
        <circle cy={11} r={B} fill={side} />
        <circle r={B} fill={face} />
        <ellipse cx={-39} cy={-34} rx={10} ry={5.5} fill="#fff" opacity={0.6} transform="rotate(-48 -39 -34)" />
        <g data-k="face">
          {FACE.map(({ part, tag: Tag, fixed }) => <Tag key={part} data-k={part} {...(fixed as object)} {...(part === 'lids' ? { fill: side } : {})} {...(a[part] as object)} />)}
        </g>
      </g>
    </g>
  )
}, (p, q) => p.id === q.id && p.label === q.label && p.look === q.look)

/** A band's three strokes, back to front: its underside, its face and a shiny streak. */
export const BandArt = memo(function BandArt({ id, doms }: { id: number; doms: Map<number, SVGGElement> }) {
  return (
    <g ref={g => { if (g) doms.set(id, g); else doms.delete(id) }} fill="none" strokeLinecap="round" pointerEvents="none">
      <path /><path /><path stroke="#fff" opacity={0.45} />
    </g>
  )
})
