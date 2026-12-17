import { type Board, type Circuit, type Part, type Topology, profiles } from '../topology'
import { displayPaths, isDigit, displayLegs } from '../topology/digit'
import { contacts } from '../topology/encoder'

export type Level = 0 | 1 | 'X' | 'Z'
export type Driver = 0 | 1 | 'pull' | 'Z' | 'open'
export type Inputs = Record<string, number>
// Probe targets are physical sockets, never union-find roots or labels
// parsed out of a warning. Branch IDs follow the signed current convention.
export type Diagnostic = {
  code:
    | 'SAME_STRIP'
    | 'SHARED_NET'
    | 'OPEN_CONTACT'
    | 'OPEN_COMMON'
    | 'COMMON_POLARITY'
    | 'FLOATING_SEGMENT'
    | 'CURRENT_RANGE'
    | 'DOMAIN_MISMATCH'
    | 'DRIVE_CONFLICT'
    | 'REVERSE_BIAS'
    | 'OPEN_RETURN'
    | 'FLOATING_INPUT'
    | 'INDETERMINATE'
    | 'ADC_FLOATING'
    | 'SPI_SAMPLE'
    | 'IC_STATE'
    | 'DUPLICATE_ADDRESS'
  message: string
  // An informational measurement can explain X without reporting a fault.
  advisory?: string
  pins: [string, string]
  branch?: string
  sampleTick?: number
}
export type Reading = {
  volts: Record<string, number | null>
  amps: Record<string, number>
  logic: Record<string, Level>
  diagnostics: Diagnostic[]
  faults: string[]
  residual: number
}
export function diagnosed(
  values: Omit<Reading, 'diagnostics' | 'faults'>,
  diagnostics: Diagnostic[],
): Reading {
  // Keep actionable faults first, including IC and ADC issues appended by
  // the runtime. The ordinary case needs no extra sorting or copying.
  const faults: string[] = []
  for (const d of diagnostics) if (!d.advisory) faults.push(d.message)
  if (faults.length && faults.length < diagnostics.length)
    diagnostics = [...diagnostics.filter((d) => !d.advisory), ...diagnostics.filter((d) => d.advisory)]
  return { ...values, diagnostics, faults }
}
export const blank = diagnosed({ volts: {}, amps: {}, logic: {}, residual: 0 }, [])

// Both teaching DIP-8 parts share the supply pins and require direct rails.
export function supplyFault(part: Part, t: Topology, board: Board) {
  const [, , vcc, gnd] = part.pins
  const rail = board === 'uno' ? '5V' : '3V3'
  if (t.net(vcc) !== t.net(rail) || t.net(gnd) !== t.net('GND'))
    return `Connect VCC directly to ${rail} and GND to ground.`
}
type Branch = { a: string; b: string; g: number; offset: number }
type Path = Branch & { id: string; from: string; to: string }

export const outputOhms = 25
export const ledOhms = 10
export const rgbKnees = (red: number) => [red, 2.9, 3.1]
export function segments(resistance: number, wiper = 50) {
  const fraction = Math.max(0, Math.min(1, wiper / 100))
  return [Math.max(1, resistance * (1 - fraction)), Math.max(1, resistance * fraction)]
}

// The powered solver and unpowered ohmmeter must see exactly the same
// contact settings, sensor curves and potentiometer end stops.
function resistivePaths(
  { id, kind, pins: [a, b, d, e], value, setting }: Part,
  input: Inputs,
  branch: (id: string, a: string, b: string, r: number) => void,
) {
  const x = input[id] ?? setting
  switch (kind) {
    case 'resistor':
      branch(id, a, b, value)
      break
    case 'button':
    case 'toggle':
      if (x) branch(id, a, kind === 'button' ? d : b, value)
      break
    case 'dip':
      if ((x ?? 0) & 1) branch(id, a, b, value)
      if ((x ?? 0) & 2) branch(id + 'B', d, e, value)
      break
    case 'encoder': {
      const mask = contacts(x)
      if (mask & 1) branch(id, a, b, value)
      if (mask & 2) branch(id + 'B', d, b, value)
      break
    }
    case 'pot': {
      const [first, second] = segments(value, x)
      branch(id, a, b, first)
      branch(id + 'B', b, d, second)
      break
    }
    case 'ldr':
      branch(id, a, b, value * Math.pow(Math.max(0.1, x ?? 10) / 10, -0.7))
      break
    case 'ntc':
      branch(id, a, b, value * Math.exp(3950 * (1 / (273.15 + (x ?? 25)) - 1 / 298.15)))
      break
  }
}

// Partial-pivot Gaussian elimination. Fixed-voltage rows are eliminated during stamping.
function eliminate(m: Float64Array[]) {
  const n = m.length
  for (let k = 0; k < n; k++) {
    let pivot = k
    for (let i = k + 1; i < n; i++) if (Math.abs(m[i][k]) > Math.abs(m[pivot][k])) pivot = i
    ;[m[k], m[pivot]] = [m[pivot], m[k]]
    const d = m[k][k]
    if (!d || !Number.isFinite(d))
      throw Error('Singular circuit; inspect the reference and component values.')
    for (let i = k + 1; i < n; i++) {
      if (!m[i][k]) continue
      const f = m[i][k] / d
      for (let j = k + 1; j <= n; j++) m[i][j] -= f * m[k][j]
    }
  }
  const result = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let v = m[i][n]
    for (let j = i + 1; j < n; j++) v -= m[i][j] * result[j]
    result[i] = v / m[i][i]
    if (!Number.isFinite(result[i])) throw Error('Non-finite node potential')
  }
  return result
}

// Only branches conducting in this active set establish an absolute reference.
function linear(fixed: Record<string, number>, paths: Branch[]) {
  const known = new Set(Object.keys(fixed))
  let grew = true
  while (grew) {
    grew = false
    for (const { a, b } of paths)
      if (known.has(a) !== known.has(b)) {
        known.add(a)
        known.add(b)
        grew = true
      }
  }
  const nodes = [...known].filter((x) => fixed[x] === undefined)
  const index = new Map(nodes.map((x, i) => [x, i]))
  const n = nodes.length,
    m = nodes.map(() => new Float64Array(n + 1))
  for (const { a, b, g, offset } of paths) {
    const ia = index.get(a),
      ib = index.get(b)
    if (ia !== undefined) {
      m[ia][ia] += g
      if (ib !== undefined) m[ia][ib] -= g
      m[ia][n] += g * (offset + (fixed[b] ?? 0))
    }
    if (ib !== undefined) {
      m[ib][ib] += g
      if (ia !== undefined) m[ib][ia] -= g
      m[ib][n] += g * (-offset + (fixed[a] ?? 0))
    }
  }
  const solution = eliminate(m)
  const v = { ...fixed }
  nodes.forEach((x, i) => (v[x] = solution[i]))
  return { v, nodes }
}

// Normalise a small-signal DC test to a unit drop. Board supplies and
// drivers are disconnected; capacitors and diode junctions are open.
export function resistance(c: Circuit, t: Topology, positive: string, negative: string) {
  const high = t.net(positive),
    low = t.net(negative)
  if (high === low) return 0
  const paths: Branch[] = []
  const add = (_id: string, from: string, to: string, r: number) => {
    const a = t.net(from),
      b = t.net(to)
    if (a !== b) paths.push({ a, b, g: 1 / r, offset: 0 })
  }
  for (const part of c.parts) resistivePaths(part, {}, add)
  const { v } = linear({ [high]: 1, [low]: 0 }, paths)
  // Sum into the zero terminal to avoid subtracting nearly equal voltages
  // at the source when the first contact has a very small resistance.
  let amps = 0
  for (const { a, b, g } of paths) {
    if (a === low) amps += g * v[b]
    if (b === low) amps += g * v[a]
  }
  return amps > 0 ? 1 / amps : Infinity
}

export function solve(
  c: Circuit,
  t: Topology,
  drive: Record<string, Driver>,
  input: Inputs = {},
  history: Inputs = {},
  dt = 1e-5,
  outputs?: Record<string, Driver>,
): Reading {
  const { net } = t,
    supply = profiles[c.board].logic
  const fixed: Record<string, number> = {},
    strong: Record<string, number> = {},
    conflict = new Set<string>()
  const paths: Path[] = [],
    diodes: Path[] = [],
    issues: Diagnostic[] = []
  const branch = (id: string, from: string, to: string, r: number, offset = 0, diode = false) => {
    if (!Number.isFinite(r) || r <= 0) throw Error(`${id}: resistance must be positive`)
    ;(diode ? diodes : paths).push({ id, from, to, a: net(from), b: net(to), g: 1 / r, offset })
  }
  function bypass(id: string, a: string, b: string, hint: string, branch = id) {
    if (net(a) !== net(b)) return
    const strip = t.holes[a].strip === t.holes[b].strip
    issues.push({
      code: strip ? 'SAME_STRIP' : 'SHARED_NET',
      message: `${id} · ${strip ? 'Same strip' : 'Same net'}. ${hint}`,
      pins: [a, b],
      branch,
    })
  }
  for (const [id, v] of [
    ['GND', 0],
    ['5V', 5],
    ['3V3', 3.3],
  ] as const) {
    const k = net(id)
    if (k in fixed) throw Error(`Supply short at ${id}. Disconnect the bridge before running.`)
    fixed[k] = strong[k] = v
  }
  function output(pin: string, d: Driver, id: string) {
    if (d === 'Z' || d === 'open') return
    const k = net(pin),
      v = d === 0 ? 0 : supply
    if (d !== 'pull') {
      if (k in strong && strong[k] !== v) conflict.add(k)
      strong[k] = v
    }
    // A legacy diode can be named D8 as well. Driver and component
    // currents must stay distinct even when they share a printed label.
    branch(id, pin, 'GND', d === 'pull' ? 30000 : outputOhms, v)
  }
  for (const [pin, d] of Object.entries(drive)) output(pin, d, `I:${pin}`)
  for (const part of c.parts) {
    const {
      id,
      pins: [a, b, d, e],
      kind,
      value,
    } = part
    if (kind === 'cb8' || kind === 'cbt' || isDigit(kind)) {
      const strips = part.pins.map((pin) => t.holes[pin].strip)
      const repeated = strips.findIndex((strip, i) => strips.indexOf(strip) !== i)
      if (repeated >= 0)
        issues.push({
          code: 'SAME_STRIP',
          message: `${id} · Pins share a strip. Seat the chip across the centre gap.`,
          pins: [part.pins[strips.indexOf(strips[repeated])], part.pins[repeated]],
        })
      if (isDigit(kind)) {
        for (const die of displayPaths(part)) branch(die.id, die.from, die.to, 10, value, true)
      } else output(part.pins[5], outputs?.[id] ?? 'Z', id)
      continue
    }
    if (kind === 'encoder') {
      if (net(a) === net(d))
        issues.push({
          code: 'SHARED_NET',
          message: `${id} · A and B share a net. Direction is ambiguous.`,
          pins: [a, d],
        })
      if (net(a) === net(b) || net(d) === net(b))
        issues.push({
          code: 'SHARED_NET',
          message: `${id} · A contact is bypassed. Use separate strips for A, COM and B.`,
          pins: [net(a) === net(b) ? a : d, b],
        })
      // A floating common can appear high through either closed contact.
      // Diagnose isolated leads from connectivity, independently of phase.
      for (const [i, pin] of part.pins.entries()) {
        const n = net(pin)
        if (
          !t.groups[n].some((k) => t.holes[k].header) &&
          !c.parts.some((other) => other !== part && other.pins.some((k) => net(k) === n))
        )
          issues.push({
            code: 'OPEN_CONTACT',
            message: `${id} · Open ${['A', 'COM', 'B'][i]} at ${pin}. Check the jumper.`,
            pins: [pin, 'GND'],
          })
      }
    } else if (kind === 'dip') {
      bypass(`${id}.1`, a, b, 'Switch 1 is bypassed.', id)
      bypass(`${id}.2`, d, e, 'Switch 2 is bypassed.', id + 'B')
    } else bypass(id, a, kind === 'button' ? d : b, 'Separate the two contacts.')
    switch (kind) {
      case 'led':
      case 'diode':
        branch(id, a, b, kind === 'led' ? ledOhms : 2, value, true)
        break
      case 'rgb': {
        const [red, green, blue] = rgbKnees(value)
        branch(id, a, b, ledOhms, red, true)
        branch(id + 'G', d, b, ledOhms, green, true)
        branch(id + 'B', e, b, ledOhms, blue, true)
        break
      }
      case 'capacitor':
        branch(id, a, b, dt / (value * 1e-6), history[id] ?? 0)
        break
      default:
        resistivePaths(part, input, branch)
    }
  }
  // Start conducting so that series strings with a floating middle can turn on.
  let active = diodes
  for (let iteration = 0; iteration < 32; iteration++) {
    const all = paths.concat(active)
    const { v, nodes } = linear(fixed, all)
    const next = diodes.filter((p) => v[p.a] - v[p.b] - p.offset > 1e-10)
    if (next.length !== active.length || next.some((p, i) => p !== active[i])) {
      active = next
      continue
    }
    const balance: Inputs = {},
      amps: Inputs = {},
      volts: Reading['volts'] = {},
      logic: Reading['logic'] = {}
    // Keep every physical branch in traces when a contact opens or a die
    // stops conducting, including the secondary channels of a package.
    for (const p of c.parts) {
      if (isDigit(p.kind)) {
        const common = v[net(p.pins[2])]
        const floating: number[] = []
        displayLegs.forEach((name, index) => {
          if (name === 'COM') return
          amps[p.id + name.toUpperCase()] = 0
          if (v[net(p.pins[index])] === undefined) floating.push(index)
        })
        if (common === undefined)
          issues.push({
            code: 'OPEN_COMMON',
            message: `${p.id} · Open common. Connect pin 3 or 8 to ${p.kind === 'digitCA' ? 'the supply' : 'ground'}.`,
            pins: [p.pins[2], 'GND'],
          })
        else if (common === (p.kind === 'digitCA' ? 0 : supply))
          issues.push({
            code: 'COMMON_POLARITY',
            message: `${p.id} · Common polarity is reversed. Check the display type.`,
            pins: [p.pins[2], 'GND'],
          })
        else if (floating.length)
          issues.push({
            code: 'FLOATING_SEGMENT',
            message: `${p.id} · Floating segment: ${floating.map((i) => `${displayLegs[i]} (${p.pins[i]})`).join(', ')}. Check the series resistor and jumper.`,
            pins: [p.pins[floating[0]], 'GND'],
            branch: p.id + displayLegs[floating[0]].toUpperCase(),
          })
        continue
      }
      amps[p.id] = 0
      if (p.kind === 'dip' || p.kind === 'rgb' || p.kind === 'encoder') amps[p.id + 'B'] = 0
      if (p.kind === 'rgb') amps[p.id + 'G'] = 0
    }
    for (const { id, a, b, g, offset, from, to } of all) {
      const i = v[a] === undefined ? 0 : g * (v[a] - v[b] - offset)
      amps[id] = i
      balance[a] = (balance[a] ?? 0) + i
      balance[b] = (balance[b] ?? 0) - i
      if (Math.abs(i) > 0.020001)
        issues.push({
          code: 'CURRENT_RANGE',
          message: `${id.replace(/^I:/, '')} · ${Math.abs(i * 1000).toFixed(1)} mA outside the 20 mA teaching range.`,
          pins: [from, to],
          branch: id,
        })
    }
    const residual = Math.max(0, ...nodes.map((k) => Math.abs(balance[k] ?? 0)))
    if (!Number.isFinite(residual) || residual > 1e-7)
      throw Error(`KCL residual ${residual} A; reduce the component range.`)
    const low = c.board === 'uno' ? 0.3 : 0.25,
      high = c.board === 'uno' ? 0.6 : 0.75
    for (const pin of [...t.headers.map((s) => s.id), ...t.used.keys()]) {
      const k = net(pin),
        u = v[k]
      volts[pin] = u ?? null
      logic[pin] = conflict.has(k)
        ? 'X'
        : u === undefined
          ? 'Z'
          : u <= low * supply
            ? 0
            : u >= high * supply
              ? 1
              : 'X'
      if (t.holes[pin].header && pin in drive && u > supply + 0.1)
        issues.push({
          code: 'DOMAIN_MISMATCH',
          message: `${pin} · Voltage exceeds the ${supply} V logic domain.`,
          pins: [pin, 'GND'],
        })
    }
    for (const k of conflict) {
      const drivers = paths.filter(
        (p) =>
          p.a === k &&
          (p.id === `I:${p.from}`
            ? typeof drive[p.from] === 'number'
            : typeof outputs?.[p.id] === 'number'),
      )
      const sources = drivers.map((p) => (p.id.startsWith('I:') ? p.from : `${p.id} (${p.from})`))
      for (const rail of ['GND', '5V', '3V3']) if (net(rail) === k) sources.push(rail)
      issues.unshift({
        code: 'DRIVE_CONFLICT',
        message: `Drive conflict · ${sources.join(', ')} have opposing drivers.`,
        pins: [drivers[0].from, 'GND'],
        branch: drivers[0].id,
      })
    }
    for (const p of diodes) {
      if (v[p.a] - v[p.b] < -0.2)
        issues.push({
          code: 'REVERSE_BIAS',
          message: `${p.id} · Reverse bias. Check the anode and cathode.`,
          pins: [p.from, p.to],
          branch: p.id,
        })
      if (v[p.a] > p.offset && v[p.b] === undefined)
        issues.push({
          code: 'OPEN_RETURN',
          message: `${p.id} · Open return. Where can the current return?`,
          pins: [p.from, p.to],
          branch: p.id,
        })
    }
    for (const { id } of t.headers) {
      if (drive[id] !== 'Z' || !t.used.has(id) || typeof logic[id] !== 'string') continue
      if (logic[id] === 'X' && profiles[c.board].adc.pins.includes(id) && !conflict.has(net(id))) {
        issues.push({
          code: 'INDETERMINATE',
          pins: [id, 'GND'],
          message: `${id} · Valid analogue reading`,
          advisory: `The ADC can sample this voltage. It lies between the digital low and high thresholds (${Number((low * supply).toFixed(3))} V and ${Number((high * supply).toFixed(3))} V), so the bit is unknown (X). Digital sampling holds the last bit, initially 0.`,
        })
      } else {
        issues.push({
          code: logic[id] === 'Z' ? 'FLOATING_INPUT' : 'INDETERMINATE',
          pins: [id, 'GND'],
          message: `${id} · ${logic[id] === 'Z' ? 'Floating input' : 'Indeterminate input'}. Sampling holds the last bit (initially 0).`,
        })
      }
    }
    return diagnosed({ volts, amps, logic, residual }, issues)
  }
  throw Error('Diode network did not converge in 32 iterations. Check polarity and series resistance.')
}
export function potential(reading: Reading, t: Topology, id: string) {
  const key = t.net(id)
  return (
    reading.volts[id] ??
    reading.volts[t.groups[key]?.find((s) => reading.volts[s] != null) ?? ''] ??
    null
  )
}
export function commitCapacitors(c: Circuit, r: Reading, h: Inputs) {
  for (const p of c.parts)
    if (p.kind === 'capacitor') {
      const [a, b] = p.pins.map((k) => r.volts[k])
      if (a !== null && b !== null) h[p.id] = a - b
    }
}
