import { useState } from 'react'
import { Activity, ChevronLeft, ChevronRight, Cpu, FileDown } from 'lucide-react'
import type { Conversion } from '../../packages/board-uno/adc'
import type { Frame } from '../../packages/runtime'
import { adcCsv, conversion, holdTrace } from '../../packages/instruments/adc'
import { download } from './firmware'

type Props = {
  f: Frame
  selected?: number
  choose: (index?: number) => void
  mark?: (interval: boolean) => void
  expanded: boolean
}

export default function Adc({ f, selected, choose, mark, expanded }: Props) {
  const last = f.adcDropped + f.adc.length
  const first = f.adcDropped + 1
  const index = selected ?? last
  const sample = conversion(f, selected)
  if (!last)
    return (
      <div className="adcInstrument adcIdle">
        <Cpu />
        <div>
          <strong>Uno · 10-bit ADC</strong>
          <p>
            {f.cycle ? 'Waiting for a manual conversion on A0–A5.' : 'Run or step to capture a sample.'}
          </p>
          <p>Use analogRead(A0) to turn a voltage into a code from 0 to 1023.</p>
        </div>
      </div>
    )
  return (
    <div className="adcInstrument">
      <div className="adcHistory">
        <button title="Previous ADC sample" disabled={index <= first} onClick={() => choose(index - 1)}>
          <ChevronLeft />
        </button>
        <strong>
          #{index} / {last}
        </strong>
        {sample && sample.cycle <= f.changeTick && (
          <small title="This voltage was held before the latest input or wiring change.">
            Before last change
          </small>
        )}
        <button
          title="Next ADC sample"
          disabled={index >= last}
          onClick={() => choose(Math.max(first, index + 1))}
        >
          <ChevronRight />
        </button>
        <input
          type="range"
          aria-label="ADC sample number"
          min={first}
          max={last}
          value={Math.max(index, first)}
          disabled={first === last}
          onChange={(e) => choose(+e.target.value)}
        />
        {f.adcDropped > 0 && <small>{f.adcDropped} older samples outside history</small>}
        <button aria-pressed={selected === undefined} onClick={() => choose()}>
          Latest
        </button>
        <button
          title="Export ADC CSV"
          onClick={() => download('adc.csv', adcCsv(f), 'text/csv;charset=utf-8')}
        >
          <FileDown />
        </button>
      </div>
      {sample ? (
        <>
          <div className="adcPanels">
            <CodeWord s={sample} />
            <Timing s={sample} mark={mark} f={f} />
          </div>
          {expanded && sample.voltage !== null && <Transfer s={sample} />}
        </>
      ) : (
        <p className="fault">
          This sample has left the capture history. Choose Latest or move the slider.
        </p>
      )}
    </div>
  )
}

const weights = Array.from({ length: 10 }, (_, i) => 1 << (9 - i))

function CodeWord({ s }: { s: Conversion }) {
  const [bit, setBit] = useState<number>()
  const step = s.reference / 1024
  const floating = s.voltage === null
  const outside = s.voltage !== null && (s.voltage < 0 || s.voltage > s.reference)
  const ones = weights.filter((w) => s.code & w)
  const sum =
    ones.length > 1
      ? `${ones.join(' + ')} = `
      : ones.length
        ? `Only bit ${Math.log2(s.code)} set → `
        : 'All bits clear → '
  const bin =
    s.code === 1023
      ? `${(s.code * step).toFixed(6)} ≤ V ≤ ${s.reference} V · top code`
      : `${(s.code * step).toFixed(6)} ≤ V < ${((s.code + 1) * step).toFixed(6)} V`
  return (
    <div className="adcWord">
      <div className="adcResult">
        <b>{s.pin}</b>
        <strong>{s.voltage === null ? 'Floating' : `${s.voltage.toFixed(6)} V`}</strong>
        <span>→</span>
        <strong>{s.code}</strong>
        <span>{floating ? 'fallback' : '/ 1023'}</span>
      </div>
      <div className="adcBits" role="group" aria-label="10-bit ADC result">
        {weights.map((weight, i) => {
          const n = 9 - i
          const value = s.code & weight ? 1 : 0
          return (
            <button
              key={n}
              aria-label={`Bit ${n}: ${value}, weight ${weight}`}
              aria-pressed={bit === n}
              className={value ? 'set' : ''}
              onClick={() => setBit(bit === n ? undefined : n)}
            >
              {value}
              <small>{weight}</small>
            </button>
          )
        })}
      </div>
      <div className="adcSum">
        {floating ? 'Fallback · ' : ''}
        {sum}
        <b>{s.code}</b>
      </div>
      <div className="adcBin">
        {bit !== undefined
          ? `Bit ${bit} · ${(s.code >> bit) & 1} × ${1 << bit} = ${s.code & (1 << bit)} counts`
          : floating
            ? 'Last valid code on this pin, initially 0'
            : outside
              ? `Outside 0–${s.reference} V · saturated at ${s.code}`
              : `Bin ${s.code} · ${bin}`}
      </div>
    </div>
  )
}

function Timing({ s, mark, f }: { s: Conversion; mark: Props['mark']; f: Frame }) {
  const stamps = [s.request, s.cycle, s.ready]
  const unit = s.ready >= 160000 ? 'ms' : 'µs'
  const changed = !mark && f.paused && holdTrace(f, s) === 'changed'
  const reason = !f.paused
    ? 'Pause to mark the sample'
    : changed
      ? 'Voltage changed on the hold tick. Scope shows the last state.'
      : 'Matching trace unavailable'
  return (
    <div className="adcTiming">
      <div className="adcConfig">
        <b>{s.first ? 'First' : 'Normal'}</b>
        <span>{16000 / s.prescaler} kHz</span>
        <span>Vref {s.reference} V</span>
        <span>LSB {((s.reference * 1000) / 1024).toFixed(3)} mV</span>
      </div>
      <div className="adcStamps">
        {stamps.map((n, i) => (
          <span key={i} title={`${n} ticks`}>
            {['Request', 'Hold', 'Ready'][i]}
            <strong>
              {(n / (unit === 'ms' ? 16000 : 16)).toFixed(unit === 'ms' ? 4 : 2)} {unit}
            </strong>
          </span>
        ))}
      </div>
      <div className="adcActions">
        <button
          disabled={!mark}
          title={mark ? `Mark ${s.pin} hold on scope` : reason}
          onClick={() => mark?.(false)}
        >
          <Activity /> Mark hold
        </button>
        <button
          disabled={!mark}
          title={mark ? 'Measure from hold to result on scope' : reason}
          onClick={() => mark?.(true)}
        >
          Hold → ready
        </button>
        {!mark && (
          <small>{changed ? 'Changed at hold' : f.paused ? 'Trace unavailable' : 'Pause first'}</small>
        )}
      </div>
    </div>
  )
}

// Five adjacent bins, bounded by the two rails. Use the original unrounded
// voltage to position the dot, including samples just below a transition.
function Transfer({ s }: { s: Conversion }) {
  const left = Math.max(0, Math.min(1019, s.code - 2))
  const step = s.reference / 1024
  const offset = s.code - left
  const x = Math.max(0, Math.min(500, (s.voltage! / step - left) * 100))
  const y = 90 - offset * 20
  return (
    <div
      className="adcTransfer"
      role="img"
      aria-label={`ADC transfer curve, codes ${left} to ${left + 4}, sample in bin ${s.code}`}
    >
      <div>
        <svg viewBox="0 0 500 100" preserveAspectRatio="none" aria-hidden="true">
          <rect x={offset * 100} width={100} height={100} fill="#7ae5c11a" />
          <path
            d="M0 90h100v-20h100v-20h100v-20h100v-20h100"
            stroke="#7ae5c1"
            strokeWidth="2"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={`M${x} 100V${y}H0`}
            stroke="#ffc05e"
            strokeDasharray="4 3"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        </svg>
        <i style={{ left: `${x / 5}%`, top: `${y}%` }} />
        {Array.from({ length: 5 }, (_, i) => (
          <span key={i} style={{ left: `${10 + 20 * i}%`, top: `${90 - 20 * i}%` }}>
            {left + i}
          </span>
        ))}
      </div>
      <div>
        <span>{(left * step).toFixed(6)} V</span>
        <strong>{s.voltage! > s.reference || s.voltage! < 0 ? 'Saturated' : '1 step = 1 LSB'}</strong>
        <span>{((left + 5) * step).toFixed(6)} V</span>
      </div>
    </div>
  )
}
