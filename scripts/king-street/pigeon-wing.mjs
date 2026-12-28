// The pigeon's open right wing, laid feather by feather: ten primaries on the hand, ten secondaries on the arm, and the coverts
// over their roots. The left wing is its mirror image. Axes and units as in pigeon.mjs.
import { mix, clamp, ss } from './sdf.mjs'

/** Leading and trailing edge of the wing, x at distance y from the middle of the back. */
const lead = (y) => (y < 14 ? mix(4.6, 8.2, ss(3, 14, y)) : 8.2 - 11 * ((y - 14) / 19) ** 1.9),
  trail = (y) => (y < 15 ? mix(-9.6, -8.6, ss(4, 15, y)) : mix(-8.6, -5.2, ((y - 15) / 18) ** 1.2))
/** Height of the wing's upper side: tucked into the back at the root, arched from front to rear, drooping to the tip. */
const top = (x, y) => {
  const v = clamp((lead(y) - x) / (lead(y) - trail(y)))
  return 14.4 + 0.5 * ss(2.4, 6.5, y) + 0.9 * Math.sin(Math.PI * clamp(0.08 + v * 0.95)) - 0.4 * v - 0.018 * Math.max(0, y - 16) ** 1.4
}
// Where the primaries end, from the outermost in.
const TIPS = [
  [-1.4, 33],
  [-3.4, 32.7],
  [-5.2, 31.2],
  [-6.5, 29],
  [-7.4, 26.6],
  [-8, 24.2],
  [-8.5, 21.9],
  [-8.8, 19.7],
  [-9, 17.6],
  [-9.1, 15.7],
]

/** { P, N, T, V }: points, normals, triangles, and for each point its bones, shade and what the paint needs to know. */
export function openWing() {
  const P = [],
    N = [],
    T = [],
    V = []
  const point = (x, y, up, tilt, on, ao, at) => {
    const e = 0.2,
      nx = -(top(x + e, y) - top(x - e, y)) / (2 * e) + tilt[0],
      ny = -(top(x, y + e) - top(x, y - e)) / (2 * e) + tilt[1],
      l = Math.hypot(nx, ny, 1),
      down = at.part === 'under' ? -1 : 1
    P.push([x, y, top(x, y) + up])
    N.push([(nx / l) * down, (ny / l) * down, down / l])
    V.push({
      w: [
        ['hand', on],
        ['wing', 1 - on],
      ],
      ao,
      tag: 'wing',
      at,
    })
    return P.length - 1
  }
  /**
   * One feather. rows: [how far along 0..1, how wide 0..1], the last a point. `on` is how much it follows the hand, the same all along,
   * so that the feathers fan and close as the hand turns. Its front edge lies over the feather outside it.
   */
  const feather = (part, i, [ax, ay], [bx, by], { width, rows, up, on, bend = 0, shaft = false }) => {
    const l = Math.hypot(bx - ax, by - ay),
      side = [(by - ay) / l, -(bx - ax) / l]
    let last = null
    for (const [s, w] of rows) {
      const row = (w ? (shaft ? [1, 0, -1] : [1, -1]) : [0]).map((e) => {
        const off = (e * width * w) / 2 + bend * (s * (1 - s)) * 4
        return point(
          mix(ax, bx, s) + side[0] * off,
          mix(ay, by, s) + side[1] * off,
          mix(up[0], up[1], s) + e * 0.12,
          side.map((v) => v * e * 0.22),
          on,
          e < 0 ? 0.6 : 1,
          { part, i, s, e, mid: [mix(ax, bx, 0.7), mix(ay, by, 0.7), 14.8] },
        )
      })
      if (last)
        for (let j = 0; j < last.length - 1; j++)
          T.push(
            ...(row[1]
              ? [
                  [last[j], last[j + 1], row[j]],
                  [last[j + 1], row[j + 1], row[j]],
                ]
              : [[last[j], last[j + 1], row[0]]]),
          )
      last = row
    }
  }
  /** A sheet of points, across(i, j) -> the arguments of point(). */
  const sheet = (n, m, across) => {
    const at = P.length
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) point(...across(i, j))
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        const a = at + i * m + j
        T.push([a, a + 1, a + m], [a + 1, a + m + 1, a + m])
      }
  }
  const hand = (y) => ss(11.5, 16.5, y)

  TIPS.forEach((tip, i) => {
    const t = i / 9
    feather('primary', i, [mix(6, 2.2, t), mix(21.8, 14.6, t)], tip, {
      width: mix(2, 2.5, t),
      rows: [
        [0, 0.8],
        [0.35, 1],
        [0.62, 1],
        [0.84, 0.8],
        [0.95, 0.42],
        [1, 0],
      ],
      up: [-0.35, -0.15],
      on: mix(1, 0.62, ss(0.5, 1, t)),
      bend: mix(0.9, 0.2, t),
      shaft: true,
    })
  })
  for (let i = 0; i < 10; i++) {
    const y = 14 - i * 1.18
    feather('secondary', i, [lead(y) - 6.6, y], [trail(y) + 0.25 * (i % 2), y - 0.2], {
      width: 1.75,
      rows: [
        [0, 1],
        [0.36, 1],
        [0.42, 1],
        [0.64, 1],
        [0.7, 1],
        [0.83, 1],
        [0.87, 0.95],
        [0.96, 0.6],
        [1, 0],
      ],
      up: [-0.1, 0],
      on: 0.12 * ss(2, 0, i), // they stay on the arm, and the primaries slide in under them
    })
  }
  for (let i = 0; i < 7; i++) {
    const y = 22.3 - i * 1.15
    feather('hand covert', i, [lead(y) - 0.75, y - 0.6], [lead(y) - mix(5, 7.6, i / 6), y + mix(3.4, 0.4, i / 6)], {
      width: 1.8,
      rows: [
        [0, 1],
        [0.8, 0.95],
        [1, 0],
      ],
      up: [0.12, 0.28],
      on: hand(y),
    })
  }
  // three rows of coverts on the arm, each lying over the roots of the row behind; the rows are staggered
  for (const [part, from, to, up, width] of [
    ['greater', 4.6, 9, 0.12, 1.8],
    ['median', 2.9, 6.4, 0.28, 1.9],
    ['lesser', 1, 4, 0.44, 1.9],
  ])
    for (let i = 0; i < 9; i++) {
      const y = (part === 'median' ? 13.7 : 14.4) - i * 1.36
      feather(part, i, [lead(y) - from, y], [lead(y) - to, y - 0.1], {
        width,
        rows: [
          [0, 1],
          [0.42, 1],
          [0.5, 1],
          [0.72, 1],
          [0.8, 0.95],
          [1, 0],
        ],
        up: [up, up + 0.16],
        on: hand(y),
      })
    }
  const Y = [2.4, 4, 6, 8, 10, 12, 13.6, 15.2, 17, 19, 21, 23]
  sheet(Y.length, 3, (i, j) => {
    const y = Y[i],
      deep = y < 14 ? 2 : mix(2, 1.1, (y - 14) / 9)
    return [lead(y) - deep * [0, 0.3, 1][j], y, j ? 0.62 : 0.05, [j ? 0 : 1, 0], hand(y), 1, { part: 'front', i, s: j, e: 0, mid: [lead(y) - 1, y, 14.8] }]
  })
  // the pale underside, seen for a moment at the top of a stroke: one piece on the arm and one on the hand, so none is dragged across the joint
  for (const [from, to, deep, on] of [
    [3, 13, 0.72, 0],
    [18.5, 28, 0.5, 1],
  ])
    sheet(4, 3, (i, j) => {
      const y = mix(from, to, i / 3),
        x = mix(lead(y) - 0.8, mix(lead(y), trail(y), deep), j / 2)
      return [x, y, -0.7, [0, 0], on, 0.8, { part: 'under', i, s: j, e: 0, mid: [x, y, 14.8] }]
    })
  return { P, N, T, V }
}
