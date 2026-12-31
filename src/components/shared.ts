import { createContext, useContext, type ReactNode } from 'react'
import type { DailyMode, DayResult } from '../lib/dailyPuzzle'
import type { Shared } from '../lib/sharedBoard'

/**
 * How a game knows it is showing a shared board (the Daily Puzzle or a
 * friend's challenge) and not one of its own. SharedGame.tsx provides it; a
 * game asks with `useShared('pour')` and gets null in ordinary play. It then
 * plays `board` at `level`, shows `strip` where its level picker goes, and
 * reports the solve with `finish`. The end screen adds its page by itself.
 */
export interface SharedGameState {
  shared: Shared
  kicker: string
  strip: ReactNode
  /** XP this board has already paid, or undefined the first time. Pass it on as `paid`. */
  paid: number | undefined
  finish: (r: Omit<DayResult, 'mode'>, xp: number) => void
  /** Off to the game itself, for boards of the player's own. */
  leave: () => void
  /** What the end screen adds: its calendar page and the challenge card. */
  page: (score: ReactNode) => ReactNode
  after: ReactNode
  moreLabel: string
}
export const SharedContext = createContext<SharedGameState | null>(null)

type Of<M extends DailyMode> = SharedGameState & Omit<Extract<Shared, { mode: M }>, 'mode'>
export function useShared<M extends DailyMode>(mode: M): Of<M> | null {
  const s = useContext(SharedContext)
  return s && s.shared.mode === mode ? ({ ...s, level: s.shared.level, board: s.shared.board } as unknown as Of<M>) : null
}
