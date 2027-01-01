/** Curtain's theatre apart from the drawing, so the page can lay its buttons under the cards before any model has arrived. Units are the painter's. */

/** From one card to the next, how tall a card is, the shape of the picture (width over height), and how narrow the view is. */
export const STEP = 0.72, HIGH = 0.86, ASPECT = 1, FOV = 0.42
/** Half a row of n cards, and how big the theatre is round it: a longer row gets a bigger one. */
export const halfOf = (n: number) => (n * STEP) / 2 + 0.1
export const sizeOf = (n: number) => halfOf(n) / 1.75
/** From the middle of the picture to its edge, where the cards stand. */
export const sideOf = (n: number) => halfOf(n) + sizeOf(n) * 0.24
/** Where place i is, from the middle. */
export const spotOf = (i: number, n: number) => (i - (n - 1) / 2) * STEP
/** How far across the picture (0 to 1) the gap after place i is. */
export const gapAt = (i: number, n: number) => 0.5 + spotOf(i + 0.5, n) / (2 * sideOf(n))
