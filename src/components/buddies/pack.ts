/** One solid made in Blender: its middle, half its size, and how much of it there is. */
export interface Model { name: string; mid: readonly [number, number, number]; half: number; verts: number; tris: number }

/**
 * Undoes src/lab/blender/pack.py. Every row of numbers comes as steps from one
 * to the next (which zip far smaller); this adds them up and lays them out the
 * way the graphics card reads them: 16 bytes a corner, then the triangles.
 */
export function unpack(packed: ArrayBuffer): ArrayBuffer {
  const src = new Uint8Array(packed), size = new DataView(packed).getUint32(0, true)
  const models = JSON.parse(new TextDecoder().decode(src.subarray(4, 4 + size))) as Model[]
  const head = 4 + size + (-size & 3)
  const out = new ArrayBuffer(head + models.reduce((n, m) => n + m.verts * 16 + Math.ceil((m.tris * 6) / 4) * 4, 0)), o = new Uint8Array(out)
  // The list again, padded so that the numbers after it start on a multiple of four.
  o.set(src.subarray(0, 4 + size)); o.fill(32, 4 + size, head); new DataView(out).setUint32(0, head - 4, true)
  let at = 4 + size, to = head
  const wide = (n: number, put: (k: number, x: number) => void) => { let x = 0; for (let k = 0; k < n; k++) { const z = src[at + k] | (src[at + n + k] << 8); x += (z >> 1) ^ -(z & 1); put(k, x) } at += n * 2 }
  const small = (n: number, first: number) => { let x = 0; for (let k = 0; k < n; k++) { x = (x + src[at + k]) & 255; o[first + k * 16] = x } at += n }
  for (const m of models) {
    const n = m.verts, v = new Int16Array(out, to, n * 8), i = new Uint16Array(out, to + n * 16, m.tris * 3)
    for (const c of [0, 1, 2]) wide(n, (k, x) => { v[k * 8 + c] = Math.max(-32767, Math.min(32767, x * 16)) })
    small(n, to + 6)
    for (let k = 0; k < n; k++) v[k * 8 + 3] = o[to + 6 + k * 16] * 128
    for (const c of [8, 9, 10, 12, 13, 14, 15]) small(n, to + c)
    wide(m.tris * 3, (k, x) => { i[k] = x })
    to += n * 16 + Math.ceil((m.tris * 6) / 4) * 4
  }
  return out
}
