import type { Circuit } from '../../packages/topology'

export function inventory({ parts, wires }: { parts: unknown[]; wires: unknown[] }) {
  return `${parts.length} part${parts.length === 1 ? '' : 's'} · ${wires.length} wire${wires.length === 1 ? '' : 's'}`
}

// Use the same wiring fingerprint on a result sheet and in Replay details.
// Layout, colours, live controls and instrument settings aren't revisions.
export function circuitIdentity({ board, parts, wires }: Circuit) {
  return JSON.stringify([
    board,
    parts.map(({ id, kind, value, pins }) => [id, kind, value, pins]),
    wires.map(({ id, pins }) => [id, pins]),
  ])
}
