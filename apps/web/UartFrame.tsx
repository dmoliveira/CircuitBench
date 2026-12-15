import { useState } from 'react'
import type { reconstruct } from '../../packages/instruments/serial'

type Packet = NonNullable<ReturnType<typeof reconstruct>>

// Offsets are relative to this start bit, not the firmware's UDR0 write.
export function UartFrame({ packet }: { packet: Packet }) {
  const { format, hex, frameUs, bitUs, symbols } = packet
  const [index, setIndex] = useState(0)
  const at = Math.min(index, symbols.length - 1)
  const { label, value } = symbols[at]
  const meaning =
    label[0] === 'D'
      ? `Data ${at - 1} · weight ${1 << (at - 1)}`
      : label === 'Start' || label === 'Stop'
        ? `${label} bit`
        : `${label} parity`
  const path = symbols.map(({ value }, i) => `V${value ? 4 : 32}H${i + 1}`).join('')
  return (
    <div className="uartFrame" role="group" aria-label={`Reconstructed ${format} frame for 0x${hex}`}>
      <div>
        <b>
          Reconstructed · {format} · 0x{hex}
        </b>
        <span>
          {bitUs} µs/bit · {frameUs} µs
        </span>
      </div>
      <div
        className="uartBits"
        onKeyDown={(e) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', ' '].includes(e.key)) return
          e.stopPropagation()
          if (e.key === ' ') return
          e.preventDefault()
          const next =
            e.key === 'Home'
              ? 0
              : e.key === 'End'
                ? symbols.length - 1
                : at + (e.key === 'ArrowLeft' ? -1 : 1)
          e.currentTarget.querySelectorAll('button')[next]?.focus()
        }}
        onKeyUp={(e) => {
          if (e.key === ' ') e.stopPropagation()
        }}
      >
        <svg aria-hidden="true" viewBox={`0 0 ${symbols.length} 36`} preserveAspectRatio="none">
          <path
            d={`M0 4${path}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        {symbols.map(({ label, value }, i) => (
          <button
            key={i}
            tabIndex={at === i ? 0 : -1}
            aria-pressed={at === i}
            aria-label={`${label} ${value}, ${i * bitUs} to ${(i + 1) * bitUs} microseconds`}
            onClick={() => setIndex(i)}
            onFocus={() => setIndex(i)}
          >
            <b>{value}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div>
        <span>
          {meaning} · {value ? 'HIGH' : 'LOW'}
        </span>
        <span>
          +{at * bitUs} → +{(at + 1) * bitUs} µs
        </span>
      </div>
    </div>
  )
}
