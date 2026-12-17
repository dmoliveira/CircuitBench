import type { Driver, Reading } from '../electrical'
import { ticksPerSecond } from '../runtime/clock'
import { TeachingADC } from './adc'
import { c3Ledc, TeachingLEDC } from './ledc'
import { beginPattern, c3Print, parsePrint, printByte } from './print'
import { c3Spi, spiBegin, spiCall, SpiSequence, TeachingSPI } from './spi'
import { blocks, TeachingError } from './syntax'

export { TeachingError }

const statementTicks = 160
const ticksPerMs = ticksPerSecond / 1000

export const lessonSource = `// ESP32-C3 teaching model · 3.3 V
void setup() {
  pinMode(5, INPUT_PULLUP);
  pinMode(4, OUTPUT);
  Serial.println("READY");
}

void loop() {
  digitalWrite(4, !digitalRead(5));
  delay(1);
}`

export const dialSource = `// ESP32-C3 teaching model · GPIO0 · 12-bit raw code
// The dial spans 3.3 V. The ADC reaches its top code near 2.5 V.
void setup() {
  pinMode(0, INPUT);
}

void loop() {
  Serial.println(analogRead(0));
  delay(10);
}`

export function ledcSource(duty: number, hz = 1000, bits = 8) {
  return `// ESP32-C3 teaching model · IO4 · ${hz} Hz, ${bits} bits
void setup() {
  ledcAttach(4, ${hz}, ${bits});
  ledcWrite(4, ${duty});
}

void loop() {
  delay(10);
}`
}

export const pwmSource = ledcSource(128)
export const dutyPresets = [0, 64, 128, 192, 254, 255].map((code) => ({
  code,
  source: ledcSource(code),
}))

export const printSource = `// ESP32-C3 teaching events · compare two lines
void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.print("é");
  Serial.print("💡");
  Serial.println();
  Serial.println("é💡");
  delay(10);
}`

export const spiSource = `#include <SPI.h>

void setup() {
  Serial.begin(115200);
  pinMode(7, OUTPUT);
  digitalWrite(7, HIGH);
  SPI.begin(4, 5, 6, 7);
}

void loop() {
  SPI.beginTransaction(SPISettings(100000, MSBFIRST, SPI_MODE0));
  digitalWrite(7, LOW);
  Serial.write(SPI.transfer(0xA6));
  Serial.write(SPI.transfer(0x3D));
  Serial.write(SPI.transfer(0x00));
  digitalWrite(7, HIGH);
  SPI.endTransaction();
  delay(10);
}`

export const teachingStarters: Record<string, string> = {
  button: lessonSource,
  pot: dialSource,
  pwm: pwmSource,
  print: printSource,
  shift: spiSource,
}

export const teachingPins = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 18, 19] as const
export const teachingPinRange = '0–10, 18 or 19'

const attachPattern = /^ledcAttach\s*\(\s*4\s*,\s*(0|[1-9]\d*)\s*,\s*(0|[1-9]\d*)\s*\)$/
const dutyPattern = /^ledcWrite\s*\(\s*4\s*,\s*(0|[1-9]\d*)\s*\)$/
// The execution lock follows the applied statements, never comments, print
// strings, the selected lesson or the editable draft.
export function teachingModels(image: string) {
  const setup = image.includes('ledcAttach') || image.includes('begin') ? blocks(image)[0] : []
  return {
    ...(setup.some(({ raw }) => attachPattern.test(raw)) && { ledc: c3Ledc.model }),
    ...(setup.some(({ raw }) => beginPattern.test(raw)) && { print: c3Print.model }),
    ...(setup.some(({ raw }) => spiBegin.test(raw)) && { spi: c3Spi.model }),
  }
}

// Deliberately small, non-evaluating instruction grammar. No arbitrary JS/C++.
export class TeachingC3 {
  adc = new TeachingADC()
  ledc?: TeachingLEDC
  spi?: TeachingSPI
  printModel?: typeof c3Print.model
  cycles = 0
  pc = 0
  baud = 0
  dirty = true
  wake = 0
  samples: Record<string, number> = {}
  pads: Record<string, Driver> = {}
  ops: (() => void)[] = []
  loop = 0
  constructor(source: string, serial: (cycle: number, byte: number) => void) {
    if (source.length > 4096)
      throw new TeachingError(
        source.slice(0, 4096).split(/\r\n?|\n/).length,
        'Shorten the teaching sketch to 4096 characters.',
      )
    for (const n of teachingPins) this.pads['IO' + n] = 'Z'
    const emit = (bytes: Uint8Array, units = bytes.length) => {
      for (const b of bytes) serial(this.cycles, b)
      this.wake = this.cycles + c3Print.waitTicksPerByte * units
    }
    let printed = false
    const outputs = new Set<string>()
    let ledcBits = 0
    const [setup, loop] = blocks(source)
    const spi =
      source.includes('SPI') && [setup, loop].some((block) => block.some(({ raw }) => spiCall.test(raw)))
        ? new SpiSequence()
        : undefined
    for (const block of [setup, loop]) {
      this.loop = this.ops.length
      const configured = new Set<string>()
      const needsOutput = new Map<string, number>()
      for (const { raw, line } of block) {
        const pin = (n: string) => {
          if (!Object.hasOwn(this.pads, 'IO' + n))
            throw new TeachingError(line, `No teaching GPIO ${n.slice(0, 12)}. Use ${teachingPinRange}.`)
          return 'IO' + n
        }
        const mode = raw.match(/^pinMode\s*\(\s*(\d+)\s*,\s*(INPUT_PULLUP|OUTPUT|INPUT)\s*\)$/)
        const write = raw.match(
          /^digitalWrite\s*\(\s*(\d+)\s*,\s*(HIGH|LOW|[01]|(!\s*)?digitalRead\s*\(\s*(\d+)\s*\))\s*\)$/,
        )
        const delay = raw.match(/^delay\s*\(\s*(\d{1,6})\s*\)$/)
        if (spi && spiCall.test(raw)) {
          const op = spi.parse(raw, line, block === setup, !!this.printModel)
          if (op.kind === 'begin')
            this.ops.push(() => {
              this.spi = new TeachingSPI(this.pads)
              this.dirty = true
            })
          else if (op.kind === 'settings')
            this.ops.push(() => {
              this.spi!.configure(op.settings)
              this.dirty = true
            })
          else if (op.kind === 'transfer') {
            const { byte, output } = op
            const reply = output ? (n: number) => emit(printByte(output, n)) : undefined
            this.ops.push(() => {
              this.wake = this.spi!.transfer(this.cycles, byte, reply)
              this.dirty = true
            })
          } else this.ops.push(() => {})
        } else if (raw.startsWith('ledc')) {
          if (spi) throw new TeachingError(line, 'SPI and LEDC both need IO4. Use one at a time.')
          const attach = raw.match(attachPattern)
          const write = raw.match(dutyPattern)
          if (attach) {
            if (ledcBits || block !== setup)
              throw new TeachingError(line, 'Call ledcAttach once in setup().')
            if (configured.has(c3Ledc.pin))
              throw new TeachingError(line, 'Remove pinMode(4, …). ledcAttach controls IO4.')
            const hz = Number(attach[1])
            ledcBits = Number(attach[2])
            if (!c3Ledc.frequencies.includes(hz))
              throw new TeachingError(line, `Use ${c3Ledc.frequencies.join(', ')} Hz for LEDC.`)
            if (ledcBits < c3Ledc.minBits || ledcBits > c3Ledc.maxBits)
              throw new TeachingError(line, `Use ${c3Ledc.minBits}–${c3Ledc.maxBits} bits for LEDC.`)
            this.ops.push(() => {
              this.ledc = new TeachingLEDC(this.cycles, hz, ledcBits)
              this.pads[c3Ledc.pin] = 0
              this.dirty = true
            })
          } else if (write) {
            if (!ledcBits) throw new TeachingError(line, 'Call ledcAttach(4, 1000, 8) in setup() first.')
            const duty = Number(write[1])
            if (duty >= 2 ** ledcBits)
              throw new TeachingError(line, `Use duty 0–${2 ** ledcBits - 1} for ${ledcBits}-bit LEDC.`)
            this.ops.push(() => this.ledc!.write(this.cycles, duty))
          } else
            throw new TeachingError(
              line,
              'Use ledcAttach(4, Hz, bits) or ledcWrite(4, duty) with whole decimal numbers on GPIO4.',
            )
        } else if (mode) {
          const p = pin(mode[1])
          spi?.pin(p, mode[2], line)
          if (ledcBits && p === c3Ledc.pin)
            throw new TeachingError(line, 'Remove pinMode(4, …). ledcAttach controls IO4.')
          configured.add(p)
          if (mode[2] === 'OUTPUT') outputs.add(p)
          else outputs.delete(p)
          this.ops.push(() => {
            this.pads[p] = mode[2] === 'OUTPUT' ? 0 : mode[2] === 'INPUT' ? 'Z' : 'pull'
            this.dirty = true
          })
        } else if (write) {
          const p = pin(write[1]),
            input = write[4] ? pin(write[4]) : null
          if (ledcBits && p === c3Ledc.pin)
            throw new TeachingError(line, 'Use ledcWrite(4, duty) while LEDC controls IO4.')
          if (!outputs.has(p))
            throw new TeachingError(line, `Set pinMode(${write[1]}, OUTPUT) before digitalWrite.`)
          spi?.write(p, write[2], line)
          if (!configured.has(p) && !needsOutput.has(p)) needsOutput.set(p, line)
          this.ops.push(() => {
            if (typeof this.pads[p] !== 'number')
              throw new TeachingError(line, `Set ${p} to OUTPUT on every pass through loop().`)
            const next = input
              ? Boolean(this.samples[input]) !== Boolean(write[3])
              : ['HIGH', '1'].includes(write[2])
            this.dirty = this.pads[p] !== Number(next)
            this.pads[p] = next ? 1 : 0
          })
        } else if (/^analogRead\s*\(\s*0\s*\)$/.test(raw))
          this.ops.push(() => this.adc.sampleAt(this.cycles + statementTicks))
        else if (delay)
          this.ops.push(() => {
            this.wake = this.cycles + Number(delay[1]) * ticksPerMs
          })
        else if (/\)\s*\n\s*\w/.test(raw))
          throw new TeachingError(line, 'Missing semicolon between statements.')
        else if (beginPattern.test(raw)) {
          if (block !== setup || this.printModel || printed)
            throw new TeachingError(line, 'Call Serial.begin(115200) once in setup() before printing.')
          this.printModel = c3Print.model
          this.ops.push(() => {})
        } else if (/^Serial\b/.test(raw)) {
          printed = true
          const print = parsePrint(raw, line, !!this.printModel)
          if (print.kind === 'bytes') this.ops.push(() => emit(print.bytes, print.units))
          else if (print.kind === 'adc') {
            const output = (s: string) => emit(print.encode(s))
            this.ops.push(() => this.adc.sampleAt(this.cycles + statementTicks, output))
          } else {
            const p = print.kind === 'pin' ? pin(print.pin) : null
            this.ops.push(() => {
              const n = p ? (this.samples[p] ?? 0) : Math.floor(this.cycles / ticksPerMs)
              emit(print.encode(String(n)))
            })
          }
        } else if (/^analogRead/.test(raw))
          throw new TeachingError(
            line,
            'Use analogRead(0) or Serial.println(analogRead(0)). Only GPIO0 raw codes are supported.',
          )
        else throw new TeachingError(line, `Outside C3 teaching subset: ${raw.slice(0, 64)}`)
      }
      spi?.finish()
      // In a straight-line loop a mode is either constant or set to the
      // same final value each time. Check the second entry before applying.
      if (block === loop)
        for (const [pin, line] of needsOutput)
          if (!outputs.has(pin))
            throw new TeachingError(line, `Set ${pin} to OUTPUT on every pass through loop().`)
    }
  }
  send() {
    throw Error('C3 teaching serial is output only')
  }
  sample(r: Reading) {
    this.adc.voltage = r.volts.IO0 ?? null
    for (const p in this.pads) if (typeof r.logic[p] === 'number') this.samples[p] = r.logic[p] as number
  }
  drivers() {
    this.dirty = false
    return { ...this.pads }
  }
  advance(until: number) {
    while (this.cycles < until && this.cycles < this.adc.boundary && !this.dirty) {
      if (this.wake > this.cycles) {
        const timer = this.ledc
        const spi = this.spi
        this.cycles = Math.min(until, this.wake, timer?.boundary ?? spi?.boundary ?? Infinity)
        // Even an edge exactly at the end of a step belongs to that step.
        // Settle the new drive before a coincident ADC hold or external input.
        if (timer && this.cycles === timer.boundary) {
          const next = timer.edge(this.cycles)
          this.dirty = this.pads[c3Ledc.pin] !== next
          this.pads[c3Ledc.pin] = next
        } else if (spi && this.cycles === spi.boundary) {
          spi.edge()
          this.dirty = true
        }
        continue
      }
      this.ops[this.pc++]()
      if (this.pc === this.ops.length) this.pc = this.loop
      this.wake = Math.max(this.wake, this.cycles + statementTicks)
    }
  }
}
