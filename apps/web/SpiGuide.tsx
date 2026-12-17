import { useMemo } from 'react'
import { spiEdge, type SpiConfig } from '../../packages/instruments/spi'
import { spiComparison } from '../../packages/lessons/spi'
import type { Frame } from '../../packages/runtime/frame'
import type { Circuit, Topology } from '../../packages/topology'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './spiGuide.css'

export type SpiTools = ReadingTools & {
  step: (until: number) => void
  inspect: (config: SpiConfig, start: number) => void
  serial: () => void
}

export default function SpiGuide({
  c,
  t,
  f,
  step,
  inspect,
  serial,
  log,
  pending,
  stale,
}: SpiTools & { c: Circuit; t: Topology; f: Frame }) {
  const blocked = waiting(f, pending, stale)
  const running = !!f.cycle && !f.paused
  const ms = f.cycle && f.reading.logic.IO7 !== 0 ? 12 : 1
  const { config, start, pair, pad, chip, reason } = useMemo(
    () => (blocked ? { reason: blocked } : spiComparison(c, t, f)),
    [blocked, c, t, f],
  )
  const choose = (change: Partial<SpiConfig>) => {
    if (config && start !== undefined) inspect({ ...config, ...change }, start)
  }
  return (
    <section className="spiGuide readingGuide" aria-label="SPI wire experiment">
      <div className="spiActions">
        <button
          aria-disabled={!!blocked || running}
          onClick={() => !blocked && !running && step(f.cycle + ms * 16000)}
        >
          Step {ms} ms
        </button>
        <ReadingLog
          label="Log both"
          title="Add both SPI interpretations to lab notes"
          record={
            pair &&
            (() =>
              log(
                pair.readings
                  .map((r) => `${r.source} · ${r.value} · ${r.detail} · released at ${r.tick}`)
                  .join('\n'),
              ))
          }
          changeTick={start ?? 0}
        />
      </div>
      <strong role="status">
        {config && pair ? `Mode ${config.mode} · ${spiEdge(config.mode)} · ${pair.clock}` : reason}
      </strong>
      {config && (
        <>
          <div className="spiOrders" role="group" aria-label="Inspect this transfer in SPI">
            {pair ? (
              pair.readings.map((r, i) => (
                <button key={r.source} onClick={() => choose({ lsb: i ? !config.lsb : config.lsb })}>
                  <span>
                    {r.order} · {i ? 'reversed' : 'sketch'}
                  </span>
                  <b>{r.value}</b>
                </button>
              ))
            ) : (
              <>
                <button onClick={() => choose({})}>
                  IO5 <b>{pad}</b>
                </button>
                {chip && (
                  <button onClick={() => choose({ miso: chip.pin })}>
                    {chip.pin} <b>{chip.data}</b>
                  </button>
                )}
              </>
            )}
          </div>
          <div className="spiActions">
            <button onClick={() => choose({ mode: config.mode ^ 1 })}>Other edge</button>
            <button onClick={serial} disabled={!f.serial.length}>
              Serial hex
            </button>
          </div>
        </>
      )}
      {pair && <p>Tap an order to set the decoder. Only the first row uses the sketch’s order.</p>}
      {!f.cycle && <p>IO4 clocks each bit. IO6 sends, IO5 receives. IO7 goes low to select U1.</p>}
    </section>
  )
}
