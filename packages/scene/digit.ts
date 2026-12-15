import type { Offset } from '../topology'

// Local front-face coordinates in mm, with +y down. The SVG fallback and
// Three.js lens use the same mitred tips and lean.
function bar(x: number, y: number, vertical = false) {
  const tip = vertical ? 2.48 : 2.85
  return [
    [-tip, 0],
    [-tip + 0.62, -0.55],
    [tip - 0.62, -0.55],
    [tip, 0],
    [tip - 0.62, 0.55],
    [-tip + 0.62, 0.55],
  ].map(([u, v]): Offset => {
    const py = y + (vertical ? u : v)
    return [x + (vertical ? v : u) - py * 0.075 - 0.35, py]
  })
}
const point = Array.from({ length: 20 }, (_, i): Offset => {
  const a = (i * Math.PI) / 10
  return [4.34 + 0.72 * Math.cos(a), 5.52 + 0.72 * Math.sin(a)]
})
export const lens = [
  bar(0, -5.45),
  bar(3.05, -2.73, true),
  bar(3.05, 2.73, true),
  bar(0, 5.45),
  bar(-3.05, 2.73, true),
  bar(-3.05, -2.73, true),
  bar(0, 0),
  point,
]
