import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { dividerPair, dividerPath, dividerReading, loadPart } from '../packages/lessons/divider'
import { Lab } from '../packages/runtime'
import { compile } from '../packages/topology'
import { example } from '../packages/topology/examples'

const sketch = readFileSync('fixtures/firmware/ReadA0.hex', 'utf8')

test('a moved return and reversed leads still allow a six-pitch load on free clips', () => {
  const bare = example('divider')
  bare.parts[0].pins.reverse()
  bare.parts[1].pins = ['i20', 'i14']
  const t = compile(bare)
  const load = loadPart(bare, t)!
  expect(load.pins).not.toContain('i14')
  expect(load.pins).not.toContain('i20')
  expect(load.pins.map(t.net)).toEqual(['A0', 'GND'].map(t.net))
  const lab = new Lab(bare, sketch)
  lab.advance(16000)
  const before = { c: bare, t, f: lab.frame(true) }
  expect(before.f.reading.amps.R1).toBeLessThan(0)
  const loaded = { ...bare, parts: [...bare.parts, { ...load, pins: [...load.pins].reverse() }] }
  lab.edit(loaded)
  const read = () => dividerReading({ c: loaded, t: compile(loaded), f: lab.frame(true) })!
  const pair = dividerPair(read(), before)!
  expect(pair.bare.top).toBeCloseTo(250e-6, 12)
  expect(pair.loaded.top).toBeCloseTo(pair.loaded.bottom + pair.loaded.load!, 12)
  expect(pair.loaded.load).toBeGreaterThan(0)
  expect(pair.loaded.tick).toEqual(pair.bare.tick)
  const changed = { ...loaded, parts: loaded.parts.map((p) => ({ ...p, value: 2 * p.value })) }
  lab.edit(changed)
  const sameVolts = dividerReading({ c: changed, t: compile(changed), f: lab.frame(true) })!
  expect(sameVolts.volts).toBeCloseTo(pair.loaded.volts, 12)
  expect(dividerPair(sameVolts, before)).toBeUndefined()
})

test('no substitute reading for an extra current path, driven midpoint or unavailable worker', () => {
  const c = example('loaded')
  const t = compile(c)
  const lab = new Lab(c, sketch)
  lab.advance(16000)
  const f = lab.frame(true)
  for (const drive of [1, 0, 'pull'] as const)
    expect(dividerReading({ c, t, f: { ...f, drive: { A0: drive } } })).toBeUndefined()
  expect(dividerReading({ c, t, f: { ...f, error: 'stopped' } })).toBeUndefined()
  const shunt = { ...c, wires: [...c.wires, { id: 'W4', colour: '#0088ff', pins: ['h14', 'h20'] }] }
  expect(dividerPath(shunt, compile(shunt))).toBeUndefined()
  c.parts[2].pins = ['h8', 'h14']
  expect(dividerPath(c, compile(c))).toBeUndefined()
})
