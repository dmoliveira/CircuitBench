import type { Diagnostic, Driver, Level } from '../electrical'
import { ticksPerSecond } from '../runtime/clock'
import { TeachingError } from './syntax'

export const c3Spi = {
  model: 'SPI-1',
  pins: { clock: 'IO4', miso: 'IO5', mosi: 'IO6', select: 'IO7' },
  frequencies: [50000, 100000, 200000],
}
const { clock, miso, mosi, select } = c3Spi.pins
type Settings = { frequencyHz: number; lsb: boolean; mode: number }
type Output = 'print' | 'println' | 'write'

export const spiBegin = /^SPI\s*\.\s*begin\s*\(\s*4\s*,\s*5\s*,\s*6\s*,\s*7\s*\)$/
export const spiCall = /^(?:SPI\b|Serial\s*\.\s*(?:print|println|write)\s*\(\s*SPI\b)/
const transaction =
  /^SPI\s*\.\s*beginTransaction\s*\(\s*SPISettings\s*\(\s*([1-9]\d*)\s*,\s*(MSBFIRST|LSBFIRST)\s*,\s*SPI_MODE([0-3])\s*\)\s*\)$/
const transfer = /^SPI\s*\.\s*transfer\s*\(\s*(0|[1-9]\d{0,2}|0[xX][0-9a-fA-F]{1,2})\s*\)$/
const serial = /^Serial\s*\.\s*(print|println|write)\s*\(([\s\S]*)\)$/

// One active-low select per transaction. Check the entire sequence before
// driving any pins, including the return to idle at each loop boundary.
export class SpiSequence {
  private ready = false
  private high = false
  private start = 0
  private words = 0

  pin(pin: string, mode: string, line: number) {
    if (pin === clock || pin === miso || pin === mosi)
      throw new TeachingError(line, 'Remove pinMode for IO4–IO6. SPI.begin controls these pins.')
    if (pin === select) {
      if (this.ready || mode !== 'OUTPUT')
        throw new TeachingError(line, 'Set pinMode(7, OUTPUT) before SPI.begin and keep IO7 as output.')
      this.high = false
    }
  }

  write(pin: string, value: string, line: number) {
    if (pin !== select) return
    const high = value === 'HIGH' || value === '1'
    if (!this.ready) {
      if (!high) throw new TeachingError(line, 'Drive IO7 HIGH before SPI.begin.')
    } else {
      const assert = this.high && !this.words && (value === 'LOW' || value === '0')
      const release = !this.high && this.words > 0 && high
      if (!this.start || !(assert || release))
        throw new TeachingError(
          line,
          'Inside each SPI transaction set IO7 LOW, transfer bytes, then set IO7 HIGH.',
        )
    }
    this.high = high
  }

  parse(raw: string, line: number, setup: boolean, printing: boolean) {
    if (/^SPI\s*\.\s*begin\b/.test(raw)) {
      if (!setup || this.ready || !spiBegin.test(raw))
        throw new TeachingError(line, 'Call SPI.begin(4, 5, 6, 7) once in setup(): SCK, MISO, MOSI, CS.')
      if (!this.high)
        throw new TeachingError(line, 'Use pinMode(7, OUTPUT); digitalWrite(7, HIGH); before SPI.begin.')
      this.ready = true
      return { kind: 'begin' as const }
    }
    if (!this.ready) throw new TeachingError(line, 'Call SPI.begin(4, 5, 6, 7) in setup() first.')
    if (/^SPI\s*\.\s*beginTransaction\b/.test(raw)) {
      if (this.start) throw new TeachingError(line, 'Finish the current SPI transaction first.')
      const match = raw.match(transaction)
      if (!match || !c3Spi.frequencies.includes(Number(match[1])))
        throw new TeachingError(
          line,
          `Use SPI.beginTransaction(SPISettings(100000, MSBFIRST, SPI_MODE0)). Choose ${c3Spi.frequencies.join(', ')} Hz, MSBFIRST or LSBFIRST and mode 0–3.`,
        )
      this.start = line
      this.words = 0
      return {
        kind: 'settings' as const,
        settings: {
          frequencyHz: Number(match[1]),
          lsb: match[2] === 'LSBFIRST',
          mode: Number(match[3]),
        },
      }
    }
    if (/^SPI\s*\.\s*endTransaction\s*\(\s*\)$/.test(raw)) {
      if (!this.start || !this.high || !this.words)
        throw new TeachingError(line, 'Transfer a byte and drive IO7 HIGH before SPI.endTransaction().')
      this.start = 0
      return { kind: 'end' as const }
    }
    const output = raw.match(serial)
    const data = (output ? output[2].trim() : raw).match(transfer)
    if (!data || Number(data[1]) > 255)
      throw new TeachingError(line, 'Use SPI.transfer with one byte: 0–255 or 0x00–0xFF.')
    if (!this.start || this.high)
      throw new TeachingError(line, 'Call SPI.beginTransaction and drive IO7 LOW before SPI.transfer.')
    if (output && !printing)
      throw new TeachingError(line, 'Call Serial.begin(115200) in setup() before printing an SPI reply.')
    this.words++
    return {
      kind: 'transfer' as const,
      byte: Number(data[1]),
      output: output?.[1] as Output | undefined,
    }
  }

  finish() {
    if (this.start)
      throw new TeachingError(this.start, 'Release IO7 and call SPI.endTransaction() in the same block.')
  }
}

type Word = {
  startTick: number
  endTick: number
  tx: number
  rx: number
  heldMask: number
  changedMask: number
}

// The controller only drives its own pads and samples solved MISO. It has
// no access to the chip's register, its mode straps or the passive decoder.
export class TeachingSPI {
  boundary = Infinity
  warnings: Diagnostic[] = []
  private settings?: Settings
  private half = 0
  private edgeCount = 0
  private current?: Word
  private last?: Word
  private output?: (byte: number) => void

  constructor(private pads: Record<string, Driver>) {
    pads[clock] = pads[mosi] = 0
  }

  configure(settings: Settings) {
    this.settings = settings
    this.pads[clock] = settings.mode & 2 ? 1 : 0
    this.half = ticksPerSecond / (2 * settings.frequencyHz)
    this.last = undefined
    this.warnings = []
  }

  private mask(index: number) {
    return 1 << (this.settings!.lsb ? index : 7 - index)
  }

  transfer(startTick: number, tx: number, output?: (byte: number) => void) {
    const endTick = startTick + 16 * this.half
    this.current = { startTick, endTick, tx, rx: 0, heldMask: 0, changedMask: 0 }
    this.edgeCount = 0
    this.boundary = startTick + this.half
    this.output = output
    if (!(this.settings!.mode & 1)) this.pads[mosi] = tx & this.mask(0) ? 1 : 0
    // Leave the final clock edge distinct from a following select or data
    // change. A nested Serial call can extend this hold at completion.
    return endTick + this.half
  }

  edge() {
    const count = ++this.edgeCount
    this.pads[clock] = this.pads[clock] ? 0 : 1
    if ((count & 1) === (this.settings!.mode & 1) && count < 16)
      this.pads[mosi] = this.current!.tx & this.mask(count >> 1) ? 1 : 0
    this.boundary = count === 16 ? Infinity : this.boundary + this.half
  }

  // Called once after the solver and device outputs settle, even when a
  // step ends exactly on the edge. External inputs at this tick follow it.
  settled(
    tick: number,
    prior: Record<string, Level>,
    logic: Record<string, Level>,
    samples: Record<string, number>,
  ) {
    const word = this.current
    if (!word || tick !== word.startTick + this.edgeCount * this.half || !this.edgeCount) return
    if ((this.edgeCount & 1) !== (this.settings!.mode & 1)) {
      const before = prior[miso],
        after = logic[miso],
        sampled = samples[miso] ?? 0
      const mask = this.mask((this.edgeCount - 1) >> 1)
      if (sampled) word.rx |= mask
      const held = typeof after !== 'number'
      if (held) word.heldMask |= mask
      else if (after !== before) word.changedMask |= mask
      if (!this.warnings.length && (held || after !== before))
        this.warnings.push({
          code: 'SPI_SAMPLE',
          message: held
            ? `IO5 · MISO was ${after} at tick ${tick}. The sketch used the held bit (${sampled}). Check the return lead.`
            : `IO5 · MISO changed on the sample edge at tick ${tick}. The sketch read the settled bit. Check CPHA.`,
          pins: [miso, 'GND'],
          sampleTick: tick,
        })
    }
    if (this.edgeCount === 16) {
      this.last = word
      this.current = undefined
      this.output?.(word.rx)
      this.output = undefined
    }
  }

  status() {
    return {
      model: c3Spi.model,
      pins: c3Spi.pins,
      ...this.settings,
      active: this.current && { startTick: this.current.startTick, edges: this.edgeCount },
      last: this.last,
    }
  }
}

export type SpiStatus = ReturnType<TeachingSPI['status']>
