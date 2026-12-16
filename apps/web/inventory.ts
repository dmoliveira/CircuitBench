export function inventory({ parts, wires }: { parts: unknown[]; wires: unknown[] }) {
  return `${parts.length} part${parts.length === 1 ? '' : 's'} · ${wires.length} wire${wires.length === 1 ? '' : 's'}`
}
