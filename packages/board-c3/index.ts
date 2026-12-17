import type { Driver, Reading } from '../electrical'
import { ticksPerSecond } from '../runtime/clock'
import { TeachingADC } from './adc'
import { c3Ledc, TeachingLEDC } from './ledc'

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

export const teachingPins = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 18, 19] as const
export const teachingPinRange = '0–10, 18 or 19'

export class TeachingError extends Error {
  constructor(
    readonly line: number,
    readonly reason: string,
  ) {
    super(`Line ${line} · ${reason}`)
  }
}

// Keep source coordinates through blank lines, // comments and statements
// sharing a line. Quoted text is data, never another statement or comment.
function blocks(source: string) {
  const text = source
    .replace(/\r\n?/g, '\n')
    .replace(/"[^"\n]*"|\/\/[^\n]*/g, (s) => (s[0] === '/' ? '' : s))
  let pos = 0
  let lineNumber = 1
  function skipSpace() {
    while (pos < text.length && /\s/.test(text[pos])) {
      if (text[pos++] === '\n') lineNumber++
    }
    return lineNumber
  }
  function body(name: 'setup' | 'loop') {
    const line = skipSpace()
    const header = text.slice(pos).match(/^void\s+(setup|loop)\s*\(\s*\)\s*\{/)
    if (!header || header[1] !== name) throw new TeachingError(line, `Expected void ${name}() { … }.`)
    lineNumber += header[0].split('\n').length - 1
    pos += header[0].length
    const statements: { raw: string; line: number }[] = []
    const tokens = /"[^"\r\n]*"|[;{}"]/g
    while (pos < text.length) {
      const start = skipSpace()
      tokens.lastIndex = pos
      let next = tokens.exec(text)
      while (next && next[0].length > 1) next = tokens.exec(text)
      if (!next) break
      const raw = text.slice(pos, next.index)
      lineNumber += raw.split('\n').length - 1
      if (next[0] === '"') throw new TeachingError(start, 'Close the quoted message on this line.')
      if (next[0] === '{') throw new TeachingError(start, 'Use simple statements without nested blocks.')
      if (next[0] === '}') {
        if (raw) throw new TeachingError(start, 'Missing semicolon at the end of the statement.')
        pos = tokens.lastIndex
        if (name === 'loop' && !statements.length)
          throw new TeachingError(line, 'Add a statement to loop().')
        return statements
      }
      if (raw) statements.push({ raw: raw.trimEnd(), line: start })
      pos = tokens.lastIndex
    }
    throw new TeachingError(line, `Close ${name}() with a }.`)
  }
  const result = [body('setup'), body('loop')]
  const extra = skipSpace()
  if (pos < text.length) throw new TeachingError(extra, 'Put statements inside setup() or loop().')
  return result
}

const attachPattern = /^ledcAttach\s*\(\s*4\s*,\s*(0|[1-9]\d*)\s*,\s*(0|[1-9]\d*)\s*\)$/
const dutyPattern = /^ledcWrite\s*\(\s*4\s*,\s*(0|[1-9]\d*)\s*\)$/
// The execution lock follows the applied statements, never comments, print
// strings, the selected lesson or the editable draft.
export function usesLedc(image: string) {
  return image.includes('ledcAttach') && blocks(image)[0].some(({ raw }) => attachPattern.test(raw))
}

// Deliberately small, non-evaluating instruction grammar. No arbitrary JS/C++.
export class TeachingC3 {
  adc = new TeachingADC()
  ledc?: TeachingLEDC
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
    const println = (s: string) => {
      for (const b of new TextEncoder().encode(s + '\r\n')) serial(this.cycles, b)
      this.wake = this.cycles + 1600 * (s.length + 2)
    }
    const outputs = new Set<string>()
    let ledcBits = 0
    const [setup, loop] = blocks(source)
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
        const analog =
          raw.match(/^analogRead\s*\(\s*0\s*\)$/) ||
          raw.match(/^Serial\s*\.\s*println\s*\(\s*analogRead\s*\(\s*0\s*\)\s*\)$/)
        const print = raw.match(
          /^Serial\s*\.\s*println\s*\(\s*("[^"]*"|millis\s*\(\s*\)|digitalRead\s*\(\s*(\d+)\s*\))\s*\)$/,
        )
        if (raw.startsWith('ledc')) {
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
        } else if (analog) {
          const output = raw.startsWith('Serial') ? println : undefined
          this.ops.push(() => this.adc.sampleAt(this.cycles + statementTicks, output))
        } else if (delay)
          this.ops.push(() => {
            this.wake = this.cycles + Number(delay[1]) * ticksPerMs
          })
        else if (print) {
          const p = print[2] ? pin(print[2]) : null
          this.ops.push(() => {
            const s = p
              ? String(this.samples[p] ?? 0)
              : print[1].startsWith('millis')
                ? String(Math.floor(this.cycles / ticksPerMs))
                : print[1].slice(1, -1)
            println(s)
          })
        } else if (/\)\s*\n\s*\w/.test(raw))
          throw new TeachingError(line, 'Missing semicolon between statements.')
        else if (/^(?:Serial\s*\.\s*println\s*\(\s*)?analogRead/.test(raw))
          throw new TeachingError(
            line,
            'Use analogRead(0) or Serial.println(analogRead(0)). Only GPIO0 raw codes are supported.',
          )
        else throw new TeachingError(line, `Outside C3 teaching subset: ${raw.slice(0, 64)}`)
      }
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
        this.cycles = Math.min(until, this.wake, timer?.boundary ?? Infinity)
        // Even an edge exactly at the end of a step belongs to that step.
        // Settle the new drive before a coincident ADC hold or external input.
        if (timer && this.cycles === timer.boundary) {
          const next = timer.edge(this.cycles)
          this.dirty = this.pads[c3Ledc.pin] !== next
          this.pads[c3Ledc.pin] = next
        }
        continue
      }
      this.ops[this.pc++]()
      if (this.pc === this.ops.length) this.pc = this.loop
      this.wake = Math.max(this.wake, this.cycles + statementTicks)
    }
  }
}
