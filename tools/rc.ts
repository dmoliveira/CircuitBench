import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'
import { commitCapacitors, solve, type Inputs } from '../packages/electrical'
const c = example('rc'),
  t = compile(c)
for (const n of [50, 100, 200, 400]) {
  const h: Inputs = {}
  for (let i = 1; i <= n * 5; i++) {
    const r = solve(c, t, {}, {}, h, 0.001 / n)
    commitCapacitors(c, r, h)
    console.log(n, i, h.C1)
  }
}
