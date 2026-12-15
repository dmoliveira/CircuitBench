import { readFileSync as read, writeFileSync as write } from 'node:fs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { Lab } from '../packages/runtime'
import { parseHex } from '../packages/board-uno/hex'
import { example } from '../packages/topology/examples'

for (const name of ['toggle', 'ButtonLamp']) {
  const toggle = name === 'toggle'
  const hex = read(`fixtures/firmware/${name}.hex`, 'utf8')
  const ref = read(`evidence/${toggle ? 'toggle' : 'simavr'}.log`, 'utf8')
  const native = read(`build/${name}.flash`)
  const { size, bytes } = parseHex(hex)
  assert.equal(native.length, size)
  assert(native.equals(bytes.subarray(0, size)))
  const lab = new Lab(example('button'), hex)
  const stimuli: number[][] = []
  if (!toggle) {
    lab.advance(400000)
    const origin = lab.serial.filter((b) => b.byte === 10)[1].cycle
    for (const [ms, val] of [
      [100, 1],
      [300, 0],
    ]) {
      const target = origin + ms * 16000
      lab.advance(target)
      stimuli.push([target, lab.cpu.cycles])
      lab.set('SW1', val)
    }
  }
  lab.advance(toggle ? 40 : 5600000)
  const signals = ['D8', ...(toggle ? [] : ['D2'])]
  const transitions = signals.map((pin) => {
    const native = [...ref.matchAll(new RegExp(`^(\\d+) ${pin} (\\d)`, 'gm'))].map((m) => [+m[1], +m[2]])
    const observed = lab.trace
      .filter((s, i, a) => typeof s.bits[pin] === 'number' && s.bits[pin] !== a[i - 1]?.bits[pin])
      .map((s) => [s.cycle, Number(s.bits[pin])])
    assert.deepEqual(
      native.map((e) => e[1]),
      observed.map((e) => e[1]),
    )
    // simavr invokes its hook during OUT; the lab samples after the one-cycle instruction.
    if (toggle)
      assert.deepEqual(
        native.map(([t]) => t + 1),
        observed.map(([t]) => t),
      )
    return { pin, native, observed }
  })
  const uart = [...ref.matchAll(/^(\d+) UART (\d+)/gm)].map((m) => [+m[1], +m[2]])
  const text = String.fromCharCode(...lab.serial.map((u) => u.byte))
  assert.equal(text, String.fromCharCode(...uart.map((u) => u[1])))
  if (!toggle) assert.equal(text, 'READY\r\nUP\r\nDOWN\r\nUP\r\n')
  write(
    `evidence/${name}.json`,
    JSON.stringify(
      {
        sha256: createHash('sha256').update(native).digest('hex'),
        clock: 16e6,
        stimuli,
        transitions,
        text,
        uart: lab.serial,
      },
      null,
      2,
    ) + '\n',
  )
  console.log(name, 'identical flash, GPIO sequence and UART bytes', JSON.stringify(transitions))
}
