/**
 * Bubble ids for Sum Trail's boards. A number keeps its id as gravity moves
 * it, so its bubble slides to the new cell; a new number gets a fresh id, so
 * its bubble drops in. Ids only have to be unique within a page.
 */
let nextId = 0
export const newId = () => ++nextId
export const freshIds = (n: number) => Array.from({ length: n }, newId)
/** The ids after gravity, from fall's `src` (sumtrail.ts): −1 is a new number. */
export const idsAfter = (ids: readonly number[], src: readonly number[]) => src.map(s => (s >= 0 ? ids[s] : newId()))
