import { PALETTE, type Tone } from './ui'

/**
 * A tiny filled Fill-in grid for the Home card: the How to play's board, each
 * word in its length's colour. Kept apart from the game so Home doesn't load it.
 */
const ROWS = ['.b.l.', 'dates', '.t.a.', '.hint']
const TONE: Record<string, Tone> = { p: 'pink', m: 'mint' }
// Which colour each square takes: p for the 5-letter word, m for the 4-letter ones.
const PAINT = ['.m.m.', 'ppppp', '.m.m.', '.mmmm']

export default function MiniGrid() {
  return (
    <span aria-hidden className="grid shrink-0 gap-[2px]" style={{ gridTemplateColumns: 'repeat(5, 11px)' }}>
      {ROWS.flatMap((row, r) => [...row].map((ch, c) => {
        const t = TONE[PAINT[r][c]]
        return ch === '.' ? <span key={`${r}${c}`} className="size-[11px]" />
          : <span key={`${r}${c}`} className="size-[11px] rounded-[3px]" style={{ background: t ? PALETTE[t][0] : 'rgba(255,255,255,.9)', boxShadow: `0 1.5px 0 ${t ? PALETTE[t][1] : 'rgba(0,0,0,.15)'}` }} />
      }))}
    </span>
  )
}
