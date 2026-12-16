import type { Lesson } from '../lessons'
import { sockets, type Board, type Circuit, type Topology } from '../topology'
import { timeDivisions } from './measurement'

export type MeterState = {
  positive: string
  negative: string
  branch: string
  current: boolean
  flipped: boolean
  follow?: string
}

export type ScopeSetup = {
  // A missing lane still follows the lesson's component or supply.
  overrides?: [string, string][]
  additional?: string[]
  scale?: number
}

export type ProbeSetup = { meter?: MeterState; scope?: ScopeSetup }

export type ScopePairs = [[string, string], [string, string]]

// Scope, bench markers and worksheets must agree about the two terminals.
// Only suggestions follow components. A manual selection fixes both sockets
// on that channel through moves, lead reversals and Undo.
export function scopePairs(
  c: Circuit,
  t: Topology,
  defaults: ScopePairs,
  preset?: Lesson['scope'],
  overrides?: ScopeSetup['overrides'],
) {
  const pairs: ScopePairs = [...defaults]
  const target = preset?.across
  let across: typeof target
  if (target) {
    const part = c.parts.find((p) => p.id === target.part && p.pins.length === 2)
    // If the LED was removed, try the resistor, then a labelled board rail.
    const remaining = part ?? c.parts.find((p) => p.kind === 'resistor')
    pairs[target.channel] = remaining
      ? [remaining.pins[0], remaining.pins[1]]
      : [target.channel === 0 ? '5V' : '3V3', 'GND']
    if (remaining && !overrides?.[target.channel])
      across = { channel: target.channel, part: remaining.id }
    if (preset.feed) {
      const resistor = c.parts.find((p) => p.id === preset.feed && p.kind === 'resistor')
      const feed = resistor?.pins.find((pin) => !part?.pins.some((p) => t.net(p) === t.net(pin)))
      if (feed) {
        const supply = t.headers.find((h) => t.used.has(h.id) && t.net(h.id) === t.net(feed))
        pairs[0] = [supply?.id ?? feed, 'GND']
      }
    }
  }
  if (overrides?.[0]) pairs[0] = overrides[0]
  if (overrides?.[1]) pairs[1] = overrides[1]
  return { pairs, across }
}

// These are local instrument settings, separate from the circuit and its
// electrical history. Recover a usable bench even from an older or damaged
// preference. A removed component can be brought back by Undo.
export function restoreProbes(board: Board, { meter: m, scope: s }: ProbeSetup): ProbeSetup {
  const socket = (id: string) => typeof id === 'string' && Object.hasOwn(sockets[board], id)
  const branch = (id: string) =>
    typeof id === 'string' &&
    (/^[A-Z]{1,4}\d{1,5}(?:[A-G]|DP)?$/.test(id) || (id.startsWith('I:') && socket(id.slice(2))))
  const meter =
    m &&
    socket(m.positive) &&
    socket(m.negative) &&
    branch(m.branch) &&
    (m.follow === undefined || branch(m.follow)) &&
    typeof m.current === 'boolean' &&
    typeof m.flipped === 'boolean'
      ? m
      : undefined
  const scope: ScopeSetup = {}
  if (s?.scale !== undefined && timeDivisions.includes(s.scale)) scope.scale = s.scale
  if (Array.isArray(s?.overrides)) {
    for (let i = 0; i < 2; i++) {
      const pair = s.overrides[i]
      if (Array.isArray(pair) && socket(pair[0]) && socket(pair[1])) {
        scope.overrides ??= []
        scope.overrides[i] = [pair[0], pair[1]]
      }
    }
  }
  if (Array.isArray(s?.additional) && s.additional.length === 6 && [...s.additional].every(socket))
    scope.additional = s.additional
  return { meter, scope }
}
