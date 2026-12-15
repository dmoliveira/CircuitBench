import type { Frame, Sample } from '../runtime'
import { ps } from '../runtime'
import type { Topology } from '../topology'

export function channels(t: Topology) {
  return [...new Set([...t.headers.map((h) => h.id), ...t.used.keys()])]
}
export function vcd(trace: Sample[], pins: string[]) {
  let out = '$timescale 1 ps $end\n$scope module CircuitBench $end\n'
  pins.forEach((pin, i) => {
    out += `$var wire 1 ${String.fromCharCode(33 + i)} ${pin} $end\n`
  })
  out += '$upscope $end\n$enddefinitions $end\n'
  trace.forEach(({ cycle, bits }, index) => {
    out += `#${ps(cycle)}\n`
    pins.forEach((pin, i) => {
      if (index === 0 || bits[pin] !== trace[index - 1].bits[pin])
        out += String(bits[pin] ?? 'Z').toLowerCase() + String.fromCharCode(33 + i) + '\n'
    })
  })
  return out
}
export function capture(frame: Frame, board: string, hash: string) {
  return JSON.stringify({
    schema: 1,
    board,
    hash,
    engine: board === 'uno' ? 'avr8js-0.21.1' : 'C3 teaching',
    origin: 'power on',
    clockHz: 16000000,
    reference: 'GND',
    interval: 'event',
    interpolation: 'hold',
    gap: frame.gap,
    signals: frame.trace.map(({ cycle, values, bits }, id) => ({ id, tPs: ps(cycle), values, bits })),
    units: Object.fromEntries(
      Object.keys(frame.trace.at(-1)?.values ?? {}).map((k) => [
        k,
        (k in frame.reading.amps && !(k in frame.drive)) || k.startsWith('I:') ? 'A' : 'V',
      ]),
    ),
    serial: frame.serial,
  })
}
export function signal(
  trace: Sample[],
  id: string,
  t0: number,
  span: number,
  y: number,
  height: number,
  supply: number,
  digital: boolean,
) {
  let active = false,
    path = ''
  for (let i = 0; i < trace.length; i++) {
    const sample = trace[i],
      next = trace[i + 1]
    if (next?.cycle < t0) continue
    if (sample.cycle > t0 + span) break
    const v = digital ? sample.bits[id] : sample.values[id]
    if (typeof v !== 'number') {
      active = false
      continue
    }
    const x = Math.max(0, ((sample.cycle - t0) / span) * 1000)
    const top = y - height * (digital ? v : v / supply)
    path += `${active ? 'H' : 'M'}${x.toFixed(3)}${active ? 'V' : ' '}${top.toFixed(3)}`
    active = true
  }
  return path + (active ? 'H1000' : '')
}
