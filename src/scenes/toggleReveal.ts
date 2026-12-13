import { mayo } from "mayonation";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The "why" scene: replay a set of presses one at a time.
 * React owns the board state (onPress flips the lights); mayonation owns the
 * choreography (which cell pops, when, with what easing).
 * Playing the same set in a different order and landing on the same board
 * IS the proof that order doesn't matter.
 */
export async function playPresses(
  cells: (HTMLElement | null)[],
  order: number[],
  onPress: (i: number) => void,
  gapMs = 160,
): Promise<void> {
  for (const i of order) {
    const el = cells[i];
    onPress(i);
    if (el) {
      await mayo(el, {
        from: { scale: 1.25 },
        to: { scale: 1 },
        duration: 280,
        ease: "easeOutBack",
      }).play();
    }
    await sleep(gapMs);
  }
}

/** Indices of the set bits in a press mask, in ascending order. */
export const pressOrder = (mask: number, cells: number) =>
  Array.from({ length: cells }, (_, i) => i).filter((i) => (mask >> i) & 1);
