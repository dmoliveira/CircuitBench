import { ChevronRight, Cpu } from 'lucide-react'
import { adcNote, adcScale, freshConversion } from '../../packages/instruments/adc'
import type { Frame } from '../../packages/runtime/frame'
import { profiles, type Board, type Part } from '../../packages/topology'
import { condition } from './conditions'
import { ranges, setting } from './LiveControl'
import { Presets } from './Presets'
import { ReadingLog, waiting, type ReadingTools } from './ReadingLog'
import './sampleGuide.css'

export type SampleTools = ReadingTools & {
  show: (index?: number) => void
  step?: () => void
}
type Props = SampleTools & {
  board: Board
  part: Part
  f: Frame
  set: (id: string, value: number) => void
  select: (id: string) => void
}

export default function SampleGuide({
  board,
  part,
  f,
  set,
  select,
  log,
  show,
  step,
  pending,
  stale,
}: Props) {
  const { adc, teaching } = profiles[board]
  const pin = adc.pins[0]
  const range = ranges[part.kind]
  const value = setting(part, f)
  const live = f.reading.volts[pin]
  const wait = waiting(f, pending, stale)
  const blocked =
    wait ?? (!f.cycle ? `Choose a setting, then ${teaching ? 'step 12 ms' : 'Run'}.` : undefined)
  const held = blocked ? undefined : freshConversion(f, pin)
  const sample = held?.voltage != null ? held : undefined
  const status =
    blocked ??
    (held?.voltage === null
      ? `Floating at ${teaching ? 'sample' : 'hold'}. Check the ${pin} wire.`
      : f.paused
        ? teaching
          ? 'Step for a new IO0 sample.'
          : 'Run for a new A0 sample.'
        : `Waiting for ${teaching ? 'an IO0' : 'an A0'} sample…`)
  function record() {
    if (!sample) return
    log(`${condition(part, f)} · ${adcNote(sample)}${teaching ? '' : ` · hold tick ${sample.cycle}`}`)
  }
  function bits() {
    if (!sample) return
    // Follow the latest conversion in the starter sketch. In multichannel
    // firmware a different channel may have completed more recently.
    show(sample === f.adc.at(-1) ? undefined : f.adcDropped + f.adc.lastIndexOf(sample) + 1)
  }
  return (
    <section className="sampleGuide readingGuide" aria-label={`Sample ${pin}`}>
      {range && (
        <div className="inputRange">
          <button className="sampleInput" onClick={() => select(part.id)} title={`Inspect ${part.id}`}>
            {part.id} · {range.name}
            <strong>
              {value} {range.unit} <ChevronRight />
            </strong>
          </button>
          <Presets
            part={part}
            value={value}
            set={set}
            values={teaching ? [0, 25, 50, 75, 76, 100] : undefined}
          />
        </div>
      )}
      <div className="sampleReadout" role="status">
        {!blocked && (
          <div>
            {pin} now
            <strong>{live == null ? 'Floating' : `${live.toFixed(6)} V`}</strong>
          </div>
        )}
        {sample?.voltage != null ? (
          <div
            title={
              'ready' in sample
                ? `Hold tick ${sample.cycle} · Ready tick ${sample.ready}`
                : `Teaching tick ${sample.cycle}`
            }
          >
            {teaching ? (adcScale(sample).clipped ? 'Clipped' : 'Sample') : 'ADC hold'}
            <strong>{sample.voltage.toFixed(6)} V</strong>
            <b>→ {sample.code}</b>
          </div>
        ) : (
          <p>{status}</p>
        )}
      </div>
      {teaching && (
        <button className="dialStep" disabled={!step || !!wait} onClick={step}>
          Step 12 ms
          <span>Raw · 0–4095</span>
        </button>
      )}
      <div className="sampleActions">
        <ReadingLog
          label="Log sample"
          title="Add setting and sample to lab notes"
          changeTick={f.changeTick}
          record={sample ? record : undefined}
        />
        <button disabled={!sample} onClick={bits}>
          <Cpu /> See bits
        </button>
      </div>
    </section>
  )
}
