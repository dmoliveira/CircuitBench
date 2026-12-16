// Compare the nine browser exports from tools/mixer.mjs against a separate
// hand-wired DC circuit. Inputs are the requested contact positions, not
// the ADC, serial messages or pin voltages reported by the simulator.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const channels = [
  ['DS1', 'D2', 'D8', 'R1', 'e21', 'RGB1', 2],
  ['DS1B', 'D3', 'D9', 'R2', 'e23', 'RGB1G', 2.9],
  ['S1', 'D4', 'D10', 'R3', 'e24', 'RGB1B', 3.1],
]
const errors = { V: [], A: [] }
for (const key of [0, 1, 2, 3, 4, 5, 6, 7, 'open']) {
  const open = key === 'open'
  const mask = open ? 7 : key
  const deck = ['Lab 17: three pull-ups and a shared LED return', 'Vcc plus 0 5']
  const probes = []
  for (const [j, [, input, output, resistor, anode, , knee]] of channels.entries()) {
    const on = mask & (1 << j)
    deck.push(`Rp${j} plus ${input} 30k`)
    if (on) deck.push(`Rs${j} ${input} 0 0.1`)
    deck.push(
      `V${j} src${j} 0 ${on ? 5 : 0}`,
      `Rd${j} src${j} ${output} 25`,
      `${resistor} ${output} ${anode} 1k`,
    )
    // A disconnected common has no unique DC potential. Leave the three
    // loads open rather than giving the simulator a fictitious leakage path.
    if (!open) deck.push(`B${j} ${anode} 0 i=max(0,(v(${anode})-${knee})/10)`)
    probes.push(`print v(${input}) v(${output}) v(${anode}) @rp${j}[i] @rd${j}[i]`)
  }
  const input = [...deck, '.control', 'set numdgt=14', 'op', ...probes, 'quit', '.endc', '.end', '']
  const out = execFileSync('ngspice', ['-n', '-b'], {
    input: input.join('\n'),
    encoding: 'utf8',
    timeout: 4000,
  })
  const ref = Object.fromEntries(
    [...out.matchAll(/^(v\(\w+\)|@\w+\[i\])\s*=\s*(\S+)/gim)].map((m) => [m[1].toLowerCase(), +m[2]]),
  )
  const trace = JSON.parse(readFileSync(`build/mixer/rgb-${key}.json`, 'utf8'))
  const { values } = trace.signals.at(-1)
  function check(id, unit, reference) {
    assert.equal(trace.units[id], unit)
    assert.ok(Number.isFinite(values[id]) && Number.isFinite(reference), `${key}: missing ${id}`)
    const error = Math.abs(values[id] - reference)
    assert.ok(error < (unit === 'V' ? 1e-9 : 1e-12), `${key}: ${id} differs by ${error} ${unit}`)
    errors[unit].push(error)
  }
  assert.equal(values.e22, open ? null : 0)
  for (const [j, [contact, input, output, resistor, anode, die]] of channels.entries()) {
    for (const pin of [input, output, anode]) check(pin, 'V', ref[`v(${pin.toLowerCase()})`])
    const pull = ref[`@rp${j}[i]`]
    const load = ref[`@rd${j}[i]`]
    check(contact, 'A', pull)
    check(`I:${input}`, 'A', -pull)
    check(`I:${output}`, 'A', -load)
    check(resistor, 'A', load)
    check(die, 'A', load)
  }
}
for (const [unit, diffs] of Object.entries(errors))
  console.log(diffs.length, 'readings · maximum absolute difference', Math.max(...diffs), unit)
