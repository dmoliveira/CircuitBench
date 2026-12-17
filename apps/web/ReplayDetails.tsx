import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { emptyFrame } from '../../packages/runtime/frame'
import { replayEngine, ticksPerSecond } from '../../packages/runtime/replay'
import { profiles, type Part } from '../../packages/topology'
import { ranges, setting } from './LiveControl'
import { circuitIdentity, inventory } from './inventory'
import { useDigest } from './useRevision'
import type { Recording } from './workspace'
import './replayDetails.css'

function position(p: Part, value = setting(p, emptyFrame)) {
  const range = ranges[p.kind]
  if (range) return `${value}${range.unit === '%' ? '' : ' '}${range.unit}`
  if (p.kind === 'button') return value ? 'Pressed' : 'Released'
  if (p.kind === 'toggle') return value ? 'Closed' : 'Open'
  if (p.kind === 'dip') return `1 ${value & 1 ? 'on' : 'off'} · 2 ${value & 2 ? 'on' : 'off'}`
  if (p.kind === 'encoder') return `Brush ${value}`
}

const pageSize = 8

export default function ReplayDetails({
  capture: { initial, end, events },
  image,
  imageHash,
}: {
  capture: Recording
  image: string
  imageHash: string
}) {
  const profile = profiles[initial.board]
  const { ledc, print, spi } = useMemo(() => replayEngine({ circuit: initial, image }), [initial, image])
  const wiring = useDigest(useMemo(() => circuitIdentity(initial), [initial]))
  const inputs = useMemo(
    () => new Map(initial.parts.filter((p) => position(p) !== undefined).map((p) => [p.id, p])),
    [initial],
  )
  const [page, select] = useState(1)
  const count = events.length
  const pages = Math.ceil(count / pageSize)
  const start = (page - 1) * pageSize
  const range = `${start + 1}–${Math.min(start + pageSize, count)} of ${count}`
  return (
    <section className="replayDetails" aria-label="Replay details">
      <strong>{profile.name}</strong> · {profile.engine} v{profile.version}
      {ledc && ` · ${ledc}`}
      {print && ` · ${print}`}
      {spi && ` · ${spi}`}
      <p>
        {inventory(initial)} · {profile.timeBase}
        <br />
        Ends at {profile.teaching ? 'teaching ' : ''}tick <b>{end}</b> ·{' '}
        <span>{ticksPerSecond / 1000} ticks/ms</span>
      </p>
      {inputs.size > 0 && (
        <div className="replayStart">
          <b>At reset</b>
          {[...inputs.values()].map((p) => (
            <span key={p.id}>
              {p.id} {position(p)}
            </span>
          ))}
        </div>
      )}
      {pages > 1 && (
        <div className="replayPages">
          <button aria-label="Previous inputs" disabled={page === 1} onClick={() => select(page - 1)}>
            <ChevronLeft />
          </button>
          <span role="status">{range}</span>
          <input
            type="range"
            aria-label="Input page"
            aria-valuetext={range}
            min={1}
            max={pages}
            value={page}
            onChange={(e) => select(+e.target.value)}
          />
          <button aria-label="Next inputs" disabled={page === pages} onClick={() => select(page + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
      {count ? (
        <table aria-label="Recorded inputs">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Tick</th>
              <th scope="col">Input</th>
              <th scope="col">Setting</th>
            </tr>
          </thead>
          <tbody>
            {events.slice(start, start + pageSize).map(({ id, cycle, value }, i) => (
              <tr key={start + i}>
                <th scope="row">{start + i + 1}</th>
                <td>{cycle}</td>
                <td>{id}</td>
                <td>{position(inputs.get(id)!, value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No control changes during this run.</p>
      )}
      <details>
        <summary>SHA-256 fingerprints</summary>
        Wiring
        <code>{wiring}</code>
        {profile.teaching ? 'Applied teaching sketch' : 'Application HEX'}
        <code>{imageHash}</code>
      </details>
    </section>
  )
}
