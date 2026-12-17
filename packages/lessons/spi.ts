import {
  decodeSpi,
  spiByte,
  spiEdge,
  spiHex,
  teachingSpi,
  type SpiConfig,
  type SpiTransfer,
} from '../instruments/spi'
import { ticksPerSecond } from '../runtime/clock'
import type { Frame } from '../runtime/frame'
import type { Circuit, Topology } from '../topology'

function bytes(t: SpiTransfer, pin: 'mosi' | 'miso', lsb: boolean) {
  const head = t.words
    .slice(0, 4)
    .map((w) => spiHex(spiByte(w.samples, pin, lsb)))
    .join(' ')
  return t.words.length > 4 ? `${head} …` : head
}

export type SpiComparison = {
  reason?: string
  config?: SpiConfig
  start?: number
  chip?: { pin: string; data: string }
  pad?: string
  pair?: {
    clock: string
    readings: { order: string; source: string; value: string; detail: string; tick: number }[]
  }
}

// Derive the clock and both interpretations from the captured pins. Use
// controller and target state to check the selection, never to fill gaps.
export function spiComparison(c: Circuit, topology: Topology, f: Frame): SpiComparison {
  if (!f.cycle)
    return { reason: 'For mode 0 open both switches. For mode 3 close both. Step to capture.' }
  if (!f.paused) return { reason: 'Pause to compare the same bits in two orders.' }
  const { spi } = f
  if (spi?.mode == null || spi.lsb == null) return { reason: 'Run a sketch with SPI.beginTransaction.' }
  const config = { ...teachingSpi, mode: spi.mode, lsb: spi.lsb }
  if (spi.active || f.reading.logic.IO7 === 0)
    return { reason: 'Still selected. Step until IO7 returns high.' }
  const capture = decodeSpi(f.trace, config)
  const t = capture.transfers.at(-1)
  if (!t) return { reason: capture.notice }
  if (t.start <= f.changeTick) return { reason: 'Step again for a transfer after the change.' }
  if (t.fault) return { reason: t.fault }
  if (!spi.last || spi.last.startTick < t.start || spi.last.endTick >= t.end)
    return { reason: 'Step to capture a complete transfer at these settings.' }
  const view = { config, start: t.start, pad: bytes(t, 'miso', config.lsb) }
  const u = c.parts.find((p) => p.kind === 'cb8' && p.id === 'U1')
  const state = f.registers?.U1
  if (!u || !state) return { ...view, reason: 'Add the CB8 at U1. A pull-up alone can read FF.' }
  const { net } = topology
  for (const [i, pin, label] of [
    [4, 'IO4', 'SCK'],
    [7, 'IO7', 'CS'],
    [6, 'IO6', 'MOSI'],
  ] as const)
    if (net(u.pins[i]) !== net(pin))
      return {
        ...view,
        reason: `Connect ${label} from ${pin} to U1 at ${u.pins[i]}. A pull-up alone can read FF.`,
      }
  if (net(u.pins[5]) !== net('IO5')) {
    const pin = u.pins[5]
    const local = decodeSpi(f.trace, { ...config, miso: pin }).transfers.at(-1)
    return {
      ...view,
      reason:
        `MISO is disconnected. Compare IO5 with U1 at ${pin}.` +
        (spi.last.heldMask ? ' The sketch held the last known bit.' : ''),
      chip: local && { pin, data: bytes(local, 'miso', config.lsb) },
    }
  }
  const straps = f.trace.find((s) => s.cycle === t.start)?.bits
  const phase = straps?.[u.pins[0]],
    polarity = straps?.[u.pins[1]]
  if (typeof phase === 'number' && typeof polarity === 'number') {
    const target = 1 - phase + 2 * (1 - polarity)
    if (target !== config.mode) {
      const switches = [
        'Open both switches',
        'Close only DS1.1',
        'Close only DS1.2',
        'Close both switches',
      ]
      const fix = target === (f.inputs.DS1 ?? 0) ? switches[config.mode] : 'Check the DS1 wiring'
      return {
        ...view,
        reason: `C3 mode ${config.mode} · U1 straps read mode ${target}. ${fix}, then step again.`,
      }
    }
  }
  if (state.fault) return { ...view, reason: `U1 · ${state.fault}` }
  if (state.bits !== t.words.length * 8 || state.selected)
    return { ...view, reason: 'U1 did not finish the same number of clocks. Check CS and SCK.' }
  const warning = t.words.find((w) => w.warning)?.warning
  if (warning) return { ...view, reason: warning }
  const last = t.words.at(-1)!
  if (
    spi.last.heldMask ||
    spi.last.changedMask ||
    last.miso !== spi.last.rx ||
    last.mosi !== spi.last.tx
  )
    return { ...view, reason: 'The last wire byte and the controller disagree. Check the data leads.' }

  // The pauses between words belong to the sketch, not the SPI clock.
  const samples = t.words[0].samples
  const spacing = samples[1].cycle - samples[0].cycle
  if (!samples.every((s, i) => s.cycle === samples[0].cycle + i * spacing))
    return { ...view, reason: 'Uneven first-byte clock. Inspect SCK in Logic.' }
  const clock = `${Number((ticksPerSecond / spacing / 1000).toFixed(3))} kHz · ${spacing} ticks/bit`
  const readings = [config.lsb, !config.lsb].map((lsb, i) => {
    const order = lsb ? 'LSB first' : 'MSB first'
    return {
      order,
      source: `IO5 · ${order} · ${i ? 'reversed' : 'sketch'}`,
      value: `MISO ${bytes(t, 'miso', lsb)}`,
      detail: `SPI-1 · mode ${config.mode} · ${spiEdge(config.mode)} · MOSI ${bytes(t, 'mosi', lsb)} · ${clock} in byte 1 · CS low at ${t.start}`,
      tick: t.end,
    }
  })
  return { ...view, pair: { clock, readings } }
}
