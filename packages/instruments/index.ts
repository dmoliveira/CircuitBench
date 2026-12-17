import { ps, type Frame, type Sample } from '../runtime/frame'
import { ticksPerSecond } from '../runtime/replay'
import { profiles, type Board, type Topology } from '../topology'
import { intervalStats, series, type Probe, type Window } from './measurement'
export * from './measurement'

export function channels(t: Topology) {
  return [...new Set([...t.headers.map((h) => h.id), ...t.used.keys()])]
}
export function vcd(trace: Sample[], pins: string[], end?: number) {
  let out = '$timescale 1 ps $end\n$scope module CircuitBench $end\n'
  pins.forEach((pin, i) => {
    out += `$var wire 1 ${String.fromCharCode(33 + i)} ${pin} $end\n`
  })
  out += '$upscope $end\n$enddefinitions $end\n'
  let last: number | undefined
  trace.forEach(({ cycle, bits }, index) => {
    let changes = ''
    pins.forEach((pin, i) => {
      if (index === 0 || bits[pin] !== trace[index - 1].bits[pin])
        changes += String(bits[pin] ?? 'Z').toLowerCase() + String.fromCharCode(33 + i) + '\n'
    })
    if (changes) {
      out += `#${ps(cycle)}\n${changes}`
      last = cycle
    }
  })
  if (end !== undefined && last !== undefined && end > last) out += `#${ps(end)}\n`
  return out
}
type ScopeCapture = { probes: Probe[]; window: Window; cursors: number[] }
export function capture(frame: Frame, board: Board, hash: string, scope?: ScopeCapture) {
  const profile = profiles[board]
  const hasAdc = !profile.teaching || frame.adc.length > 0
  // A removed component can still appear in the recorded history. Voltage
  // keys are the terminal names that also have receiver levels.
  const units: Record<string, 'V' | 'A'> = {}
  for (const { values, bits } of frame.trace)
    for (const id in values) units[id] ??= id in bits ? 'V' : 'A'
  return JSON.stringify({
    schema: 1,
    board,
    // Keep schema 1's HEX field and marker. A teaching sketch is identified
    // by its applied text; clockHz is the time base, never a C3 clock claim.
    hash: profile.teaching ? 'interpreted' : hash,
    engine: profile.traceEngine,
    ...(profile.teaching && {
      target: profile.target,
      engineVersion: profile.version,
      timeBase: profile.timeBase,
      sourceSha256: /^[a-f0-9]{64}$/.test(hash) ? hash : undefined,
      ledc: frame.ledc,
      spi: frame.spi,
    }),
    origin: 'power on',
    clockHz: ticksPerSecond,
    endPs: ps(frame.cycle),
    scope: scope && {
      probes: scope.probes,
      startPs: ps(scope.window.start),
      spanPs: ps(scope.window.span),
      endPs: ps(scope.window.end),
      cursorPs: scope.cursors.map((offset) => ps(scope.window.start + offset)),
      interval:
        scope.cursors.length === 2 && scope.probes.every((probe) => probe.reference)
          ? {
              bounds: '[earlier cursor, later cursor)',
              unit: 'V',
              channels: scope.probes.map(
                (probe) =>
                  intervalStats(series(frame.trace, scope.window, probe), scope.window, scope.cursors) ??
                  null,
              ),
            }
          : undefined,
    },
    reference: 'GND',
    interval: 'event',
    interpolation: 'hold',
    gap: frame.gap || frame.serialDropped > 0 || frame.adcDropped > 0,
    signalGap: frame.gap,
    // Keep the instant of a discharge, even if the CPU was paused and both
    // the old and the new circuit have samples at this exact same tick.
    signals: frame.trace.map(({ cycle, values, bits, rewired }, id) => ({
      id,
      tPs: ps(cycle),
      values,
      bits,
      rewired,
    })),
    units,
    adc: hasAdc ? frame.adc : undefined,
    adcMeta: !hasAdc
      ? undefined
      : profile.teaching
        ? {
            timeUnit: 'teaching tick',
            voltageUnit: 'V',
            cycle: 'sample and raw result',
            source: 'analogRead(0)',
            ...profiles.c3.adc,
            calibrated: false,
            floating: 'null voltage; last valid code on that pin, initially zero',
            dropped: frame.adcDropped,
          }
        : {
            timeUnit: 'cycle',
            voltageUnit: 'V',
            cycle: 'sample and hold',
            source: 'A0–A5 manual single conversion',
            floating: 'null voltage; last valid code on that pin, initially zero',
            dropped: frame.adcDropped,
          },
    serial: frame.serial,
    serialMeta: {
      timeUnit: frame.printModel ? 'teaching tick' : 'cycle',
      source: profile.serial,
      model: frame.printModel,
      dropped: frame.serialDropped,
      formats: frame.serialFormats,
      portAtEnd: frame.serialPort && { ...frame.serialPort, baud: frame.baud },
    },
  })
}
