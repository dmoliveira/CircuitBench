import { useMemo, useState } from 'react'
import { contactNote, debounce } from '../../packages/instruments/debounce'
import { greenhouse, scanNote } from '../../packages/instruments/greenhouse'
import { cbtReply, decodeI2c, i2cNote, unoI2c } from '../../packages/instruments/i2c'
import { interruptNote, interruptTiming } from '../../packages/instruments/interrupts'
import { phaseNote, quadrature, unoPhases } from '../../packages/instruments/quadrature'
import { decodeSpi, spiNote, teachingSpi, unoSpi } from '../../packages/instruments/spi'
import type { Frame } from '../../packages/runtime'

// Keep selections and decoder settings on the tray while individual screens
// load or unmount. Inactive decoders should not reprocess each worker frame.
const empty: Frame['trace'] = []

export type TransferPick = { start: number; byte: number; bit: number }
export type Transfer = {
  start: number
  end: number
  words: { samples: { cycle: number }[] }[]
  fault?: string
}

// Absolute ticks survive eviction of earlier transactions. Only Latest may
// follow a new transaction when the trace ring advances.
function useTransfer<T extends Transfer>(transfers: T[], defaultBit: number) {
  const [pick, choose] = useState<TransferPick>()
  const [detail, zoom] = useState(false)
  const transfer = pick ? transfers.find((t) => t.start === pick.start) : transfers.at(-1)
  return { pick, choose, transfer, index: pick?.byte ?? 0, bit: pick?.bit ?? defaultBit, detail, zoom }
}

export function useSpi(f: Frame, enabled: boolean, teaching: boolean) {
  const [config, configure] = useState(teaching ? teachingSpi : unoSpi)
  const trace = enabled ? f.trace : undefined
  const capture = useMemo(() => (trace ? decodeSpi(trace, config) : { transfers: [] }), [trace, config])
  const selection = useTransfer(capture.transfers, 0)
  const { transfer, index, bit } = selection
  const word = transfer?.words[index]
  const note = transfer && word ? spiNote(config, transfer, index, bit) : undefined
  return { ...selection, config, configure, capture, word, note }
}

export function useI2c(f: Frame, enabled: boolean, thermometer: boolean) {
  const [config, configure] = useState(unoI2c)
  const [interpret, setInterpret] = useState(thermometer)
  const trace = enabled ? f.trace : undefined
  const capture = useMemo(() => (trace ? decodeI2c(trace, config) : { transfers: [] }), [trace, config])
  // Select the acknowledgement by default so an address NACK and the
  // controller's final NACK can be compared directly on the same scale.
  const selection = useTransfer(capture.transfers, 8)
  const { transfer, index, bit } = selection
  const word = transfer?.words[index]
  const reply = interpret && transfer ? cbtReply(transfer) : undefined
  const note =
    transfer && word
      ? i2cNote(config, transfer, index, bit) + (reply ? `\nCB-T · ${reply}` : '')
      : undefined
  return { ...selection, config, configure, capture, word, note, interpret, setInterpret, reply }
}

export const stableTicks = 16000
export function useQuadrature(f: Frame, enabled: boolean, uno: boolean) {
  const [config, configure] = useState(uno ? unoPhases : { a: 'IO5', b: 'IO4' })
  const [hold, setHold] = useState(0)
  const [tick, choose] = useState<number>()
  const [detail, zoom] = useState(false)
  const trace = enabled ? f.trace : empty
  const cycle = enabled ? f.cycle : 0
  const [raw, stable] = useMemo(
    () => [quadrature(trace, cycle, config), quadrature(trace, cycle, config, stableTicks)],
    [trace, cycle, config],
  )
  const capture = hold ? stable : raw
  const { edges } = capture
  const index = tick === undefined ? edges.length - 1 : edges.findIndex((e) => e.cycle === tick)
  const edge = edges[index]
  const note = edge && phaseNote(config, edge, hold, f.gap)
  return {
    config,
    configure,
    raw,
    stable,
    capture,
    hold,
    setHold,
    detail,
    zoom,
    tick,
    choose,
    index,
    edge,
    note,
  }
}

export function useInterrupts(f: Frame, enabled: boolean) {
  const [tick, choose] = useState<number>()
  const [zoom, magnify] = useState(false)
  const trace = enabled ? f.trace : empty
  const cycle = enabled ? f.cycle : 0
  const result = useMemo(() => interruptTiming(trace, cycle), [trace, cycle])
  const { intervals } = result
  const index = tick === undefined ? intervals.length - 1 : intervals.findIndex((e) => e.cycle === tick)
  const edge = intervals[index]
  const note = edge && interruptNote(result, edge, f.gap)
  return { result, tick, choose, zoom, magnify, index, edge, note }
}

export function useDebounce(f: Frame, enabled: boolean) {
  const [tick, choose] = useState<number>()
  const [hold, setHold] = useState(20)
  const [zoom, magnify] = useState(false)
  const trace = enabled ? f.trace : empty
  const cycle = enabled ? f.cycle : 0
  const result = useMemo(() => debounce(trace, cycle, hold), [trace, cycle, hold])
  const { intervals } = result
  const index = tick == null ? intervals.length - 1 : intervals.findIndex((e) => e.cycle === tick)
  const edge = intervals[index]
  const note = edge && contactNote(result, edge, f.gap)
  return { tick, choose, hold, setHold, zoom, magnify, result, index, edge, note }
}

export function useGreenhouse(f: Frame, enabled: boolean, initialScan?: number) {
  const [tick, choose] = useState<number | undefined>(initialScan)
  const frame = enabled ? f : undefined
  const result = useMemo(() => frame && greenhouse(frame), [frame])
  const scans = result?.scans ?? []
  const index = tick == null ? scans.length - 1 : scans.findIndex((s) => s.tick === tick)
  const scan = scans[index]
  return { tick, choose, index, result, scan, note: scan && scanNote(scan) }
}
