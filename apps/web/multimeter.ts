import { potential, resistance } from '../../packages/electrical'
import type { Lesson } from '../../packages/lessons'
import type { Frame } from '../../packages/runtime'
import { profiles, type Circuit, type Topology } from '../../packages/topology'
import { branches } from './branches'

export type Tip = 'positive' | 'negative'
export type MeterState = {
  positive: string
  negative: string
  branch: string
  current: boolean
  flipped: boolean
  follow?: string
}
// A lesson probe can follow a part as it moves. Once the learner picks a
// socket, the probes belong to the sockets, even if the part is lifted.
export function followPart(c: Circuit, m: MeterState): MeterState {
  if (!m.follow) return m
  const part = c.parts.find((p) => p.id === m.follow && p.pins.length === 2)
  if (!part || (part.pins[0] === m.positive && part.pins[1] === m.negative)) return m
  return { ...m, positive: part.pins[0], negative: part.pins[1] }
}
export function initialMeter(c: Circuit, preset?: Lesson['meter']): MeterState {
  const input = c.wires.some((w) => w.pins.includes('A0')) ? 'A0' : profiles[c.board].input
  return followPart(c, {
    positive: c.board === 'uno' && preset ? preset.pins[0] : input,
    negative: c.board === 'uno' && preset ? preset.pins[1] : 'GND',
    follow: preset?.follow ? preset.branch : undefined,
    branch:
      preset?.branch ??
      c.parts.find((p) => p.kind === 'resistor')?.id ??
      (c.parts.length ? branches(c.parts[0])[0].id : undefined) ??
      `I:${profiles[c.board].output}`,
    current: false,
    flipped: false,
  })
}

export function meterPaths(c: Circuit, t: Topology) {
  const parts = c.parts.flatMap((p) =>
    branches(p).map(({ from, to, id, label }) => ({
      id,
      from,
      to,
      owner: p.id,
      name: label ? `${p.id} · ${label}` : p.id,
    })),
  )
  const drivers = t.headers
    .filter((p) => /^(?:IO|D|A)\d+$/.test(p.id))
    .map(({ id }) => ({
      id: `I:${id}`,
      from: id,
      to: 'MCU',
      owner: id,
      name: `${id} · driver`,
    }))
  return [...parts, ...drivers]
}

export function meterTerminals(m: MeterState, paths: ReturnType<typeof meterPaths>) {
  if (!m.current)
    return m.follow && !paths.some((p) => p.id === m.follow) ? [] : [m.positive, m.negative]
  const path = paths.find((p) => p.id === m.branch)
  if (!path) return []
  return m.flipped ? [path.to, path.from] : [path.from, path.to]
}

// Unit prefixes keep low contact drops visible and avoid negative zero
// from solver roundoff in a balanced bridge.
export function format(value: number, unit: 'V' | 'A' | 'Ω') {
  const x = Math.abs(value)
  function range(scale: number, prefix = '') {
    const scaled = x < 1e-12 ? 0 : value / scale
    return `${scaled.toFixed(Math.abs(scaled) >= 100 ? 2 : 3)} ${prefix}${unit}`
  }
  if (x >= 1e6) return range(1e6, 'M')
  if (x >= 1e3) return range(1e3, 'k')
  if (unit === 'Ω') return range(1)
  if (x >= 1e-12 && x < 1e-6) return range(1e-9, 'n')
  if (x >= 1e-6 && x < 1e-3) return range(1e-6, 'µ')
  if ((unit === 'A' && x < 1) || (x >= 1e-3 && x < 0.1)) return range(1e-3, 'm')
  return range(1)
}

export function readMeter(
  c: Circuit,
  t: Topology,
  f: Frame,
  m: MeterState,
  paths: ReturnType<typeof meterPaths>,
) {
  const [from, to] = meterTerminals(m, paths)
  if (m.current) {
    const branch = paths.find((p) => p.id === m.branch)
    const amps =
      f.reading.amps[m.branch] ??
      (m.branch.startsWith('I:') && m.branch.slice(2) in f.drive ? 0 : undefined)
    const display = !branch
      ? 'Removed'
      : !f.cycle
        ? 'Power off'
        : amps === undefined
          ? '—'
          : format((m.flipped ? -1 : 1) * amps, 'A')
    return {
      display,
      mode: 'DC current',
      detail: branch ? `${from} → ${to}` : 'Choose a branch',
      branch,
    }
  }
  if (!from)
    return {
      display: 'Removed',
      mode: f.cycle ? 'DC voltage' : 'Resistance',
      detail: `${m.follow} · Choose a probe`,
    }
  if (f.cycle) {
    const a = potential(f.reading, t, from),
      b = potential(f.reading, t, to)
    return {
      display: a == null || b == null ? 'Floating' : format(a - b, 'V'),
      mode: 'DC voltage',
      detail: `${from} − ${to}`,
    }
  }
  try {
    const ohms = resistance(c, t, from, to)
    return {
      display: Number.isFinite(ohms) ? format(ohms, 'Ω') : 'Open',
      mode: 'Resistance',
      detail: ohms <= 30 ? 'Continuity' : ohms === Infinity ? 'No DC path' : 'Above 30 Ω',
    }
  } catch {
    return { display: '—', mode: 'Resistance', detail: 'Cannot resolve network' }
  }
}
