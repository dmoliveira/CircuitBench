import { sockets, type Board } from '../topology'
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
