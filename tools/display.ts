// Static CB-7 cross-check. The independent circuit is written directly in
// segment order, with a behavioural current source for each forward law.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'
import { displayReading } from '../packages/electrical/display'

const hex = readFileSync('fixtures/firmware/HexDial.hex', 'utf8')
const pins = ['D3', 'D2', 'A2', 'A1', 'A0', 'D4', 'D5', 'A3']
const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'DP']
const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111, 119, 124, 57, 94, 121, 113]
let maxV = 0,
  maxI = 0,
  count = 0
function compare(n: number, point: boolean, anode: boolean, g: number | null = 1000, reverse = false) {
  const c = example('hexDial'),
    wiper = Math.round(((n + 0.5) * 100) / 16)
  c.parts.find((p) => p.id === 'RV1')!.setting = wiper
  c.parts.find((p) => p.id === 'S1')!.setting = Number(point)
  if (anode) c.wires.find((w) => w.id === 'W9')!.pins[0] = 'i2'
  const ca = anode !== reverse
  if (ca) c.parts[0].kind = 'digitCA'
  if (g == null) c.wires = c.wires.filter((w) => w.id !== 'W7')
  else c.parts.find((p) => p.id === 'R7')!.value = g
  const lab = new Lab(c, hex)
  lab.advance(64000)
  const serial = String.fromCharCode(...lab.serial.map((e) => e.byte)).trim()
  const mask = masks[n] + (point ? 128 : 0)
  assert.equal(
    serial,
    `${anode ? 'CA' : 'CC'} ${n.toString(16).toUpperCase()}${point ? '.' : ''} mask ${mask.toString(16).toUpperCase().padStart(2, '0')}`,
  )
  const deck = ['CB-7 display', `Vcom common 0 ${anode ? 5 : 0}`]
  const commands = ['.control', 'set numdgt=14', 'op']
  for (let i = 0; i < 8; i++) {
    const high = !!(mask & (1 << i)) !== anode
    deck.push(`Vs${i} s${i} 0 ${high ? 5 : 0}`, `Rd${i} s${i} g${i} 25`)
    commands.push(`print v(g${i})`, `print @rd${i}[i]`)
    if (i === 6 && g === null) continue
    const pair = ca ? `common p${i}` : `p${i} common`
    deck.push(
      `R${i} g${i} p${i} ${i === 6 ? g : 1000}`,
      `B${i} ${pair} i=max(0,(v(${pair.replace(' ', ',')})-2)/10)`,
    )
  }
  const input = [...deck, ...commands, 'quit', '.endc', '.end', ''].join('\n')
  const output = execFileSync('ngspice', ['-n', '-b'], { input, encoding: 'utf8', timeout: 4000 })
  const results = [...output.matchAll(/^(?:v\(g\d\)|@rd\d\[i\])\s*=\s*(\S+)/gim)].map((m) =>
    Number(m[1]),
  )
  assert.equal(results.length, 16)
  const volts = pins.map((pin) => lab.reading.volts[pin]!)
  const amps = names.map((ch) => lab.reading.amps['DIS1' + ch])
  const spiceV = pins.map((_, i) => results[2 * i])
  const spiceI = pins.map((_, i) => results[2 * i + 1] * (ca ? -1 : 1))
  for (let i = 0; i < 8; i++) {
    maxV = Math.max(maxV, Math.abs(volts[i] - spiceV[i]))
    maxI = Math.max(maxI, Math.abs(amps[i] - spiceI[i]))
  }
  count++
  const measured = displayReading(c.parts[0], lab.reading).name
  assert.equal(measured, reverse ? 'Dark' : g == null ? '0' : serial.split(' ')[1])
  assert.ok(volts.every(Number.isFinite))
  console.log(
    JSON.stringify({
      wiper,
      point,
      ca,
      common: anode ? 5 : 0,
      W7: g !== null,
      R7: g ?? 1000,
      serial,
      measured,
      volts,
      amps,
      spiceV,
      spiceI,
    }),
  )
}
for (const ca of [false, true]) {
  for (let n = 0; n < 16; n++) for (const dot of [false, true]) compare(n, dot, ca)
  compare(8, false, ca, null)
  compare(8, false, ca, 2200)
  compare(8, false, ca, 1000, true)
}
console.error({ count, maxV, maxI })
assert.ok(maxV < 1e-9 && maxI < 1e-12)
