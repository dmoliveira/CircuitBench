import { useMemo, useState } from 'react'
import { Binary, FileDown } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import { series, signal } from '../../packages/instruments'
import {
  decodeSpi,
  spiCsv,
  spiEdge,
  spiHex,
  spiNote,
  spiPins,
  unoSpi,
  type SpiConfig,
  type SpiTransfer,
} from '../../packages/instruments/spi'
import { download } from './firmware'
import { tones } from './Scope'

const wires = Object.keys(spiPins) as (keyof typeof spiPins)[]
type Pick = { start: number; byte: number; bit: number }

export function useSpi(f: Frame, enabled: boolean) {
  const [config, configure] = useState(unoSpi)
  const [pick, choose] = useState<Pick>()
  const capture = useMemo(
    () => (enabled ? decodeSpi(f.trace, config) : { transfers: [] }),
    [f.trace, enabled, config],
  )
  // Absolute select ticks survive eviction of earlier transfers. Only Latest
  // may move to a new transfer when the display ring advances.
  const transfer = pick
    ? capture.transfers.find((t) => t.start === pick.start)
    : capture.transfers.at(-1)
  const index = pick?.byte ?? 0
  const bit = pick?.bit ?? 0
  const word = transfer?.words[index]
  const note = transfer && word ? spiNote(config, transfer, index, bit) : undefined
  return { config, configure, pick, choose, capture, transfer, index, bit, word, note }
}

type Props = {
  f: Frame
  pins: string[]
  state: ReturnType<typeof useSpi>
  mark?: () => void
}

export function Spi({ f, pins, state, mark }: Props) {
  const { config, configure, capture, transfer, pick, choose, index, bit, word } = state
  const { mode, lsb, activeHigh } = config
  const { transfers, notice } = capture
  const expired = pick && !transfer
  const sample = word?.samples[bit]
  const options = [...new Set([...pins, ...wires.map((k) => config[k])])].map((pin) => (
    <option key={pin}>{pin}</option>
  ))
  function change(overrides: Partial<SpiConfig>) {
    configure({ ...config, ...overrides })
    if (overrides.activeHigh != null || overrides.select != null) choose(undefined)
  }
  const warning = expired
    ? (!transfers.length && notice) || 'Selection unavailable. Choose another transfer or Latest.'
    : (transfer?.fault ?? word?.warning ?? (!pick && notice))
  const status = f.cycle ? warning : 'Step 1 ms or run to capture a transfer.'
  const time = (tick: number) => (tick / 16000).toFixed(5)
  return (
    <div className="spiInstrument">
      <div className="spiBar">
        <strong>SPI</strong>
        <select
          aria-label="SPI mode"
          value={mode}
          onChange={(e) => change({ mode: Number(e.target.value) })}
        >
          {[0, 1, 2, 3].map((m) => (
            <option key={m} value={m}>
              Mode {m} · {spiEdge(m) === 'rising' ? '↑' : '↓'}
            </option>
          ))}
        </select>
        <select
          aria-label="SPI bit order"
          value={Number(lsb)}
          onChange={(e) => change({ lsb: e.target.value === '1' })}
        >
          <option value="0">MSB first</option>
          <option value="1">LSB first</option>
        </select>
        <select
          aria-label="SPI select polarity"
          value={Number(activeHigh)}
          onChange={(e) => change({ activeHigh: e.target.value === '1' })}
        >
          <option value="0">CS low</option>
          <option value="1">CS high</option>
        </select>
        <span className="spiMode">
          CPOL {mode >> 1} · CPHA {mode & 1} · {spiEdge(mode)} edge
        </span>
        <div className="spacer" />
        <select
          aria-label="SPI transfer"
          value={pick?.start ?? ''}
          onChange={(e) =>
            choose(e.target.value ? { start: Number(e.target.value), byte: 0, bit: 0 } : undefined)
          }
        >
          <option value="">
            Latest · {transfers.length}
            {f.gap ? ' retained' : ''}
          </option>
          {expired && <option value={pick.start}>Unavailable</option>}
          {transfers.map((t) => (
            <option value={t.start} key={t.start}>
              {time(t.start)} ms · {t.fault ? '!' : `${t.words.length} B`}
            </option>
          ))}
        </select>
        <button
          disabled={!transfers.length}
          onClick={() => download('spi.csv', spiCsv(config, capture), 'text/csv')}
          title="Export SPI CSV"
        >
          <FileDown /> CSV
        </button>
      </div>
      <div className="spiPanels">
        <div className="spiCapture">
          <div className="spiWires">
            {wires.map((wire, i) => (
              <label key={wire} style={{ color: tones[i] }}>
                {spiPins[wire]}
                <select
                  aria-label={`SPI ${spiPins[wire]}`}
                  value={config[wire]}
                  onChange={(e) => change({ [wire]: e.target.value })}
                >
                  {options}
                </select>
              </label>
            ))}
          </div>
          {transfer ? (
            <Wave {...{ f, config, transfer, index, bit, choose }} />
          ) : (
            <div className="spiEmpty">
              <strong>Four-wire SPI · 8 bits</strong>
              <span>Pick the clock, select and two data wires. Match the decoder to the sender.</span>
            </div>
          )}
        </div>
        <div className="spiData">
          {transfer && sample ? (
            <>
              <div className="spiWords">
                {transfer.words.map((w, i) => (
                  <button
                    key={i}
                    aria-label={`SPI byte ${i + 1}: MOSI ${spiHex(w.mosi)}, MISO ${spiHex(w.miso)}`}
                    aria-pressed={i === index}
                    onClick={() => choose({ start: transfer.start, byte: i, bit: 0 })}
                  >
                    <small>{i + 1}</small>
                    <b>{spiHex(w.mosi)}</b>
                    <span>/</span>
                    <b>{spiHex(w.miso)}</b>
                  </button>
                ))}
              </div>
              <div className="spiBits">
                <div>
                  <small>Bit</small>
                  <b>MOSI</b>
                  <b>MISO</b>
                </div>
                {word.samples.map((s, i) => {
                  const n = lsb ? i : 7 - i
                  return (
                    <button
                      key={i}
                      aria-pressed={i === bit}
                      aria-label={`SPI bit ${n}: MOSI ${s.mosi}, MISO ${s.miso}`}
                      onClick={() => choose({ start: transfer.start, byte: index, bit: i })}
                    >
                      <small>{n}</small>
                      <b>{s.mosi}</b>
                      <b>{s.miso}</b>
                    </button>
                  )
                })}
              </div>
              <div className="spiStamp">
                <span>
                  Tick <strong>{sample.cycle}</strong> · +{(sample.cycle - transfer.start) / 16} µs
                </span>
                <button
                  onClick={mark}
                  disabled={!mark}
                  title={
                    f.paused ? 'Mark the sample tick on four logic channels' : 'Pause to mark a sample'
                  }
                >
                  <Binary />
                  Show on logic
                </button>
              </div>
            </>
          ) : (
            <div className="spiEmpty">
              <strong>
                Clock idle {mode >> 1 ? 'high' : 'low'} · sample on the {mode & 1 ? 'second' : 'first'}{' '}
                edge
              </strong>
              <span>
                Read MOSI and MISO together at each {spiEdge(mode)} edge while CS is{' '}
                {activeHigh ? 'high' : 'low'}.
              </span>
            </div>
          )}
        </div>
      </div>
      <div className="spiStatus">
        {status ? (
          <span className={f.cycle ? 'fault' : ''}>{status}</span>
        ) : (
          transfer && (
            <>
              <span>
                CS at {time(transfer.start)} ms · {(transfer.end - transfer.start) / 16} µs selected
              </span>
              <span>
                {f.gap ? 'Earlier events clipped · ' : ''}
                {transfer.words.length * 8} samples · MOSI / MISO in hex
              </span>
            </>
          )
        )}
      </div>
    </div>
  )
}

function Wave({
  f,
  config,
  transfer,
  index,
  bit,
  choose,
}: {
  f: Frame
  config: SpiConfig
  transfer: SpiTransfer
  index: number
  bit: number
  choose: (p: Pick) => void
}) {
  const { start, end, words } = transfer
  const pad = Math.max(1, Math.round((end - start) / 36))
  const w = { start: start - pad, span: end - start + 2 * pad, end: Math.min(f.cycle, end + pad) }
  const x = (tick: number) => (1000 * (tick - w.start)) / w.span
  const points = words.flatMap((w) => w.samples)
  return (
    <svg
      className="spiWave"
      viewBox="0 0 1000 100"
      preserveAspectRatio="none"
      role="img"
      aria-label={`Measured SPI signals, ${points.length} samples. Use the byte and bit buttons to select an edge.`}
      onClick={(e) => {
        if (!points.length) return
        const rect = e.currentTarget.getBoundingClientRect()
        const tick = w.start + (w.span * (e.clientX - rect.left)) / rect.width
        const i = points.reduce(
          (best, p, i) => (Math.abs(p.cycle - tick) < Math.abs(points[best].cycle - tick) ? i : best),
          0,
        )
        choose({ start, byte: i >> 3, bit: i % 8 })
      }}
    >
      {[25, 50, 75].map((y) => (
        <path key={y} d={`M0 ${y}h1000`} stroke="#243335" />
      ))}
      {points.map(({ cycle }, i) => (
        <path
          key={cycle}
          d={`M${x(cycle)} 0v100`}
          vectorEffect="non-scaling-stroke"
          stroke={i === index * 8 + bit ? '#fff4bd' : i >> 3 === index ? '#6d827e' : '#344a49'}
          strokeWidth={i === index * 8 + bit ? 2 : 1}
          strokeDasharray={i === index * 8 + bit ? '' : '2 2'}
        />
      ))}
      {wires.map((wire, i) => (
        <path
          key={wire}
          d={signal(series(f.trace, w, { pin: config[wire] }), w, 20 + i * 25, 15)}
          stroke={tones[i]}
          vectorEffect="non-scaling-stroke"
          strokeWidth="1.6"
          fill="none"
        />
      ))}
    </svg>
  )
}
