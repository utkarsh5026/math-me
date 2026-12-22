/**
 * Motion for a game's Home picture (MiniArt) on its loading screen: the pieces
 * build themselves, hop while they wait and knock loose when tapped. MiniArt is
 * plain shapes (HTML boxes and SVG), so one routine works for every picture
 * without knowing which game it is. Uses the Web Animations API with
 * `composite: 'add'`, so a piece's own transform (a tilted die, a scaled tile)
 * is kept underneath. Callers skip all of it under reduced motion.
 */

/**
 * The pieces of a picture: the first level down with at least `min` elements
 * (Slide's 9 tiles, Hex's 9 hexes), and the containers passed on the way
 * (Pour's jugs), which only pop in.
 */
export function pieces(art: Element, min = 3): { parts: Element[]; holders: Element[] } {
  let level: Element[] = [art]
  const holders: Element[] = []
  for (let d = 0; d < 4 && level.length < min; d++) {
    const next = level.flatMap(e => Array.from(e.children))
    if (next.length === 0) break
    if (d > 0) holders.push(...level)
    level = next
  }
  return { parts: level, holders }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** Turn about each piece's own centre, SVG shapes included. */
function centre(el: Element) {
  const s = (el as HTMLElement | SVGElement).style
  s.transformBox = 'fill-box'
  s.transformOrigin = 'center'
}

/** Fly every piece in from a random spot, overshoot and snap home: about 0.45 s, however many pieces. */
export function buildArt(art: Element) {
  const { parts, holders } = pieces(art)
  const step = Math.min(40, 300 / Math.max(parts.length, 1))
  for (const h of holders) {
    centre(h)
    h.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }],
      { duration: 260, easing: 'cubic-bezier(.3,.8,.4,1.2)', fill: 'backwards', composite: 'add' })
  }
  parts.forEach((p, i) => {
    centre(p)
    const a = rnd(0, Math.PI * 2), r = rnd(30, 60)
    p.animate([
      { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${rnd(-50, 50)}deg) scale(.3)`, opacity: 0 },
      { transform: 'translate(0,0) rotate(0deg) scale(1.18)', opacity: 1, offset: 0.72 },
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
    ], { duration: 360, delay: 60 + i * step, easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'backwards', composite: 'add' })
  })
}

/** A small hop running across the pieces, like the board stretching while it waits. */
export function waveArt(art: Element) {
  pieces(art).parts.forEach((p, i) => p.animate(
    [{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(0)' }],
    { duration: 260, delay: i * 35, easing: 'ease-in-out', composite: 'add' }))
}

/** Knock the biggest pieces loose (Pour's jugs, Nim's heaps) and let them spring back. `power` grows with quick taps. */
export function scatterArt(art: Element, power: number) {
  for (const p of pieces(art, 2).parts) {
    centre(p)
    const a = rnd(0, Math.PI * 2), r = rnd(8, 16) * power
    p.animate([
      { transform: 'translate(0,0) rotate(0deg)' },
      { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${rnd(-25, 25) * power}deg)`, offset: 0.3 },
      { transform: `translate(${-Math.cos(a) * r * 0.15}px,${-Math.sin(a) * r * 0.15}px) rotate(0deg)`, offset: 0.7 },
      { transform: 'translate(0,0) rotate(0deg)' },
    ], { duration: 420, easing: 'cubic-bezier(.3,.8,.4,1)', composite: 'add' })
  }
}
