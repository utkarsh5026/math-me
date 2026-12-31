/** What the page tells Curtain's theatre (curtainTheatre.ts): the whole scene, as it should now be. */
export type Act = 'study' | 'trick' | 'blind' | 'peek' | 'roll' | 'ok' | 'bad' | 'replay'
export interface Scene {
  row: readonly number[]; act: Act
  /** On the reveal: how many cards have turned up, from the left. */ up?: number
  /** The places a move has just changed, first and last, for the spotlight. */ spot?: readonly [number, number] | null
  /** The two places a ⇄ would trade begin here. */ hover?: number | null
  stars?: number
  /** The curtain is open from the start (How to play). */ opened?: boolean
}
/** Whether card i shows its number. */
export const isUp = (s: Scene, i: number) => !(s.act === 'trick' || s.act === 'blind') && (s.act !== 'roll' || i < (s.up ?? 0))
