import fixture from '../../fixtures/circuits/button.json'

export type Board = 'uno' | 'c3'
export const catalogue = {
  resistor: ['Resistor', 'R', 1000, 'Ω', 2],
  led: ['LED', 'LED', 2, 'V', 2],
  button: ['Pushbutton', 'SW', 0.1, 'Ω', 4],
  capacitor: ['Capacitor', 'C', 1, 'µF', 2],
  pot: ['Potentiometer', 'RV', 10000, 'Ω', 3],
  toggle: ['Toggle switch', 'S', 0.1, 'Ω', 2],
  ldr: ['Photoresistor', 'LDR', 10000, 'Ω', 2],
  ntc: ['Thermistor', 'NTC', 10000, 'Ω', 2],
  diode: ['Diode', 'D', 0.7, 'V', 2],
  rgb: ['RGB LED', 'RGB', 2, 'V', 4],
  dip: ['DIP switch', 'DS', 0.1, 'Ω', 4],
} as const
export type Kind = keyof typeof catalogue
export type Wire = { id: string; pins: string[]; colour: string; bends?: number[][] }
export type Part = {
  id: string
  kind: Kind
  pins: string[]
  value: number
  colour?: string
  setting?: number
}
export type Circuit = { board: Board; parts: Part[]; wires: Wire[] }
export type Socket = { id: string; x: number; y: number; z: number; strip: string; header: boolean }
export const buttonCircuit: Circuit = {
  board: 'uno',
  parts: fixture.parts as Part[],
  wires: fixture.wires,
}
export const profiles = {
  uno: { name: 'Arduino Uno R3', logic: 5, input: 'D2', output: 'D8', engine: 'AVR8js · 16 MHz' },
  c3: { name: 'ESP32-C3', logic: 3.3, input: 'IO5', output: 'IO4', engine: 'Teaching model' },
}
export const rows = 'abcdefghij'
export const pitch = 2.54
export const breadX = 46
export const unoX = -80
// Top-left PCB origin in mm. Physical header positions from UNO-TH_Rev3e.
function anchors(board: Board) {
  const sockets: Record<string, Socket> = Object.create(null)
  function header(labels: string, x: number, y: number, vertical = false) {
    labels.split(' ').forEach((id, i) => {
      const strip = id.startsWith('GND')
        ? 'GND'
        : id === 'SCL'
          ? 'A5'
          : id === 'SDA'
            ? 'A4'
            : id === 'IOREF' || id === '5V2'
              ? '5V'
              : id === '3V32'
                ? '3V3'
                : id
      sockets[id] = {
        id,
        x: x + (vertical ? 0 : i * pitch),
        y: y + (vertical ? i * pitch : 0),
        z: 10,
        strip,
        header: true,
      }
    })
  }
  if (board === 'uno') {
    header('SCL SDA AREF GND D13 D12 D11 D10 D9 D8', unoX + 18.796, -24.13)
    header('D7 D6 D5 D4 D3 D2 D1 D0', unoX + 45.72, -24.13)
    header('NC IOREF RESET 3V3 5V GND2 GND3 VIN', unoX + 27.94, 24.13)
    header('A0 A1 A2 A3 A4 A5', unoX + 50.8, 24.13)
  } else {
    header('GND 3V3 3V32 IO2 IO3 GND2 RESET GND3 IO0 IO1 IO10 GND4 5V 5V2 GND5', -56, -16, true)
    header('GND6 TX RX GND7 IO9 IO8 GND8 IO7 IO6 IO5 IO4 GND9 IO18 IO19 GND10', -33.14, -16, true)
  }
  for (let n = 1; n <= 30; n++) {
    const x = breadX + (n - 15.5) * pitch
    function hole(row: string, y: number, strip: string) {
      const id = row + n
      sockets[id] = { id, x, y: y * pitch, z: 5, strip, header: false }
    }
    ;[...rows].forEach((row, i) => hole(row, i - 5.5 + (i < 5 ? -1 : 1), (i < 5 ? 'a' : 'f') + n))
    if (n % 6 !== 0)
      ['T+', 'T-', 'B+', 'B-'].forEach((row, i) =>
        hole(row, [-9, -8, 8, 9][i], row + (n <= 15 ? '1' : '16')),
      )
  }
  return sockets
}
export const sockets = { uno: anchors('uno'), c3: anchors('c3') }

export function compile(c: Circuit) {
  const holes = sockets[c.board]
  if (
    !holes ||
    !Array.isArray(c.parts) ||
    !Array.isArray(c.wires) ||
    c.parts.length > 48 ||
    c.wires.length > 128
  )
    throw Error('Invalid or oversized bench')
  const parent = new Map<string, string>()
  const root = (id: string): string => (parent.has(id) ? root(parent.get(id)!) : id)
  function net(id: string) {
    return root(holes[id]?.strip ?? id)
  }
  function join(a: string, b: string) {
    const [lo, hi] = [net(a), net(b)].sort()
    if (lo !== hi) parent.set(hi, lo)
  }
  const used = new Map<string, string>(),
    ids = new Set<string>()
  for (const p of [...c.parts, ...c.wires]) {
    if (!/^[A-Z]{1,4}\d{1,5}$/.test(p.id) || ids.has(p.id) || !Array.isArray(p.pins))
      throw Error('Invalid or duplicate part ID')
    ids.add(p.id)
    if (p.colour !== undefined && !/^#[a-f0-9]{6}$/i.test(p.colour)) throw Error('Invalid colour')
    for (const pin of p.pins) {
      if (typeof pin !== 'string' || !holes[pin]) throw Error(`No socket ${pin} on this board`)
      if (used.has(pin)) throw Error(`${pin} already holds ${used.get(pin)}`)
      used.set(pin, p.id)
    }
  }
  for (const w of c.wires) {
    if (
      w.pins.length !== 2 ||
      !w.colour ||
      (w.bends &&
        (!Array.isArray(w.bends) ||
          w.bends.length > 12 ||
          w.bends.some(
            (p) =>
              !Array.isArray(p) ||
              p.length !== 2 ||
              p.some((v) => !Number.isFinite(v) || Math.abs(v) > 200),
          )))
    )
      throw Error('Invalid jumper')
    join(w.pins[0], w.pins[1])
  }
  for (const p of c.parts) {
    if (
      !Object.hasOwn(catalogue, p.kind) ||
      p.pins.length !== catalogue[p.kind][4] ||
      p.pins.some((id) => holes[id].header) ||
      !Number.isFinite(p.value) ||
      p.value < 0.001 ||
      p.value > 1e8 ||
      (p.setting !== undefined && (!Number.isFinite(p.setting) || Math.abs(p.setting) > 1e5))
    )
      throw Error(`Invalid ${p.id} footprint or value`)
    if (p.kind === 'button') {
      join(p.pins[0], p.pins[1])
      join(p.pins[2], p.pins[3])
    }
  }
  const groups: Record<string, string[]> = {}
  for (const id of Object.keys(holes)) (groups[net(id)] ??= []).push(id)
  return { net, groups, used, holes, headers: Object.values(holes).filter((s) => s.header) }
}
export type Topology = ReturnType<typeof compile>

export function footprint(id: string, kind: Kind, angle = 0) {
  const r = rows.indexOf(id[0]),
    n = Number(id.slice(1))
  const pads =
    kind === 'button' || kind === 'dip'
      ? [
          [0, 0],
          [0, 1],
          [3, 0],
          [3, 1],
        ]
      : kind === 'pot'
        ? [
            [0, 0],
            [2, 0],
            [4, 0],
          ]
        : kind === 'rgb'
          ? [
              [0, 0],
              [1, 0],
              [2, 0],
              [3, 0],
            ]
          : [
              [0, 0],
              [kind === 'resistor' || kind === 'diode' ? 6 : 2, 0],
            ]
  return pads.map(([x, y]) => {
    for (let i = 0; i < angle; i++) [x, y] = [-y, x]
    return (rows[r + y] ?? '?') + (n + x)
  })
}
export function component(c: Circuit, kind: Kind, pins: string[]): Part {
  const [, prefix, value] = catalogue[kind]
  let i = 1
  while (c.parts.some((p) => p.id === prefix + i)) i++
  return { id: prefix + i, kind, value, pins }
}
