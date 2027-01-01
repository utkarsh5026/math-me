import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { preloadPage } from '../../routes'
import { sfx } from '../../lib/sound'
import { PALETTE } from '../ui'
import { BuddyFace } from './Buddy'
import { useBuddies } from './useBuddies'

/** Home's card for the games you play against Ip, with Ip on it, pulling faces. */
export default function RivalCard({ games, held }: { games: readonly { to: string; title: string }[]; held: boolean }) {
  const { canvas, show, live, failed } = useBuddies(b => new b.RivalShow(), { held }), [face, side, text] = PALETTE.sun
  return (
    <section aria-label="Beat Ip" className="mt-6 flex items-stretch overflow-hidden rounded-3xl bg-[#7c56bd] text-white shadow-[0_6px_0_#5a3b91]">
      <div className="relative h-44 w-[42%] shrink-0">
        {failed && <span className="absolute inset-0 grid place-items-center"><BuddyFace who="ip" feel="gloat" size={150} /></span>}
        <canvas ref={canvas} role="img" aria-label="Ip, pulling faces at you" onClick={() => { sfx.squish(); show?.dare() }} className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} />
      </div>
      <div className="flex flex-1 flex-col justify-center gap-2 py-4 pr-4">
        <h2 className="font-display text-2xl font-bold leading-tight">Beat Ip</h2>
        <p className="text-[15px] font-semibold leading-snug">“You’ll never win. Hehehe!”</p>
        <div className="mt-1 flex flex-wrap gap-2">
          {games.map(g => (
            <motion.div key={g.to} whileTap={{ y: 3 }} whileHover={{ y: -1 }} className="rounded-2xl" style={{ boxShadow: `0 4px 0 ${side}` }}>
              <Link to={g.to} onClick={() => sfx.tap()} onPointerEnter={() => preloadPage(g.to)} onPointerDown={() => preloadPage(g.to)} onFocus={() => preloadPage(g.to)} className="block rounded-2xl px-3.5 py-2.5 font-display text-base font-bold" style={{ background: face, color: text }}>{g.title}</Link>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
