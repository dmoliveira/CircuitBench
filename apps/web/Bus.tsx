import { Binary, FileDown, ZoomIn, ZoomOut } from 'lucide-react'
import type { ReactNode } from 'react'
import type { Frame, Sample } from '../../packages/runtime'
import { series, signal, type Window } from '../../packages/instruments'
import { download } from './firmware'
import { tones } from './Scope'
import type { Transfer, TransferPick as Pick } from './useDecoders'

export function TransferPicker({
  label,
  transfers,
  pick,
  choose,
  clipped,
  save,
  defaultBit,
}: {
  label: string
  transfers: Transfer[]
  pick?: Pick
  choose: (value?: Pick) => void
  clipped: boolean
  save: () => string
  defaultBit: number
}) {
  return (
    <>
      <select
        aria-label={`${label} transfer`}
        value={pick?.start ?? ''}
        onChange={(e) =>
          choose(
            e.target.value ? { start: Number(e.target.value), byte: 0, bit: defaultBit } : undefined,
          )
        }
      >
        <option value="">
          Latest · {transfers.length}
          {clipped ? ' retained' : ''}
        </option>
        {pick && !transfers.some((t) => t.start === pick.start) && (
          <option value={pick.start}>Unavailable</option>
        )}
        {transfers.map((t) => (
          <option value={t.start} key={t.start}>
            {(t.start / 16000).toFixed(5)} ms · {t.fault ? '!' : `${t.words.length} B`}
          </option>
        ))}
      </select>
      <button
        disabled={!transfers.length}
        onClick={() => download(label === 'SPI' ? 'spi.csv' : 'i2c.csv', save(), 'text/csv')}
        title={`Export ${label} CSV`}
      >
        <FileDown /> CSV
      </button>
    </>
  )
}

export function BusStamp({
  children,
  detail,
  zoom,
  mark,
}: {
  children: ReactNode
  detail: boolean
  zoom: (on: boolean) => void
  mark?: () => void
}) {
  return (
    <div className="spiStamp busStamp">
      <span>{children}</span>
      <button
        title={detail ? 'Show the full transfer' : 'Zoom to the selected byte'}
        onClick={() => zoom(!detail)}
      >
        {detail ? <ZoomOut /> : <ZoomIn />}
        {detail ? 'All bytes' : 'Zoom byte'}
      </button>
      <button
        onClick={mark}
        disabled={!mark}
        title={mark ? 'Mark the sample tick on the logic analyser' : 'Pause to mark a sample'}
      >
        <Binary />
        Show on logic
      </button>
    </div>
  )
}

export function BusWave({
  f,
  label,
  pins,
  transfer,
  index,
  bit,
  detail,
  choose,
  conditions,
}: {
  f: Frame
  label: string
  pins: string[]
  transfer: Transfer
  index: number
  bit: number
  detail: boolean
  choose: (p: Pick) => void
  conditions?: { tick: number; name: string }[]
}) {
  const { start, end, words } = transfer
  // Use measured sample ticks. The controller can wait arbitrarily long
  // between bytes; those gaps should never determine the byte's scale.
  const samples = detail ? words[index]?.samples : undefined
  const left = samples?.[0].cycle ?? start
  const right = samples?.at(-1)?.cycle ?? end
  // Include a little more than half a clock on each side, without
  // expanding both margins when one of the clocks is stretched.
  const pad = (ticks: number) => Math.max(1, Math.round((2 * ticks) / 3))
  const margin = Math.max(1, Math.round((end - start) / 36))
  const before = words[index - 1]?.samples.at(-1)?.cycle ?? start
  const after = words[index + 1]?.samples[0].cycle ?? end
  const from = samples ? Math.max(before, left - pad(samples[1].cycle - left)) : start - margin
  const to = samples
    ? Math.min(after, right + pad(right - samples[samples.length - 2].cycle))
    : end + margin
  const w = { start: from, span: to - from, end: Math.min(f.cycle, to) }
  const points = (samples ? [words[index]] : words).flatMap((word, byte) =>
    word.samples.map(({ cycle }, n) => ({ cycle, byte: samples ? index : byte, n })),
  )
  const focus = samples ? `byte ${index + 1} of ${words.length}, ` : ''
  return (
    <TraceWave
      {...{ f, w, pins, points }}
      conditions={conditions?.filter(({ tick }) => tick >= w.start && tick <= w.end)}
      description={`Measured ${label} signals, ${focus}${points.length} samples. Use the byte and bit buttons to select an edge.`}
      highlight={(p) => (p.byte === index ? (p.n === bit ? 'selected' : 'related') : undefined)}
      pick={(p) => choose({ start, byte: p.byte, bit: p.n })}
    />
  )
}

export function TraceWave<T extends { cycle: number }>({
  f,
  traces,
  w,
  pins,
  points,
  description,
  highlight,
  pick,
  conditions,
}: {
  f: { trace: Sample[] }
  traces?: Record<string, Sample[]>
  w: Window
  pins: string[]
  points: T[]
  description: string
  highlight: (point: T) => 'selected' | 'related' | undefined
  pick: (point: T) => void
  conditions?: { tick: number; name: string }[]
}) {
  const x = (tick: number) => (1000 * (tick - w.start)) / w.span
  const lane = 100 / pins.length
  return (
    <div className="busGraph">
      <svg
        className="spiWave"
        viewBox="0 0 1000 100"
        preserveAspectRatio="none"
        role="img"
        aria-label={description}
        onClick={(e) => {
          if (!points.length) return
          const rect = e.currentTarget.getBoundingClientRect()
          const tick = w.start + (w.span * (e.clientX - rect.left)) / rect.width
          const best = points.reduce((a, b) =>
            Math.abs(b.cycle - tick) < Math.abs(a.cycle - tick) ? b : a,
          )
          pick(best)
        }}
      >
        {pins.slice(1).map((_, i) => (
          <path key={i} d={`M0 ${lane * (i + 1)}h1000`} stroke="#243335" />
        ))}
        {conditions?.map(({ tick }) => (
          <path key={tick} d={`M${x(tick)} 0v100`} stroke="#5ab197" vectorEffect="non-scaling-stroke" />
        ))}
        {points.map((point) => {
          const { cycle } = point
          const style = highlight(point)
          const selected = style === 'selected'
          return (
            <path
              key={cycle}
              d={`M${x(cycle)} 0v100`}
              vectorEffect="non-scaling-stroke"
              stroke={selected ? '#fff4bd' : style === 'related' ? '#6d827e' : '#344a49'}
              strokeWidth={selected ? 2 : 1}
              strokeDasharray={selected ? '' : '2 2'}
            />
          )
        })}
        {pins.map((pin, i) => (
          <path
            key={i}
            d={signal(series(traces?.[pin] ?? f.trace, w, { pin }), w, (i + 0.8) * lane, 0.6 * lane)}
            stroke={tones[i]}
            vectorEffect="non-scaling-stroke"
            strokeWidth="1.6"
            fill="none"
          />
        ))}
      </svg>
      {conditions?.map(({ tick, name }) => (
        <span key={tick} title={`${name} · tick ${tick}`} style={{ left: `${x(tick) / 10}%` }}>
          {name}
        </span>
      ))}
    </div>
  )
}
