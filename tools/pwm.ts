// F03: same Dial application on the browser adapter and two native engines.
// Keep all times relative to reset; no shifting individual edges into phase.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { timer1Config } from 'avr8js'
import { Uno } from '../packages/board-uno'
import { parseHex } from '../packages/board-uno/hex'
import { Lab } from '../packages/runtime'
import { example } from '../packages/topology/examples'

const hex = readFileSync('fixtures/firmware/Dial.hex', 'utf8')
const { bytes, size } = parseHex(hex)
const sha256 = createHash('sha256').update(bytes.subarray(0, size)).digest('hex')
const end = 400000 // 25 ms: one ADC conversion, one analogWrite, before the second loop
type Event = [number, number]
type Trial = {
  engine: 'CircuitBench' | 'simavr' | 'SimulAVR'
  adc: number
  tccr1a: number
  tccr1b: number
  ocr1a: number
  d9: Event[]
  uart?: Event[]
}

function native(engine: 'simavr' | 'SimulAVR', mv: number): Trial {
  const name = engine.toLowerCase()
  const output = execFileSync(`build/pwm-${name}`, ['fixtures/firmware/Dial.elf', String(mv)], {
    encoding: 'utf8',
    timeout: 5000,
  })
  const flash = readFileSync(`build/dial-${name}.flash`)
  const expected = engine === 'simavr' ? bytes.subarray(0, size) : bytes
  assert.ok(flash.equals(expected), `${engine}: ELF differs from HEX`)
  const events = (signal: string): Event[] =>
    Array.from(output.matchAll(new RegExp(`^(\\d+) ${signal} (\\d+)$`, 'gm')), (m) => [+m[1], +m[2]])
  const regs = /^REG (\d+) (\d+) (\d+) (\d+)$/m.exec(output)
  assert.ok(regs)
  return {
    engine,
    tccr1a: +regs[1],
    tccr1b: +regs[2],
    ocr1a: +regs[3],
    adc: +regs[4],
    d9: events('D9'),
    uart: engine === 'simavr' ? events('UART') : undefined,
  }
}

function bench(mv: number): Trial {
  const c = example('pwm')
  // The wiper has a 1 Ω end stop. Use wires for exact rail voltages.
  if (mv === 0 || mv === 5000) {
    c.parts = c.parts.filter((p) => p.kind !== 'pot')
    c.wires = c.wires.slice(0, 2)
    c.wires.push({ id: 'W3', pins: ['A0', mv ? '5V' : 'GND2'], colour: '#42c7fd' })
  } else c.parts.find((p) => p.kind === 'pot')!.setting = mv / 50
  const lab = new Lab(c, hex)
  lab.advance(end)
  assert.ok(lab.cpu instanceof Uno)
  const { data } = lab.cpu.cpu
  const { TCCRA, TCCRB, OCRA } = timer1Config
  const { adc, trace, serial } = lab.frame()
  assert.equal(adc.length, 1)
  assert.ok(adc[0].voltage !== null && Math.abs(adc[0].voltage - mv / 1000) < 1e-12)
  const d9: Event[] = []
  for (const { cycle, bits, values } of trace) {
    if (cycle === 0 || cycle > end) continue
    assert.ok(typeof bits.D9 === 'number')
    assert.equal(values.LED1! > 0, bits.D9 === 1)
    if (bits.D9 !== d9.at(-1)?.[1]) d9.push([cycle, bits.D9])
  }
  return {
    engine: 'CircuitBench',
    tccr1a: data[TCCRA],
    tccr1b: data[TCCRB],
    ocr1a: data[OCRA] | (data[OCRA + 1] << 8),
    adc: adc[0].code,
    d9,
    uart: serial.map(({ cycle, byte }) => [cycle, byte]),
  }
}

const period = 2 * 255 * 64
const phases: number[] = [],
  periodErrors: number[] = [],
  highErrors: number[] = []
function check(trial: Trial, mv: number) {
  const { engine, adc, tccr1a, tccr1b, ocr1a, d9, uart } = trial
  const scale = engine === 'simavr' ? 1023 : 1024
  const max = engine === 'SimulAVR' ? 1024 : 1023
  assert.equal(adc, Math.min(max, Math.floor((mv * scale) / 5000)))
  if (uart) assert.equal(String.fromCharCode(...uart.map((e) => e[1])), `${adc}\r\n`)
  const duty = adc >> 2
  const dc = duty === 0 || duty === 255
  assert.equal(tccr1b, 3)
  assert.equal(tccr1a, dc ? 1 : 129)
  assert.equal(ocr1a, dc ? 0 : duty)
  if (dc) {
    assert.deepEqual(
      d9.map((e) => e[1]),
      duty ? [0, 1] : [0],
    )
    return
  }
  // simavr lacks Timer1 mode 1. At exactly Vref SimulAVR reports ADC
  // code 1024, so Dial asks for 256 rather than taking the full-on path.
  if (engine === 'simavr' || adc === 1024) {
    assert.deepEqual(
      d9.map((e) => e[1]),
      [0],
    )
    return
  }
  assert.ok(d9.length >= 23 && d9[1][0] < 2 * period)
  const tolerance = engine === 'SimulAVR' ? 0 : 4 // observations at CPU instruction boundaries
  for (let i = 0; i < d9.length; i++) {
    const [cycle, high] = d9[i]
    assert.equal(high, i % 2)
    if (i < 2) continue
    if (!high) {
      const err = cycle - d9[i - 1][0] - 2 * duty * 64
      assert.ok(Math.abs(err) <= tolerance, `high ${engine} ${mv} mV: ${err} ticks`)
      if (engine === 'CircuitBench') highErrors.push(err)
    }
    if (i > 2 && high) {
      const err = cycle - d9[i - 2][0] - period
      assert.ok(Math.abs(err) <= tolerance, `period ${engine} ${mv} mV: ${err} ticks`)
      if (engine === 'CircuitBench') periodErrors.push(err)
    }
  }
}

const records = []
for (const mv of [0, 30, 1262, 2500, 2513, 3764, 4970, 4999, 5000]) {
  const lab = bench(mv),
    ref = native('SimulAVR', mv),
    sim = native('simavr', mv)
  for (const trial of [lab, ref, sim]) {
    check(trial, mv)
    records.push(JSON.stringify({ mv, ...trial }))
  }
  if (mv < 5000) {
    assert.equal(lab.adc, ref.adc)
    assert.deepEqual(
      lab.d9.map((e) => e[1]),
      ref.d9.map((e) => e[1]),
    )
    if (lab.ocr1a) {
      for (let i = 1; i < lab.d9.length; i++) {
        const delta = lab.d9[i][0] - ref.d9[i][0]
        assert.ok(Math.abs(delta) <= 64 + 4, 'phase exceeded one prescaler interval plus observation')
        phases.push(delta)
      }
    }
  } else assert.equal(lab.adc, sim.adc)
  console.log(
    mv,
    'mV, ADC / D9 observations (bench, SimulAVR, simavr):',
    ...[lab, ref, sim].map((t) => `${t.adc}/${t.d9.length}`),
  )
}
writeFileSync('evidence/pwm.jsonl', records.join('\n') + '\n')
console.log('Dial flash', size, 'bytes', sha256)
for (const [name, values] of Object.entries({ periodErrors, highErrors, phases }))
  console.log(name, values.length, 'range', Math.min(...values), Math.max(...values), 'ticks')
