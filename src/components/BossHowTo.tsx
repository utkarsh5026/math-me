import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { AnswerBox, BossArt, CardFace, Charge, Hearts, HpBar } from './BossPieces'
import type { Shot } from '../lib/howto'
import { matchOf, SYM } from '../lib/bossBattle'
import { BOSS_HOWTO, type BossDemo, type BossStep, type BossTarget } from '../lib/bossHowto'

/** Boss Battle's How to play: the steps in src/lib/bossHowto.ts, drawn with the game's own pieces. */
export default function BossHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BossDemo, BossTarget, BossStep> title="Boss Battle" steps={BOSS_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: BossStep, { demo: d }: Shot<BossDemo, BossTarget>, aim: Aim<BossTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 360 }} className="relative">
      <div className="rounded-3xl bg-soft p-3">
        <div className="flex items-center gap-2"><div className="flex-1"><HpBar hp={d.hp} max={d.max} /></div><span className="num font-display text-sm font-bold">{d.hp}</span></div>
        <div className="relative flex justify-center">
          <motion.div animate={d.mood === 'ko' && !still ? { scaleY: 0.3, y: 30, opacity: 0 } : { scaleY: 1, y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.4 }}>
            <BossArt shape={d.shape} tone={d.tone} mood={d.mood} size={88} />
          </motion.div>
          <AnimatePresence>
            {d.hit && (
              <motion.div key={d.hit} initial={still ? false : { y: 10, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                className="num absolute inset-x-0 top-6 text-center font-display text-2xl font-bold" style={{ color: d.hit.includes('Weak') ? '#d99a00' : '#d64545', WebkitTextStroke: '1px white' }}>{d.hit}</motion.div>
            )}
          </AnimatePresence>
        </div>
        {(d.weak || d.shield) && (
          <div className="flex justify-center gap-1.5 text-[11px] font-extrabold">
            {d.weak && <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-2 py-0.5 text-[light-dark(#8a5a00,#ffd36b)]">Weak to {SYM[d.weak]} · ×2</span>}
            {d.shield && <span className="rounded-full bg-card px-2 py-0.5 text-muted">Shielded against {SYM[d.shield]} · ½</span>}
          </div>
        )}
        <div className="mt-2"><Charge charge={d.charge} /></div>
      </div>
      <div className="mt-2 flex items-center gap-2"><Mascot mood={d.pi} rest="focus" size={38} /><Hearts n={d.hearts} hurt={0} /></div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {d.cards.map((c, i) => (
          <div key={i} ref={aim(`c${i}` as BossTarget)} style={{ transform: d.sel === i ? 'translateY(-6px)' : undefined }}>
            <CardFace op={c.op} text={c.text} match={d.weak ? matchOf(c.op, { weak: d.weak, shield: d.shield }) : 'plain'} picked={d.sel === i} />
          </div>
        ))}
      </div>
      <div ref={aim('box')} className="mt-3"><AnswerBox value={d.typed} active={d.sel !== null} /></div>
    </div>
  )
}
