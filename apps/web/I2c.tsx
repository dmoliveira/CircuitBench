import { useMemo, useState } from 'react'
import { Binary } from 'lucide-react'
import type { Frame } from '../../packages/runtime'
import {
  busHex,
  cbtReply,
  decodeI2c,
  i2cAck,
  i2cCsv,
  i2cLabel,
  i2cMeaning,
  i2cNote,
  unoI2c,
} from '../../packages/instruments/i2c'
import { BusWave, TransferPicker, useTransfer } from './Bus'
import { tones } from './Scope'

const wires = ['scl', 'sda'] as const
export function useI2c(f: Frame, enabled: boolean, thermometer: boolean) {
  const [config, configure] = useState(unoI2c)
  const [interpret, setInterpret] = useState(thermometer)
  const capture = useMemo(
    () => (enabled ? decodeI2c(f.trace, config) : { transfers: [] }),
    [enabled, f.trace, config],
  )
  // Select the acknowledgement by default so an address NACK and the
  // controller's final NACK can be compared directly on the same scale.
  const selection = useTransfer(capture.transfers, 8)
  const { transfer, index, bit } = selection
  const word = transfer?.words[index]
  const reply = interpret && transfer ? cbtReply(transfer) : undefined
  const note =
    transfer && word
      ? i2cNote(config, transfer, index, bit) + (reply ? `\nCB-T · ${reply}` : '')
      : undefined
  return { ...selection, config, configure, capture, word, note, interpret, setInterpret, reply }
}

export function I2c({
  f,
  pins,
  state,
  mark,
}: {
  f: Frame
  pins: string[]
  state: ReturnType<typeof useI2c>
  mark?: () => void
}) {
  const { config, configure, transfer, capture, choose, index, bit, pick, word } = state
  const { transfers, notice } = capture
  const sample = word?.samples[bit]
  const options = [...new Set([...pins, config.scl, config.sda])].map((pin) => (
    <option key={pin}>{pin}</option>
  ))
  const warning =
    pick && !transfer
      ? 'Selection unavailable. Choose another transfer or Latest.'
      : (transfer?.fault ?? (!pick && notice))
  const conditions = transfer
    ? [
        { tick: transfer.start, name: 'S' },
        ...transfer.words
          .slice(1)
          .flatMap((w) => (w.start == null ? [] : [{ tick: w.start, name: 'Sr' }])),
        { tick: transfer.end, name: 'P' },
      ]
    : []
  return (
    <div className="spiInstrument i2cInstrument">
      <div className="spiBar">
        <strong>I²C</strong>
        <select
          aria-label="I²C interpretation"
          value={state.interpret ? 'cbt' : 'hex'}
          onChange={(e) => state.setInterpret(e.target.value === 'cbt')}
        >
          <option value="hex">7-bit hex</option>
          <option value="cbt">CB-T</option>
        </select>
        {state.interpret && (
          <output className="i2cReply" title="CB-T reply decoded from this transaction">
            {state.reply ?? '—'}
          </output>
        )}
        <span className="spiMode">S Start · Sr Repeated start · P Stop</span>
        <div className="spacer" />
        <TransferPicker
          label="I²C"
          {...{ transfers, pick, choose }}
          clipped={f.gap}
          defaultBit={8}
          save={() => i2cCsv(config, capture)}
        />
      </div>
      <div className="spiPanels">
        <div className="spiCapture">
          <div className="spiWires">
            {wires.map((wire, i) => (
              <label key={wire} style={{ color: tones[i] }}>
                {wire.toUpperCase()}
                <select
                  aria-label={`I²C ${wire.toUpperCase()}`}
                  value={config[wire]}
                  onChange={(e) => {
                    configure({ ...config, [wire]: e.target.value })
                    choose(undefined)
                  }}
                >
                  {options}
                </select>
              </label>
            ))}
          </div>
          {transfer ? (
            <BusWave
              label="I²C"
              pins={[config.scl, config.sda]}
              {...{ f, transfer, index, bit, choose, conditions }}
            />
          ) : (
            <div className="spiEmpty">
              <strong>Two wires, nine clocks</strong>
              <span>
                Watch SDA fall while SCL is high. That’s START. Read one bit on each rising clock.
              </span>
            </div>
          )}
        </div>
        <div className="spiData">
          {transfer && word && sample ? (
            <>
              <div className="spiWords">
                {transfer.words.map((w, i) => (
                  <button
                    key={i}
                    aria-label={`I²C byte ${i + 1}: ${i2cLabel(w)} ${i2cAck(w)}`}
                    aria-pressed={index === i}
                    onClick={() => choose({ start: transfer.start, byte: i, bit: 8 })}
                  >
                    <b>{i2cLabel(w)}</b>
                    <small
                      className={w.ack ? 'ack' : w.start != null || !w.read ? 'noReply' : 'endRead'}
                    >
                      {i2cAck(w)}
                    </small>
                  </button>
                ))}
              </div>
              <div className="spiBits">
                {word.samples.map((s, i) => (
                  <button
                    key={i}
                    aria-label={`I²C clock ${i + 1}: SDA ${s.data}`}
                    aria-pressed={bit === i}
                    onClick={() => choose({ start: transfer.start, byte: index, bit: i })}
                  >
                    <small>
                      {i === 8 ? '9th' : i === 7 && word.start != null ? 'R/W' : `b${7 - i}`}
                    </small>
                    <b>{s.data}</b>
                  </button>
                ))}
              </div>
              <div className="spiStamp">
                <span>
                  Tick <strong>{sample.cycle}</strong>
                  {sample.volts != null && (
                    <>
                      {' '}
                      · SDA <strong>{sample.volts.toFixed(3)} V</strong>
                    </>
                  )}
                </span>
                <button
                  onClick={mark}
                  disabled={!mark}
                  title={
                    f.paused ? 'Mark the sample tick on the logic analyser' : 'Pause to mark a sample'
                  }
                >
                  <Binary />
                  Show on logic
                </button>
              </div>
            </>
          ) : (
            <div className="spiEmpty">
              <strong>Who answers on clock nine?</strong>
              <span>The sender releases SDA. A low level means ACK. A high level means NACK.</span>
            </div>
          )}
        </div>
      </div>
      <div className="spiStatus">
        {!f.cycle ? (
          <span>Step 1 ms twice or run to capture a transaction.</span>
        ) : warning ? (
          <span className="fault">{warning}</span>
        ) : (
          transfer &&
          word && (
            <>
              <span className={!word.ack && (!word.read || word.start != null) ? 'noReply' : ''}>
                Wire {busHex(word.raw)} · {i2cMeaning(word)}
              </span>
              <span>
                {f.gap ? 'Clipped · ' : ''}START {transfer.start} · STOP {transfer.end} ·{' '}
                {(transfer.end - transfer.start) / 16} µs
              </span>
            </>
          )
        )}
      </div>
    </div>
  )
}
