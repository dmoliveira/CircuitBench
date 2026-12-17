import type { Part } from '../../packages/topology'
import { ranges } from './LiveControl'

type Props = {
  part: Part
  value: number
  values?: number[]
  set: (id: string, n: number) => void
}

export function Presets({ part, value, values, set }: Props) {
  const range = ranges[part.kind]!
  return (
    <div className="tagList" role="group" aria-label={`${part.id} presets · ${range.unit}`}>
      {(values ?? range.presets).map((n) => (
        <button
          key={n}
          aria-label={`Set ${n} ${range.unit}`}
          aria-pressed={value === n}
          onClick={() => set(part.id, n)}
        >
          {n}
        </button>
      ))}
    </div>
  )
}
