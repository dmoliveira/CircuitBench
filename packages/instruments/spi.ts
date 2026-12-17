import type { Level } from '../electrical'
import type { Sample } from '../runtime'
import { c3Spi } from '../board-c3/spi'

export const spiPins = { clock: 'SCK', select: 'CS', mosi: 'MOSI', miso: 'MISO' }
export type SpiConfig = Record<keyof typeof spiPins, string> & {
  mode: number
  lsb: boolean
  activeHigh: boolean
}
export const unoSpi: SpiConfig = {
  clock: 'D13',
  select: 'D10',
  mosi: 'D11',
  miso: 'D12',
  mode: 0,
  lsb: false,
  activeHigh: false,
}
export const teachingSpi: SpiConfig = { ...c3Spi.pins, mode: 0, lsb: false, activeHigh: false }
export type SpiBit = { cycle: number; mosi: Level; miso: Level }
export type SpiWord = {
  samples: SpiBit[]
  mosi: number | null
  miso: number | null
  warning?: string
}
export type SpiTransfer = { start: number; end: number; words: SpiWord[]; fault?: string }
export type SpiCapture = { transfers: SpiTransfer[]; notice?: string }
export const spiHex = (value: number | null) =>
  value == null ? '??' : value.toString(16).toUpperCase().padStart(2, '0')
export const spiEdge = (mode: number) => (mode === 0 || mode === 3 ? 'rising' : 'falling')

// Changing the bit weights does not require decoding the clock again.
export function spiByte(samples: SpiBit[], pin: 'mosi' | 'miso', lsb: boolean) {
  if (samples.length !== 8) return null
  let byte = 0
  for (const [index, s] of samples.entries()) {
    const bit = s[pin]
    if (typeof bit !== 'number') return null
    byte |= bit << (lsb ? index : 7 - index)
  }
  return byte
}

// Decode only measured levels. Require both select transitions and both
// clock edges of every bit. Never infer word alignment from a clipped prefix.
export function decodeSpi(trace: Sample[], config: SpiConfig): SpiCapture {
  const { clock, select, mode, lsb, activeHigh, mosi, miso } = config
  const transfers: SpiTransfer[] = []
  if (new Set([clock, select, mosi, miso]).size !== 4)
    return { transfers, notice: 'Choose four distinct SPI probes.' }
  const active = Number(activeHigh),
    idle = mode >> 1
  const target = spiEdge(mode) === 'rising' ? 1 : 0
  let prior: Sample | undefined,
    start: number | undefined,
    fault: string | undefined,
    notice: string | undefined
  let edges = 0,
    samples: SpiBit[] = [],
    words: SpiWord[] = [],
    coincident = false
  for (let i = 0; i < trace.length; i++) {
    const row = trace[i]
    // A paused edit can share a tick with a GPIO edge. Never splice the
    // select or data of one physical circuit onto another circuit's clock.
    if (row.rewired) {
      if (start !== undefined) fault ??= 'Wiring changed during selection. Capture a new transfer.'
      prior = undefined
    }
    if (trace[i + 1]?.cycle === row.cycle) continue
    const { bits, cycle } = row
    const before = prior?.bits
    prior = row
    const cs = bits[select],
      ck = bits[clock]
    if (typeof cs !== 'number') {
      start = undefined
      notice = 'CS is floating or indeterminate.'
      continue
    }
    if (start === undefined) {
      if (cs !== active) {
        if (typeof before?.[select] !== 'number') notice = undefined
        continue
      }
      if (before?.[select] !== 1 - active) {
        notice = 'Missing select edge. Capture a new transfer.'
        continue
      }
      start = cycle
      notice = undefined
      fault =
        typeof ck !== 'number'
          ? 'SCK is floating or indeterminate.'
          : ck !== before[clock]
            ? 'SCK changed at selection.'
            : ck !== idle
              ? `SCK idles ${ck ? 'high' : 'low'}. Check CPOL.`
              : undefined
      edges = 0
      words = []
      samples = []
      coincident = false
      continue
    }
    if (cs !== active) {
      if (ck !== before?.[clock]) fault ??= 'SCK changed at deselection.'
      if (!edges) fault ??= 'No clock edges while selected.'
      else if (edges % 16) fault ??= `Incomplete byte · ${edges % 16} of 16 edges.`
      transfers.push({ start, end: cycle, words: fault ? [] : words, fault })
      start = undefined
      continue
    }
    if (typeof ck !== 'number') fault ??= 'SCK is floating or indeterminate.'
    if (fault || ck === before?.[clock]) continue
    edges++
    if (ck !== target) continue
    const sample = (pin: string): Level => {
      const value = bits[pin] ?? 'Z'
      if (typeof value === 'number' && value !== before?.[pin]) {
        coincident = true
        return 'X'
      }
      return value
    }
    samples.push({ cycle, mosi: sample(mosi), miso: sample(miso) })
    if (samples.length < 8) continue
    const tx = spiByte(samples, 'mosi', lsb),
      rx = spiByte(samples, 'miso', lsb)
    const warning = coincident
      ? 'Data changed on a sample edge. Check CPHA.'
      : tx == null || rx == null
        ? 'Floating or indeterminate data. Check the leads.'
        : undefined
    words.push({ samples, mosi: tx, miso: rx, warning })
    samples = []
    coincident = false
  }
  if (start !== undefined) notice = fault ?? `Selected · ${edges} clock edges so far.`
  if (!transfers.length) notice ??= 'Waiting for a complete CS pulse.'
  return { transfers, notice }
}

export function spiNote(c: SpiConfig, t: SpiTransfer, index: number, bit: number) {
  const word = t.words[index]
  const sample = word.samples[bit]
  const data = t.words.map((w) => `${spiHex(w.mosi)}/${spiHex(w.miso)}`).join(' ')
  const notes = [...new Set(t.words.flatMap((w) => (w.warning ? [w.warning] : [])))]
  return `[${t.start / 16000} ms] SPI mode ${c.mode} · ${c.lsb ? 'LSB' : 'MSB'} first · CS ${c.select} active ${c.activeHigh ? 'high' : 'low'} · SCK ${c.clock} ${spiEdge(c.mode)}\nMOSI ${c.mosi} / MISO ${c.miso} (hex) · ${data}\nByte ${index + 1}, bit ${c.lsb ? bit : 7 - bit} · ${sample.mosi}/${sample.miso} at tick ${sample.cycle}${notes.length ? '\n' + notes.join(' ') : ''}`
}

export function spiCsv(c: SpiConfig, capture: SpiCapture) {
  const rows = [
    'select_tick,release_tick,mode,order,active,sck,cs,mosi,miso,byte,bit,sample_tick,mosi_bit,miso_bit,mosi_hex,miso_hex,status',
  ]
  for (const t of capture.transfers) {
    const prefix = [
      t.start,
      t.end,
      c.mode,
      c.lsb ? 'LSB' : 'MSB',
      c.activeHigh ? 'high' : 'low',
      c.clock,
      c.select,
      c.mosi,
      c.miso,
    ]
    if (t.fault) rows.push([...prefix, '', '', '', '', '', '', '', t.fault].join(','))
    for (const [j, w] of t.words.entries())
      for (const [i, s] of w.samples.entries())
        rows.push(
          [
            ...prefix,
            j + 1,
            c.lsb ? i : 7 - i,
            s.cycle,
            s.mosi,
            s.miso,
            spiHex(w.mosi),
            spiHex(w.miso),
            w.warning ?? 'ok',
          ].join(','),
        )
  }
  return [...rows, ''].join('\r\n')
}
