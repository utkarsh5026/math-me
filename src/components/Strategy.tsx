import { useEffect, useRef, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Card } from './ui'
import { Icon } from './icons'
import { markTried, useData, type Mode } from '../lib/storage'
import { strategyOpen, STUCK_MS } from '../lib/onboarding'

/**
 * A puzzle's "How to think about it" card. It stays shut until the player
 * has had a go, so the idea underneath is theirs to spot first: a finished
 * game, or a try the page reports with markTried (a restart, a loss, a hint),
 * or STUCK_MS on the page. Once open it stays open.
 */
export default function Strategy({ mode, children, className = 'mt-4' }: { mode: Mode; children: ReactNode; className?: string }) {
  const d = useData()
  const open = strategyOpen(d, mode)
  // Only animate an unlock that happens while the player is looking, not a card that was already open.
  const wasOpen = useRef(open)
  const justOpened = open && !wasOpen.current

  useEffect(() => {
    if (open) return
    const id = window.setTimeout(() => markTried(mode), STUCK_MS)
    return () => clearTimeout(id)
  }, [open, mode])

  return (
    <Card className={className}>
      <div className="flex items-center gap-3">
        <motion.span key={open ? 'open' : 'shut'} initial={justOpened ? { scale: 0.4, rotate: -30 } : false} animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 14 }}
          className={`grid size-10 shrink-0 place-items-center rounded-2xl ${open ? 'bg-sun text-[#4a2c00]' : 'bg-soft text-lilac-d'}`}>
          <Icon name={open ? 'lightbulb' : 'lock'} size={20} />
        </motion.span>
        <div>
          <h2 className="font-display text-xl font-bold leading-tight">How to think about it</h2>
          {!open && <p className="text-sm font-semibold text-muted">Opens after your first try. Spotting the idea yourself is the best part.</p>}
          {justOpened && <p className="text-sm font-bold text-mint-d" aria-live="polite">Unlocked: here's a way to see it.</p>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={justOpened ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }}
            transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="overflow-hidden">
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}
