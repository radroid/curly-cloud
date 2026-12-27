import { unpack } from './stage3'

// The kinds of pigeon in the flock. One mesh and one skeleton serve them all; scripts/king-street/pigeon.mjs paints and shapes each kind.
/** How big each kind is beside the blue-bar. */
export const SIZE = { bar: 1, check: 1.06, spread: 0.92, red: 1.04, pied: 1 }
/** Which bird is which, in the order of the flock's homes: mostly the two common kinds, and no two alike side by side. */
export const FLOCK = ['check', 'red', 'bar', 'pied', 'bar', 'spread', 'check']

/** Upload every kind: { bar: { M, W }, ... }, M the whole bird and W the same with wings seen from both sides. `d` is the baked pigeon. */
export function dress(S, d) {
  const { body, fold } = d.groups,
    groups = { ...d.groups, sit: [body[0], body[1] + fold[1]] },
    mesh = unpack(d.b64)
  return Object.fromEntries(
    Object.keys(SIZE).map((kind) => {
      const M = S.model({ ...d, groups }, d.coats[kind] ? coat(mesh, d.nv, unpack(d.coats[kind])) : mesh)
      return [kind, { M, W: { ...M, two: true } }]
    }),
  )
}

/** The mesh in another coat: its own colours, and its points moved in steps of 64. */
function coat(mesh, nv, c) {
  const a = mesh.slice(),
    at = new DataView(a.buffer),
    by = new Int8Array(c.buffer, nv * 3)
  for (let i = 0; i < nv; i++)
    for (let j = 0, o = i * 28; j < 3; j++) {
      a[o + 12 + j] = c[j * nv + i]
      at.setInt16(o + j * 2, at.getInt16(o + j * 2, true) + by[j * nv + i] * 64, true)
    }
  return a
}
